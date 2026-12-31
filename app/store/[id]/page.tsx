
"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useCart } from "@/components/CartContext";

type MessageType = "error" | "success";

type Product = {
  id: string;
  name: string;
  price: number;
  originalPrice: number | null;
  category: string;
  description: string;
  image: string;
  images: string[];
  sizes: string[];
  colors: string[];
  colorImages: Record<string, string>;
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
  sizes: string[] | null;
  colors: string[] | null;
  color_images: Record<string, string> | null;
  is_on_sale: boolean | null;
  is_out_of_stock: boolean | null;
};

const formatPrice = (price: number) =>
  `₹${price.toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

function ProductImage({
  src,
  alt,
  className = "",
  imageClassName = "",
  loading = "lazy",
}: {
  src: string;
  alt: string;
  className?: string;
  imageClassName?: string;
  loading?: "eager" | "lazy";
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br from-zinc-900 via-zinc-900 to-black ${className}`}
    >
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          loading={loading}
          onError={() => setFailed(true)}
          className={imageClassName}
        />
      ) : (
        <div className="flex h-full min-h-20 w-full items-center justify-center">
          <span className="text-xs font-bold uppercase tracking-[0.25em] text-zinc-600">
            PALMYRA
          </span>
        </div>
      )}
    </div>
  );
}

export default function ProductDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { addItem, ready } = useCart();

  const productId = params.id;

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [selectedColor, setSelectedColor] = useState("");
  const [selectedSize, setSelectedSize] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [selectedImage, setSelectedImage] = useState("");

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<MessageType>("error");

  useEffect(() => {
    let cancelled = false;

    async function loadProduct() {
      setLoading(true);
      setLoadError("");
      setProduct(null);

      try {
        const { data, error } = await supabase
          .from("products")
          .select(
            "id, name, price, original_price, category, description, image, images, sizes, colors, color_images, is_on_sale, is_out_of_stock"
          )
          .eq("id", productId)
          .eq("is_active", true)
          .maybeSingle();

        if (cancelled) return;

        if (error) {
          console.error("Product loading failed:", error);
          setLoadError(
            "We couldn't load this product. Please try again."
          );
          return;
        }

        if (!data) {
          setProduct(null);
          return;
        }

        const row = data as DatabaseProduct;

        const parsedPrice = Number(row.price);
        const parsedOriginalPrice =
          row.original_price == null
            ? null
            : Number(row.original_price);

        if (
          !row.id ||
          !row.name ||
          !Number.isFinite(parsedPrice) ||
          parsedPrice < 0
        ) {
          setLoadError(
            "This product currently has incomplete information."
          );
          return;
        }

        const loadedProduct: Product = {
          id: row.id,
          name: row.name,
          price: parsedPrice,
          originalPrice:
            parsedOriginalPrice !== null &&
            Number.isFinite(parsedOriginalPrice)
              ? parsedOriginalPrice
              : null,
          category: row.category || "Collection",
          description: row.description ?? "",
          image: row.image ?? "",
          images: Array.isArray(row.images) ? row.images : [],
          sizes: Array.isArray(row.sizes) ? row.sizes : [],
          colors: Array.isArray(row.colors) ? row.colors : [],
          colorImages:
            row.color_images &&
            typeof row.color_images === "object" &&
            !Array.isArray(row.color_images)
              ? row.color_images
              : {},
          isOnSale: row.is_on_sale === true,
          isOutOfStock: row.is_out_of_stock === true,
        };

        setProduct(loadedProduct);
        setSelectedImage(loadedProduct.image);
        setSelectedColor("");
        setSelectedSize("");
        setQuantity(1);
        setMessage("");
      } catch (error) {
        console.error("Unexpected product loading error:", error);

        if (!cancelled) {
          setLoadError(
            "Something went wrong while loading this product."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    if (productId) {
      void loadProduct();
    } else {
      setLoading(false);
      setLoadError("Invalid product address.");
    }

    return () => {
      cancelled = true;
    };
  }, [productId, supabase]);

  const galleryImages = useMemo(() => {
    if (!product) return [];

    return Array.from(
      new Set(
        [
          product.image,
          ...product.images,
          ...Object.values(product.colorImages),
        ].filter(
          (image): image is string =>
            typeof image === "string" && image.trim().length > 0
        )
      )
    );
  }, [product]);

  const currentImage =
    selectedImage ||
    product?.colorImages[selectedColor] ||
    product?.image ||
    "";

  const hasDiscount =
    product?.originalPrice != null &&
    product.originalPrice > product.price;

  const discountPercentage =
    product && hasDiscount
      ? Math.round(
          ((product.originalPrice! - product.price) /
            product.originalPrice!) *
            100
        )
      : 0;

  function clearMessage() {
    setMessage("");
  }

  function validateSelection(): boolean {
    if (!product) return false;

    if (product.isOutOfStock) {
      setMessage("This product is currently out of stock.");
      setMessageType("error");
      return false;
    }

    if (!ready) {
      setMessage("Your cart is loading. Please try again shortly.");
      setMessageType("error");
      return false;
    }

    if (
      product.colors.length > 0 &&
      (!selectedColor || !product.colors.includes(selectedColor))
    ) {
      setMessage("Please select a colour before continuing.");
      setMessageType("error");
      return false;
    }

    if (
      product.sizes.length > 0 &&
      (!selectedSize || !product.sizes.includes(selectedSize))
    ) {
      setMessage("Please select a size before continuing.");
      setMessageType("error");
      return false;
    }

    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 99
    ) {
      setMessage("Please select a valid quantity.");
      setMessageType("error");
      return false;
    }

    return true;
  }

  function addSelectedProductToCart(): boolean {
    if (!product || !validateSelection()) return false;

    addItem({
      id: product.id,
      name: product.name,
      price: product.price,
      image: currentImage,
      color: product.colors.length > 0 ? selectedColor : "Default",
      size: product.sizes.length > 0 ? selectedSize : "One Size",
      quantity,
    });

    return true;
  }

  function handleAddToCart() {
    if (!addSelectedProductToCart()) return;

    setMessage("Added to your cart successfully!");
    setMessageType("success");
  }

  function handleBuyNow() {
    if (!addSelectedProductToCart()) return;

    router.push("/checkout");
  }

  function selectGalleryImage(image: string) {
    setSelectedImage(image);

    const matchingColour = Object.entries(
      product?.colorImages ?? {}
    ).find(([, colourImage]) => colourImage === image);

    setSelectedColor(matchingColour?.[0] ?? "");
    clearMessage();
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-black px-4 py-10 text-white sm:px-6">
        <div className="mx-auto max-w-7xl animate-pulse">
          <div className="mb-8 h-4 w-48 rounded bg-white/10" />

          <div className="grid grid-cols-1 gap-10 md:grid-cols-2 md:gap-14">
            <div className="aspect-square rounded-2xl border border-white/10 bg-zinc-900" />

            <div className="space-y-5 pt-2">
              <div className="h-3 w-24 rounded bg-red-500/20" />
              <div className="h-10 w-3/4 rounded bg-white/10" />
              <div className="h-7 w-36 rounded bg-white/10" />
              <div className="h-px bg-white/10" />
              <div className="h-20 rounded bg-white/[0.05]" />
              <div className="h-12 rounded bg-white/[0.05]" />
              <div className="h-12 rounded bg-white/[0.05]" />
              <div className="grid grid-cols-2 gap-3">
                <div className="h-14 rounded-xl bg-white/10" />
                <div className="h-14 rounded-xl bg-red-600/30" />
              </div>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (loadError) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black px-6 py-20 text-center text-white">
        <div className="w-full max-w-md">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-red-500">
            PALMYRA STORE
          </p>

          <h1 className="mt-4 text-2xl font-black uppercase">
            Unable to load product
          </h1>

          <p className="mt-3 text-sm leading-6 text-zinc-400">
            {loadError}
          </p>

          <button
            type="button"
            onClick={() => router.refresh()}
            className="mt-7 min-h-12 rounded-lg bg-red-600 px-7 py-3 text-sm font-bold uppercase tracking-wider transition hover:bg-red-500"
          >
            Try Again
          </button>

          <div>
            <Link
              href="/store"
              className="mt-5 inline-block text-sm text-zinc-400 transition hover:text-white"
            >
              ← Back to Store
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (!product) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black px-6 py-20 text-center text-white">
        <div className="w-full max-w-md">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-red-500">
            PALMYRA STORE
          </p>

          <h1 className="mt-4 text-2xl font-black uppercase">
            Product not found
          </h1>

          <p className="mt-3 text-sm leading-6 text-zinc-400">
            This product may no longer be available.
          </p>

          <Link
            href="/store"
            className="mt-7 inline-flex min-h-12 items-center justify-center rounded-lg bg-red-600 px-7 py-3 text-sm font-bold uppercase tracking-wider transition hover:bg-red-500"
          >
            Back to Store
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#080808] px-4 py-8 text-white sm:px-6 sm:py-10 lg:px-10 lg:py-12">
      <div className="mx-auto max-w-7xl">
        {/* BREADCRUMB */}
        <nav
          aria-label="Breadcrumb"
          className="mb-8 flex flex-wrap items-center gap-2 text-xs text-zinc-500 sm:text-sm"
        >
          <Link href="/" className="transition hover:text-white">
            Home
          </Link>

          <span aria-hidden="true">/</span>

          <Link href="/store" className="transition hover:text-white">
            Store
          </Link>

          <span aria-hidden="true">/</span>

          <span className="max-w-[220px] truncate text-white">
            {product.name}
          </span>
        </nav>

        <div className="grid grid-cols-1 gap-9 md:grid-cols-2 md:gap-12 lg:gap-16">
          {/* PRODUCT GALLERY */}
          <section className="min-w-0">
            <div className="group relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-zinc-900 to-black">
              <div className="absolute left-3 top-3 z-10 rounded-full border border-white/10 bg-black/75 px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-white backdrop-blur sm:left-4 sm:top-4 sm:text-[10px]">
                Palmyra Collection
              </div>

              {product.isOutOfStock && (
                <div className="absolute right-3 top-3 z-10 rounded-full border border-white/20 bg-black/90 px-3 py-1.5 text-[9px] font-bold uppercase tracking-wider text-white sm:right-4 sm:top-4 sm:text-[10px]">
                  Out of Stock
                </div>
              )}

              {product.isOnSale && (
                <div className="absolute bottom-3 left-3 z-10 rounded-full bg-red-600 px-3 py-1.5 text-[9px] font-black uppercase tracking-wider text-white sm:bottom-4 sm:left-4 sm:text-[10px]">
                  On Sale
                </div>
              )}

              <ProductImage
                src={currentImage}
                alt={product.name}
                loading="eager"
                className="aspect-square w-full"
                imageClassName="h-full w-full object-contain p-5 transition duration-500 group-hover:scale-[1.03] sm:p-8"
              />
            </div>

            {galleryImages.length > 1 && (
              <div className="mt-4 grid grid-cols-4 gap-2.5 sm:grid-cols-5 sm:gap-3">
                {galleryImages.map((image, index) => (
                  <button
                    key={`${image}-${index}`}
                    type="button"
                    onClick={() => selectGalleryImage(image)}
                    aria-label={`View product image ${index + 1}`}
                    aria-pressed={selectedImage === image}
                    className={`overflow-hidden rounded-xl border bg-zinc-900 transition ${
                      selectedImage === image
                        ? "border-red-500 ring-1 ring-red-500/40"
                        : "border-white/10 hover:border-white/50"
                    }`}
                  >
                    <ProductImage
                      src={image}
                      alt={`${product.name} view ${index + 1}`}
                      className="aspect-square w-full"
                      imageClassName="h-full w-full object-contain p-2"
                    />
                  </button>
                ))}
              </div>
            )}

            {galleryImages.length > 1 && (
              <p className="mt-2 text-center text-[10px] text-zinc-600 sm:hidden">
                Tap an image to view it
              </p>
            )}
          </section>

          {/* PRODUCT INFORMATION */}
          <section className="flex min-w-0 flex-col">
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-red-500 sm:text-xs">
              {product.category}
            </p>

            <h1 className="mt-3 break-words text-3xl font-black uppercase leading-tight tracking-tight sm:text-4xl lg:text-5xl">
              {product.name}
            </h1>

            {/* PRICE */}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <span className="text-2xl font-black sm:text-3xl">
                {formatPrice(product.price)}
              </span>

              {hasDiscount && (
                <>
                  <span className="text-base text-zinc-500 line-through sm:text-lg">
                    {formatPrice(product.originalPrice!)}
                  </span>

                  <span className="rounded-md bg-red-600/15 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-red-400 sm:text-xs">
                    {discountPercentage}% OFF
                  </span>
                </>
              )}
            </div>

            <div className="my-6 h-px bg-white/10" />

            {/* DESCRIPTION */}
            <div>
              <h2 className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-zinc-300">
                Product Details
              </h2>

              <p className="whitespace-pre-line text-sm leading-7 text-zinc-400">
                {product.description || "Discover this piece from the Palmyra collection."}
              </p>
            </div>

            {/* COLOUR SELECTION */}
            {product.colors.length > 0 && (
              <div className="mt-8">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold">
                    Choose Colour
                  </span>

                  <span className="text-xs text-zinc-400">
                    {selectedColor || "Select a colour"}
                  </span>
                </div>

                <div className="flex flex-wrap gap-3">
                  {product.colors.map((color) => {
                    const colorImage =
                      product.colorImages[color] || product.image;

                    return (
                      <button
                        key={color}
                        type="button"
                        onClick={() => {
                          setSelectedColor(color);
                          setSelectedImage(colorImage);
                          clearMessage();
                        }}
                        aria-pressed={selectedColor === color}
                        aria-label={`Choose colour ${color}`}
                        title={color}
                        className={`rounded-xl border-2 p-1 transition ${
                          selectedColor === color
                            ? "border-red-500 ring-1 ring-red-500/30"
                            : "border-white/15 hover:border-white/50"
                        }`}
                      >
                        {colorImage ? (
                          <ProductImage
                            src={colorImage}
                            alt={color}
                            className="h-14 w-14 rounded-lg sm:h-16 sm:w-16"
                            imageClassName="h-full w-full rounded-lg object-contain p-1"
                          />
                        ) : (
                          <span className="flex h-14 w-14 items-center justify-center rounded-lg bg-zinc-800 text-xs font-bold uppercase sm:h-16 sm:w-16">
                            {color.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* SIZE SELECTION */}
            {product.sizes.length > 0 && (
              <div className="mt-7">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold">
                    Choose Size
                  </span>

                  <span className="text-xs text-zinc-400">
                    {selectedSize || "Select a size"}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  {product.sizes.map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => {
                        setSelectedSize(size);
                        clearMessage();
                      }}
                      aria-pressed={selectedSize === size}
                      className={`min-w-14 rounded-lg border px-4 py-3 text-sm font-bold transition ${
                        selectedSize === size
                          ? "border-red-500 bg-red-600 text-white"
                          : "border-white/15 bg-zinc-900 text-zinc-300 hover:border-white/60"
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* QUANTITY */}
            <div className="mt-7">
              <p className="mb-3 text-sm font-bold">Quantity</p>

              <div className="inline-flex items-center overflow-hidden rounded-xl border border-white/15 bg-zinc-900">
                <button
                  type="button"
                  onClick={() => {
                    setQuantity((current) => Math.max(1, current - 1));
                    clearMessage();
                  }}
                  disabled={quantity <= 1 || product.isOutOfStock}
                  aria-label="Decrease quantity"
                  className="px-4 py-3 text-lg transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  −
                </button>

                <span
                  aria-live="polite"
                  className="min-w-12 text-center text-sm font-bold"
                >
                  {quantity}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    setQuantity((current) => Math.min(99, current + 1));
                    clearMessage();
                  }}
                  disabled={quantity >= 99 || product.isOutOfStock}
                  aria-label="Increase quantity"
                  className="px-4 py-3 text-lg transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  +
                </button>
              </div>
            </div>

            {/* SUBTOTAL */}
            <div className="mt-7 rounded-xl border border-white/10 bg-zinc-900/60 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs text-zinc-400 sm:text-sm">
                  Subtotal ({quantity} {quantity === 1 ? "item" : "items"})
                </span>

                <span className="text-lg font-black sm:text-xl">
                  {formatPrice(product.price * quantity)}
                </span>
              </div>

              <p className="mt-2 text-[10px] leading-5 text-zinc-500 sm:text-xs">
                Shipping and any applicable charges are calculated at checkout.
              </p>
            </div>

            {/* PURCHASE BUTTONS */}
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={!ready || product.isOutOfStock}
                className="min-h-12 rounded-xl border border-white/25 px-5 py-4 text-sm font-bold uppercase tracking-wider transition hover:border-white hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {product.isOutOfStock ? "Out of Stock" : "Add to Cart"}
              </button>

              <button
                type="button"
                onClick={handleBuyNow}
                disabled={!ready || product.isOutOfStock}
                className="min-h-12 rounded-xl bg-red-600 px-5 py-4 text-sm font-black uppercase tracking-wider transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {product.isOutOfStock
                  ? "Currently Unavailable"
                  : ready
                    ? "Buy Now →"
                    : "Loading Cart..."}
              </button>
            </div>

            {/* FEEDBACK */}
            {message && (
              <div
                role={messageType === "error" ? "alert" : "status"}
                className={`mt-4 rounded-xl border p-4 text-sm ${
                  messageType === "error"
                    ? "border-red-500/30 bg-red-500/10 text-red-300"
                    : "border-green-500/30 bg-green-500/10 text-green-400"
                }`}
              >
                <p className="font-medium">{message}</p>

                {messageType === "success" && (
                  <Link
                    href="/cart"
                    className="mt-2 inline-block font-semibold underline underline-offset-4"
                  >
                    View Cart →
                  </Link>
                )}
              </div>
            )}

            {/* STORE INFORMATION */}
            <div className="mt-7 grid grid-cols-1 gap-4 rounded-xl border border-white/10 bg-zinc-900/50 p-4 sm:grid-cols-2 sm:p-5">
              <div className="flex items-start gap-3">
                <span className="text-lg text-red-500" aria-hidden="true">
                  ✓
                </span>

                <div>
                  <p className="text-xs font-bold uppercase tracking-wide">
                    Palmyra Collection
                  </p>

                  <p className="mt-1 text-xs leading-5 text-zinc-500">
                    Explore products selected for the Palmyra identity.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="text-lg text-red-500" aria-hidden="true">
                  ↗
                </span>

                <div>
                  <p className="text-xs font-bold uppercase tracking-wide">
                    Secure Checkout
                  </p>

                  <p className="mt-1 text-xs leading-5 text-zinc-500">
                    Review your order before placing it.
                  </p>
                </div>
              </div>
            </div>

            <Link
              href="/store"
              className="mt-6 text-center text-xs font-semibold uppercase tracking-wider text-zinc-500 transition hover:text-white"
            >
              ← Continue Shopping
            </Link>
          </section>
        </div>
      </div>
    </main>
  );
}
