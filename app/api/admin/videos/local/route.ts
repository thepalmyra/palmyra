
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AdminClient = any;
type Body = Record<string, unknown>;

const VIDEO_BUCKET = "palmyra-local-videos";
const THUMBNAIL_BUCKET = "palmyra-local-thumbnails";

const VIDEO_MAX_SIZE = 500 * 1024 * 1024;
const THUMBNAIL_MAX_SIZE = 10 * 1024 * 1024;

function responseError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function cleanText(value: unknown, max = 500): string {
  return typeof value === "string"
    ? value.trim().slice(0, max)
    : "";
}

function getBoolean(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

async function readBody(
  request: NextRequest
): Promise<Body | null> {
  try {
    const value: unknown = await request.json();

    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value)
    ) {
      return null;
    }

    return value as Body;
  } catch {
    return null;
  }
}

async function authorizeAdmin(
  request: NextRequest
): Promise<
  | { supabase: AdminClient; error?: never }
  | { error: NextResponse; supabase?: never }
> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  const adminEmail =
    process.env.ADMIN_EMAIL?.trim().toLowerCase();

  if (!url || !publishableKey || !secretKey || !adminEmail) {
    return {
      error: responseError(
        "Server configuration is incomplete.",
        500
      ),
    };
  }

  const authorization =
    request.headers.get("authorization") || "";

  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : "";

  if (!token) {
    return {
      error: responseError("Authentication required.", 401),
    };
  }

  const authClient: AdminClient = createClient(
    url,
    publishableKey,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );

  const { data, error } =
    await authClient.auth.getUser(token);

  if (error || !data?.user) {
    return {
      error: responseError("Session expired. Sign in again.", 401),
    };
  }

  if (
    data.user.email?.trim().toLowerCase() !== adminEmail
  ) {
    return {
      error: responseError("Administrator access only.", 403),
    };
  }

  const supabase: AdminClient = createClient(
    url,
    secretKey,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );

  return { supabase };
}

function publicUrl(
  supabase: AdminClient,
  bucket: string,
  path: string
): string {
  return supabase.storage.from(bucket).getPublicUrl(path)
    .data.publicUrl;
}

async function categoryExists(
  supabase: AdminClient,
  category: string
): Promise<boolean> {
  const { data, error } = await supabase
    .from("admin_video_categories")
    .select("name");

  if (error) throw new Error(error.message);

  return (data || []).some(
    (item: { name: string }) =>
      item.name.toLowerCase() === category.toLowerCase()
  );
}

function validVideoPath(path: string): boolean {
  return /^videos\/[a-f0-9-]+\.mp4$/i.test(path);
}

function validThumbnailPath(path: string): boolean {
  return /^thumbnails\/[a-f0-9-]+\.(jpg|jpeg|png|webp)$/i.test(
    path
  );
}

// ============================================
// GET: LIST ADMIN-UPLOADED LOCAL VIDEOS
// ============================================

export async function GET(request: NextRequest) {
  const auth = await authorizeAdmin(request);

  if ("error" in auth) return auth.error;

  const { data, error } = await auth.supabase
    .from("admin_local_videos")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return responseError(error.message, 500);
  }

  const videos = (data || []).map((video: any) => ({
    ...video,
    video_url: publicUrl(
      auth.supabase,
      VIDEO_BUCKET,
      video.video_path
    ),
    thumbnail_url: publicUrl(
      auth.supabase,
      THUMBNAIL_BUCKET,
      video.thumbnail_path
    ),
  }));

  return NextResponse.json(
    { videos },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}

// ============================================
// POST: CREATE UPLOAD PERMISSIONS OR SAVE VIDEO
// ============================================

export async function POST(request: NextRequest) {
  const auth = await authorizeAdmin(request);

  if ("error" in auth) return auth.error;

  const body = await readBody(request);

  if (!body) {
    return responseError("Invalid request body.");
  }

  // STEP A: CREATE SECURE TEMPORARY UPLOAD URLS
  if (body.action === "create-upload") {
    const videoType = cleanText(body.videoType, 30);
    const thumbnailType = cleanText(
      body.thumbnailType,
      50
    );

    if (videoType !== "video/mp4") {
      return responseError("Please select an MP4 video.");
    }

    const allowedThumbnails = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    if (!allowedThumbnails.includes(thumbnailType)) {
      return responseError(
        "Thumbnail must be JPG, PNG or WebP."
      );
    }

    const videoSize = Number(body.videoSize);
    const thumbnailSize = Number(body.thumbnailSize);

    if (
      !Number.isFinite(videoSize) ||
      videoSize <= 0 ||
      videoSize > VIDEO_MAX_SIZE
    ) {
      return responseError(
        "Video must be between 1 byte and 500 MB."
      );
    }

    if (
      !Number.isFinite(thumbnailSize) ||
      thumbnailSize <= 0 ||
      thumbnailSize > THUMBNAIL_MAX_SIZE
    ) {
      return responseError(
        "Thumbnail must be between 1 byte and 10 MB."
      );
    }

    const videoPath = `videos/${randomUUID()}.mp4`;

    const extension =
      thumbnailType === "image/png"
        ? "png"
        : thumbnailType === "image/webp"
          ? "webp"
          : "jpg";

    const thumbnailPath =
      `thumbnails/${randomUUID()}.${extension}`;

    const { data: videoUpload, error: videoError } =
      await auth.supabase.storage
        .from(VIDEO_BUCKET)
        .createSignedUploadUrl(videoPath);

    if (videoError || !videoUpload) {
      return responseError(
        videoError?.message || "Could not prepare video upload.",
        500
      );
    }

    const { data: thumbnailUpload, error: thumbnailError } =
      await auth.supabase.storage
        .from(THUMBNAIL_BUCKET)
        .createSignedUploadUrl(thumbnailPath);

    if (thumbnailError || !thumbnailUpload) {
      return responseError(
        thumbnailError?.message ||
          "Could not prepare thumbnail upload.",
        500
      );
    }

    return NextResponse.json({
      video: {
        path: videoPath,
        token: videoUpload.token,
        signedUrl: videoUpload.signedUrl,
      },
      thumbnail: {
        path: thumbnailPath,
        token: thumbnailUpload.token,
        signedUrl: thumbnailUpload.signedUrl,
      },
    });
  }

  // STEP B: SAVE VIDEO DETAILS AFTER BOTH UPLOADS
  if (body.action === "save-video") {
    const title = cleanText(body.title, 180);
    const description = cleanText(body.description, 1000);
    const category = cleanText(body.category, 80);
    const videoPath = cleanText(body.videoPath, 250);
    const thumbnailPath = cleanText(
      body.thumbnailPath,
      250
    );

    if (!title) {
      return responseError("Enter a video title.");
    }

    if (!category) {
      return responseError("Choose a category.");
    }

    if (!validVideoPath(videoPath)) {
      return responseError("Invalid video upload path.");
    }

    if (!validThumbnailPath(thumbnailPath)) {
      return responseError("Invalid thumbnail upload path.");
    }

    try {
      if (!(await categoryExists(auth.supabase, category))) {
        return responseError("Choose an existing category.");
      }
    } catch (error) {
      return responseError(
        error instanceof Error
          ? error.message
          : "Could not check category.",
        500
      );
    }

    const { data, error } = await auth.supabase
      .from("admin_local_videos")
      .insert({
        title,
        description,
        category,
        video_path: videoPath,
        thumbnail_path: thumbnailPath,
        show_on_home:
          getBoolean(body.show_on_home) ?? true,
        show_on_watch:
          getBoolean(body.show_on_watch) ?? true,
        is_hidden: false,
      })
      .select()
      .single();

    if (error) {
      await auth.supabase.storage
        .from(VIDEO_BUCKET)
        .remove([videoPath]);

      await auth.supabase.storage
        .from(THUMBNAIL_BUCKET)
        .remove([thumbnailPath]);

      return responseError(error.message, 400);
    }

    return NextResponse.json(
      {
        video: {
          ...data,
          video_url: publicUrl(
            auth.supabase,
            VIDEO_BUCKET,
            videoPath
          ),
          thumbnail_url: publicUrl(
            auth.supabase,
            THUMBNAIL_BUCKET,
            thumbnailPath
          ),
        },
      },
      { status: 201 }
    );
  }

  return responseError("Unknown upload action.");
}

// ============================================
// PATCH: EDIT VIDEO DETAILS AND PLACEMENT
// ============================================

export async function PATCH(request: NextRequest) {
  const auth = await authorizeAdmin(request);

  if ("error" in auth) return auth.error;

  const body = await readBody(request);

  if (!body) {
    return responseError("Invalid request body.");
  }

  const id = cleanText(body.id, 80);

  if (!id) {
    return responseError("Video ID is required.");
  }

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (body.title !== undefined) {
    const title = cleanText(body.title, 180);

    if (!title) {
      return responseError("Video title cannot be empty.");
    }

    updates.title = title;
  }

  if (body.description !== undefined) {
    updates.description = cleanText(
      body.description,
      1000
    );
  }

  if (body.category !== undefined) {
    const category = cleanText(body.category, 80);

    if (!category) {
      return responseError("Choose a category.");
    }

    try {
      if (!(await categoryExists(auth.supabase, category))) {
        return responseError("Choose an existing category.");
      }
    } catch (error) {
      return responseError(
        error instanceof Error
          ? error.message
          : "Could not check category.",
        500
      );
    }

    updates.category = category;
  }

  const booleanFields = [
    "show_on_home",
    "show_on_watch",
    "is_hidden",
  ] as const;

  for (const field of booleanFields) {
    const value = getBoolean(body[field]);

    if (value !== undefined) {
      updates[field] = value;
    }
  }

  const { data, error } = await auth.supabase
    .from("admin_local_videos")
    .update(updates)
    .eq("id", id)
    .select()
    .maybeSingle();

  if (error) {
    return responseError(error.message, 400);
  }

  if (!data) {
    return responseError("Local video not found.", 404);
  }

  return NextResponse.json({
    video: {
      ...data,
      video_url: publicUrl(
        auth.supabase,
        VIDEO_BUCKET,
        data.video_path
      ),
      thumbnail_url: publicUrl(
        auth.supabase,
        THUMBNAIL_BUCKET,
        data.thumbnail_path
      ),
    },
  });
}

// ============================================
// DELETE: DELETE AN ADMIN-UPLOADED LOCAL VIDEO
// ============================================

export async function DELETE(request: NextRequest) {
  const auth = await authorizeAdmin(request);

  if ("error" in auth) return auth.error;

  const body = await readBody(request);

  if (!body) {
    return responseError("Invalid request body.");
  }

  const id = cleanText(body.id, 80);

  if (!id) {
    return responseError("Video ID is required.");
  }

  const { data: video, error: findError } =
    await auth.supabase
      .from("admin_local_videos")
      .select("id,video_path,thumbnail_path")
      .eq("id", id)
      .maybeSingle();

  if (findError) {
    return responseError(findError.message, 500);
  }

  if (!video) {
    return responseError("Local video not found.", 404);
  }

  const { error: videoStorageError } =
    await auth.supabase.storage
      .from(VIDEO_BUCKET)
      .remove([video.video_path]);

  if (videoStorageError) {
    return responseError(
      `Could not delete video file: ${videoStorageError.message}`,
      500
    );
  }

  const { error: thumbnailStorageError } =
    await auth.supabase.storage
      .from(THUMBNAIL_BUCKET)
      .remove([video.thumbnail_path]);

  if (thumbnailStorageError) {
    return responseError(
      `Could not delete thumbnail: ${thumbnailStorageError.message}`,
      500
    );
  }

  const { error: deleteError } = await auth.supabase
    .from("admin_local_videos")
    .delete()
    .eq("id", id);

  if (deleteError) {
    return responseError(deleteError.message, 500);
  }

  return NextResponse.json({ success: true });
}
