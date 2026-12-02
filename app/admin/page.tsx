
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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

const paymentClass = (status?: string | null) => {
  const value = normalizeStatus(status);

  if (["paid", "captured", "success", "successful"].includes(value)) {
    return "badge-green";
  }

  if (["failed", "cancelled", "canceled"].includes(value)) {
    return "badge-red";
  }

  return "badge-neutral";
};

const fulfilmentClass = (status?: string | null) => {
  switch (normalizeStatus(status)) {
    case "delivered":
      return "badge-green";
    case "shipped":
      return "badge-neutral";
    case "processing":
      return "badge-processing";
    case "cancelled":
    case "canceled":
      return "badge-red";
    default:
      return "badge-pending";
  }
};

const csvCell = (value: unknown) => {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
};

export default function AdminPage() {
  const supabase = useMemo(() => createClient(), []);

  const [orders, setOrders] = useState<Order[]>([]);
  const [access, setAccess] = useState<AccessState>("checking");
  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  const loadOrders = useCallback(async () => {
    setAccess("checking");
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
        return;
      }

      if (response.status === 403) {
        setAccess("forbidden");
        setOrders([]);
        return;
      }

      if (!response.ok) {
        setError(
          result.error ||
            `Unable to load orders. Server returned ${response.status}.`,
        );
        setAccess("error");
        return;
      }

      const receivedOrders = Array.isArray(result)
        ? result
        : Array.isArray(result.orders)
          ? result.orders
          : null;

      if (!receivedOrders) {
        setError("The orders API returned an unexpected response.");
        setAccess("error");
        return;
      }

      setOrders(receivedOrders as Order[]);
      setAccess("ready");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to connect to the orders API.",
      );
      setAccess("error");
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
      } else if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED"
      ) {
        void loadOrders();
      }
    });

    return () => subscription.unsubscribe();
  }, [loadOrders, supabase]);

  const filteredOrders = useMemo(() => {
    const term = search.trim().toLowerCase();

    return orders.filter((order) => {
      const payment = normalizeStatus(order.payment_status);
      const status = normalizeStatus(order.status);

      const matchesPayment =
        paymentFilter === "all" ||
        (paymentFilter === "paid" && isPaid(order)) ||
        (paymentFilter === "unpaid" && !isPaid(order)) ||
        (paymentFilter === "failed" &&
          ["failed", "cancelled", "canceled"].includes(payment));

      const matchesStatus =
        statusFilter === "all" || status === statusFilter;

      const searchableText = [
        getOrderNumber(order),
        String(order.id),
        getCustomerName(order),
        order.email,
        order.phone,
        order.razorpay_payment_id,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return (
        matchesPayment &&
        matchesStatus &&
        (!term || searchableText.includes(term))
      );
    });
  }, [orders, search, paymentFilter, statusFilter]);

  const metrics = useMemo(() => {
    const paidOrders = orders.filter(isPaid);

    return {
      total: orders.length,
      paid: paidOrders.length,
      pending: orders.filter(
        (order) => normalizeStatus(order.status) === "pending",
      ).length,
      processing: orders.filter(
        (order) => normalizeStatus(order.status) === "processing",
      ).length,
      shipped: orders.filter(
        (order) => normalizeStatus(order.status) === "shipped",
      ).length,
      delivered: orders.filter(
        (order) => normalizeStatus(order.status) === "delivered",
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
          result.error ||
            `Unable to update order (${response.status}).`,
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

      setNotice(
        `Order ${getOrderNumber(order)} updated successfully.`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update order.",
      );
    } finally {
      setUpdatingId(null);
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
    ].join("\n");

    try {
      await navigator.clipboard.writeText(details);
      setNotice("Shipping details copied.");
      setError("");
    } catch {
      setError("Unable to copy details. Please copy them manually.");
    }
  };

  const exportOrders = () => {
    if (filteredOrders.length === 0) {
      setError("There are no orders to export.");
      return;
    }

    const headers = [
      "Order Number",
      "Order ID",
      "Date",
      "Customer",
      "Email",
      "Phone",
      "Address",
      "City",
      "State",
      "PIN Code",
      "Country",
      "Items",
      "Subtotal",
      "Platform Fee",
      "Delivery Fee",
      "Total",
      "Payment Status",
      "Order Status",
      "Razorpay Payment ID",
      "Razorpay Order ID",
    ];

    const rows = filteredOrders.map((order) => {
      const items = (order.items || [])
        .map((item) => {
          const name =
            item.name || item.title || item.product_name || "Product";

          return `${name} x ${item.quantity ?? 1}${
            item.color ? ` (${item.color})` : ""
          }${item.size ? ` / ${item.size}` : ""}`;
        })
        .join("; ");

      return [
        getOrderNumber(order),
        order.id,
        order.created_at || "",
        getCustomerName(order),
        order.email || "",
        order.phone || "",
        order.address || "",
        order.city || "",
        order.state || "",
        order.pincode || order.postal_code || "",
        order.country || "",
        items,
        order.subtotal ?? "",
        order.platform_fee ?? "",
        order.delivery_fee ?? "",
        getTotal(order),
        order.payment_status || "pending",
        order.status || "pending",
        order.razorpay_payment_id || "",
        order.razorpay_order_id || "",
      ];
    });

    const csv = [
      headers.map(csvCell).join(","),
      ...rows.map((row) => row.map(csvCell).join(",")),
    ].join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `palmyra-orders-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;

    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);

    setNotice(`${filteredOrders.length} orders exported to CSV.`);
    setError("");
  };

  const clearFilters = () => {
    setSearch("");
    setPaymentFilter("all");
    setStatusFilter("all");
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

          <div className="admin-auth-caption">
            STORE ADMINISTRATION
          </div>

          {checking ? (
            <>
              <div className="admin-loader" />
              <h1>Verifying access</h1>
              <p>
                Please wait while we securely verify your
                administrator access.
              </p>
            </>
          ) : signedOut ? (
            <>
              <div className="admin-auth-icon">↗</div>
              <h1>Sign-in required</h1>
              <p>
                Sign in with your administrator account to
                manage Palmyra store orders.
              </p>
              <Link
                href="/login?next=/admin"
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
                Your account is signed in, but it is not
                authorized to manage store orders.
              </p>
              <Link
                href="/login?next=/admin"
                className="admin-auth-button"
              >
                Return to sign in <span>→</span>
              </Link>
            </>
          ) : (
            <>
              <div className="admin-auth-icon">!</div>
              <h1>Unable to verify access</h1>
              <p>
                {error || "Something went wrong. Please try again."}
              </p>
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
            min-height: 60vh;
            display: grid;
            place-items: center;
            padding: 30px 15px;
            color: #f5f5f5;
          }

          .admin-auth-card {
            width: 100%;
            max-width: 430px;
            padding: 38px;
            border: 1px solid #303034;
            border-radius: 18px;
            background: #141416;
            text-align: center;
          }

          .admin-auth-brand {
            color: #fff;
            font-size: 29px;
            font-weight: 900;
            letter-spacing: 3px;
            text-decoration: none;
          }

          .admin-auth-brand span {
            color: #ef4444;
          }

          .admin-auth-caption {
            margin: 9px 0 34px;
            color: #888;
            font-size: 10px;
            font-weight: 700;
            letter-spacing: 2px;
          }

          .admin-auth-icon {
            width: 48px;
            height: 48px;
            display: grid;
            place-items: center;
            margin: 0 auto 20px;
            border: 1px solid #71313a;
            border-radius: 14px;
            background: #281215;
            color: #ff9ca5;
            font-size: 23px;
            font-weight: 800;
          }

          .admin-loader {
            width: 30px;
            height: 30px;
            margin: 0 auto 22px;
            border: 3px solid #383838;
            border-top-color: #ef4444;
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
            border: 1px solid #ef4444;
            border-radius: 9px;
            background: #ef4444;
            color: #fff;
            font-family: inherit;
            font-size: 14px;
            font-weight: 800;
            text-decoration: none;
            cursor: pointer;
          }

          .admin-auth-button:hover {
            background: #dc2626;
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
            background: #303030;
          }

          .admin-back-link {
            display: inline-block;
            margin-top: 24px;
            color: #ccc;
            font-size: 13px;
            text-decoration: none;
          }

          .admin-back-link:hover {
            color: #fff;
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
          color: #f4f4f5;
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

        .admin-page .eyebrow {
          margin-bottom: 9px;
          color: #ef4444;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 2px;
          text-transform: uppercase;
        }

        .admin-page .dashboard-heading h1 {
          margin: 0;
          color: #fff;
          font-size: clamp(25px, 3vw, 35px);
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
          gap: 9px;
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
          color: #f4f4f5;
          font-size: 12px;
          font-weight: 700;
          text-decoration: none;
          cursor: pointer;
          transition: 0.2s ease;
        }

        .admin-page .dashboard-button:hover {
          border-color: #ef4444;
          color: #ff777e;
        }

        .admin-page .dashboard-button:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }

        .admin-page .dashboard-button-primary {
          border-color: #ef4444;
          background: #ef4444;
          color: #fff;
        }

        .admin-page .dashboard-button-primary:hover {
          border-color: #dc2626;
          background: #dc2626;
          color: #fff;
        }

        .admin-page .dashboard-metrics {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 13px;
          margin-bottom: 14px;
        }

        .admin-page .dashboard-metric {
          position: relative;
          min-width: 0;
          overflow: hidden;
          padding: 19px;
          border: 1px solid #303036;
          border-radius: 13px;
          background: linear-gradient(145deg, #19191d, #121214);
        }

        .admin-page .dashboard-metric::after {
          position: absolute;
          right: -22px;
          bottom: -32px;
          width: 90px;
          height: 90px;
          border: 1px solid rgb(239 68 68 / 12%);
          border-radius: 50%;
          content: "";
          pointer-events: none;
        }

        .admin-page .dashboard-metric-label {
          color: #a1a1aa;
          font-size: 10px;
          font-weight: 750;
          letter-spacing: 0.8px;
          text-transform: uppercase;
        }

        .admin-page .dashboard-metric-value {
          margin-top: 12px;
          color: #fff;
          font-size: clamp(22px, 2.5vw, 30px);
          font-weight: 850;
          letter-spacing: -0.7px;
          overflow-wrap: anywhere;
        }

        .admin-page .dashboard-metric-note {
          margin-top: 7px;
          color: #85858d;
          font-size: 11px;
          line-height: 1.5;
        }

        .admin-page .dashboard-workflow {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
          margin: 14px 0 25px;
        }

        .admin-page .workflow-item {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 12px 14px;
          border: 1px solid #2c2c31;
          border-radius: 10px;
          background: #171719;
        }

        .admin-page .workflow-label {
          color: #aaaab2;
          font-size: 11px;
        }

        .admin-page .workflow-value {
          color: #fff;
          font-size: 15px;
          font-weight: 800;
        }

        .admin-page .dashboard-alert {
          margin: 13px 0;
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
          gap: 10px;
          flex-wrap: wrap;
          margin: 20px 0 14px;
        }

        .admin-page .dashboard-search {
          flex: 1;
          min-width: 220px;
        }

        .admin-page .dashboard-search,
        .admin-page .dashboard-filter {
          min-height: 43px;
          padding: 10px 12px;
          border: 1px solid #37373d;
          border-radius: 9px;
          outline: none;
          background: #151517;
          color: #f4f4f5;
          font-family: inherit;
          font-size: 12px;
        }

        .admin-page .dashboard-search::placeholder {
          color: #777780;
        }

        .admin-page .dashboard-search:focus,
        .admin-page .dashboard-filter:focus {
          border-color: #ef4444;
          box-shadow: 0 0 0 2px rgb(239 68 68 / 12%);
        }

        .admin-page .dashboard-results {
          color: #96969d;
          font-size: 11px;
          white-space: nowrap;
        }

        .admin-page .dashboard-table-wrap {
          overflow-x: auto;
          border: 1px solid #303036;
          border-radius: 13px;
          background: #151517;
        }

        .admin-page .dashboard-table {
          width: 100%;
          min-width: 900px;
          border-collapse: collapse;
          text-align: left;
        }

        .admin-page .dashboard-table th {
          padding: 14px;
          border-bottom: 1px solid #35353a;
          background: #1c1c20;
          color: #aaaab2;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.7px;
          text-transform: uppercase;
          white-space: nowrap;
        }

        .admin-page .dashboard-table td {
          padding: 15px 14px;
          border-bottom: 1px solid #29292e;
          color: #dedee2;
          font-size: 12px;
          vertical-align: middle;
        }

        .admin-page .dashboard-table tbody tr:last-child td {
          border-bottom: 0;
        }

        .admin-page .dashboard-table tbody tr:hover td {
          background: #1b1b1f;
        }

        .admin-page .dashboard-strong {
          color: #fff;
          font-weight: 750;
        }

        .admin-page .dashboard-muted {
          margin-top: 5px;
          color: #92929a;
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
          background: #242428;
          color: #dedee2;
          font-size: 10px;
          font-weight: 750;
          text-transform: uppercase;
          white-space: nowrap;
        }

        .admin-page .badge-green {
          border-color: #286342;
          background: #11251a;
          color: #8fe0ad;
        }

        .admin-page .badge-pending,
        .admin-page .badge-red {
          border-color: #71313a;
          background: #281215;
          color: #ff9ca5;
        }

        .admin-page .badge-processing {
          border-color: #45454d;
          background: #242429;
          color: #d4d4dc;
        }

        .admin-page .badge-neutral {
          border-color: #3d3d45;
          background: #202025;
          color: #c4c4cc;
        }

        .admin-page .dashboard-status-select {
          width: 130px;
          max-width: 100%;
          min-height: 36px;
          padding: 7px 9px;
          border: 1px solid #38383e;
          border-radius: 8px;
          background: #111113;
          color: #f4f4f5;
          font-size: 11px;
        }

        .admin-page .dashboard-status-select:focus {
          outline: 1px solid #ef4444;
        }

        .admin-page .dashboard-row-button {
          min-height: 34px;
          padding: 7px 10px;
          border: 1px solid #414148;
          border-radius: 8px;
          background: #222226;
          color: #f4f4f5;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          transition: 0.2s ease;
        }

        .admin-page .dashboard-row-button:hover {
          border-color: #ef4444;
          color: #ff777e;
        }

        .admin-page .dashboard-empty {
          padding: 42px 20px !important;
          color: #96969d !important;
          text-align: center;
          line-height: 1.8;
        }

        .admin-page .mobile-orders {
          display: none;
        }

        .admin-page .mobile-order-card {
          margin-bottom: 11px;
          padding: 15px;
          border: 1px solid #303036;
          border-radius: 12px;
          background: #171719;
        }

        .admin-page .mobile-order-top,
        .admin-page .mobile-order-bottom {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 12px;
        }

        .admin-page .mobile-order-bottom {
          align-items: center;
          margin-top: 13px;
          padding-top: 12px;
          border-top: 1px solid #303036;
        }

        .admin-page .mobile-order-card .dashboard-status-select {
          width: 100%;
          margin-top: 12px;
        }

        .admin-page .mobile-order-actions {
          display: flex;
          gap: 8px;
          margin-top: 10px;
        }

        .admin-page .mobile-order-actions button {
          flex: 1;
        }

        .admin-page .dashboard-overlay {
          position: fixed;
          inset: 0;
          z-index: 100;
          display: flex;
          justify-content: flex-end;
          background: rgb(0 0 0 / 78%);
          backdrop-filter: blur(3px);
        }

        .admin-page .dashboard-drawer {
          width: min(550px, 100%);
          height: 100%;
          overflow-y: auto;
          padding: 25px;
          border-left: 1px solid #36363c;
          background: #111113;
          box-shadow: -20px 0 70px rgb(0 0 0 / 35%);
        }

        .admin-page .dashboard-drawer-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 15px;
          margin-bottom: 23px;
        }

        .admin-page .dashboard-drawer-header h2 {
          margin: 0;
          color: #fff;
          font-size: 22px;
          overflow-wrap: anywhere;
        }

        .admin-page .dashboard-section {
          margin-top: 16px;
          padding: 17px;
          border: 1px solid #303036;
          border-radius: 12px;
          background: #18181b;
        }

        .admin-page .dashboard-section h3 {
          margin: 0 0 13px;
          color: #ff777e;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1.2px;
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
          color: #9999a1;
        }

        .admin-page .dashboard-detail-value {
          min-width: 0;
          color: #f4f4f5;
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
          font-weight: 700;
          overflow-wrap: anywhere;
        }

        .admin-page .dashboard-item-meta {
          margin-top: 6px;
          color: #9999a1;
          font-size: 11px;
          line-height: 1.7;
          overflow-wrap: anywhere;
        }

        .admin-page .dashboard-drawer-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 9px;
          margin-top: 13px;
        }

        .admin-page .dashboard-drawer-status {
          width: 100%;
          min-height: 42px;
          padding: 10px;
          border: 1px solid #38383e;
          border-radius: 8px;
          background: #101012;
          color: #f4f4f5;
          font-size: 13px;
        }

        @media (max-width: 1050px) {
          .admin-page .dashboard-metrics {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .admin-page .dashboard-workflow {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 700px) {
          .admin-page .dashboard-heading {
            flex-direction: column;
          }

          .admin-page .dashboard-actions {
            width: 100%;
          }

          .admin-page .dashboard-actions > * {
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

          .admin-page .dashboard-table-wrap {
            display: none;
          }

          .admin-page .mobile-orders {
            display: block;
          }

          .admin-page .dashboard-drawer {
            padding: 18px;
          }
        }

        @media (max-width: 390px) {
          .admin-page .dashboard-metrics {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px;
          }

          .admin-page .dashboard-metric {
            padding: 13px;
          }

          .admin-page .dashboard-metric-value {
            font-size: 21px;
          }

          .admin-page .dashboard-workflow {
            gap: 7px;
          }

          .admin-page .workflow-item {
            padding: 10px;
          }
        }
      `}</style>

      <header className="dashboard-heading">
        <div>
          <div className="eyebrow">Palmyra Store / Operations</div>
          <h1>Orders Dashboard</h1>
          <p>
            Manage customer orders, payments and delivery operations.
          </p>
        </div>

        <div className="dashboard-actions">
          <Link href="/" className="dashboard-button">
            View website ↗
          </Link>

          <button
            type="button"
            className="dashboard-button"
            onClick={exportOrders}
            disabled={filteredOrders.length === 0}
          >
            ↓ Export CSV
          </button>

          <button
            type="button"
            className="dashboard-button dashboard-button-primary"
            onClick={() => void loadOrders()}
            disabled={loading}
          >
            {loading ? "Loading..." : "↻ Refresh"}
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
          <div className="dashboard-metric-label">Pending orders</div>
          <div className="dashboard-metric-value">{metrics.pending}</div>
          <div className="dashboard-metric-note">
            Awaiting fulfilment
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

      <section className="dashboard-workflow">
        <div className="workflow-item">
          <span className="workflow-label">Processing</span>
          <span className="workflow-value">{metrics.processing}</span>
        </div>
        <div className="workflow-item">
          <span className="workflow-label">Shipped</span>
          <span className="workflow-value">{metrics.shipped}</span>
        </div>
        <div className="workflow-item">
          <span className="workflow-label">Delivered</span>
          <span className="workflow-value">{metrics.delivered}</span>
        </div>
        <div className="workflow-item">
          <span className="workflow-label">Total shown</span>
          <span className="workflow-value">{filteredOrders.length}</span>
        </div>
      </section>

      {error && (
        <div
          className="dashboard-alert dashboard-alert-error"
          role="alert"
        >
          <strong>Unable to complete the request.</strong>
          <div>{error}</div>
        </div>
      )}

      {notice && (
        <div
          className="dashboard-alert dashboard-alert-success"
          role="status"
        >
          {notice}
        </div>
      )}

      <section className="dashboard-toolbar">
        <input
          className="dashboard-search"
          type="search"
          placeholder="Search order number, customer, email or phone..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          aria-label="Search orders"
        />

        <select
          className="dashboard-filter"
          value={paymentFilter}
          onChange={(event) => setPaymentFilter(event.target.value)}
          aria-label="Filter payment status"
        >
          <option value="all">All payments</option>
          <option value="paid">Paid</option>
          <option value="unpaid">Not confirmed</option>
          <option value="failed">Failed</option>
        </select>

        <select
          className="dashboard-filter"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          aria-label="Filter fulfilment status"
        >
          <option value="all">All order statuses</option>
          {STATUS_OPTIONS.map((status) => (
            <option key={status} value={status}>
              {status.charAt(0).toUpperCase() + status.slice(1)}
            </option>
          ))}
        </select>

        <button
          type="button"
          className="dashboard-button"
          onClick={clearFilters}
        >
          Clear filters
        </button>

        <span className="dashboard-results">
          Showing {filteredOrders.length} of {orders.length} orders
        </span>
      </section>

      {/* Desktop orders table */}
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
            {loading ? (
              <tr>
                <td colSpan={7} className="dashboard-empty">
                  Loading orders...
                </td>
              </tr>
            ) : filteredOrders.length === 0 ? (
              <tr>
                <td colSpan={7} className="dashboard-empty">
                  <strong>No orders found.</strong>
                  <br />
                  Try changing your search or filters.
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
                      className={`dashboard-status ${paymentClass(
                        order.payment_status,
                      )}`}
                    >
                      {order.payment_status || "pending"}
                    </span>
                  </td>

                  <td>
                    <span
                      className={`dashboard-status ${fulfilmentClass(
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
                          {status.charAt(0).toUpperCase() +
                            status.slice(1)}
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

      {/* Mobile order cards */}
      <section className="mobile-orders">
        {loading ? (
          <div className="dashboard-empty">Loading orders...</div>
        ) : filteredOrders.length === 0 ? (
          <div className="dashboard-empty">
            No orders found. Try changing your filters.
          </div>
        ) : (
          filteredOrders.map((order) => (
            <article
              className="mobile-order-card"
              key={String(order.id)}
            >
              <div className="mobile-order-top">
                <div>
                  <div className="dashboard-strong">
                    {getOrderNumber(order)}
                  </div>
                  <div className="dashboard-muted">
                    {formatDate(order.created_at)}
                  </div>
                  <div className="dashboard-muted">
                    {getCustomerName(order)}
                  </div>
                </div>

                <div style={{ textAlign: "right" }}>
                  <div className="dashboard-strong">
                    {money(getTotal(order))}
                  </div>
                  <div style={{ marginTop: 7 }}>
                    <span
                      className={`dashboard-status ${paymentClass(
                        order.payment_status,
                      )}`}
                    >
                      {order.payment_status || "pending"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mobile-order-bottom">
                <span className="dashboard-muted">Fulfilment</span>
                <span
                  className={`dashboard-status ${fulfilmentClass(
                    order.status,
                  )}`}
                >
                  {order.status || "pending"}
                </span>
              </div>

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
                aria-label={`Update status for ${getOrderNumber(order)}`}
              >
                {STATUS_OPTIONS.map((status) => (
                  <option key={status} value={status}>
                    Update: {status.charAt(0).toUpperCase() +
                      status.slice(1)}
                  </option>
                ))}
              </select>

              <div className="mobile-order-actions">
                <button
                  type="button"
                  className="dashboard-row-button"
                  onClick={() => setSelectedOrder(order)}
                >
                  View order details
                </button>
                <button
                  type="button"
                  className="dashboard-row-button"
                  onClick={() => void copyShippingDetails(order)}
                >
                  Copy address
                </button>
              </div>
            </article>
          ))
        )}
      </section>

      {/* Order details drawer */}
      {selectedOrder && (
        <div
          className="dashboard-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeDrawer();
            }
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
                <div className="eyebrow">Order details</div>
                <h2 id="order-details-title">
                  {getOrderNumber(selectedOrder)}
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
                Close ✕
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
                  className="dashboard-button dashboard-button-primary"
                  onClick={() => void copyShippingDetails(selectedOrder)}
                >
                  Copy shipping details
                </button>
              </div>
            </section>

            <section className="dashboard-section">
              <h3>Order items</h3>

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
              <h3>Delivery management</h3>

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
                Update delivery status
              </label>

              <select
                id="drawer-status"
                className="dashboard-drawer-status"
                value={
                  STATUS_OPTIONS.includes(
                    normalizeStatus(
                      selectedOrder.status,
                    ) as OrderStatus,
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

              {updatingId === String(selectedOrder.id) && (
                <div className="dashboard-muted">Saving status...</div>
              )}
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
