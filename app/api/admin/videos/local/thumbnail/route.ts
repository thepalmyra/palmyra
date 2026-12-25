
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AdminClient = any;

const BUCKET = "palmyra-local-thumbnails";
const MAX_SIZE = 10 * 1024 * 1024;

function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

async function authorize(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  const adminEmail =
    process.env.ADMIN_EMAIL?.trim().toLowerCase();

  if (!url || !publicKey || !secretKey || !adminEmail) {
    return { error: fail("Server configuration is incomplete.", 500) };
  }

  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ")
    ? header.slice(7).trim()
    : "";

  if (!token) {
    return { error: fail("Authentication required.", 401) };
  }

  const authClient: AdminClient = createClient(url, publicKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const { data, error } = await authClient.auth.getUser(token);

  if (error || !data?.user) {
    return { error: fail("Session expired. Sign in again.", 401) };
  }

  if (data.user.email?.trim().toLowerCase() !== adminEmail) {
    return { error: fail("Administrator access only.", 403) };
  }

  const supabase: AdminClient = createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return { supabase };
}

// Create a signed upload URL for a replacement thumbnail.
export async function POST(request: NextRequest) {
  const auth = await authorize(request);

  if ("error" in auth) return auth.error;

  let body: any;

  try {
    body = await request.json();
  } catch {
    return fail("Invalid request body.");
  }

  const videoId =
    typeof body?.id === "string" ? body.id.trim() : "";

  const contentType =
    typeof body?.contentType === "string"
      ? body.contentType
      : "";

  const size = Number(body?.size);

  if (!videoId) return fail("Video ID is required.");

  const extensions: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  };

  const extension = extensions[contentType];

  if (!extension) {
    return fail("Thumbnail must be JPG, PNG or WebP.");
  }

  if (
    !Number.isFinite(size) ||
    size <= 0 ||
    size > MAX_SIZE
  ) {
    return fail("Thumbnail must be between 1 byte and 10 MB.");
  }

  const { data: video, error: findError } =
    await auth.supabase
      .from("admin_local_videos")
      .select("id,thumbnail_path")
      .eq("id", videoId)
      .maybeSingle();

  if (findError) return fail(findError.message, 500);
  if (!video) return fail("Local video not found.", 404);

  const newPath =
    `thumbnails/${randomUUID()}.${extension}`;

  const { data, error } = await auth.supabase.storage
    .from(BUCKET)
    .createSignedUploadUrl(newPath);

  if (error || !data) {
    return fail(error?.message || "Could not prepare upload.", 500);
  }

  return NextResponse.json({
    path: newPath,
    token: data.token,
    signedUrl: data.signedUrl,
    oldPath: video.thumbnail_path,
  });
}

// Save the new thumbnail path and remove the old thumbnail.
export async function PATCH(request: NextRequest) {
  const auth = await authorize(request);

  if ("error" in auth) return auth.error;

  let body: any;

  try {
    body = await request.json();
  } catch {
    return fail("Invalid request body.");
  }

  const id =
    typeof body?.id === "string" ? body.id.trim() : "";

  const path =
    typeof body?.path === "string" ? body.path.trim() : "";

  if (!id) return fail("Video ID is required.");

  if (!/^thumbnails\/[a-f0-9-]+\.(jpg|jpeg|png|webp)$/i.test(path)) {
    return fail("Invalid thumbnail path.");
  }

  const { data: video, error: findError } =
    await auth.supabase
      .from("admin_local_videos")
      .select("id,thumbnail_path")
      .eq("id", id)
      .maybeSingle();

  if (findError) return fail(findError.message, 500);
  if (!video) return fail("Local video not found.", 404);

  const oldPath = video.thumbnail_path;

  const { data, error } = await auth.supabase
    .from("admin_local_videos")
    .update({
      thumbnail_path: path,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("id,thumbnail_path")
    .single();

  if (error) return fail(error.message, 500);

  if (oldPath && oldPath !== path) {
    const { error: removeError } =
      await auth.supabase.storage
        .from(BUCKET)
        .remove([oldPath]);

    if (removeError) {
      return NextResponse.json({
        success: true,
        warning:
          "Thumbnail updated, but the previous image could not be removed.",
        video: data,
      });
    }
  }

  return NextResponse.json({
    success: true,
    video: data,
  });
}
