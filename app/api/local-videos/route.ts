
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VIDEO_BUCKET = "palmyra-local-videos";
const THUMBNAIL_BUCKET = "palmyra-local-thumbnails";

type SupabaseClient = any;

function errorResponse(message: string) {
  return NextResponse.json(
    { error: message },
    { status: 500 }
  );
}

export async function GET(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    return errorResponse(
      "Supabase public configuration is missing."
    );
  }

  const supabase: SupabaseClient = createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const page = request.nextUrl.searchParams.get("page");

  if (page && page !== "home" && page !== "watch") {
    return NextResponse.json(
      { error: "Invalid page. Use home or watch." },
      { status: 400 }
    );
  }

  const { data: categoryRows, error: categoryError } =
    await supabase
      .from("admin_video_categories")
      .select(
        "name,description,home_enabled,watch_enabled,home_sort_order,watch_sort_order"
      );

  if (categoryError) {
    return errorResponse(categoryError.message);
  }

  const { data: videoRows, error: videoError } =
    await supabase
      .from("admin_local_videos")
      .select(
        "id,title,description,category,video_path,thumbnail_path,show_on_home,show_on_watch,is_hidden,created_at"
      )
      .eq("is_hidden", false)
      .order("created_at", { ascending: false });

  if (videoError) {
    return errorResponse(videoError.message);
  }

  const categories = (categoryRows || [])
    .filter((category: any) => {
      if (page === "home") return category.home_enabled;
      if (page === "watch") return category.watch_enabled;
      return category.home_enabled || category.watch_enabled;
    })
    .sort((a: any, b: any) => {
      if (page === "home") {
        return a.home_sort_order - b.home_sort_order;
      }

      if (page === "watch") {
        return a.watch_sort_order - b.watch_sort_order;
      }

      return a.watch_sort_order - b.watch_sort_order;
    });

  const allowedCategories = new Set(
    categories.map((category: any) => category.name)
  );

  const videos = (videoRows || [])
    .filter((video: any) => {
      if (!allowedCategories.has(video.category)) {
        return false;
      }

      if (page === "home") return video.show_on_home;
      if (page === "watch") return video.show_on_watch;

      return video.show_on_home || video.show_on_watch;
    })
    .map((video: any) => ({
      id: video.id,
      type: "local",
      title: video.title,
      name: video.title,
      description: video.description,
      category: video.category,
      thumbnail: supabase.storage
        .from(THUMBNAIL_BUCKET)
        .getPublicUrl(video.thumbnail_path).data.publicUrl,
      thumbnailUrl: supabase.storage
        .from(THUMBNAIL_BUCKET)
        .getPublicUrl(video.thumbnail_path).data.publicUrl,
      videoUrl: supabase.storage
        .from(VIDEO_BUCKET)
        .getPublicUrl(video.video_path).data.publicUrl,
      featured: false,
      show_on_home: video.show_on_home,
      show_on_watch: video.show_on_watch,
      is_hidden: video.is_hidden,
      created_at: video.created_at,
    }));

  return NextResponse.json(
    {
      videos,
      categories,
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
