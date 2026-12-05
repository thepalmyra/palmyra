
"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type OrderItem = {
  id?: string;
  name?: string;
  color?: string;
  size?: string;
  quantity?: number;
  price?: number | string;
  unitPrice?: number | string;
  lineTotal?: number | string;
  image?: string;
};

type Order = {
  id: number | string;
  order_number: string | null;
  created_at: string;
  status: string | null;
  payment_status: string | null;
  items: OrderItem[] | null;
  subtotal: number | string;
  tracking_id: string | null;
  tracking_link: string | null;
};

const ORDER_STEPS = [
  { key: "pending", label: "Order placed" },
  { key: "processing", label: "Processing" },
  { key: "shipped", label: "Shipped" },
  { key: "delivered", label: "Delivered" },
];

function normalizeStatus(status: string | null) {
  return (status ?? "pending").toLowerCase().replace(/[\s-]+/g, "_");
}

function formatStatus(status: string | null) {
  if (!status) return "Pending";

  return status
    .replace(/[_-]/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatPrice(price: number | string) {
  const amount = Number(price);

  return `₹${(Number.isFinite(amount) ? amount : 0).toLocaleString(
    "en-IN",
    { maximumFractionDigits: 2 }
  )}`;
}

function formatDate(date: string) {
  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return "Date unavailable";
  }

  return parsedDate.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getStatusStyle(status: string | null) {
  const normalized = normalizeStatus(status);

  if (normalized === "delivered") {
    return "border-green-500/30 bg-green-500/10 text-green-400";
  }

  if (normalized === "shipped") {
    return "border-blue-500/30 bg-blue-500/10 text-blue-300";
  }

  if (normalized === "cancelled") {
    return "border-red-500/30 bg-red-500/10 text-red-400";
  }

  return "border-white/15 bg-white/5 text-gray-300";
}

function getSafeTrackingUrl(value: string | null) {
  if (!value) return null;

  try {
    const url = new URL(value);

    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
}

function OrderProgress({ status }: { status: string | null }) {
  const normalized = normalizeStatus(status);
  const cancelled = normalized === "cancelled";

  const currentIndex = ORDER_STEPS.findIndex(
    (step) => step.key === normalized
  );

  const progressIndex = currentIndex === -1 ? 0 : currentIndex;

  if (cancelled) {
    return (
      <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-500/15 text-red-400">
            ✕
          </div>

          <div>
            <p className="font-semibold text-red-300">Order cancelled</p>
            <p className="mt-1 text-xs text-gray-400">
              This order will not progress further.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-white/10 bg-black/30 p-4 sm:p-5">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-white">Order progress</p>

        <span className="rounded-full border border-red-500/20 bg-red-500/10 px-3 py-1 text-xs font-medium text-red-300">
          {ORDER_STEPS[progressIndex].label}
        </span>
      </div>

      <div className="relative">
        <div className="absolute left-0 right-0 top-[11px] h-[2px] bg-white/10" />

        <div
          className="absolute left-0 top-[11px] h-[2px] bg-red-500 transition-all duration-500"
          style={{
            width: `${(progressIndex / (ORDER_STEPS.length - 1)) * 100}%`,
          }}
        />

        <div className="relative grid grid-cols-4">
          {ORDER_STEPS.map((step, index) => {
            const completed = index <= progressIndex;
            const active = index === progressIndex;

            return (
              <div
                key={step.key}
                className="flex flex-col items-center text-center"
              >
                <div
                  className={`z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 ${
                    completed
                      ? "border-red-500 bg-red-500 text-white"
                      : "border-gray-700 bg-[#171717] text-gray-600"
                  } ${active ? "ring-4 ring-red-500/10" : ""}`}
                >
                  {completed && (
                    <span className="text-xs font-bold">✓</span>
                  )}
                </div>

                <p
                  className={`mt-3 text-[10px] leading-tight sm:text-xs ${
                    completed ? "text-white" : "text-gray-500"
                  }`}
                >
                  {step.label}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function TrackingCard({ order }: { order: Order }) {
  const trackingUrl = getSafeTrackingUrl(order.tracking_link);
  const hasTrackingId = Boolean(order.tracking_id?.trim());
  const hasTrackingUrl = Boolean(order.tracking_link?.trim());
  const hasTrackingDetails = hasTrackingId || hasTrackingUrl;

  return (
    <section className="rounded-xl border border-white/10 bg-gradient-to-br from-[#171717] to-[#101010] p-5">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-red-500/20 bg-red-500/10 text-xl">
          📦
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold text-white">
            Shipment Tracking
          </h3>

          <p className="mt-1 text-xs leading-relaxed text-gray-400">
            Follow your Palmyra order delivery using your courier details.
          </p>
        </div>

        {hasTrackingDetails && (
          <span className="rounded-full border border-green-500/20 bg-green-500/10 px-2.5 py-1 text-[10px] font-semibold text-green-400">
            Available
          </span>
        )}
      </div>

      {hasTrackingDetails ? (
        <div className="mt-5 space-y-4">
          {hasTrackingId && (
            <div className="rounded-lg border border-white/10 bg-black/30 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                Tracking ID / AWB Number
              </p>

              <p className="mt-2 break-all text-base font-bold tracking-wide text-white">
                {order.tracking_id}
              </p>
            </div>
          )}

          {trackingUrl ? (
            <a
              href={trackingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-5 py-3.5 text-sm font-bold text-white transition hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 focus:ring-offset-[#111111] sm:w-auto"
            >
              Track Order
              <span aria-hidden="true">↗</span>
            </a>
          ) : hasTrackingUrl ? (
            <p className="rounded-lg border border-red-500/20 bg-red-500/5 p-3 text-xs text-red-300">
              The tracking link is currently invalid. Please contact Palmyra
              support for assistance.
            </p>
          ) : (
            <p className="text-xs text-gray-400">
              Your tracking link has not been added yet.
            </p>
          )}
        </div>
      ) : (
        <div className="mt-5 rounded-lg border border-white/10 bg-black/20 p-4">
          <p className="text-sm font-semibold text-gray-300">
            Tracking details not available yet
          </p>

          <p className="mt-1 text-xs leading-relaxed text-gray-500">
            Your tracking ID and courier link will appear here once Palmyra
            adds the shipment details.
          </p>
        </div>
      )}
    </section>
  );
}

export default function OrdersPage() {
  const supabase = useMemo(() => createClient(), []);

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [signedIn, setSignedIn] = useState(false);

  const loadOrders = useCallback(
    async (showRefresh = false) => {
      if (showRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError) throw authError;

        if (!user) {
          setSignedIn(false);
          setOrders([]);
          return;
        }

        setSignedIn(true);

        const { data, error: queryError } = await supabase
          .from("orders")
          .select(
            "id, order_number, created_at, status, payment_status, items, subtotal, tracking_id, tracking_link"
          )
          .eq("user_id", user.id)
          .order("created_at", { ascending: false });

        if (queryError) {
          if (
            queryError.message?.toLowerCase().includes("tracking_id") ||
            queryError.message?.toLowerCase().includes("tracking_link") ||
            queryError.code === "42703"
          ) {
            throw new Error(
              "Tracking columns are missing from your Supabase orders table. Please add tracking_id and tracking_link before using this page."
            );
          }

          throw queryError;
        }

        setOrders((data ?? []) as unknown as Order[]);
      } catch (err: unknown) {
        console.error("My Orders error:", err);

        const message =
          typeof err === "object" &&
          err !== null &&
          "message" in err
            ? String(err.message)
            : "An unexpected error occurred.";

        setError(message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [supabase]
  );

  useEffect(() => {
    let active = true;

    const runInitialLoad = async () => {
      await loadOrders();

      if (!active) return;
    };

    void runInitialLoad();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (!active) return;

      if (event === "SIGNED_OUT") {
        setSignedIn(false);
        setOrders([]);
        setLoading(false);
        setError("");
      }

      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        void loadOrders();
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase, loadOrders]);

  const paidOrders = orders.filter((order) => {
    const paymentStatus = order.payment_status?.toLowerCase();

    return ["paid", "captured", "success", "successful"].includes(
      paymentStatus ?? ""
    );
  }).length;

  return (
    <main className="min-h-screen bg-[#080808] px-4 py-8 text-white sm:px-8 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <Link
          href="/profile"
          className="inline-flex items-center gap-2 text-sm text-gray-400 transition hover:text-white"
        >
          <span>←</span>
          Back to Profile
        </Link>

        <header className="mt-8 border-b border-white/10 pb-7">
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-red-500">
            PALMYRA ACCOUNT
          </p>

          <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                My Orders
              </h1>

              <p className="mt-2 max-w-lg text-sm leading-relaxed text-gray-400">
                View your purchases, check payment details and follow your
                delivery from order placement to arrival.
              </p>
            </div>

            {!loading && signedIn && (
              <button
                type="button"
                onClick={() => void loadOrders(true)}
                disabled={refreshing}
                className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-semibold text-gray-200 transition hover:border-red-500/40 hover:bg-red-500/5 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className={refreshing ? "animate-spin" : ""}>↻</span>
                {refreshing ? "Refreshing..." : "Refresh orders"}
              </button>
            )}
          </div>
        </header>

        {loading && (
          <div className="mt-10 rounded-2xl border border-white/10 bg-[#111111] p-10 text-center">
            <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-white/10 border-t-red-500" />

            <p className="mt-4 text-sm text-gray-400">
              Loading your orders...
            </p>
          </div>
        )}

        {!loading && !signedIn && (
          <section className="mt-8 rounded-2xl border border-white/10 bg-[#111111] p-8 text-center sm:p-10">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-red-500/20 bg-red-500/10 text-2xl text-red-400">
              ♡
            </div>

            <h2 className="mt-5 text-xl font-bold">
              Sign in to view your orders
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-gray-400">
              Sign in to your Palmyra account to access your purchase history
              and delivery updates.
            </p>

            <Link
              href="/login?next=/orders"
              className="mt-6 inline-flex rounded-lg bg-red-600 px-6 py-3 text-sm font-bold transition hover:bg-red-700"
            >
              Sign In
            </Link>
          </section>
        )}

        {!loading && signedIn && error && (
          <section
            role="alert"
            className="mt-8 rounded-2xl border border-red-500/30 bg-red-500/5 p-6"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-500/10 text-lg text-red-400">
                !
              </div>

              <div className="min-w-0 flex-1">
                <h2 className="font-semibold text-red-300">
                  Unable to load your orders
                </h2>

                <p className="mt-2 break-words text-sm leading-relaxed text-gray-400">
                  {error}
                </p>

                <button
                  type="button"
                  onClick={() => void loadOrders()}
                  className="mt-5 rounded-lg bg-red-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-red-700"
                >
                  Try Again
                </button>
              </div>
            </div>
          </section>
        )}

        {!loading && signedIn && !error && (
          <>
            {orders.length > 0 && (
              <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4">
                <div className="rounded-xl border border-white/10 bg-[#111111] p-4 sm:p-5">
                  <p className="text-xs text-gray-500">Total orders</p>
                  <p className="mt-2 text-2xl font-bold text-white">
                    {orders.length}
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#111111] p-4 sm:p-5">
                  <p className="text-xs text-gray-500">Paid orders</p>
                  <p className="mt-2 text-2xl font-bold text-green-400">
                    {paidOrders}
                  </p>
                </div>
              </div>
            )}

            {orders.length === 0 ? (
              <section className="mt-8 rounded-2xl border border-white/10 bg-[#111111] p-8 text-center sm:p-10">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/5 text-2xl">
                  🛍
                </div>

                <h2 className="mt-5 text-xl font-bold">No orders yet</h2>

                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-gray-400">
                  Your Palmyra purchases will appear here after you place an
                  order.
                </p>

                <Link
                  href="/store"
                  className="mt-6 inline-flex rounded-lg bg-red-600 px-6 py-3 text-sm font-bold transition hover:bg-red-700"
                >
                  Explore the Store
                </Link>
              </section>
            ) : (
              <div className="mt-8 space-y-6">
                {orders.map((order) => {
                  const paymentStatus =
                    order.payment_status?.toLowerCase() ?? "";

                  const paymentPaid = [
                    "paid",
                    "captured",
                    "success",
                    "successful",
                  ].includes(paymentStatus);

                  const items = order.items ?? [];

                  return (
                    <article
                      key={order.id}
                      className="overflow-hidden rounded-2xl border border-white/10 bg-[#111111] shadow-xl shadow-black/20"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 bg-white/[0.02] p-5 sm:p-6">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gray-500">
                            Order number
                          </p>

                          <h2 className="mt-2 break-all text-lg font-bold sm:text-xl">
                            {order.order_number || `#${order.id}`}
                          </h2>

                          <p className="mt-2 text-xs text-gray-400">
                            Placed on {formatDate(order.created_at)}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <span
                            className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${getStatusStyle(
                              order.status
                            )}`}
                          >
                            {formatStatus(order.status)}
                          </span>

                          <span
                            className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
                              paymentPaid
                                ? "border-green-500/30 bg-green-500/10 text-green-400"
                                : "border-white/15 bg-white/5 text-gray-300"
                            }`}
                          >
                            {formatStatus(order.payment_status)}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-6 p-5 sm:p-6">
                        <OrderProgress status={order.status} />

                        <TrackingCard order={order} />

                        <section>
                          <div className="mb-4 flex items-center justify-between gap-3">
                            <h3 className="text-sm font-bold text-white">
                              Items in this order
                            </h3>

                            <span className="text-xs text-gray-500">
                              {items.length} item
                              {items.length === 1 ? "" : "s"}
                            </span>
                          </div>

                          <div className="divide-y divide-white/10">
                            {items.map((item, index) => {
                              const quantity = item.quantity ?? 1;

                              const unitPrice = Number(
                                item.price ?? item.unitPrice ?? 0
                              );

                              const itemTotal =
                                item.lineTotal != null
                                  ? Number(item.lineTotal)
                                  : unitPrice * quantity;

                              return (
                                <div
                                  key={`${item.id ?? "item"}-${index}`}
                                  className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    {item.image ? (
                                      <img
                                        src={item.image}
                                        alt={item.name || "Palmyra Product"}
                                        className="h-14 w-14 shrink-0 rounded-lg border border-white/10 bg-black object-cover"
                                      />
                                    ) : (
                                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-xl">
                                        ◇
                                      </div>
                                    )}

                                    <div className="min-w-0">
                                      <p className="break-words text-sm font-semibold text-white">
                                        {item.name || "Palmyra Product"}
                                      </p>

                                      <p className="mt-1 text-xs text-gray-400">
                                        {[item.color, item.size]
                                          .filter(Boolean)
                                          .join(" · ")}
                                        {item.color || item.size ? " · " : ""}
                                        Qty: {quantity}
                                      </p>
                                    </div>
                                  </div>

                                  <p className="text-sm font-bold text-white">
                                    {formatPrice(itemTotal)}
                                  </p>
                                </div>
                              );
                            })}
                          </div>
                        </section>

                        <section className="flex items-center justify-between gap-4 border-t border-white/10 pt-5">
                          <div>
                            <p className="text-sm font-bold text-white">
                              Subtotal
                            </p>
                            <p className="mt-1 text-xs text-gray-500">
                              Order item subtotal
                            </p>
                          </div>

                          <p className="text-xl font-bold text-white">
                            {formatPrice(order.subtotal)}
                          </p>
                        </section>

                        <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
                          <p className="text-xs leading-relaxed text-gray-400">
                            <span className="font-semibold text-gray-300">
                              Order updates:
                            </span>{" "}
                            Your order progress and shipment tracking details
                            appear here when Palmyra updates your order.
                          </p>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6">
          <p className="text-xs text-gray-500">
            Thank you for choosing Palmyra.
          </p>

          <Link
            href="/store"
            className="text-sm font-semibold text-gray-300 transition hover:text-red-400"
          >
            Continue Shopping →
          </Link>
        </footer>
      </div>
    </main>
  );
}
