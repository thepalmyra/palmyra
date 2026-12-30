
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AdminClient = any;

function errorResponse(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === "string"
    ? value.trim().slice(0, maxLength)
    : "";
}

function getBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function validYoutubeId(value: string): boolean {
  return /^[a-zA-Z0-9_-]{11}$/.test(value);
}

function parseYoutubeId(value: unknown): string {
  const input = cleanText(value, 500);
  if (!input) return "";

  if (validYoutubeId(input)) return input;

  try {
    const url = new URL(input);
    let id = "";

    if (
      url.hostname === "youtu.be" ||
      url.hostname === "www.youtu.be"
    ) {
      id = url.pathname.split("/").filter(Boolean)[0] || "";
    } else if (
      url.hostname === "youtube.com" ||
      url.hostname === "www.youtube.com" ||
      url.hostname === "m.youtube.com"
    ) {
      if (url.pathname === "/watch") {
        id = url.searchParams.get("v") || "";
      } else {
        const parts = url.pathname.split("/").filter(Boolean);
        if (
          ["embed", "shorts", "live"].includes(parts[0] || "")
        ) {
          id = parts[1] || "";
        }
      }
    }

    return validYoutubeId(id) ? id : "";
  } catch {
    return "";
  }
}

async function readBody(request: NextRequest) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

async function authorizeAdmin(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const serviceKey = process.env.SUPABASE_SECRET_KEY;
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();

  if (!supabaseUrl || !supabaseKey || !serviceKey || !adminEmail) {
    return {
      error: errorResponse("Server configuration is incomplete.", 500),
      admin: null,
    };
  }

  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : "";

  if (!token) {
    return {
      error: errorResponse("Authentication required.", 401),
      admin: null,
    };
  }

  const authClient = createClient(supabaseUrl, supabaseKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const {
    data: { user },
    error: authError,
  } = await authClient.auth.getUser(token);

  if (authError || !user) {
    return {
      error: errorResponse("Invalid or expired session.", 401),
      admin: null,
    };
  }

  if ((user.email || "").trim().toLowerCase() !== adminEmail) {
    return {
      error: errorResponse("Admin access denied.", 403),
      admin: null,
    };
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return { error: null, admin };
}

async function categoryExists(admin: AdminClient, category: string) {
  const { data, error } = await admin
    .from("admin_video_categories")
    .select("name")
    .eq("name", category)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return Boolean(data);
}

async function loadCategories(admin: AdminClient) {
  const { data, error } = await admin
    .from("admin_video_categories")
    .select(
      "name,description,home_enabled,watch_enabled,home_sort_order,watch_sort_order"
    )
    .order("home_sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return data || [];
}

export async function GET(request: NextRequest) {
  try {
    const { error: authError, admin } = await authorizeAdmin(request);

    if (authError || !admin) return authError;

    const [{ data: videos, error: videosError }, categories] =
      await Promise.all([
        admin
          .from("admin_youtube_videos")
          .select(
            "youtube_id,title,name,description,category,featured,is_hidden,show_on_home,show_on_watch,created_at,updated_at"
          )
          .order("created_at", { ascending: false }),
        loadCategories(admin),
      ]);

    if (videosError) {
      return errorResponse(videosError.message, 500);
    }

    return NextResponse.json({
      videos: videos || [],
      categories,
    });
  } catch (error) {
    return errorResponse(
      error instanceof Error ? error.message : "Unable to load YouTube videos.",
      500
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { error: authError, admin } = await authorizeAdmin(request);

    if (authError || !admin) return authError;

    const body = await readBody(request);

    if (!body || typeof body !== "object") {
      return errorResponse("Invalid request body.");
    }

    const youtubeId = parseYoutubeId(
      body.youtubeUrl ?? body.youtube_id
    );
    const title = cleanText(body.title, 180);
    const name = cleanText(body.name, 120);
    const description = cleanText(body.description, 500);
    const category = cleanText(body.category, 80);

    if (!youtubeId) {
      return errorResponse("Enter a valid YouTube video URL or ID.");
    }

    if (!title) {
      return errorResponse("Video title is required.");
    }

    if (!category) {
      return errorResponse("Video category is required.");
    }

    if (!(await categoryExists(admin, category))) {
      return errorResponse("The selected category does not exist.");
    }

    const { data: existing, error: existingError } = await admin
      .from("admin_youtube_videos")
      .select("youtube_id")
      .eq("youtube_id", youtubeId)
      .maybeSingle();

    if (existingError) {
      return errorResponse(existingError.message, 500);
    }

    if (existing) {
      return errorResponse("This YouTube video has already been added.", 409);
    }

    const { data, error } = await admin
      .from("admin_youtube_videos")
      .insert({
        youtube_id: youtubeId,
        title,
        name: name || null,
        description: description || null,
        category,
        featured: getBoolean(body.featured, false),
        is_hidden: false,
        show_on_home: getBoolean(body.show_on_home, true),
        show_on_watch: getBoolean(body.show_on_watch, true),
      })
      .select(
        "youtube_id,title,name,description,category,featured,is_hidden,show_on_home,show_on_watch,created_at,updated_at"
      )
      .single();

    if (error) {
      return errorResponse(error.message, 500);
    }

    return NextResponse.json({ video: data }, { status: 201 });
  } catch (error) {
    return errorResponse(
      error instanceof Error ? error.message : "Unable to add YouTube video.",
      500
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { error: authError, admin } = await authorizeAdmin(request);

    if (authError || !admin) return authError;

    const body = await readBody(request);

    if (!body || typeof body !== "object") {
      return errorResponse("Invalid request body.");
    }

    const youtubeId = cleanText(body.youtube_id, 11);

    if (!validYoutubeId(youtubeId)) {
      return errorResponse("A valid YouTube video ID is required.");
    }

    const updates: Record<string, unknown> = {};

    if (body.title !== undefined) {
      const title = cleanText(body.title, 180);
      if (!title) return errorResponse("Video title cannot be empty.");
      updates.title = title;
    }

    if (body.name !== undefined) {
      updates.name = cleanText(body.name, 120) || null;
    }

    if (body.description !== undefined) {
      updates.description = cleanText(body.description, 500) || null;
    }

    if (body.category !== undefined) {
      const category = cleanText(body.category, 80);

      if (!category) {
        return errorResponse("Video category cannot be empty.");
      }

      if (!(await categoryExists(admin, category))) {
        return errorResponse("The selected category does not exist.");
      }

      updates.category = category;
    }

    if (body.featured !== undefined) {
      if (typeof body.featured !== "boolean") {
        return errorResponse("Invalid featured value.");
      }
      updates.featured = body.featured;
    }

    if (body.is_hidden !== undefined) {
      if (typeof body.is_hidden !== "boolean") {
        return errorResponse("Invalid visibility value.");
      }
      updates.is_hidden = body.is_hidden;
    }

    if (body.show_on_home !== undefined) {
      if (typeof body.show_on_home !== "boolean") {
        return errorResponse("Invalid Home placement value.");
      }
      updates.show_on_home = body.show_on_home;
    }

    if (body.show_on_watch !== undefined) {
      if (typeof body.show_on_watch !== "boolean") {
        return errorResponse("Invalid Watch placement value.");
      }
      updates.show_on_watch = body.show_on_watch;
    }

    if (Object.keys(updates).length === 0) {
      return errorResponse("No changes were provided.");
    }

    const { data, error } = await admin
      .from("admin_youtube_videos")
      .update(updates)
      .eq("youtube_id", youtubeId)
      .select(
        "youtube_id,title,name,description,category,featured,is_hidden,show_on_home,show_on_watch,created_at,updated_at"
      )
      .maybeSingle();

    if (error) {
      return errorResponse(error.message, 500);
    }

    if (!data) {
      return errorResponse("YouTube video not found.", 404);
    }

    return NextResponse.json({ video: data });
  } catch (error) {
    return errorResponse(
      error instanceof Error ? error.message : "Unable to update YouTube video.",
      500
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { error: authError, admin } = await authorizeAdmin(request);

    if (authError || !admin) return authError;

    const body = await readBody(request);

    if (!body || typeof body !== "object") {
      return errorResponse("Invalid request body.");
    }

    const youtubeId = cleanText(body.youtube_id, 11);

    if (!validYoutubeId(youtubeId)) {
      return errorResponse("A valid YouTube video ID is required.");
    }

    const { data, error } = await admin
      .from("admin_youtube_videos")
      .delete()
      .eq("youtube_id", youtubeId)
      .select("youtube_id")
      .maybeSingle();

    if (error) {
      return errorResponse(error.message, 500);
    }

    if (!data) {
      return errorResponse("YouTube video not found.", 404);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return errorResponse(
      error instanceof Error ? error.message : "Unable to delete YouTube video.",
      500
    );
  }
}
