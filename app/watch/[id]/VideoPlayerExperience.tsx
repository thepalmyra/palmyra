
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

type Reaction = "like" | "dislike" | null;

export default function VideoPlayerExperience({
  title,
  description,
  videoType,
  videoId,
  videoUrl,
  relatedVideos,
}: Props) {
  const [reaction, setReaction] = useState<Reaction>(null);
  const [copied, setCopied] = useState(false);
  const [shareMessage, setShareMessage] = useState("");
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(`palmyra-reaction-${videoId}`);

      if (saved === "like" || saved === "dislike") {
        setReaction(saved);
      }
    } catch {
      setReaction(null);
    }
  }, [videoId]);

  function handleReaction(next: Reaction) {
    const updated = reaction === next ? null : next;

    setReaction(updated);

    try {
      if (updated) {
        localStorage.setItem(`palmyra-reaction-${videoId}`, updated);
      } else {
        localStorage.removeItem(`palmyra-reaction-${videoId}`);
      }
    } catch {
      // Keep the current reaction in component state.
    }
  }

  async function handleShare() {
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
        // Fall through to copy-link functionality.
      }
    }

    await handleCopyLink();
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setShareMessage("Video link copied successfully.");

      window.setTimeout(() => {
        setCopied(false);
        setShareMessage("");
      }, 2500);
    } catch {
      window.prompt("Copy this video link:", window.location.href);
    }
  }

  const cleanDescription = description.trim();

  return (
    <main className="min-h-screen overflow-hidden bg-[#080808] text-white">

      {/* HEADER */}
      <header className="sticky top-0 z-50 border-b border-white/[0.07] bg-[#080808]/95 backdrop-blur-xl">
        <div className="mx-auto flex h-[68px] max-w-[1600px] items-center justify-between px-4 sm:px-7 lg:px-12">

          <Link href="/" className="group flex items-center gap-3">
            <span className="text-[22px] font-black tracking-[0.19em]">
              PALMYRA<span className="text-red-600">.</span>
            </span>
            <span className="hidden border-l border-white/15 pl-3 text-[9px] font-bold uppercase tracking-[0.28em] text-white/40 sm:block">
              Play
            </span>
          </Link>

          <Link
            href="/watch"
            className="group flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.13em] text-white/75 transition hover:border-red-500/70 hover:bg-red-600 hover:text-white"
          >
            <span className="text-base transition group-hover:-translate-x-1">
              ←
            </span>
            Back to Watch
          </Link>
        </div>
      </header>

      {/* CINEMATIC PLAYBACK AREA */}
      <section className="relative isolate overflow-hidden border-b border-white/[0.06] bg-black">

        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,rgba(130,0,0,0.15),transparent_65%)]" />

        <div className="mx-auto max-w-[1600px] px-0 sm:px-5 lg:px-10">
          <div className="relative overflow-hidden bg-black sm:rounded-b-xl sm:border-x sm:border-b sm:border-white/10">

            <div className="relative aspect-video w-full bg-black">

              {videoType === "local" && videoUrl ? (
                <video
                  key={videoUrl}
                  className="h-full w-full bg-black object-contain"
                  src={videoUrl}
                  controls
                  autoPlay
                  playsInline
                  preload="metadata"
                />
              ) : videoType === "youtube" ? (
                <iframe
                  key={videoId}
                  className="h-full w-full border-0"
                  src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`}
                  title={title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-white/50">
                  <span className="text-4xl">▶</span>
                  <p className="text-sm">Video currently unavailable</p>
                </div>
              )}

            </div>
          </div>
        </div>
      </section>

      {/* MAIN VIDEO INFORMATION */}
      <div className="mx-auto max-w-[1500px] px-4 pb-20 pt-7 sm:px-7 sm:pt-10 lg:px-12">

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-14">

          {/* LEFT CONTENT */}
          <div className="min-w-0">

            {/* VIDEO HEADING */}
            <div className="border-b border-white/[0.09] pb-6">

              <div className="mb-4 flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-2 rounded-full border border-red-500/30 bg-red-600/10 px-3 py-1.5 text-[9px] font-black uppercase tracking-[0.2em] text-red-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                  Now Playing
                </span>

                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/35">
                  PALMYRA ORIGINALS
                </span>
              </div>

              <h1 className="max-w-5xl text-2xl font-black leading-[1.15] tracking-tight sm:text-3xl lg:text-[42px]">
                {title}
              </h1>

              <p className="mt-3 text-xs font-medium tracking-wide text-white/40">
                Watch on Palmyra · Culture. Sport. Identity.
              </p>

            </div>

            {/* ACTION BAR */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.09] py-5">

              <div className="flex flex-wrap items-center gap-2">

                <button
                  type="button"
                  onClick={() => handleReaction("like")}
                  aria-pressed={reaction === "like"}
                  className={`flex items-center gap-2 rounded-full border px-4 py-2.5 text-xs font-bold transition ${
                    reaction === "like"
                      ? "border-red-500 bg-red-600 text-white"
                      : "border-white/10 bg-white/[0.035] text-white/70 hover:border-red-500/60 hover:text-white"
                  }`}
                >
                  <span className="text-base">
                    {reaction === "like" ? "♥" : "♡"}
                  </span>
                  Like
                </button>

                <button
                  type="button"
                  onClick={() => handleReaction("dislike")}
                  aria-pressed={reaction === "dislike"}
                  className={`flex items-center gap-2 rounded-full border px-4 py-2.5 text-xs font-bold transition ${
                    reaction === "dislike"
                      ? "border-white/40 bg-white/15 text-white"
                      : "border-white/10 bg-white/[0.035] text-white/70 hover:border-white/30 hover:text-white"
                  }`}
                >
                  <span className="text-base">♧</span>
                  Dislike
                </button>

              </div>

              <div className="flex flex-wrap items-center gap-2">

                <button
                  type="button"
                  onClick={handleShare}
                  className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.035] px-4 py-2.5 text-xs font-bold text-white/75 transition hover:border-red-500/60 hover:text-white"
                >
                  <span className="text-base">↗</span>
                  Share
                </button>

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.035] px-4 py-2.5 text-xs font-bold text-white/75 transition hover:border-red-500/60 hover:text-white"
                >
                  <span className="text-base">▣</span>
                  {copied ? "Copied" : "Copy Link"}
                </button>

              </div>

            </div>

            {shareMessage && (
              <p
                role="status"
                className="mt-3 text-xs font-semibold text-green-400"
              >
                {shareMessage}
              </p>
            )}

            {/* DESCRIPTION */}
            <section className="mt-8">

              <div className="mb-4 flex items-center gap-3">
                <span className="h-5 w-1 rounded-full bg-red-600" />
                <h2 className="text-sm font-black uppercase tracking-[0.18em]">
                  About this video
                </h2>
              </div>

              {cleanDescription ? (
                <div>
                  <p
                    className={`max-w-4xl whitespace-pre-wrap text-sm leading-7 text-white/65 sm:text-[15px] ${
                      descriptionExpanded ? "" : "line-clamp-4"
                    }`}
                  >
                    {cleanDescription}
                  </p>

                  {cleanDescription.length > 260 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDescriptionExpanded((value) => !value)
                      }
                      className="mt-3 text-xs font-bold uppercase tracking-wider text-red-500 transition hover:text-red-400"
                    >
                      {descriptionExpanded ? "Show Less ↑" : "Read More ↓"}
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-sm text-white/40">
                  No description available for this video.
                </p>
              )}

            </section>

          </div>

          {/* RIGHT SIDEBAR */}
          <aside className="min-w-0">

            <div className="mb-5 flex items-end justify-between gap-3">
              <div>
                <p className="mb-2 text-[9px] font-black uppercase tracking-[0.3em] text-red-500">
                  DISCOVER MORE
                </p>

                <h2 className="text-xl font-black tracking-tight">
                  More to Watch
                </h2>
              </div>

              <Link
                href="/watch"
                className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-white/45 transition hover:text-red-500"
              >
                View All →
              </Link>
            </div>

            {relatedVideos.length > 0 ? (
              <div className="space-y-3">

                {relatedVideos.map((video, index) => (
                  <Link
                    key={video.id}
                    href={video.href}
                    className="group flex gap-3 overflow-hidden rounded-lg border border-white/[0.07] bg-white/[0.025] p-2 transition hover:border-red-500/40 hover:bg-white/[0.05]"
                  >

                    <div className="relative flex aspect-video w-[42%] shrink-0 items-center justify-center overflow-hidden rounded-md bg-gradient-to-br from-[#292929] via-[#151515] to-black">

                      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(180,0,0,0.22),transparent_70%)] opacity-70 transition group-hover:opacity-100" />

                      <span className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-black/50 text-sm text-white transition group-hover:scale-110 group-hover:border-red-500 group-hover:bg-red-600">
                        ▶
                      </span>

                      <span className="absolute bottom-1.5 left-2 text-[8px] font-black tracking-[0.18em] text-white/35">
                        PALMYRA
                      </span>

                    </div>

                    <div className="flex min-w-0 flex-1 flex-col justify-center py-1">
                      <span className="mb-1 text-[8px] font-bold uppercase tracking-[0.2em] text-red-500">
                        UP NEXT · {String(index + 1).padStart(2, "0")}
                      </span>

                      <h3 className="line-clamp-3 text-xs font-bold leading-5 text-white/80 transition group-hover:text-white">
                        {video.title}
                      </h3>
                    </div>

                  </Link>
                ))}

              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-5 py-10 text-center">
                <span className="text-2xl text-white/25">▶</span>
                <p className="mt-3 text-xs font-semibold text-white/45">
                  More videos coming soon.
                </p>
              </div>
            )}

            <Link
              href="/watch"
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-5 py-3.5 text-xs font-black uppercase tracking-[0.17em] text-white transition hover:bg-red-700"
            >
              Explore Palmyra Watch
              <span>→</span>
            </Link>

          </aside>

        </div>
      </div>

      {/* FOOTER */}
      <footer className="border-t border-white/[0.07] bg-black px-4 py-7">
        <div className="mx-auto flex max-w-[1500px] flex-col items-center justify-between gap-3 sm:flex-row sm:px-7 lg:px-12">

          <Link
            href="/"
            className="text-sm font-black tracking-[0.2em] text-white/65"
          >
            PALMYRA<span className="text-red-600">.</span>
          </Link>

          <p className="text-center text-[9px] font-bold uppercase tracking-[0.28em] text-white/25">
            Culture. Sport. Identity.
          </p>

          <Link
            href="/watch"
            className="text-[10px] font-bold uppercase tracking-wider text-white/40 transition hover:text-white"
          >
            Explore Watch →
          </Link>

        </div>
      </footer>

    </main>
  );
}
