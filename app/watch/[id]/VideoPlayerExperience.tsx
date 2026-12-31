
"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createClient } from "@/lib/supabase/client";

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

type LegacyVideo = {
  id: string;
  type: "local" | "youtube";
};

const LEGACY_KEY = "palmyra-watch-later";

function getLegacyList(): string[] {
  try {
    const value = localStorage.getItem(LEGACY_KEY);
    const parsed = value ? JSON.parse(value) : [];

    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function setLegacyList(ids: string[]) {
  try {
    localStorage.setItem(LEGACY_KEY, JSON.stringify(ids));
  } catch {
    // Browser storage may be disabled.
  }
}

function Icon({
  name,
  size = 20,
}: {
  name:
    | "like"
    | "dislike"
    | "bookmark"
    | "bookmark-check"
    | "share"
    | "copy"
    | "check"
    | "arrow-left"
    | "arrow-right"
    | "play"
    | "film"
    | "alert";
  size?: number;
}) {
  const paths: Record<string, ReactNode> = {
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
    film: (
      <>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M7 4v16M17 4v16M3 9h4m-4 6h4m10-6h4m-4 6h4" />
      </>
    ),
    alert: (
      <>
        <path d="M12 3 2.8 19a1.5 1.5 0 0 0 1.3 2.2h15.8a1.5 1.5 0 0 0 1.3-2.2L12 3Z" />
        <path d="M12 9v4m0 3h.01" />
      </>
    ),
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
      aria-hidden="true"
      className="shrink-0"
    >
      {paths[name]}
    </svg>
  );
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

      <div className="absolute inset-0 bg-black/20" />

      <div className="absolute inset-0 flex items-center justify-center">
        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/35 bg-black/60 text-white transition group-hover:scale-110 group-hover:border-red-500 group-hover:bg-red-600">
          <Icon name="play" size={17} />
        </span>
      </div>

      <span className="absolute bottom-2 left-2 rounded bg-black/70 px-2 py-1 text-[8px] font-black tracking-[0.15em] text-white/80">
        PALMYRA
      </span>
    </div>
  );
}

async function getPublishedVideos(): Promise<LegacyVideo[]> {
  const endpoints = [
    { url: "/api/videos?page=watch", type: "youtube" as const },
    { url: "/api/local-videos?page=watch", type: "local" as const },
  ];

  const results = await Promise.all(
    endpoints.map(async ({ url, type }): Promise<LegacyVideo[]> => {
      try {
        const response = await fetch(url, { cache: "no-store" });

        if (!response.ok) return [];

        const json = await response.json();
        const videos = Array.isArray(json)
          ? json
          : json.videos ?? json.data ?? [];

        if (!Array.isArray(videos)) return [];

        return videos
          .map((video: Record<string, unknown>): LegacyVideo => ({
            id: String(
              video.id ?? video.youtube_id ?? video.youtubeId ?? ""
            ),
            type,
          }))
          .filter((video: LegacyVideo) => video.id.length > 0);
      } catch {
        return [];
      }
    })
  );

  return results.flat();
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
  const supabase = useMemo(() => createClient(), []);

  const [reaction, setReaction] = useState<Reaction>(null);
  const [saved, setSaved] = useState(false);
  const [savedReady, setSavedReady] = useState(false);
  const [signedInUserId, setSignedInUserId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState("");
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [localVideoFailed, setLocalVideoFailed] = useState(false);

  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = useCallback((message: string) => {
    setNotice(message);

    if (noticeTimer.current) {
      clearTimeout(noticeTimer.current);
    }

    noticeTimer.current = setTimeout(() => {
      setNotice("");
      noticeTimer.current = null;
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadState() {
      setSavedReady(false);

      try {
        const savedReaction = localStorage.getItem(
          `palmyra-reaction-${videoType}-${videoId}`
        );

        if (active) {
          setReaction(
            savedReaction === "like" || savedReaction === "dislike"
              ? savedReaction
              : null
          );
        }
      } catch {
        if (active) setReaction(null);
      }

      try {
        const {
          data: { user },
          error,
        } = await supabase.auth.getUser();

        if (error) throw error;
        if (!active) return;

        if (!user) {
          setSignedInUserId(null);
          setSaved(getLegacyList().includes(videoId));
          setSavedReady(true);
          return;
        }

        setSignedInUserId(user.id);

        const { data, error: savedError } = await supabase
          .from("watch_later_items")
          .select("id")
          .eq("user_id", user.id)
          .eq("video_id", videoId)
          .eq("video_type", videoType)
          .maybeSingle();

        if (savedError) throw savedError;
        if (!active) return;

        setSaved(Boolean(data));
        setSavedReady(true);

        // Migrate older browser-only saves when the video type is unambiguous.
        const legacyIds = getLegacyList();

        if (legacyIds.length > 0) {
          const published = await getPublishedVideos();

          if (!active) return;

          const remaining: string[] = [];

          for (const legacyId of legacyIds) {
            const matches = published.filter(
              (video) => video.id === legacyId
            );

            if (matches.length !== 1) {
              remaining.push(legacyId);
              continue;
            }

            const match = matches[0];

            const { error: migrationError } = await supabase
              .from("watch_later_items")
              .upsert(
                {
                  user_id: user.id,
                  video_id: match.id,
                  video_type: match.type,
                },
                {
                  onConflict: "user_id,video_type,video_id",
                  ignoreDuplicates: true,
                }
              );

            if (migrationError) remaining.push(legacyId);
          }

          if (!active) return;

          setLegacyList(remaining);

          if (legacyIds.includes(videoId)) {
            const { data: refreshed, error: refreshError } = await supabase
              .from("watch_later_items")
              .select("id")
              .eq("user_id", user.id)
              .eq("video_id", videoId)
              .eq("video_type", videoType)
              .maybeSingle();

            if (!refreshError && active) {
              setSaved(Boolean(refreshed));
            }
          }
        }
      } catch (error) {
        console.error("Unable to load Watch Later state:", error);

        if (active) {
          setSignedInUserId(null);
          setSaved(getLegacyList().includes(videoId));
          setSavedReady(true);
        }
      }
    }

    void loadState();

    return () => {
      active = false;
    };
  }, [supabase, videoId, videoType]);

  function handleReaction(next: Reaction) {
    const updated = reaction === next ? null : next;

    setReaction(updated);

    try {
      const key = `palmyra-reaction-${videoType}-${videoId}`;

      if (updated) {
        localStorage.setItem(key, updated);
      } else {
        localStorage.removeItem(key);
      }
    } catch {
      showNotice("Your reaction could not be saved in this browser.");
    }
  }

  async function handleWatchLater() {
    if (saving || !savedReady) return;

    setSaving(true);

    try {
      if (signedInUserId) {
        if (saved) {
          const { error } = await supabase
            .from("watch_later_items")
            .delete()
            .eq("user_id", signedInUserId)
            .eq("video_id", videoId)
            .eq("video_type", videoType);

          if (error) throw error;

          setSaved(false);
          showNotice("Removed from your Watch Later list.");
        } else {
          const { error } = await supabase
            .from("watch_later_items")
            .upsert(
              {
                user_id: signedInUserId,
                video_id: videoId,
                video_type: videoType,
              },
              {
                onConflict: "user_id,video_type,video_id",
                ignoreDuplicates: true,
              }
            );

          if (error) throw error;

          setSaved(true);
          showNotice("Added to your Watch Later list.");
        }
      } else {
        const currentList = getLegacyList();

        const updatedList = saved
          ? currentList.filter((id) => id !== videoId)
          : [...new Set([...currentList, videoId])];

        setLegacyList(updatedList);
        setSaved(!saved);

        showNotice(
          saved
            ? "Removed from your Watch Later list."
            : "Added to Watch Later. Sign in to sync across devices."
        );
      }
    } catch (error) {
      console.error("Watch Later update failed:", error);
      showNotice("Unable to update Watch Later. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      showNotice("Video link copied successfully.");

      if (copiedTimer.current) clearTimeout(copiedTimer.current);

      copiedTimer.current = setTimeout(() => {
        setCopied(false);
        copiedTimer.current = null;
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
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }

    await handleCopyLink();
  }

  const cleanDescription = description.trim();
  const nextVideo = relatedVideos[0];

  const actionButtonBase =
    "inline-flex min-h-[43px] shrink-0 items-center justify-center gap-2 rounded-full border px-3.5 text-[11px] font-bold tracking-wide transition active:scale-[0.97] sm:min-h-11 sm:px-4 sm:text-xs";

  return (
    <main className="min-h-screen overflow-x-hidden bg-[#080808] text-white">
      <header className="sticky top-0 z-50 border-b border-white/[0.07] bg-[#080808]/95 backdrop-blur-xl">
        <div className="mx-auto flex h-[60px] max-w-[1600px] items-center justify-between px-4 sm:h-[68px] sm:px-7 lg:px-12">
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
            className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 text-[10px] font-bold uppercase tracking-[0.1em] text-white/75 transition hover:border-red-500/70 hover:bg-red-600 hover:text-white sm:px-5 sm:text-[11px]"
          >
            <Icon name="arrow-left" size={15} />
            Back to Watch
          </Link>
        </div>
      </header>

      {/* Video player */}
      <section className="relative isolate overflow-hidden border-b border-white/[0.06] bg-black">
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,rgba(130,0,0,0.17),transparent_65%)]" />

        <div className="mx-auto max-w-[1600px] px-0 sm:px-5 lg:px-10">
          <div className="relative overflow-hidden bg-black sm:rounded-b-xl sm:border-x sm:border-b sm:border-white/10">
            <div className="relative aspect-video w-full bg-black">
              {videoType === "local" && videoUrl && !localVideoFailed ? (
                <video
                  key={videoUrl}
                  className="h-full w-full bg-black object-contain"
                  src={videoUrl}
                  poster={thumbnailUrl || undefined}
                  controls
                  autoPlay
                  playsInline
                  preload="metadata"
                  onError={() => setLocalVideoFailed(true)}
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
                <div className="flex h-full flex-col items-center justify-center gap-3 px-5 text-center text-white/50">
                  <Icon name="alert" size={34} />
                  <p className="text-sm font-semibold text-white/75">
                    Video currently unavailable
                  </p>
                  <p className="max-w-sm text-xs leading-6 text-white/40">
                    This video may have been removed or is temporarily
                    unavailable. Please try another video.
                  </p>
                  <Link
                    href="/watch"
                    className="mt-2 inline-flex min-h-10 items-center gap-2 rounded-full bg-red-600 px-5 text-[10px] font-black uppercase tracking-wider text-white transition hover:bg-red-700"
                  >
                    Back to Watch
                    <Icon name="arrow-right" size={14} />
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1500px] px-4 pb-16 pt-5 sm:px-7 sm:pb-20 sm:pt-8 lg:px-12">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_350px] lg:gap-12 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0">
            {/* Video title */}
            <div className="border-b border-white/[0.09] pb-5 sm:pb-6">
              <div className="mb-3 flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-2 rounded-full border border-red-500/30 bg-red-600/10 px-3 py-1.5 text-[9px] font-black uppercase tracking-[0.18em] text-red-400">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-500" />
                  Now Playing
                </span>

                <span className="rounded-full border border-white/10 px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-white/45">
                  {category || "Palmyra"}
                </span>
              </div>

              <h1 className="max-w-5xl break-words text-[24px] font-black leading-[1.2] tracking-tight sm:text-3xl lg:text-[42px]">
                {title}
              </h1>

              <p className="mt-3 text-[10px] font-medium tracking-wide text-white/40 sm:text-xs">
                Watch on Palmyra · Culture. Sport. Identity.
              </p>
            </div>

            {/* YouTube-style horizontal action bar */}
            <div className="border-b border-white/[0.09] py-4 sm:py-5">
              <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:overflow-visible sm:px-0">
                <div className="flex w-max min-w-full flex-nowrap items-center gap-2 sm:w-full sm:gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleReaction("like")}
                    aria-label={reaction === "like" ? "Remove like" : "Like video"}
                    aria-pressed={reaction === "like"}
                    className={`${actionButtonBase} ${
                      reaction === "like"
                        ? "border-red-500 bg-red-600 text-white"
                        : "border-white/10 bg-white/[0.045] text-white/75 hover:border-red-500/60 hover:bg-white/[0.08] hover:text-white"
                    }`}
                  >
                    <Icon name="like" size={18} />
                    <span>Like</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleReaction("dislike")}
                    aria-label={
                      reaction === "dislike"
                        ? "Remove dislike"
                        : "Dislike video"
                    }
                    aria-pressed={reaction === "dislike"}
                    className={`${actionButtonBase} ${
                      reaction === "dislike"
                        ? "border-red-500 bg-red-600 text-white"
                        : "border-white/10 bg-white/[0.045] text-white/75 hover:border-white/30 hover:bg-white/[0.08] hover:text-white"
                    }`}
                  >
                    <Icon name="dislike" size={18} />
                    <span>Dislike</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleWatchLater}
                    disabled={!savedReady || saving}
                    aria-label={
                      saved ? "Remove from Watch Later" : "Save to Watch Later"
                    }
                    aria-pressed={saved}
                    className={`${actionButtonBase} ${
                      saved
                        ? "border-red-500/50 bg-red-600/10 text-red-400"
                        : "border-white/10 bg-white/[0.045] text-white/75 hover:border-red-500/60 hover:bg-white/[0.08] hover:text-white"
                    } disabled:cursor-wait disabled:opacity-50`}
                  >
                    <Icon
                      name={saved ? "bookmark-check" : "bookmark"}
                      size={18}
                    />
                    <span>
                      {saving
                        ? "Saving"
                        : !savedReady
                          ? "Loading"
                          : saved
                            ? "Saved"
                            : "Watch Later"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleShare}
                    aria-label="Share video"
                    className={`${actionButtonBase} border-white/10 bg-white/[0.045] text-white/75 hover:border-red-500/60 hover:bg-white/[0.08] hover:text-white`}
                  >
                    <Icon name="share" size={18} />
                    <span>Share</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyLink}
                    aria-label="Copy video link"
                    className={`${actionButtonBase} ${
                      copied
                        ? "border-red-500/50 bg-red-600/10 text-red-400"
                        : "border-white/10 bg-white/[0.045] text-white/75 hover:border-red-500/60 hover:bg-white/[0.08] hover:text-white"
                    }`}
                  >
                    <Icon name={copied ? "check" : "copy"} size={18} />
                    <span>{copied ? "Copied" : "Copy Link"}</span>
                  </button>
                </div>
              </div>

              {notice && (
                <p
                  role="status"
                  aria-live="polite"
                  className="mt-3 text-xs font-semibold text-red-400"
                >
                  {notice}
                </p>
              )}

              <p className="mt-2 text-[9px] text-white/25 sm:hidden">
                Swipe horizontally to see all video actions.
              </p>
            </div>

            {/* Description */}
            <section className="mt-7 sm:mt-8">
              <div className="mb-4 flex items-center gap-3">
                <span className="h-5 w-1 rounded-full bg-red-600" />
                <h2 className="text-xs font-black uppercase tracking-[0.2em] sm:text-sm">
                  About this video
                </h2>
              </div>

              {cleanDescription ? (
                <>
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
                </>
              ) : (
                <p className="text-sm text-white/40">
                  No description available for this video.
                </p>
              )}
            </section>

            {/* Mobile next video */}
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

          {/* Desktop recommendations */}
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
                <Icon name="film" size={25} />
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

        {/* Mobile recommendations */}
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
                  <RelatedThumbnail video={video} />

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
