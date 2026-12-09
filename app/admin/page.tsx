
"use client";

import { createClient } from "@/lib/supabase/client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

type AccessState =
  | "checking"
  | "signed-out"
  | "forbidden"
  | "error"
  | "ready";

type Order = {
  id: string | number;
  order_number?: string | number | null;
  created_at?: string | null;
  status?: string | null;
  payment_status?: string | null;
  subtotal?: number | string | null;
  platform_fee?: number | string | null;
  delivery_fee?: number | string | null;
  total_amount?: number | string | null;
  items?: unknown;
  customer_name?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  country?: string | null;
  tracking_id?: string | null;
  tracking_link?: string | null;
};

type OrdersResponse = {
  orders?: Order[];
  pagination?: {
    page?: number;
    pageSize?: number;
    total?: number;
    hasMore?: boolean;
  };
  error?: string;
};

const supabase = createClient();

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

function money(value: unknown) {
  const amount = Number(value ?? 0);
  return currency.format(Number.isFinite(amount) ? amount : 0);
}

function getTotal(order: Order) {
  const total = Number(order.total_amount ?? order.subtotal ?? 0);
  return Number.isFinite(total) ? total : 0;
}

function getOrderNumber(order: Order) {
  return order.order_number
    ? String(order.order_number)
    : `#${String(order.id).slice(0, 8)}`;
}

function getCustomerName(order: Order) {
  return order.customer_name?.trim() || "Customer";
}

function isPaid(status?: string | null) {
  const value = (status || "").toLowerCase();

  return [
    "paid",
    "captured",
    "success",
    "successful",
  ].includes(value);
}

function formatDate(value?: string | null) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getStatusClass(status?: string | null) {
  const value = (status || "").toLowerCase();

  if (["delivered", "paid", "captured", "success"].includes(value)) {
    return "border-emerald-500/20 bg-emerald-500/10 text-emerald-400";
  }

  if (value === "shipped") {
    return "border-blue-500/20 bg-blue-500/10 text-blue-400";
  }

  if (value === "processing") {
    return "border-violet-500/20 bg-violet-500/10 text-violet-400";
  }

  if (["cancelled", "failed"].includes(value)) {
    return "border-red-500/20 bg-red-500/10 text-red-400";
  }

  return "border-amber-500/20 bg-amber-500/10 text-amber-400";
}

function labelStatus(status?: string | null) {
  if (!status) return "Unknown";

  return status.charAt(0).toUpperCase() + status.slice(1);
}

function SectionHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && (
          <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-red-400">
            {eyebrow}
          </p>
        )}

        <h2 className="text-lg font-semibold tracking-tight text-white sm:text-xl">
          {title}
        </h2>

        {description && (
          <p className="mt-1.5 text-sm text-zinc-500">{description}</p>
        )}
      </div>

      {action}
    </div>
  );
}

function MetricCard({
  label,
  value,
  note,
  icon,
  accent = "red",
}: {
  label: string;
  value: string;
  note: string;
  icon: string;
  accent?: "red" | "green" | "blue" | "violet";
}) {
  const accentClasses = {
    red: "bg-red-500/10 text-red-400 ring-red-500/15",
    green: "bg-emerald-500/10 text-emerald-400 ring-emerald-500/15",
    blue: "bg-blue-500/10 text-blue-400 ring-blue-500/15",
    violet: "bg-violet-500/10 text-violet-400 ring-violet-500/15",
  };

  return (
    <div className="group rounded-2xl border border-white/[0.07] bg-[#111113] p-5 transition duration-200 hover:border-white/[0.13] hover:bg-[#151517]">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium text-zinc-500">{label}</p>

        <span
          className={`flex h-9 w-9 items-center justify-center rounded-xl text-base ring-1 ${accentClasses[accent]}`}
        >
          {icon}
        </span>
      </div>

      <p className="mt-5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
        {value}
      </p>

      <p className="mt-2 text-xs text-zinc-500">{note}</p>
    </div>
  );
}

function ShortcutCard({
  href,
  number,
  title,
  description,
  icon,
  detail,
}: {
  href: string;
  number: string;
  title: string;
  description: string;
  icon: string;
  detail: string;
}) {
  return (
    <Link
      href={href}
      className="group relative flex min-h-[180px] flex-col overflow-hidden rounded-2xl border border-white/[0.07] bg-[#111113] p-5 transition duration-200 hover:-translate-y-0.5 hover:border-red-500/30 hover:bg-[#151517]"
    >
      <div className="flex items-start justify-between">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.035] text-xl text-zinc-200 transition group-hover:border-red-500/20 group-hover:bg-red-500/10 group-hover:text-red-400">
          {icon}
        </span>

        <span className="text-[10px] font-semibold tracking-[0.15em] text-zinc-700">
          {number}
        </span>
      </div>

      <div className="mt-5">
        <h3 className="text-base font-semibold text-white transition group-hover:text-red-300">
          {title}
        </h3>

        <p className="mt-1.5 text-xs leading-5 text-zinc-500">
          {description}
        </p>
      </div>

      <div className="mt-auto flex items-center justify-between pt-4">
        <span className="text-[10px] font-semibold uppercase tracking-[0.15em] text-zinc-600">
          {detail}
        </span>

        <span className="text-sm text-zinc-500 transition group-hover:translate-x-1 group-hover:text-red-400">
          ↗
        </span>
      </div>
    </Link>
  );
}

export default function AdminHomePage() {
  const router = useRouter();

  const [access, setAccess] = useState<AccessState>("checking");
  const [orders, setOrders] = useState<Order[]>([]);
  const [totalOrders, setTotalOrders] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);

  const loadOverview = useCallback(
    async (mode: "initial" | "refresh" = "initial") => {
      if (mode === "initial") {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      setError("");

      try {
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError) {
          throw new Error("Unable to verify your admin session.");
        }

        if (!session?.access_token) {
          setOrders([]);
          setTotalOrders(0);
          setAccess("signed-out");
          return;
        }

        const response = await fetch(
          "/api/admin/orders?page=1&limit=500",
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${session.access_token}`,
            },
            cache: "no-store",
          },
        );

        const payload = (await response
          .json()
          .catch(() => ({}))) as OrdersResponse;

        if (response.status === 401) {
          setOrders([]);
          setAccess("signed-out");
          return;
        }

        if (response.status === 403) {
          setOrders([]);
          setAccess("forbidden");
          return;
        }

        if (!response.ok) {
          throw new Error(
            payload.error || "Unable to load the admin overview.",
          );
        }

        const nextOrders = Array.isArray(payload.orders)
          ? payload.orders
          : [];

        setOrders(nextOrders);
        setTotalOrders(
          Number(payload.pagination?.total ?? nextOrders.length),
        );
        setLoadedAt(new Date());
        setAccess("ready");
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Something went wrong while loading the dashboard.",
        );
        setAccess("error");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadOverview("initial");

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        setOrders([]);
        setTotalOrders(0);
        setAccess("signed-out");
        setLoading(false);
      }

      if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED"
      ) {
        void loadOverview("refresh");
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [loadOverview]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.replace("/login?next=/admin");
  };

  const today = new Date();
  const todayKey = getDateKey(today);

  const todayOrders = useMemo(() => {
    return orders.filter((order) => {
      if (!order.created_at) return false;

      const date = new Date(order.created_at);

      return (
        !Number.isNaN(date.getTime()) &&
        getDateKey(date) === todayKey
      );
    });
  }, [orders, todayKey]);

  const paidOrders = useMemo(
    () => orders.filter((order) => isPaid(order.payment_status)),
    [orders],
  );

  const todayRevenue = useMemo(
    () =>
      todayOrders
        .filter((order) => isPaid(order.payment_status))
        .reduce((sum, order) => sum + getTotal(order), 0),
    [todayOrders],
  );

  const recentPaidRevenue = useMemo(
    () =>
      paidOrders.reduce((sum, order) => sum + getTotal(order), 0),
    [paidOrders],
  );

  const awaitingFulfilment = useMemo(
    () =>
      orders.filter((order) =>
        ["pending", "processing"].includes(
          (order.status || "").toLowerCase(),
        ),
      ),
    [orders],
  );

  const unpaidOrders = useMemo(
    () => orders.filter((order) => !isPaid(order.payment_status)),
    [orders],
  );

  const attentionOrders = useMemo(() => {
    return orders
      .filter((order) => {
        const status = (order.status || "").toLowerCase();

        return (
          !isPaid(order.payment_status) ||
          ["pending", "processing"].includes(status)
        );
      })
      .slice(0, 6);
  }, [orders]);

  const recentOrders = useMemo(
    () => orders.slice(0, 8),
    [orders],
  );

  const weeklyActivity = useMemo(() => {
    const days = [];

    for (let offset = 6; offset >= 0; offset -= 1) {
      const date = new Date();
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() - offset);

      const key = getDateKey(date);
      const count = orders.filter((order) => {
        if (!order.created_at) return false;

        const orderDate = new Date(order.created_at);

        return (
          !Number.isNaN(orderDate.getTime()) &&
          getDateKey(orderDate) === key
        );
      }).length;

      days.push({
        key,
        label: date.toLocaleDateString("en-IN", {
          weekday: "short",
        }),
        count,
      });
    }

    return days;
  }, [orders]);

  const maxActivity = Math.max(
    1,
    ...weeklyActivity.map((day) => day.count),
  );

  const dateLabel = today.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  if (loading || access === "checking") {
    return (
      <div className="flex min-h-[65vh] items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-white/10 border-t-red-500" />
          <p className="mt-4 text-sm text-zinc-400">
            Loading Palmyra Admin...
          </p>
        </div>
      </div>
    );
  }

  if (access === "signed-out") {
    return (
      <div className="mx-auto flex min-h-[65vh] max-w-lg items-center justify-center">
        <div className="w-full rounded-2xl border border-white/[0.08] bg-[#111113] p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-red-500/20 bg-red-500/10 text-2xl font-black text-red-400">
            P
          </div>

          <h1 className="mt-6 text-xl font-semibold text-white">
            Admin sign-in required
          </h1>

          <p className="mt-2 text-sm leading-6 text-zinc-500">
            Sign in with your administrator account to access the
            Palmyra dashboard.
          </p>

          <Link
            href="/login?next=/admin"
            className="mt-6 inline-flex rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-red-500"
          >
            Sign in to Admin
          </Link>
        </div>
      </div>
    );
  }

  if (access === "forbidden") {
    return (
      <div className="mx-auto flex min-h-[65vh] max-w-lg items-center justify-center">
        <div className="w-full rounded-2xl border border-red-500/20 bg-[#111113] p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-500/10 text-2xl text-red-400">
            !
          </div>

          <h1 className="mt-6 text-xl font-semibold text-white">
            Administrator access only
          </h1>

          <p className="mt-2 text-sm leading-6 text-zinc-500">
            This account does not have permission to access the
            Palmyra Admin workspace.
          </p>

          <button
            onClick={handleSignOut}
            className="mt-6 rounded-xl border border-white/10 px-5 py-3 text-sm font-semibold text-zinc-200 transition hover:bg-white/5"
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }

  if (access === "error") {
    return (
      <div className="mx-auto flex min-h-[65vh] max-w-lg items-center justify-center">
        <div className="w-full rounded-2xl border border-white/[0.08] bg-[#111113] p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-500/10 text-2xl text-red-400">
            !
          </div>

          <h1 className="mt-6 text-xl font-semibold text-white">
            Dashboard unavailable
          </h1>

          <p className="mt-2 text-sm leading-6 text-zinc-500">
            {error || "Unable to load dashboard information."}
          </p>

          <button
            onClick={() => void loadOverview("initial")}
            className="mt-6 rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-red-500"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-9">
      {/* Dashboard welcome */}
      <section className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-[#111113] p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-20 -top-28 h-72 w-72 rounded-full bg-red-600/[0.09] blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 right-1/3 h-56 w-56 rounded-full bg-red-600/[0.05] blur-3xl" />

        <div className="relative flex flex-col justify-between gap-7 lg:flex-row lg:items-end">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/[0.07] px-3 py-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-400">
                Admin workspace active
              </span>
            </div>

            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-red-400">
              Palmyra Commerce
            </p>

            <h1 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Welcome to your
              <span className="block text-red-400">
                Admin Overview.
              </span>
            </h1>

            <p className="mt-3 max-w-xl text-sm leading-6 text-zinc-400">
              Your central workspace for store operations, orders,
              products, content and business performance.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => void loadOverview("refresh")}
              disabled={refreshing}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] px-4 py-3 text-xs font-semibold text-zinc-200 transition hover:border-white/20 hover:bg-white/[0.07] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className={refreshing ? "animate-spin" : ""}>
                ↻
              </span>
              {refreshing ? "Refreshing..." : "Refresh data"}
            </button>

            <button
              onClick={handleSignOut}
              className="rounded-xl border border-white/10 px-4 py-3 text-xs font-semibold text-zinc-400 transition hover:border-red-500/30 hover:text-red-400"
            >
              Sign out
            </button>
          </div>
        </div>

        <div className="relative mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-5">
          <div>
            <p className="text-sm font-medium text-zinc-300">
              {dateLabel}
            </p>
            <p className="mt-1 text-xs text-zinc-600">
              Your store activity at a glance
            </p>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-600">
              Last data refresh
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              {loadedAt ? formatDate(loadedAt.toISOString()) : "—"}
            </p>
          </div>
        </div>
      </section>

      {/* Main metrics */}
      <section>
        <SectionHeading
          eyebrow="Store snapshot"
          title="Business at a glance"
          description="A quick view of your latest store activity."
        />

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="All-time orders"
            value={totalOrders.toLocaleString("en-IN")}
            note="Total orders recorded in your database"
            icon="▤"
            accent="red"
          />

          <MetricCard
            label="Today's orders"
            value={todayOrders.length.toLocaleString("en-IN")}
            note="Orders received today in your local time"
            icon="＋"
            accent="blue"
          />

          <MetricCard
            label="Today's paid revenue"
            value={money(todayRevenue)}
            note="Paid orders from today's loaded activity"
            icon="₹"
            accent="green"
          />

          <MetricCard
            label="Awaiting fulfilment"
            value={awaitingFulfilment.length.toLocaleString("en-IN")}
            note="Pending or processing orders in recent activity"
            icon="◷"
            accent="violet"
          />
        </div>

        <p className="mt-3 text-[11px] leading-5 text-zinc-600">
          Activity figures and revenue on this overview are calculated
          from the latest 500 orders. All-time orders uses the exact
          total returned by the orders API.
        </p>
      </section>

      {/* Main shortcuts */}
      <section>
        <SectionHeading
          eyebrow="Management centre"
          title="Your admin tools"
          description="Open a dedicated workspace to manage each part of Palmyra."
        />

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <ShortcutCard
            href="/admin/orders"
            number="01"
            title="Orders Management"
            description="Review customer orders, payments, delivery details and fulfilment status."
            icon="▤"
            detail="Manage orders"
          />

          <ShortcutCard
            href="/admin/products"
            number="02"
            title="Products"
            description="Manage your product catalogue, prices, offers, availability and images."
            icon="◇"
            detail="Manage products"
          />

          <ShortcutCard
            href="/admin/videos"
            number="03"
            title="Video Cards"
            description="Manage the video cards and content displayed across your website."
            icon="▷"
            detail="Manage content"
          />

          <ShortcutCard
            href="/admin/analytics"
            number="04"
            title="Business Analytics"
            description="Review business performance and the available sales and order reports."
            icon="↗"
            detail="View analytics"
          />
        </div>
      </section>

      {/* Activity and attention */}
      <section className="grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
        <div className="rounded-2xl border border-white/[0.07] bg-[#111113] p-5 sm:p-6">
          <SectionHeading
            eyebrow="Order activity"
            title="Last 7 days"
            description="Daily order volume from the latest 500 orders."
          />

          <div className="mt-7 flex h-44 items-end gap-3 sm:gap-5">
            {weeklyActivity.map((day) => {
              const height =
                day.count === 0
                  ? 4
                  : Math.max(10, (day.count / maxActivity) * 100);

              const isToday = day.key === todayKey;

              return (
                <div
                  key={day.key}
                  className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-3"
                >
                  <span className="text-[10px] font-semibold tabular-nums text-zinc-400">
                    {day.count}
                  </span>

                  <div className="flex h-28 w-full items-end justify-center">
                    <div
                      className={`w-full max-w-10 rounded-t-lg transition-all ${
                        isToday
                          ? "bg-red-500"
                          : "bg-zinc-700 group-hover:bg-zinc-600"
                      }`}
                      style={{ height: `${height}%` }}
                      title={`${day.count} orders`}
                    />
                  </div>

                  <span
                    className={`text-[10px] font-medium ${
                      isToday ? "text-red-400" : "text-zinc-600"
                    }`}
                  >
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex items-center justify-between border-t border-white/[0.06] pt-4">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-red-500" />
              <span className="text-xs text-zinc-500">
                Today's orders
              </span>
            </div>

            <span className="text-sm font-semibold text-white">
              {todayOrders.length}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-[#111113] p-5 sm:p-6">
          <SectionHeading
            eyebrow="Action centre"
            title="Needs attention"
            description="Recent orders that may need your review."
            action={
              <Link
                href="/admin/orders"
                className="text-xs font-semibold text-red-400 transition hover:text-red-300"
              >
                View all →
              </Link>
            }
          />

          <div className="mb-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3">
              <p className="text-[10px] text-zinc-500">
                Unpaid orders
              </p>
              <p className="mt-1 text-xl font-bold text-white">
                {unpaidOrders.length}
              </p>
            </div>

            <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3">
              <p className="text-[10px] text-zinc-500">
                To fulfil
              </p>
              <p className="mt-1 text-xl font-bold text-white">
                {awaitingFulfilment.length}
              </p>
            </div>
          </div>

          {attentionOrders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/[0.09] px-4 py-8 text-center">
              <span className="text-2xl text-emerald-400">✓</span>
              <p className="mt-3 text-sm font-medium text-zinc-300">
                No recent orders need attention
              </p>
              <p className="mt-1 text-xs text-zinc-600">
                Your latest order activity looks clear.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {attentionOrders.map((order) => (
                <Link
                  key={String(order.id)}
                  href="/admin/orders"
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.055] bg-white/[0.02] p-3 transition hover:border-red-500/20 hover:bg-white/[0.04]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-zinc-200">
                      {getOrderNumber(order)}
                    </p>
                    <p className="mt-1 truncate text-[11px] text-zinc-500">
                      {getCustomerName(order)}
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <span
                      className={`inline-flex rounded-full border px-2 py-1 text-[9px] font-semibold ${getStatusClass(
                        order.status,
                      )}`}
                    >
                      {labelStatus(order.status)}
                    </span>
                    <p className="mt-1 text-[10px] text-zinc-500">
                      {isPaid(order.payment_status)
                        ? "Payment received"
                        : "Payment not confirmed"}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Recent orders */}
      <section>
        <SectionHeading
          eyebrow="Latest activity"
          title="Recent orders"
          description="The newest orders received by your store."
          action={
            <Link
              href="/admin/orders"
              className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3.5 py-2.5 text-xs font-semibold text-zinc-300 transition hover:border-red-500/30 hover:text-red-400"
            >
              Open Orders Dashboard <span>↗</span>
            </Link>
          }
        />

        <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#111113]">
          {recentOrders.length === 0 ? (
            <div className="px-5 py-14 text-center">
              <p className="text-sm font-medium text-zinc-300">
                No orders yet
              </p>
              <p className="mt-2 text-xs text-zinc-600">
                New customer orders will appear here.
              </p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-white/[0.07] bg-white/[0.02]">
                      <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-600">
                        Order
                      </th>
                      <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-600">
                        Customer
                      </th>
                      <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-600">
                        Date
                      </th>
                      <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-600">
                        Payment
                      </th>
                      <th className="px-5 py-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-600">
                        Fulfilment
                      </th>
                      <th className="px-5 py-4 text-right text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-600">
                        Total
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {recentOrders.map((order) => (
                      <tr
                        key={String(order.id)}
                        className="border-b border-white/[0.045] last:border-0 transition hover:bg-white/[0.02]"
                      >
                        <td className="px-5 py-4">
                          <Link
                            href="/admin/orders"
                            className="text-xs font-semibold text-white hover:text-red-400"
                          >
                            {getOrderNumber(order)}
                          </Link>
                        </td>

                        <td className="px-5 py-4">
                          <p className="text-xs font-medium text-zinc-300">
                            {getCustomerName(order)}
                          </p>
                          <p className="mt-1 text-[10px] text-zinc-600">
                            {order.email || order.phone || "—"}
                          </p>
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-xs text-zinc-500">
                          {formatDate(order.created_at)}
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-semibold ${getStatusClass(
                              order.payment_status,
                            )}`}
                          >
                            {labelStatus(order.payment_status)}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-semibold ${getStatusClass(
                              order.status,
                            )}`}
                          >
                            {labelStatus(order.status)}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-right text-xs font-semibold text-white">
                          {money(getTotal(order))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="divide-y divide-white/[0.05] md:hidden">
                {recentOrders.map((order) => (
                  <Link
                    key={String(order.id)}
                    href="/admin/orders"
                    className="block p-4 transition hover:bg-white/[0.025]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white">
                          {getOrderNumber(order)}
                        </p>
                        <p className="mt-1 truncate text-xs text-zinc-400">
                          {getCustomerName(order)}
                        </p>
                        <p className="mt-1 text-[10px] text-zinc-600">
                          {formatDate(order.created_at)}
                        </p>
                      </div>

                      <p className="shrink-0 text-sm font-bold text-white">
                        {money(getTotal(order))}
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <span
                        className={`rounded-full border px-2 py-1 text-[9px] font-semibold ${getStatusClass(
                          order.payment_status,
                        )}`}
                      >
                        Payment: {labelStatus(order.payment_status)}
                      </span>

                      <span
                        className={`rounded-full border px-2 py-1 text-[9px] font-semibold ${getStatusClass(
                          order.status,
                        )}`}
                      >
                        {labelStatus(order.status)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] px-5 py-4">
            <p className="text-[11px] text-zinc-600">
              Showing the latest {recentOrders.length} orders
            </p>

            <Link
              href="/admin/orders"
              className="text-xs font-semibold text-red-400 transition hover:text-red-300"
            >
              Go to Orders Management →
            </Link>
          </div>
        </div>
      </section>

      {/* Footer note */}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-5">
        <p className="text-[10px] tracking-wide text-zinc-600">
          PALMYRA COMMERCE ADMINISTRATION
        </p>

        <Link
          href="/"
          className="text-xs font-medium text-zinc-500 transition hover:text-red-400"
        >
          Visit Palmyra Store ↗
        </Link>
      </footer>
    </div>
  );
}
