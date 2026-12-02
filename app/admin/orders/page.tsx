
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type OrderItem = {
  id?: string | number;
  name?: string;
  title?: string;
  product_name?: string;
  quantity?: number;
  price?: number | string;
  color?: string;
  size?: string;
};

type Order = {
  id: string | number;
  order_number?: string | null;
  created_at?: string | null;
  customer_name?: string | null;
  full_name?: string | null;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  postal_code?: string | null;
  country?: string | null;
  items?: OrderItem[] | null;
  subtotal?: number | string | null;
  platform_fee?: number | string | null;
  delivery_fee?: number | string | null;
  total_amount?: number | string | null;
  total?: number | string | null;
  payment_status?: string | null;
  status?: string | null;
  razorpay_payment_id?: string | null;
  razorpay_order_id?: string | null;
  tracking_id?: string | null;
  tracking_link?: string | null;
};

type OrderStatus =
  | "pending"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled";

type AccessState =
  | "checking"
  | "signed-out"
  | "forbidden"
  | "error"
  | "ready";

const STATUS_OPTIONS: OrderStatus[] = [
  "pending",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
];

const money = (value: unknown) => {
  const amount = Number(value ?? 0);

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
};

const formatDate = (value?: string | null) => {
  if (!value) return "Date unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

const normalizeStatus = (status?: string | null) =>
  (status || "pending").toLowerCase();

const statusClass = (status?: string | null) => {
  switch (normalizeStatus(status)) {
    case "paid":
    case "delivered":
    case "captured":
    case "success":
    case "successful":
      return "status-green";
    case "processing":
      return "status-blue";
    case "shipped":
      return "status-purple";
    case "failed":
    case "cancelled":
    case "canceled":
      return "status-red";
    default:
      return "status-pending";
  }
};

const getCustomerName = (order: Order) =>
  order.customer_name ||
  order.full_name ||
  order.name ||
  "Customer";

const getOrderNumber = (order: Order) =>
  order.order_number || String(order.id);

const getTotal = (order: Order) =>
  Number(order.total_amount ?? order.total ?? 0);

const isPaid = (order: Order) =>
  ["paid", "captured", "success", "successful"].includes(
    normalizeStatus(order.payment_status),
  );

const safeTrackingUrl = (value?: string | null) => {
  if (!value?.trim()) return null;

  try {
    const url = new URL(value.trim());

    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
};

export default function AdminOrdersPage() {
  const supabase = useMemo(() => createClient(), []);

  const [orders, setOrders] = useState<Order[]>([]);
  const [access, setAccess] = useState<AccessState>("checking");
  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [savingTracking, setSavingTracking] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  const accessRef = useRef<AccessState>("checking");

  useEffect(() => {
    accessRef.current = access;
  }, [access]);

  const loadOrders = useCallback(async () => {
    if (accessRef.current !== "ready") {
      setAccess("checking");
    }

    setLoading(true);
    setError("");
    setNotice("");

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        setAccess("signed-out");
        setOrders([]);
        setSelectedOrder(null);
        return;
      }

      const response = await fetch("/api/admin/orders", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        cache: "no-store",
      });

      const result = await response.json().catch(() => ({}));

      if (response.status === 401) {
        setAccess("signed-out");
        setOrders([]);
        setSelectedOrder(null);
        return;
      }

      if (response.status === 403) {
        setAccess("forbidden");
        setOrders([]);
        setSelectedOrder(null);
        return;
      }

      if (!response.ok) {
        throw new Error(
          result.error ||
            `Unable to load orders. Server returned ${response.status}.`,
        );
      }

      const receivedOrders = Array.isArray(result)
        ? result
        : Array.isArray(result.orders)
          ? result.orders
          : null;

      if (!receivedOrders) {
        throw new Error("The orders API returned an unexpected response.");
      }

      const nextOrders = receivedOrders as Order[];

      setOrders(nextOrders);
      setAccess("ready");

      setSelectedOrder((current) => {
        if (!current) return null;

        return (
          nextOrders.find(
            (order) => String(order.id) === String(current.id),
          ) || null
        );
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to connect to the orders API.",
      );

      if (accessRef.current !== "ready") {
        setAccess("error");
      }
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void loadOrders();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        setOrders([]);
        setSelectedOrder(null);
        setAccess("signed-out");
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, [loadOrders, supabase]);

  const filteredOrders = useMemo(() => {
    const term = search.trim().toLowerCase();

    return orders.filter((order) => {
      const status = normalizeStatus(order.status);
      const paid = isPaid(order);

      const matchesFilter =
        filter === "all" ||
        (filter === "paid" && paid) ||
        (filter === "unpaid" && !paid) ||
        status === filter;

      const searchableText = [
        getOrderNumber(order),
        String(order.id),
        getCustomerName(order),
        order.email,
        order.phone,
        order.razorpay_payment_id,
        order.tracking_id,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return matchesFilter && (!term || searchableText.includes(term));
    });
  }, [orders, search, filter]);

  const metrics = useMemo(() => {
    const paidOrders = orders.filter(isPaid);

    return {
      total: orders.length,
      paid: paidOrders.length,
      pending: orders.filter(
        (order) => normalizeStatus(order.status) === "pending",
      ).length,
      revenue: paidOrders.reduce(
        (sum, order) => sum + getTotal(order),
        0,
      ),
    };
  }, [orders]);

  const updateStatus = async (
    order: Order,
    newStatus: OrderStatus,
  ) => {
    if (normalizeStatus(order.status) === newStatus) return;

    setUpdatingId(String(order.id));
    setError("");
    setNotice("");

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        setAccess("signed-out");
        setOrders([]);
        setSelectedOrder(null);
        return;
      }

      const response = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: order.id,
          status: newStatus,
        }),
        cache: "no-store",
      });

      const result = await response.json().catch(() => ({}));

      if (response.status === 401) {
        setAccess("signed-out");
        setOrders([]);
        setSelectedOrder(null);
        return;
      }

      if (response.status === 403) {
        setAccess("forbidden");
        setOrders([]);
        setSelectedOrder(null);
        return;
      }

      if (!response.ok) {
        throw new Error(
          result.error || `Unable to update order (${response.status}).`,
        );
      }

      const updatedOrder: Order = {
        ...order,
        ...(result.order || {}),
        status: result.order?.status || newStatus,
      };

      setOrders((current) =>
        current.map((item) =>
          String(item.id) === String(order.id)
            ? { ...item, ...updatedOrder }
            : item,
        ),
      );

      setSelectedOrder((current) =>
        current && String(current.id) === String(order.id)
          ? { ...current, ...updatedOrder }
          : current,
      );

      setNotice(`Order ${getOrderNumber(order)} updated successfully.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update order.",
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const saveTracking = async () => {
    if (!selectedOrder) return;

    const trackingId = selectedOrder.tracking_id?.trim() || "";
    const trackingLink = selectedOrder.tracking_link?.trim() || "";

    if (trackingLink && !safeTrackingUrl(trackingLink)) {
      setError(
        "Enter a valid tracking link beginning with http:// or https://.",
      );
      return;
    }

    setSavingTracking(true);
    setError("");
    setNotice("");

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        setAccess("signed-out");
        setOrders([]);
        setSelectedOrder(null);
        return;
      }

      const response = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: selectedOrder.id,
          tracking_id: trackingId,
          tracking_link: trackingLink,
        }),
        cache: "no-store",
      });

      const result = await response.json().catch(() => ({}));

      if (response.status === 401) {
        setAccess("signed-out");
        setOrders([]);
        setSelectedOrder(null);
        return;
      }

      if (response.status === 403) {
        setAccess("forbidden");
        setOrders([]);
        setSelectedOrder(null);
        return;
      }

      if (!response.ok) {
        throw new Error(
          result.error ||
            `Unable to save tracking details (${response.status}).`,
        );
      }

      const returnedOrder = result.order || result;

      const updatedOrder: Order = {
        ...selectedOrder,
        tracking_id: returnedOrder.tracking_id ?? trackingId,
        tracking_link: returnedOrder.tracking_link ?? trackingLink,
      };

      setSelectedOrder(updatedOrder);

      setOrders((current) =>
        current.map((order) =>
          String(order.id) === String(selectedOrder.id)
            ? { ...order, ...updatedOrder }
            : order,
        ),
      );

      setNotice("Tracking details saved successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save tracking details.",
      );
    } finally {
      setSavingTracking(false);
    }
  };

  const copyShippingDetails = async (order: Order) => {
    const details = [
      `Order: ${getOrderNumber(order)}`,
      `Customer: ${getCustomerName(order)}`,
      `Phone: ${order.phone || "Not provided"}`,
      `Email: ${order.email || "Not provided"}`,
      `Address: ${order.address || "Not provided"}`,
      `City: ${order.city || ""}`,
      `State: ${order.state || ""}`,
      `PIN code: ${order.pincode || order.postal_code || ""}`,
      `Country: ${order.country || ""}`,
      `Tracking ID: ${order.tracking_id || "Not added"}`,
      `Tracking Link: ${order.tracking_link || "Not added"}`,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(details);
      setNotice("Shipping details copied.");
      setError("");
    } catch {
      setError("Unable to copy details. Please copy them manually.");
    }
  };

  const closeDrawer = () => setSelectedOrder(null);

  if (access !== "ready") {
    const signedOut = access === "signed-out";
    const forbidden = access === "forbidden";
    const checking = access === "checking";

    return (
      <div className="admin-auth-screen">
        <div className="admin-auth-card">
          <Link href="/" className="admin-auth-brand">
            PALMYRA<span>.</span>
          </Link>

          <div className="admin-auth-caption">STORE ADMINISTRATION</div>

          {checking ? (
            <>
              <div className="admin-loader" />
              <h1>Verifying access</h1>
              <p>
                Please wait while we securely verify your administrator
                access.
              </p>
            </>
          ) : signedOut ? (
            <>
              <div className="admin-auth-icon">↗</div>
              <h1>Sign-in required</h1>
              <p>
                Sign in to continue to your Palmyra store dashboard. You
                must use the administrator account to access customer
                orders.
              </p>
              <Link
                href="/login?next=/admin/orders"
                className="admin-auth-button"
              >
                Go to sign in <span>→</span>
              </Link>
            </>
          ) : forbidden ? (
            <>
              <div className="admin-auth-icon">!</div>
              <h1>Administrator access only</h1>
              <p>
                Your account is signed in, but it is not authorized to
                manage store orders. Sign in with the configured
                administrator account.
              </p>
              <Link
                href="/login?next=/admin/orders"
                className="admin-auth-button"
              >
                Return to sign in <span>→</span>
              </Link>
            </>
          ) : (
            <>
              <div className="admin-auth-icon">!</div>
              <h1>Unable to verify access</h1>
              <p>{error || "Something went wrong. Please try again."}</p>
              <button
                type="button"
                className="admin-auth-button"
                onClick={() => void loadOrders()}
                disabled={loading}
              >
                {loading ? "Checking..." : "Try again"}
                <span>→</span>
              </button>
            </>
          )}

          <div className="admin-auth-divider">
            <span />
            <span>PALMYRA STORE</span>
            <span />
          </div>

          <Link href="/" className="admin-back-link">
            ← Return to website
          </Link>

          <p className="admin-security-note">
            Protected administrator access
          </p>
        </div>

        <style jsx>{`
          .admin-auth-screen {
            min-height: 65vh;
            display: grid;
            place-items: center;
            padding: 30px 15px;
            color: #f5f5f5;
          }
          .admin-auth-card {
            width: 100%;
            max-width: 440px;
            padding: 40px;
            border: 1px solid #303034;
            border-radius: 18px;
            background: #151518;
            text-align: center;
            box-shadow: 0 25px 80px rgb(0 0 0 / 25%);
          }
          .admin-auth-brand {
            color: #fff;
            font-size: 29px;
            font-weight: 900;
            letter-spacing: 3px;
            text-decoration: none;
          }
          .admin-auth-brand span {
            color: #ed343e;
          }
          .admin-auth-caption {
            margin: 9px 0 34px;
            color: #888;
            font-size: 10px;
            font-weight: 700;
            letter-spacing: 2px;
          }
          .admin-auth-icon,
          .admin-loader {
            width: 48px;
            height: 48px;
            display: grid;
            place-items: center;
            margin: 0 auto 20px;
            border: 1px solid #713038;
            border-radius: 14px;
            background: #2b1519;
            color: #ff6670;
            font-size: 23px;
            font-weight: 800;
          }
          .admin-loader {
            width: 30px;
            height: 30px;
            border: 3px solid #38383d;
            border-top-color: #ed343e;
            border-radius: 50%;
            animation: admin-spin 0.8s linear infinite;
          }
          @keyframes admin-spin {
            to {
              transform: rotate(360deg);
            }
          }
          h1 {
            margin: 0;
            color: #fff;
            font-size: 26px;
            line-height: 1.3;
          }
          p {
            margin: 14px 0 0;
            color: #aaa;
            font-size: 14px;
            line-height: 1.8;
          }
          .admin-auth-button {
            width: 100%;
            min-height: 48px;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 12px;
            margin-top: 25px;
            padding: 12px 18px;
            border: 1px solid #ed343e;
            border-radius: 9px;
            background: #ed343e;
            color: #fff;
            font-family: inherit;
            font-size: 14px;
            font-weight: 800;
            text-decoration: none;
            cursor: pointer;
          }
          .admin-auth-button:hover {
            border-color: #ff5962;
            background: #ff5962;
          }
          .admin-auth-button:disabled {
            opacity: 0.6;
            cursor: not-allowed;
          }
          .admin-auth-divider {
            display: flex;
            align-items: center;
            gap: 12px;
            margin-top: 30px;
            color: #777;
            font-size: 9px;
            font-weight: 700;
            letter-spacing: 1.5px;
          }
          .admin-auth-divider span:first-child,
          .admin-auth-divider span:last-child {
            height: 1px;
            flex: 1;
            background: #303034;
          }
          .admin-back-link {
            display: inline-block;
            margin-top: 24px;
            color: #ccc;
            font-size: 13px;
            text-decoration: none;
          }
          .admin-back-link:hover {
            color: #ff5962;
          }
          .admin-security-note {
            margin-top: 22px;
            color: #666;
            font-size: 11px;
          }
          @media (max-width: 480px) {
            .admin-auth-card {
              padding: 28px 20px;
            }
          }
        `}</style>
      </div>
    );
  }

  return (
    <div className="admin-page">
      <style jsx global>{`
        .admin-page {
          min-height: auto;
          padding: 0;
          color: #f5f5f5;
          background: transparent;
        }

        .admin-page * {
          box-sizing: border-box;
        }

        .admin-page .dashboard-heading {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 20px;
          margin-bottom: 25px;
        }

        .admin-page .dashboard-heading h1 {
          margin: 0;
          color: #fff;
          font-size: clamp(26px, 3vw, 35px);
          font-weight: 800;
          letter-spacing: -1px;
        }

        .admin-page .dashboard-heading p {
          margin: 9px 0 0;
          color: #96969d;
          font-size: 13px;
          line-height: 1.7;
        }

        .admin-page .dashboard-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
        }

        .admin-page .dashboard-button {
          display: inline-flex;
          min-height: 42px;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 10px 15px;
          border: 1px solid #38383e;
          border-radius: 9px;
          background: #202024;
          color: #f5f5f5;
          font-family: inherit;
          font-size: 12px;
          font-weight: 700;
          text-decoration: none;
          cursor: pointer;
          transition: 0.2s ease;
        }

        .admin-page .dashboard-button:hover {
          border-color: #ed343e;
          background: #291619;
          color: #ff6972;
        }

        .admin-page .dashboard-button:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }

        .admin-page .dashboard-button-primary {
          border-color: #ed343e;
          background: #ed343e;
          color: #fff;
        }

        .admin-page .dashboard-button-primary:hover {
          border-color: #ff5962;
          background: #ff5962;
          color: #fff;
        }

        .admin-page .dashboard-metrics {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 15px;
          margin-bottom: 25px;
        }

        .admin-page .dashboard-metric {
          position: relative;
          min-width: 0;
          overflow: hidden;
          padding: 20px;
          border: 1px solid #2c2c32;
          border-radius: 13px;
          background: linear-gradient(145deg, #19191d, #121215);
        }

        .admin-page .dashboard-metric::after {
          position: absolute;
          right: -22px;
          bottom: -35px;
          width: 90px;
          height: 90px;
          border: 1px solid rgb(237 52 62 / 12%);
          border-radius: 50%;
          content: "";
        }

        .admin-page .dashboard-metric-label {
          color: #a1a1a8;
          font-size: 11px;
          font-weight: 750;
          letter-spacing: 0.8px;
          text-transform: uppercase;
        }

        .admin-page .dashboard-metric-value {
          margin-top: 13px;
          color: #fff;
          font-size: clamp(22px, 2.5vw, 31px);
          font-weight: 850;
          overflow-wrap: anywhere;
        }

        .admin-page .dashboard-metric-note {
          margin-top: 7px;
          color: #85858d;
          font-size: 11px;
          line-height: 1.6;
        }

        .admin-page .dashboard-alert {
          margin: 15px 0;
          padding: 13px 15px;
          border: 1px solid #38383e;
          border-radius: 9px;
          font-size: 13px;
          line-height: 1.7;
          overflow-wrap: anywhere;
        }

        .admin-page .dashboard-alert-error {
          border-color: #71313a;
          background: #241114;
          color: #ffb8bf;
        }

        .admin-page .dashboard-alert-success {
          border-color: #285c3c;
          background: #102117;
          color: #a9edc0;
        }

        .admin-page .dashboard-toolbar {
          display: flex;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
          margin: 22px 0 16px;
        }

        .admin-page .dashboard-search {
          flex: 1;
          min-width: 220px;
        }

        .admin-page .dashboard-search,
        .admin-page .dashboard-filter {
          min-height: 43px;
          padding: 10px 13px;
          border: 1px solid #36363d;
          border-radius: 9px;
          outline: none;
          background: #151518;
          color: #f5f5f5;
          font-family: inherit;
          font-size: 13px;
        }

        .admin-page .dashboard-search::placeholder,
        .admin-page .tracking-input::placeholder {
          color: #707078;
        }

        .admin-page .dashboard-search:focus,
        .admin-page .dashboard-filter:focus,
        .admin-page .tracking-input:focus {
          border-color: #ed343e;
          box-shadow: 0 0 0 3px rgb(237 52 62 / 12%);
        }

        .admin-page .dashboard-filter option,
        .admin-page .dashboard-status-select option,
        .admin-page .dashboard-drawer-status option {
          background: #17171b;
          color: #fff;
        }

        .admin-page .dashboard-results {
          color: #96969d;
          font-size: 12px;
          white-space: nowrap;
        }

        .admin-page .dashboard-table-wrap {
          overflow-x: auto;
          border: 1px solid #2c2c32;
          border-radius: 13px;
          background: #151518;
        }

        .admin-page .dashboard-table {
          width: 100%;
          min-width: 850px;
          border-collapse: collapse;
          text-align: left;
        }

        .admin-page .dashboard-table th {
          padding: 15px 14px;
          border-bottom: 1px solid #36363d;
          background: #1c1c21;
          color: #aaaab2;
          font-size: 10px;
          font-weight: 750;
          letter-spacing: 0.8px;
          text-transform: uppercase;
          white-space: nowrap;
        }

        .admin-page .dashboard-table td {
          padding: 16px 14px;
          border-bottom: 1px solid #29292f;
          color: #dedee3;
          font-size: 12px;
          vertical-align: middle;
        }

        .admin-page .dashboard-table tbody tr:last-child td {
          border-bottom: 0;
        }

        .admin-page .dashboard-table tbody tr:hover td {
          background: #1c1c21;
        }

        .admin-page .dashboard-strong {
          color: #fff;
          font-weight: 750;
        }

        .admin-page .dashboard-muted {
          margin-top: 6px;
          color: #96969d;
          font-size: 11px;
          line-height: 1.6;
          overflow-wrap: anywhere;
        }

        .admin-page .dashboard-status {
          display: inline-flex;
          align-items: center;
          padding: 5px 9px;
          border: 1px solid #3a3a40;
          border-radius: 999px;
          background: #222227;
          color: #dedee3;
          font-size: 10px;
          font-weight: 750;
          text-transform: uppercase;
          white-space: nowrap;
        }

        .admin-page .status-green {
          border-color: #286342;
          background: #11251a;
          color: #8fe0ad;
        }

        .admin-page .status-pending {
          border-color: #55505a;
          background: #242329;
          color: #d0cbd5;
        }

        .admin-page .status-red {
          border-color: #79323b;
          background: #2b1418;
          color: #ff9ca5;
        }

        .admin-page .status-blue {
          border-color: #294d7a;
          background: #111d2c;
          color: #9bc8ff;
        }

        .admin-page .status-purple {
          border-color: #513b7a;
          background: #1c142a;
          color: #d0b4ff;
        }

        .admin-page .dashboard-status-select {
          width: 130px;
          max-width: 100%;
          min-height: 36px;
          padding: 7px 9px;
          border: 1px solid #393940;
          border-radius: 8px;
          background: #111114;
          color: #f5f5f5;
          font-size: 12px;
          outline: none;
          cursor: pointer;
        }

        .admin-page .dashboard-status-select:focus,
        .admin-page .dashboard-drawer-status:focus {
          border-color: #ed343e;
        }

        .admin-page .dashboard-row-button {
          min-height: 35px;
          padding: 8px 11px;
          border: 1px solid #45454c;
          border-radius: 8px;
          background: #242429;
          color: #f5f5f5;
          font-size: 11px;
          font-weight: 750;
          cursor: pointer;
          transition: 0.2s ease;
        }

        .admin-page .dashboard-row-button:hover {
          border-color: #ed343e;
          background: #2b1519;
          color: #ff6972;
        }

        .admin-page .dashboard-empty {
          padding: 45px 20px !important;
          color: #96969d !important;
          text-align: center;
          line-height: 1.8;
        }

        .admin-page .dashboard-overlay {
          position: fixed;
          inset: 0;
          z-index: 100;
          display: flex;
          justify-content: flex-end;
          background: rgb(0 0 0 / 78%);
          backdrop-filter: blur(4px);
        }

        .admin-page .dashboard-drawer {
          width: min(560px, 100%);
          height: 100%;
          box-sizing: border-box;
          overflow-y: auto;
          padding: 26px;
          border-left: 1px solid #393940;
          background: #111114;
          box-shadow: -20px 0 70px rgb(0 0 0 / 35%);
          animation: drawer-in 0.2s ease-out;
        }

        @keyframes drawer-in {
          from {
            transform: translateX(25px);
            opacity: 0;
          }
          to {
            transform: translateX(0);
            opacity: 1;
          }
        }

        .admin-page .dashboard-drawer-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 15px;
          margin-bottom: 23px;
          padding-bottom: 18px;
          border-bottom: 1px solid #303036;
        }

        .admin-page .dashboard-drawer-header h2 {
          margin: 0;
          color: #fff;
          font-size: 22px;
          overflow-wrap: anywhere;
        }

        .admin-page .dashboard-section {
          margin-top: 18px;
          padding: 18px;
          border: 1px solid #303036;
          border-radius: 12px;
          background: #19191d;
        }

        .admin-page .dashboard-section h3 {
          margin: 0 0 13px;
          color: #ff5962;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 1px;
          text-transform: uppercase;
        }

        .admin-page .dashboard-detail {
          display: flex;
          justify-content: space-between;
          gap: 16px;
          padding: 10px 0;
          font-size: 12px;
          line-height: 1.6;
        }

        .admin-page .dashboard-detail + .dashboard-detail {
          border-top: 1px solid #303036;
        }

        .admin-page .dashboard-detail-label {
          flex-shrink: 0;
          color: #96969d;
        }

        .admin-page .dashboard-detail-value {
          min-width: 0;
          color: #f5f5f5;
          text-align: right;
          overflow-wrap: anywhere;
        }

        .admin-page .dashboard-item {
          padding: 12px 0;
          border-bottom: 1px solid #303036;
        }

        .admin-page .dashboard-item:last-child {
          border-bottom: 0;
        }

        .admin-page .dashboard-item-name {
          color: #fff;
          font-size: 13px;
          font-weight: 750;
          overflow-wrap: anywhere;
        }

        .admin-page .dashboard-item-meta {
          margin-top: 6px;
          color: #96969d;
          font-size: 11px;
          line-height: 1.7;
          overflow-wrap: anywhere;
        }

        .admin-page .dashboard-drawer-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          margin-top: 14px;
        }

        .admin-page .dashboard-drawer-status {
          width: 100%;
          min-height: 43px;
          padding: 10px;
          border: 1px solid #393940;
          border-radius: 8px;
          outline: none;
          background: #111114;
          color: #f5f5f5;
          font-size: 13px;
        }

        .admin-page .tracking-field {
          margin-top: 15px;
        }

        .admin-page .tracking-label {
          display: block;
          margin-bottom: 8px;
          color: #c7c7ce;
          font-size: 12px;
          font-weight: 750;
        }

        .admin-page .tracking-input {
          width: 100%;
          min-height: 43px;
          box-sizing: border-box;
          padding: 11px 12px;
          border: 1px solid #393940;
          border-radius: 8px;
          outline: none;
          background: #111114;
          color: #f5f5f5;
          font-family: inherit;
          font-size: 13px;
        }

        .admin-page .tracking-help {
          margin-top: 7px;
          color: #85858d;
          font-size: 11px;
          line-height: 1.6;
        }

        .admin-page .tracking-open {
          display: inline-flex;
          margin-top: 12px;
          color: #ff6972;
          font-size: 12px;
          font-weight: 750;
          text-decoration: none;
          overflow-wrap: anywhere;
        }

        .admin-page .tracking-open:hover {
          text-decoration: underline;
        }

        @media (max-width: 1000px) {
          .admin-page .dashboard-metrics {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 650px) {
          .admin-page .dashboard-heading {
            flex-direction: column;
          }

          .admin-page .dashboard-actions {
            width: 100%;
          }

          .admin-page .dashboard-actions a,
          .admin-page .dashboard-actions button {
            flex: 1;
          }

          .admin-page .dashboard-toolbar {
            align-items: stretch;
            flex-direction: column;
          }

          .admin-page .dashboard-search,
          .admin-page .dashboard-filter {
            width: 100%;
            min-width: 0;
          }

          .admin-page .dashboard-results {
            white-space: normal;
          }

          .admin-page .dashboard-drawer {
            padding: 18px;
          }

          .admin-page .dashboard-detail {
            gap: 12px;
          }

          .admin-page .dashboard-section {
            padding: 14px;
          }
        }

        @media (max-width: 380px) {
          .admin-page .dashboard-metrics {
            grid-template-columns: 1fr;
          }

          .admin-page .dashboard-drawer-header h2 {
            font-size: 18px;
          }
        }
      `}</style>

      <header className="dashboard-heading">
        <div>
          <h1>Orders</h1>
          <p>
            Manage customer orders, review payments and update delivery
            progress.
          </p>
        </div>

        <div className="dashboard-actions">
          <Link href="/" className="dashboard-button">
            View website ↗
          </Link>

          <button
            type="button"
            className="dashboard-button dashboard-button-primary"
            onClick={() => void loadOrders()}
            disabled={loading}
          >
            {loading ? "Refreshing..." : "↻ Refresh orders"}
          </button>
        </div>
      </header>

      <section className="dashboard-metrics">
        <div className="dashboard-metric">
          <div className="dashboard-metric-label">Total orders</div>
          <div className="dashboard-metric-value">{metrics.total}</div>
          <div className="dashboard-metric-note">
            Orders returned by the API
          </div>
        </div>

        <div className="dashboard-metric">
          <div className="dashboard-metric-label">Paid orders</div>
          <div className="dashboard-metric-value">{metrics.paid}</div>
          <div className="dashboard-metric-note">
            Payments marked successful
          </div>
        </div>

        <div className="dashboard-metric">
          <div className="dashboard-metric-label">Pending fulfilment</div>
          <div className="dashboard-metric-value">{metrics.pending}</div>
          <div className="dashboard-metric-note">
            Orders awaiting processing
          </div>
        </div>

        <div className="dashboard-metric">
          <div className="dashboard-metric-label">Paid revenue</div>
          <div className="dashboard-metric-value">
            {money(metrics.revenue)}
          </div>
          <div className="dashboard-metric-note">
            Total value of paid orders shown
          </div>
        </div>
      </section>

      {error && (
        <div className="dashboard-alert dashboard-alert-error" role="alert">
          <strong>Unable to complete the request.</strong>
          <div>{error}</div>
        </div>
      )}

      {notice && (
        <div className="dashboard-alert dashboard-alert-success" role="status">
          {notice}
        </div>
      )}

      <section className="dashboard-toolbar">
        <input
          className="dashboard-search"
          type="search"
          placeholder="Search order, customer, email, phone..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          aria-label="Search orders"
        />

        <select
          className="dashboard-filter"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          aria-label="Filter orders"
        >
          <option value="all">All orders</option>
          <option value="paid">Payment successful</option>
          <option value="unpaid">Payment not confirmed</option>
          <option value="pending">Pending fulfilment</option>
          <option value="processing">Processing</option>
          <option value="shipped">Shipped</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
        </select>

        <span className="dashboard-results">
          Showing {filteredOrders.length} of {orders.length} orders
        </span>
      </section>

      <section className="dashboard-table-wrap">
        <table className="dashboard-table">
          <thead>
            <tr>
              <th>Order</th>
              <th>Customer</th>
              <th>Amount</th>
              <th>Payment</th>
              <th>Fulfilment</th>
              <th>Update status</th>
              <th>Details</th>
            </tr>
          </thead>

          <tbody>
            {filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={7} className="dashboard-empty">
                  <strong>No orders found.</strong>
                  <br />
                  {orders.length === 0
                    ? "No orders were returned by the admin API."
                    : "Try changing your search or filter."}
                </td>
              </tr>
            ) : (
              filteredOrders.map((order) => (
                <tr key={String(order.id)}>
                  <td>
                    <div className="dashboard-strong">
                      {getOrderNumber(order)}
                    </div>
                    <div className="dashboard-muted">
                      {formatDate(order.created_at)}
                    </div>
                  </td>

                  <td>
                    <div className="dashboard-strong">
                      {getCustomerName(order)}
                    </div>
                    <div className="dashboard-muted">
                      {order.email || "No email"}
                    </div>
                    <div className="dashboard-muted">
                      {order.phone || "No phone"}
                    </div>
                  </td>

                  <td>
                    <div className="dashboard-strong">
                      {money(getTotal(order))}
                    </div>
                  </td>

                  <td>
                    <span
                      className={`dashboard-status ${statusClass(
                        order.payment_status,
                      )}`}
                    >
                      {order.payment_status || "pending"}
                    </span>
                  </td>

                  <td>
                    <span
                      className={`dashboard-status ${statusClass(
                        order.status,
                      )}`}
                    >
                      {order.status || "pending"}
                    </span>
                  </td>

                  <td>
                    <select
                      className="dashboard-status-select"
                      value={
                        STATUS_OPTIONS.includes(
                          normalizeStatus(order.status) as OrderStatus,
                        )
                          ? normalizeStatus(order.status)
                          : "pending"
                      }
                      disabled={updatingId === String(order.id)}
                      onChange={(event) =>
                        void updateStatus(
                          order,
                          event.target.value as OrderStatus,
                        )
                      }
                      aria-label={`Update status for ${getOrderNumber(
                        order,
                      )}`}
                    >
                      {STATUS_OPTIONS.map((status) => (
                        <option key={status} value={status}>
                          {status.charAt(0).toUpperCase() + status.slice(1)}
                        </option>
                      ))}
                    </select>

                    {updatingId === String(order.id) && (
                      <div className="dashboard-muted">Saving...</div>
                    )}
                  </td>

                  <td>
                    <button
                      type="button"
                      className="dashboard-row-button"
                      onClick={() => setSelectedOrder(order)}
                    >
                      View details
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      {selectedOrder && (
        <div
          className="dashboard-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDrawer();
          }}
        >
          <aside
            className="dashboard-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-details-title"
          >
            <div className="dashboard-drawer-header">
              <div>
                <h2 id="order-details-title">
                  Order {getOrderNumber(selectedOrder)}
                </h2>
                <div className="dashboard-muted">
                  {formatDate(selectedOrder.created_at)}
                </div>
              </div>

              <button
                type="button"
                className="dashboard-button"
                onClick={closeDrawer}
              >
                Close
              </button>
            </div>

            <section className="dashboard-section">
              <h3>Customer information</h3>

              {[
                ["Name", getCustomerName(selectedOrder)],
                ["Email", selectedOrder.email || "Not provided"],
                ["Phone", selectedOrder.phone || "Not provided"],
              ].map(([label, value]) => (
                <div className="dashboard-detail" key={label}>
                  <span className="dashboard-detail-label">{label}</span>
                  <span className="dashboard-detail-value">{value}</span>
                </div>
              ))}
            </section>

            <section className="dashboard-section">
              <h3>Shipping address</h3>

              {[
                ["Address", selectedOrder.address],
                ["City", selectedOrder.city],
                ["State", selectedOrder.state],
                [
                  "PIN code",
                  selectedOrder.pincode || selectedOrder.postal_code,
                ],
                ["Country", selectedOrder.country],
              ].map(([label, value]) => (
                <div className="dashboard-detail" key={label}>
                  <span className="dashboard-detail-label">{label}</span>
                  <span className="dashboard-detail-value">
                    {value || "Not provided"}
                  </span>
                </div>
              ))}

              <div className="dashboard-drawer-actions">
                <button
                  type="button"
                  className="dashboard-button"
                  onClick={() => void copyShippingDetails(selectedOrder)}
                >
                  Copy shipping details
                </button>
              </div>
            </section>

            <section className="dashboard-section">
              <h3>Items</h3>

              {!Array.isArray(selectedOrder.items) ||
              selectedOrder.items.length === 0 ? (
                <div className="dashboard-muted">
                  No item details available.
                </div>
              ) : (
                selectedOrder.items.map((item, index) => (
                  <div
                    className="dashboard-item"
                    key={`${item.id || item.name || "item"}-${index}`}
                  >
                    <div className="dashboard-item-name">
                      {item.name ||
                        item.title ||
                        item.product_name ||
                        item.id ||
                        "Product"}
                    </div>

                    <div className="dashboard-item-meta">
                      Quantity: {item.quantity ?? 1}
                      {item.color ? ` · Colour: ${item.color}` : ""}
                      {item.size ? ` · Size: ${item.size}` : ""}
                      {item.price != null
                        ? ` · Price: ${money(item.price)}`
                        : ""}
                    </div>
                  </div>
                ))
              )}
            </section>

            <section className="dashboard-section">
              <h3>Payment and totals</h3>

              {[
                ["Subtotal", money(selectedOrder.subtotal)],
                ["Platform fee", money(selectedOrder.platform_fee)],
                ["Delivery fee", money(selectedOrder.delivery_fee)],
                ["Total", money(getTotal(selectedOrder))],
                [
                  "Payment status",
                  selectedOrder.payment_status || "pending",
                ],
                [
                  "Payment ID",
                  selectedOrder.razorpay_payment_id || "Not available",
                ],
                [
                  "Payment order ID",
                  selectedOrder.razorpay_order_id || "Not available",
                ],
              ].map(([label, value]) => (
                <div className="dashboard-detail" key={label}>
                  <span className="dashboard-detail-label">{label}</span>
                  <span className="dashboard-detail-value">{value}</span>
                </div>
              ))}
            </section>

            <section className="dashboard-section">
              <h3>Courier tracking</h3>

              <div className="tracking-field">
                <label className="tracking-label" htmlFor="tracking-id">
                  Tracking ID / AWB number
                </label>
                <input
                  id="tracking-id"
                  className="tracking-input"
                  type="text"
                  maxLength={150}
                  placeholder="Enter courier tracking ID"
                  value={selectedOrder.tracking_id || ""}
                  onChange={(event) =>
                    setSelectedOrder((current) =>
                      current
                        ? { ...current, tracking_id: event.target.value }
                        : null,
                    )
                  }
                />
              </div>

              <div className="tracking-field">
                <label className="tracking-label" htmlFor="tracking-link">
                  Tracking link
                </label>
                <input
                  id="tracking-link"
                  className="tracking-input"
                  type="url"
                  maxLength={2048}
                  placeholder="https://courier.com/track/..."
                  value={selectedOrder.tracking_link || ""}
                  onChange={(event) =>
                    setSelectedOrder((current) =>
                      current
                        ? { ...current, tracking_link: event.target.value }
                        : null,
                    )
                  }
                />
                <div className="tracking-help">
                  Add the courier's tracking page URL. Both fields can be
                  saved when available.
                </div>
              </div>

              {safeTrackingUrl(selectedOrder.tracking_link) && (
                <a
                  className="tracking-open"
                  href={
                    safeTrackingUrl(selectedOrder.tracking_link) || undefined
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open courier tracking page ↗
                </a>
              )}

              <div className="dashboard-drawer-actions">
                <button
                  type="button"
                  className="dashboard-button dashboard-button-primary"
                  onClick={() => void saveTracking()}
                  disabled={savingTracking}
                >
                  {savingTracking
                    ? "Saving tracking..."
                    : "Save tracking details"}
                </button>
              </div>
            </section>

            <section className="dashboard-section">
              <h3>Fulfilment</h3>

              <div className="dashboard-detail">
                <span className="dashboard-detail-label">
                  Current status
                </span>
                <span className="dashboard-detail-value">
                  {selectedOrder.status || "pending"}
                </span>
              </div>

              <label
                htmlFor="drawer-status"
                className="dashboard-detail-label"
                style={{
                  display: "block",
                  margin: "14px 0 8px",
                  fontSize: "12px",
                }}
              >
                Update fulfilment status
              </label>

              <select
                id="drawer-status"
                className="dashboard-drawer-status"
                value={
                  STATUS_OPTIONS.includes(
                    normalizeStatus(selectedOrder.status) as OrderStatus,
                  )
                    ? normalizeStatus(selectedOrder.status)
                    : "pending"
                }
                disabled={updatingId === String(selectedOrder.id)}
                onChange={(event) =>
                  void updateStatus(
                    selectedOrder,
                    event.target.value as OrderStatus,
                  )
                }
              >
                {STATUS_OPTIONS.map((status) => (
                  <option key={status} value={status}>
                    {status.charAt(0).toUpperCase() + status.slice(1)}
                  </option>
                ))}
              </select>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
