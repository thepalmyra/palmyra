
import { videos } from "@/lib/videos";
import { createClient } from "@supabase/supabase-js";
import { notFound } from "next/navigation";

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

export default async function VideoPage({ params }: PageProps) {
  const { id } = await params;

  // 1. Existing VS Code-managed local banner videos.
  const localVideo = videos.find(
    (item) => item.id === id && item.type === "local"
  );

  if (localVideo) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black p-4">
        <div className="aspect-video w-full max-w-7xl">
          <video
            className="h-full w-full rounded-xl object-contain"
            src={`/videos/${localVideo.id}.mp4`}
            controls
            autoPlay
            playsInline
          />
        </div>
      </main>
    );
  }

  // 2. Supabase configuration.
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !supabaseKey) {
    console.error("Missing Supabase server environment variables.");

    return (
      <main className="flex min-h-screen items-center justify-center bg-black p-4 text-white">
        <p>Video service is temporarily unavailable. Please try again.</p>
      </main>
    );
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  // 3. Only UUID IDs should be checked against admin_local_videos.
  // YouTube IDs such as WZJlyDGxK44 must skip this query.
  if (isUuid(id)) {
    const { data: localAdminVideo, error: localError } = await supabase
      .from("admin_local_videos")
      .select("id, title, video_path, is_hidden")
      .eq("id", id)
      .eq("is_hidden", false)
      .maybeSingle();

    if (localError) {
      console.error("Unable to load local Admin video:", localError);

      return (
        <main className="flex min-h-screen items-center justify-center bg-black p-4 text-white">
          <p>Unable to load this video. Please try again.</p>
        </main>
      );
    }

    if (localAdminVideo) {
      const { data: videoUrlData } = supabase.storage
        .from("palmyra-local-videos")
        .getPublicUrl(localAdminVideo.video_path);

      return (
        <main className="flex min-h-screen items-center justify-center bg-black p-4">
          <div className="w-full max-w-7xl">
            <div className="aspect-video overflow-hidden rounded-xl bg-[#111]">
              <video
                className="h-full w-full object-contain"
                src={videoUrlData.publicUrl}
                controls
                autoPlay
                playsInline
              />
            </div>

            <h1 className="mt-5 text-xl font-bold text-white sm:text-2xl">
              {localAdminVideo.title || "Palmyra Video"}
            </h1>
          </div>
        </main>
      );
    }
  }

  // 4. Check Admin-managed YouTube videos.
  const { data: youtubeVideo, error: youtubeError } = await supabase
    .from("admin_youtube_videos")
    .select("youtube_id, title, is_hidden")
    .eq("youtube_id", id)
    .eq("is_hidden", false)
    .maybeSingle();

  if (youtubeError) {
    console.error("Unable to load YouTube video:", youtubeError);

    return (
      <main className="flex min-h-screen items-center justify-center bg-black p-4 text-white">
        <p>Unable to load this video. Please try again.</p>
      </main>
    );
  }

  if (!youtubeVideo) {
    notFound();
  }

  // 5. YouTube player.
  return (
    <main className="flex min-h-screen items-center justify-center bg-black p-4">
      <div className="w-full max-w-7xl">
        <div className="aspect-video overflow-hidden rounded-xl bg-[#111]">
          <iframe
            className="h-full w-full"
            src={`https://www.youtube-nocookie.com/embed/${youtubeVideo.youtube_id}?autoplay=1`}
            title={youtubeVideo.title || "Palmyra video"}
            allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        </div>

        <h1 className="mt-5 text-xl font-bold text-white sm:text-2xl">
          {youtubeVideo.title || "Palmyra Video"}
        </h1>
      </div>
    </main>
  );
}
