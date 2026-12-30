
import { videos, type VideoItem } from "@/lib/videos";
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
        <p className="text-xs font-bold uppercase tracking-[0.35em] text-red-500">
          PALMYRA
        </p>
        <h1 className="mt-4 text-2xl font-bold">Video unavailable</h1>
        <p className="mt-2 text-sm text-white/50">
          Please try again later.
        </p>
      </div>
    </main>
  );
}

export default async function VideoPage({ params }: PageProps) {
  const { id } = await params;

  // 1. Original VS Code-managed Palmyra banner videos.
  // These remain separate from Admin-managed videos.
  const localVideo = videos.find(
    (item) => item.id === id && item.type === "local"
  );

  if (localVideo) {
    const supabase = getSupabase();

    if (!supabase) return unavailable();

    const { data } = supabase.storage
      .from("original-home-watch-banners")
      .getPublicUrl(`${localVideo.id}.mp4`);

    const description =
      (localVideo as VideoItem & { description?: string }).description || "";

    return (
      <VideoPlayerExperience
        title={localVideo.title || "Palmyra Video"}
        description={description}
        videoType="local"
        videoUrl={data.publicUrl}
        videoId={id}
        relatedVideos={[]}
      />
    );
  }

  // 2. Supabase server configuration.
  const supabase = getSupabase();

  if (!supabase) {
    console.error("Missing Supabase server environment variables.");
    return unavailable();
  }

  // 3. Admin-uploaded local videos.
  if (isUuid(id)) {
    const { data: localAdminVideo, error: localError } = await supabase
      .from("admin_local_videos")
      .select("id, title, description, video_path, is_hidden")
      .eq("id", id)
      .eq("is_hidden", false)
      .maybeSingle();

    if (localError) {
      console.error("Unable to load local Admin video:", localError);
      return unavailable();
    }

    if (localAdminVideo) {
      const { data: videoUrlData } = supabase.storage
        .from("palmyra-local-videos")
        .getPublicUrl(localAdminVideo.video_path);

      const { data: relatedData } = await supabase
        .from("admin_local_videos")
        .select("id, title")
        .eq("is_hidden", false)
        .neq("id", id)
        .limit(8);

      const relatedVideos: RelatedVideo[] = (relatedData || []).map(
        (item) => ({
          id: item.id,
          title: item.title || "Palmyra Video",
          href: `/watch/${item.id}`,
        })
      );

      return (
        <VideoPlayerExperience
          title={localAdminVideo.title || "Palmyra Video"}
          description={localAdminVideo.description || ""}
          videoType="local"
          videoUrl={videoUrlData.publicUrl}
          videoId={id}
          relatedVideos={relatedVideos}
        />
      );
    }
  }

  // 4. Admin-managed YouTube videos.
  const { data: youtubeVideo, error: youtubeError } = await supabase
    .from("admin_youtube_videos")
    .select("youtube_id, title, description, is_hidden")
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

  const { data: relatedYoutubeData } = await supabase
    .from("admin_youtube_videos")
    .select("youtube_id, title")
    .eq("is_hidden", false)
    .neq("youtube_id", id)
    .limit(8);

  const relatedVideos: RelatedVideo[] = (relatedYoutubeData || []).map(
    (item) => ({
      id: item.youtube_id,
      title: item.title || "Palmyra Video",
      href: `/watch/${item.youtube_id}`,
    })
  );

  return (
    <VideoPlayerExperience
      title={youtubeVideo.title || "Palmyra Video"}
      description={youtubeVideo.description || ""}
      videoType="youtube"
      videoId={youtubeVideo.youtube_id}
      relatedVideos={relatedVideos}
    />
  );
}
