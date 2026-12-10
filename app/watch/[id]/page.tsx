
import { videos } from "@/lib/videos";
import { createClient } from "@supabase/supabase-js";
import { notFound } from "next/navigation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function VideoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  // 1. Keep the original VS Code-managed banner videos working.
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

  // 2. Connect to Supabase for Admin-managed videos.
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Supabase server environment variables are missing.");
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  // 3. Check whether this is an Admin-uploaded local video.
  const { data: localAdminVideo, error: localError } = await supabase
    .from("admin_local_videos")
    .select("id, title, video_path, is_hidden")
    .eq("id", id)
    .eq("is_hidden", false)
    .maybeSingle();

  if (localError) {
    console.error("Unable to load local Admin video:", localError);
    throw new Error("Unable to load this video.");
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

  // 4. If it isn't a local video, check Admin-managed YouTube videos.
  const { data: youtubeVideo, error: youtubeError } = await supabase
    .from("admin_youtube_videos")
    .select("youtube_id, title, is_hidden")
    .eq("youtube_id", id)
    .eq("is_hidden", false)
    .maybeSingle();

  if (youtubeError) {
    console.error("Unable to load YouTube video:", youtubeError);
    throw new Error("Unable to load this video.");
  }

  if (!youtubeVideo) {
    notFound();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-black p-4">
      <div className="w-full max-w-7xl">
        <div className="aspect-video overflow-hidden rounded-xl bg-[#111]">
          <iframe
            className="h-full w-full"
            src={`https://www.youtube.com/embed/${youtubeVideo.youtube_id}?autoplay=1`}
            title={youtubeVideo.title || "Palmyra video"}
            allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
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
