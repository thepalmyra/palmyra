"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { videos, type VideoItem } from "@/lib/videos";
import { createClient } from "@/lib/supabase/client";

const FALLBACK_THUMBNAIL = "/images/video-placeholder.jpg";
const FALLBACK_PRODUCT_IMAGE = "/images/product-placeholder.jpg";
const BANNER_VIDEO_BUCKET = "original-home-watch-banners";

type ManagedVideo = VideoItem & {
  thumbnailUrl?: string;
  videoUrl?: string;
  thumbnail?: string;
  show_on_home?: boolean;
  show_on_watch?: boolean;
  created_at?: string;
};

type WatchCategory = {
  name: string;
  description?: string | null;
  watch_enabled?: boolean;
  watch_sort_order?: number;
};

type WatchProduct = {
  id: string;
  name: string;
  price: number;
  original_price: number | null;
  category: string;
  description: string | null;
  image: string | null;
  is_on_sale: boolean;
  is_out_of_stock: boolean;
};

const driveFeatures = [
  {
    title: "Football",
    subtitle: "Feel the game.",
    image:
      "https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1200&q=85",
  },
  {
    title: "Sports",
    subtitle: "Push beyond limits.",
    image:
      "https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=1200&q=85",
  },
  {
    title: "Lifestyle",
    subtitle: "Live your identity.",
    image:
      "https://images.unsplash.com/photo-1523398002811-999ca8dec234?auto=format&fit=crop&w=1200&q=85",
  },
  {
    title: "Gym",
    subtitle: "Build your strength.",
    image:
      "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1200&q=85",
  },
];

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

function getThumbnail(video: ManagedVideo): string {
  if (video.type === "local") {
    return (
      video.thumbnailUrl ||
      video.thumbnail ||
      FALLBACK_THUMBNAIL
    );
  }

  const youtubeId = getYoutubeId(video);

  if (youtubeId) {
    return `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`;
  }

  return video.thumbnailUrl || video.thumbnail || FALLBACK_THUMBNAIL;
}

function formatPrice(price: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(price);
}

function PlayIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M8 5.5a1 1 0 0 1 1.5-.86l10 6.5a1 1 0 0 1 0 1.72l-10 6.5A1 1 0 0 1 8 18.5z" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 4.5 4.5" />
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
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {direction === "left" ? (
        <path d="m15 18-6-6 6-6" />
      ) : (
        <path d="m9 18 6-6-6-6" />
      )}
    </svg>
  );
}

function VideoCard({ video }: { video: ManagedVideo }) {
  const title = video.title || "Palmyra Original";
  const isLocal = video.type === "local";

  return (
    <Link
      href={`/watch/${video.id}`}
      aria-label={`Watch ${title}`}
      className="group block min-w-0"
    >
      <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/[0.08] bg-[#151515] shadow-lg shadow-black/20">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={getThumbnail(video)}
          alt={title}
          loading="lazy"
          className="h-full w-full object-cover transition duration-700 ease-out group-hover:scale-105"
          onError={(event) => {
            const image = event.currentTarget;

            if (image.dataset.fallbackApplied !== "true") {
              image.dataset.fallbackApplied = "true";
              image.src = FALLBACK_THUMBNAIL;
            }
          }}
        />

        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-black/20 transition duration-500 group-hover:from-black/95" />

        <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full border border-white/10 bg-black/70 px-3 py-1.5 backdrop-blur-md">
          <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
          <span className="text-[9px] font-bold uppercase tracking-[0.15em] text-white">
            {isLocal ? "Palmyra Video" : "YouTube"}
          </span>
        </div>

        <div className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-14 w-14 translate-y-2 items-center justify-center rounded-full border border-white/40 bg-black/60 text-white opacity-0 backdrop-blur-md transition duration-300 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
            <PlayIcon size={24} />
          </span>
        </div>

        <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
          <span className="max-w-[75%] truncate rounded-md border border-white/10 bg-black/65 px-2.5 py-1.5 text-[10px] font-semibold text-white backdrop-blur">
            {video.category || "Videos"}
          </span>

          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-black transition duration-300 group-hover:bg-red-600 group-hover:text-white">
            <PlayIcon size={16} />
          </span>
        </div>
      </div>

      <div className="px-0.5 pt-3">
        <h3 className="line-clamp-2 text-sm font-bold leading-5 text-white transition group-hover:text-red-400 sm:text-base">
          {title}
        </h3>

        {(video.name || video.description) && (
          <p className="mt-1.5 line-clamp-1 text-xs text-zinc-500">
            {video.name || video.description}
          </p>
        )}
      </div>
    </Link>
  );
}

function DriveFeatureCard({
  feature,
}: {
  feature: (typeof driveFeatures)[number];
}) {
  return (
    <article className="group relative aspect-[4/5] min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#151515]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={feature.image}
        alt={`${feature.title} — Palmyra`}
        loading="lazy"
        className="absolute inset-0 h-full w-full object-cover transition duration-700 ease-out group-hover:scale-105"
      />

      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent opacity-90" />

      <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
        <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-red-400">
          Palmyra culture
        </p>

        <h3 className="palmyra-heading mt-2 text-2xl text-white sm:text-3xl">
          {feature.title}
        </h3>

        <p className="mt-1 text-xs text-white/70">
          {feature.subtitle}
        </p>
      </div>
    </article>
  );
}

function ProductCard({ product }: { product: WatchProduct }) {
  const [imageError, setImageError] = useState(false);

  const hasDiscount =
    product.original_price !== null &&
    product.original_price > product.price;

  return (
    <Link
      href={`/store/${product.id}`}
      aria-label={`View ${product.name}`}
      className="group block min-w-0"
    >
      <article className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#111111] transition duration-300 hover:-translate-y-1 hover:border-red-500/40 hover:shadow-xl hover:shadow-red-950/10">
        <div className="relative aspect-[4/5] overflow-hidden bg-[#191919]">
          {!imageError && product.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.image}
              alt={product.name}
              loading="lazy"
              className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
              onError={() => setImageError(true)}
            />
          ) : (
            <div className="relative flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#1b1b1b] to-[#0d0d0d]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={FALLBACK_PRODUCT_IMAGE}
                alt=""
                className="absolute inset-0 h-full w-full object-cover opacity-40"
                onError={(event) => {
                  event.currentTarget.style.display = "none";
                }}
              />
              <span className="palmyra-wordmark relative text-3xl text-white/20">
                PALMYRA
              </span>
              <span className="relative text-[9px] font-bold uppercase tracking-[0.2em] text-zinc-500">
                Product image
              </span>
            </div>
          )}

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-70" />

          <div className="absolute left-3 top-3 flex flex-wrap gap-2">
            {product.is_out_of_stock && (
              <span className="rounded-md border border-red-500/30 bg-red-600 px-2.5 py-1.5 text-[9px] font-extrabold uppercase tracking-wider text-white shadow-lg">
                Out of Stock
              </span>
            )}

            {!product.is_out_of_stock && product.is_on_sale && (
              <span className="rounded-md border border-red-500/30 bg-red-600 px-2.5 py-1.5 text-[9px] font-extrabold uppercase tracking-wider text-white shadow-lg">
                On Sale
              </span>
            )}

            {!product.is_out_of_stock &&
              !product.is_on_sale &&
              hasDiscount && (
                <span className="rounded-md border border-red-500/30 bg-red-600 px-2.5 py-1.5 text-[9px] font-extrabold uppercase tracking-wider text-white shadow-lg">
                  {Math.round(
                    ((product.original_price! - product.price) /
                      product.original_price!) *
                      100
                  )}
                  % OFF
                </span>
              )}
          </div>

          <span className="absolute bottom-3 right-3 flex h-10 w-10 translate-y-2 items-center justify-center rounded-full border border-white/20 bg-black/70 text-white opacity-0 backdrop-blur-md transition duration-300 group-hover:translate-y-0 group-hover:opacity-100">
            <ArrowIcon />
          </span>
        </div>

        <div className="p-3 sm:p-4">
          <p className="mb-2 text-[9px] font-bold uppercase tracking-[0.2em] text-red-400">
            {product.category || "Palmyra Collection"}
          </p>

          <h3 className="line-clamp-2 min-h-[40px] text-sm font-extrabold leading-5 text-white transition group-hover:text-red-400 sm:text-base">
            {product.name}
          </h3>

          {product.description && (
            <p className="mt-2 line-clamp-2 text-xs leading-5 text-zinc-500">
              {product.description}
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-base font-extrabold text-white">
              {formatPrice(product.price)}
            </span>

            {hasDiscount && (
              <span className="text-xs text-zinc-500 line-through">
                {formatPrice(product.original_price!)}
              </span>
            )}
          </div>

          <div className="mt-3 flex min-h-9 items-center justify-center gap-2 rounded-lg bg-red-600 px-3 py-2 text-xs font-extrabold text-white transition group-hover:bg-red-500">
            View product
            <ArrowIcon />
          </div>
        </div>
      </article>
    </Link>
  );
}

function VideoSkeleton() {
  return (
    <div className="min-w-0 animate-pulse">
      <div className="aspect-video rounded-2xl bg-white/[0.07]" />
      <div className="mt-3 h-4 w-3/4 rounded bg-white/[0.07]" />
      <div className="mt-2 h-3 w-1/2 rounded bg-white/[0.04]" />
    </div>
  );
}

function ProductSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="aspect-[4/5] rounded-2xl bg-white/[0.07]" />
      <div className="mt-4 h-3 w-1/3 rounded bg-white/[0.07]" />
      <div className="mt-3 h-4 w-3/4 rounded bg-white/[0.07]" />
      <div className="mt-4 h-4 w-1/2 rounded bg-white/[0.07]" />
    </div>
  );
}

function LoadingLibrary() {
  return (
    <section
      className="mx-auto max-w-[1440px] px-5 pb-16 sm:px-10 lg:px-16"
      aria-label="Loading video library"
    >
      <div className="mb-7 flex items-center gap-3">
        <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500">
          Preparing your watch experience
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <VideoSkeleton key={index} />
        ))}
      </div>
    </section>
  );
}

export default function WatchPage() {
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [featuredIndex, setFeaturedIndex] = useState(0);

  const [adminVideos, setAdminVideos] = useState<ManagedVideo[]>([]);
  const [adminCategories, setAdminCategories] = useState<WatchCategory[]>([]);

  const [products, setProducts] = useState<WatchProduct[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);

  const [loadingVideos, setLoadingVideos] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [bannerError, setBannerError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // These three permanent Palmyra banner videos remain independent
  // of Admin-managed video content.
  const featuredVideos = useMemo(
    () =>
      videos.filter(
        (video) => video.type === "local" && video.featured === true
      ),
    []
  );

  const featuredVideo =
    featuredVideos.length > 0
      ? featuredVideos[featuredIndex % featuredVideos.length]
      : undefined;

  const featuredVideoUrl = featuredVideo
    ? getBannerVideoUrl(featuredVideo.id)
    : "";

  // Load Admin-managed YouTube and uploaded local videos.
  useEffect(() => {
    let cancelled = false;

    async function loadVideos() {
      try {
        setLoadingVideos(true);
        setLoadError("");

        const [youtubeResponse, localResponse] = await Promise.all([
          fetch("/api/videos?page=watch", {
            method: "GET",
            cache: "no-store",
          }),
          fetch("/api/local-videos?page=watch", {
            method: "GET",
            cache: "no-store",
          }),
        ]);

        const [youtubeResult, localResult] = await Promise.all([
          youtubeResponse.json(),
          localResponse.json(),
        ]);

        if (!youtubeResponse.ok) {
          throw new Error(
            youtubeResult.error || "Unable to load YouTube videos."
          );
        }

        if (!localResponse.ok) {
          throw new Error(
            localResult.error || "Unable to load local videos."
          );
        }

        if (
          !Array.isArray(youtubeResult.videos) ||
          !Array.isArray(localResult.videos)
        ) {
          throw new Error("Invalid video response from server.");
        }

        if (cancelled) return;

        setAdminVideos([
          ...youtubeResult.videos,
          ...localResult.videos,
        ]);

        const receivedCategories: WatchCategory[] = [
          ...(Array.isArray(youtubeResult.categories)
            ? youtubeResult.categories
            : []),
          ...(Array.isArray(localResult.categories)
            ? localResult.categories
            : []),
        ];

        const uniqueCategories = new Map<string, WatchCategory>();

        receivedCategories.forEach((category) => {
          if (
            typeof category.name !== "string" ||
            !category.name.trim() ||
            category.watch_enabled === false
          ) {
            return;
          }

          const key = category.name.trim().toLowerCase();

          if (!uniqueCategories.has(key)) {
            uniqueCategories.set(key, category);
          }
        });

        setAdminCategories(
          Array.from(uniqueCategories.values()).sort(
            (a, b) =>
              (a.watch_sort_order ?? 0) -
              (b.watch_sort_order ?? 0)
          )
        );
      } catch (error) {
        console.error("Watch page video loading error:", error);

        if (!cancelled) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Unable to load videos. Please try again."
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingVideos(false);
        }
      }
    }

    void loadVideos();

    return () => {
      cancelled = true;
    };
  }, [retryCount]);

  // Load active Store products.
  useEffect(() => {
    let cancelled = false;

    async function loadProducts() {
      try {
        setLoadingProducts(true);

        const supabase = createClient();

        const { data, error } = await supabase
          .from("products")
          .select(
            "id, name, price, original_price, category, description, image, is_on_sale, is_out_of_stock"
          )
          .eq("is_active", true)
          .order("created_at", { ascending: true });

        if (error) {
          throw error;
        }

        if (cancelled) return;

        const mappedProducts: WatchProduct[] = (data ?? []).map(
          (item) => ({
            id: String(item.id),
            name: item.name ?? "Palmyra Product",
            price: Number(item.price ?? 0),
            original_price:
              item.original_price === null ||
              item.original_price === undefined
                ? null
                : Number(item.original_price),
            category: item.category ?? "Accessories",
            description: item.description ?? null,
            image: item.image ?? null,
            is_on_sale: item.is_on_sale === true,
            is_out_of_stock: item.is_out_of_stock === true,
          })
        );

        setProducts(mappedProducts);
      } catch (error) {
        console.error("Watch page product loading error:", error);

        if (!cancelled) {
          setProducts([]);
        }
      } finally {
        if (!cancelled) {
          setLoadingProducts(false);
        }
      }
    }

    void loadProducts();

    return () => {
      cancelled = true;
    };
  }, []);

  // Attempt playback when the selected permanent banner changes.
  useEffect(() => {
    setBannerError(false);

    const player = videoRef.current;

    if (!player || !featuredVideoUrl) return;

    player.load();

    const playPromise = player.play();

    if (playPromise) {
      playPromise.catch((error) => {
        console.warn("Banner autoplay was prevented:", error);
      });
    }
  }, [featuredIndex, featuredVideoUrl]);

  // Only Admin-managed videos appear in the video library.
  const libraryVideos = useMemo(
    () =>
      adminVideos.filter((video) =>
        Boolean(video.category?.trim())
      ),
    [adminVideos]
  );

  const categories = useMemo(() => {
    const availableCategories = new Set(
      libraryVideos
        .map((video) => video.category?.trim().toLowerCase())
        .filter((category): category is string => Boolean(category))
    );

    const orderedCategories = adminCategories
      .filter((category) =>
        availableCategories.has(category.name.trim().toLowerCase())
      )
      .map((category) => category.name.trim());

    const extraCategories = Array.from(
      new Set(
        libraryVideos
          .map((video) => video.category?.trim())
          .filter((category): category is string => Boolean(category))
      )
    ).filter(
      (category) =>
        !orderedCategories.some(
          (ordered) => ordered.toLowerCase() === category.toLowerCase()
        )
    );

    return [...orderedCategories, ...extraCategories];
  }, [libraryVideos, adminCategories]);

  const filteredVideos = useMemo(() => {
    const query = search.trim().toLowerCase();

    return libraryVideos.filter((video) => {
      const videoCategory = video.category?.trim() || "";

      const matchesCategory =
        activeCategory === "All" ||
        videoCategory.toLowerCase() === activeCategory.toLowerCase();

      const matchesSearch =
        !query ||
        [
          video.title,
          video.name,
          video.description,
          videoCategory,
        ]
          .filter(Boolean)
          .some((value) =>
            value!.toLowerCase().includes(query)
          );

      return matchesCategory && matchesSearch;
    });
  }, [libraryVideos, search, activeCategory]);

  const visibleCategories = useMemo(
    () =>
      categories.filter((category) =>
        filteredVideos.some(
          (video) =>
            video.category?.trim().toLowerCase() ===
            category.toLowerCase()
        )
      ),
    [categories, filteredVideos]
  );

  const scrollCategory = useCallback(
    (category: string, direction: "left" | "right") => {
      const element = rowRefs.current[category];

      if (!element) return;

      element.scrollBy({
        left:
          direction === "left"
            ? -element.clientWidth * 0.85
            : element.clientWidth * 0.85,
        behavior: "smooth",
      });
    },
    []
  );

  function playNextFeatured() {
    if (featuredVideos.length < 2) return;

    setFeaturedIndex((current) =>
      current >= featuredVideos.length - 1 ? 0 : current + 1
    );
  }

  function clearFilters() {
    setSearch("");
    setActiveCategory("All");
  }

  return (
    <main className="min-h-screen overflow-hidden bg-[#080808] text-white">

      {/* CINEMATIC RESPONSIVE HERO */}
      <section className="watch-hero relative isolate flex min-h-[690px] overflow-hidden bg-[#080808] sm:min-h-[720px] lg:min-h-0 lg:aspect-[12/5] lg:max-h-[850px]">

        {featuredVideo && featuredVideoUrl && !bannerError && (
          <video
            ref={videoRef}
            key={featuredVideo.id}
            autoPlay
            muted
            playsInline
            loop={false}
            preload="auto"
            onEnded={playNextFeatured}
            onError={() => {
              console.error(
                `Could not load Palmyra Watch banner video: ${featuredVideo.id}`
              );
              setBannerError(true);
            }}
            aria-label="Featured Palmyra banner video"
            className="absolute inset-0 h-full w-full object-cover object-center"
          >
            <source src={featuredVideoUrl} type="video/mp4" />
          </video>
        )}

        {bannerError && featuredVideo && (
          <div className="absolute inset-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={featuredVideo.thumbnail || FALLBACK_THUMBNAIL}
              alt="Palmyra featured video"
              className="h-full w-full object-cover object-center opacity-60"
              onError={(event) => {
                event.currentTarget.src = FALLBACK_THUMBNAIL;
              }}
            />
          </div>
        )}

        {!featuredVideo && (
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(185,28,28,0.20),_transparent_50%)]" />
        )}

        <div className="absolute inset-0 bg-gradient-to-r from-black via-black/75 to-black/20" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#080808] via-black/10 to-black/30" />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(0,0,0,0.35),transparent_75%)]" />

        <div className="relative z-10 mx-auto flex min-h-[690px] w-full max-w-[1440px] items-end px-5 pb-16 pt-28 sm:min-h-[720px] sm:px-10 sm:pb-20 lg:min-h-0 lg:items-center lg:px-16 lg:pb-16 lg:pt-20">

          <div className="w-full max-w-4xl">

            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/50 px-4 py-2.5 backdrop-blur-xl">
              <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
              <span className="text-[9px] font-bold uppercase tracking-[0.23em] text-white/90 sm:text-[10px]">
                The Palmyra streaming experience
              </span>
            </div>

            <p className="mb-4 text-[10px] font-bold uppercase tracking-[0.35em] text-red-500 sm:text-xs">
              Culture. Sport. Identity.
            </p>

            <h1 className="palmyra-heading max-w-4xl text-[clamp(3.1rem,8vw,7rem)] leading-[0.9] tracking-tight">
              YOUR WORLD.
              <br />
              YOUR <span className="text-red-500">GAME.</span>
              <br />
              YOUR STORIES.
            </h1>

            <p className="mt-6 max-w-xl text-sm leading-7 text-zinc-200 sm:text-base sm:leading-8">
              Discover the moments, people and stories that move
              culture forward.
            </p>

            <div className="mt-8 flex flex-col gap-3 min-[420px]:flex-row">

              <a
                href="#video-library"
                className="group inline-flex min-h-12 items-center justify-center gap-3 rounded-xl bg-red-600 px-6 py-3 text-xs font-extrabold uppercase tracking-[0.12em] text-white shadow-lg shadow-red-950/30 transition duration-300 hover:scale-[1.02] hover:bg-red-500"
              >
                <PlayIcon size={17} />
                Start watching
              </a>

              <Link
                href="/store"
                className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/25 bg-white/[0.07] px-6 py-3 text-xs font-bold uppercase tracking-[0.12em] text-white backdrop-blur-md transition duration-300 hover:border-red-500 hover:bg-red-600"
              >
                Explore Store
                <span className="ml-3 text-base">↗</span>
              </Link>

            </div>

            {featuredVideos.length > 1 && (
              <div className="mt-10 flex items-center gap-3">

                {featuredVideos.map((video, index) => (
                  <button
                    key={video.id}
                    type="button"
                    onClick={() => setFeaturedIndex(index)}
                    aria-label={`Play featured video ${index + 1}`}
                    aria-pressed={index === featuredIndex}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      index === featuredIndex
                        ? "w-12 bg-red-500"
                        : "w-5 bg-white/40 hover:bg-white"
                    }`}
                  />
                ))}

                <span className="ml-1 text-[10px] font-bold uppercase tracking-[0.2em] text-white/60">
                  {String(featuredIndex + 1).padStart(2, "0")}
                  {" / "}
                  {String(featuredVideos.length).padStart(2, "0")}
                </span>

              </div>
            )}

          </div>

          <div className="absolute bottom-12 right-10 hidden max-w-[230px] border-l border-red-500/70 pl-5 xl:block">
            <p className="text-[9px] font-bold uppercase tracking-[0.25em] text-red-400">
              More than entertainment
            </p>
            <p className="mt-3 text-sm font-semibold leading-6 text-white/80">
              Stories that inspire.
              <br />
              Moments that connect.
              <br />
              A culture that moves.
            </p>
          </div>

        </div>

        <div className="pointer-events-none absolute bottom-0 left-0 right-0 z-10 h-32 bg-gradient-to-t from-[#080808] to-transparent" />

        <div className="pointer-events-none absolute right-5 top-1/2 z-10 hidden -translate-y-1/2 select-none lg:block">
          <span className="palmyra-heading text-[10px] uppercase tracking-[0.45em] text-white/35 [writing-mode:vertical-rl]">
            PALMYRA WATCH
          </span>
        </div>

      </section>

      {/* DISCOVERY INTRO */}
      <section
        id="video-library"
        className="mx-auto max-w-[1440px] scroll-mt-20 px-5 pb-10 pt-12 sm:px-10 sm:pt-16 lg:px-16"
      >

        <div className="flex flex-col justify-between gap-7 lg:flex-row lg:items-end">

          <div>
            <p className="palmyra-eyebrow text-red-500">
              Made for your next watch
            </p>

            <h2 className="palmyra-heading mt-3 text-3xl sm:text-5xl">
              Discover <span className="text-red-500">more.</span>
            </h2>

            <p className="mt-3 max-w-lg text-sm leading-6 text-zinc-400">
              Originals, football, entertainment and everything
              worth watching.
            </p>
          </div>

          <div className="flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.035] px-4 py-3 transition focus-within:border-red-500/50 lg:w-[380px]">

            <span className="text-zinc-500">
              <SearchIcon />
            </span>

            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search videos, creators..."
              aria-label="Search videos"
              className="w-full min-w-0 bg-transparent text-sm text-white outline-none placeholder:text-zinc-600"
            />

            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="shrink-0 text-xs font-bold text-zinc-400 transition hover:text-red-400"
              >
                Clear
              </button>
            )}

          </div>

        </div>

        {/* CATEGORY FILTERS */}
        <div className="mt-9 flex gap-2 overflow-x-auto pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">

          {["All", ...categories].map((category) => {
            const isActive =
              activeCategory.toLowerCase() === category.toLowerCase();

            return (
              <button
                key={category}
                type="button"
                onClick={() => setActiveCategory(category)}
                aria-pressed={isActive}
                className={`shrink-0 rounded-full border px-5 py-2.5 text-xs font-bold transition duration-300 ${
                  isActive
                    ? "border-red-500 bg-red-600 text-white shadow-lg shadow-red-950/30"
                    : "border-white/10 bg-white/[0.025] text-zinc-400 hover:border-white/30 hover:text-white"
                }`}
              >
                {category}
              </button>
            );
          })}

        </div>

        {/* LIBRARY STATUS */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-5">

          <div>
            <h3 className="palmyra-section-title text-lg">
              {activeCategory === "All" ? "All videos" : activeCategory}
            </h3>

            <p className="mt-1 text-xs text-zinc-500">
              {loadingVideos
                ? "Loading videos..."
                : `${filteredVideos.length} ${
                    filteredVideos.length === 1 ? "video" : "videos"
                  } available`}
            </p>
          </div>

          <div className="flex items-center gap-2">

            <span className="rounded-lg border border-white/10 px-3 py-2 text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-400">
              {categories.length}{" "}
              {categories.length === 1 ? "category" : "categories"}
            </span>

            {(search || activeCategory !== "All") && (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-lg border border-red-500/30 px-3 py-2 text-[10px] font-bold uppercase tracking-[0.16em] text-red-400 transition hover:bg-red-600 hover:text-white"
              >
                Reset filters
              </button>
            )}

          </div>

        </div>

      </section>

      {/* LOADING STATE */}
      {loadingVideos && <LoadingLibrary />}

      {/* ERROR STATE */}
      {!loadingVideos && loadError && (
        <section className="mx-auto max-w-[1440px] px-5 pb-16 sm:px-10 lg:px-16">

          <div className="rounded-3xl border border-red-500/20 bg-red-500/[0.05] px-5 py-16 text-center">

            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-red-500/20 bg-red-500/10 text-red-400">
              <SearchIcon />
            </div>

            <h3 className="mt-5 text-xl font-bold">
              Unable to load videos
            </h3>

            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-zinc-400">
              {loadError}
            </p>

            <button
              type="button"
              onClick={() => setRetryCount((count) => count + 1)}
              className="mt-6 rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-red-500"
            >
              Try again
            </button>

          </div>

        </section>
      )}

      {/* VIDEO COLLECTIONS */}
      {!loadingVideos && !loadError && filteredVideos.length > 0 && (
        <section className="mx-auto max-w-[1440px] px-5 pb-16 sm:px-10 lg:px-16">

          {visibleCategories.map((category) => {
            const categoryVideos = filteredVideos
              .filter(
                (video) =>
                  video.category?.trim().toLowerCase() ===
                  category.toLowerCase()
              )
              .sort((a, b) => {
                const dateA = a.created_at
                  ? new Date(a.created_at).getTime()
                  : 0;

                const dateB = b.created_at
                  ? new Date(b.created_at).getTime()
                  : 0;

                return dateB - dateA;
              });

            const categoryInfo = adminCategories.find(
              (item) =>
                item.name.trim().toLowerCase() ===
                category.toLowerCase()
            );

            return (
              <section
                key={category}
                id={`category-${encodeURIComponent(category)}`}
                className="mb-14 scroll-mt-28 sm:mb-16"
              >

                <div className="mb-5 flex items-end justify-between gap-4">

                  <div className="min-w-0">

                    <p className="palmyra-eyebrow text-red-500">
                      Explore collection
                    </p>

                    <h3 className="palmyra-section-title mt-2 text-2xl sm:text-3xl">
                      {category}
                    </h3>

                    {categoryInfo?.description && (
                      <p className="mt-2 max-w-xl text-xs leading-5 text-zinc-500">
                        {categoryInfo.description}
                      </p>
                    )}

                    <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.15em] text-zinc-600">
                      {categoryVideos.length}{" "}
                      {categoryVideos.length === 1 ? "video" : "videos"}
                    </p>

                  </div>

                  {categoryVideos.length > 2 && (
                    <div className="flex shrink-0 items-center gap-2">

                      <button
                        type="button"
                        onClick={() => scrollCategory(category, "left")}
                        aria-label={`Scroll ${category} videos left`}
                        className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-white transition hover:border-red-500 hover:bg-red-600"
                      >
                        <ArrowIcon direction="left" />
                      </button>

                      <button
                        type="button"
                        onClick={() => scrollCategory(category, "right")}
                        aria-label={`Scroll ${category} videos right`}
                        className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-white transition hover:border-red-500 hover:bg-red-600"
                      >
                        <ArrowIcon />
                      </button>

                    </div>
                  )}

                </div>

                <div
                  ref={(element) => {
                    rowRefs.current[category] = element;
                  }}
                  className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-5"
                >

                  {categoryVideos.map((video) => (
                    <div
                      key={video.id}
                      className="w-[86%] min-w-[86%] snap-start min-[480px]:w-[70%] min-[480px]:min-w-[70%] sm:w-[48%] sm:min-w-[48%] lg:w-[32%] lg:min-w-[32%]"
                    >
                      <VideoCard video={video} />
                    </div>
                  ))}

                </div>

              </section>
            );
          })}

        </section>
      )}

      {/* EMPTY VIDEO STATE */}
      {!loadingVideos && !loadError && filteredVideos.length === 0 && (
        <section className="mx-auto max-w-[1440px] px-5 pb-16 sm:px-10 lg:px-16">

          <div className="rounded-3xl border border-white/10 bg-white/[0.025] px-5 py-20 text-center">

            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-zinc-400">
              <SearchIcon />
            </div>

            <h3 className="mt-5 text-xl font-bold">
              {libraryVideos.length === 0
                ? "No videos available yet"
                : "No videos found"}
            </h3>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-500">
              {libraryVideos.length === 0
                ? "Videos added and made visible through Admin will appear here."
                : "Try another search or select a different category."}
            </p>

            <button
              type="button"
              onClick={clearFilters}
              className="mt-6 rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-red-500"
            >
              Show all videos
            </button>

          </div>

        </section>
      )}

      {/* =========================================
          PALMYRA FEATURED VISUAL COLLECTION
          FOOTBALL / SPORTS / LIFESTYLE / GYM
      ========================================= */}
      <section className="border-y border-white/[0.07] bg-[#0b0b0b]">

        <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-10 sm:py-20 lg:px-16">

          <div className="mb-8">
            <p className="palmyra-eyebrow text-red-500">
              Find your passion
            </p>

            <h2 className="palmyra-heading mt-3 text-3xl sm:text-5xl">
              Find your <span className="text-red-500">drive.</span>
            </h2>

            <p className="mt-3 max-w-xl text-sm leading-6 text-zinc-400">
              From the pitch to the gym, discover the culture,
              movement and lifestyle that drive you.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {driveFeatures.map((feature) => (
              <DriveFeatureCard
                key={feature.title}
                feature={feature}
              />
            ))}
          </div>

        </div>

      </section>

      {/* =========================================
          PALMYRA STORE COLLECTION
          ONLY TWO PRODUCTS
      ========================================= */}
      <section className="relative border-b border-white/[0.07] bg-[#080808]">

        <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-10 sm:py-20 lg:px-16">

          <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">

            <div>
              <p className="palmyra-eyebrow text-red-500">
                Beyond the collection
              </p>

              <h2 className="palmyra-heading mt-3 text-3xl sm:text-5xl">
                Wear <span className="text-red-500">Palmyra.</span>
              </h2>

              <p className="mt-3 max-w-xl text-sm leading-6 text-zinc-400">
                Discover the latest Palmyra sportswear and accessories.
                Take your identity beyond the screen.
              </p>
            </div>

            <Link
              href="/store"
              className="group inline-flex min-h-12 shrink-0 items-center justify-center gap-3 self-start rounded-xl border border-white/15 bg-white/[0.035] px-5 py-3 text-sm font-bold text-white transition hover:border-red-500/50 hover:bg-red-600 sm:self-auto"
            >
              Explore Store
              <span className="transition-transform group-hover:translate-x-1">
                →
              </span>
            </Link>

          </div>

          {loadingProducts ? (
            <div className="flex gap-4 overflow-hidden sm:gap-5">
              <div className="w-[48%] min-w-[48%] sm:w-[32%] sm:min-w-[32%]">
                <ProductSkeleton />
              </div>
              <div className="w-[48%] min-w-[48%] sm:w-[32%] sm:min-w-[32%]">
                <ProductSkeleton />
              </div>
            </div>
          ) : products.length > 0 ? (
            <div className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-5">

              {products.slice(0, 2).map((product) => (
                <div
                  key={product.id}
                  className="w-[48%] min-w-[48%] snap-start sm:w-[32%] sm:min-w-[32%]"
                >
                  <ProductCard product={product} />
                </div>
              ))}

            </div>
          ) : (
            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] px-5 py-12 text-center">
              <p className="text-sm font-semibold text-zinc-400">
                The Palmyra collection is coming soon.
              </p>
              <Link
                href="/store"
                className="mt-4 inline-flex items-center gap-2 text-xs font-bold text-red-400 transition hover:text-red-300"
              >
                Visit Store
                <span>↗</span>
              </Link>
            </div>
          )}

        </div>

      </section>

      {/* DISCOVER PALMYRA */}
      <section className="mx-auto max-w-[1440px] px-5 py-16 sm:px-10 lg:px-16">

        <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#1a1010] via-[#101010] to-[#080808] p-7 sm:p-12">

          <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-red-600/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-red-600/[0.06] blur-3xl" />

          <div className="relative flex flex-col justify-between gap-8 sm:flex-row sm:items-center">

            <div className="max-w-2xl">

              <p className="palmyra-eyebrow text-red-500">
                Stay in the game
              </p>

              <h3 className="palmyra-heading mt-3 text-2xl sm:text-4xl">
                Watch it. Live it. Wear it.
              </h3>

              <p className="mt-3 max-w-xl text-sm leading-7 text-zinc-400">
                Discover the Palmyra collection and bring your passion
                beyond the screen.
              </p>

            </div>

            <Link
              href="/store"
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-3 rounded-xl border border-red-600 bg-red-600 px-6 py-3 text-sm font-bold text-white transition duration-200 hover:scale-[1.03] hover:border-red-500 hover:bg-red-500 hover:shadow-lg hover:shadow-red-950/40"
            >
              Explore the store
              <span aria-hidden="true">↗</span>
            </Link>

          </div>

        </div>

      </section>

    </main>
  );
}