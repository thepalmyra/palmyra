
import { createClient } from "@supabase/supabase-js";
import { notFound } from "next/navigation";
import VideoPlayerExperience, {
  type RelatedVideo,
} from "./VideoPlayerExperience";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ id: string }>;
};

const RESERVED_BANNER_IDS = new Set([
  "palmyraintro1",
  "palmyraintro2",
  "palmyraintro3",
]);

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
}

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;

  if (!url || !key) return null;

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function unavailable() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#080808] px-5 text-center text-white">
      <div>
        <p className="text-xs font-black uppercase tracking-[0.35em] text-red-500">
          PALMYRA
        </p>
        <h1 className="mt-4 text-2xl font-black">Video unavailable</h1>
        <p className="mt-2 text-sm text-white/50">
          Please try again later.
        </p>
        <a
          href="/watch"
          className="mt-6 inline-flex rounded-full bg-red-600 px-6 py-3 text-xs font-black uppercase tracking-wider text-white transition hover:bg-red-700"
        >
          Back to Watch
        </a>
      </div>
    </main>
  );
}

type LocalVideoRow = {
  id: string;
  title: string | null;
  category: string | null;
  thumbnail_path: string | null;
};

type YouTubeVideoRow = {
  youtube_id: string;
  title: string | null;
  category: string | null;
};

type SupabaseClientType = NonNullable<ReturnType<typeof getSupabase>>;

function buildRelatedVideos(
  localVideos: LocalVideoRow[],
  youtubeVideos: YouTubeVideoRow[],
  currentId: string,
  currentCategory: string | null,
  db: SupabaseClientType
): RelatedVideo[] {
  const localItems: RelatedVideo[] = localVideos
    .filter((video) => video.id !== currentId)
    .map((video) => {
      const thumbnailUrl = video.thumbnail_path
        ? db.storage
            .from("palmyra-local-thumbnails")
            .getPublicUrl(video.thumbnail_path).data.publicUrl
        : "";

      return {
        id: video.id,
        title: video.title || "Palmyra Video",
        category: video.category || "Palmyra",
        thumbnailUrl,
        videoType: "local",
        href: `/watch/${video.id}`,
      };
    });

  const youtubeItems: RelatedVideo[] = youtubeVideos
    .filter((video) => video.youtube_id !== currentId)
    .map((video) => ({
      id: video.youtube_id,
      title: video.title || "Palmyra Video",
      category: video.category || "Palmyra",
      thumbnailUrl: `https://i.ytimg.com/vi/${video.youtube_id}/hqdefault.jpg`,
      videoType: "youtube",
      href: `/watch/${video.youtube_id}`,
    }));

  const allVideos = [...localItems, ...youtubeItems];

  // Prioritise videos from the current video's category.
  allVideos.sort((a, b) => {
    const aMatches =
      !!currentCategory &&
      a.category.toLowerCase() === currentCategory.toLowerCase();

    const bMatches =
      !!currentCategory &&
      b.category.toLowerCase() === currentCategory.toLowerCase();

    return Number(bMatches) - Number(aMatches);
  });

  return allVideos.slice(0, 8);
}

export default async function VideoPage({ params }: PageProps) {
  const { id } = await params;

  // The original three Home banner videos never get individual playback pages.
  if (RESERVED_BANNER_IDS.has(id)) {
    notFound();
  }

  const supabase = getSupabase();

  if (!supabase) {
    console.error("Missing Supabase server environment variables.");
    return unavailable();
  }

  // Keep a non-null client reference for all database operations below.
  const db = supabase;

  async function getRecommendations(
    currentId: string,
    currentCategory: string | null
  ) {
    const [localResult, youtubeResult] = await Promise.all([
      db
        .from("admin_local_videos")
        .select("id, title, category, thumbnail_path")
        .eq("is_hidden", false)
        .neq("id", currentId)
        .limit(30),

      db
        .from("admin_youtube_videos")
        .select("youtube_id, title, category")
        .eq("is_hidden", false)
        .neq("youtube_id", currentId)
        .limit(30),
    ]);

    if (localResult.error) {
      console.error(
        "Unable to load local recommendations:",
        localResult.error
      );
    }

    if (youtubeResult.error) {
      console.error(
        "Unable to load YouTube recommendations:",
        youtubeResult.error
      );
    }

    return buildRelatedVideos(
      (localResult.data || []) as LocalVideoRow[],
      (youtubeResult.data || []) as YouTubeVideoRow[],
      currentId,
      currentCategory,
      db
    );
  }

  // ADMIN-UPLOADED LOCAL VIDEO
  if (isUuid(id)) {
    const { data: localVideo, error } = await db
      .from("admin_local_videos")
      .select(
        "id, title, description, category, video_path, thumbnail_path, is_hidden"
      )
      .eq("id", id)
      .eq("is_hidden", false)
      .maybeSingle();

    if (error) {
      console.error("Unable to load local Admin video:", error);
      return unavailable();
    }

    if (localVideo) {
      const { data: videoUrlData } = db.storage
        .from("palmyra-local-videos")
        .getPublicUrl(localVideo.video_path);

      const thumbnailUrl = localVideo.thumbnail_path
        ? db.storage
            .from("palmyra-local-thumbnails")
            .getPublicUrl(localVideo.thumbnail_path).data.publicUrl
        : "";

      const relatedVideos = await getRecommendations(
        id,
        localVideo.category || null
      );

      return (
        <VideoPlayerExperience
          title={localVideo.title || "Palmyra Video"}
          description={localVideo.description || ""}
          category={localVideo.category || "Palmyra"}
          videoType="local"
          videoUrl={videoUrlData.publicUrl}
          thumbnailUrl={thumbnailUrl}
          videoId={id}
          relatedVideos={relatedVideos}
        />
      );
    }
  }

  // ADMIN-MANAGED YOUTUBE VIDEO
  const { data: youtubeVideo, error: youtubeError } = await db
    .from("admin_youtube_videos")
    .select("youtube_id, title, description, category, is_hidden")
    .eq("youtube_id", id)
    .eq("is_hidden", false)
    .maybeSingle();

  if (youtubeError) {
    console.error("Unable to load YouTube video:", youtubeError);
    return unavailable();
  }

  if (!youtubeVideo) {
    notFound();
  }

  const youtubeThumbnail = `https://i.ytimg.com/vi/${youtubeVideo.youtube_id}/hqdefault.jpg`;

  const relatedVideos = await getRecommendations(
    youtubeVideo.youtube_id,
    youtubeVideo.category || null
  );

  return (
    <VideoPlayerExperience
      title={youtubeVideo.title || "Palmyra Video"}
      description={youtubeVideo.description || ""}
      category={youtubeVideo.category || "Palmyra"}
      videoType="youtube"
      videoId={youtubeVideo.youtube_id}
      thumbnailUrl={youtubeThumbnail}
      relatedVideos={relatedVideos}
    />
  );
}
