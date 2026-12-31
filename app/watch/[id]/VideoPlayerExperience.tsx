
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";

export type RelatedVideo = {
  id: string;
  title: string;
  category: string;
  thumbnailUrl: string;
  videoType: "local" | "youtube";
  href: string;
};

type Props = {
  title: string;
  description: string;
  category: string;
  videoType: "local" | "youtube";
  videoId: string;
  videoUrl?: string;
  thumbnailUrl?: string;
  relatedVideos: RelatedVideo[];
};

type Reaction = "like" | "dislike" | null;

type IconName =
  | "like"
  | "dislike"
  | "bookmark"
  | "bookmark-check"
  | "share"
  | "copy"
  | "check"
  | "arrow-left"
  | "arrow-right"
  | "play";

function Icon({
  name,
  size = 18,
  className = "",
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  const paths: Record<IconName, ReactNode> = {
    like: (
      <>
        <path d="M7 10v11H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3Z" />
        <path d="M7 10 12 3a2 2 0 0 1 2 2v5h5.5a2 2 0 0 1 2 2.3l-1.2 7a2 2 0 0 1-2 1.7H7" />
      </>
    ),
    dislike: (
      <>
        <path d="M7 14V3H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3Z" />
        <path d="m7 14 5 7a2 2 0 0 0 2-2v-5h5.5a2 2 0 0 0 2-2.3l-1.2-7a2 2 0 0 0-2-1.7H7" />
      </>
    ),
    bookmark: (
      <path d="M6 4.5A2.5 2.5 0 0 1 8.5 2h7A2.5 2.5 0 0 1 18 4.5V22l-6-4-6 4V4.5Z" />
    ),
    "bookmark-check": (
      <>
        <path d="M6 4.5A2.5 2.5 0 0 1 8.5 2h7A2.5 2.5 0 0 1 18 4.5V22l-6-4-6 4V4.5Z" />
        <path d="m9 10 2 2 4-4" />
      </>
    ),
    share: (
      <>
        <circle cx="18" cy="5" r="3" />
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="19" r="3" />
        <path d="m8.7 10.7 6.6-4.4M8.7 13.3l6.6 4.4" />
      </>
    ),
    copy: (
      <>
        <rect x="8" y="8" width="13" height="13" rx="2" />
        <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    "arrow-left": <path d="m15 18-6-6 6-6M9 12h12" />,
    "arrow-right": <path d="M5 12h14m-6-6 6 6-6 6" />,
    play: <path d="m9 6 10 6-10 6V6Z" fill="currentColor" stroke="none" />,
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

function getWatchLaterList(): string[] {
  try {
    const value = localStorage.getItem("palmyra-watch-later");
    const parsed = value ? JSON.parse(value) : [];

    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function RelatedThumbnail({ video }: { video: RelatedVideo }) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <div className="group/thumb relative aspect-video w-[145px] shrink-0 overflow-hidden rounded-lg bg-[#191919] sm:w-[175px] lg:w-[43%]">
      {!imageFailed && video.thumbnailUrl ? (
        <img
          src={video.thumbnailUrl}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105"
          onError={() => setImageFailed(true)}
        />
      ) : (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_30%,rgba(190,0,0,0.38),transparent_55%),linear-gradient(135deg,#292929,#080808)]" />
      )}

      <div className="absolute inset-0 bg-black/20 transition group-hover:bg-black/5" />

      <div className="absolute inset-0 flex items-center justify-center">
        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/35 bg-black/55 text-white shadow-lg backdrop-blur-sm transition duration-300 group-hover:scale-110 group-hover:border-red-500 group-hover:bg-red-600">
          <Icon name="play" size={17} />
        </span>
      </div>

      <span className="absolute bottom-2 left-2 rounded bg-black/65 px-2 py-1 text-[8px] font-black tracking-[0.15em] text-white/75">
        PALMYRA
      </span>
    </div>
  );
}

export default function VideoPlayerExperience({
  title,
  description,
  category,
  videoType,
  videoId,
  videoUrl,
  thumbnailUrl,
  relatedVideos,
}: Props) {
  const [reaction, setReaction] = useState<Reaction>(null);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState("");
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);

  useEffect(() => {
    try {
      const savedReaction = localStorage.getItem(
        `palmyra-reaction-${videoId}`
      );

      if (savedReaction === "like" || savedReaction === "dislike") {
        setReaction(savedReaction);
      }

      setSaved(getWatchLaterList().includes(videoId));
    } catch {
      setReaction(null);
      setSaved(false);
    }
  }, [videoId]);

  function showNotice(message: string) {
    setNotice(message);

    window.setTimeout(() => {
      setNotice("");
    }, 2800);
  }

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
      showNotice("Your reaction could not be saved in this browser.");
    }
  }

  function handleWatchLater() {
    const currentList = getWatchLaterList();

    const updatedList = currentList.includes(videoId)
      ? currentList.filter((id) => id !== videoId)
      : [...currentList, videoId];

    try {
      localStorage.setItem(
        "palmyra-watch-later",
        JSON.stringify(updatedList)
      );

      const isNowSaved = updatedList.includes(videoId);
      setSaved(isNowSaved);
      showNotice(
        isNowSaved
          ? "Added to your Watch Later list."
          : "Removed from your Watch Later list."
      );
    } catch {
      showNotice("Unable to save this video in your browser.");
    }
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      showNotice("Video link copied successfully.");

      window.setTimeout(() => {
        setCopied(false);
      }, 2500);
    } catch {
      window.prompt("Copy this video link:", window.location.href);
    }
  }

  async function handleShare() {
    if (navigator.share) {
      try {
        await navigator.share({
          title,
          text: `Watch ${title} on Palmyra`,
          url: window.location.href,
        });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }
      }
    }

    await handleCopyLink();
  }

  const cleanDescription = description.trim();
  const nextVideo = relatedVideos[0];

  return (
    <main className="min-h-screen overflow-x-hidden bg-[#080808] text-white">
      {/* HEADER */}
      <header className="sticky top-0 z-50 border-b border-white/[0.07] bg-[#080808]/95 backdrop-blur-xl">
        <div className="mx-auto flex h-[62px] max-w-[1600px] items-center justify-between px-4 sm:h-[70px] sm:px-7 lg:px-12">
          <Link href="/" className="flex items-center gap-3">
            <span className="text-[19px] font-black tracking-[0.17em] sm:text-[22px]">
              PALMYRA<span className="text-red-600">.</span>
            </span>
            <span className="hidden border-l border-white/15 pl-3 text-[9px] font-bold uppercase tracking-[0.28em] text-white/40 sm:block">
              Play
            </span>
          </Link>

          <Link
            href="/watch"
            className="group inline-flex min-h-10 items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 text-[10px] font-bold uppercase tracking-[0.1em] text-white/75 transition hover:border-red-500/70 hover:bg-red-600 hover:text-white sm:px-5 sm:text-[11px]"
          >
            <Icon
              name="arrow-left"
              size={15}
              className="transition group-hover:-translate-x-1"
            />
            Back to Watch
          </Link>
        </div>
      </header>

      {/* VIDEO PLAYER */}
      <section className="relative isolate overflow-hidden border-b border-white/[0.06] bg-black">
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,rgba(130,0,0,0.17),transparent_65%)]" />

        <div className="mx-auto max-w-[1600px] px-0 sm:px-5 lg:px-10">
          <div className="relative overflow-hidden bg-black sm:rounded-b-xl sm:border-x sm:border-b sm:border-white/10">
            <div className="relative aspect-video w-full bg-black">
              {videoType === "local" && videoUrl ? (
                <video
                  key={videoUrl}
                  className="h-full w-full bg-black object-contain"
                  src={videoUrl}
                  poster={thumbnailUrl || undefined}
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
                  <Icon name="play" size={38} />
                  <p className="text-sm">Video currently unavailable</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* MAIN CONTENT */}
      <div className="mx-auto max-w-[1500px] px-4 pb-16 pt-6 sm:px-7 sm:pb-20 sm:pt-9 lg:px-12">
        <div className="grid grid-cols-1 gap-9 lg:grid-cols-[minmax(0,1fr)_350px] lg:gap-12 xl:grid-cols-[minmax(0,1fr)_380px]">
          {/* LEFT CONTENT */}
          <div className="min-w-0">
            {/* VIDEO TITLE */}
            <div className="border-b border-white/[0.09] pb-5 sm:pb-6">
              <div className="mb-3 flex flex-wrap items-center gap-2.5 sm:mb-4">
                <span className="inline-flex items-center gap-2 rounded-full border border-red-500/30 bg-red-600/10 px-3 py-1.5 text-[9px] font-black uppercase tracking-[0.18em] text-red-400">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
                  Now Playing
                </span>

                <span className="rounded-full border border-white/10 px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-white/45">
                  {category || "Palmyra"}
                </span>
              </div>

              <h1 className="max-w-5xl text-[25px] font-black leading-[1.16] tracking-tight sm:text-3xl lg:text-[42px]">
                {title}
              </h1>

              <p className="mt-3 text-[11px] font-medium tracking-wide text-white/40 sm:text-xs">
                Watch on Palmyra · Culture. Sport. Identity.
              </p>
            </div>

            {/* ACTIONS */}
            <div className="border-b border-white/[0.09] py-4 sm:py-5">
              <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleReaction("like")}
                    aria-pressed={reaction === "like"}
                    aria-label="Like this video"
                    className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full border px-4 text-xs font-bold transition active:scale-95 ${
                      reaction === "like"
                        ? "border-red-500 bg-red-600 text-white"
                        : "border-white/10 bg-white/[0.035] text-white/75 hover:border-red-500/60 hover:text-white"
                    }`}
                  >
                    <Icon name="like" size={17} />
                    Like
                  </button>

                  <button
                    type="button"
                    onClick={() => handleReaction("dislike")}
                    aria-pressed={reaction === "dislike"}
                    aria-label="Dislike this video"
                    className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full border px-4 text-xs font-bold transition active:scale-95 ${
                      reaction === "dislike"
                        ? "border-white/40 bg-white/15 text-white"
                        : "border-white/10 bg-white/[0.035] text-white/75 hover:border-white/30 hover:text-white"
                    }`}
                  >
                    <Icon name="dislike" size={17} />
                    Dislike
                  </button>

                  <button
                    type="button"
                    onClick={handleWatchLater}
                    aria-pressed={saved}
                    aria-label={
                      saved ? "Remove from Watch Later" : "Save to Watch Later"
                    }
                    className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full border px-4 text-xs font-bold transition active:scale-95 ${
                      saved
                        ? "border-red-500/50 bg-red-600/10 text-red-400"
                        : "border-white/10 bg-white/[0.035] text-white/75 hover:border-red-500/60 hover:text-white"
                    }`}
                  >
                    <Icon
                      name={saved ? "bookmark-check" : "bookmark"}
                      size={17}
                    />
                    {saved ? "Saved" : "Watch Later"}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleShare}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/10 bg-white/[0.035] px-4 text-xs font-bold text-white/75 transition hover:border-red-500/60 hover:text-white active:scale-95"
                  >
                    <Icon name="share" size={17} />
                    Share
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full border px-4 text-xs font-bold transition active:scale-95 ${
                      copied
                        ? "border-green-500/40 bg-green-500/10 text-green-400"
                        : "border-white/10 bg-white/[0.035] text-white/75 hover:border-red-500/60 hover:text-white"
                    }`}
                  >
                    <Icon name={copied ? "check" : "copy"} size={17} />
                    {copied ? "Copied" : "Copy Link"}
                  </button>
                </div>
              </div>

              {notice && (
                <p
                  role="status"
                  aria-live="polite"
                  className="mt-3 text-xs font-semibold text-green-400"
                >
                  {notice}
                </p>
              )}
            </div>

            {/* DESCRIPTION */}
            <section className="mt-7 sm:mt-8">
              <div className="mb-4 flex items-center gap-3">
                <span className="h-5 w-1 rounded-full bg-red-600" />
                <h2 className="text-xs font-black uppercase tracking-[0.2em] sm:text-sm">
                  About this video
                </h2>
              </div>

              {cleanDescription ? (
                <div>
                  <p
                    className={`max-w-4xl whitespace-pre-wrap text-[13px] leading-7 text-white/65 sm:text-[15px] ${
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
                      className="mt-3 min-h-9 text-xs font-black uppercase tracking-wider text-red-500 transition hover:text-red-400"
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

            {/* NEXT VIDEO ON MOBILE */}
            {nextVideo && (
              <div className="mt-8 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3 sm:p-4 lg:hidden">
                <p className="mb-3 text-[9px] font-black uppercase tracking-[0.22em] text-red-500">
                  Up Next
                </p>

                <Link
                  href={nextVideo.href}
                  className="group flex items-center gap-3"
                >
                  <RelatedThumbnail video={nextVideo} />

                  <div className="min-w-0 flex-1">
                    <p className="mb-1 text-[9px] font-bold uppercase tracking-wider text-white/40">
                      {nextVideo.category}
                    </p>
                    <h3 className="line-clamp-2 text-xs font-bold leading-5 text-white/85 group-hover:text-white">
                      {nextVideo.title}
                    </h3>
                    <span className="mt-2 inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-red-500">
                      Play Next <Icon name="arrow-right" size={12} />
                    </span>
                  </div>
                </Link>
              </div>
            )}
          </div>

          {/* DESKTOP MORE TO WATCH */}
          <aside className="hidden min-w-0 lg:block">
            <div className="mb-5 flex items-end justify-between gap-3">
              <div>
                <p className="mb-2 text-[9px] font-black uppercase tracking-[0.3em] text-red-500">
                  Discover More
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
                    key={`${video.videoType}-${video.id}`}
                    href={video.href}
                    className="group flex gap-3 overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.025] p-2 transition hover:border-red-500/40 hover:bg-white/[0.05]"
                  >
                    <RelatedThumbnail video={video} />

                    <div className="flex min-w-0 flex-1 flex-col justify-center py-1">
                      <span className="mb-1 text-[8px] font-black uppercase tracking-[0.18em] text-red-500">
                        Up Next · {String(index + 1).padStart(2, "0")}
                      </span>

                      <h3 className="line-clamp-3 text-xs font-bold leading-5 text-white/85 transition group-hover:text-white">
                        {video.title}
                      </h3>

                      <span className="mt-1.5 truncate text-[9px] font-semibold uppercase tracking-wider text-white/35">
                        {video.category}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-5 py-10 text-center">
                <Icon
                  name="play"
                  size={25}
                  className="mx-auto text-white/25"
                />
                <p className="mt-3 text-xs font-semibold text-white/45">
                  More videos coming soon.
                </p>
              </div>
            )}

            <Link
              href="/watch"
              className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-5 py-3.5 text-xs font-black uppercase tracking-[0.17em] text-white transition hover:bg-red-700"
            >
              Explore Palmyra Watch
              <Icon name="arrow-right" size={16} />
            </Link>
          </aside>
        </div>

        {/* MOBILE MORE TO WATCH */}
        <section className="mt-10 lg:hidden">
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <p className="mb-2 text-[9px] font-black uppercase tracking-[0.3em] text-red-500">
                Discover More
              </p>
              <h2 className="text-xl font-black tracking-tight">
                More to Watch
              </h2>
            </div>

            <Link
              href="/watch"
              className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-white/50 transition hover:text-red-500"
            >
              View All →
            </Link>
          </div>

          {relatedVideos.length > 0 ? (
            <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 sm:-mx-7 sm:px-7">
              {relatedVideos.map((video, index) => (
                <Link
                  key={`${video.videoType}-${video.id}`}
                  href={video.href}
                  className="group w-[250px] shrink-0 snap-start overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.025] transition hover:border-red-500/40 sm:w-[280px]"
                >
                  <div className="relative aspect-video overflow-hidden bg-[#151515]">
                    {video.thumbnailUrl ? (
                      <img
                        src={video.thumbnailUrl}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                        onError={(event) => {
                          event.currentTarget.style.opacity = "0";
                        }}
                      />
                    ) : (
                      <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_30%,rgba(190,0,0,0.38),transparent_55%),linear-gradient(135deg,#292929,#080808)]" />
                    )}

                    <div className="absolute inset-0 flex items-center justify-center bg-black/10">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/35 bg-black/55 text-white transition group-hover:border-red-500 group-hover:bg-red-600">
                        <Icon name="play" size={17} />
                      </span>
                    </div>
                  </div>

                  <div className="p-3">
                    <p className="mb-1.5 text-[9px] font-black uppercase tracking-wider text-red-500">
                      Up Next · {String(index + 1).padStart(2, "0")}
                    </p>
                    <h3 className="line-clamp-2 text-xs font-bold leading-5 text-white/85 group-hover:text-white">
                      {video.title}
                    </h3>
                    <p className="mt-2 truncate text-[9px] font-semibold uppercase tracking-wider text-white/35">
                      {video.category}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-white/10 p-5 text-center text-xs text-white/40">
              More videos coming soon.
            </p>
          )}

          <Link
            href="/watch"
            className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-lg bg-red-600 px-5 py-3 text-xs font-black uppercase tracking-[0.15em] text-white transition hover:bg-red-700"
          >
            Explore Palmyra Watch
            <Icon name="arrow-right" size={16} />
          </Link>
        </section>
      </div>

      {/* FOOTER */}
      <footer className="border-t border-white/[0.07] bg-black px-4 py-7 sm:px-7 lg:px-12">
        <div className="mx-auto flex max-w-[1500px] flex-col items-center justify-between gap-3 sm:flex-row">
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
