"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { videos, type VideoItem } from "@/lib/videos";
import { createClient } from "@/lib/supabase/client";

type HomepageProduct = {
  id: string;
  name: string;
  price: number;
  original_price: number | null;
  category: string;
  image: string;
  is_on_sale: boolean;
  is_out_of_stock: boolean;
};

type ManagedVideo = VideoItem & {
  name?: string;
  thumbnailUrl?: string;
  videoUrl?: string;
  show_on_home?: boolean;
  show_on_watch?: boolean;
};

type HomeCategory = {
  name: string;
  description?: string | null;
  home_sort_order?: number | null;
  home_enabled?: boolean;
};

const FALLBACK_THUMBNAIL = "/images/video-placeholder.jpg";
const BANNER_VIDEO_BUCKET = "original-home-watch-banners";

function getBannerVideoUrl(videoId: string): string {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(
    /\/+$/,
    ""
  );

  if (!supabaseUrl) {
    console.error("NEXT_PUBLIC_SUPABASE_URL is not configured.");
    return "";
  }

  return `${supabaseUrl}/storage/v1/object/public/${BANNER_VIDEO_BUCKET}/${encodeURIComponent(
    videoId
  )}.mp4`;
}

function getYoutubeId(video: ManagedVideo): string | undefined {
  if (video.type === "youtube") {
    return video.youtubeId || video.id;
  }

  const youtubeUrl = video.youtubeUrl || video.videoUrl || video.url;

  return (
    video.youtubeId ||
    youtubeUrl?.match(
      /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/))([^?&#/]+)/
    )?.[1]
  );
}

function thumbnail(video: ManagedVideo): string {
  const youtubeId = getYoutubeId(video);

  if (youtubeId) {
    return `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;
  }

  return video.thumbnailUrl || video.thumbnail || FALLBACK_THUMBNAIL;
}

function getChannelName(video: ManagedVideo): string {
  return video.name?.trim() || "Palmyra";
}

function productImage(name: string): string {
  const product = name.toLowerCase();

  if (product.includes("cap")) {
    return "https://images.unsplash.com/photo-1588850561407-ed78c282e89b?auto=format&fit=crop&w=900&q=85";
  }

  if (product.includes("bag")) {
    return "https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=900&q=85";
  }

  if (product.includes("tee") || product.includes("shirt")) {
    return "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=85";
  }

  if (product.includes("headband")) {
    return "https://images.unsplash.com/photo-1506629905607-d9c297d0f4a1?auto=format&fit=crop&w=900&q=85";
  }

  return "https://images.unsplash.com/photo-1523398002811-999ca8dec234?auto=format&fit=crop&w=900&q=85";
}

function formatPrice(value: number | string): string {
  const price = Number(value);

  if (!Number.isFinite(price)) {
    return "Price unavailable";
  }

  return `₹${price.toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

function PlayIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

function ArrowIcon({
  direction = "right",
}: {
  direction?: "left" | "right";
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`h-4 w-4 ${direction === "left" ? "rotate-180" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path d="M5 12h14M13 5l7 7-7 7" />
    </svg>
  );
}

function VideoCard({ video }: { video: ManagedVideo }) {
  const title = video.title || "Palmyra Original";
  const channelName = getChannelName(video);
  const youtubeId = getYoutubeId(video);

  return (
    <Link
      href={`/watch/${video.id}`}
      className="group block w-[78vw] max-w-[320px] shrink-0 snap-start sm:w-[300px] lg:w-[340px]"
      aria-label={`Watch ${title} by ${channelName}`}
    >
      <div className="relative aspect-video overflow-hidden rounded-xl border border-white/10 bg-zinc-900">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={thumbnail(video)}
          alt={title}
          loading="lazy"
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105 group-hover:opacity-80"
          onError={(event) => {
            const image = event.currentTarget;

            if (image.dataset.fallbackApplied === "true") {
              image.style.display = "none";
              return;
            }

            if (youtubeId) {
              const step = Number(image.dataset.fallbackStep || "0");

              if (step === 0) {
                image.dataset.fallbackStep = "1";
                image.src = `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`;
              } else if (step === 1) {
                image.dataset.fallbackStep = "2";
                image.src = `https://img.youtube.com/vi/${youtubeId}/mqdefault.jpg`;
              } else {
                image.dataset.fallbackApplied = "true";
                image.src = FALLBACK_THUMBNAIL;
              }

              return;
            }

            image.dataset.fallbackApplied = "true";
            image.src = FALLBACK_THUMBNAIL;
          }}
        />

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />

        <div className="absolute bottom-3 left-3 flex h-10 w-10 items-center justify-center rounded-full border border-white/40 bg-black/60 text-white backdrop-blur transition group-hover:border-red-500 group-hover:bg-red-600">
          <PlayIcon className="ml-0.5 h-4 w-4" />
        </div>

        <span className="absolute right-3 top-3 rounded-full border border-white/20 bg-black/60 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-white backdrop-blur">
          {video.type === "youtube" ? "YouTube" : "Palmyra Video"}
        </span>
      </div>

      <h3 className="mt-3 line-clamp-2 text-sm font-semibold leading-5 text-white transition group-hover:text-red-400 sm:text-base">
        {title}
      </h3>

      {/* Channel name displayed below every video title */}
      <div className="mt-2 flex min-w-0 items-center gap-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-red-500/30 bg-red-500/10 text-[9px] font-black uppercase text-red-400">
          {channelName.charAt(0).toUpperCase()}
        </span>

        <span className="truncate text-xs font-medium text-zinc-400 transition group-hover:text-white">
          {channelName}
        </span>
      </div>
    </Link>
  );
}

function VideoCollection({
  name,
  subtitle,
  category,
  videoLibrary,
}: {
  name: string;
  subtitle: string;
  category: string;
  videoLibrary: ManagedVideo[];
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const collectionVideos = videoLibrary.filter(
    (video) =>
      video.category?.trim().toLowerCase() === category.trim().toLowerCase()
  );

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;

    const updateScrollButtons = () => {
      setCanScrollLeft(row.scrollLeft > 5);
      setCanScrollRight(
        row.scrollLeft + row.clientWidth < row.scrollWidth - 5
      );
    };

    updateScrollButtons();

    row.addEventListener("scroll", updateScrollButtons, {
      passive: true,
    });

    const resizeObserver = new ResizeObserver(updateScrollButtons);
    resizeObserver.observe(row);

    return () => {
      row.removeEventListener("scroll", updateScrollButtons);
      resizeObserver.disconnect();
    };
  }, [collectionVideos.length]);

  if (collectionVideos.length === 0) return null;

  function scrollRow(direction: "left" | "right") {
    const row = rowRef.current;
    if (!row) return;

    row.scrollBy({
      left:
        direction === "right"
          ? row.clientWidth * 0.8
          : -row.clientWidth * 0.8,
      behavior: "smooth",
    });
  }

  return (
    <section className="border-t border-white/10 bg-[#0b0b0b] py-12 sm:py-14 lg:py-16">
      <div className="mx-auto w-full max-w-7xl">
        <div className="mb-7 flex items-end justify-between gap-4 px-5 sm:px-8 lg:px-12">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-red-500 sm:text-xs">
              Discover Palmyra
            </p>

            <h2 className="mt-2 text-2xl font-black uppercase tracking-tight sm:text-3xl lg:text-4xl">
              {name}
            </h2>

            <p className="mt-2 max-w-lg text-xs leading-5 text-zinc-400 sm:text-sm sm:leading-6">
              {subtitle}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <div className="hidden items-center gap-2 sm:flex">
              <button
                type="button"
                onClick={() => scrollRow("left")}
                disabled={!canScrollLeft}
                aria-label={`Scroll ${name} left`}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white transition hover:border-red-500 hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-30"
              >
                <ArrowIcon direction="left" />
              </button>

              <button
                type="button"
                onClick={() => scrollRow("right")}
                disabled={!canScrollRight}
                aria-label={`Scroll ${name} right`}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white transition hover:border-red-500 hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-30"
              >
                <ArrowIcon />
              </button>
            </div>

            <Link
              href="/watch"
              className="whitespace-nowrap text-[10px] font-bold uppercase tracking-wider text-white transition hover:text-red-400 sm:text-xs"
            >
              View all <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>

        <div
          ref={rowRef}
          className="flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain px-5 pb-4 sm:gap-5 sm:px-8 lg:gap-6 lg:px-12 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          aria-label={`${name} videos`}
        >
          {collectionVideos.map((video) => (
            <VideoCard key={`${video.type}-${video.id}`} video={video} />
          ))}
        </div>

        <p className="mt-1 px-5 text-[10px] text-zinc-600 sm:hidden">
          Swipe to explore more videos →
        </p>
      </div>
    </section>
  );
}

function ProductCard({ product }: { product: HomepageProduct }) {
  const price = Number(product.price);
  const originalPrice =
    product.original_price === null
      ? null
      : Number(product.original_price);

  const validPrice = Number.isFinite(price) && price >= 0;

  const hasDiscount =
    validPrice &&
    originalPrice !== null &&
    Number.isFinite(originalPrice) &&
    originalPrice > price;

  const discount = hasDiscount
    ? Math.round(((originalPrice! - price) / originalPrice!) * 100)
    : 0;

  const onSale = product.is_on_sale === true;
  const outOfStock = product.is_out_of_stock === true;

  return (
    <Link href={`/store/${product.id}`} className="group min-w-0">
      <div className="relative aspect-[4/5] overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-zinc-900 to-black">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={product.image || productImage(product.name)}
          alt={product.name}
          loading="lazy"
          onError={(event) => {
            const image = event.currentTarget;

            if (image.dataset.fallbackApplied !== "true") {
              image.dataset.fallbackApplied = "true";
              image.src = productImage(product.name);
            } else {
              image.style.display = "none";
            }
          }}
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent opacity-70" />

        <div className="absolute left-2 top-2 flex max-w-[calc(100%-1rem)] flex-col items-start gap-1.5 sm:left-3 sm:top-3 sm:gap-2">
          {onSale && (
            <span className="rounded bg-red-600 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-white sm:text-[10px]">
              On Sale
            </span>
          )}

          {hasDiscount && (
            <span className="rounded border border-white/20 bg-white px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-black sm:text-[10px]">
              {discount}% off
            </span>
          )}
        </div>

        {outOfStock && (
          <span className="absolute right-2 top-2 rounded border border-white/20 bg-black/80 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-white sm:right-3 sm:top-3 sm:text-[10px]">
            Out of Stock
          </span>
        )}

        <span className="absolute bottom-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-white text-lg text-black transition group-hover:bg-red-600 group-hover:text-white sm:h-9 sm:w-9">
          +
        </span>
      </div>

      <div className="pt-3 sm:pt-4">
        <p className="text-[9px] font-semibold uppercase tracking-[0.15em] text-zinc-500 sm:text-[10px] sm:tracking-[0.18em]">
          {product.category || "Palmyra"}
        </p>

        <h3 className="mt-1.5 line-clamp-2 text-sm font-bold leading-5 text-white transition group-hover:text-red-400 sm:text-base">
          {product.name}
        </h3>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold">
            {validPrice ? formatPrice(price) : "Price unavailable"}
          </span>

          {hasDiscount && (
            <span className="text-xs text-zinc-500 line-through">
              {formatPrice(originalPrice!)}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

export default function HomePage() {
  const [products, setProducts] = useState<HomepageProduct[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);

  const [adminVideos, setAdminVideos] = useState<ManagedVideo[]>([]);
  const [videosLoading, setVideosLoading] = useState(true);

  const [managedCategories, setManagedCategories] = useState<HomeCategory[]>([]);
  const [featuredIndex, setFeaturedIndex] = useState(0);
  const [bannerError, setBannerError] = useState(false);

  // These are the three permanent banner videos.
  // They are deliberately separate from all Admin-managed videos.
  const featuredVideos = videos.filter(
    (video) => video.type === "local" && video.featured === true
  );

  const featuredVideo =
    featuredVideos.length > 0
      ? featuredVideos[featuredIndex % featuredVideos.length]
      : undefined;

  const featuredVideoUrl = featuredVideo
    ? getBannerVideoUrl(featuredVideo.id)
    : "";

  useEffect(() => {
    setBannerError(false);
  }, [featuredVideo?.id]);

  // Load active products and both Admin-managed status fields from Supabase.
  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    async function loadProducts() {
      try {
        const { data, error } = await supabase
          .from("products")
          .select(
            "id, name, price, original_price, category, image, is_on_sale, is_out_of_stock"
          )
          .eq("is_active", true)
          .order("created_at", { ascending: false });

        if (error) {
          throw error;
        }

        if (!cancelled) {
          const validProducts: HomepageProduct[] = (data || [])
            .filter(
              (item) =>
                typeof item.id === "string" &&
                typeof item.name === "string"
            )
            .map((item) => ({
              id: item.id,
              name: item.name,
              price: Number(item.price),
              original_price:
                item.original_price === null
                  ? null
                  : Number(item.original_price),
              category: item.category || "Palmyra",
              image: item.image || "",
              is_on_sale: item.is_on_sale === true,
              is_out_of_stock: item.is_out_of_stock === true,
            }));

          setProducts(validProducts);
        }
      } catch (error) {
        console.error("Home page product loading error:", error);

        if (!cancelled) {
          setProducts([]);
        }
      } finally {
        if (!cancelled) {
          setProductsLoading(false);
        }
      }
    }

    void loadProducts();

    return () => {
      cancelled = true;
    };
  }, []);

  // Load YouTube and local Admin-managed Home videos independently.
  useEffect(() => {
    let cancelled = false;

    async function loadVideoEndpoint(url: string) {
      try {
        const response = await fetch(url, {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error(`${url} returned ${response.status}`);
        }

        const result = await response.json();

        return {
          success: true,
          result,
        };
      } catch (error) {
        console.error(`Could not load ${url}:`, error);

        return {
          success: false,
          result: null,
        };
      }
    }

    async function loadHomeVideos() {
      try {
        const [youtubeResponse, localResponse] = await Promise.all([
          loadVideoEndpoint("/api/videos?page=home"),
          loadVideoEndpoint("/api/local-videos?page=home"),
        ]);

        if (cancelled) return;

        const youtubeResult = youtubeResponse.result;
        const localResult = localResponse.result;

        const youtubeVideos: ManagedVideo[] =
          youtubeResponse.success &&
          Array.isArray(youtubeResult?.videos)
            ? youtubeResult.videos
            : [];

        const localVideos: ManagedVideo[] =
          localResponse.success &&
          Array.isArray(localResult?.videos)
            ? localResult.videos
            : [];

        const uniqueVideos = new Map<string, ManagedVideo>();

        for (const video of [...youtubeVideos, ...localVideos]) {
          if (!video || typeof video.id !== "string") continue;

          const key = `${video.type || "video"}-${video.id}`;

          if (!uniqueVideos.has(key)) {
            uniqueVideos.set(key, video);
          }
        }

        setAdminVideos(Array.from(uniqueVideos.values()));

        // Merge category settings from both API responses.
        // The first response takes priority for duplicate category names.
        const categoryMap = new Map<string, HomeCategory>();

        const categorySources = [
          youtubeResponse.success && Array.isArray(youtubeResult?.categories)
            ? youtubeResult.categories
            : [],
          localResponse.success && Array.isArray(localResult?.categories)
            ? localResult.categories
            : [],
        ];

        for (const source of categorySources) {
          for (const category of source) {
            if (
              !category ||
              typeof category.name !== "string" ||
              !category.name.trim()
            ) {
              continue;
            }

            const key = category.name.trim().toLowerCase();
            const existing = categoryMap.get(key);

            categoryMap.set(key, {
              ...existing,
              ...category,
              name: category.name.trim(),
            });
          }
        }

        const enabledCategories = Array.from(categoryMap.values())
          .filter((category) => category.home_enabled !== false)
          .sort(
            (a, b) =>
              Number(a.home_sort_order ?? 0) -
              Number(b.home_sort_order ?? 0)
          );

        setManagedCategories(enabledCategories);
      } catch (error) {
        console.error("Home page video loading error:", error);

        if (!cancelled) {
          setAdminVideos([]);
          setManagedCategories([]);
        }
      } finally {
        if (!cancelled) {
          setVideosLoading(false);
        }
      }
    }

    void loadHomeVideos();

    return () => {
      cancelled = true;
    };
  }, []);

  function playNextFeaturedVideo() {
    if (featuredVideos.length <= 1) return;

    setFeaturedIndex((current) =>
      current >= featuredVideos.length - 1 ? 0 : current + 1
    );
  }

  const homeLoading = productsLoading || videosLoading;

  return (
    <main className="min-h-screen overflow-hidden bg-[#080808] text-white">
      {/* REAL HOME PAGE LOADING SCREEN */}
      <div
        role={homeLoading ? "status" : undefined}
        aria-label={homeLoading ? "Loading Palmyra Home page" : undefined}
        aria-hidden={!homeLoading}
        className={`fixed inset-0 z-[9999] flex items-center justify-center bg-black transition-opacity duration-700 ease-in-out ${
          homeLoading
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
      >
        <div className="flex flex-col items-center justify-center px-6">
          <div className="loading-wordmark text-center text-5xl font-black tracking-[0.2em] text-white sm:text-7xl lg:text-8xl">
            PALMYRA
          </div>

          <div className="loading-track relative mt-7 h-[3px] w-[190px] max-w-[55vw] overflow-hidden bg-white/10">
            <div className="loading-progress absolute inset-y-0 left-0 w-2/5 bg-red-600" />
          </div>

          <p className="mt-5 text-[9px] font-semibold uppercase tracking-[0.38em] text-zinc-500 sm:text-[11px]">
            Culture. Sport. Identity.
          </p>
        </div>
      </div>

      {/* HOME HERO — SAME DIMENSIONS AS WATCH, DISTINCT HOME DESIGN */}
      <section className="relative isolate min-h-[600px] overflow-hidden bg-black sm:min-h-[690px] lg:min-h-[760px]">
        {featuredVideo && featuredVideoUrl && !bannerError && (
          <video
            key={featuredVideo.id}
            className="absolute inset-0 h-full w-full object-cover"
            autoPlay
            muted
            playsInline
            preload="auto"
            onEnded={playNextFeaturedVideo}
            onError={() => {
              console.error(
                `Could not load Palmyra banner video: ${featuredVideo.id}`
              );
              setBannerError(true);
            }}
            aria-label="Featured Palmyra banner video"
          >
            <source src={featuredVideoUrl} type="video/mp4" />
          </video>
        )}

        {bannerError && featuredVideo?.thumbnail && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={featuredVideo.thumbnail}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}

        {/* Distinct Home-page cinematic treatment */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black via-black/75 to-black/15" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080808] via-transparent to-black/25" />
        <div className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-red-600/80" />

        <div className="relative mx-auto flex min-h-[600px] w-full max-w-7xl items-center px-5 pb-20 pt-24 sm:min-h-[690px] sm:px-8 lg:min-h-[760px] lg:px-12">
          <div className="max-w-3xl">
            <div className="mb-6 flex items-center gap-3">
              <span className="h-px w-10 bg-red-500" />

              <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-red-400 sm:text-xs sm:tracking-[0.3em]">
                Culture. Sport. Identity.
              </span>
            </div>

            <h1 className="max-w-3xl text-5xl font-black uppercase leading-[0.96] tracking-[-0.055em] sm:text-7xl lg:text-8xl">
              More than
              <br />
              a brand.
              <br />
              <span className="text-red-500">A way of life.</span>
            </h1>

            <p className="mt-6 max-w-xl text-sm leading-7 text-zinc-300 sm:mt-7 sm:text-base sm:leading-8">
              Discover the Palmyra world — original videos, football culture
              and sportswear made for the way you live.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:mt-9 sm:flex-row">
              <Link
                href="/watch"
                className="inline-flex min-h-12 items-center justify-center gap-3 rounded-md bg-red-600 px-7 py-3 text-sm font-bold uppercase tracking-wider transition hover:bg-red-500"
              >
                Explore Palmyra
                <ArrowIcon />
              </Link>

              <Link
                href="/store"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-md border border-white/30 bg-white/5 px-7 py-3 text-sm font-bold uppercase tracking-wider backdrop-blur transition hover:border-white hover:bg-white hover:text-black"
              >
                Shop Palmyra <span aria-hidden="true">↗</span>
              </Link>
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-400 sm:mt-12 sm:gap-x-6 sm:text-xs sm:tracking-[0.22em]">
              <span>Original content</span>
              <span className="h-1 w-1 rounded-full bg-red-500" />
              <span>Sportswear</span>
              <span className="h-1 w-1 rounded-full bg-red-500" />
              <span>Community</span>
            </div>
          </div>

          {featuredVideos.length > 1 && (
            <div className="absolute bottom-8 right-5 flex items-center gap-2 sm:right-8 lg:right-12">
              {featuredVideos.map((video, index) => (
                <button
                  key={video.id}
                  type="button"
                  onClick={() => setFeaturedIndex(index)}
                  aria-label={`Play featured video ${index + 1}`}
                  aria-current={index === featuredIndex ? "true" : undefined}
                  className={`h-1.5 rounded-full transition-all ${
                    index === featuredIndex
                      ? "w-10 bg-red-500"
                      : "w-4 bg-white/40 hover:bg-white/80"
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* BRAND PILLARS */}
      <section className="border-y border-white/10 bg-[#0c0c0c]">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-2 divide-x divide-y divide-white/10 sm:grid-cols-4 sm:divide-y-0">
          {[
            {
              number: "01",
              title: "Sportswear",
              detail: "Made for everyday movement",
            },
            {
              number: "02",
              title: "Accessories",
              detail: "The finishing details",
            },
            {
              number: "03",
              title: "Originals",
              detail: "Stories worth watching",
            },
            {
              number: "04",
              title: "Community",
              detail: "Connected by culture",
            },
          ].map((pillar) => (
            <div key={pillar.number} className="p-5 sm:p-7 lg:p-9">
              <span className="text-xs font-bold tracking-widest text-red-500">
                {pillar.number}
              </span>

              <h2 className="mt-3 text-sm font-extrabold uppercase tracking-wide sm:mt-4 sm:text-lg">
                {pillar.title}
              </h2>

              <p className="mt-2 text-xs leading-5 text-zinc-500 sm:text-sm">
                {pillar.detail}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* PRODUCT COLLECTION */}
      <section className="mx-auto w-full max-w-7xl px-5 py-14 sm:px-8 sm:py-20 lg:px-12 lg:py-24">
        <div className="mb-8 flex flex-col justify-between gap-5 sm:mb-9 sm:flex-row sm:items-end">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-red-500 sm:text-xs">
              The Palmyra collection
            </p>

            <h2 className="mt-3 text-3xl font-black uppercase tracking-tight sm:text-5xl">
              Wear the identity.
            </h2>

            <p className="mt-3 max-w-lg text-sm leading-6 text-zinc-400">
              Everyday essentials. A distinct point of view. Discover the
              collection.
            </p>
          </div>

          <Link
            href="/store"
            className="inline-flex w-fit items-center gap-2 border-b border-red-500 pb-2 text-xs font-bold uppercase tracking-[0.15em] transition hover:text-red-400"
          >
            Explore the store <span aria-hidden="true">↗</span>
          </Link>
        </div>

        {productsLoading ? (
          <div
            className="grid grid-cols-2 gap-x-4 gap-y-7 sm:gap-x-6 sm:gap-y-9 lg:grid-cols-4"
            aria-label="Loading products"
            aria-busy="true"
          >
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="animate-pulse">
                <div className="aspect-[4/5] rounded-xl border border-white/10 bg-white/[0.05]" />
                <div className="mt-4 h-3 w-1/3 rounded bg-white/10" />
                <div className="mt-3 h-4 w-3/4 rounded bg-white/10" />
                <div className="mt-3 h-4 w-1/4 rounded bg-white/10" />
              </div>
            ))}
          </div>
        ) : products.length > 0 ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:gap-x-6 sm:gap-y-9 lg:grid-cols-4">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-6 py-12 text-center">
            <p className="text-sm text-zinc-400">
              The collection is being prepared.
            </p>

            <Link
              href="/store"
              className="mt-4 inline-flex text-sm font-semibold text-red-400 transition hover:text-red-300"
            >
              Visit the store →
            </Link>
          </div>
        )}
      </section>

      {/* ADMIN-MANAGED HOME VIDEO COLLECTIONS */}
      {managedCategories.map((category) => (
        <VideoCollection
          key={category.name}
          name={category.name}
          subtitle={
            category.description ||
            "Discover the latest videos from Palmyra."
          }
          category={category.name}
          videoLibrary={adminVideos}
        />
      ))}

      {/* COMMUNITY CAMPAIGN */}
      <section className="relative isolate overflow-hidden border-t border-white/10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="https://images.unsplash.com/photo-1523398002811-999ca8dec234?auto=format&fit=crop&w=2000&q=90"
          alt=""
          aria-hidden="true"
          loading="lazy"
          className="absolute inset-0 -z-20 h-full w-full object-cover"
        />

        <div className="pointer-events-none absolute inset-0 -z-10 bg-black/75" />
        <div className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-r from-black via-black/65 to-transparent" />

        <div className="mx-auto w-full max-w-7xl px-5 py-16 sm:px-8 sm:py-24 lg:px-12 lg:py-28">
          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-red-400 sm:text-xs">
            This is Palmyra
          </p>

          <h2 className="mt-4 max-w-3xl text-4xl font-black uppercase leading-tight tracking-tight sm:text-6xl">
            Built around
            <br />
            <span className="text-red-500">what moves us.</span>
          </h2>

          <p className="mt-5 max-w-xl text-sm leading-7 text-zinc-300 sm:text-base">
            From the things we wear to the stories we share, Palmyra brings
            sport, style and culture into one place.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/watch"
              className="inline-flex min-h-12 items-center justify-center rounded-md bg-red-600 px-7 py-3 text-sm font-bold uppercase tracking-wider transition hover:bg-red-500"
            >
              Explore Palmyra
            </Link>

            <a
              href="https://www.instagram.com/palmyraofficial/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center justify-center rounded-md border border-white/30 px-7 py-3 text-sm font-bold uppercase tracking-wider transition hover:bg-white hover:text-black"
            >
              Join the community ↗
            </a>
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="mx-auto w-full max-w-7xl px-5 py-14 sm:px-8 sm:py-20 lg:px-12">
        <div className="flex flex-col justify-between gap-7 rounded-2xl border border-white/10 bg-white/[0.035] p-6 sm:p-10 lg:flex-row lg:items-center lg:p-14">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-red-500 sm:text-xs">
              Your next discovery starts here
            </p>

            <h2 className="mt-3 text-3xl font-black uppercase tracking-tight sm:text-4xl">
              Welcome to Palmyra.
            </h2>

            <p className="mt-3 max-w-xl text-sm leading-6 text-zinc-400">
              Watch the stories. Explore the collection. Be part of the
              culture.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Link
              href="/watch"
              className="inline-flex min-h-12 items-center justify-center rounded-md bg-white px-6 py-3 text-sm font-bold uppercase tracking-wider !text-black transition hover:bg-zinc-200"
            >
              Start watching
            </Link>

            <Link
              href="/store"
              className="inline-flex min-h-12 items-center justify-center rounded-md border border-white/20 px-6 py-3 text-sm font-bold uppercase tracking-wider !text-white transition hover:border-red-500 hover:!text-red-400"
            >
              Shop now
            </Link>
          </div>
        </div>
      </section>

      <style jsx>{`
        .loading-wordmark {
          animation: loading-wordmark-reveal 800ms
            cubic-bezier(0.2, 0.75, 0.25, 1) both;
        }

        .loading-progress {
          animation: loading-progress-move 1.35s
            cubic-bezier(0.65, 0, 0.35, 1) infinite;
        }

        @keyframes loading-wordmark-reveal {
          from {
            opacity: 0;
            transform: translateY(16px);
          }

          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes loading-progress-move {
          0% {
            transform: translateX(-110%);
          }

          50% {
            transform: translateX(120%);
          }

          100% {
            transform: translateX(270%);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .loading-wordmark {
            animation: none;
            opacity: 1;
            transform: none;
          }

          .loading-progress {
            animation: none;
            width: 100%;
            transform: none;
          }
        }
      `}</style>
    </main>
  );
}