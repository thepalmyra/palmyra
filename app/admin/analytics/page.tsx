"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type OrderItem = {
  id?: string | number;
  name?: string;
  title?: string;
  product_name?: string;
  quantity?: number | string;
  price?: number | string;
};

type Order = {
  id: string | number;
  order_number?: string | null;
  created_at?: string | null;
  items?: OrderItem[] | null;
  subtotal?: number | string | null;
  total_amount?: number | string | null;
  total?: number | string | null;
  platform_fee?: number | string | null;
  delivery_fee?: number | string | null;
  payment_status?: string | null;
  status?: string | null;
};

type AccessState =
  | "checking"
  | "signed-out"
  | "forbidden"
  | "error"
  | "ready";

type Period = "all" | "7" | "30" | "90" | "365" | "custom";

const PAGE_SIZE = 500;

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);

const numberValue = (value: unknown) => {
  const result = Number(value ?? 0);
  return Number.isFinite(result) ? result : 0;
};

const normalize = (value?: string | null) =>
  (value || "").trim().toLowerCase();

const isPaid = (order: Order) =>
  ["paid", "captured", "success", "successful"].includes(
    normalize(order.payment_status),
  );

const orderTotal = (order: Order) =>
  numberValue(order.total_amount ?? order.total ?? order.subtotal);

const productName = (item: OrderItem) =>
  item.name ||
  item.title ||
  item.product_name ||
  String(item.id || "Product");

const dateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const formatDate = (value?: string | null) => {
  if (!value) return "—";

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
};

const downloadCsv = (orders: Order[]) => {
  const headers = [
    "Order Number",
    "Date",
    "Order Status",
    "Payment Status",
    "Subtotal",
    "Platform Fee",
    "Delivery Fee",
    "Total",
  ];

  const rows = orders.map((order) => [
    order.order_number || String(order.id),
    order.created_at || "",
    order.status || "",
    order.payment_status || "",
    numberValue(order.subtotal),
    numberValue(order.platform_fee),
    numberValue(order.delivery_fee),
    orderTotal(order),
  ]);

  const escapeCell = (value: unknown) =>
    `"${String(value ?? "").replace(/"/g, '""')}"`;

  const csv = [headers, ...rows]
    .map((row) => row.map(escapeCell).join(","))
    .join("\r\n");

  const blob = new Blob(["\uFEFF" + csv], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = `palmyra-business-report-${dateKey(new Date())}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  URL.revokeObjectURL(url);
};

export default function AdminAnalyticsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [orders, setOrders] = useState<Order[]>([]);
  const [access, setAccess] = useState<AccessState>("checking");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [period, setPeriod] = useState<Period>("30");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        setOrders([]);
        setAccess("signed-out");
        return;
      }

      const allOrders: Order[] = [];
      let page = 1;
      let hasMore = true;

      while (hasMore) {
        if (page > 2000) {
          throw new Error(
            "The order history is too large to load in one request.",
          );
        }

        const response = await fetch(
          `/api/admin/orders?page=${page}&limit=${PAGE_SIZE}`,
          {
            headers: {
              Authorization: `Bearer ${session.access_token}`,
            },
            cache: "no-store",
          },
        );

        const result = await response.json().catch(() => ({}));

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
            result.error || "Unable to load business analytics.",
          );
        }

        const received = Array.isArray(result.orders)
          ? result.orders
          : Array.isArray(result)
            ? result
            : null;

        if (!received) {
          throw new Error("Unexpected response from the orders API.");
        }

        allOrders.push(...(received as Order[]));

        if (result.pagination) {
          hasMore = Boolean(result.pagination.hasMore);
        } else {
          hasMore = false;
        }

        page += 1;
      }

      setOrders(allOrders);
      setLastUpdated(new Date());
      setAccess("ready");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load business analytics.",
      );
      setAccess("error");
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void loadAnalytics();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        setOrders([]);
        setAccess("signed-out");
      } else if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED"
      ) {
        void loadAnalytics();
      }
    });

    return () => subscription.unsubscribe();
  }, [loadAnalytics, supabase]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadAnalytics();
      }
    }, 60_000);

    return () => window.clearInterval(interval);
  }, [loadAnalytics]);

  const filteredOrders = useMemo(() => {
    const now = new Date();

    if (period === "all") return orders;

    let from: Date;
    let to = new Date(now);

    if (period === "custom") {
      if (!startDate || !endDate) return [];

      from = new Date(`${startDate}T00:00:00`);
      to = new Date(`${endDate}T23:59:59.999`);

      if (
        !Number.isFinite(from.getTime()) ||
        !Number.isFinite(to.getTime()) ||
        from > to
      ) {
        return [];
      }
    } else {
      from = new Date(now);
      from.setDate(from.getDate() - Number(period) + 1);
      from.setHours(0, 0, 0, 0);
    }

    return orders.filter((order) => {
      if (!order.created_at) return false;

      const date = new Date(order.created_at);

      return (
        Number.isFinite(date.getTime()) &&
        date >= from &&
        date <= to
      );
    });
  }, [orders, period, startDate, endDate]);

  const analytics = useMemo(() => {
    const paidOrders = filteredOrders.filter(isPaid);

    const pending = filteredOrders.filter(
      (order) => normalize(order.status) === "pending",
    );

    const processing = filteredOrders.filter(
      (order) => normalize(order.status) === "processing",
    );

    const shipped = filteredOrders.filter(
      (order) => normalize(order.status) === "shipped",
    );

    const delivered = filteredOrders.filter(
      (order) => normalize(order.status) === "delivered",
    );

    const cancelled = filteredOrders.filter((order) =>
      ["cancelled", "canceled"].includes(normalize(order.status)),
    );

    const paymentStatuses = new Map<string, number>();

    for (const order of filteredOrders) {
      const status = normalize(order.payment_status) || "unknown";

      paymentStatuses.set(
        status,
        (paymentStatuses.get(status) || 0) + 1,
      );
    }

    const productMap = new Map<
      string,
      { quantity: number; sales: number }
    >();

    for (const order of paidOrders) {
      if (!Array.isArray(order.items)) continue;

      for (const item of order.items) {
        const name = productName(item);
        const quantity = Math.max(
          0,
          numberValue(item.quantity || 1),
        );
        const price = numberValue(item.price);

        const current = productMap.get(name) || {
          quantity: 0,
          sales: 0,
        };

        current.quantity += quantity;
        current.sales += price * quantity;

        productMap.set(name, current);
      }
    }

    const products = Array.from(productMap.entries())
      .map(([name, values]) => ({
        name,
        quantity: values.quantity,
        sales: values.sales,
      }))
      .sort((a, b) => b.quantity - a.quantity);

    const revenue = paidOrders.reduce(
      (sum, order) => sum + orderTotal(order),
      0,
    );

    const platformFees = paidOrders.reduce(
      (sum, order) => sum + numberValue(order.platform_fee),
      0,
    );

    const deliveryFees = paidOrders.reduce(
      (sum, order) => sum + numberValue(order.delivery_fee),
      0,
    );

    const totalOrders = filteredOrders.length;
    const paymentSuccessRate =
      totalOrders > 0 ? (paidOrders.length / totalOrders) * 100 : 0;

    const cancellationRate =
      totalOrders > 0 ? (cancelled.length / totalOrders) * 100 : 0;

    const dispatchedOrders = shipped.length + delivered.length;

    const deliveryCompletionRate =
      dispatchedOrders > 0
        ? (delivered.length / dispatchedOrders) * 100
        : 0;

    return {
      total: totalOrders,
      paid: paidOrders.length,
      unpaid: totalOrders - paidOrders.length,
      pending: pending.length,
      processing: processing.length,
      shipped: shipped.length,
      delivered: delivered.length,
      cancelled: cancelled.length,
      revenue,
      platformFees,
      deliveryFees,
      averageOrderValue:
        paidOrders.length > 0 ? revenue / paidOrders.length : 0,
      paymentSuccessRate,
      cancellationRate,
      deliveryCompletionRate,
      products,
      paymentStatuses: Array.from(paymentStatuses.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count),
    };
  }, [filteredOrders]);

  const trend = useMemo(() => {
    const paidOrders = filteredOrders.filter(isPaid);
    const buckets = new Map<string, { revenue: number; orders: number }>();

    const useDaily =
      period === "7" ||
      period === "30" ||
      (period === "custom" &&
        startDate &&
        endDate &&
        (new Date(endDate).getTime() -
          new Date(startDate).getTime()) /
          86_400_000 <=
          90);

    for (const order of paidOrders) {
      if (!order.created_at) continue;

      const date = new Date(order.created_at);
      if (!Number.isFinite(date.getTime())) continue;

      const key = useDaily
        ? dateKey(date)
        : `${date.getFullYear()}-${String(
            date.getMonth() + 1,
          ).padStart(2, "0")}`;

      const current = buckets.get(key) || {
        revenue: 0,
        orders: 0,
      };

      current.revenue += orderTotal(order);
      current.orders += 1;
      buckets.set(key, current);
    }

    return Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, values]) => ({
        key,
        label: useDaily
          ? new Date(`${key}T00:00:00`).toLocaleDateString("en-IN", {
              day: "numeric",
              month: "short",
            })
          : new Date(`${key}-01T00:00:00`).toLocaleDateString(
              "en-IN",
              { month: "short", year: "2-digit" },
            ),
        ...values,
      }));
  }, [filteredOrders, period, startDate, endDate]);

  const maxRevenue = Math.max(
    1,
    ...trend.map((item) => item.revenue),
  );

  const maxProductQuantity = Math.max(
    1,
    ...analytics.products.map((item) => item.quantity),
  );

  const topProduct = analytics.products[0];

  const exportReport = () => {
    downloadCsv(filteredOrders);
  };

  if (access !== "ready") {
    const signedOut = access === "signed-out";
    const forbidden = access === "forbidden";
    const checking = access === "checking";

    return (
      <main className="auth-screen">
        <div className="auth-card">
          <Link href="/" className="brand">
            PALMYRA<span>.</span>
          </Link>

          <div className="caption">BUSINESS INTELLIGENCE</div>

          {checking ? (
            <>
              <div className="loader" />
              <h1>Verifying access</h1>
              <p>Checking your administrator session.</p>
            </>
          ) : signedOut ? (
            <>
              <h1>Sign-in required</h1>
              <p>Sign in with your administrator account.</p>
              <Link
                href="/login?next=/admin/analytics"
                className="button primary"
              >
                Sign in
              </Link>
            </>
          ) : forbidden ? (
            <>
              <h1>Administrator access only</h1>
              <p>Your account is not authorized to view analytics.</p>
              <Link
                href="/login?next=/admin/analytics"
                className="button primary"
              >
                Return to sign in
              </Link>
            </>
          ) : (
            <>
              <h1>Unable to load analytics</h1>
              <p>{error || "Something went wrong."}</p>
              <button
                className="button primary"
                onClick={() => void loadAnalytics()}
                disabled={loading}
              >
                Try again
              </button>
            </>
          )}

          <Link href="/admin" className="back-link">
            ← Back to orders dashboard
          </Link>
        </div>

        <style jsx>{`
          .auth-screen {
            min-height: 100vh;
            display: grid;
            place-items: center;
            padding: 24px;
            background: #090909;
            color: #fff;
            font-family: Arial, sans-serif;
          }
          .auth-card {
            width: 100%;
            max-width: 420px;
            padding: 36px;
            border: 1px solid #292929;
            border-radius: 18px;
            background: #121212;
            text-align: center;
          }
          .brand {
            color: #fff;
            font-size: 29px;
            font-weight: 900;
            letter-spacing: 3px;
            text-decoration: none;
          }
          .brand span {
            color: #ed2638;
          }
          .caption {
            margin: 10px 0 30px;
            color: #888;
            font-size: 10px;
            letter-spacing: 2px;
          }
          h1 {
            font-size: 25px;
          }
          p {
            color: #aaa;
            font-size: 14px;
            line-height: 1.7;
          }
          .button {
            display: inline-flex;
            justify-content: center;
            margin-top: 18px;
            padding: 13px 20px;
            border: 0;
            border-radius: 9px;
            color: #fff;
            font-weight: 700;
            text-decoration: none;
            cursor: pointer;
          }
          .primary {
            background: #e11d2e;
          }
          .back-link {
            display: block;
            margin-top: 28px;
            color: #aaa;
            font-size: 13px;
            text-decoration: none;
          }
          .loader {
            width: 30px;
            height: 30px;
            margin: 0 auto 20px;
            border: 3px solid #333;
            border-top-color: #e11d2e;
            border-radius: 50%;
            animation: spin 0.8s linear infinite;
          }
          @keyframes spin {
            to {
              transform: rotate(360deg);
            }
          }
        `}</style>
      </main>
    );
  }

  return (
    <main className="page">
      <style jsx>{`
        .page {
          min-height: 100vh;
          padding: 30px;
          background: #090909;
          color: #f5f5f5;
          font-family: Arial, Helvetica, sans-serif;
        }
        .container {
          max-width: 1500px;
          margin: 0 auto;
        }
        .topbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 18px;
          margin-bottom: 25px;
        }
        .brand {
          font-size: 26px;
          font-weight: 900;
          letter-spacing: 2px;
        }
        .brand span {
          color: #ed2638;
        }
        .subtitle {
          margin-top: 7px;
          color: #888;
          font-size: 12px;
        }
        .actions {
          display: flex;
          flex-wrap: wrap;
          gap: 9px;
        }
        .button {
          display: inline-flex;
          min-height: 41px;
          align-items: center;
          justify-content: center;
          padding: 10px 15px;
          border: 1px solid #333;
          border-radius: 9px;
          background: #171717;
          color: #fff;
          font-size: 12px;
          font-weight: 700;
          text-decoration: none;
          cursor: pointer;
        }
        .button:disabled {
          cursor: not-allowed;
          opacity: 0.55;
        }
        .primary {
          border-color: #e11d2e;
          background: #e11d2e;
        }
        .navigation {
          display: flex;
          flex-wrap: wrap;
          gap: 9px;
          margin-bottom: 30px;
          padding: 11px;
          border: 1px solid #292929;
          border-radius: 12px;
          background: #111;
        }
        .nav-link {
          padding: 10px 15px;
          border: 1px solid #333;
          border-radius: 8px;
          color: #ccc;
          font-size: 12px;
          font-weight: 700;
          text-decoration: none;
        }
        .active {
          border-color: #e11d2e;
          background: #291114;
          color: #fff;
        }
        .heading {
          display: flex;
          justify-content: space-between;
          align-items: flex-end;
          gap: 20px;
          margin-bottom: 22px;
        }
        .eyebrow {
          margin-bottom: 9px;
          color: #ed5260;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 2px;
          text-transform: uppercase;
        }
        .heading h1 {
          margin: 0;
          font-size: clamp(27px, 4vw, 38px);
          letter-spacing: -1.2px;
        }
        .heading p {
          max-width: 650px;
          color: #929292;
          font-size: 13px;
          line-height: 1.7;
        }
        .updated {
          color: #888;
          font-size: 11px;
          white-space: nowrap;
        }
        .toolbar {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 11px;
          margin-bottom: 19px;
          padding: 14px;
          border: 1px solid #292929;
          border-radius: 12px;
          background: #111;
        }
        .toolbar label {
          color: #999;
          font-size: 11px;
          font-weight: 700;
        }
        select,
        input {
          min-height: 39px;
          padding: 9px 11px;
          border: 1px solid #383838;
          border-radius: 8px;
          outline: none;
          background: #171717;
          color: #fff;
          font: inherit;
          font-size: 12px;
        }
        select:focus,
        input:focus {
          border-color: #e11d2e;
        }
        .date-fields {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px;
        }
        .toolbar-spacer {
          flex: 1;
        }
        .data-count {
          color: #888;
          font-size: 11px;
        }
        .error {
          margin: 15px 0;
          padding: 13px;
          border: 1px solid #71313a;
          border-radius: 9px;
          background: #241114;
          color: #ffb8bf;
          font-size: 12px;
          line-height: 1.6;
        }
        .metrics {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 13px;
        }
        .metric {
          position: relative;
          min-width: 0;
          overflow: hidden;
          padding: 19px;
          border: 1px solid #292929;
          border-radius: 13px;
          background: linear-gradient(145deg, #151515, #101010);
        }
        .metric:after {
          position: absolute;
          top: 0;
          left: 0;
          width: 3px;
          height: 100%;
          background: #e11d2e;
          content: "";
          opacity: 0.85;
        }
        .metric-label {
          color: #999;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1px;
          text-transform: uppercase;
        }
        .metric-value {
          margin-top: 12px;
          font-size: clamp(22px, 2.7vw, 31px);
          font-weight: 800;
          overflow-wrap: anywhere;
        }
        .metric-note {
          margin-top: 7px;
          color: #858585;
          font-size: 11px;
          line-height: 1.5;
        }
        .section-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.5fr) minmax(280px, 0.8fr);
          gap: 15px;
          margin-top: 16px;
        }
        .panel {
          min-width: 0;
          padding: 21px;
          border: 1px solid #292929;
          border-radius: 13px;
          background: #111;
        }
        .panel + .panel {
          margin-top: 16px;
        }
        .section-grid .panel + .panel {
          margin-top: 0;
        }
        .panel-heading {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 12px;
          margin-bottom: 17px;
        }
        .panel h2 {
          margin: 0;
          font-size: 16px;
        }
        .panel-description {
          margin-top: 6px;
          color: #888;
          font-size: 11px;
          line-height: 1.5;
        }
        .chart {
          display: flex;
          min-height: 220px;
          align-items: flex-end;
          gap: 7px;
          padding: 20px 2px 0;
          overflow-x: auto;
        }
        .chart-column {
          display: flex;
          min-width: 25px;
          flex: 1;
          flex-direction: column;
          align-items: center;
          justify-content: flex-end;
          gap: 8px;
          height: 190px;
        }
        .chart-value {
          color: #aaa;
          font-size: 9px;
          white-space: nowrap;
        }
        .chart-bar {
          width: min(100%, 35px);
          min-height: 3px;
          border-radius: 5px 5px 2px 2px;
          background: linear-gradient(180deg, #f04b59, #b81425);
        }
        .chart-label {
          color: #888;
          font-size: 9px;
          white-space: nowrap;
        }
        .chart-empty {
          display: grid;
          width: 100%;
          min-height: 180px;
          place-items: center;
          color: #888;
          font-size: 12px;
        }
        .status-list {
          display: grid;
          gap: 13px;
        }
        .status-row {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          color: #bbb;
          font-size: 12px;
        }
        .status-row strong {
          color: #fff;
        }
        .progress {
          height: 7px;
          margin-top: 7px;
          overflow: hidden;
          border-radius: 10px;
          background: #2b2b2b;
        }
        .progress-fill {
          height: 100%;
          border-radius: 10px;
          background: #e11d2e;
        }
        .insight {
          margin-top: 15px;
          padding: 14px;
          border: 1px solid #343434;
          border-radius: 10px;
          background: #171717;
          color: #bbb;
          font-size: 12px;
          line-height: 1.7;
        }
        .insight strong {
          color: #fff;
        }
        .table-wrap {
          overflow-x: auto;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
        }
        th {
          padding: 12px;
          border-bottom: 1px solid #303030;
          color: #888;
          font-size: 9px;
          letter-spacing: 0.8px;
          text-transform: uppercase;
          white-space: nowrap;
        }
        td {
          padding: 13px 12px;
          border-bottom: 1px solid #252525;
          color: #ccc;
          font-size: 12px;
          white-space: nowrap;
        }
        .product-name {
          color: #fff;
          font-weight: 700;
        }
        .rank {
          display: inline-grid;
          width: 25px;
          height: 25px;
          place-items: center;
          border-radius: 7px;
          background: #292929;
          color: #fff;
          font-size: 10px;
          font-weight: 800;
        }
        .muted {
          color: #888;
        }
        .bar-track {
          width: 120px;
          max-width: 100%;
          height: 6px;
          overflow: hidden;
          border-radius: 10px;
          background: #303030;
        }
        .bar {
          height: 100%;
          border-radius: 10px;
          background: #e11d2e;
        }
        .status-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
        }
        .status-card {
          padding: 14px;
          border: 1px solid #292929;
          border-radius: 9px;
          background: #151515;
        }
        .status-card span {
          display: block;
          color: #999;
          font-size: 10px;
        }
        .status-card strong {
          display: block;
          margin-top: 8px;
          font-size: 22px;
        }
        .fee-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px;
        }
        .fee-card {
          padding: 15px;
          border: 1px solid #292929;
          border-radius: 9px;
          background: #151515;
        }
        .fee-card span {
          display: block;
          color: #999;
          font-size: 10px;
        }
        .fee-card strong {
          display: block;
          margin-top: 9px;
          font-size: 19px;
        }
        .notice {
          margin-top: 16px;
          padding: 14px;
          border: 1px solid #71313a;
          border-radius: 10px;
          background: #1d1113;
          color: #e4b8bd;
          font-size: 11px;
          line-height: 1.7;
        }
        .notice strong {
          color: #fff;
        }
        .empty {
          padding: 24px;
          color: #888;
          text-align: center;
        }
        @media (max-width: 1050px) {
          .metrics {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .section-grid {
            grid-template-columns: 1fr;
          }
        }
        @media (max-width: 650px) {
          .page {
            padding: 17px 12px;
          }
          .topbar {
            align-items: flex-start;
            flex-direction: column;
          }
          .actions {
            width: 100%;
          }
          .actions .button {
            flex: 1;
          }
          .heading {
            align-items: flex-start;
            flex-direction: column;
          }
          .toolbar {
            align-items: stretch;
            flex-direction: column;
          }
          .toolbar-spacer {
            display: none;
          }
          .date-fields {
            display: grid;
            grid-template-columns: 1fr 1fr;
          }
          .date-fields input {
            width: 100%;
            box-sizing: border-box;
          }
          .toolbar select {
            width: 100%;
          }
          .metrics {
            gap: 9px;
          }
          .metric {
            padding: 14px;
          }
          .metric-value {
            font-size: 22px;
          }
          .panel {
            padding: 15px;
          }
          .status-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        @media (max-width: 360px) {
          .metrics,
          .status-grid,
          .fee-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      <div className="container">
        <header className="topbar">
          <div>
            <div className="brand">
              PALMYRA<span>.</span>
            </div>
            <div className="subtitle">
              Business intelligence and performance
            </div>
          </div>

          <div className="actions">
            <Link href="/" className="button">
              View website
            </Link>

            <button
              className="button"
              onClick={exportReport}
              disabled={filteredOrders.length === 0}
            >
              Export CSV
            </button>

            <button
              className="button primary"
              onClick={() => void loadAnalytics()}
              disabled={loading}
            >
              {loading ? "Refreshing..." : "↻ Refresh"}
            </button>
          </div>
        </header>

        <nav className="navigation">
          <Link href="/admin" className="nav-link">
            Orders
          </Link>
          <Link href="/admin/analytics" className="nav-link active">
            Analytics
          </Link>
          <Link href="/admin/videos" className="nav-link">
            Video management
          </Link>
        </nav>

        <section className="heading">
          <div>
            <div className="eyebrow">Palmyra performance centre</div>
            <h1>Business analytics</h1>
            <p>
              Monitor sales, revenue, payments, fulfilment and product
              performance from your order history.
            </p>
          </div>

          <div className="updated">
            {lastUpdated
              ? `Last updated ${lastUpdated.toLocaleTimeString("en-IN")}`
              : "Waiting for data"}
          </div>
        </section>

        <section className="toolbar">
          <label htmlFor="period">REPORT PERIOD</label>

          <select
            id="period"
            value={period}
            onChange={(event) =>
              setPeriod(event.target.value as Period)
            }
          >
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="365">Last 365 days</option>
            <option value="all">All time</option>
            <option value="custom">Custom dates</option>
          </select>

          {period === "custom" && (
            <div className="date-fields">
              <input
                type="date"
                aria-label="Start date"
                value={startDate}
                max={endDate || undefined}
                onChange={(event) => setStartDate(event.target.value)}
              />
              <input
                type="date"
                aria-label="End date"
                value={endDate}
                min={startDate || undefined}
                onChange={(event) => setEndDate(event.target.value)}
              />
            </div>
          )}

          <div className="toolbar-spacer" />

          <span className="data-count">
            {filteredOrders.length.toLocaleString("en-IN")} orders shown
            · {orders.length.toLocaleString("en-IN")} total loaded
          </span>
        </section>

        {error && <div className="error">{error}</div>}

        <section className="metrics">
          <div className="metric">
            <div className="metric-label">Paid revenue</div>
            <div className="metric-value">
              {money(analytics.revenue)}
            </div>
            <div className="metric-note">
              Revenue from orders marked as paid
            </div>
          </div>

          <div className="metric">
            <div className="metric-label">Total orders</div>
            <div className="metric-value">
              {analytics.total.toLocaleString("en-IN")}
            </div>
            <div className="metric-note">
              All orders in selected period
            </div>
          </div>

          <div className="metric">
            <div className="metric-label">Paid orders</div>
            <div className="metric-value">{analytics.paid}</div>
            <div className="metric-note">
              Successfully paid orders
            </div>
          </div>

          <div className="metric">
            <div className="metric-label">Average order value</div>
            <div className="metric-value">
              {money(analytics.averageOrderValue)}
            </div>
            <div className="metric-note">
              Paid revenue divided by paid orders
            </div>
          </div>

          <div className="metric">
            <div className="metric-label">Payment success</div>
            <div className="metric-value">
              {analytics.paymentSuccessRate.toFixed(1)}%
            </div>
            <div className="metric-note">
              Paid orders as a share of all orders
            </div>
          </div>

          <div className="metric">
            <div className="metric-label">Cancellation rate</div>
            <div className="metric-value">
              {analytics.cancellationRate.toFixed(1)}%
            </div>
            <div className="metric-note">
              Cancelled orders as a share of all orders
            </div>
          </div>

          <div className="metric">
            <div className="metric-label">Products sold</div>
            <div className="metric-value">
              {analytics.products
                .reduce((sum, item) => sum + item.quantity, 0)
                .toLocaleString("en-IN")}
            </div>
            <div className="metric-note">
              Units in paid order item records
            </div>
          </div>

          <div className="metric">
            <div className="metric-label">Delivery completion</div>
            <div className="metric-value">
              {analytics.deliveryCompletionRate.toFixed(1)}%
            </div>
            <div className="metric-note">
              Delivered orders among shipped and delivered orders
            </div>
          </div>
        </section>

        <div className="section-grid">
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>Revenue trend</h2>
                <div className="panel-description">
                  Paid order revenue over the selected period
                </div>
              </div>
            </div>

            {trend.length === 0 ? (
              <div className="chart-empty">
                No paid sales data for this period.
              </div>
            ) : (
              <div className="chart">
                {trend.map((item) => {
                  const height = Math.max(
                    3,
                    (item.revenue / maxRevenue) * 145,
                  );

                  return (
                    <div className="chart-column" key={item.key}>
                      <div className="chart-value">
                        {money(item.revenue)}
                      </div>
                      <div
                        className="chart-bar"
                        style={{ height: `${height}px` }}
                        title={`${item.label}: ${money(item.revenue)}`}
                      />
                      <div className="chart-label">{item.label}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>Order fulfilment</h2>
                <div className="panel-description">
                  Current order status distribution
                </div>
              </div>
            </div>

            <div className="status-list">
              {[
                ["Pending", analytics.pending],
                ["Processing", analytics.processing],
                ["Shipped", analytics.shipped],
                ["Delivered", analytics.delivered],
                ["Cancelled", analytics.cancelled],
              ].map(([label, value]) => {
                const count = Number(value);
                const width =
                  analytics.total > 0
                    ? (count / analytics.total) * 100
                    : 0;

                return (
                  <div key={label}>
                    <div className="status-row">
                      <span>{label}</span>
                      <strong>{count}</strong>
                    </div>
                    <div className="progress">
                      <div
                        className="progress-fill"
                        style={{ width: `${width}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="insight">
              <strong>Top product:</strong>{" "}
              {topProduct
                ? `${topProduct.name} — ${topProduct.quantity} units sold`
                : "No paid product sales recorded in this period."}
            </div>
          </section>
        </div>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Product performance</h2>
              <div className="panel-description">
                Ranked by units sold in paid orders
              </div>
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Product</th>
                  <th>Units sold</th>
                  <th>Item sales</th>
                  <th>Sales volume</th>
                </tr>
              </thead>

              <tbody>
                {analytics.products.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="empty">
                      No product item data is available for paid orders.
                    </td>
                  </tr>
                ) : (
                  analytics.products.map((product, index) => {
                    const width =
                      (product.quantity / maxProductQuantity) * 100;

                    return (
                      <tr key={product.name}>
                        <td>
                          <span className="rank">{index + 1}</span>
                        </td>
                        <td className="product-name">{product.name}</td>
                        <td>{product.quantity}</td>
                        <td>{money(product.sales)}</td>
                        <td>
                          <div className="bar-track">
                            <div
                              className="bar"
                              style={{ width: `${width}%` }}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <div className="section-grid">
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>Payment analysis</h2>
                <div className="panel-description">
                  Payment statuses returned by your orders table
                </div>
              </div>
            </div>

            <div className="status-grid">
              {analytics.paymentStatuses.length === 0 ? (
                <div className="empty">No payment records available.</div>
              ) : (
                analytics.paymentStatuses.map((item) => (
                  <div className="status-card" key={item.name}>
                    <span>{item.name.replace(/_/g, " ")}</span>
                    <strong>{item.count}</strong>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>Fee overview</h2>
                <div className="panel-description">
                  Fee values stored on paid orders
                </div>
              </div>
            </div>

            <div className="fee-grid">
              <div className="fee-card">
                <span>Platform fees</span>
                <strong>{money(analytics.platformFees)}</strong>
              </div>

              <div className="fee-card">
                <span>Delivery fees</span>
                <strong>{money(analytics.deliveryFees)}</strong>
              </div>
            </div>
          </section>
        </div>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Business activity summary</h2>
              <div className="panel-description">
                Selected reporting period
              </div>
            </div>
          </div>

          <div className="status-grid">
            <div className="status-card">
              <span>Total orders</span>
              <strong>{analytics.total}</strong>
            </div>
            <div className="status-card">
              <span>Payment not confirmed</span>
              <strong>{analytics.unpaid}</strong>
            </div>
            <div className="status-card">
              <span>Delivered</span>
              <strong>{analytics.delivered}</strong>
            </div>
            <div className="status-card">
              <span>Processing</span>
              <strong>{analytics.processing}</strong>
            </div>
            <div className="status-card">
              <span>Shipped</span>
              <strong>{analytics.shipped}</strong>
            </div>
            <div className="status-card">
              <span>Cancelled</span>
              <strong>{analytics.cancelled}</strong>
            </div>
          </div>
        </section>

        <div className="notice">
          <strong>Financial accuracy notice:</strong> Revenue and fee
          summaries are calculated from the fields currently returned by
          your orders table. Product item sales use the saved item prices
          and quantities in paid orders. These figures are not a complete
          profit-and-loss statement. Product costs, Qikink fulfilment
          charges, payment gateway charges, refunds, discounts and other
          business expenses are not yet included because their verified
          records have not been connected. Do not treat revenue minus the
          displayed fees as net profit.
        </div>
      </div>
    </main>
  );
}