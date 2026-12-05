
"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

type Order = {
  id: number;
  order_number: string | null;
  status: string | null;
  created_at: string;
  total_amount: number | string | null;
};

type Address = {
  id: number;
  full_name: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  is_default: boolean;
};

type DeletionRequest = {
  id: number;
  status: "pending" | "completed" | "rejected";
  requested_at: string;
};

const money = (value: number | string | null) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value ?? 0));

function dateLabel(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);

  return parts.length
    ? parts.slice(0, 2).map((part) => part[0].toUpperCase()).join("")
    : "P";
}

function statusStyle(status: string | null) {
  const value = (status ?? "processing").toLowerCase();

  if (["delivered", "completed", "paid"].includes(value)) {
    return "border-green-500/25 bg-green-500/10 text-green-300";
  }

  if (["cancelled", "canceled", "failed", "refunded"].includes(value)) {
    return "border-red-500/25 bg-red-500/10 text-red-300";
  }

  if (value === "shipped") {
    return "border-blue-500/25 bg-blue-500/10 text-blue-300";
  }

  return "border-white/15 bg-white/5 text-zinc-300";
}

const policyLinks = [
  {
    title: "Shipping Policy",
    description: "Delivery information and shipping details.",
    href: "/shipping-policy",
  },
  {
    title: "Returns & Refunds",
    description: "Information about returns and refunds.",
    href: "/returns-refund",
  },
  {
    title: "Privacy Policy",
    description: "How Palmyra handles your information.",
    href: "/privacy-policy",
  },
  {
    title: "Terms & Conditions",
    description: "Terms that apply when using Palmyra.",
    href: "/terms-and-conditions",
  },
];

export default function ProfilePage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [submittingRequest, setSubmittingRequest] = useState(false);

  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");

  const [orders, setOrders] = useState<Order[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [deletionRequest, setDeletionRequest] =
    useState<DeletionRequest | null>(null);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadDashboard = useCallback(
    async (currentUser: User) => {
      setFullName(
        currentUser.user_metadata?.full_name ??
          currentUser.user_metadata?.name ??
          ""
      );

      setPhone(currentUser.user_metadata?.phone ?? "");

      const [ordersResult, addressesResult, requestResult] =
        await Promise.all([
          supabase
            .from("orders")
            .select("id, order_number, status, created_at, total_amount")
            .eq("user_id", currentUser.id)
            .order("created_at", { ascending: false })
            .limit(5),

          supabase
            .from("customer_addresses")
            .select(
              "id, full_name, phone, address, city, state, pincode, country, is_default"
            )
            .eq("user_id", currentUser.id)
            .order("is_default", { ascending: false })
            .limit(3),

          supabase
            .from("account_deletion_requests")
            .select("id, status, requested_at")
            .eq("user_id", currentUser.id)
            .eq("status", "pending")
            .maybeSingle(),
        ]);

      const errors: string[] = [];

      if (ordersResult.error) {
        console.error("Orders load failed:", ordersResult.error.message);
        errors.push("Recent orders could not be loaded.");
      } else {
        setOrders((ordersResult.data ?? []) as Order[]);
      }

      if (addressesResult.error) {
        console.error(
          "Addresses load failed:",
          addressesResult.error.message
        );
        errors.push("Saved addresses could not be loaded.");
      } else {
        setAddresses((addressesResult.data ?? []) as Address[]);
      }

      if (requestResult.error) {
        console.error(
          "Deletion request load failed:",
          requestResult.error.message
        );
      } else {
        setDeletionRequest(
          (requestResult.data as DeletionRequest | null) ?? null
        );
      }

      if (errors.length) {
        setError(errors.join(" "));
      } else {
        setError("");
      }
    },
    [supabase]
  );

  useEffect(() => {
    let active = true;

    async function init() {
      try {
        const { data, error: authError } = await supabase.auth.getUser();

        if (!active) return;

        if (authError) {
          console.error(
            "Profile authentication check:",
            authError.message
          );
        }

        if (!data.user) {
          setUser(null);
          setLoading(false);
          return;
        }

        setUser(data.user);
        await loadDashboard(data.user);

        if (active) setLoading(false);
      } catch (initError) {
        console.error("Profile initialization failed:", initError);

        if (active) {
          setError("Unable to load your account. Please refresh.");
          setLoading(false);
        }
      }
    }

    void init();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;

      const sessionUser = session?.user ?? null;
      setUser(sessionUser);

      if (!sessionUser) {
        setOrders([]);
        setAddresses([]);
        setDeletionRequest(null);
        setFullName("");
        setPhone("");
        setLoading(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase, loadDashboard]);

  async function refreshDashboard() {
    if (!user) return;

    setRefreshing(true);
    setError("");
    setNotice("");

    try {
      await loadDashboard(user);
      setNotice("Your account information has been refreshed.");
    } catch {
      setError("Unable to refresh your account. Please try again.");
    } finally {
      setRefreshing(false);
    }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (fullName.trim().length > 100) {
      setError("Your name must be 100 characters or fewer.");
      return;
    }

    if (phone.trim().length > 30) {
      setError("Your phone number must be 30 characters or fewer.");
      return;
    }

    setSaving(true);

    try {
      const { data, error: updateError } =
        await supabase.auth.updateUser({
          data: {
            full_name: fullName.trim(),
            phone: phone.trim(),
          },
        });

      if (updateError) {
        setError(updateError.message);
        return;
      }

      if (data.user) {
        setUser(data.user);
      }

      setEditing(false);
      setNotice("Your profile details have been saved.");
    } catch {
      setError("Unable to save your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function signOut() {
    setError("");
    setNotice("");
    setSigningOut(true);

    try {
      const { error: signOutError } =
        await supabase.auth.signOut({ scope: "local" });

      if (signOutError) {
        setError("Unable to sign out. Please try again.");
        return;
      }

      router.replace("/login");
      router.refresh();
    } catch {
      setError("Unable to sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  async function requestAccountDeletion() {
    setError("");
    setNotice("");
    setSubmittingRequest(true);

    try {
      const response = await fetch("/api/account/delete", {
        method: "DELETE",
        headers: {
          Accept: "application/json",
        },
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(result.error ?? "Unable to submit your request.");
        return;
      }

      setNotice(
        result.message ??
          "Your account deletion request has been submitted for review."
      );

      setConfirmDelete(false);

      if (user) {
        const { data, error: requestError } = await supabase
          .from("account_deletion_requests")
          .select("id, status, requested_at")
          .eq("user_id", user.id)
          .eq("status", "pending")
          .maybeSingle();

        if (!requestError) {
          setDeletionRequest(
            (data as DeletionRequest | null) ?? null
          );
        }
      }
    } catch {
      setError("Unable to submit your request. Please try again.");
    } finally {
      setSubmittingRequest(false);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black text-white">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-white/10 border-t-red-500" />
          <p className="mt-4 text-sm text-zinc-400">
            Loading your Palmyra account...
          </p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black px-5 text-white">
        <div className="w-full max-w-md rounded-3xl border border-white/10 bg-zinc-950 p-8 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-red-500/30 bg-red-600/10 text-2xl font-black text-red-400">
            P
          </div>

          <h1 className="mt-5 text-2xl font-bold">
            Your Palmyra Account
          </h1>

          <p className="mt-3 text-sm leading-6 text-zinc-400">
            Sign in to manage your profile, orders and delivery
            addresses.
          </p>

          <Link
            href="/login"
            className="mt-6 block rounded-xl bg-red-600 px-5 py-3 font-semibold transition hover:bg-red-700"
          >
            Sign In
          </Link>

          <Link
            href="/"
            className="mt-4 inline-block text-sm text-zinc-400 hover:text-white"
          >
            Back to Palmyra
          </Link>
        </div>
      </main>
    );
  }

  const memberName =
    fullName.trim() || user.email?.split("@")[0] || "Palmyra Member";

  const verified = Boolean(user.email_confirmed_at);

  const completedRecentOrders = orders.filter((order) =>
    ["delivered", "completed"].includes(
      (order.status ?? "").toLowerCase()
    )
  ).length;

  const recentOrderValue = orders.reduce(
    (sum, order) => sum + Number(order.total_amount ?? 0),
    0
  );

  return (
    <main className="min-h-screen bg-black px-4 py-6 text-white sm:px-6 sm:py-10">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <Link
            href="/"
            className="text-2xl font-black tracking-[0.18em] text-white"
          >
            PALMYRA<span className="text-red-500">.</span>
          </Link>

          <nav className="flex flex-wrap items-center gap-4 text-sm">
            <Link
              href="/store"
              className="text-zinc-300 transition hover:text-white"
            >
              Store
            </Link>

            <Link
              href="/orders"
              className="rounded-full border border-white/15 px-4 py-2 transition hover:border-red-500 hover:text-red-300"
            >
              My orders →
            </Link>
          </nav>
        </header>

        {/* Alerts */}
        {(error || notice) && (
          <div
            role={error ? "alert" : "status"}
            className={`mt-5 rounded-xl border p-4 text-sm ${
              error
                ? "border-red-500/30 bg-red-950/30 text-red-300"
                : "border-green-500/30 bg-green-950/20 text-green-300"
            }`}
          >
            {error || notice}
          </div>
        )}

        {/* Profile hero */}
        <section className="relative mt-7 overflow-hidden rounded-3xl border border-red-500/20 bg-gradient-to-br from-zinc-900 via-zinc-950 to-red-950/40 p-6 sm:p-9">
          <div className="pointer-events-none absolute -right-12 -top-16 h-64 w-64 rounded-full bg-red-600/10 blur-3xl" />

          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-red-500/40 bg-red-600/15 text-3xl font-black text-red-300">
              {initials(memberName)}
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-[0.25em] text-red-400">
                Your member space
              </p>

              <h1 className="mt-2 break-words text-3xl font-bold sm:text-4xl">
                Welcome, {memberName}
              </h1>

              <p className="mt-2 break-all text-sm text-zinc-400">
                {user.email}
              </p>

              <div className="mt-4 flex flex-wrap gap-2 text-xs">
                <span className="rounded-full border border-green-500/25 bg-green-500/10 px-3 py-1.5 text-green-300">
                  ● Signed in
                </span>

                <span
                  className={`rounded-full border px-3 py-1.5 ${
                    verified
                      ? "border-green-500/25 bg-green-500/10 text-green-300"
                      : "border-red-500/25 bg-red-500/10 text-red-300"
                  }`}
                >
                  {verified ? "✓ Email verified" : "Email not verified"}
                </span>

                <span className="rounded-full border border-white/10 px-3 py-1.5 text-zinc-400">
                  Member since {dateLabel(user.created_at)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setNotice("");
                  setEditing((value) => !value);
                }}
                className="rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold transition hover:border-red-500 hover:bg-white/5"
              >
                {editing ? "Close editor" : "Edit profile"}
              </button>

              <button
                type="button"
                onClick={refreshDashboard}
                disabled={refreshing}
                className="rounded-xl bg-red-600 px-4 py-3 text-sm font-semibold transition hover:bg-red-700 disabled:opacity-50"
              >
                {refreshing ? "Refreshing..." : "↻ Refresh"}
              </button>
            </div>
          </div>
        </section>

        {/* Profile editor */}
        {editing && (
          <section className="mt-6 rounded-2xl border border-white/10 bg-zinc-950 p-6 sm:p-8">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-red-400">
                Personal details
              </p>
              <h2 className="mt-2 text-xl font-bold">
                Edit your profile
              </h2>
              <p className="mt-2 text-sm text-zinc-400">
                Keep your contact information up to date.
              </p>
            </div>

            <form
              onSubmit={saveProfile}
              className="mt-6 grid gap-5 sm:grid-cols-2"
            >
              <div>
                <label
                  htmlFor="fullName"
                  className="mb-2 block text-sm text-zinc-300"
                >
                  Full name
                </label>

                <input
                  id="fullName"
                  autoComplete="name"
                  maxLength={100}
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-black px-4 py-3 outline-none transition focus:border-red-500"
                  placeholder="Enter your full name"
                />
              </div>

              <div>
                <label
                  htmlFor="phone"
                  className="mb-2 block text-sm text-zinc-300"
                >
                  Phone number
                </label>

                <input
                  id="phone"
                  type="tel"
                  autoComplete="tel"
                  maxLength={30}
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-black px-4 py-3 outline-none transition focus:border-red-500"
                  placeholder="Enter your phone number"
                />
              </div>

              <div className="sm:col-span-2">
                <p className="text-sm text-zinc-400">
                  Email:{" "}
                  <span className="break-all text-zinc-200">
                    {user.email}
                  </span>
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Email changes should be handled through a separate
                  email-change verification flow.
                </p>
              </div>

              <div className="flex flex-wrap gap-3 sm:col-span-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-red-600 px-5 py-3 font-semibold transition hover:bg-red-700 disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save changes"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFullName(
                      user.user_metadata?.full_name ??
                        user.user_metadata?.name ??
                        ""
                    );
                    setPhone(user.user_metadata?.phone ?? "");
                    setEditing(false);
                  }}
                  className="rounded-xl border border-white/15 px-5 py-3 transition hover:bg-white/5"
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Account overview */}
        <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-zinc-950 p-5 transition hover:border-red-500/30">
            <p className="text-sm text-zinc-400">Recent orders</p>
            <p className="mt-3 text-3xl font-bold">{orders.length}</p>
            <p className="mt-2 text-xs text-zinc-500">
              Latest five orders
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-zinc-950 p-5 transition hover:border-red-500/30">
            <p className="text-sm text-zinc-400">Recently completed</p>
            <p className="mt-3 text-3xl font-bold">
              {completedRecentOrders}
            </p>
            <p className="mt-2 text-xs text-zinc-500">
              Among the latest five orders
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-zinc-950 p-5 transition hover:border-red-500/30">
            <p className="text-sm text-zinc-400">Recent order value</p>
            <p className="mt-3 break-words text-2xl font-bold">
              {money(recentOrderValue)}
            </p>
            <p className="mt-2 text-xs text-zinc-500">
              Sum of loaded recent orders
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-zinc-950 p-5 transition hover:border-red-500/30">
            <p className="text-sm text-zinc-400">Saved addresses</p>
            <p className="mt-3 text-3xl font-bold">
              {addresses.length}
            </p>
            <p className="mt-2 text-xs text-zinc-500">
              Latest three saved addresses
            </p>
          </div>
        </section>

        {/* Orders and addresses */}
        <section className="mt-8 grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          {/* Recent orders */}
          <div className="rounded-2xl border border-white/10 bg-zinc-950 p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-red-400">
                  Purchase activity
                </p>
                <h2 className="mt-2 text-xl font-bold">Recent orders</h2>
                <p className="mt-1 text-sm text-zinc-400">
                  Your latest Palmyra purchases.
                </p>
              </div>

              <Link
                href="/orders"
                className="shrink-0 text-sm font-semibold text-red-400 transition hover:text-red-300"
              >
                All orders →
              </Link>
            </div>

            {orders.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-white/15 p-7 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/5 text-xl">
                  ◇
                </div>
                <p className="mt-4 font-semibold">
                  No orders to show yet
                </p>
                <p className="mt-2 text-sm text-zinc-400">
                  Your purchases will appear here.
                </p>

                <Link
                  href="/store"
                  className="mt-5 inline-block rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold transition hover:bg-red-700"
                >
                  Explore the store
                </Link>
              </div>
            ) : (
              <div className="mt-5 divide-y divide-white/10">
                {orders.map((order) => (
                  <div
                    key={order.id}
                    className="flex flex-wrap items-center justify-between gap-4 py-4"
                  >
                    <div className="min-w-0">
                      <p className="break-all font-semibold">
                        {order.order_number || `Order #${order.id}`}
                      </p>

                      <p className="mt-1 text-xs text-zinc-500">
                        {dateLabel(order.created_at)}
                      </p>

                      <span
                        className={`mt-2 inline-flex rounded-full border px-2.5 py-1 text-xs capitalize ${statusStyle(
                          order.status
                        )}`}
                      >
                        {order.status || "Processing"}
                      </span>
                    </div>

                    <p className="font-semibold">
                      {money(order.total_amount)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Saved addresses */}
          <div className="rounded-2xl border border-white/10 bg-zinc-950 p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-red-400">
                  Delivery information
                </p>
                <h2 className="mt-2 text-xl font-bold">
                  Saved addresses
                </h2>
                <p className="mt-1 text-sm text-zinc-400">
                  Your delivery details.
                </p>
              </div>

              <Link
                href="/addresses"
                className="shrink-0 text-sm font-semibold text-red-400 transition hover:text-red-300"
              >
                Manage →
              </Link>
            </div>

            {addresses.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-white/15 p-7 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/5 text-xl">
                  ⌖
                </div>
                <p className="mt-4 font-semibold">
                  No saved addresses
                </p>
                <p className="mt-2 text-sm text-zinc-400">
                  Add an address for easier checkout.
                </p>

                <Link
                  href="/addresses"
                  className="mt-5 inline-block rounded-xl border border-white/15 px-5 py-3 text-sm font-semibold transition hover:border-red-500"
                >
                  Add address
                </Link>
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                {addresses.map((address) => (
                  <div
                    key={address.id}
                    className="rounded-xl border border-white/10 bg-black/50 p-4"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">
                        {address.full_name}
                      </p>

                      {address.is_default && (
                        <span className="rounded-full border border-green-500/20 bg-green-500/10 px-2 py-1 text-xs text-green-300">
                          Default
                        </span>
                      )}
                    </div>

                    <p className="mt-2 text-sm leading-6 text-zinc-400">
                      {address.address}, {address.city}, {address.state}{" "}
                      {address.pincode}, {address.country}
                    </p>

                    <p className="mt-2 text-xs text-zinc-500">
                      {address.phone}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Account security and quick links */}
        <section className="mt-8 rounded-2xl border border-white/10 bg-zinc-950 p-6 sm:p-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-red-400">
              Account management
            </p>
            <h2 className="mt-2 text-xl font-bold">
              Account & security
            </h2>
            <p className="mt-2 text-sm text-zinc-400">
              Manage your personal information, account protection and
              purchases.
            </p>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <Link
              href="/profile/security"
              className="group rounded-xl border border-red-500/20 bg-red-950/10 p-5 transition hover:border-red-500/50 hover:bg-red-950/20"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="font-semibold group-hover:text-red-300">
                  Account security
                </p>
                <span className="text-red-400 transition group-hover:translate-x-1">
                  →
                </span>
              </div>
              <p className="mt-2 text-sm leading-6 text-zinc-400">
                Change your password, verify your email and manage
                sign-in sessions.
              </p>
            </Link>

            <Link
              href="/addresses"
              className="group rounded-xl border border-white/10 p-5 transition hover:border-red-500/40 hover:bg-white/[0.02]"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="font-semibold group-hover:text-red-300">
                  Delivery addresses
                </p>
                <span className="text-red-400 transition group-hover:translate-x-1">
                  →
                </span>
              </div>
              <p className="mt-2 text-sm leading-6 text-zinc-400">
                Add, edit or remove your saved delivery addresses.
              </p>
            </Link>

            <Link
              href="/orders"
              className="group rounded-xl border border-white/10 p-5 transition hover:border-red-500/40 hover:bg-white/[0.02]"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="font-semibold group-hover:text-red-300">
                  Order history
                </p>
                <span className="text-red-400 transition group-hover:translate-x-1">
                  →
                </span>
              </div>
              <p className="mt-2 text-sm leading-6 text-zinc-400">
                Review your purchases and track order progress.
              </p>
            </Link>

            <button
              type="button"
              onClick={signOut}
              disabled={signingOut}
              className="rounded-xl border border-white/10 p-5 text-left transition hover:border-red-500/40 hover:bg-white/[0.02] disabled:opacity-50"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="font-semibold">
                  {signingOut ? "Signing out..." : "Sign out"}
                </p>
                <span className="text-red-400">↗</span>
              </div>
              <p className="mt-2 text-sm leading-6 text-zinc-400">
                End your current browser session.
              </p>
            </button>
          </div>
        </section>

        {/* Help and policies */}
        <section className="mt-8 rounded-2xl border border-white/10 bg-zinc-950 p-6 sm:p-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-red-400">
              Palmyra support
            </p>
            <h2 className="mt-2 text-xl font-bold">Help & policies</h2>
            <p className="mt-2 text-sm leading-6 text-zinc-400">
              Find information about your purchases, delivery, returns
              and account privacy.
            </p>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {policyLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group rounded-xl border border-white/10 bg-black/40 p-4 transition hover:border-red-500/50"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="font-semibold group-hover:text-red-300">
                    {item.title}
                  </p>
                  <span className="text-red-400 transition group-hover:translate-x-1">
                    →
                  </span>
                </div>

                <p className="mt-2 text-sm leading-6 text-zinc-400">
                  {item.description}
                </p>
              </Link>
            ))}
          </div>

          <div className="mt-5 flex flex-col gap-4 rounded-xl border border-red-500/20 bg-red-950/15 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold">Need help with an order?</p>
              <p className="mt-1 text-sm text-zinc-400">
                Contact Palmyra through our official Instagram account.
              </p>
            </div>

            <a
              href="https://www.instagram.com/palmyraofficial/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center justify-center rounded-xl border border-red-500/40 px-5 py-3 text-sm font-semibold text-red-300 transition hover:bg-red-500/10"
            >
              Contact support ↗
            </a>
          </div>
        </section>

        {/* Manual account deletion request */}
        <section className="mt-8 rounded-2xl border border-red-500/25 bg-gradient-to-br from-red-950/20 to-zinc-950 p-6 sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-red-400">
                Privacy controls
              </p>

              <h2 className="mt-2 text-xl font-bold">
                Account deletion request
              </h2>

              <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">
                You can request deletion of your Palmyra account.
                Every request is reviewed manually. Your account will
                remain active until the review process is completed.
                Some order or transaction records may need to be
                retained where legally required.
              </p>
            </div>

            <span className="inline-flex w-fit shrink-0 items-center rounded-full border border-white/10 px-3 py-1.5 text-xs text-zinc-300">
              {deletionRequest ? "Request pending" : "Manual review"}
            </span>
          </div>

          {deletionRequest ? (
            <div className="mt-5 rounded-xl border border-white/15 bg-white/[0.03] p-4">
              <p className="font-semibold text-zinc-200">
                Your request has been submitted
              </p>

              <p className="mt-2 text-sm text-zinc-300">
                Status: Pending review
              </p>

              <p className="mt-1 text-xs text-zinc-500">
                Submitted on {dateLabel(deletionRequest.requested_at)}
              </p>

              <p className="mt-3 text-xs leading-5 text-zinc-500">
                Your account remains active while your request is
                being reviewed.
              </p>
            </div>
          ) : !confirmDelete ? (
            <button
              type="button"
              onClick={() => {
                setError("");
                setNotice("");
                setConfirmDelete(true);
              }}
              className="mt-5 rounded-xl border border-red-500/40 px-5 py-3 text-sm font-semibold text-red-300 transition hover:bg-red-500/10"
            >
              Request account deletion
            </button>
          ) : (
            <div className="mt-5 rounded-xl border border-red-500/20 bg-black/40 p-5">
              <p className="font-semibold">
                Confirm account deletion request?
              </p>

              <p className="mt-2 text-sm leading-6 text-zinc-400">
                This submits a request for manual review. It does not
                delete your account immediately.
              </p>

              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={requestAccountDeletion}
                  disabled={submittingRequest}
                  className="rounded-xl bg-red-600 px-5 py-3 text-sm font-semibold transition hover:bg-red-700 disabled:opacity-50"
                >
                  {submittingRequest
                    ? "Submitting..."
                    : "Confirm request"}
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  disabled={submittingRequest}
                  className="rounded-xl border border-white/15 px-5 py-3 text-sm transition hover:bg-white/5 disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Footer */}
        <footer className="mt-12 border-t border-white/10 py-6 text-center text-xs text-zinc-500">
          <div className="mb-3 flex flex-wrap justify-center gap-x-5 gap-y-2">
            <Link href="/shipping-policy" className="hover:text-white">
              Shipping
            </Link>

            <Link href="/returns-refund" className="hover:text-white">
              Returns & Refunds
            </Link>

            <Link href="/privacy-policy" className="hover:text-white">
              Privacy
            </Link>

            <Link
              href="/terms-and-conditions"
              className="hover:text-white"
            >
              Terms
            </Link>
          </div>

          © {new Date().getFullYear()} Palmyra. All rights reserved.
        </footer>
      </div>
    </main>
  );
}
