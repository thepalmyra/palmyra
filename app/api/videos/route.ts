
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SupabaseClient = any;

export async function GET(request: NextRequest) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();

    if (!url || !secretKey) {
      return NextResponse.json(
        { error: "Video service is not configured." },
        { status: 503 }
      );
    }

    const page = request.nextUrl.searchParams.get("page");

    if (page && page !== "home" && page !== "watch") {
      return NextResponse.json(
        { error: "Invalid page. Use home or watch." },
        { status: 400 }
      );
    }

    const supabase: SupabaseClient = createClient(url, secretKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const { data: categoryRows, error: categoryError } =
      await supabase
        .from("admin_video_categories")
        .select(
          "name,description,home_enabled,watch_enabled,home_sort_order,watch_sort_order"
        );

    if (categoryError) {
      console.error("Video categories query failed:", categoryError.message);

      return NextResponse.json(
        { error: "Unable to load video categories." },
        { status: 500 }
      );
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

    let videoQuery = supabase
      .from("admin_youtube_videos")
      .select(
        "youtube_id,title,name,description,category,featured,is_hidden,show_on_home,show_on_watch,created_at"
      )
      .eq("is_hidden", false)
      .order("created_at", { ascending: false });

    if (page === "home") {
      videoQuery = videoQuery.eq("show_on_home", true);
    } else if (page === "watch") {
      videoQuery = videoQuery.eq("show_on_watch", true);
    }

    const { data, error } = await videoQuery;

    if (error) {
      console.error("Public videos query failed:", error.message);

      return NextResponse.json(
        { error: "Unable to load videos." },
        { status: 500 }
      );
    }

    const videos = (data || [])
      .filter((video: any) => allowedCategories.has(video.category))
      .map((video: any) => ({
        id: video.youtube_id,
        type: "youtube",
        title: video.title,
        name: video.name ?? undefined,
        description: video.description ?? undefined,
        category: video.category,
        featured: video.featured,
        youtubeId: video.youtube_id,
        youtubeUrl: `https://www.youtube.com/watch?v=${video.youtube_id}`,
        show_on_home: video.show_on_home,
        show_on_watch: video.show_on_watch,
      }));

    return NextResponse.json(
      { videos, categories },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("Public videos API error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 }
    );
  }
}
