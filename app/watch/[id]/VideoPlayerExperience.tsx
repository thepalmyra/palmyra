
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export type RelatedVideo = {
  id: string;
  title: string;
  href: string;
};

type Props = {
  title: string;
  description: string;
  videoType: "local" | "youtube";
  videoId: string;
  videoUrl?: string;
  relatedVideos: RelatedVideo[];
};

export default function VideoPlayerExperience({
  title,
  description,
  videoType,
  videoId,
  videoUrl,
  relatedVideos,
}: Props) {
  const [liked, setLiked] = useState(false);
  const [copied, setCopied] = useState(false);

  const shareUrl =
    typeof window !== "undefined"
      ? window.location.href
      : `/watch/${videoId}`;

  useEffect(() => {
    try {
      setLiked(localStorage.getItem(`palmyra-like-${videoId}`) === "true");
    } catch {
      setLiked(false);
    }
  }, [videoId]);

  function toggleLike() {
    const next = !liked;
    setLiked(next);

    try {
      localStorage.setItem(`palmyra-like-${videoId}`, String(next));
    } catch {
      // The like remains available for this session if storage is blocked.
    }
  }

  async function shareVideo() {
    const url = window.location.href;

    if (navigator.share) {
      try {
        await navigator.share({
          title,
          text: `Watch ${title} on Palmyra`,
          url,
        });
        return;
      } catch {
        // Continue to clipboard fallback if native sharing is cancelled
        // or unavailable.
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      window.prompt("Copy this video link:", url);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      window.prompt("Copy this video link:", window.location.href);
    }
  }

  return (
    <main className="min-h-screen bg-[#080808] text-white">
      {/* TOP NAVIGATION */}
      <header className="border-b border-white/[0.08] bg-black/90">
        <div className="mx-auto flex h-16 max-w-[1500px] items-center justify-between px-4 sm:px-7 lg:px-10">
          <Link
            href="/"
            className="text-xl font-black tracking-[0.2em] text-white"
          >
            PALMYRA<span className="text-red-600">.</span>
          </Link>

          <Link
            href="/watch"
            className="rounded-full border border-white/15 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white/75 transition hover:border-red-500 hover:text-white"
          >
            <span aria-hidden="true">← </span>
            Back to Watch
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] px-4 pb-16 pt-5 sm:px-7 sm:pt-8 lg:px-10">
        {/* VIDEO PLAYER */}
        <section className="overflow-hidden rounded-xl border border-white/10 bg-[#111] shadow-2xl shadow-black/50">
          <div className="relative aspect-video w-full bg-black">
            {videoType === "local" && videoUrl ? (
              <video
                key={videoUrl}
                className="h-full w-full object-contain"
                src={videoUrl}
                controls
                autoPlay
                playsInline
                preload="metadata"
              />
            ) : videoType === "youtube" ? (
              <iframe
                className="h-full w-full"
                src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`}
                title={title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-white/50">
                Video is currently unavailable.
              </div>
            )}
          </div>
        </section>

        {/* VIDEO TITLE AND ACTIONS */}
        <section className="mt-6 flex flex-col justify-between gap-5 border-b border-white/10 pb-6 lg:flex-row lg:items-start">
          <div className="min-w-0">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.35em] text-red-500">
              PALMYRA ORIGINALS · NOW PLAYING
            </p>

            <h1 className="text-2xl font-black leading-tight tracking-tight sm:text-3xl lg:text-4xl">
              {title}
            </h1>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleLike}
              aria-pressed={liked}
              className={`flex items-center gap-2 rounded-full border px-5 py-3 text-sm font-bold transition ${
                liked
                  ? "border-red-500 bg-red-600 text-white"
                  : "border-white/15 bg-white/[0.04] text-white hover:border-red-500"
              }`}
            >
              <span aria-hidden="true">{liked ? "♥" : "♡"}</span>
              {liked ? "Liked" : "Like"}
            </button>

            <button
              type="button"
              onClick={shareVideo}
              className="flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-5 py-3 text-sm font-bold transition hover:border-red-500"
            >
              <span aria-hidden="true">↗</span>
              Share
            </button>

            <button
              type="button"
              onClick={copyLink}
              className="flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-5 py-3 text-sm font-bold transition hover:border-red-500"
            >
              <span aria-hidden="true">▣</span>
              {copied ? "Copied!" : "Copy Link"}
            </button>
          </div>
        </section>

        {/* DESCRIPTION — ONLY ON THIS PLAYBACK PAGE */}
        <section className="mt-6 max-w-4xl">
          <h2 className="mb-3 text-xs font-black uppercase tracking-[0.25em] text-white/50">
            About this video
          </h2>

          {description.trim() ? (
            <p className="whitespace-pre-wrap text-sm leading-7 text-white/70 sm:text-base">
              {description}
            </p>
          ) : (
            <p className="text-sm text-white/40">
              No description available for this video.
            </p>
          )}
        </section>

        {/* RELATED VIDEOS */}
        {relatedVideos.length > 0 && (
          <section className="mt-12">
            <div className="mb-5 flex items-end justify-between gap-4">
              <div>
                <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.3em] text-red-500">
                  KEEP WATCHING
                </p>
                <h2 className="text-xl font-black sm:text-2xl">
                  More to Watch
                </h2>
              </div>

              <Link
                href="/watch"
                className="text-xs font-bold uppercase tracking-wider text-white/60 transition hover:text-red-500"
              >
                View All →
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {relatedVideos.map((video) => (
                <Link
                  key={video.id}
                  href={video.href}
                  className="group overflow-hidden rounded-lg border border-white/[0.08] bg-[#111] transition hover:border-red-500/60"
                >
                  <div className="relative flex aspect-video items-center justify-center bg-gradient-to-br from-[#202020] to-black">
                    <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-black/40 text-lg transition group-hover:scale-110 group-hover:border-red-500 group-hover:bg-red-600">
                      ▶
                    </span>
                    <span className="absolute bottom-2 left-2 text-[9px] font-black uppercase tracking-[0.2em] text-white/40">
                      PALMYRA
                    </span>
                  </div>

                  <div className="p-3">
                    <h3 className="line-clamp-2 text-sm font-bold leading-5 text-white/85 transition group-hover:text-white">
                      {video.title}
                    </h3>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>

      <footer className="border-t border-white/[0.08] px-4 py-7 text-center">
        <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-white/30">
          PALMYRA · CULTURE. SPORT. IDENTITY.
        </p>
      </footer>
    </main>
  );
}
