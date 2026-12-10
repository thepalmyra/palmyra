
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Using one consistent client type avoids Supabase generic inference errors.
type AdminClient = any;
type JsonBody = Record<string, unknown>;

const MAX_TITLE_LENGTH = 180;
const MAX_NAME_LENGTH = 120;
const MAX_DESCRIPTION_LENGTH = 500;
const MAX_CATEGORY_LENGTH = 80;

function errorResponse(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

function getBoolean(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function getNumber(value: unknown, fallback = 0): number {
  const number = Number(value);

  return Number.isInteger(number) && number >= 0
    ? number
    : fallback;
}

function validYoutubeId(value: string): boolean {
  return /^[a-zA-Z0-9_-]{11}$/.test(value);
}

function parseYoutubeId(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const input = value.trim();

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
      url.hostname.endsWith(".youtube.com") ||
      url.hostname === "youtube-nocookie.com" ||
      url.hostname === "www.youtube-nocookie.com"
    ) {
      id =
        url.searchParams.get("v") ||
        url.pathname.match(
          /\/(?:embed|shorts|live)\/([^/?]+)/
        )?.[1] ||
        "";
    }

    return validYoutubeId(id) ? id : null;
  } catch {
    return null;
  }
}

async function readBody(
  request: NextRequest
): Promise<JsonBody | null> {
  try {
    const body: unknown = await request.json();

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return null;
    }

    return body as JsonBody;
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
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  const adminEmail =
    process.env.ADMIN_EMAIL?.trim().toLowerCase();

  if (
    !supabaseUrl ||
    !publishableKey ||
    !secretKey ||
    !adminEmail
  ) {
    return {
      error: errorResponse(
        "Server configuration is incomplete. Check your Supabase environment variables.",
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
      error: errorResponse("Authentication required.", 401),
    };
  }

  const authClient: AdminClient = createClient(
    supabaseUrl,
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
      error: errorResponse(
        "Your session has expired. Please sign in again.",
        401
      ),
    };
  }

  if (
    data.user.email?.trim().toLowerCase() !== adminEmail
  ) {
    return {
      error: errorResponse(
        "Administrator access only.",
        403
      ),
    };
  }

  const supabase: AdminClient = createClient(
    supabaseUrl,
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

async function categoryExists(
  supabase: AdminClient,
  name: string
): Promise<boolean> {
  const { data, error } = await supabase
    .from("admin_video_categories")
    .select("name");

  if (error) {
    throw new Error(error.message);
  }

  return (data || []).some(
    (category: { name: string }) =>
      category.name.toLowerCase() === name.toLowerCase()
  );
}

async function loadCategories(supabase: AdminClient) {
  return supabase
    .from("admin_video_categories")
    .select(
      "name,description,home_enabled,watch_enabled,home_sort_order,watch_sort_order,created_at,updated_at"
    )
    .order("home_sort_order", { ascending: true })
    .order("name", { ascending: true });
}

// =====================================================
// GET: LOAD VIDEOS AND CATEGORIES
// =====================================================

export async function GET(request: NextRequest) {
  const auth = await authorizeAdmin(request);

  if ("error" in auth) return auth.error;

  const { data: videos, error: videoError } =
    await auth.supabase
      .from("admin_youtube_videos")
      .select(
        "youtube_id,title,name,description,category,featured,is_hidden,show_on_home,show_on_watch,created_at,updated_at"
      )
      .order("created_at", { ascending: false });

  if (videoError) {
    return errorResponse(videoError.message, 500);
  }

  const { data: categories, error: categoryError } =
    await loadCategories(auth.supabase);

  if (categoryError) {
    return errorResponse(categoryError.message, 500);
  }

  return NextResponse.json(
    {
      videos: videos || [],
      categories: categories || [],
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}

// =====================================================
// POST: CREATE CATEGORY OR ADD YOUTUBE VIDEO
// =====================================================

export async function POST(request: NextRequest) {
  const auth = await authorizeAdmin(request);

  if ("error" in auth) return auth.error;

  const body = await readBody(request);

  if (!body) {
    return errorResponse("Invalid request body.");
  }

  // CREATE CATEGORY
  if (body.resource === "category") {
    const name = cleanText(
      body.name,
      MAX_CATEGORY_LENGTH
    );

    const description = cleanText(
      body.description,
      300
    );

    if (!name) {
      return errorResponse("Enter a category name.");
    }

    try {
      if (await categoryExists(auth.supabase, name)) {
        return errorResponse(
          "A category with this name already exists.",
          409
        );
      }
    } catch (error) {
      return errorResponse(
        error instanceof Error
          ? error.message
          : "Unable to check categories.",
        500
      );
    }

    const { data, error } = await auth.supabase
      .from("admin_video_categories")
      .insert({
        name,
        description,
        home_enabled:
          getBoolean(body.home_enabled) ?? false,
        watch_enabled:
          getBoolean(body.watch_enabled) ?? true,
        home_sort_order: getNumber(
          body.home_sort_order
        ),
        watch_sort_order: getNumber(
          body.watch_sort_order
        ),
      })
      .select()
      .single();

    if (error) {
      return errorResponse(error.message, 400);
    }

    return NextResponse.json(
      { category: data },
      { status: 201 }
    );
  }

  // ADD YOUTUBE VIDEO
  const youtubeId = parseYoutubeId(
    body.youtubeUrl ?? body.youtube_id
  );

  const title = cleanText(
    body.title,
    MAX_TITLE_LENGTH
  );

  const name = cleanText(
    body.name,
    MAX_NAME_LENGTH
  );

  const description = cleanText(
    body.description,
    MAX_DESCRIPTION_LENGTH
  );

  const category = cleanText(
    body.category,
    MAX_CATEGORY_LENGTH
  );

  if (!youtubeId) {
    return errorResponse(
      "Enter a valid YouTube URL or 11-character video ID."
    );
  }

  if (!title) {
    return errorResponse("Enter a video title.");
  }

  if (!category) {
    return errorResponse("Choose a category.");
  }

  try {
    if (!(await categoryExists(auth.supabase, category))) {
      return errorResponse(
        "This category does not exist. Create it in Category Manager first."
      );
    }
  } catch (error) {
    return errorResponse(
      error instanceof Error
        ? error.message
        : "Unable to check categories.",
      500
    );
  }

  const { data, error } = await auth.supabase
    .from("admin_youtube_videos")
    .insert({
      youtube_id: youtubeId,
      title,
      name: name || null,
      description: description || null,
      category,
      featured: getBoolean(body.featured) ?? false,
      is_hidden: false,
      show_on_home:
        getBoolean(body.show_on_home) ?? true,
      show_on_watch:
        getBoolean(body.show_on_watch) ?? true,
    })
    .select()
    .single();

  if (error) {
    if (error.code === "23505") {
      return errorResponse(
        "This YouTube video is already in your library.",
        409
      );
    }

    return errorResponse(error.message, 400);
  }

  return NextResponse.json(
    { video: data },
    { status: 201 }
  );
}

// =====================================================
// PATCH: EDIT CATEGORY OR YOUTUBE VIDEO
// =====================================================

export async function PATCH(request: NextRequest) {
  const auth = await authorizeAdmin(request);

  if ("error" in auth) return auth.error;

  const body = await readBody(request);

  if (!body) {
    return errorResponse("Invalid request body.");
  }

  // EDIT OR RENAME CATEGORY
  if (body.resource === "category") {
    const oldName = cleanText(
      body.oldName,
      MAX_CATEGORY_LENGTH
    );

    const newName =
      body.name === undefined
        ? oldName
        : cleanText(body.name, MAX_CATEGORY_LENGTH);

    if (!oldName) {
      return errorResponse(
        "The current category name is required."
      );
    }

    if (!newName) {
      return errorResponse("Enter a category name.");
    }

    const { data: existing, error: findError } =
      await auth.supabase
        .from("admin_video_categories")
        .select("*")
        .eq("name", oldName)
        .maybeSingle();

    if (findError) {
      return errorResponse(findError.message, 500);
    }

    if (!existing) {
      return errorResponse("Category not found.", 404);
    }

    if (newName.toLowerCase() !== oldName.toLowerCase()) {
      try {
        if (
          await categoryExists(auth.supabase, newName)
        ) {
          return errorResponse(
            "A category with this name already exists.",
            409
          );
        }
      } catch (error) {
        return errorResponse(
          error instanceof Error
            ? error.message
            : "Unable to check categories.",
          500
        );
      }
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (body.name !== undefined) {
      updates.name = newName;
    }

    if (body.description !== undefined) {
      updates.description = cleanText(
        body.description,
        300
      );
    }

    const booleanFields = [
      "home_enabled",
      "watch_enabled",
    ] as const;

    for (const field of booleanFields) {
      const value = getBoolean(body[field]);

      if (value !== undefined) {
        updates[field] = value;
      }
    }

    const numberFields = [
      "home_sort_order",
      "watch_sort_order",
    ] as const;

    for (const field of numberFields) {
      if (body[field] !== undefined) {
        updates[field] = getNumber(body[field]);
      }
    }

    const { data: updated, error: updateError } =
      await auth.supabase
        .from("admin_video_categories")
        .update(updates)
        .eq("name", oldName)
        .select()
        .single();

    if (updateError) {
      return errorResponse(updateError.message, 400);
    }

    // Rename the category on all its existing videos.
    if (newName !== oldName) {
      const { error: videoUpdateError } =
        await auth.supabase
          .from("admin_youtube_videos")
          .update({ category: newName })
          .eq("category", oldName);

      if (videoUpdateError) {
        await auth.supabase
          .from("admin_video_categories")
          .update({ name: oldName })
          .eq("name", newName);

        return errorResponse(
          `Category rename failed: ${videoUpdateError.message}`,
          500
        );
      }
    }

    return NextResponse.json({
      category: updated,
    });
  }

  // EDIT YOUTUBE VIDEO
  const youtubeId = cleanText(
    body.youtube_id,
    11
  );

  if (!validYoutubeId(youtubeId)) {
    return errorResponse("A valid video ID is required.");
  }

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (body.title !== undefined) {
    const title = cleanText(
      body.title,
      MAX_TITLE_LENGTH
    );

    if (!title) {
      return errorResponse("Video title cannot be empty.");
    }

    updates.title = title;
  }

  if (body.name !== undefined) {
    updates.name =
      cleanText(body.name, MAX_NAME_LENGTH) || null;
  }

  if (body.description !== undefined) {
    updates.description =
      cleanText(
        body.description,
        MAX_DESCRIPTION_LENGTH
      ) || null;
  }

  if (body.category !== undefined) {
    const category = cleanText(
      body.category,
      MAX_CATEGORY_LENGTH
    );

    if (!category) {
      return errorResponse("Choose a category.");
    }

    try {
      if (
        !(await categoryExists(auth.supabase, category))
      ) {
        return errorResponse(
          "Create this category before assigning it."
        );
      }
    } catch (error) {
      return errorResponse(
        error instanceof Error
          ? error.message
          : "Unable to check categories.",
        500
      );
    }

    updates.category = category;
  }

  const videoBooleanFields = [
    "featured",
    "is_hidden",
    "show_on_home",
    "show_on_watch",
  ] as const;

  for (const field of videoBooleanFields) {
    const value = getBoolean(body[field]);

    if (value !== undefined) {
      updates[field] = value;
    }
  }

  const { data, error } = await auth.supabase
    .from("admin_youtube_videos")
    .update(updates)
    .eq("youtube_id", youtubeId)
    .select()
    .maybeSingle();

  if (error) {
    return errorResponse(error.message, 400);
  }

  if (!data) {
    return errorResponse("Video not found.", 404);
  }

  return NextResponse.json({ video: data });
}

// =====================================================
// DELETE: DELETE CATEGORY OR YOUTUBE VIDEO
// =====================================================

export async function DELETE(request: NextRequest) {
  const auth = await authorizeAdmin(request);

  if ("error" in auth) return auth.error;

  const body = await readBody(request);

  if (!body) {
    return errorResponse("Invalid request body.");
  }

  // DELETE CATEGORY
  // Categories with assigned videos cannot be deleted.
  if (body.resource === "category") {
    const name = cleanText(
      body.name,
      MAX_CATEGORY_LENGTH
    );

    if (!name) {
      return errorResponse("Category name is required.");
    }

    const { count, error: countError } =
      await auth.supabase
        .from("admin_youtube_videos")
        .select("youtube_id", {
          count: "exact",
          head: true,
        })
        .eq("category", name);

    if (countError) {
      return errorResponse(countError.message, 500);
    }

    if ((count || 0) > 0) {
      return NextResponse.json(
        {
          error:
            "This category still has videos. Reassign or delete those videos before deleting the category.",
          videoCount: count,
        },
        { status: 409 }
      );
    }

    const { data, error } = await auth.supabase
      .from("admin_video_categories")
      .delete()
      .eq("name", name)
      .select("name")
      .maybeSingle();

    if (error) {
      return errorResponse(error.message, 400);
    }

    if (!data) {
      return errorResponse("Category not found.", 404);
    }

    return NextResponse.json({ success: true });
  }

  // DELETE YOUTUBE VIDEO
  const youtubeId = cleanText(
    body.youtube_id,
    11
  );

  if (!validYoutubeId(youtubeId)) {
    return errorResponse("A valid video ID is required.");
  }

  const { data, error } = await auth.supabase
    .from("admin_youtube_videos")
    .delete()
    .eq("youtube_id", youtubeId)
    .select("youtube_id")
    .maybeSingle();

  if (error) {
    return errorResponse(error.message, 400);
  }

  if (!data) {
    return errorResponse("Video not found.", 404);
  }

  return NextResponse.json({ success: true });
}
