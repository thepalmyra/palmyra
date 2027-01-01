"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createClient } from "@/lib/supabase/client";

type Product = {
  id: string;
  name: string;
  price: number;
  originalPrice: number | null;
  category: string;
  description: string;
  image: string;
  images: string[];
  colors: string[];
  isOnSale: boolean;
  isOutOfStock: boolean;
};

type DatabaseProduct = {
  id: string;
  name: string;
  price: number | string;
  original_price: number | string | null;
  category: string | null;
  description: string | null;
  image: string | null;
  images: string[] | null;
  colors: string[] | null;
  is_on_sale: boolean | null;
  is_out_of_stock: boolean | null;
};

type StoreVideo = {
  id: string;
  title: string;
  description: string;
  category: string;
  thumbnail: string;
  youtubeId: string;
  type: string;
};

type CampaignSlide = {
  number: string;
  eyebrow: string;
  lineOne: string;
  lineTwo: string;
  highlight: string;
  description: string;
  image: string;
  imageAlt: string;
  panelEyebrow: string;
  panelTitle: string[];
  panelDescription: string;
  panelFooter: string;
};

const campaignSlides: CampaignSlide[] = [
  {
    number: "01",
    eyebrow: "BEYOND THE ORDINARY",
    lineOne: "BUILT TO",
    lineTwo: "MOVE.",
    highlight: "MADE TO MATTER.",
    description:
      "Sport-inspired essentials. Everyday versatility. Discover apparel and accessories designed to move with your life and express who you are.",
    image:
      "https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=2400&q=90",
    imageAlt: "Athlete training in a high-performance sports environment",
    panelEyebrow: "THE EVERYDAY STANDARD",
    panelTitle: ["MOVE", "WITH", "PURPOSE."],
    panelDescription:
      "Sport. Culture. Identity. A collection built around the way you move through life.",
    panelFooter: "Wear your passion.",
  },
  {
    number: "02",
    eyebrow: "MADE FOR THE MOMENT",
    lineOne: "PUSH",
    lineTwo: "FURTHER.",
    highlight: "GO BEYOND.",
    description:
      "Built around movement, ambition and the everyday pursuit of something better. Find essentials that keep up with your journey.",
    image:
      "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=2400&q=90",
    imageAlt: "Modern athletic training environment",
    panelEyebrow: "THE PERFORMANCE MINDSET",
    panelTitle: ["FOCUS", "ON", "FORWARD."],
    panelDescription:
      "Every step has direction. Every effort has purpose. Keep moving beyond limits.",
    panelFooter: "Own your journey.",
  },
  {
    number: "03",
    eyebrow: "YOUR EVERYDAY. YOUR IDENTITY.",
    lineOne: "OWN",
    lineTwo: "YOUR",
    highlight: "EVERYDAY.",
    description:
      "From active moments to everyday life, discover versatile apparel and accessories made to become part of your personal style.",
    image:
      "https://images.unsplash.com/photo-1552674605-db6ffd4facb5?auto=format&fit=crop&w=2400&q=90",
    imageAlt: "Runner moving through an outdoor training route",
    panelEyebrow: "EVERYDAY ESSENTIALS",
    panelTitle: ["STYLE", "IN", "MOTION."],
    panelDescription:
      "A confident approach to everyday movement, personal expression and modern sports culture.",
    panelFooter: "Live your style.",
  },
  {
    number: "04",
    eyebrow: "SPORT. CULTURE. IDENTITY.",
    lineOne: "MORE",
    lineTwo: "THAN",
    highlight: "A LOOK.",
    description:
      "Palmyra brings sport-inspired design and everyday versatility together. Discover a collection with a mindset of its own.",
    image:
      "https://images.unsplash.com/photo-1538805060514-97d9cc17730c?auto=format&fit=crop&w=2400&q=90",
    imageAlt: "Athlete running during an outdoor workout",
    panelEyebrow: "THE PALMYRA MINDSET",
    panelTitle: ["WEAR", "YOUR", "IDENTITY."],
    panelDescription:
      "More than what you wear. A reflection of your passion, your energy and your everyday.",
    panelFooter: "Be unmistakably you.",
  },
];

const lifestyleImages = [
  {
    title: "THE GAME",
    subtitle: "Football. Focus. Fire.",
    image:
      "https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1100&q=85",
  },
  {
    title: "THE GRIND",
    subtitle: "Built through discipline.",
    image:
      "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1100&q=85",
  },
  {
    title: "THE TRAINING",
    subtitle: "Every rep has a purpose.",
    image:
      "https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=1100&q=85",
  },
  {
    title: "THE RUN",
    subtitle: "Find your own pace.",
    image:
      "https://images.unsplash.com/photo-1552674605-db6ffd4facb5?auto=format&fit=crop&w=1100&q=85",
  },
  {
    title: "THE CULTURE",
    subtitle: "A lifestyle in motion.",
    image:
      "https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=1100&q=85",
  },
  {
    title: "THE ENERGY",
    subtitle: "Move beyond limits.",
    image:
      "https://images.unsplash.com/photo-1538805060514-97d9cc17730c?auto=format&fit=crop&w=1100&q=85",
  },
];

const formatPrice = (price: number) =>
  `₹${price.toLocaleString("en-IN", {
    maximumFractionDigits: 0,
  })}`;

function ArrowIcon({
  className = "h-4 w-4",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      className={className}
      aria-hidden="true"
    >
      <path d="M5 12h14M13 5l7 7-7 7" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m16 16 4 4" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path d="M8 5.8c0-.8.9-1.3 1.6-.9l9 5.2a1 1 0 0 1 0 1.8l-9 5.2c-.7.4-1.6-.1-1.6-.9V5.8Z" />
    </svg>
  );
}

function ProductImage({
  src,
  alt,
}: {
  src: string;
  alt: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className="flex aspect-[4/5] w-full items-center justify-center bg-gradient-to-br from-[#202020] to-black">
        <div className="text-center">
          <span className="text-4xl font-black tracking-[-0.1em] text-white/20">
            P.
          </span>
          <p className="mt-2 text-[9px] font-bold uppercase tracking-[0.25em] text-white/30">
            Palmyra
          </p>
        </div>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className="aspect-[4/5] w-full object-cover transition duration-700 ease-out group-hover:scale-[1.045]"
    />
  );
}

function getDiscount(product: Product) {
  if (
    product.originalPrice === null ||
    product.originalPrice <= product.price ||
    product.originalPrice <= 0
  ) {
    return 0;
  }

  return Math.round(
    ((product.originalPrice - product.price) /
      product.originalPrice) *
      100
  );
}

function normalizeVideo(
  value: any,
  type: string
): StoreVideo | null {
  if (!value || typeof value !== "object") return null;

  const youtubeId =
    value.youtubeId ||
    value.youtube_id ||
    value.youtubeID ||
    "";

  const id = String(
    value.id || youtubeId || value.video_id || ""
  );

  const title = String(
    value.title || value.name || "Palmyra video"
  );

  const thumbnail =
    value.thumbnail ||
    value.thumbnail_url ||
    value.thumbnailUrl ||
    (youtubeId
      ? `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`
      : "");

  if (!id && !thumbnail) return null;

  return {
    id: id || `${type}-${title}`,
    title,
    description: String(value.description || ""),
    category: String(value.category || "Palmyra"),
    thumbnail: String(thumbnail),
    youtubeId: String(youtubeId),
    type: String(value.type || type),
  };
}

function getVideoArray(payload: any): any[] {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.videos)) return payload.videos;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  return [];
}

function CampaignHero() {
  const [activeSlide, setActiveSlide] = useState(0);
  const [paused, setPaused] = useState(false);

  const currentSlide = campaignSlides[activeSlide];

  const nextSlide = useCallback(() => {
    setActiveSlide((current) =>
      (current + 1) % campaignSlides.length
    );
  }, []);

  const previousSlide = useCallback(() => {
    setActiveSlide((current) =>
      (current - 1 + campaignSlides.length) %
      campaignSlides.length
    );
  }, []);

  useEffect(() => {
    if (paused) return;

    const timer = window.setInterval(() => {
      setActiveSlide((current) =>
        (current + 1) % campaignSlides.length
      );
    }, 6000);

    return () => window.clearInterval(timer);
  }, [paused]);

  return (
    <section
      className="store-campaign relative isolate min-h-[790px] overflow-hidden border-b border-white/10 bg-[#080808] sm:min-h-[820px] lg:aspect-[12/5] lg:min-h-[650px] lg:h-auto"
      aria-label="Palmyra collection campaigns"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {campaignSlides.map((slide, index) => (
        <div
          key={slide.number}
          className={`store-campaign-background absolute inset-0 -z-30 ${
            activeSlide === index
              ? "store-campaign-background-active"
              : "store-campaign-background-hidden"
          }`}
          aria-hidden="true"
        >
          <img
            src={slide.image}
            alt=""
            fetchPriority={index === 0 ? "high" : "auto"}
            onError={(event) => {
              event.currentTarget.style.opacity = "0";
            }}
            className="h-full w-full object-cover object-center"
          />
        </div>
      ))}

      <div className="absolute inset-0 -z-20 bg-gradient-to-r from-black via-black/85 to-black/30" />
      <div className="absolute inset-0 -z-20 bg-gradient-to-t from-[#080808] via-black/25 to-black/35" />
      <div className="absolute inset-0 -z-20 bg-[radial-gradient(ellipse_at_78%_45%,rgba(180,15,35,0.18),transparent_50%)]" />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.055]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,.2) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.2) 1px, transparent 1px)",
          backgroundSize: "90px 90px",
          maskImage:
            "linear-gradient(to right, black, transparent 85%)",
        }}
      />

      <div className="relative mx-auto flex min-h-[790px] max-w-7xl flex-col justify-center px-5 pb-24 pt-10 sm:min-h-[820px] sm:px-8 sm:pb-28 sm:pt-12 md:px-12 lg:min-h-0 lg:h-full lg:pb-24 lg:pt-10">
        <div className="grid w-full items-center gap-8 lg:grid-cols-[1.12fr_0.88fr] lg:gap-10">
          <div
            key={currentSlide.number}
            className="store-campaign-copy relative z-10 max-w-3xl"
          >
            <div className="mb-6 flex flex-wrap items-center gap-3 sm:mb-8">
              <div className="inline-flex items-center gap-3 rounded-full border border-white/15 bg-black/55 px-3 py-2 shadow-2xl backdrop-blur-xl sm:px-4 sm:py-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-red-600 text-sm font-black text-white sm:h-8 sm:w-8">
                  P.
                </span>
                <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-white sm:text-xs sm:tracking-[0.22em]">
                  The Palmyra Collection
                </span>
              </div>

              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-2.5 text-[9px] font-semibold uppercase tracking-[0.17em] text-zinc-300 backdrop-blur-lg sm:text-[10px]">
                <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                Made to move
              </span>
            </div>

            <p className="mb-4 flex items-center gap-3 text-[9px] font-bold uppercase tracking-[0.27em] text-red-400 sm:mb-5 sm:text-xs sm:tracking-[0.34em]">
              <span className="h-px w-7 bg-red-500 sm:w-8" />
              {currentSlide.eyebrow}
            </p>

            <h1 className="max-w-3xl text-[clamp(3.1rem,8.2vw,7.6rem)] font-black leading-[0.83] tracking-[-0.078em]">
              <span className="block text-white">
                {currentSlide.lineOne}
              </span>
              <span className="block text-white">
                {currentSlide.lineTwo}
              </span>
              <span className="mt-1 block text-red-500">
                {currentSlide.highlight}
              </span>
            </h1>

            <div className="mt-4 h-1 w-36 rounded-full bg-gradient-to-r from-red-600 via-red-400 to-transparent sm:mt-5 sm:w-64" />

            <p className="mt-5 max-w-xl text-xs leading-6 text-zinc-300 sm:mt-7 sm:text-sm sm:leading-7 lg:text-base">
              {currentSlide.description}
            </p>

            <div className="mt-7 flex flex-col gap-3 min-[420px]:flex-row sm:mt-9">
              <a
                href="#products"
                onClick={(event) => {
                  event.preventDefault();
                  document
                    .getElementById("products")
                    ?.scrollIntoView({
                      behavior: window.matchMedia(
                        "(prefers-reduced-motion: reduce)"
                      ).matches
                        ? "auto"
                        : "smooth",
                      block: "start",
                    });

                  window.history.replaceState(
                    null,
                    "",
                    `${window.location.pathname}${window.location.search}#products`
                  );
                }}
                className="group inline-flex min-h-12 items-center justify-center gap-4 rounded-xl bg-red-600 px-6 py-3 text-xs font-extrabold text-white shadow-xl shadow-red-950/30 transition duration-300 hover:-translate-y-1 hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black sm:min-h-14 sm:px-7 sm:text-sm"
              >
                Explore the collection
                <ArrowIcon className="h-5 w-5 transition-transform duration-300 group-hover:translate-x-1.5" />
              </a>

              <Link
                href="/cart"
                className="group inline-flex min-h-12 items-center justify-center gap-3 rounded-xl border border-white/25 bg-black/45 px-6 py-3 text-xs font-bold text-white backdrop-blur-xl transition duration-300 hover:-translate-y-1 hover:border-white/60 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:min-h-14 sm:px-7 sm:text-sm"
              >
                View shopping cart
                <ArrowIcon className="h-4 w-4 text-zinc-400 transition group-hover:translate-x-1 group-hover:text-white" />
              </Link>
            </div>

            <div className="mt-8 grid max-w-xl grid-cols-3 border-t border-white/15 pt-5 sm:mt-10 sm:pt-6">
              <div className="pr-2">
                <p className="text-2xl font-black tracking-tight sm:text-3xl">
                  06<span className="text-red-500">.</span>
                </p>
                <p className="mt-2 text-[8px] font-bold uppercase tracking-[0.15em] text-zinc-400 sm:text-[9px] sm:tracking-[0.2em]">
                  Collection
                </p>
              </div>

              <div className="border-l border-white/15 px-3 sm:px-4">
                <p className="text-2xl font-black tracking-tight sm:text-3xl">
                  04<span className="text-red-500">.</span>
                </p>
                <p className="mt-2 text-[8px] font-bold uppercase tracking-[0.15em] text-zinc-400 sm:text-[9px] sm:tracking-[0.2em]">
                  Campaigns
                </p>
              </div>

              <div className="border-l border-white/15 pl-3 sm:pl-4">
                <p className="text-lg font-black tracking-[-0.04em] sm:text-2xl">
                  EVERYDAY<span className="text-red-500">.</span>
                </p>
                <p className="mt-2 text-[8px] font-bold uppercase tracking-[0.15em] text-zinc-400 sm:text-[9px] sm:tracking-[0.2em]">
                  Made for life
                </p>
              </div>
            </div>
          </div>

          <div
            key={`panel-${currentSlide.number}`}
            className="store-campaign-panel relative z-10 mx-auto w-full max-w-[410px] lg:mx-0 lg:ml-auto"
          >
            <div className="absolute -inset-3 rotate-3 rounded-[2rem] border border-white/10 bg-white/[0.025]" />
            <div className="absolute -inset-1 -rotate-2 rounded-[1.8rem] border border-red-500/20" />

            <div className="relative overflow-hidden rounded-[1.5rem] border border-white/15 bg-gradient-to-br from-[#222326]/95 via-[#111113]/95 to-[#10090c]/95 p-5 shadow-2xl shadow-black/60 backdrop-blur-xl sm:rounded-[1.7rem] sm:p-7 lg:p-8">
              <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-red-700/20 blur-3xl" />
              <div className="absolute -bottom-20 -left-16 h-48 w-48 rounded-full bg-white/10 blur-3xl" />

              <div className="relative">
                <div className="flex items-center justify-between border-b border-white/10 pb-4 sm:pb-5">
                  <span className="text-[9px] font-bold uppercase tracking-[0.25em] text-zinc-400 sm:text-[10px]">
                    PALMYRA / {currentSlide.number}
                  </span>
                  <span className="flex h-9 w-9 items-center justify-center rounded-full border border-red-500/30 bg-red-500/10 text-sm font-black text-red-400">
                    P.
                  </span>
                </div>

                <div className="py-6 sm:py-8">
                  <p className="text-[9px] font-bold uppercase tracking-[0.25em] text-red-400 sm:text-[10px] sm:tracking-[0.3em]">
                    {currentSlide.panelEyebrow}
                  </p>

                  <h2 className="mt-5 text-4xl font-black leading-[0.9] tracking-[-0.065em] sm:text-5xl">
                    {currentSlide.panelTitle.map(
                      (line, index) => (
                        <span
                          key={`${currentSlide.number}-${line}`}
                          className={`block ${
                            index === 2
                              ? "text-zinc-500"
                              : "text-white"
                          }`}
                        >
                          {line}
                        </span>
                      )
                    )}
                  </h2>

                  <div className="mt-6 h-px w-full bg-gradient-to-r from-red-500 via-white/20 to-transparent sm:mt-7" />

                  <p className="mt-5 max-w-[280px] text-xs leading-6 text-zinc-400">
                    {currentSlide.panelDescription}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-white/10 pt-4 sm:pt-5">
                  <div>
                    <p className="text-[8px] font-bold uppercase tracking-[0.2em] text-zinc-500 sm:text-[9px] sm:tracking-[0.22em]">
                      Palmyra essentials
                    </p>
                    <p className="mt-1 text-xs font-semibold text-white">
                      {currentSlide.panelFooter}
                    </p>
                  </div>

                  <a
                    href="#products"
                    aria-label="Explore Palmyra products"
                    onClick={(event) => {
                      event.preventDefault();
                      document
                        .getElementById("products")
                        ?.scrollIntoView({
                          behavior: "smooth",
                          block: "start",
                        });
                      window.history.replaceState(
                        null,
                        "",
                        `${window.location.pathname}${window.location.search}#products`
                      );
                    }}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-600 text-white transition duration-300 hover:scale-110 hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <ArrowIcon className="h-5 w-5" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Slider controls */}
        <div className="absolute bottom-5 left-5 right-5 z-20 flex items-center justify-between gap-3 sm:bottom-7 sm:left-8 sm:right-8 md:left-12 md:right-12 lg:bottom-7">
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="text-xs font-black tabular-nums text-white sm:text-sm">
              {currentSlide.number}
            </span>
            <span className="h-px w-8 bg-white/30 sm:w-12" />
            <span className="text-[10px] font-semibold tabular-nums text-zinc-500">
              04
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-1.5 sm:gap-2">
              {campaignSlides.map((slide, index) => (
                <button
                  key={slide.number}
                  type="button"
                  onClick={() => setActiveSlide(index)}
                  aria-label={`Show campaign slide ${index + 1}`}
                  aria-current={
                    activeSlide === index ? "true" : undefined
                  }
                  className={`h-1.5 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                    activeSlide === index
                      ? "w-8 bg-red-500 sm:w-10"
                      : "w-3 bg-white/30 hover:bg-white/70 sm:w-4"
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => setPaused((current) => !current)}
              aria-label={
                paused ? "Resume automatic slides" : "Pause automatic slides"
              }
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-black/40 text-white transition hover:border-red-500 hover:bg-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {paused ? (
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-3.5 w-3.5"
                  aria-hidden="true"
                >
                  <path d="M8 5.8c0-.8.9-1.3 1.6-.9l9 5.2a1 1 0 0 1 0 1.8l-9 5.2c-.7.4-1.6-.1-1.6-.9V5.8Z" />
                </svg>
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-3.5 w-3.5"
                  aria-hidden="true"
                >
                  <path d="M7 5h3v14H7zM14 5h3v14h-3z" />
                </svg>
              )}
            </button>

            <button
              type="button"
              onClick={previousSlide}
              aria-label="Previous campaign"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-black/40 text-white transition hover:border-red-500 hover:bg-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:h-10 sm:w-10"
            >
              <ArrowIcon className="h-4 w-4 rotate-180" />
            </button>

            <button
              type="button"
              onClick={nextSlide}
              aria-label="Next campaign"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-black/40 text-white transition hover:border-red-500 hover:bg-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:h-10 sm:w-10"
            >
              <ArrowIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function StorePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [sortBy, setSortBy] = useState("featured");
  const [saleOnly, setSaleOnly] = useState(false);
  const [availableOnly, setAvailableOnly] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const [videos, setVideos] = useState<StoreVideo[]>([]);
  const [videosLoading, setVideosLoading] = useState(true);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setLoadError("");

    try {
      const supabase = createClient();

      const { data, error } = await supabase
        .from("products")
        .select(
          "id, name, price, original_price, category, description, image, images, colors, is_on_sale, is_out_of_stock"
        )
        .eq("is_active", true)
        .order("created_at", { ascending: true });

      if (error) throw error;

      const mappedProducts: Product[] = (
        (data ?? []) as DatabaseProduct[]
      ).map((product) => ({
        id: product.id,
        name: product.name,
        price: Number(product.price),
        originalPrice:
          product.original_price == null
            ? null
            : Number(product.original_price),
        category: product.category?.trim() || "Collection",
        description: product.description ?? "",
        image: product.image ?? "",
        images: Array.isArray(product.images)
          ? product.images
          : [],
        colors: Array.isArray(product.colors)
          ? product.colors
          : [],
        isOnSale: product.is_on_sale === true,
        isOutOfStock: product.is_out_of_stock === true,
      }));

      setProducts(
        mappedProducts.filter(
          (product) =>
            Number.isFinite(product.price) &&
            product.price >= 0
        )
      );
    } catch (error) {
      console.error("Could not load store products:", error);
      setLoadError(
        "We couldn't load the collection. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts, retryCount]);

  useEffect(() => {
    let cancelled = false;

    async function loadVideos() {
      setVideosLoading(true);

      try {
        const responses = await Promise.allSettled([
          fetch("/api/videos?page=watch", {
            cache: "no-store",
          }),
          fetch("/api/local-videos?page=watch", {
            cache: "no-store",
          }),
        ]);

        const collected: StoreVideo[] = [];

        for (let index = 0; index < responses.length; index++) {
          const response = responses[index];

          if (
            response.status !== "fulfilled" ||
            !response.value.ok
          ) {
            continue;
          }

          try {
            const payload = await response.value.json();
            const entries = getVideoArray(payload);
            const type = index === 0 ? "youtube" : "local";

            for (const entry of entries) {
              const video = normalizeVideo(entry, type);
              if (video) collected.push(video);
            }
          } catch (error) {
            console.error(
              "Could not read Palmyra video response:",
              error
            );
          }
        }

        const uniqueVideos = Array.from(
          new Map(
            collected.map((video) => [
              `${video.type}-${video.id}`,
              video,
            ])
          ).values()
        );

        if (!cancelled) {
          setVideos(uniqueVideos.slice(0, 3));
        }
      } catch (error) {
        console.error("Could not load Palmyra videos:", error);

        if (!cancelled) {
          setVideos([]);
        }
      } finally {
        if (!cancelled) {
          setVideosLoading(false);
        }
      }
    }

    void loadVideos();

    return () => {
      cancelled = true;
    };
  }, []);

  const categories = useMemo(
    () => [
      "All",
      ...Array.from(
        new Set(
          products
            .map((product) => product.category)
            .filter(Boolean)
        )
      ),
    ],
    [products]
  );

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();

    const result = products.filter((product) => {
      const matchesCategory =
        activeCategory === "All" ||
        product.category === activeCategory;

      const matchesSearch =
        product.name.toLowerCase().includes(query) ||
        product.category.toLowerCase().includes(query) ||
        product.description.toLowerCase().includes(query);

      const matchesSale = !saleOnly || product.isOnSale;
      const matchesAvailability =
        !availableOnly || !product.isOutOfStock;

      return (
        matchesCategory &&
        matchesSearch &&
        matchesSale &&
        matchesAvailability
      );
    });

    if (sortBy === "price-low") {
      result.sort((a, b) => a.price - b.price);
    } else if (sortBy === "price-high") {
      result.sort((a, b) => b.price - a.price);
    } else if (sortBy === "name") {
      result.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === "sale") {
      result.sort(
        (a, b) =>
          Number(b.isOnSale) - Number(a.isOnSale) ||
          a.price - b.price
      );
    }

    return result;
  }, [
    products,
    search,
    activeCategory,
    sortBy,
    saleOnly,
    availableOnly,
  ]);

  const activeFilterCount =
    (search.trim() ? 1 : 0) +
    (activeCategory !== "All" ? 1 : 0) +
    (saleOnly ? 1 : 0) +
    (availableOnly ? 1 : 0);

  const saleProductCount = products.filter(
    (product) => product.isOnSale
  ).length;

  const availableProductCount = products.filter(
    (product) => !product.isOutOfStock
  ).length;

  function resetFilters() {
    setSearch("");
    setActiveCategory("All");
    setSortBy("featured");
    setSaleOnly(false);
    setAvailableOnly(false);
  }

  function scrollLifestyle(direction: "left" | "right") {
    const element = document.getElementById(
      "store-lifestyle-track"
    );

    if (!element) return;

    element.scrollBy({
      left: direction === "left" ? -420 : 420,
      behavior: "smooth",
    });
  }

  return (
    <main className="store-page-enter min-h-screen overflow-hidden bg-[#080808] text-white selection:bg-red-600 selection:text-white">
      {/* Announcement strip */}
      <div className="border-b border-white/[0.08] bg-[#0d0d0d]">
        <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 px-4 py-3 text-center text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-400 sm:text-xs sm:tracking-[0.24em]">
          <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
          The official Palmyra collection
        </div>
      </div>

      {/* Four-slide responsive campaign banner */}
      <CampaignHero />

      {/* Collection introduction */}
      <section
        id="products"
        className="scroll-mt-6 px-5 pb-7 pt-14 sm:px-8 sm:pt-20 md:px-12"
      >
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col justify-between gap-6 border-b border-white/10 pb-8 sm:flex-row sm:items-end">
            <div>
              <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.32em] text-red-500 sm:text-xs">
                Find your essentials
              </p>
              <h2 className="text-4xl font-black tracking-[-0.055em] sm:text-5xl md:text-6xl">
                THE COLLECTION<span className="text-red-500">.</span>
              </h2>
              <p className="mt-4 max-w-xl text-sm leading-7 text-zinc-400 sm:text-base">
                Considered essentials. Confident design. Find the
                pieces that fit your everyday.
              </p>
            </div>

            <div className="flex items-end gap-4 sm:text-right">
              <div>
                <p className="text-3xl font-black tabular-nums">
                  {loading
                    ? "—"
                    : String(filteredProducts.length).padStart(
                        2,
                        "0"
                      )}
                </p>
                <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-500">
                  Products
                </p>
              </div>
              <div className="mb-1 h-9 w-px bg-white/15" />
              <p className="mb-1 max-w-[130px] text-xs leading-5 text-zinc-500">
                Designed for everyday movement.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Product discovery controls */}
      <section className="px-5 pb-8 sm:px-8 md:px-12">
        <div className="mx-auto max-w-7xl">
          <div className="rounded-2xl border border-white/10 bg-[#101010] p-4 sm:p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative w-full lg:max-w-md">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500">
                  <SearchIcon />
                </span>
                <input
                  type="search"
                  value={search}
                  onChange={(event) =>
                    setSearch(event.target.value)
                  }
                  placeholder="Search products, categories..."
                  aria-label="Search products"
                  className="w-full rounded-xl border border-white/10 bg-black py-3.5 pl-12 pr-11 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-red-500/70 focus:ring-2 focus:ring-red-500/10"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-lg text-zinc-400 transition hover:bg-white/10 hover:text-white"
                  >
                    ×
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setSaleOnly((current) => !current)
                  }
                  aria-pressed={saleOnly}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-3 text-xs font-bold transition ${
                    saleOnly
                      ? "border-red-600 bg-red-600 text-white"
                      : "border-white/10 bg-black text-zinc-300 hover:border-red-500/50 hover:text-white"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      saleOnly ? "bg-white" : "bg-red-500"
                    }`}
                  />
                  On Sale
                  {!loading && (
                    <span className="text-[10px] opacity-70">
                      {saleProductCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setAvailableOnly((current) => !current)
                  }
                  aria-pressed={availableOnly}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-3 text-xs font-bold transition ${
                    availableOnly
                      ? "border-white bg-white text-black"
                      : "border-white/10 bg-black text-zinc-300 hover:border-white/30 hover:text-white"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      availableOnly
                        ? "bg-black"
                        : "bg-zinc-500"
                    }`}
                  />
                  Available
                </button>

                <label
                  htmlFor="store-sort"
                  className="text-xs font-medium text-zinc-500"
                >
                  Sort
                </label>
                <select
                  id="store-sort"
                  value={sortBy}
                  onChange={(event) =>
                    setSortBy(event.target.value)
                  }
                  className="min-h-11 rounded-xl border border-white/10 bg-black px-3 py-3 text-xs text-white outline-none transition focus:border-red-500/70 sm:text-sm"
                >
                  <option value="featured">Featured</option>
                  <option value="sale">Sale products first</option>
                  <option value="price-low">
                    Price: low to high
                  </option>
                  <option value="price-high">
                    Price: high to low
                  </option>
                  <option value="name">Name: A to Z</option>
                </select>
              </div>
            </div>

            <div className="mt-5 border-t border-white/[0.07] pt-4">
              <div className="flex flex-wrap items-center gap-2">
                {categories.map((category) => (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setActiveCategory(category)}
                    aria-pressed={activeCategory === category}
                    className={`rounded-full border px-4 py-2.5 text-xs font-semibold transition duration-200 ${
                      activeCategory === category
                        ? "border-white bg-white text-black"
                        : "border-white/10 bg-white/[0.02] text-zinc-400 hover:border-white/30 hover:text-white"
                    }`}
                  >
                    {category}
                  </button>
                ))}

                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="ml-auto rounded-full px-3 py-2 text-xs font-semibold text-red-400 transition hover:bg-red-500/10 hover:text-red-300"
                  >
                    Clear filters ({activeFilterCount})
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Product grid */}
      <section className="px-5 pb-16 pt-2 sm:px-8 md:px-12 md:pb-20">
        <div className="mx-auto max-w-7xl">
          {loading ? (
            <div
              className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4"
              aria-label="Loading products"
              aria-busy="true"
            >
              {Array.from({ length: 8 }).map((_, index) => (
                <div
                  key={index}
                  className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#101010]"
                >
                  <div className="aspect-[4/5] animate-pulse bg-white/[0.05]" />
                  <div className="space-y-3 p-4">
                    <div className="h-3 w-1/3 animate-pulse rounded bg-white/[0.07]" />
                    <div className="h-4 w-4/5 animate-pulse rounded bg-white/[0.07]" />
                    <div className="h-4 w-1/2 animate-pulse rounded bg-white/[0.07]" />
                  </div>
                </div>
              ))}
            </div>
          ) : loadError ? (
            <div
              role="alert"
              className="rounded-3xl border border-red-500/20 bg-[#100c0c] px-6 py-16 text-center"
            >
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-red-500/20 bg-red-500/10 text-2xl text-red-400">
                !
              </div>
              <h3 className="mt-5 text-xl font-bold">
                Unable to load the collection
              </h3>
              <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-zinc-400">
                {loadError}
              </p>
              <button
                type="button"
                onClick={() =>
                  setRetryCount((count) => count + 1)
                }
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-bold transition hover:bg-red-700"
              >
                Try again <ArrowIcon />
              </button>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-white/15 bg-white/[0.015] px-6 py-16 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] text-2xl text-zinc-400">
                ⌕
              </div>
              <h3 className="mt-5 text-xl font-bold">
                {saleOnly
                  ? "No sale products right now"
                  : "Nothing matched your search"}
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-500">
                Try a different search or clear your filters to
                explore the full Palmyra collection.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-6 rounded-xl bg-white px-5 py-3 text-sm font-bold text-black transition hover:bg-zinc-200"
              >
                View all products
              </button>
            </div>
          ) : (
            <>
              <div className="mb-5 flex items-center justify-between">
                <p className="text-xs text-zinc-500">
                  Showing{" "}
                  <span className="font-semibold text-zinc-300">
                    {filteredProducts.length}
                  </span>{" "}
                  {filteredProducts.length === 1
                    ? "product"
                    : "products"}
                </p>
                <p className="hidden text-[10px] font-semibold uppercase tracking-[0.22em] text-zinc-600 sm:block">
                  Palmyra / Essentials
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 lg:gap-6 xl:grid-cols-4">
                {filteredProducts.map((product) => {
                  const discountPercentage =
                    getDiscount(product);
                  const hasDiscount =
                    discountPercentage > 0;

                  return (
                    <article
                      key={product.id}
                      className="store-product-card group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101010] transition duration-300 hover:-translate-y-1 hover:border-white/20 hover:shadow-2xl hover:shadow-black/40 sm:rounded-3xl"
                    >
                      <Link
                        href={`/store/${product.id}`}
                        className="block"
                        aria-label={`View ${product.name}`}
                      >
                        <div className="relative isolate overflow-hidden bg-[#171717]">
                          <ProductImage
                            src={product.image}
                            alt={product.name}
                          />

                          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/15" />

                          <div className="absolute left-2 top-2 z-10 flex max-w-[calc(100%-1rem)] flex-col items-start gap-2 sm:left-3 sm:top-3">
                            {product.isOutOfStock && (
                              <span className="inline-flex rounded-full border border-white/20 bg-black/90 px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-[0.12em] text-white shadow-lg backdrop-blur-md sm:px-3 sm:text-[10px]">
                                Out of Stock
                              </span>
                            )}

                            {product.isOnSale && (
                              <span className="inline-flex rounded-full bg-red-600 px-2.5 py-1.5 text-[9px] font-black uppercase tracking-[0.12em] text-white shadow-lg sm:px-3 sm:text-[10px]">
                                On Sale
                              </span>
                            )}

                            {hasDiscount && (
                              <span className="inline-flex rounded-full border border-white/20 bg-white px-2.5 py-1.5 text-[9px] font-black uppercase tracking-[0.12em] text-black shadow-lg sm:px-3 sm:text-[10px]">
                                {discountPercentage}% OFF
                              </span>
                            )}
                          </div>

                          <span className="absolute bottom-3 left-3 max-w-[75%] truncate rounded-full border border-white/20 bg-black/45 px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.15em] text-white backdrop-blur-md sm:bottom-4 sm:left-4 sm:text-[10px]">
                            {product.category}
                          </span>

                          <span className="absolute bottom-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-white text-black transition duration-300 group-hover:bg-red-600 group-hover:text-white sm:bottom-4 sm:right-4 sm:h-10 sm:w-10">
                            <ArrowIcon className="h-4 w-4 -rotate-45 transition-transform group-hover:rotate-0 sm:h-5 sm:w-5" />
                          </span>
                        </div>
                      </Link>

                      <div className="flex flex-1 flex-col p-3 sm:p-5">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-zinc-500 sm:text-[10px] sm:tracking-[0.2em]">
                            {product.category}
                          </p>
                          {product.isOnSale && (
                            <span className="shrink-0 text-[9px] font-bold uppercase tracking-wider text-red-400 sm:text-[10px]">
                              Special offer
                            </span>
                          )}
                        </div>

                        <Link
                          href={`/store/${product.id}`}
                          className="mt-2"
                        >
                          <h3 className="line-clamp-2 min-h-[2.5rem] text-sm font-bold leading-5 transition group-hover:text-red-400 sm:min-h-[3rem] sm:text-base sm:leading-6">
                            {product.name}
                          </h3>
                        </Link>

                        <p className="mt-2 line-clamp-2 min-h-10 text-[11px] leading-5 text-zinc-500 sm:text-xs sm:leading-5">
                          {product.description}
                        </p>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-4">
                          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
                            <span className="text-base font-black tracking-tight text-white sm:text-xl">
                              {formatPrice(product.price)}
                            </span>

                            {hasDiscount && (
                              <>
                                <span className="text-[10px] text-zinc-500 line-through sm:text-xs">
                                  MRP{" "}
                                  {formatPrice(
                                    product.originalPrice!
                                  )}
                                </span>
                                <span className="text-[10px] font-bold text-red-400 sm:text-xs">
                                  Save{" "}
                                  {formatPrice(
                                    product.originalPrice! -
                                      product.price
                                  )}
                                </span>
                              </>
                            )}
                          </div>

                          {product.colors.length > 0 && (
                            <span className="text-[10px] text-zinc-500 sm:text-xs">
                              {product.colors.length} colour
                              {product.colors.length === 1
                                ? ""
                                : "s"}
                            </span>
                          )}
                        </div>

                        <Link
                          href={`/store/${product.id}`}
                          className="mt-4 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-red-600 px-3 py-3 text-[11px] font-bold transition duration-300 hover:bg-red-700 sm:min-h-11 sm:text-xs"
                        >
                          {product.isOutOfStock
                            ? "View product"
                            : "Shop product"}
                          <ArrowIcon className="h-4 w-4" />
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </section>

      {/* Sports and lifestyle visual collection */}
      <section className="store-lifestyle-section border-y border-white/10 bg-[#0d0d0d] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 md:px-12">
          <div className="flex items-end justify-between gap-5">
            <div>
              <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.32em] text-red-500 sm:text-xs">
                A life in motion
              </p>
              <h2 className="text-4xl font-black tracking-[-0.055em] sm:text-5xl md:text-6xl">
                FIND YOUR <span className="text-red-500">DRIVE.</span>
              </h2>
              <p className="mt-4 max-w-xl text-sm leading-7 text-zinc-400 sm:text-base">
                From the training ground to everyday life. Explore
                the energy behind the Palmyra mindset.
              </p>
            </div>

            <div className="mb-1 hidden shrink-0 items-center gap-2 sm:flex">
              <button
                type="button"
                onClick={() => scrollLifestyle("left")}
                aria-label="Scroll lifestyle images left"
                className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/[0.03] transition hover:border-red-500 hover:bg-red-600"
              >
                <ArrowIcon className="h-4 w-4 rotate-180" />
              </button>
              <button
                type="button"
                onClick={() => scrollLifestyle("right")}
                aria-label="Scroll lifestyle images right"
                className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/[0.03] transition hover:border-red-500 hover:bg-red-600"
              >
                <ArrowIcon className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <div
          id="store-lifestyle-track"
          className="store-lifestyle-track mt-9 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-5 sm:gap-5 sm:px-8 md:px-[max(3rem,calc((100vw-80rem)/2))]"
        >
          {lifestyleImages.map((item) => (
            <article
              key={item.title}
              className="store-lifestyle-card group relative h-[300px] min-w-[78vw] snap-start overflow-hidden rounded-2xl border border-white/10 bg-[#171717] sm:h-[360px] sm:min-w-[340px] sm:rounded-3xl lg:h-[410px] lg:min-w-[380px]"
            >
              <img
                src={item.image}
                alt={`${item.title} - Palmyra sport and lifestyle`}
                loading="lazy"
                onError={(event) => {
                  event.currentTarget.style.opacity = "0";
                }}
                className="absolute inset-0 h-full w-full object-cover transition duration-700 ease-out group-hover:scale-110"
              />

              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-black/5 transition duration-500 group-hover:from-black/90" />

              <div className="absolute inset-x-0 bottom-0 p-6 sm:p-7">
                <span className="text-[9px] font-bold uppercase tracking-[0.28em] text-red-400">
                  PALMYRA / LIFESTYLE
                </span>
                <h3 className="mt-3 text-3xl font-black tracking-[-0.045em] text-white sm:text-4xl">
                  {item.title}
                  <span className="text-red-500">.</span>
                </h3>
                <p className="mt-2 text-xs text-zinc-300 sm:text-sm">
                  {item.subtitle}
                </p>
                <div className="mt-5 h-px w-12 bg-red-500 transition-all duration-500 group-hover:w-24" />
              </div>
            </article>
          ))}
        </div>

        <div className="mx-auto mt-1 flex max-w-7xl items-center justify-between px-5 text-[9px] font-semibold uppercase tracking-[0.2em] text-zinc-600 sm:hidden">
          <span>Explore the Palmyra mindset</span>
          <span>Swipe to discover →</span>
        </div>
      </section>

      {/* Promotional brand campaign */}
      <section className="px-5 py-16 sm:px-8 sm:py-20 md:px-12">
        <div className="store-promo relative mx-auto flex min-h-[360px] max-w-7xl items-center overflow-hidden rounded-3xl border border-white/10 bg-[#111] sm:min-h-[420px]">
          <img
            src="https://images.unsplash.com/photo-1530549387789-4c1017266635?auto=format&fit=crop&w=1800&q=85"
            alt="Athletic lifestyle and movement"
            loading="lazy"
            onError={(event) => {
              event.currentTarget.style.opacity = "0";
            }}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />

          <div className="absolute inset-0 bg-gradient-to-r from-black via-black/85 to-black/30" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />

          <div className="relative z-10 max-w-2xl px-6 py-12 sm:px-10 sm:py-16 md:px-14">
            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-red-400 sm:text-xs">
              The Palmyra mindset
            </p>

            <h2 className="mt-5 text-4xl font-black leading-[0.95] tracking-[-0.06em] sm:text-5xl md:text-6xl">
              YOUR PASSION.
              <br />
              YOUR <span className="text-red-500">IDENTITY.</span>
            </h2>

            <p className="mt-5 max-w-lg text-sm leading-7 text-zinc-300 sm:text-base">
              Sport, culture and everyday style come together.
              Find your essentials and make every day your own.
            </p>

            <a
              href="#products"
              className="group mt-8 inline-flex min-h-12 items-center gap-4 rounded-xl bg-red-600 px-6 py-3 text-sm font-bold text-white transition duration-300 hover:-translate-y-1 hover:bg-red-700"
            >
              Discover your collection
              <ArrowIcon className="transition-transform group-hover:translate-x-1.5" />
            </a>
          </div>

          <div className="pointer-events-none absolute bottom-7 right-8 hidden text-right lg:block">
            <p className="text-[9px] font-bold uppercase tracking-[0.3em] text-white/40">
              PALMYRA / EST. IN MOTION
            </p>
            <p className="mt-2 text-5xl font-black tracking-[-0.08em] text-white/10">
              MOVE.
            </p>
          </div>
        </div>
      </section>

      {/* Palmyra video discovery */}
      <section className="border-y border-white/10 bg-[#0d0d0d] px-5 py-16 sm:px-8 sm:py-20 md:px-12">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div>
              <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.32em] text-red-500 sm:text-xs">
                Beyond the collection
              </p>
              <h2 className="text-4xl font-black tracking-[-0.055em] sm:text-5xl md:text-6xl">
                WATCH <span className="text-red-500">PALMYRA.</span>
              </h2>
              <p className="mt-4 max-w-xl text-sm leading-7 text-zinc-400 sm:text-base">
                Explore sports, entertainment and original content
                from the Palmyra world.
              </p>
            </div>

            <Link
              href="/watch"
              className="inline-flex min-h-12 w-fit items-center gap-3 rounded-xl border border-white/20 px-5 py-3 text-sm font-bold transition hover:border-red-500 hover:bg-red-600"
            >
              Explore Watch
              <ArrowIcon />
            </Link>
          </div>

          {videosLoading ? (
            <div className="mt-9 grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-5">
              {Array.from({ length: 3 }).map((_, index) => (
                <div
                  key={index}
                  className="aspect-video animate-pulse rounded-2xl bg-white/[0.05]"
                />
              ))}
            </div>
          ) : videos.length > 0 ? (
            <div className="mt-9 grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-5">
              {videos.slice(0, 3).map((video) => (
                <Link
                  key={`${video.type}-${video.id}`}
                  href="/watch"
                  className="group min-w-0"
                  aria-label={`Explore ${video.title} on Palmyra Watch`}
                >
                  <div className="relative aspect-video overflow-hidden rounded-xl border border-white/10 bg-[#171717] sm:rounded-2xl">
                    {video.thumbnail ? (
                      <img
                        src={video.thumbnail}
                        alt={video.title}
                        loading="lazy"
                        onError={(event) => {
                          event.currentTarget.style.display = "none";
                        }}
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs font-bold uppercase tracking-widest text-white/30">
                        Palmyra
                      </div>
                    )}

                    <div className="absolute inset-0 flex items-center justify-center bg-black/20 transition group-hover:bg-black/40">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-red-600 text-white shadow-xl transition group-hover:scale-110 sm:h-12 sm:w-12">
                        <PlayIcon />
                      </span>
                    </div>

                    <span className="absolute bottom-2 left-2 rounded-full border border-white/15 bg-black/70 px-2 py-1 text-[8px] font-bold uppercase tracking-wider text-white sm:text-[9px]">
                      {video.category}
                    </span>
                  </div>

                  <h3 className="mt-3 line-clamp-2 text-xs font-bold leading-5 text-white transition group-hover:text-red-400 sm:text-sm">
                    {video.title}
                  </h3>
                </Link>
              ))}
            </div>
          ) : (
            <div className="mt-9 rounded-2xl border border-white/10 bg-black/30 px-5 py-8 text-center">
              <p className="text-sm font-semibold text-white">
                Discover more on Palmyra Watch
              </p>
              <p className="mt-2 text-xs text-zinc-500">
                Explore the latest sports, entertainment and videos.
              </p>
              <Link
                href="/watch"
                className="mt-5 inline-flex items-center gap-2 text-xs font-bold text-red-400 transition hover:text-red-300"
              >
                Go to Watch <ArrowIcon />
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* Brand statement */}
      <section className="px-5 py-16 sm:px-8 sm:py-20 md:px-12">
        <div className="mx-auto grid max-w-7xl overflow-hidden rounded-3xl border border-white/10 bg-[#101010] md:grid-cols-2">
          <div className="relative min-h-[280px] overflow-hidden bg-zinc-900 sm:min-h-[390px]">
            <img
              src="https://images.unsplash.com/photo-1530549387789-4c1017266635?auto=format&fit=crop&w=1200&q=85"
              alt="Active lifestyle and training"
              loading="lazy"
              onError={(event) => {
                event.currentTarget.style.opacity = "0";
              }}
              className="absolute inset-0 h-full w-full object-cover transition duration-700 hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
            <span className="absolute bottom-5 left-5 rounded-full border border-white/20 bg-black/40 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.2em] backdrop-blur sm:bottom-7 sm:left-7">
              Move with passion
            </span>
          </div>

          <div className="flex flex-col justify-center p-6 sm:p-10 md:p-12 lg:p-16">
            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-red-500 sm:text-xs">
              The Palmyra mindset
            </p>

            <h2 className="mt-5 text-3xl font-black leading-[1.08] tracking-[-0.055em] sm:text-4xl md:text-5xl">
              MORE THAN
              <br />
              PRODUCTS.
              <br />
              <span className="text-red-500">A PASSION.</span>
            </h2>

            <p className="mt-5 text-sm leading-7 text-zinc-400 sm:text-base">
              Palmyra brings together sport, everyday style and
              original content. Discover the collection and make
              it part of your journey.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/watch"
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-3.5 text-sm font-bold transition hover:bg-red-700"
              >
                Watch Palmyra <ArrowIcon />
              </Link>

              <a
                href="#products"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-5 py-3.5 text-sm font-bold transition hover:border-white/40 hover:bg-white/5"
              >
                Browse collection
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/10 px-5 py-9 sm:px-8 md:px-12">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 sm:flex-row">
          <div className="text-center sm:text-left">
            <Link
              href="/store"
              className="text-xl font-black tracking-[0.2em] transition hover:text-zinc-300"
            >
              PALMYRA<span className="text-red-500">.</span>
            </Link>
            <p className="mt-2 text-xs text-zinc-500">
              Wear your passion. Live your style.
            </p>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap justify-center gap-5 text-xs text-zinc-400 sm:gap-6 sm:text-sm"
          >
            <Link href="/" className="transition hover:text-white">
              Home
            </Link>
            <Link href="/watch" className="transition hover:text-white">
              Watch
            </Link>
            <Link href="/cart" className="transition hover:text-white">
              Shopping cart
            </Link>
          </nav>

          <p className="text-[10px] text-zinc-600">
            © {new Date().getFullYear()} Palmyra
          </p>
        </div>
      </footer>

      {/* Campaign and Store animations */}
      <style jsx global>{`
        @keyframes palmyraStoreReveal {
          from {
            opacity: 0;
            transform: translate3d(0, 24px, 0);
            filter: blur(3px);
          }

          to {
            opacity: 1;
            transform: translate3d(0, 0, 0);
            filter: blur(0);
          }
        }

        @keyframes palmyraCampaignImage {
          from {
            opacity: 0;
            transform: scale(1.07);
          }

          to {
            opacity: 1;
            transform: scale(1);
          }
        }

        @keyframes palmyraCampaignCopy {
          from {
            opacity: 0;
            transform: translate3d(0, 20px, 0);
            filter: blur(3px);
          }

          to {
            opacity: 1;
            transform: translate3d(0, 0, 0);
            filter: blur(0);
          }
        }

        @keyframes palmyraCampaignPanel {
          from {
            opacity: 0;
            transform: translate3d(20px, 0, 0) rotate(1deg);
          }

          to {
            opacity: 1;
            transform: translate3d(0, 0, 0) rotate(0);
          }
        }

        .store-page-enter > div:first-child {
          animation: palmyraStoreReveal 0.65s ease-out both;
        }

        .store-campaign-background {
          opacity: 0;
          visibility: hidden;
          transition:
            opacity 1s ease,
            visibility 1s ease;
        }

        .store-campaign-background-active {
          opacity: 1;
          visibility: visible;
        }

        .store-campaign-background-active img {
          animation: palmyraCampaignImage 6.5s ease-out both;
        }

        .store-campaign-background-hidden {
          opacity: 0;
          visibility: hidden;
        }

        .store-campaign-copy {
          animation: palmyraCampaignCopy 0.75s
            cubic-bezier(0.2, 0.7, 0.2, 1) both;
        }

        .store-campaign-panel {
          animation: palmyraCampaignPanel 0.85s
            cubic-bezier(0.2, 0.7, 0.2, 1) both;
        }

        .store-product-card {
          animation: palmyraStoreReveal 0.7s
            cubic-bezier(0.2, 0.7, 0.2, 1) both;
        }

        .store-product-card:nth-child(4n + 1) {
          animation-delay: 0.06s;
        }

        .store-product-card:nth-child(4n + 2) {
          animation-delay: 0.12s;
        }

        .store-product-card:nth-child(4n + 3) {
          animation-delay: 0.18s;
        }

        .store-product-card:nth-child(4n + 4) {
          animation-delay: 0.24s;
        }

        .store-product-card img {
          transition:
            filter 0.5s ease,
            object-position 0.7s ease;
        }

        .store-product-card:hover img {
          filter: brightness(1.08);
        }

        .store-lifestyle-track {
          scrollbar-width: none;
          -ms-overflow-style: none;
          scroll-behavior: smooth;
          overscroll-behavior-x: contain;
        }

        .store-lifestyle-track::-webkit-scrollbar {
          display: none;
        }

        .store-lifestyle-card {
          isolation: isolate;
        }

        .store-lifestyle-card img {
          will-change: transform;
        }

        .store-promo img {
          transition: transform 1s ease;
        }

        .store-promo:hover img {
          transform: scale(1.035);
        }

        @media (max-width: 639px) {
          .store-campaign {
            min-height: 0;
          }

          .store-campaign-background img {
            object-position: 58% center;
          }

          .store-campaign-copy {
            animation-duration: 0.65s;
          }

          .store-campaign-panel {
            animation-duration: 0.7s;
          }
        }

        @media (min-width: 640px) and (max-width: 1023px) {
          .store-campaign-background img {
            object-position: 58% center;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .store-page-enter,
          .store-page-enter *,
          .store-page-enter *::before,
          .store-page-enter *::after,
          .store-campaign-background-active img {
            animation: none !important;
            transition: none !important;
            scroll-behavior: auto !important;
          }

          .store-lifestyle-track {
            scroll-behavior: auto;
          }
        }
      `}</style>
    </main>
  );
}