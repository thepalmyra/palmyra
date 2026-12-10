
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type AccessState = "checking" | "signed-out" | "forbidden" | "error" | "ready";
type ResourceState = "loading" | "ready" | "error";

type Order = {
  id: string;
  order_number?: string | number | null;
  created_at?: string | null;
  status?: string | null;
  payment_status?: string | null;
  subtotal?: number | string | null;
  platform_fee?: number | string | null;
  delivery_fee?: number | string | null;
  total_amount?: number | string | null;
  total?: number | string | null;
  customer_name?: string | null;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  items?: unknown;
};

type Product = {
  id: string;
  name?: string | null;
  price?: number | string | null;
  original_price?: number | string | null;
  is_active?: boolean | null;
  is_on_sale?: boolean | null;
  is_out_of_stock?: boolean | null;
  stock?: number | null;
};

type AdminVideo = {
  youtube_id: string;
  title: string;
  name?: string | null;
  category: string;
  featured: boolean;
  is_hidden: boolean;
};

type ApiResult = {
  ok: boolean;
  status?: number;
  data?: any;
  error?: string;
};

const supabase = createClient();

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);

const numeric = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const getTotal = (order: Order) =>
  numeric(order.total_amount ?? order.total ?? order.subtotal);

const getOrderNumber = (order: Order) =>
  order.order_number
    ? `#${order.order_number}`
    : `#${String(order.id || "").slice(0, 8)}`;

const getCustomerName = (order: Order) =>
  order.customer_name || order.name || order.email || "Customer";

const isPaid = (order: Order) =>
  ["paid", "captured", "success", "successful"].includes(
    String(order.payment_status || "").toLowerCase(),
  );

const formatDate = (value?: string | null) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

const getStatusClass = (value?: string | null) => {
  const status = String(value || "").toLowerCase();

  if (["paid", "captured", "success", "delivered"].includes(status)) {
    return "green";
  }

  if (["processing", "shipped"].includes(status)) {
    return "blue";
  }

  if (["cancelled", "failed", "refunded"].includes(status)) {
    return "red";
  }

  return "neutral";
};

const getErrorMessage = (data: any, fallback: string) =>
  typeof data?.error === "string" && data.error.trim()
    ? data.error
    : fallback;

async function readApiResponse(response: Response): Promise<ApiResult> {
  const data = await response.json().catch(() => ({}));

  return {
    ok: response.ok,
    status: response.status,
    data,
    error: getErrorMessage(data, `Request failed (${response.status}).`),
  };
}

function MetricCard({
  label,
  value,
  detail,
  icon,
  accent = "red",
}: {
  label: string;
  value: string;
  detail: string;
  icon: string;
  accent?: string;
}) {
  return (
    <article className={`metric-card accent-${accent}`}>
      <div className="metric-top">
        <span className="metric-label">{label}</span>
        <span className="metric-icon">{icon}</span>
      </div>

      <div className="metric-value">{value}</div>
      <div className="metric-detail">{detail}</div>
      <div className="metric-line" />
    </article>
  );
}

function SectionTitle({
  eyebrow,
  title,
  description,
  href,
  action = "Open section",
}: {
  eyebrow: string;
  title: string;
  description: string;
  href?: string;
  action?: string;
}) {
  return (
    <div className="section-title">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>

      {href && (
        <Link className="text-link" href={href}>
          {action} <span>↗</span>
        </Link>
      )}
    </div>
  );
}

function SectionCard({
  icon,
  title,
  description,
  href,
  stats,
  status,
}: {
  icon: string;
  title: string;
  description: string;
  href: string;
  stats: string[];
  status?: string;
}) {
  return (
    <Link href={href} className="section-card">
      <div className="section-card-top">
        <span className="section-icon">{icon}</span>
        {status && <span className="mini-status">{status}</span>}
      </div>

      <h3>{title}</h3>
      <p>{description}</p>

      <div className="section-stats">
        {stats.map((item) => (
          <span key={item}>{item}</span>
        ))}
      </div>

      <div className="section-card-bottom">
        <span>Manage {title}</span>
        <span className="section-arrow">↗</span>
      </div>
    </Link>
  );
}

function ResourceMessage({
  state,
  error,
}: {
  state: ResourceState;
  error: string;
}) {
  if (state === "loading") {
    return (
      <div className="resource-message">
        <span className="small-loader" />
        Loading live data...
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="resource-message resource-error">
        Data unavailable: {error || "Unable to load this section."}
      </div>
    );
  }

  return null;
}

export default function AdminDashboardPage() {
  const router = useRouter();

  const [access, setAccess] = useState<AccessState>("checking");

  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [videos, setVideos] = useState<AdminVideo[]>([]);

  const [orderState, setOrderState] = useState<ResourceState>("loading");
  const [productState, setProductState] = useState<ResourceState>("loading");
  const [videoState, setVideoState] = useState<ResourceState>("loading");

  const [orderError, setOrderError] = useState("");
  const [productError, setProductError] = useState("");
  const [videoError, setVideoError] = useState("");
  const [signOutError, setSignOutError] = useState("");

  const [totalOrderCount, setTotalOrderCount] = useState<number | null>(null);
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const [todayDate, setTodayDate] = useState<Date | null>(null);

  const [refreshing, setRefreshing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const loadOverview = useCallback(async (showRefresh = false) => {
    if (showRefresh) {
      setRefreshing(true);
    }

    setOrderState("loading");
    setProductState("loading");
    setVideoState("loading");

    setOrderError("");
    setProductError("");
    setVideoError("");

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError) {
        throw new Error(sessionError.message);
      }

      if (!session?.access_token) {
        setOrders([]);
        setProducts([]);
        setVideos([]);
        setTotalOrderCount(null);
        setAccess("signed-out");
        return;
      }

      const headers = {
        Authorization: `Bearer ${session.access_token}`,
      };

      const requests = await Promise.allSettled([
        fetch("/api/admin/orders?page=1&limit=500", {
          headers,
          cache: "no-store",
        }),
        fetch("/api/admin/products", {
          headers,
          cache: "no-store",
        }),
        fetch("/api/admin/videos", {
          headers,
          cache: "no-store",
        }),
      ]);

      const [ordersRequest, productsRequest, videosRequest] = requests;

      const allRequests = [
        ordersRequest,
        productsRequest,
        videosRequest,
      ];

      const authFailures = allRequests
        .filter(
          (request): request is PromiseFulfilledResult<Response> =>
            request.status === "fulfilled",
        )
        .map((request) => request.value.status);

      if (authFailures.includes(401)) {
        setOrders([]);
        setProducts([]);
        setVideos([]);
        setTotalOrderCount(null);
        setAccess("signed-out");
        return;
      }

      if (authFailures.includes(403)) {
        setOrders([]);
        setProducts([]);
        setVideos([]);
        setTotalOrderCount(null);
        setAccess("forbidden");
        return;
      }

      const parseRequest = async (
        request: PromiseSettledResult<Response>,
      ): Promise<ApiResult> => {
        if (request.status === "rejected") {
          return {
            ok: false,
            error:
              request.reason instanceof Error
                ? request.reason.message
                : "Network request failed.",
          };
        }

        return readApiResponse(request.value);
      };

      const [ordersResult, productsResult, videosResult] =
        await Promise.all([
          parseRequest(ordersRequest),
          parseRequest(productsRequest),
          parseRequest(videosRequest),
        ]);

      // Orders
      if (ordersResult.ok) {
        const orderData = ordersResult.data;

        const orderList = Array.isArray(orderData)
          ? orderData
          : Array.isArray(orderData?.orders)
            ? orderData.orders
            : [];

        setOrders(orderList);

        const rawTotal = orderData?.pagination?.total;

        const parsedTotal =
          rawTotal === null || rawTotal === undefined || rawTotal === ""
            ? Number.NaN
            : Number(rawTotal);

        setTotalOrderCount(
          Number.isFinite(parsedTotal) ? parsedTotal : orderList.length,
        );

        setOrderState("ready");
      } else {
        setOrders([]);
        setTotalOrderCount(null);
        setOrderState("error");
        setOrderError(ordersResult.error || "Unable to load orders.");
      }

      // Products
      const productList = Array.isArray(productsResult.data)
        ? productsResult.data
        : productsResult.data?.products;

      if (productsResult.ok && Array.isArray(productList)) {
        setProducts(productList);
        setProductState("ready");
      } else {
        setProducts([]);
        setProductState("error");
        setProductError(
          productsResult.error ||
            getErrorMessage(
              productsResult.data,
              "Unable to load products.",
            ),
        );
      }

      // Videos
      const videoList = Array.isArray(videosResult.data)
        ? videosResult.data
        : videosResult.data?.videos;

      if (videosResult.ok && Array.isArray(videoList)) {
        setVideos(videoList);
        setVideoState("ready");
      } else {
        setVideos([]);
        setVideoState("error");
        setVideoError(
          videosResult.error ||
            getErrorMessage(
              videosResult.data,
              "Unable to load videos.",
            ),
        );
      }

      setAccess("ready");
      setLoadedAt(new Date());
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to load dashboard.";

      setOrders([]);
      setProducts([]);
      setVideos([]);
      setTotalOrderCount(null);

      setOrderState("error");
      setProductState("error");
      setVideoState("error");

      setOrderError(message);
      setProductError(message);
      setVideoError(message);

      setAccess("error");
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    setTodayDate(new Date());

    void loadOverview();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        setOrders([]);
        setProducts([]);
        setVideos([]);
        setTotalOrderCount(null);
        setAccess("signed-out");
      } else if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED"
      ) {
        void loadOverview();
      }
    });

    return () => subscription.unsubscribe();
  }, [loadOverview]);

  const handleSignOut = async () => {
    setSigningOut(true);
    setSignOutError("");

    try {
      const { error } = await supabase.auth.signOut();

      if (error) {
        throw error;
      }

      router.replace("/login?next=/admin");
      router.refresh();
    } catch (error) {
      setSignOutError(
        error instanceof Error
          ? error.message
          : "Unable to sign out.",
      );
    } finally {
      setSigningOut(false);
    }
  };

  const todayKey = todayDate
    ? todayDate.toLocaleDateString("en-CA")
    : "";

  const metrics = useMemo(() => {
    const todayOrders = orders.filter((order) => {
      if (!order.created_at || !todayKey) return false;

      const date = new Date(order.created_at);

      return (
        !Number.isNaN(date.getTime()) &&
        date.toLocaleDateString("en-CA") === todayKey
      );
    });

    const todayPaidRevenue = todayOrders
      .filter(isPaid)
      .reduce((sum, order) => sum + getTotal(order), 0);

    const awaiting = orders.filter((order) =>
      ["pending", "processing"].includes(
        String(order.status || "").toLowerCase(),
      ),
    );

    const unpaid = orders.filter(
      (order) =>
        !isPaid(order) &&
        !["cancelled", "refunded"].includes(
          String(order.status || "").toLowerCase(),
        ),
    );

    return {
      todayOrders: todayOrders.length,
      todayPaidRevenue,
      awaiting: awaiting.length,
      unpaid: unpaid.length,
    };
  }, [orders, todayKey]);

  const productMetrics = useMemo(
    () => ({
      total: products.length,

      sale: products.filter((product) => {
        if (product.is_on_sale === true) return true;

        const mrp = numeric(product.original_price);
        const sellingPrice = numeric(product.price);

        return mrp > 0 && sellingPrice > 0 && sellingPrice < mrp;
      }).length,

      outOfStock: products.filter(
        (product) =>
          product.is_out_of_stock === true ||
          (product.stock !== null &&
            product.stock !== undefined &&
            numeric(product.stock) <= 0),
      ).length,
    }),
    [products],
  );

  const videoMetrics = useMemo(
    () => ({
      total: videos.length,
      visible: videos.filter((video) => !video.is_hidden).length,
      hidden: videos.filter((video) => video.is_hidden).length,
      featured: videos.filter((video) => video.featured).length,
    }),
    [videos],
  );

  const attentionOrders = useMemo(() => {
    return orders
      .filter((order) => {
        const status = String(order.status || "").toLowerCase();

        if (["cancelled", "refunded"].includes(status)) {
          return false;
        }

        return (
          !isPaid(order) ||
          ["pending", "processing"].includes(status)
        );
      })
      .sort(
        (a, b) =>
          new Date(b.created_at || 0).getTime() -
          new Date(a.created_at || 0).getTime(),
      )
      .slice(0, 5);
  }, [orders]);

  const recentOrders = useMemo(() => {
    return [...orders]
      .sort(
        (a, b) =>
          new Date(b.created_at || 0).getTime() -
          new Date(a.created_at || 0).getTime(),
      )
      .slice(0, 6);
  }, [orders]);

  const weeklyActivity = useMemo(() => {
    if (!todayDate) return [];

    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(todayDate);

      date.setDate(date.getDate() - (6 - index));

      const key = date.toLocaleDateString("en-CA");

      const count = orders.filter((order) => {
        if (!order.created_at) return false;

        const orderDate = new Date(order.created_at);

        return (
          !Number.isNaN(orderDate.getTime()) &&
          orderDate.toLocaleDateString("en-CA") === key
        );
      }).length;

      return {
        label: date.toLocaleDateString("en-IN", {
          weekday: "short",
        }),
        count,
      };
    });
  }, [orders, todayDate]);

  const maxActivity = Math.max(
    1,
    ...weeklyActivity.map((day) => day.count),
  );

  if (access !== "ready") {
    const signedOut = access === "signed-out";
    const forbidden = access === "forbidden";
    const checking = access === "checking";

    return (
      <main className="auth-screen">
        <div className="auth-card">
          <div className="auth-brand">
            PALMYRA<span>.</span>
          </div>

          <div className="auth-eyebrow">
            ADMIN CONTROL CENTER
          </div>

          {checking ? (
            <>
              <div className="loader" />
              <h1>Preparing your dashboard</h1>
              <p>
                Verifying administrator access and loading your workspace.
              </p>
            </>
          ) : signedOut ? (
            <>
              <div className="auth-symbol">↗</div>
              <h1>Sign in to continue</h1>
              <p>
                Your administrator session is required to access this
                dashboard.
              </p>

              <Link
                className="primary-button"
                href="/login?next=/admin"
              >
                Sign in to Admin →
              </Link>
            </>
          ) : forbidden ? (
            <>
              <div className="auth-symbol">!</div>
              <h1>Administrator access only</h1>
              <p>
                This account is not authorized to access the Palmyra
                Admin Center.
              </p>

              <Link
                className="primary-button"
                href="/login?next=/admin"
              >
                Return to sign in →
              </Link>
            </>
          ) : (
            <>
              <div className="auth-symbol">!</div>
              <h1>Dashboard unavailable</h1>
              <p>
                {orderError ||
                  "Something went wrong while loading the dashboard."}
              </p>

              <button
                className="primary-button"
                onClick={() => void loadOverview()}
              >
                Try again
              </button>
            </>
          )}

          <Link className="back-link" href="/">
            ← Back to Palmyra
          </Link>
        </div>

        <style jsx>{`
          .auth-screen {
            min-height: 100vh;
            display: grid;
            place-items: center;
            padding: 24px;
            box-sizing: border-box;
            background:
              radial-gradient(
                ellipse at 50% 0%,
                rgba(239, 48, 56, 0.12),
                transparent 55%
              ),
              #08090b;
            color: #fff;
            font-family: Arial, sans-serif;
          }

          .auth-card {
            width: 100%;
            max-width: 440px;
            padding: 44px;
            border: 1px solid #303139;
            border-radius: 22px;
            background: #111216;
            text-align: center;
            box-sizing: border-box;
            box-shadow: 0 25px 90px rgba(0, 0, 0, 0.4);
          }

          .auth-brand {
            font-size: 32px;
            font-weight: 950;
            letter-spacing: 3px;
          }

          .auth-brand span {
            color: #ef3038;
          }

          .auth-eyebrow {
            margin: 11px 0 35px;
            color: #85868d;
            font-size: 10px;
            letter-spacing: 2.5px;
          }

          .auth-card h1 {
            margin: 15px 0 10px;
            font-size: 25px;
          }

          .auth-card p {
            color: #a0a1a8;
            font-size: 14px;
            line-height: 1.8;
          }

          .auth-symbol {
            width: 48px;
            height: 48px;
            display: grid;
            place-items: center;
            margin: 0 auto;
            border: 1px solid #71313a;
            border-radius: 15px;
            background: #251115;
            color: #ff6878;
            font-size: 23px;
            font-weight: 900;
          }

          .primary-button {
            display: inline-flex;
            justify-content: center;
            margin-top: 18px;
            padding: 14px 21px;
            border: 1px solid #ef3038;
            border-radius: 10px;
            background: #ef3038;
            color: #fff;
            font-size: 13px;
            font-weight: 800;
            text-decoration: none;
            cursor: pointer;
          }

          .back-link {
            display: block;
            margin-top: 30px;
            color: #9b9ca3;
            font-size: 12px;
            text-decoration: none;
          }

          .loader {
            width: 32px;
            height: 32px;
            margin: 0 auto 20px;
            border: 3px solid #303138;
            border-top-color: #ef3038;
            border-radius: 50%;
            animation: auth-spin 0.8s linear infinite;
          }

          @keyframes auth-spin {
            to {
              transform: rotate(360deg);
            }
          }

          @media (max-width: 480px) {
            .auth-card {
              padding: 30px 21px;
            }
          }
        `}</style>
      </main>
    );
  }

  return (
    <main className="dashboard admin-page">
      <style jsx global>{`
        .dashboard {
          --admin-red: #ef3038;
          --admin-red-light: #ff6872;
          --admin-bg: #08090b;
          --admin-panel: #111216;
          --admin-panel-light: #17181d;
          --admin-border: #2c2e35;
          --admin-text: #f5f5f6;
          --admin-muted: #92939b;

          min-height: 100vh;
          padding: 30px;
          box-sizing: border-box;
          background: var(--admin-bg);
          color: var(--admin-text);
          font-family: Arial, Helvetica, sans-serif;
        }

        .dashboard *,
        .dashboard *::before,
        .dashboard *::after {
          box-sizing: border-box;
        }

        .dashboard .container {
          width: 100%;
          max-width: 1500px;
          margin: 0 auto;
        }

        .dashboard .topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
          margin-bottom: 27px;
        }

        .dashboard .brand {
          font-size: 28px;
          font-weight: 950;
          letter-spacing: 2.5px;
        }

        .dashboard .brand span {
          color: var(--admin-red);
        }

        .dashboard .brand-caption {
          margin-top: 6px;
          color: #777982;
          font-size: 10px;
          letter-spacing: 2px;
          text-transform: uppercase;
        }

        .dashboard .top-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 9px;
        }

        .dashboard .button {
          display: inline-flex;
          min-height: 42px;
          align-items: center;
          justify-content: center;
          padding: 10px 16px;
          border: 1px solid #383a42;
          border-radius: 9px;
          background: #15161a;
          color: #eee;
          font-size: 12px;
          font-weight: 750;
          text-decoration: none;
          cursor: pointer;
          transition:
            background 0.2s,
            border-color 0.2s,
            transform 0.2s;
        }

        .dashboard .button:hover {
          border-color: var(--admin-red);
          background: #1c1d22;
          transform: translateY(-1px);
        }

        .dashboard .button-primary {
          border-color: var(--admin-red);
          background: var(--admin-red);
          color: #fff;
        }

        .dashboard .button-primary:hover {
          border-color: #ff5059;
          background: #d9232c;
        }

        .dashboard .button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
          transform: none;
        }

        .dashboard .welcome {
          position: relative;
          overflow: hidden;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 25px;
          padding: 34px;
          border: 1px solid #383039;
          border-radius: 19px;
          background:
            radial-gradient(
              ellipse at 90% 0%,
              rgba(239, 48, 56, 0.19),
              transparent 42%
            ),
            linear-gradient(120deg, #19191f, #101115);
          box-shadow: 0 15px 45px rgba(0, 0, 0, 0.16);
        }

        .dashboard .welcome::after {
          position: absolute;
          right: -55px;
          bottom: -110px;
          width: 280px;
          height: 280px;
          border: 1px solid rgba(239, 48, 56, 0.12);
          border-radius: 50%;
          content: "";
          pointer-events: none;
        }

        .dashboard .welcome-copy {
          position: relative;
          z-index: 1;
        }

        .dashboard .eyebrow {
          color: var(--admin-red-light);
          font-size: 10px;
          font-weight: 850;
          letter-spacing: 2.2px;
          text-transform: uppercase;
        }

        .dashboard .welcome h1 {
          margin: 12px 0 9px;
          font-size: clamp(28px, 4vw, 42px);
          letter-spacing: -1.6px;
          line-height: 1.15;
        }

        .dashboard .welcome p {
          max-width: 650px;
          margin: 0;
          color: #a2a3aa;
          font-size: 13px;
          line-height: 1.8;
        }

        .dashboard .welcome-meta {
          position: relative;
          z-index: 1;
          flex-shrink: 0;
          color: #92939b;
          font-size: 11px;
          line-height: 2;
          text-align: right;
        }

        .dashboard .live-dot {
          display: inline-block;
          width: 7px;
          height: 7px;
          margin-right: 7px;
          border-radius: 50%;
          background: #45c987;
          box-shadow: 0 0 12px rgba(69, 201, 135, 0.5);
        }

        .dashboard .metrics {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 14px;
          margin: 19px 0;
        }

        .dashboard .metric-card {
          position: relative;
          overflow: hidden;
          min-width: 0;
          padding: 21px;
          border: 1px solid var(--admin-border);
          border-radius: 14px;
          background: linear-gradient(145deg, #18191e, #101115);
          transition:
            transform 0.2s,
            border-color 0.2s;
        }

        .dashboard .metric-card:hover {
          transform: translateY(-2px);
          border-color: #49404a;
        }

        .dashboard .metric-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }

        .dashboard .metric-label {
          color: #a0a1a8;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1px;
        }

        .dashboard .metric-icon {
          display: grid;
          width: 34px;
          height: 34px;
          place-items: center;
          border: 1px solid #383941;
          border-radius: 10px;
          background: #202127;
          color: #f3f3f4;
          font-size: 15px;
        }

        .dashboard .metric-value {
          margin-top: 18px;
          font-size: clamp(23px, 3vw, 31px);
          font-weight: 850;
          letter-spacing: -1px;
          overflow-wrap: anywhere;
        }

        .dashboard .metric-detail {
          margin-top: 7px;
          color: #85868e;
          font-size: 11px;
          line-height: 1.6;
        }

        .dashboard .metric-line {
          position: absolute;
          right: 0;
          bottom: 0;
          left: 0;
          height: 2px;
          background: var(--admin-red);
          opacity: 0.9;
        }

        .dashboard .accent-green .metric-line {
          background: #36bd80;
        }

        .dashboard .accent-blue .metric-line {
          background: #478ce8;
        }

        .dashboard .accent-white .metric-line {
          background: #b9bbc4;
        }

        .dashboard .section {
          margin-top: 29px;
        }

        .dashboard .section-title {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 18px;
          margin-bottom: 16px;
        }

        .dashboard .section-title h2 {
          margin: 7px 0 5px;
          font-size: 22px;
          letter-spacing: -0.5px;
        }

        .dashboard .section-title p {
          margin: 0;
          color: #8f9098;
          font-size: 12px;
          line-height: 1.7;
        }

        .dashboard .text-link {
          flex-shrink: 0;
          color: #ff7b86;
          font-size: 12px;
          font-weight: 750;
          text-decoration: none;
        }

        .dashboard .text-link:hover {
          color: #fff;
        }

        .dashboard .text-link span {
          margin-left: 4px;
        }

        .dashboard .section-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 14px;
        }

        .dashboard .section-card {
          display: flex;
          min-width: 0;
          flex-direction: column;
          padding: 19px;
          border: 1px solid var(--admin-border);
          border-radius: 14px;
          background: #121318;
          color: inherit;
          text-decoration: none;
          transition:
            border-color 0.2s,
            transform 0.2s,
            background 0.2s;
        }

        .dashboard .section-card:hover {
          border-color: #94313d;
          background: #17171d;
          transform: translateY(-3px);
        }

        .dashboard .section-card-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }

        .dashboard .section-icon {
          display: grid;
          width: 41px;
          height: 41px;
          place-items: center;
          border: 1px solid #3c343b;
          border-radius: 11px;
          background: #21191e;
          color: #ff7882;
          font-size: 18px;
        }

        .dashboard .mini-status {
          color: #8e9098;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 1px;
          text-transform: uppercase;
        }

        .dashboard .section-card h3 {
          margin: 18px 0 7px;
          font-size: 17px;
        }

        .dashboard .section-card p {
          min-height: 55px;
          margin: 0;
          color: #92939a;
          font-size: 11px;
          line-height: 1.75;
        }

        .dashboard .section-stats {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-top: 15px;
        }

        .dashboard .section-stats span {
          padding: 6px 8px;
          border: 1px solid #34363c;
          border-radius: 6px;
          background: #1a1b20;
          color: #c5c6cc;
          font-size: 10px;
        }

        .dashboard .section-card-bottom {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-top: 18px;
          padding-top: 13px;
          border-top: 1px solid #2c2e34;
          color: #ff7b86;
          font-size: 11px;
          font-weight: 750;
        }

        .dashboard .section-arrow {
          font-size: 15px;
          transition: transform 0.2s;
        }

        .dashboard .section-card:hover .section-arrow {
          transform: translate(2px, -2px);
        }

        .dashboard .two-column {
          display: grid;
          grid-template-columns: minmax(0, 1.35fr) minmax(300px, 0.85fr);
          gap: 15px;
        }

        .dashboard .panel {
          min-width: 0;
          padding: 22px;
          border: 1px solid var(--admin-border);
          border-radius: 15px;
          background: var(--admin-panel);
        }

        .dashboard .panel-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 19px;
        }

        .dashboard .panel-head h3 {
          margin: 0;
          font-size: 16px;
        }

        .dashboard .panel-head a {
          color: #ff7b86;
          font-size: 11px;
          font-weight: 750;
          text-decoration: none;
        }

        .dashboard .panel-head a:hover {
          color: #fff;
        }

        .dashboard .activity-chart {
          display: flex;
          height: 175px;
          align-items: flex-end;
          justify-content: space-around;
          gap: 12px;
          padding: 10px 5px 0;
          border-bottom: 1px solid #34363c;
        }

        .dashboard .activity-day {
          display: flex;
          height: 100%;
          flex: 1;
          flex-direction: column;
          align-items: center;
          justify-content: flex-end;
          gap: 8px;
        }

        .dashboard .activity-count {
          color: #bcbec5;
          font-size: 10px;
        }

        .dashboard .activity-bar {
          width: min(34px, 70%);
          min-height: 4px;
          border-radius: 6px 6px 0 0;
          background: linear-gradient(180deg, #fa5262, #a91c2b);
          transition: height 0.3s ease;
        }

        .dashboard .activity-label {
          color: #85868e;
          font-size: 10px;
        }

        .dashboard .attention-list {
          display: flex;
          flex-direction: column;
          gap: 9px;
        }

        .dashboard .attention-item {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 12px;
          border: 1px solid #2e3036;
          border-radius: 9px;
          background: #17181d;
          color: inherit;
          text-decoration: none;
          transition: border-color 0.2s;
        }

        .dashboard .attention-item:hover {
          border-color: #8e343e;
        }

        .dashboard .attention-main {
          min-width: 0;
        }

        .dashboard .attention-number {
          font-size: 12px;
          font-weight: 800;
        }

        .dashboard .attention-customer {
          margin-top: 5px;
          overflow: hidden;
          color: #92939a;
          font-size: 10px;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .dashboard .status {
          flex-shrink: 0;
          padding: 5px 8px;
          border: 1px solid #3c3e45;
          border-radius: 20px;
          color: #c5c6cc;
          font-size: 9px;
          font-weight: 800;
          text-transform: uppercase;
        }

        .dashboard .status.green {
          border-color: #245c42;
          background: #10251b;
          color: #8ce0b2;
        }

        .dashboard .status.blue {
          border-color: #284d78;
          background: #111d2c;
          color: #8bbcff;
        }

        .dashboard .status.red {
          border-color: #71313a;
          background: #291317;
          color: #ff9ca6;
        }

        .dashboard .status.neutral {
          background: #1c1d22;
        }

        .dashboard .table-wrap {
          overflow-x: auto;
          border: 1px solid #292b31;
          border-radius: 9px;
        }

        .dashboard table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
          white-space: nowrap;
        }

        .dashboard th {
          padding: 13px 12px;
          border-bottom: 1px solid #34363c;
          background: #17181d;
          color: #85868e;
          font-size: 9px;
          letter-spacing: 1px;
          text-transform: uppercase;
        }

        .dashboard td {
          padding: 14px 12px;
          border-bottom: 1px solid #27292f;
          color: #d5d6dc;
          font-size: 11px;
        }

        .dashboard tbody tr {
          transition: background 0.15s;
        }

        .dashboard tbody tr:hover {
          background: #191a20;
        }

        .dashboard tbody tr:last-child td {
          border-bottom: 0;
        }

        .dashboard .order-id {
          color: #fff;
          font-weight: 800;
        }

        .dashboard .customer {
          color: #aaaab2;
        }

        .dashboard .amount {
          font-weight: 800;
        }

        .dashboard .empty {
          padding: 27px 12px;
          color: #8f9098;
          font-size: 12px;
          line-height: 1.7;
          text-align: center;
        }

        .dashboard .resource-message {
          display: flex;
          align-items: center;
          gap: 9px;
          margin-top: 12px;
          color: #92939a;
          font-size: 11px;
          line-height: 1.6;
        }

        .dashboard .resource-error {
          color: #ff9ca6;
        }

        .dashboard .small-loader {
          display: inline-block;
          width: 12px;
          height: 12px;
          flex-shrink: 0;
          border: 2px solid #41434b;
          border-top-color: var(--admin-red);
          border-radius: 50%;
          animation: dashboard-spin 0.7s linear infinite;
        }

        .dashboard .signout-error {
          margin: -12px 0 18px;
          color: #ff9ca6;
          font-size: 12px;
          line-height: 1.6;
        }

        .dashboard .footnote {
          margin-top: 13px;
          color: #777982;
          font-size: 10px;
          line-height: 1.7;
        }

        .dashboard .footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 15px;
          margin-top: 31px;
          padding-top: 19px;
          border-top: 1px solid #27292f;
          color: #777982;
          font-size: 10px;
        }

        .dashboard .footer a {
          color: #c4c5cb;
          text-decoration: none;
        }

        .dashboard .footer a:hover {
          color: #ff7b86;
        }

        @keyframes dashboard-spin {
          to {
            transform: rotate(360deg);
          }
        }

        @media (max-width: 1100px) {
          .dashboard .metrics,
          .dashboard .section-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 800px) {
          .dashboard .two-column {
            grid-template-columns: 1fr;
          }
        }

        @media (max-width: 600px) {
          .dashboard {
            padding: 17px 12px;
          }

          .dashboard .topbar,
          .dashboard .welcome,
          .dashboard .section-title,
          .dashboard .footer {
            align-items: flex-start;
            flex-direction: column;
          }

          .dashboard .top-actions {
            width: 100%;
          }

          .dashboard .top-actions .button {
            flex: 1;
          }

          .dashboard .welcome {
            padding: 23px 19px;
          }

          .dashboard .welcome-meta {
            text-align: left;
          }

          .dashboard .metrics {
            gap: 9px;
          }

          .dashboard .metric-card {
            padding: 14px;
          }

          .dashboard .metric-value {
            font-size: 24px;
          }

          .dashboard .section-grid {
            gap: 9px;
          }

          .dashboard .section-card {
            padding: 14px;
          }

          .dashboard .section-card p {
            min-height: 65px;
          }

          .dashboard .panel {
            padding: 15px;
          }

          .dashboard .text-link {
            margin-top: 3px;
          }

          .dashboard .activity-chart {
            gap: 5px;
          }

          .dashboard .footer {
            line-height: 1.8;
          }
        }

        @media (max-width: 370px) {
          .dashboard .metrics,
          .dashboard .section-grid {
            grid-template-columns: 1fr;
          }

          .dashboard .section-card p {
            min-height: 0;
          }

          .dashboard .top-actions {
            flex-direction: column;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .dashboard *,
          .dashboard *::before,
          .dashboard *::after {
            scroll-behavior: auto !important;
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
            transition-duration: 0.01ms !important;
          }
        }
      `}</style>

      <div className="container">
        <header className="topbar">
          <div>
            <div className="brand">
              PALMYRA<span>.</span>
            </div>

            <div className="brand-caption">
              Administrator control center
            </div>
          </div>

          <div className="top-actions">
            <Link className="button" href="/">
              View website ↗
            </Link>

            <button
              className="button"
              onClick={() => void loadOverview(true)}
              disabled={refreshing}
            >
              {refreshing ? "Refreshing..." : "↻ Refresh"}
            </button>

            <button
              className="button button-primary"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
            >
              {signingOut ? "Signing out..." : "Sign out"}
            </button>
          </div>
        </header>

        {signOutError && (
          <div className="signout-error">
            Sign-out failed: {signOutError}
          </div>
        )}

        <section className="welcome">
          <div className="welcome-copy">
            <div className="eyebrow">
              PALMYRA / ADMIN OVERVIEW
            </div>

            <h1>Welcome to your command center.</h1>

            <p>
              Monitor orders, manage your product catalogue, control
              your video library and access your business analytics
              from one place.
            </p>
          </div>

          <div className="welcome-meta">
            <div>
              <span className="live-dot" />
              Administrator session active
            </div>

            <div>
              Last updated:{" "}
              {loadedAt
                ? formatDate(loadedAt.toISOString())
                : "Loading..."}
            </div>
          </div>
        </section>

        <section className="metrics">
          <MetricCard
            label="TOTAL ORDERS"
            value={
              orderState === "ready"
                ? String(totalOrderCount ?? orders.length)
                : "—"
            }
            detail="Total reported by the orders API"
            icon="▤"
            accent="white"
          />

          <MetricCard
            label="TODAY'S ORDERS"
            value={
              orderState === "ready"
                ? String(metrics.todayOrders)
                : "—"
            }
            detail="Orders created today"
            icon="↗"
            accent="blue"
          />

          <MetricCard
            label="TODAY'S PAID REVENUE"
            value={
              orderState === "ready"
                ? money(metrics.todayPaidRevenue)
                : "—"
            }
            detail="Paid orders in the loaded order list"
            icon="₹"
            accent="green"
          />

          <MetricCard
            label="AWAITING FULFILMENT"
            value={
              orderState === "ready"
                ? String(metrics.awaiting)
                : "—"
            }
            detail="Pending or processing orders loaded"
            icon="◷"
            accent="red"
          />
        </section>

        <section className="section">
          <SectionTitle
            eyebrow="Management workspace"
            title="Your Palmyra operations"
            description="Live summaries from your existing Admin sections. Open any section to manage its records."
          />

          <div className="section-grid">
            <SectionCard
              icon="▤"
              title="Orders"
              description="Review customer orders, payment status, delivery information and fulfilment."
              href="/admin/orders"
              status={
                orderState === "ready"
                  ? "Live data"
                  : "Data unavailable"
              }
              stats={[
                `${orderState === "ready" ? orders.length : "—"} loaded`,
                `${orderState === "ready" ? metrics.unpaid : "—"} unpaid`,
                `${orderState === "ready" ? metrics.awaiting : "—"} pending`,
              ]}
            />

            <SectionCard
              icon="◈"
              title="Products"
              description="Add and edit products, manage prices, offers, images and stock availability."
              href="/admin/products"
              status={
                productState === "ready"
                  ? "Live data"
                  : "Data unavailable"
              }
              stats={[
                `${productState === "ready" ? productMetrics.total : "—"} total`,
                `${productState === "ready" ? productMetrics.sale : "—"} on sale`,
                `${productState === "ready" ? productMetrics.outOfStock : "—"} out of stock`,
              ]}
            />

            <SectionCard
              icon="▷"
              title="Videos"
              description="Manage YouTube videos, categories, featured content and visibility."
              href="/admin/videos"
              status={
                videoState === "ready"
                  ? "Live data"
                  : "Data unavailable"
              }
              stats={[
                `${videoState === "ready" ? videoMetrics.total : "—"} total`,
                `${videoState === "ready" ? videoMetrics.visible : "—"} visible`,
                `${videoState === "ready" ? videoMetrics.hidden : "—"} hidden`,
              ]}
            />

            <SectionCard
              icon="▥"
              title="Analytics"
              description="Open the dedicated business reporting and performance workspace."
              href="/admin/analytics"
              status="Analytics workspace"
              stats={[
                "Business reports",
                "Order performance",
                "Financial overview",
              ]}
            />
          </div>

          <ResourceMessage
            state={orderState}
            error={orderError}
          />

          <ResourceMessage
            state={productState}
            error={productError}
          />

          <ResourceMessage
            state={videoState}
            error={videoError}
          />
        </section>

        <section className="section two-column">
          <div className="panel">
            <div className="panel-head">
              <h3>Order activity</h3>
              <Link href="/admin/orders">
                View all orders →
              </Link>
            </div>

            {orderState !== "ready" ? (
              <ResourceMessage
                state={orderState}
                error={orderError}
              />
            ) : weeklyActivity.length === 0 ? (
              <div className="empty">
                Preparing order activity...
              </div>
            ) : (
              <>
                <div className="activity-chart">
                  {weeklyActivity.map((day, index) => (
                    <div
                      className="activity-day"
                      key={`${day.label}-${index}`}
                    >
                      <span className="activity-count">
                        {day.count}
                      </span>

                      <div
                        className="activity-bar"
                        style={{
                          height: `${Math.max(
                            4,
                            (day.count / maxActivity) * 105,
                          )}px`,
                          opacity: day.count === 0 ? 0.3 : 1,
                        }}
                      />

                      <span className="activity-label">
                        {day.label}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="footnote">
                  Orders created over the last seven days,
                  based on the latest orders returned by your API.
                </div>
              </>
            )}
          </div>

          <div className="panel">
            <div className="panel-head">
              <h3>Needs attention</h3>
              <Link href="/admin/orders">
                Manage orders →
              </Link>
            </div>

            {orderState !== "ready" ? (
              <ResourceMessage
                state={orderState}
                error={orderError}
              />
            ) : attentionOrders.length === 0 ? (
              <div className="empty">
                No unpaid or pending orders found in the loaded order list.
              </div>
            ) : (
              <div className="attention-list">
                {attentionOrders.map((order) => (
                  <Link
                    href="/admin/orders"
                    className="attention-item"
                    key={order.id}
                  >
                    <div className="attention-main">
                      <div className="attention-number">
                        {getOrderNumber(order)}
                      </div>

                      <div className="attention-customer">
                        {getCustomerName(order)}
                      </div>
                    </div>

                    <span
                      className={`status ${getStatusClass(order.status)}`}
                    >
                      {order.status || "Pending"}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="section panel">
          <div className="panel-head">
            <h3>Recent orders</h3>
            <Link href="/admin/orders">
              Open order management →
            </Link>
          </div>

          {orderState !== "ready" ? (
            <ResourceMessage
              state={orderState}
              error={orderError}
            />
          ) : recentOrders.length === 0 ? (
            <div className="empty">
              No orders are available yet.
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Customer</th>
                    <th>Date</th>
                    <th>Payment</th>
                    <th>Order status</th>
                    <th>Total</th>
                  </tr>
                </thead>

                <tbody>
                  {recentOrders.map((order) => (
                    <tr key={order.id}>
                      <td className="order-id">
                        {getOrderNumber(order)}
                      </td>

                      <td className="customer">
                        {getCustomerName(order)}
                      </td>

                      <td>{formatDate(order.created_at)}</td>

                      <td>
                        <span
                          className={`status ${getStatusClass(
                            order.payment_status,
                          )}`}
                        >
                          {order.payment_status || "Unpaid"}
                        </span>
                      </td>

                      <td>
                        <span
                          className={`status ${getStatusClass(
                            order.status,
                          )}`}
                        >
                          {order.status || "Pending"}
                        </span>
                      </td>

                      <td className="amount">
                        {money(getTotal(order))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="footnote">
            Revenue and recent activity are calculated from the orders
            loaded by the Admin API. The order list is limited to the
            latest 500 records; the total order count uses the API
            pagination total when available.
          </div>
        </section>

        <footer className="footer">
          <span>
            PALMYRA ADMIN CENTER · PRIVATE WORKSPACE
          </span>

          <Link href="/">
            Return to Palmyra website ↗
          </Link>
        </footer>
      </div>
    </main>
  );
}
