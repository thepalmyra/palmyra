"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type AccessState =
  | "checking"
  | "signed-out"
  | "forbidden"
  | "error"
  | "ready";

type ResourceState = "loading" | "ready" | "error";

type Order = {
  id: string;
  order_number?: string | number | null;
  created_at?: string | null;
  status?: string | null;
  payment_status?: string | null;
  subtotal?: number | string | null;
  total_amount?: number | string | null;
  total?: number | string | null;
  customer_name?: string | null;
  name?: string | null;
  email?: string | null;
};

type Product = {
  id: string;
  name?: string | null;
  price?: number | string | null;
  original_price?: number | string | null;
  is_on_sale?: boolean | null;
  is_out_of_stock?: boolean | null;
  stock?: number | null;
};

type AdminVideo = {
  youtube_id: string;
  title?: string;
  category?: string;
  featured?: boolean;
  is_hidden?: boolean;
};

type LocalVideo = {
  id: string;
  title?: string;
  is_hidden?: boolean;
};

type ApiResult = {
  ok: boolean;
  status: number;
  data: any;
  error: string;
};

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

const statusClass = (value?: string | null) => {
  const status = String(value || "").toLowerCase();

  if (
    ["paid", "captured", "success", "delivered"].includes(status)
  ) {
    return "success";
  }

  if (["processing", "shipped"].includes(status)) {
    return "info";
  }

  if (["cancelled", "failed", "refunded"].includes(status)) {
    return "danger";
  }

  return "neutral";
};

async function readResponse(response: Response): Promise<ApiResult> {
  const data = await response.json().catch(() => ({}));

  return {
    ok: response.ok,
    status: response.status,
    data,
    error:
      typeof data?.error === "string"
        ? data.error
        : `Request failed (${response.status}).`,
  };
}

function SectionCard({
  icon,
  number,
  title,
  description,
  href,
  details,
  accent = "red",
}: {
  icon: string;
  number: string;
  title: string;
  description: string;
  href: string;
  details: string[];
  accent?: string;
}) {
  return (
    <Link href={href} className={`management-card accent-${accent}`}>
      <div className="management-card-top">
        <span className="management-icon">{icon}</span>
        <span className="management-number">{number}</span>
      </div>

      <h3>{title}</h3>
      <p>{description}</p>

      <div className="management-details">
        {details.map((detail, index) => (
          <span key={`${detail}-${index}`}>{detail}</span>
        ))}
      </div>

      <div className="management-card-footer">
        <span>Open {title}</span>
        <span className="arrow">↗</span>
      </div>
    </Link>
  );
}

function MetricCard({
  label,
  value,
  description,
  icon,
  accent = "red",
}: {
  label: string;
  value: string;
  description: string;
  icon: string;
  accent?: string;
}) {
  return (
    <article className={`metric-card metric-${accent}`}>
      <div className="metric-heading">
        <span>{label}</span>
        <span className="metric-icon">{icon}</span>
      </div>
      <div className="metric-value">{value}</div>
      <div className="metric-description">{description}</div>
      <div className="metric-accent" />
    </article>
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
        <span className="spinner" />
        Loading data...
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="resource-message resource-error">
        {error || "Unable to load this section."}
      </div>
    );
  }

  return null;
}

export default function AdminDashboardPage() {
  const router = useRouter();

  const supabase = useMemo(() => createClient(), []);

  const [access, setAccess] = useState<AccessState>("checking");

  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [videos, setVideos] = useState<AdminVideo[]>([]);
  const [localVideos, setLocalVideos] = useState<LocalVideo[]>([]);

  const [orderState, setOrderState] =
    useState<ResourceState>("loading");
  const [productState, setProductState] =
    useState<ResourceState>("loading");
  const [videoState, setVideoState] =
    useState<ResourceState>("loading");
  const [localVideoState, setLocalVideoState] =
    useState<ResourceState>("loading");

  const [orderError, setOrderError] = useState("");
  const [productError, setProductError] = useState("");
  const [videoError, setVideoError] = useState("");
  const [localVideoError, setLocalVideoError] = useState("");

  const [totalOrderCount, setTotalOrderCount] =
    useState<number | null>(null);
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");

  const loadOverview = useCallback(
    async (showRefresh = false) => {
      if (showRefresh) setRefreshing(true);

      setOrderState("loading");
      setProductState("loading");
      setVideoState("loading");
      setLocalVideoState("loading");

      setOrderError("");
      setProductError("");
      setVideoError("");
      setLocalVideoError("");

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
          setLocalVideos([]);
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
          fetch("/api/admin/videos/local", {
            headers,
            cache: "no-store",
          }),
        ]);

        const responses = await Promise.all(
          requests.map(async (request): Promise<ApiResult> => {
            if (request.status === "rejected") {
              return {
                ok: false,
                status: 0,
                data: {},
                error:
                  request.reason instanceof Error
                    ? request.reason.message
                    : "Network request failed.",
              };
            }

            return readResponse(request.value);
          }),
        );

        if (responses.some((result) => result.status === 401)) {
          setOrders([]);
          setProducts([]);
          setVideos([]);
          setLocalVideos([]);
          setTotalOrderCount(null);
          setAccess("signed-out");
          return;
        }

        if (responses.some((result) => result.status === 403)) {
          setOrders([]);
          setProducts([]);
          setVideos([]);
          setLocalVideos([]);
          setTotalOrderCount(null);
          setAccess("forbidden");
          return;
        }

        const [
          orderResult,
          productResult,
          videoResult,
          localResult,
        ] = responses;

        // Orders
        if (orderResult.ok) {
          const list = Array.isArray(orderResult.data)
            ? orderResult.data
            : Array.isArray(orderResult.data?.orders)
              ? orderResult.data.orders
              : [];

          setOrders(list);

          const rawTotal = orderResult.data?.pagination?.total;
          const parsedTotal = Number(rawTotal);

          setTotalOrderCount(
            rawTotal !== undefined &&
              rawTotal !== null &&
              rawTotal !== "" &&
              Number.isFinite(parsedTotal)
              ? parsedTotal
              : list.length,
          );

          setOrderState("ready");
        } else {
          setOrders([]);
          setTotalOrderCount(null);
          setOrderState("error");
          setOrderError(orderResult.error);
        }

        // Products
        const productList = Array.isArray(productResult.data)
          ? productResult.data
          : productResult.data?.products;

        if (productResult.ok && Array.isArray(productList)) {
          setProducts(productList);
          setProductState("ready");
        } else {
          setProducts([]);
          setProductState("error");
          setProductError(
            productResult.error || "Unable to load products.",
          );
        }

        // YouTube videos
        const videoList = Array.isArray(videoResult.data)
          ? videoResult.data
          : videoResult.data?.videos;

        if (videoResult.ok && Array.isArray(videoList)) {
          setVideos(videoList);
          setVideoState("ready");
        } else {
          setVideos([]);
          setVideoState("error");
          setVideoError(
            videoResult.error || "Unable to load YouTube videos.",
          );
        }

        // Admin-uploaded local videos
        const localList = Array.isArray(localResult.data)
          ? localResult.data
          : localResult.data?.videos;

        if (localResult.ok && Array.isArray(localList)) {
          setLocalVideos(localList);
          setLocalVideoState("ready");
        } else {
          setLocalVideos([]);
          setLocalVideoState("error");
          setLocalVideoError(
            localResult.error || "Unable to load local videos.",
          );
        }

        setAccess("ready");
        setLoadedAt(new Date());
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Dashboard unavailable.";

        setAccess("error");
        setOrderState("error");
        setProductState("error");
        setVideoState("error");
        setLocalVideoState("error");

        setOrderError(message);
        setProductError(message);
        setVideoError(message);
        setLocalVideoError(message);
      } finally {
        setRefreshing(false);
      }
    },
    [supabase],
  );

  useEffect(() => {
    void loadOverview();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        setOrders([]);
        setProducts([]);
        setVideos([]);
        setLocalVideos([]);
        setTotalOrderCount(null);
        setAccess("signed-out");
      } else if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED"
      ) {
        void loadOverview();
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [loadOverview, supabase]);

  const handleSignOut = async () => {
    setSigningOut(true);
    setSignOutError("");

    try {
      const { error } = await supabase.auth.signOut();

      if (error) throw error;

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

  const metrics = useMemo(() => {
    const todayKey = new Date().toLocaleDateString("en-CA");

    const todayOrders = orders.filter((order) => {
      if (!order.created_at) return false;

      const date = new Date(order.created_at);

      return (
        !Number.isNaN(date.getTime()) &&
        date.toLocaleDateString("en-CA") === todayKey
      );
    });

    const paidRevenue = todayOrders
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
      paidRevenue,
      awaiting: awaiting.length,
      unpaid: unpaid.length,
    };
  }, [orders]);

  const productMetrics = useMemo(
    () => ({
      total: products.length,
      onSale: products.filter((product) => {
        if (product.is_on_sale === true) return true;

        const mrp = numeric(product.original_price);
        const price = numeric(product.price);

        return mrp > 0 && price > 0 && price < mrp;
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
    }),
    [videos],
  );

  const localMetrics = useMemo(
    () => ({
      total: localVideos.length,
      visible: localVideos.filter((video) => !video.is_hidden).length,
      hidden: localVideos.filter((video) => video.is_hidden).length,
    }),
    [localVideos],
  );

  const recentOrders = useMemo(
    () =>
      [...orders]
        .sort(
          (a, b) =>
            new Date(b.created_at || 0).getTime() -
            new Date(a.created_at || 0).getTime(),
        )
        .slice(0, 6),
    [orders],
  );

  const weeklyActivity = useMemo(() => {
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date();
      date.setHours(0, 0, 0, 0);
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
  }, [orders]);

  const maxActivity = Math.max(
    1,
    ...weeklyActivity.map((day) => day.count),
  );

  const attentionOrders = useMemo(
    () =>
      orders
        .filter((order) => {
          const status = String(order.status || "").toLowerCase();

          return (
            !["cancelled", "refunded"].includes(status) &&
            (!isPaid(order) ||
              ["pending", "processing"].includes(status))
          );
        })
        .sort(
          (a, b) =>
            new Date(b.created_at || 0).getTime() -
            new Date(a.created_at || 0).getTime(),
        )
        .slice(0, 5),
    [orders],
  );

  if (access !== "ready") {
    const signedOut = access === "signed-out";
    const forbidden = access === "forbidden";
    const checking = access === "checking";

    return (
      <main className="auth-screen">
        <div className="auth-card">
          <div className="brand-logo">
            PALMYRA<span>.</span>
          </div>
          <div className="auth-caption">ADMIN CONTROL CENTER</div>

          {checking ? (
            <>
              <div className="loader" />
              <h1>Preparing your dashboard</h1>
              <p>Verifying administrator access.</p>
            </>
          ) : signedOut ? (
            <>
              <div className="auth-symbol">↗</div>
              <h1>Sign in to continue</h1>
              <p>Your administrator session is required.</p>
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
                This account is not authorized to access Palmyra Admin.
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
              <p>Please check your connection and try again.</p>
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
            background:
              radial-gradient(
                ellipse at top,
                rgba(239, 48, 56, 0.14),
                transparent 55%
              ),
              #08090b;
            color: #fff;
            font-family: Arial, sans-serif;
          }

          .auth-card {
            width: 100%;
            max-width: 440px;
            padding: 42px;
            border: 1px solid #303139;
            border-radius: 22px;
            background: #111216;
            text-align: center;
            box-shadow: 0 25px 90px rgba(0, 0, 0, 0.4);
          }

          .brand-logo {
            font-size: 32px;
            font-weight: 950;
            letter-spacing: 3px;
          }

          .brand-logo span {
            color: #ef3038;
          }

          .auth-caption {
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
          }

          .primary-button {
            display: inline-flex;
            justify-content: center;
            margin-top: 18px;
            padding: 14px 21px;
            border: 0;
            border-radius: 10px;
            background: #ef3038;
            color: white;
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
            animation: spin 0.8s linear infinite;
          }

          @keyframes spin {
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
    <main className="admin-dashboard">
      <style jsx global>{`
        .admin-dashboard {
          --red: #ef3038;
          --red-light: #ff6872;
          --bg: #08090b;
          --panel: #121318;
          --panel2: #18191f;
          --border: #2b2d35;
          --text: #f5f5f6;
          --muted: #92939b;
          min-height: 100vh;
          padding: 30px;
          background: var(--bg);
          color: var(--text);
          font-family: Arial, Helvetica, sans-serif;
        }

        .admin-dashboard * {
          box-sizing: border-box;
        }

        .admin-container {
          max-width: 1500px;
          margin: auto;
        }

        .topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
          margin-bottom: 28px;
        }

        .brand {
          font-size: 29px;
          font-weight: 950;
          letter-spacing: 2.5px;
        }

        .brand span {
          color: var(--red);
        }

        .brand-caption {
          margin-top: 6px;
          color: #777982;
          font-size: 10px;
          letter-spacing: 2px;
          text-transform: uppercase;
        }

        .top-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 9px;
        }

        .button {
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
          transition: 0.2s;
        }

        .button:hover {
          border-color: var(--red);
          background: #1c1d22;
        }

        .button-primary {
          border-color: var(--red);
          background: var(--red);
          color: #fff;
        }

        .button-primary:hover {
          background: #d9232c;
        }

        .button:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .welcome {
          position: relative;
          overflow: hidden;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 25px;
          padding: 36px;
          border: 1px solid #423039;
          border-radius: 20px;
          background:
            radial-gradient(
              ellipse at 90% 0%,
              rgba(239, 48, 56, 0.2),
              transparent 43%
            ),
            linear-gradient(120deg, #1b191f, #101115);
        }

        .welcome-copy {
          position: relative;
          z-index: 1;
        }

        .eyebrow {
          color: var(--red-light);
          font-size: 10px;
          font-weight: 850;
          letter-spacing: 2.2px;
          text-transform: uppercase;
        }

        .welcome h1 {
          margin: 13px 0 10px;
          font-size: clamp(28px, 4vw, 43px);
          letter-spacing: -1.5px;
          line-height: 1.15;
        }

        .welcome p {
          max-width: 670px;
          margin: 0;
          color: #a2a3aa;
          font-size: 13px;
          line-height: 1.8;
        }

        .welcome-meta {
          flex-shrink: 0;
          color: #a0a1a8;
          font-size: 11px;
          line-height: 2.1;
          text-align: right;
        }

        .live-dot {
          display: inline-block;
          width: 7px;
          height: 7px;
          margin-right: 7px;
          border-radius: 50%;
          background: #45c987;
          box-shadow: 0 0 12px rgba(69, 201, 135, 0.5);
        }

        .metrics {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 14px;
          margin: 20px 0 34px;
        }

        .metric-card {
          position: relative;
          overflow: hidden;
          min-width: 0;
          padding: 21px;
          border: 1px solid var(--border);
          border-radius: 14px;
          background: linear-gradient(145deg, #191a20, #101115);
        }

        .metric-heading {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          color: #a0a1a8;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1px;
        }

        .metric-icon {
          display: grid;
          width: 34px;
          height: 34px;
          place-items: center;
          border: 1px solid #383941;
          border-radius: 10px;
          background: #202127;
          color: #fff;
          font-size: 15px;
        }

        .metric-value {
          margin-top: 18px;
          font-size: clamp(23px, 3vw, 31px);
          font-weight: 850;
          letter-spacing: -1px;
          overflow-wrap: anywhere;
        }

        .metric-description {
          margin-top: 7px;
          color: #85868e;
          font-size: 11px;
          line-height: 1.6;
        }

        .metric-accent {
          position: absolute;
          right: 0;
          bottom: 0;
          left: 0;
          height: 2px;
          background: var(--red);
        }

        .metric-green .metric-accent {
          background: #36bd80;
        }

        .metric-blue .metric-accent {
          background: #478ce8;
        }

        .metric-white .metric-accent {
          background: #b9bbc4;
        }

        .section {
          margin-top: 31px;
        }

        .section-heading {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 18px;
          margin-bottom: 17px;
        }

        .section-heading h2 {
          margin: 7px 0 5px;
          font-size: 23px;
          letter-spacing: -0.5px;
        }

        .section-heading p {
          margin: 0;
          color: #8f9098;
          font-size: 12px;
          line-height: 1.7;
        }

        .management-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 15px;
        }

        .management-card {
          display: flex;
          min-width: 0;
          flex-direction: column;
          padding: 21px;
          border: 1px solid var(--border);
          border-radius: 15px;
          background:
            linear-gradient(
              145deg,
              rgba(255, 255, 255, 0.025),
              transparent 55%
            ),
            var(--panel);
          color: inherit;
          text-decoration: none;
          transition:
            transform 0.2s,
            border-color 0.2s,
            background 0.2s;
        }

        .management-card:hover {
          transform: translateY(-3px);
          border-color: #8f343e;
          background-color: #18171d;
        }

        .management-card-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        .management-icon {
          display: grid;
          width: 45px;
          height: 45px;
          place-items: center;
          border: 1px solid #493239;
          border-radius: 12px;
          background: #26171c;
          color: #ff7882;
          font-size: 20px;
        }

        .management-number {
          color: #666872;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 1px;
        }

        .management-card h3 {
          margin: 19px 0 8px;
          font-size: 18px;
        }

        .management-card p {
          min-height: 59px;
          margin: 0;
          color: #92939a;
          font-size: 12px;
          line-height: 1.75;
        }

        .management-details {
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
          margin-top: 16px;
        }

        .management-details span {
          padding: 6px 9px;
          border: 1px solid #34363c;
          border-radius: 6px;
          background: #1a1b20;
          color: #c5c6cc;
          font-size: 10px;
        }

        .management-card-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-top: 19px;
          padding-top: 14px;
          border-top: 1px solid #2c2e34;
          color: #ff7b86;
          font-size: 11px;
          font-weight: 750;
        }

        .management-card .arrow {
          font-size: 16px;
        }

        .dashboard-columns {
          display: grid;
          grid-template-columns: minmax(0, 1.25fr) minmax(300px, 0.85fr);
          gap: 15px;
        }

        .panel {
          min-width: 0;
          padding: 22px;
          border: 1px solid var(--border);
          border-radius: 15px;
          background: var(--panel);
        }

        .panel-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 19px;
        }

        .panel-head h3 {
          margin: 0;
          font-size: 16px;
        }

        .panel-head a {
          color: #ff7b86;
          font-size: 11px;
          font-weight: 750;
          text-decoration: none;
        }

        .activity-chart {
          display: flex;
          height: 175px;
          align-items: flex-end;
          justify-content: space-around;
          gap: 12px;
          padding: 10px 5px 0;
          border-bottom: 1px solid #34363c;
        }

        .activity-day {
          display: flex;
          height: 100%;
          flex: 1;
          flex-direction: column;
          align-items: center;
          justify-content: flex-end;
          gap: 8px;
        }

        .activity-count {
          color: #bcbec5;
          font-size: 10px;
        }

        .activity-bar {
          width: min(34px, 70%);
          min-height: 4px;
          border-radius: 6px 6px 0 0;
          background: linear-gradient(180deg, #fa5262, #a91c2b);
          transition: height 0.3s ease;
        }

        .activity-label {
          color: #85868e;
          font-size: 10px;
        }

        .attention-list {
          display: flex;
          flex-direction: column;
          gap: 9px;
        }

        .attention-item {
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
        }

        .attention-item:hover {
          border-color: #8e343e;
        }

        .attention-main {
          min-width: 0;
        }

        .attention-number {
          font-size: 12px;
          font-weight: 800;
        }

        .attention-customer {
          margin-top: 5px;
          overflow: hidden;
          color: #92939a;
          font-size: 10px;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .status {
          flex-shrink: 0;
          padding: 5px 8px;
          border: 1px solid #3c3e45;
          border-radius: 20px;
          color: #c5c6cc;
          font-size: 9px;
          font-weight: 800;
          text-transform: uppercase;
        }

        .status.success {
          border-color: #245c42;
          background: #10251b;
          color: #8ce0b2;
        }

        .status.info {
          border-color: #284d78;
          background: #111d2c;
          color: #8bbcff;
        }

        .status.danger {
          border-color: #71313a;
          background: #291317;
          color: #ff9ca6;
        }

        .status.neutral {
          background: #1c1d22;
        }

        .table-wrap {
          overflow-x: auto;
          border: 1px solid #292b31;
          border-radius: 9px;
        }

        .admin-dashboard table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
          white-space: nowrap;
        }

        .admin-dashboard th {
          padding: 13px 12px;
          border-bottom: 1px solid #34363c;
          background: #17181d;
          color: #85868e;
          font-size: 9px;
          letter-spacing: 1px;
          text-transform: uppercase;
        }

        .admin-dashboard td {
          padding: 14px 12px;
          border-bottom: 1px solid #27292f;
          color: #d5d6dc;
          font-size: 11px;
        }

        .admin-dashboard tbody tr:hover {
          background: #191a20;
        }

        .admin-dashboard tbody tr:last-child td {
          border-bottom: 0;
        }

        .order-id {
          color: #fff;
          font-weight: 800;
        }

        .customer {
          color: #aaaab2;
        }

        .amount {
          font-weight: 800;
        }

        .empty {
          padding: 27px 12px;
          color: #8f9098;
          font-size: 12px;
          line-height: 1.7;
          text-align: center;
        }

        .resource-message {
          display: flex;
          align-items: center;
          gap: 9px;
          margin-top: 12px;
          color: #92939a;
          font-size: 11px;
          line-height: 1.6;
        }

        .resource-error {
          color: #ff9ca6;
        }

        .spinner {
          display: inline-block;
          width: 13px;
          height: 13px;
          flex-shrink: 0;
          border: 2px solid #41434b;
          border-top-color: var(--red);
          border-radius: 50%;
          animation: admin-spin 0.7s linear infinite;
        }

        .signout-error {
          margin: -12px 0 18px;
          color: #ff9ca6;
          font-size: 12px;
        }

        .footnote {
          margin-top: 13px;
          color: #777982;
          font-size: 10px;
          line-height: 1.7;
        }

        .footer {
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

        .footer a {
          color: #c4c5cb;
          text-decoration: none;
        }

        .footer a:hover {
          color: #ff7b86;
        }

        @keyframes admin-spin {
          to {
            transform: rotate(360deg);
          }
        }

        @media (max-width: 1100px) {
          .metrics {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .management-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 800px) {
          .dashboard-columns {
            grid-template-columns: 1fr;
          }
        }

        @media (max-width: 600px) {
          .admin-dashboard {
            padding: 17px 12px;
          }

          .topbar,
          .welcome,
          .footer {
            align-items: flex-start;
            flex-direction: column;
          }

          .top-actions {
            width: 100%;
          }

          .top-actions .button {
            flex: 1;
          }

          .welcome {
            padding: 24px 19px;
          }

          .welcome-meta {
            text-align: left;
          }

          .metrics {
            gap: 9px;
          }

          .metric-card {
            padding: 14px;
          }

          .metric-value {
            font-size: 24px;
          }

          .management-grid {
            gap: 9px;
          }

          .management-card {
            padding: 15px;
          }

          .management-card p {
            min-height: 70px;
          }

          .panel {
            padding: 15px;
          }

          .activity-chart {
            gap: 5px;
          }
        }

        @media (max-width: 370px) {
          .metrics,
          .management-grid {
            grid-template-columns: 1fr;
          }

          .management-card p {
            min-height: 0;
          }

          .top-actions {
            flex-direction: column;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .admin-dashboard *,
          .admin-dashboard *::before,
          .admin-dashboard *::after {
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
            transition-duration: 0.01ms !important;
          }
        }
      `}</style>

      <div className="admin-container">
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
          <div className="signout-error">{signOutError}</div>
        )}

        <section className="welcome">
          <div className="welcome-copy">
            <div className="eyebrow">
              PALMYRA / ADMIN OVERVIEW
            </div>

            <h1>
              Your business.
              <br />
              Your command center.
            </h1>

            <p>
              Manage orders, products, YouTube content, uploaded videos
              and business operations from one central workspace.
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
            description="Total orders reported by the API"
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
            description="Orders created today"
            icon="↗"
            accent="blue"
          />

          <MetricCard
            label="TODAY'S PAID REVENUE"
            value={
              orderState === "ready"
                ? money(metrics.paidRevenue)
                : "—"
            }
            description="Paid orders from today's loaded list"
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
            description="Pending or processing orders"
            icon="◷"
            accent="red"
          />
        </section>

        <section className="section">
          <div className="section-heading">
            <div>
              <div className="eyebrow">
                Management workspace
              </div>
              <h2>Palmyra operations</h2>
              <p>
                Choose a section to manage your website and business.
              </p>
            </div>
          </div>

          {/* Corrected: one grid containing exactly seven cards. */}
          <div className="management-grid">
            <SectionCard
              number="01"
              icon="▤"
              title="Orders"
              description="Manage customer orders, payments, shipping details and delivery status."
              href="/admin/orders"
              details={[
                `${orderState === "ready" ? orders.length : "—"} loaded`,
                `${orderState === "ready" ? metrics.unpaid : "—"} unpaid`,
                `${orderState === "ready" ? metrics.awaiting : "—"} pending`,
              ]}
            />

            <SectionCard
              number="02"
              icon="◈"
              title="Products"
              description="Add products, edit details, manage MRP, selling prices, offers and stock."
              href="/admin/products"
              accent="blue"
              details={[
                `${productState === "ready" ? productMetrics.total : "—"} products`,
                `${productState === "ready" ? productMetrics.onSale : "—"} on sale`,
                `${productState === "ready" ? productMetrics.outOfStock : "—"} out of stock`,
              ]}
            />

            <SectionCard
              number="03"
              icon="▷"
              title="YouTube & Categories"
              description="Manage YouTube videos, create categories, control visibility and Home/Watch placement."
              href="/admin/videos"
              accent="purple"
              details={[
                `${videoState === "ready" ? videoMetrics.total : "—"} videos`,
                `${videoState === "ready" ? videoMetrics.visible : "—"} visible`,
                `${videoState === "ready" ? videoMetrics.hidden : "—"} hidden`,
              ]}
            />

            <SectionCard
              number="04"
              icon="▣"
              title="Local Videos"
              description="Upload MP4 videos, add custom thumbnails, edit content and manage Home/Watch placement."
              href="/admin/videos/local"
              accent="red"
              details={[
                `${localVideoState === "ready" ? localMetrics.total : "—"} uploaded`,
                `${localVideoState === "ready" ? localMetrics.visible : "—"} visible`,
                `${localVideoState === "ready" ? localMetrics.hidden : "—"} hidden`,
              ]}
            />

            <SectionCard
              number="05"
              icon="◷"
              title="Analytics"
              description="Open your business reporting workspace for performance and financial insights."
              href="/admin/analytics"
              accent="green"
              details={[
                "Business reports",
                "Order performance",
                "Financial overview",
              ]}
            />

            <SectionCard
              number="06"
              icon="⚙"
              title="Web Maintenance"
              description="Control full website maintenance, selected-section availability, vacation mode, scheduling and recovery."
              href="/admin/maintenance"
              accent="red"
              details={[
                "Full maintenance",
                "Section controls",
                "Emergency recovery",
              ]}
            />

            <SectionCard
              number="07"
              icon="↗"
              title="View Website"
              description="Visit the live Palmyra website and check the customer-facing experience."
              href="/"
              accent="white"
              details={[
                "Home page",
                "Watch page",
                "Store",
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
          <ResourceMessage
            state={localVideoState}
            error={localVideoError}
          />
        </section>

        <section className="section dashboard-columns">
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
                  Orders created during the last seven days, based on
                  the latest orders returned by your API.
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
                No unpaid or pending orders found.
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
                      className={`status ${statusClass(order.status)}`}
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
                          className={`status ${statusClass(
                            order.payment_status,
                          )}`}
                        >
                          {order.payment_status || "Unpaid"}
                        </span>
                      </td>

                      <td>
                        <span
                          className={`status ${statusClass(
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
            Recent orders are based on the latest records returned by
            your Admin orders API. The dashboard requests up to 500
            records.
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