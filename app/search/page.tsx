
"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Suspense,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { createClient } from "@/lib/supabase/client";

type Product = {
  id: string;
  name: string;
  price: number | string;
  category: string | null;
  description: string | null;
  image: string | null;
};

type Video = {
  id: string;
  type: "youtube" | "local";
  title: string;
  name?: string;
  description?: string;
  category?: string;
  thumbnail?: string;
  thumbnailUrl?: string;
  featured?: boolean;
};

const suggestions = [
  "Football",
  "Movies",
  "Sports",
  "Palmyra",
  "LevelUp",
];

function SearchIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 4.5 4.5" strokeLinecap="round" />
    </svg>
  );
}

function ArrowIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path
        d="M5 12h14m-6-6 6 6-6 6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6">
      <path d="M8 5.8c0-.8.9-1.3 1.6-.9l10 6.2a1.1 1.1 0 0 1 0 1.8l-10 6.2c-.7.4-1.6-.1-1.6-.9V5.8Z" />
    </svg>
  );
}

function ShoppingBagIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path
        d="M5 8h14l1 13H4L5 8Z"
        strokeLinejoin="round"
      />
      <path d="M9 9V6a3 3 0 0 1 6 0v3" strokeLinecap="round" />
    </svg>
  );
}

function VideoCard({ video }: { video: Video }) {
  const thumbnail =
    video.thumbnailUrl ||
    video.thumbnail ||
    (video.type === "youtube"
      ? `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`
      : "");

  return (
    <Link
      href={`/watch/${encodeURIComponent(video.id)}`}
      className="group block min-w-0"
    >
      <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/[0.09] bg-[#151515] shadow-lg shadow-black/20 transition duration-500 group-hover:-translate-y-1 group-hover:border-red-500/40 group-hover:shadow-[0_18px_45px_rgba(220,38,38,0.12)]">
        {thumbnail ? (
          <img
            src={thumbnail}
            alt={video.title}
            loading="lazy"
            className="h-full w-full object-cover transition duration-700 group-hover:scale-110 group-hover:brightness-75"
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-gradient-to-br from-zinc-800 via-zinc-900 to-black">
            <PlayIcon />
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-black/10" />

        <div className="absolute left-3 top-3 flex items-center gap-2">
          <span className="rounded-md border border-white/15 bg-black/55 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.15em] text-white backdrop-blur-md">
            {video.type === "youtube" ? "YouTube" : "Palmyra"}
          </span>
        </div>

        <div className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-14 w-14 translate-y-3 scale-90 items-center justify-center rounded-full border border-white/30 bg-red-600 text-white opacity-0 shadow-[0_0_35px_rgba(220,38,38,0.45)] backdrop-blur-md transition duration-300 group-hover:translate-y-0 group-hover:scale-100 group-hover:opacity-100">
            <PlayIcon />
          </span>
        </div>

        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
          <span className="max-w-[75%] truncate rounded-md border border-white/10 bg-black/50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-200 backdrop-blur-md">
            {video.category || "Palmyra"}
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider text-white/80">
            Watch now
          </span>
        </div>
      </div>

      <div className="mt-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="line-clamp-2 text-sm font-bold leading-6 text-white transition group-hover:text-red-400 sm:text-base">
            {video.title}
          </h3>
          {video.description && (
            <p className="mt-1 line-clamp-1 text-xs text-zinc-500">
              {video.description}
            </p>
          )}
        </div>
        <ArrowIcon className="mt-1 shrink-0 text-zinc-600 transition group-hover:translate-x-1 group-hover:text-red-400" />
      </div>
    </Link>
  );
}

function ProductCard({ product }: { product: Product }) {
  const price = Number(product.price);

  return (
    <Link
      href={`/store/${encodeURIComponent(product.id)}`}
      className="group block min-w-0"
    >
      <div className="relative aspect-square overflow-hidden rounded-2xl border border-white/[0.09] bg-gradient-to-br from-[#1b1b1b] to-[#090909] transition duration-500 group-hover:-translate-y-1 group-hover:border-red-500/40 group-hover:shadow-[0_18px_45px_rgba(220,38,38,0.10)]">
        {product.image ? (
          <img
            src={product.image}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-contain p-5 transition duration-700 group-hover:scale-110 sm:p-7"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-zinc-700">
            <ShoppingBagIcon />
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-white/[0.025]" />

        {product.category && (
          <span className="absolute left-3 top-3 max-w-[75%] truncate rounded-md border border-white/10 bg-black/55 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-zinc-300 backdrop-blur-md">
            {product.category}
          </span>
        )}

        <span className="absolute bottom-3 right-3 flex h-10 w-10 translate-y-2 items-center justify-center rounded-full bg-red-600 text-white opacity-0 shadow-lg transition duration-300 group-hover:translate-y-0 group-hover:opacity-100">
          <ArrowIcon />
        </span>
      </div>

      <div className="mt-3">
        <h3 className="line-clamp-2 text-sm font-bold leading-6 text-white transition group-hover:text-red-400 sm:text-base">
          {product.name}
        </h3>
        {product.description && (
          <p className="mt-1 line-clamp-1 text-xs text-zinc-500">
            {product.description}
          </p>
        )}
        <p className="mt-3 text-base font-extrabold text-white">
          ₹{Number.isFinite(price) ? price.toLocaleString("en-IN") : "—"}
        </p>
      </div>
    </Link>
  );
}

function SectionHeading({
  eyebrow,
  title,
  count,
  href,
  linkLabel,
}: {
  eyebrow: string;
  title: string;
  count: number;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="mb-2 flex items-center gap-2">
          <span className="h-5 w-1 rounded-full bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.5)]" />
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-red-400 sm:text-xs">
            {eyebrow}
          </p>
        </div>
        <h2 className="text-2xl font-black tracking-tight sm:text-3xl">
          {title}
          <span className="ml-3 align-middle text-sm font-semibold text-zinc-500">
            {count}
          </span>
        </h2>
      </div>

      {href && linkLabel && (
        <Link
          href={href}
          className="group inline-flex items-center gap-2 text-xs font-bold text-zinc-400 transition hover:text-red-400 sm:text-sm"
        >
          {linkLabel}
          <ArrowIcon className="transition group-hover:translate-x-1" />
        </Link>
      )}
    </div>
  );
}

function SearchResults() {
  const searchParams = useSearchParams();
  const query = (searchParams.get("q") || "").trim();
  const normalizedQuery = query.toLowerCase();

  const [searchInput, setSearchInput] = useState(query);
  const [videos, setVideos] = useState<Video[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingVideos, setLoadingVideos] = useState(true);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [videoError, setVideoError] = useState("");
  const [productError, setProductError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    setSearchInput(query);
  }, [query]);

  useEffect(() => {
    let cancelled = false;

    async function loadVideos() {
      setLoadingVideos(true);
      setVideoError("");

      try {
        const responses = await Promise.allSettled([
          fetch("/api/videos", { cache: "no-store" }),
          fetch("/api/local-videos", { cache: "no-store" }),
        ]);

        if (cancelled) return;

        const collected: Video[] = [];
        const failures: string[] = [];

        for (let index = 0; index < responses.length; index++) {
          const result = responses[index];

          if (result.status === "rejected") {
            failures.push(
              index === 0 ? "YouTube videos" : "Local videos"
            );
            continue;
          }

          if (!result.value.ok) {
            failures.push(
              index === 0 ? "YouTube videos" : "Local videos"
            );
            continue;
          }

          try {
            const payload = await result.value.json();
            const rows = Array.isArray(payload?.videos)
              ? payload.videos
              : [];

            collected.push(...rows);
          } catch {
            failures.push(
              index === 0 ? "YouTube videos" : "Local videos"
            );
          }
        }

        if (cancelled) return;

        const uniqueVideos = new Map<string, Video>();

        for (const video of collected) {
          if (!video?.id || !video?.title) continue;

          const type = video.type === "local" ? "local" : "youtube";
          const key = `${type}:${video.id}`;

          uniqueVideos.set(key, {
            ...video,
            type,
            title: video.title,
            thumbnailUrl:
              video.thumbnailUrl || video.thumbnail ||
              (type === "youtube"
                ? `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`
                : undefined),
          });
        }

        setVideos(Array.from(uniqueVideos.values()));

        if (failures.length === 2) {
          setVideoError("We couldn't load videos right now.");
        } else if (failures.length === 1) {
          setVideoError(
            `${failures[0]} couldn't be loaded. Other video results are still available.`
          );
        }
      } catch (error) {
        console.error("Search video loading failed:", error);
        if (!cancelled) {
          setVideos([]);
          setVideoError("We couldn't load videos right now.");
        }
      } finally {
        if (!cancelled) setLoadingVideos(false);
      }
    }

    loadVideos();

    return () => {
      cancelled = true;
    };
  }, [retryCount]);

  useEffect(() => {
    let cancelled = false;

    async function loadProducts() {
      setLoadingProducts(true);
      setProductError("");

      try {
        const { data, error } = await supabase
          .from("products")
          .select("id, name, price, category, description, image")
          .eq("is_active", true)
          .order("created_at", { ascending: true });

        if (cancelled) return;

        if (error) {
          console.error("Search product loading failed:", error);
          setProductError("We couldn't load products right now.");
          setProducts([]);
        } else {
          setProducts((data ?? []) as Product[]);
        }
      } catch (error) {
        console.error("Search product loading failed:", error);
        if (!cancelled) {
          setProductError("We couldn't load products right now.");
          setProducts([]);
        }
      } finally {
        if (!cancelled) setLoadingProducts(false);
      }
    }

    loadProducts();

    return () => {
      cancelled = true;
    };
  }, [supabase, retryCount]);

  const matchingVideos = useMemo(() => {
    if (!normalizedQuery) return videos;

    return videos.filter((video) =>
      [
        video.title,
        video.name,
        video.description,
        video.category,
        video.type,
      ].some((value) =>
        value?.toLowerCase().includes(normalizedQuery)
      )
    );
  }, [videos, normalizedQuery]);

  const matchingProducts = useMemo(() => {
    if (!normalizedQuery) return products;

    return products.filter((product) =>
      [
        product.name,
        product.category,
        product.description,
      ].some((value) =>
        value?.toLowerCase().includes(normalizedQuery)
      )
    );
  }, [products, normalizedQuery]);

  const totalResults =
    matchingVideos.length + matchingProducts.length;

  const isLoading = loadingVideos || loadingProducts;

  const noResults =
    normalizedQuery.length > 0 &&
    !isLoading &&
    !videoError &&
    !productError &&
    totalResults === 0;

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const value = searchInput.trim();

    window.location.href = value
      ? `/search?q=${encodeURIComponent(value)}`
      : "/search";
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#080808] text-white">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[650px] bg-[radial-gradient(ellipse_at_50%_0%,rgba(220,38,38,0.19),transparent_65%)]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-40 top-[420px] h-[420px] w-[420px] rounded-full bg-red-600/[0.055] blur-[110px]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -left-48 top-[1050px] h-[380px] w-[380px] rounded-full bg-red-600/[0.04] blur-[100px]"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-[1440px] px-5 pb-24 pt-9 sm:px-8 sm:pt-12 lg:px-12">
        <header className="search-enter relative mb-12 border-b border-white/[0.09] pb-9 sm:mb-16 sm:pb-12">
          <div className="mb-8 flex items-center gap-2.5">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-40" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
            </span>
            <p className="text-[10px] font-black uppercase tracking-[0.28em] text-red-400 sm:text-xs">
              The Palmyra discovery experience
            </p>
          </div>

          <div className="grid gap-9 lg:grid-cols-[1fr_0.9fr] lg:items-end">
            <div>
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500">
                Watch. Discover. Wear.
              </p>

              <h1 className="max-w-3xl text-5xl font-black leading-[0.98] tracking-[-0.055em] sm:text-6xl md:text-7xl">
                Find your
                <span className="mt-2 block bg-gradient-to-r from-red-400 via-red-500 to-red-700 bg-clip-text text-transparent">
                  next favourite.
                </span>
              </h1>

              <p className="mt-6 max-w-lg text-sm leading-7 text-zinc-400 sm:text-base">
                Discover the videos you love, explore the world of sport and
                culture, and find your next Palmyra favourite.
              </p>
            </div>

            <div className="relative">
              <form
                onSubmit={submitSearch}
                role="search"
                className="group relative"
              >
                <label
                  htmlFor="palmyra-search"
                  className="mb-3 block text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400"
                >
                  Search across Palmyra
                </label>

                <div className="relative flex items-center gap-3 rounded-2xl border border-white/[0.12] bg-[#151515]/90 p-2 pl-4 shadow-2xl shadow-black/30 transition duration-300 focus-within:border-red-500/70 focus-within:bg-[#191919] focus-within:shadow-[0_0_40px_rgba(220,38,38,0.12)]">
                  <SearchIcon className="h-5 w-5 shrink-0 text-zinc-500 transition group-focus-within:text-red-400" />

                  <input
                    id="palmyra-search"
                    type="search"
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                    placeholder="Videos, football, products..."
                    autoComplete="off"
                    className="min-w-0 flex-1 bg-transparent py-3.5 text-sm text-white outline-none placeholder:text-zinc-600"
                  />

                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => setSearchInput("")}
                      aria-label="Clear search"
                      className="rounded-full p-2 text-zinc-500 transition hover:bg-white/10 hover:text-white"
                    >
                      <span className="text-lg leading-none">×</span>
                    </button>
                  )}

                  <button
                    type="submit"
                    className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-red-600 px-4 py-3.5 text-xs font-black uppercase tracking-wider text-white shadow-lg shadow-red-950/30 transition duration-300 hover:-translate-y-0.5 hover:bg-red-500 hover:shadow-red-900/30 active:translate-y-0 sm:px-6 sm:text-sm"
                  >
                    Search
                    <ArrowIcon />
                  </button>
                </div>

                <p className="mt-3 text-[11px] text-zinc-600">
                  One search. Videos and products, together.
                </p>
              </form>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-zinc-600">
              Explore
            </span>
            {suggestions.map((suggestion, index) => (
              <Link
                key={suggestion}
                href={`/search?q=${encodeURIComponent(suggestion)}`}
                style={{ animationDelay: `${index * 55}ms` }}
                className="search-chip rounded-full border border-white/[0.10] bg-white/[0.035] px-3.5 py-2 text-[11px] font-semibold text-zinc-400 transition duration-300 hover:-translate-y-0.5 hover:border-red-500/50 hover:bg-red-500/10 hover:text-white"
              >
                {suggestion}
              </Link>
            ))}
          </div>
        </header>

        <section className="search-enter mb-12 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.24em] text-zinc-600">
              Discovery results
            </p>
            <h2 className="text-2xl font-black tracking-tight sm:text-3xl">
              {normalizedQuery ? (
                <>
                  Results for{" "}
                  <span className="break-all text-red-400">
                    “{query}”
                  </span>
                </>
              ) : (
                "Explore Palmyra"
              )}
            </h2>
            <p className="mt-2 text-xs text-zinc-500 sm:text-sm">
              {normalizedQuery
                ? "Showing matching videos and products."
                : "Explore the latest available videos and products."}
            </p>
          </div>

          {!isLoading && !videoError && !productError && (
            <div className="rounded-full border border-white/[0.09] bg-white/[0.035] px-4 py-2 text-xs text-zinc-400">
              <span className="font-black text-white">{totalResults}</span>{" "}
              {totalResults === 1 ? "result" : "results"}
            </div>
          )}
        </section>

        {isLoading && (
          <section className="mb-14" aria-label="Loading search results">
            <div className="mb-6 h-7 w-44 animate-pulse rounded-lg bg-white/[0.07]" />
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
              {[1, 2, 3, 4].map((item) => (
                <div key={item} className="animate-pulse">
                  <div className="aspect-video rounded-2xl bg-white/[0.055]" />
                  <div className="mt-4 h-4 w-4/5 rounded bg-white/[0.07]" />
                  <div className="mt-3 h-3 w-2/5 rounded bg-white/[0.045]" />
                </div>
              ))}
            </div>
          </section>
        )}

        {!isLoading && videoError && (
          <div
            role="alert"
            className="mb-8 rounded-2xl border border-red-500/20 bg-red-500/[0.06] p-5"
          >
            <p className="text-sm font-bold text-white">Video results unavailable</p>
            <p className="mt-2 text-xs leading-6 text-zinc-400">{videoError}</p>
            <button
              type="button"
              onClick={() => setRetryCount((count) => count + 1)}
              className="mt-4 rounded-lg bg-red-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-red-500"
            >
              Retry loading
            </button>
          </div>
        )}

        {!loadingVideos && matchingVideos.length > 0 && (
          <section className="search-section mb-16">
            <SectionHeading
              eyebrow="Your next watch"
              title="Videos"
              count={matchingVideos.length}
              href="/watch"
              linkLabel="Explore Watch"
            />

            <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
              {matchingVideos.map((video, index) => (
                <div
                  key={`${video.type}:${video.id}`}
                  className="search-card"
                  style={{ animationDelay: `${Math.min(index * 65, 450)}ms` }}
                >
                  <VideoCard video={video} />
                </div>
              ))}
            </div>
          </section>
        )}

        {!loadingVideos &&
          !videoError &&
          normalizedQuery.length > 0 &&
          matchingVideos.length === 0 && (
            <section className="mb-12 rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.015] p-6 sm:p-8">
              <p className="text-sm font-bold text-white">No matching videos</p>
              <p className="mt-2 text-xs leading-6 text-zinc-500">
                Try another title, category or keyword, or browse all videos.
              </p>
              <Link
                href="/watch"
                className="mt-4 inline-flex items-center gap-2 text-xs font-bold text-red-400 transition hover:text-red-300"
              >
                Explore all videos <ArrowIcon />
              </Link>
            </section>
          )}

        <section className="search-section mb-14">
          <SectionHeading
            eyebrow="Wear the identity"
            title="Products"
            count={matchingProducts.length}
            href="/store"
            linkLabel="Explore store"
          />

          {loadingProducts && (
            <div className="grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-3 xl:grid-cols-4">
              {[1, 2, 3, 4].map((item) => (
                <div key={item} className="animate-pulse">
                  <div className="aspect-square rounded-2xl bg-white/[0.055]" />
                  <div className="mt-4 h-4 w-4/5 rounded bg-white/[0.07]" />
                  <div className="mt-3 h-3 w-1/3 rounded bg-white/[0.045]" />
                </div>
              ))}
            </div>
          )}

          {!loadingProducts && productError && (
            <div
              role="alert"
              className="rounded-2xl border border-red-500/20 bg-red-500/[0.06] p-6"
            >
              <p className="text-sm font-bold text-white">
                Products are temporarily unavailable
              </p>
              <p className="mt-2 text-xs text-zinc-400">{productError}</p>
              <button
                type="button"
                onClick={() => setRetryCount((count) => count + 1)}
                className="mt-4 rounded-lg bg-red-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-red-500"
              >
                Try again
              </button>
            </div>
          )}

          {!loadingProducts &&
            !productError &&
            matchingProducts.length > 0 && (
              <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4">
                {matchingProducts.map((product, index) => (
                  <div
                    key={product.id}
                    className="search-card"
                    style={{ animationDelay: `${Math.min(index * 65, 450)}ms` }}
                  >
                    <ProductCard product={product} />
                  </div>
                ))}
              </div>
            )}

          {!loadingProducts &&
            !productError &&
            normalizedQuery.length > 0 &&
            matchingProducts.length === 0 && (
              <div className="rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.015] p-6 sm:p-8">
                <p className="text-sm font-bold text-white">
                  No matching products
                </p>
                <p className="mt-2 text-xs leading-6 text-zinc-500">
                  Try another keyword or browse the full Palmyra collection.
                </p>
                <Link
                  href="/store"
                  className="mt-4 inline-flex items-center gap-2 text-xs font-bold text-red-400 transition hover:text-red-300"
                >
                  Explore the store <ArrowIcon />
                </Link>
              </div>
            )}

          {!loadingProducts &&
            !productError &&
            normalizedQuery.length === 0 &&
            matchingProducts.length === 0 && (
              <p className="rounded-2xl border border-white/[0.08] p-6 text-sm text-zinc-500">
                No active products are available right now.
              </p>
            )}
        </section>

        {noResults && (
          <section className="search-enter mb-16 rounded-3xl border border-white/[0.09] bg-gradient-to-br from-white/[0.055] via-white/[0.02] to-transparent px-6 py-14 text-center sm:px-10">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-red-500/20 bg-red-500/[0.07] text-red-400">
              <SearchIcon className="h-7 w-7" />
            </div>
            <p className="mt-6 text-[10px] font-bold uppercase tracking-[0.25em] text-red-400">
              Keep exploring
            </p>
            <h3 className="mt-3 text-2xl font-black tracking-tight">
              Nothing found this time.
            </h3>
            <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-zinc-500">
              We couldn't find anything matching “{query}”. Try another
              keyword or discover something new.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-2">
              {suggestions.map((suggestion) => (
                <Link
                  key={suggestion}
                  href={`/search?q=${encodeURIComponent(suggestion)}`}
                  className="rounded-full border border-white/10 px-4 py-2.5 text-xs font-semibold text-zinc-300 transition hover:border-red-500/50 hover:bg-red-500/10 hover:text-white"
                >
                  {suggestion}
                </Link>
              ))}
            </div>
          </section>
        )}

        <footer className="border-t border-white/[0.08] pt-7">
          <p className="text-center text-[10px] font-bold tracking-[0.24em] text-zinc-700">
            PALMYRA · ENTERTAINMENT · CULTURE · STYLE
          </p>
        </footer>
      </div>

      <style jsx>{`
        .search-enter {
          animation: searchEnter 650ms cubic-bezier(0.2, 0.75, 0.25, 1) both;
        }

        .search-section {
          animation: sectionEnter 700ms cubic-bezier(0.2, 0.75, 0.25, 1) both;
        }

        .search-card {
          animation: cardEnter 650ms cubic-bezier(0.2, 0.75, 0.25, 1) both;
        }

        .search-chip {
          animation: chipEnter 500ms ease-out both;
        }

        @keyframes searchEnter {
          from {
            opacity: 0;
            transform: translateY(18px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes sectionEnter {
          from {
            opacity: 0;
            transform: translateY(22px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes cardEnter {
          from {
            opacity: 0;
            transform: translateY(16px) scale(0.985);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        @keyframes chipEnter {
          from {
            opacity: 0;
            transform: translateY(8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .search-enter,
          .search-section,
          .search-card,
          .search-chip {
            animation: none;
          }
        }
      `}</style>
    </main>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#080808] px-5 py-12 text-white sm:px-8">
          <div className="mx-auto max-w-[1440px] animate-pulse">
            <div className="h-3 w-36 rounded bg-white/10" />
            <div className="mt-8 h-16 max-w-xl rounded bg-white/[0.08]" />
            <div className="mt-4 h-4 max-w-lg rounded bg-white/[0.05]" />
            <div className="mt-10 h-16 rounded-2xl bg-white/[0.06]" />
            <div className="mt-14 grid grid-cols-2 gap-5 md:grid-cols-4">
              {[1, 2, 3, 4].map((item) => (
                <div key={item}>
                  <div className="aspect-video rounded-2xl bg-white/[0.06]" />
                  <div className="mt-3 h-4 rounded bg-white/[0.06]" />
                </div>
              ))}
            </div>
          </div>
        </main>
      }
    >
      <SearchResults />
    </Suspense>
  );
}
