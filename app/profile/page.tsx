"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Bebas_Neue, DM_Sans } from "next/font/google";
import { createClient } from "@/lib/supabase/client";

const brandFont = Bebas_Neue({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-palmyra-brand",
});

const interfaceFont = DM_Sans({
  weight: ["400", "500", "600", "700", "800"],
  subsets: ["latin"],
  display: "swap",
  variable: "--font-palmyra-ui",
});

type Order = {
  id: string;
  order_number: string | null;
  status: string | null;
  created_at: string;
  total_amount: number | string | null;
};

type Address = {
  id: string;
  full_name: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  country: string | null;
  is_default: boolean | null;
};

type DeletionRequest = {
  id: string;
  status: string | null;
  requested_at: string;
};

type SavedVideo = {
  id: string;
  video_id: string;
  video_type: "local" | "youtube";
  created_at: string;
  title: string;
  category: string;
  thumbnail: string;
  href: string;
  unavailable?: boolean;
};

type VideoSource = {
  id?: string;
  title?: string;
  name?: string;
  category?: string;
  youtube_id?: string;
  youtubeId?: string;
  thumbnailUrl?: string;
  thumbnail?: string;
  image?: string;
};

const AVATARS = [
  { id: "red-1", emoji: "🔴", label: "Red" },
  { id: "black-1", emoji: "⚫", label: "Black" },
  { id: "white-1", emoji: "⚪", label: "White" },
  { id: "fire-1", emoji: "🔥", label: "Fire" },
  { id: "crown-1", emoji: "👑", label: "Crown" },
  { id: "star-1", emoji: "⭐", label: "Star" },
  { id: "bolt-1", emoji: "⚡", label: "Bolt" },
  { id: "tiger-1", emoji: "🐅", label: "Tiger" },
  { id: "football-1", emoji: "⚽", label: "Football" },
  { id: "eagle-1", emoji: "🦅", label: "Eagle" },
  { id: "wolf-1", emoji: "🐺", label: "Wolf" },
  { id: "rocket-1", emoji: "🚀", label: "Rocket" },
];

const supabase = createClient();

function getAvatar(id?: string | null) {
  return AVATARS.find((item) => item.id === id) ?? AVATARS[0];
}

function formatDate(value?: string | null) {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}

function formatAmount(value: number | string | null) {
  const amount = Number(value ?? 0);

  return `₹${(Number.isFinite(amount) ? amount : 0).toLocaleString(
    "en-IN",
    {
      maximumFractionDigits: 2,
    }
  )}`;
}

function statusClass(status?: string | null) {
  const value = (status ?? "").toLowerCase();

  if (value === "delivered") return "status delivered";
  if (value === "cancelled") return "status cancelled";
  if (value === "shipped") return "status shipped";
  if (value === "processing") return "status processing";

  return "status pending";
}

function getVideoList(payload: unknown): VideoSource[] {
  if (Array.isArray(payload)) return payload as VideoSource[];

  if (payload && typeof payload === "object") {
    const data = payload as Record<string, unknown>;
    const videos = data.videos ?? data.data ?? data.items;

    return Array.isArray(videos) ? (videos as VideoSource[]) : [];
  }

  return [];
}

function getVideoTitle(video: VideoSource) {
  return video.title || video.name || "Untitled video";
}

function getVideoCategory(video: VideoSource) {
  return video.category || "Palmyra";
}

function getVideoThumbnail(
  video: VideoSource,
  type: "local" | "youtube"
) {
  if (type === "youtube") {
    const id = video.youtubeId || video.youtube_id || video.id;

    return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : "";
  }

  return video.thumbnailUrl || video.thumbnail || video.image || "";
}

function getVideoHref(
  video: VideoSource,
  type: "local" | "youtube"
) {
  const id =
    type === "youtube"
      ? video.youtube_id || video.youtubeId || video.id
      : video.id;

  return id ? `/watch/${encodeURIComponent(String(id))}` : "/watch";
}

export default function ProfilePage() {
  const router = useRouter();

  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");

  const [orders, setOrders] = useState<Order[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [deletionRequest, setDeletionRequest] =
    useState<DeletionRequest | null>(null);

  const [savedVideos, setSavedVideos] = useState<SavedVideo[]>([]);
  const [loadingSavedVideos, setLoadingSavedVideos] = useState(true);
  const [removingVideoId, setRemovingVideoId] = useState<string | null>(
    null
  );

  const [selectedAvatar, setSelectedAvatar] = useState("red-1");
  const [showAvatarPicker, setShowAvatarPicker] = useState(false);
  const [editing, setEditing] = useState(false);

  const [notice, setNotice] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const [deletionLoading, setDeletionLoading] = useState(false);

  const avatar = useMemo(
    () => getAvatar(selectedAvatar),
    [selectedAvatar]
  );

  const showNotice = useCallback(
    (type: "success" | "error", message: string) => {
      setNotice({ type, message });

      window.setTimeout(() => {
        setNotice((current) =>
          current?.message === message ? null : current
        );
      }, 4500);
    },
    []
  );

  const loadAccountData = useCallback(async (userId: string) => {
    const results = await Promise.allSettled([
      supabase
        .from("orders")
        .select("id, order_number, status, created_at, total_amount")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(5),

      supabase
        .from("customer_addresses")
        .select(
          "id, full_name, phone, address, city, state, pincode, country, is_default"
        )
        .eq("user_id", userId)
        .order("is_default", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(3),

      supabase
        .from("account_deletion_requests")
        .select("id, status, requested_at")
        .eq("user_id", userId)
        .order("requested_at", { ascending: false })
        .limit(1),
    ]);

    const [ordersResult, addressesResult, deletionResult] = results;

    if (ordersResult.status === "fulfilled" && !ordersResult.value.error) {
      setOrders((ordersResult.value.data ?? []) as Order[]);
    }

    if (
      addressesResult.status === "fulfilled" &&
      !addressesResult.value.error
    ) {
      setAddresses((addressesResult.value.data ?? []) as Address[]);
    }

    if (
      deletionResult.status === "fulfilled" &&
      !deletionResult.value.error
    ) {
      setDeletionRequest(
        (deletionResult.value.data?.[0] as DeletionRequest) ?? null
      );
    }
  }, []);

  const loadSavedVideos = useCallback(
    async (userId: string) => {
      setLoadingSavedVideos(true);

      try {
        const { data, error } = await supabase
          .from("watch_later_items")
          .select("id, video_id, video_type, created_at")
          .eq("user_id", userId)
          .order("created_at", { ascending: false });

        if (error) throw error;

        const rows = (data ?? []) as {
          id: string;
          video_id: string;
          video_type: "local" | "youtube";
          created_at: string;
        }[];

        if (!rows.length) {
          setSavedVideos([]);
          return;
        }

        const responses = await Promise.allSettled([
          fetch("/api/videos?page=watch", { cache: "no-store" }),
          fetch("/api/local-videos?page=watch", { cache: "no-store" }),
        ]);

        let youtubeVideos: VideoSource[] = [];
        let localVideos: VideoSource[] = [];

        if (responses[0].status === "fulfilled" && responses[0].value.ok) {
          youtubeVideos = getVideoList(await responses[0].value.json());
        }

        if (responses[1].status === "fulfilled" && responses[1].value.ok) {
          localVideos = getVideoList(await responses[1].value.json());
        }

        const youtubeMap = new Map<string, VideoSource>();
        const localMap = new Map<string, VideoSource>();

        youtubeVideos.forEach((video) => {
          const id = String(
            video.youtube_id || video.youtubeId || video.id || ""
          );

          if (id) youtubeMap.set(id, video);
        });

        localVideos.forEach((video) => {
          const id = String(video.id || "");

          if (id) localMap.set(id, video);
        });

        setSavedVideos(
          rows.map((saved) => {
            const source =
              saved.video_type === "youtube"
                ? youtubeMap.get(saved.video_id)
                : localMap.get(saved.video_id);

            if (!source) {
              return {
                ...saved,
                title: "Video unavailable",
                category: "Unavailable",
                thumbnail: "",
                href: "/watch",
                unavailable: true,
              };
            }

            return {
              ...saved,
              title: getVideoTitle(source),
              category: getVideoCategory(source),
              thumbnail: getVideoThumbnail(source, saved.video_type),
              href: getVideoHref(source, saved.video_type),
              unavailable: false,
            };
          })
        );
      } catch (error) {
        console.error("Watch Later loading error:", error);

        showNotice(
          "error",
          "Could not load your Watch Later videos. Please try again."
        );
      } finally {
        setLoadingSavedVideos(false);
      }
    },
    [showNotice]
  );

  useEffect(() => {
    let active = true;

    async function initialise() {
      setLoading(true);

      const {
        data: { user: currentUser },
        error,
      } = await supabase.auth.getUser();

      if (!active) return;

      if (error || !currentUser) {
        setUser(null);
        setLoading(false);
        router.replace("/login?next=/profile");
        return;
      }

      setUser(currentUser);

      const metadata = currentUser.user_metadata ?? {};

      setFullName(
        metadata.full_name ||
          metadata.name ||
          currentUser.email?.split("@")[0] ||
          ""
      );

      setPhone(metadata.phone || "");
      setSelectedAvatar(metadata.avatar_id || "red-1");

      await Promise.all([
        loadAccountData(currentUser.id),
        loadSavedVideos(currentUser.id),
      ]);

      if (active) setLoading(false);
    }

    void initialise();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;

      if (!session?.user) {
        setUser(null);
        router.replace("/login?next=/profile");
      } else {
        setUser(session.user);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadAccountData, loadSavedVideos, router]);

  async function saveProfile() {
    if (!user) return;

    const cleanName = fullName.trim();
    const cleanPhone = phone.trim();

    if (!cleanName) {
      showNotice("error", "Please enter your name.");
      return;
    }

    setSaving(true);

    try {
      const { data, error } = await supabase.auth.updateUser({
        data: {
          full_name: cleanName,
          phone: cleanPhone,
          avatar_id: selectedAvatar,
        },
      });

      if (error) throw error;
      if (data.user) setUser(data.user);

      setEditing(false);
      showNotice("success", "Your profile has been updated.");
    } catch (error: any) {
      console.error("Profile update error:", error);

      showNotice(
        "error",
        error?.message || "Could not update your profile."
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveAvatar(avatarId: string) {
    if (!user) return;

    setSelectedAvatar(avatarId);
    setSaving(true);

    try {
      const { data, error } = await supabase.auth.updateUser({
        data: { avatar_id: avatarId },
      });

      if (error) throw error;
      if (data.user) setUser(data.user);

      setShowAvatarPicker(false);
      showNotice("success", "Your avatar has been updated.");
    } catch (error: any) {
      console.error("Avatar update error:", error);

      setSelectedAvatar(user.user_metadata?.avatar_id || "red-1");

      showNotice(
        "error",
        error?.message || "Could not update your avatar."
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeSavedVideo(savedId: string) {
    if (!user || removingVideoId) return;

    setRemovingVideoId(savedId);

    try {
      const { error } = await supabase
        .from("watch_later_items")
        .delete()
        .eq("id", savedId)
        .eq("user_id", user.id);

      if (error) throw error;

      setSavedVideos((current) =>
        current.filter((video) => video.id !== savedId)
      );

      showNotice("success", "Video removed from Watch Later.");
    } catch (error: any) {
      console.error("Remove Watch Later error:", error);

      showNotice(
        "error",
        error?.message || "Could not remove this video."
      );
    } finally {
      setRemovingVideoId(null);
    }
  }

  async function requestAccountDeletion() {
    if (!user || deletionLoading) return;

    const confirmed = window.confirm(
      "Submit an account deletion request for review? Your account will not be deleted immediately. Palmyra will review your request manually."
    );

    if (!confirmed) return;

    setDeletionLoading(true);

    try {
      const response = await fetch("/api/account/delete", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result?.error ||
            result?.message ||
            "Could not submit your deletion request."
        );
      }

      await loadAccountData(user.id);

      showNotice(
        "success",
        "Your account deletion request has been submitted for manual review."
      );
    } catch (error: any) {
      console.error("Account deletion request error:", error);

      showNotice(
        "error",
        error?.message || "Could not submit your request."
      );
    } finally {
      setDeletionLoading(false);
    }
  }

  async function signOut() {
    if (signingOut) return;

    setSigningOut(true);

    try {
      const { error } = await supabase.auth.signOut({ scope: "local" });

      if (error) throw error;

      router.replace("/login");
      router.refresh();
    } catch (error: any) {
      console.error("Sign out error:", error);

      showNotice("error", error?.message || "Could not sign out.");
      setSigningOut(false);
    }
  }

  if (loading) {
    return (
      <main
        className={`profile-loading ${interfaceFont.variable} ${brandFont.variable}`}
      >
        <div className="loading-mark">P</div>
        <div className="loading-line" />
        <p>Loading your Palmyra account...</p>

        <style jsx>{`
          .profile-loading {
            min-height: 100vh;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 18px;
            background: #080808;
            color: #999;
            font-family: var(--font-palmyra-ui), sans-serif;
          }

          .loading-mark {
            width: 58px;
            height: 58px;
            display: grid;
            place-items: center;
            border: 2px solid #e32636;
            border-radius: 17px;
            color: white;
            font-family: var(--font-palmyra-brand), sans-serif;
            font-size: 30px;
            animation: pulse 1.3s infinite;
          }

          .loading-line {
            width: 120px;
            height: 3px;
            overflow: hidden;
            background: #242424;
            border-radius: 10px;
          }

          .loading-line:after {
            content: "";
            display: block;
            width: 45%;
            height: 100%;
            background: #e32636;
            animation: loading 1s infinite ease-in-out;
          }

          p {
            font-size: 13px;
          }

          @keyframes loading {
            from {
              transform: translateX(-100%);
            }
            to {
              transform: translateX(300%);
            }
          }

          @keyframes pulse {
            50% {
              opacity: 0.55;
              transform: scale(0.96);
            }
          }
        `}</style>
      </main>
    );
  }

  if (!user) return null;

  const displayName =
    fullName ||
    user.user_metadata?.full_name ||
    user.email?.split("@")[0] ||
    "Palmyra Member";

  return (
    <main
      className={`profile-page ${interfaceFont.variable} ${brandFont.variable}`}
    >
      <div className="profile-shell">
        <header className="topbar">
          <Link href="/" className="brand">
            PALMYRA<span>.</span>
          </Link>

          <nav className="top-links">
            <Link href="/store">Store</Link>
            <Link href="/watch">Watch</Link>
            <Link href="/">Home</Link>
          </nav>
        </header>

        <section className="page-heading">
          <div>
            <p className="eyebrow">YOUR PALMYRA ACCOUNT</p>
            <h1>
              MY <span>PROFILE</span>
            </h1>
            <p className="heading-description">
              Manage your account, orders and saved videos.
            </p>
          </div>

          <button
            type="button"
            className="signout-button"
            onClick={signOut}
            disabled={signingOut}
          >
            {signingOut ? "Signing out..." : "Sign out"}
          </button>
        </section>

        {notice && (
          <div
            className={`notice ${notice.type}`}
            role="status"
            aria-live="polite"
          >
            <span>{notice.type === "success" ? "✓" : "!"}</span>
            {notice.message}

            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss notification"
            >
              ×
            </button>
          </div>
        )}

        <section className="account-hero">
          <div className="account-identity">
            <button
              type="button"
              className="avatar-button"
              onClick={() => setShowAvatarPicker(true)}
              aria-label="Change profile avatar"
            >
              <span className="avatar-emoji">{avatar.emoji}</span>
              <span className="avatar-edit">EDIT</span>
            </button>

            <div className="identity-details">
              <p className="eyebrow">WELCOME BACK</p>
              <h2>{displayName}</h2>
              <p className="account-email">{user.email}</p>

              <span className="member-label">
                <span className="member-dot" />
                PALMYRA MEMBER
              </span>
            </div>
          </div>

          <div className="account-stats">
            <div className="stat">
              <strong>{orders.length}</strong>
              <span>RECENT ORDERS</span>
            </div>

            <div className="stat-divider" />

            <div className="stat">
              <strong>{savedVideos.length}</strong>
              <span>WATCH LATER</span>
            </div>

            <div className="stat-divider" />

            <div className="stat">
              <strong>{addresses.length}</strong>
              <span>ADDRESSES</span>
            </div>
          </div>
        </section>

        {showAvatarPicker && (
          <div
            className="modal-backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                setShowAvatarPicker(false);
              }
            }}
          >
            <section
              className="avatar-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="avatar-heading"
            >
              <div className="modal-heading">
                <div>
                  <p className="eyebrow">MAKE IT YOURS</p>
                  <h2 id="avatar-heading">Choose your avatar</h2>
                </div>

                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setShowAvatarPicker(false)}
                  aria-label="Close avatar selector"
                >
                  ×
                </button>
              </div>

              <div className="avatar-grid">
                {AVATARS.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className={`avatar-option ${
                      selectedAvatar === item.id ? "selected" : ""
                    }`}
                    onClick={() => saveAvatar(item.id)}
                    disabled={saving}
                  >
                    <span>{item.emoji}</span>
                    <small>{item.label}</small>
                  </button>
                ))}
              </div>

              <p className="modal-footnote">
                Your selection is saved to your Palmyra account.
              </p>
            </section>
          </div>
        )}

        <div className="content-grid">
          <section className="panel profile-panel">
            <div className="section-heading">
              <div>
                <p className="eyebrow">ACCOUNT DETAILS</p>
                <h2>Personal information</h2>
              </div>

              {!editing && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setEditing(true)}
                >
                  EDIT PROFILE
                </button>
              )}
            </div>

            {editing ? (
              <form
                className="profile-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  saveProfile();
                }}
              >
                <label>
                  Full name
                  <input
                    type="text"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    placeholder="Enter your full name"
                    maxLength={100}
                    required
                  />
                </label>

                <label>
                  Phone number
                  <input
                    type="tel"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    placeholder="Enter your phone number"
                    maxLength={20}
                  />
                </label>

                <label>
                  Email address
                  <input type="email" value={user.email || ""} disabled />
                  <small>
                    Your email is managed through account authentication.
                  </small>
                </label>

                <div className="form-actions">
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => {
                      setFullName(
                        user.user_metadata?.full_name ||
                          user.email?.split("@")[0] ||
                          ""
                      );
                      setPhone(user.user_metadata?.phone || "");
                      setSelectedAvatar(
                        user.user_metadata?.avatar_id || "red-1"
                      );
                      setEditing(false);
                    }}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="primary-button"
                    disabled={saving}
                  >
                    {saving ? "Saving..." : "Save changes"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="details-list">
                <div className="detail-row">
                  <span>Full name</span>
                  <strong>{displayName}</strong>
                </div>

                <div className="detail-row">
                  <span>Email address</span>
                  <strong className="detail-value">{user.email}</strong>
                </div>

                <div className="detail-row">
                  <span>Phone number</span>
                  <strong>{phone || "Not added"}</strong>
                </div>

                <div className="detail-row">
                  <span>Account created</span>
                  <strong>{formatDate(user.created_at)}</strong>
                </div>
              </div>
            )}
          </section>

          <section className="panel security-panel">
            <div className="section-heading">
              <div>
                <p className="eyebrow">ACCOUNT PROTECTION</p>
                <h2>Security</h2>
              </div>

              <span className="security-icon">⌑</span>
            </div>

            <p className="panel-description">
              Manage your password and account security settings.
            </p>

            <Link href="/profile/security" className="action-link">
              <span>Manage security</span>
              <span>↗</span>
            </Link>

            <div className="security-note">
              <span>●</span>
              Keep your sign-in details private and secure.
            </div>
          </section>
        </div>

        <section className="panel orders-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">YOUR PURCHASES</p>
              <h2>Recent orders</h2>
            </div>

            <Link href="/orders" className="text-button">
              VIEW ALL ORDERS <span>↗</span>
            </Link>
          </div>

          {orders.length ? (
            <div className="orders-list">
              {orders.map((order) => (
                <div className="order-row" key={order.id}>
                  <div className="order-symbol">P</div>

                  <div className="order-info">
                    <strong>
                      {order.order_number ||
                        `Order ${order.id.slice(0, 8)}`}
                    </strong>
                    <span>{formatDate(order.created_at)}</span>
                  </div>

                  <span className={statusClass(order.status)}>
                    {order.status || "Pending"}
                  </span>

                  <strong className="order-amount">
                    {formatAmount(order.total_amount)}
                  </strong>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state compact-empty">
              <span className="empty-icon">▤</span>
              <strong>No orders yet</strong>
              <p>Your Palmyra purchases will appear here.</p>
              <Link href="/store" className="primary-button">
                Explore the store
              </Link>
            </div>
          )}
        </section>

        <section className="panel watch-later-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">YOUR PERSONAL COLLECTION</p>
              <h2>Watch Later</h2>
              <p className="panel-description">
                Videos you have saved to watch again.
              </p>
            </div>

            <Link href="/watch" className="text-button">
              EXPLORE WATCH <span>↗</span>
            </Link>
          </div>

          {loadingSavedVideos ? (
            <div className="saved-loading">
              <div className="loading-spinner" />
              <span>Loading your saved videos...</span>
            </div>
          ) : savedVideos.length ? (
            <div className="saved-video-grid">
              {savedVideos.map((video) => (
                <article className="saved-video-card" key={video.id}>
                  <div className="saved-thumbnail">
                    {video.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={video.thumbnail}
                        alt={video.title}
                        loading="lazy"
                      />
                    ) : (
                      <div className="thumbnail-placeholder">
                        PALMYRA
                      </div>
                    )}

                    <span className="saved-type">
                      {video.video_type === "youtube"
                        ? "YOUTUBE"
                        : "PALMYRA"}
                    </span>

                    {!video.unavailable && (
                      <Link
                        href={video.href}
                        className="play-overlay"
                        aria-label={`Play ${video.title}`}
                      >
                        ▶
                      </Link>
                    )}
                  </div>

                  <div className="saved-video-details">
                    <div className="saved-video-copy">
                      <h3>{video.title}</h3>
                      <p>
                        {video.unavailable
                          ? "This video is no longer available"
                          : video.category}
                      </p>
                    </div>

                    <button
                      type="button"
                      className="remove-saved"
                      onClick={() => removeSavedVideo(video.id)}
                      disabled={removingVideoId === video.id}
                      aria-label={`Remove ${video.title} from Watch Later`}
                      title="Remove from Watch Later"
                    >
                      {removingVideoId === video.id ? "…" : "×"}
                    </button>
                  </div>

                  {video.unavailable && (
                    <button
                      type="button"
                      className="remove-unavailable"
                      onClick={() => removeSavedVideo(video.id)}
                      disabled={removingVideoId === video.id}
                    >
                      Remove unavailable video
                    </button>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <span className="empty-icon">▹</span>
              <strong>Your Watch Later list is empty</strong>
              <p>
                Save videos while browsing Palmyra Watch and they will appear
                here.
              </p>
              <Link href="/watch" className="primary-button">
                Discover videos
              </Link>
            </div>
          )}
        </section>

        <section className="panel addresses-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">DELIVERY INFORMATION</p>
              <h2>Saved addresses</h2>
            </div>

            <Link href="/addresses" className="text-button">
              MANAGE ADDRESSES <span>↗</span>
            </Link>
          </div>

          {addresses.length ? (
            <div className="address-grid">
              {addresses.map((address) => (
                <article className="address-card" key={address.id}>
                  <div className="address-card-heading">
                    <strong>{address.full_name || "Saved address"}</strong>

                    {address.is_default && (
                      <span className="default-label">DEFAULT</span>
                    )}
                  </div>

                  <p>{address.address}</p>

                  <p>
                    {[address.city, address.state, address.pincode]
                      .filter(Boolean)
                      .join(", ")}
                  </p>

                  <p>{address.country}</p>

                  {address.phone && (
                    <span className="address-phone">
                      {address.phone}
                    </span>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <div className="empty-state compact-empty">
              <span className="empty-icon">⌖</span>
              <strong>No saved addresses</strong>
              <p>Add an address to make checkout easier.</p>
              <Link href="/addresses" className="primary-button">
                Manage addresses
              </Link>
            </div>
          )}
        </section>

        <section className="panel support-panel">
          <div>
            <p className="eyebrow">NEED HELP?</p>
            <h2>We're here for you.</h2>
            <p className="panel-description">
              Find account information, policies and support.
            </p>
          </div>

          <div className="support-links">
            <Link href="/shipping-policy">
              Shipping policy <span>↗</span>
            </Link>

            <Link href="/returns-refund">
              Returns & refunds <span>↗</span>
            </Link>

            <Link href="/privacy-policy">
              Privacy policy <span>↗</span>
            </Link>

            <Link href="/terms-and-conditions">
              Terms & conditions <span>↗</span>
            </Link>

            <a
              href="https://www.instagram.com/palmyraofficial/"
              target="_blank"
              rel="noreferrer"
            >
              Contact Palmyra <span>↗</span>
            </a>
          </div>
        </section>

        <section className="deletion-panel">
          <div>
            <p className="eyebrow">ACCOUNT CONTROL</p>
            <h2>Account deletion</h2>

            {deletionRequest ? (
              <>
                <p>
                  Your account deletion request is currently{" "}
                  <strong>
                    {deletionRequest.status || "under review"}
                  </strong>.
                </p>

                <small>
                  Requested on {formatDate(deletionRequest.requested_at)}.
                  Palmyra will review this request manually.
                </small>
              </>
            ) : (
              <p>
                You can request account deletion. Requests are reviewed
                manually by the Palmyra team before any account action is
                taken.
              </p>
            )}
          </div>

          {!deletionRequest && (
            <button
              type="button"
              className="deletion-button"
              onClick={requestAccountDeletion}
              disabled={deletionLoading}
            >
              {deletionLoading
                ? "Submitting..."
                : "Request account deletion"}
            </button>
          )}
        </section>

        <footer className="profile-footer">
          <Link href="/" className="footer-brand">
            PALMYRA<span>.</span>
          </Link>

          <p>Culture. Sport. Identity.</p>

          <span>
            © {new Date().getFullYear()} Palmyra. All rights reserved.
          </span>
        </footer>
      </div>

      <style jsx>{`
        .profile-page {
          min-height: 100vh;
          background:
            radial-gradient(
              ellipse at 50% -15%,
              rgba(227, 38, 54, 0.12),
              transparent 42%
            ),
            #080808;
          color: #f5f5f5;
          padding: 0 24px 60px;
          font-family: var(--font-palmyra-ui), sans-serif;
          font-optical-sizing: auto;
          -webkit-font-smoothing: antialiased;
          text-rendering: optimizeLegibility;
        }

        .profile-shell {
          width: 100%;
          max-width: 1160px;
          margin: auto;
        }

        .topbar {
          height: 78px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          border-bottom: 1px solid #202020;
        }

        .brand,
        .footer-brand {
          color: #fff;
          text-decoration: none;
          font-family: var(--font-palmyra-brand), sans-serif;
          font-size: 25px;
          font-weight: 400;
          letter-spacing: 1.2px;
        }

        .brand span,
        .footer-brand span {
          color: #e32636;
        }

        .top-links {
          display: flex;
          align-items: center;
          gap: 28px;
        }

        .top-links a {
          color: #a6a6a6;
          text-decoration: none;
          font-size: 12px;
          font-weight: 700;
          transition: color 0.2s;
        }

        .top-links a:hover {
          color: #fff;
        }

        .page-heading {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 20px;
          padding: 48px 0 30px;
        }

        .eyebrow {
          margin: 0 0 10px;
          color: #e32636;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 2px;
        }

        .page-heading h1 {
          margin: 0;
          font-family: var(--font-palmyra-brand), sans-serif;
          font-size: clamp(42px, 5vw, 58px);
          font-weight: 400;
          line-height: 1;
          letter-spacing: 0.5px;
        }

        .page-heading h1 span {
          color: #e32636;
        }

        .heading-description {
          margin: 12px 0 0;
          color: #999;
          font-size: 13px;
          line-height: 1.7;
        }

        button,
        input {
          font: inherit;
        }

        button:focus-visible,
        a:focus-visible,
        input:focus-visible {
          outline: 2px solid #e32636;
          outline-offset: 3px;
        }

        button:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }

        .signout-button {
          padding: 11px 17px;
          border: 1px solid #333;
          border-radius: 8px;
          background: #111;
          color: #ddd;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          transition: 0.2s;
        }

        .signout-button:hover {
          border-color: #e32636;
          background: #171010;
        }

        .notice {
          display: flex;
          align-items: center;
          gap: 11px;
          margin-bottom: 20px;
          padding: 13px 15px;
          border: 1px solid #333;
          border-radius: 9px;
          background: #111;
          color: #eee;
          font-size: 12px;
          animation: appear 0.25s ease;
        }

        .notice.success,
        .notice.error {
          border-color: rgba(227, 38, 54, 0.55);
        }

        .notice > span {
          color: #e32636;
          font-weight: 900;
        }

        .notice button {
          margin-left: auto;
          border: 0;
          background: transparent;
          color: #aaa;
          font-size: 21px;
          cursor: pointer;
        }

        .account-hero {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 25px;
          padding: 28px;
          border: 1px solid #292929;
          border-radius: 15px;
          background:
            linear-gradient(
              115deg,
              rgba(227, 38, 54, 0.075),
              transparent 48%
            ),
            #101010;
          margin-bottom: 22px;
        }

        .account-identity {
          display: flex;
          align-items: center;
          gap: 20px;
          min-width: 0;
        }

        .avatar-button {
          position: relative;
          flex: 0 0 auto;
          width: 91px;
          height: 91px;
          display: grid;
          place-items: center;
          border: 1px solid #e32636;
          border-radius: 24px;
          background: #1b1112;
          cursor: pointer;
          overflow: hidden;
        }

        .avatar-emoji {
          font-size: 42px;
          transition: transform 0.25s;
        }

        .avatar-button:hover .avatar-emoji {
          transform: scale(1.12);
        }

        .avatar-edit {
          position: absolute;
          inset: auto 0 0;
          padding: 5px;
          background: rgba(0, 0, 0, 0.8);
          color: #fff;
          font-size: 8px;
          font-weight: 800;
          letter-spacing: 1px;
        }

        .identity-details h2 {
          margin: 0;
          font-family: var(--font-palmyra-brand), sans-serif;
          font-size: 27px;
          font-weight: 400;
          line-height: 1.2;
          letter-spacing: 0;
          overflow-wrap: anywhere;
        }

        .account-email {
          margin: 7px 0 12px;
          color: #999;
          font-size: 12px;
          overflow-wrap: anywhere;
        }

        .member-label {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 6px 9px;
          border: 1px solid #353535;
          border-radius: 5px;
          color: #bbb;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 1px;
        }

        .member-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #e32636;
          box-shadow: 0 0 8px rgba(227, 38, 54, 0.7);
        }

        .account-stats {
          display: flex;
          align-items: center;
          gap: 24px;
        }

        .stat {
          display: flex;
          flex-direction: column;
          gap: 7px;
          min-width: 75px;
        }

        .stat strong {
          font-family: var(--font-palmyra-brand), sans-serif;
          font-size: 29px;
          font-weight: 400;
        }

        .stat span {
          color: #858585;
          font-size: 8px;
          font-weight: 800;
          letter-spacing: 1px;
          white-space: nowrap;
        }

        .stat-divider {
          width: 1px;
          height: 35px;
          background: #303030;
        }

        .content-grid {
          display: grid;
          grid-template-columns: 1.35fr 0.85fr;
          gap: 20px;
          margin-bottom: 20px;
        }

        .panel {
          padding: 25px;
          border: 1px solid #272727;
          border-radius: 13px;
          background: #101010;
          margin-bottom: 20px;
        }

        .content-grid .panel {
          margin-bottom: 0;
        }

        .section-heading {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 15px;
          margin-bottom: 23px;
        }

        .section-heading h2,
        .support-panel h2,
        .deletion-panel h2 {
          margin: 0;
          font-family: var(--font-palmyra-brand), sans-serif;
          font-size: 22px;
          font-weight: 400;
          line-height: 1.25;
          letter-spacing: 0;
        }

        .text-button,
        .action-link,
        .support-links a {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          min-height: 42px;
          padding: 0 15px;
          border: 1px solid #353535;
          border-radius: 8px;
          background: linear-gradient(145deg, #191919, #101010);
          color: #f2f2f2;
          font-family: var(--font-palmyra-ui), sans-serif;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.65px;
          text-decoration: none;
          cursor: pointer;
          white-space: nowrap;
          transition:
            border-color 0.2s,
            background 0.2s,
            color 0.2s,
            transform 0.2s,
            box-shadow 0.2s;
        }

        .text-button:hover,
        .action-link:hover,
        .support-links a:hover {
          border-color: #e32636;
          background: #211113;
          color: #fff;
          transform: translateY(-2px);
          box-shadow: 0 5px 18px rgba(227, 38, 54, 0.12);
        }

        .text-button span,
        .action-link span:last-child,
        .support-links a span {
          color: #ef4655;
          font-size: 14px;
        }

        .text-button:active,
        .action-link:active,
        .support-links a:active {
          transform: translateY(0);
        }

        .details-list {
          display: flex;
          flex-direction: column;
        }

        .detail-row {
          display: flex;
          justify-content: space-between;
          gap: 20px;
          padding: 14px 0;
          border-bottom: 1px solid #242424;
          font-size: 12px;
        }

        .detail-row:last-child {
          border-bottom: 0;
        }

        .detail-row > span {
          color: #898989;
        }

        .detail-row strong {
          text-align: right;
          overflow-wrap: anywhere;
        }

        .detail-value {
          max-width: 65%;
        }

        .profile-form {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .profile-form label {
          display: flex;
          flex-direction: column;
          gap: 8px;
          color: #bcbcbc;
          font-size: 12px;
          font-weight: 600;
        }

        .profile-form input {
          width: 100%;
          box-sizing: border-box;
          padding: 12px 13px;
          border: 1px solid #333;
          border-radius: 7px;
          background: #090909;
          color: #fff;
          outline: none;
          font-size: 13px;
        }

        .profile-form input:focus {
          border-color: #e32636;
        }

        .profile-form input:disabled {
          color: #777;
          cursor: not-allowed;
        }

        .profile-form small {
          color: #777;
          font-size: 10px;
        }

        .form-actions {
          display: flex;
          justify-content: flex-end;
          gap: 10px;
          margin-top: 5px;
        }

        .primary-button,
        .secondary-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 39px;
          padding: 0 15px;
          border-radius: 7px;
          font-family: var(--font-palmyra-ui), sans-serif;
          font-size: 11px;
          font-weight: 800;
          text-decoration: none;
          cursor: pointer;
          transition:
            transform 0.2s,
            background 0.2s;
        }

        .primary-button {
          border: 1px solid #e32636;
          background: #e32636;
          color: #fff;
        }

        .primary-button:hover {
          background: #bd1d2b;
          transform: translateY(-1px);
        }

        .secondary-button {
          border: 1px solid #383838;
          background: #171717;
          color: #ddd;
        }

        .security-icon {
          display: grid;
          place-items: center;
          width: 38px;
          height: 38px;
          border: 1px solid #452126;
          border-radius: 10px;
          background: #1d1012;
          color: #e32636;
          font-size: 24px;
        }

        .panel-description {
          margin: 9px 0 18px;
          color: #929292;
          font-size: 12px;
          line-height: 1.7;
        }

        .action-link {
          width: 100%;
          justify-content: space-between;
          min-height: 47px;
          font-size: 11px;
          letter-spacing: 0.3px;
        }

        .security-note {
          margin-top: 16px;
          color: #858585;
          font-size: 10px;
        }

        .security-note span {
          margin-right: 7px;
          color: #e32636;
        }

        .orders-list {
          display: flex;
          flex-direction: column;
        }

        .order-row {
          display: flex;
          align-items: center;
          gap: 15px;
          padding: 14px 0;
          border-bottom: 1px solid #242424;
        }

        .order-row:last-child {
          border-bottom: 0;
        }

        .order-symbol {
          flex: 0 0 auto;
          width: 37px;
          height: 37px;
          display: grid;
          place-items: center;
          border: 1px solid #452126;
          border-radius: 9px;
          background: #1c1113;
          color: #e32636;
          font-family: var(--font-palmyra-brand), sans-serif;
          font-size: 19px;
        }

        .order-info {
          display: flex;
          flex: 1;
          flex-direction: column;
          gap: 5px;
          min-width: 0;
        }

        .order-info strong {
          font-size: 12px;
          overflow-wrap: anywhere;
        }

        .order-info span {
          color: #888;
          font-size: 10px;
        }

        .status {
          padding: 6px 8px;
          border: 1px solid #333;
          border-radius: 5px;
          color: #ccc;
          font-size: 9px;
          font-weight: 800;
          text-transform: uppercase;
          white-space: nowrap;
        }

        .status.delivered,
        .status.cancelled,
        .status.shipped,
        .status.processing,
        .status.pending {
          border-color: #57252b;
          color: #ef7a83;
        }

        .order-amount {
          min-width: 75px;
          text-align: right;
          font-size: 12px;
        }

        .saved-video-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 17px;
        }

        .saved-video-card {
          min-width: 0;
          overflow: hidden;
          border: 1px solid #292929;
          border-radius: 9px;
          background: #0b0b0b;
          transition:
            border-color 0.2s,
            transform 0.2s;
        }

        .saved-video-card:hover {
          border-color: #6c252c;
          transform: translateY(-2px);
        }

        .saved-thumbnail {
          position: relative;
          width: 100%;
          aspect-ratio: 16 / 9;
          overflow: hidden;
          background: #191919;
        }

        .saved-thumbnail img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
          transition: transform 0.3s;
        }

        .saved-video-card:hover .saved-thumbnail img {
          transform: scale(1.04);
        }

        .thumbnail-placeholder {
          display: grid;
          place-items: center;
          width: 100%;
          height: 100%;
          color: #e32636;
          font-family: var(--font-palmyra-brand), sans-serif;
          font-size: 18px;
          letter-spacing: 1px;
        }

        .saved-type {
          position: absolute;
          top: 9px;
          left: 9px;
          padding: 5px 7px;
          border-radius: 4px;
          background: rgba(0, 0, 0, 0.8);
          color: #fff;
          font-size: 8px;
          font-weight: 850;
          letter-spacing: 0.7px;
        }

        .play-overlay {
          position: absolute;
          inset: 0;
          display: grid;
          place-items: center;
          color: white;
          font-size: 32px;
          text-decoration: none;
          opacity: 0;
          background: rgba(0, 0, 0, 0.38);
          transition: opacity 0.2s;
        }

        .saved-video-card:hover .play-overlay,
        .play-overlay:focus-visible {
          opacity: 1;
        }

        .saved-video-details {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 8px;
          padding: 12px;
        }

        .saved-video-copy {
          min-width: 0;
        }

        .saved-video-copy h3 {
          margin: 0;
          color: #f1f1f1;
          font-size: 12px;
          font-weight: 800;
          line-height: 1.5;
          overflow-wrap: anywhere;
        }

        .saved-video-copy p {
          margin: 5px 0 0;
          color: #858585;
          font-size: 10px;
        }

        .remove-saved {
          flex: 0 0 auto;
          width: 27px;
          height: 27px;
          border: 1px solid #373737;
          border-radius: 6px;
          background: #171717;
          color: #aaa;
          font-size: 19px;
          line-height: 1;
          cursor: pointer;
        }

        .remove-saved:hover {
          border-color: #e32636;
          color: #e32636;
        }

        .remove-unavailable {
          margin: 0 12px 12px;
          padding: 7px 9px;
          border: 1px solid #452126;
          border-radius: 5px;
          background: #1a1011;
          color: #ef7c86;
          font-size: 10px;
          cursor: pointer;
        }

        .saved-loading {
          min-height: 110px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 12px;
          color: #929292;
          font-size: 12px;
        }

        .loading-spinner {
          width: 19px;
          height: 19px;
          border: 2px solid #333;
          border-top-color: #e32636;
          border-radius: 50%;
          animation: spin 0.8s linear infinite;
        }

        .address-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 13px;
        }

        .address-card {
          min-width: 0;
          padding: 15px;
          border: 1px solid #2b2b2b;
          border-radius: 8px;
          background: #0b0b0b;
        }

        .address-card-heading {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          margin-bottom: 11px;
        }

        .address-card-heading strong {
          font-size: 12px;
          overflow-wrap: anywhere;
        }

        .default-label {
          flex: 0 0 auto;
          padding: 4px 5px;
          border-radius: 3px;
          background: #281114;
          color: #ef6571;
          font-size: 8px;
          font-weight: 850;
        }

        .address-card p {
          margin: 5px 0;
          color: #999;
          font-size: 11px;
          line-height: 1.5;
          overflow-wrap: anywhere;
        }

        .address-phone {
          display: inline-block;
          margin-top: 9px;
          color: #ddd;
          font-size: 11px;
        }

        .empty-state {
          min-height: 190px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 25px 15px;
          text-align: center;
        }

        .compact-empty {
          min-height: 155px;
        }

        .empty-icon {
          display: grid;
          place-items: center;
          width: 43px;
          height: 43px;
          margin-bottom: 13px;
          border: 1px solid #4b2227;
          border-radius: 12px;
          background: #1b1012;
          color: #e32636;
          font-size: 23px;
        }

        .empty-state strong {
          font-size: 13px;
          font-weight: 800;
        }

        .empty-state p {
          max-width: 350px;
          margin: 7px 0 14px;
          color: #888;
          font-size: 11px;
          line-height: 1.6;
        }

        .support-panel {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 25px;
        }

        .support-panel .panel-description {
          margin-bottom: 0;
        }

        .support-links {
          display: flex;
          flex-wrap: wrap;
          justify-content: flex-end;
          gap: 10px;
          max-width: 510px;
        }

        .support-links a {
          min-height: 40px;
          padding: 0 13px;
          font-size: 10px;
          letter-spacing: 0.1px;
        }

        .deletion-panel {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
          padding: 22px 24px;
          border: 1px solid #422226;
          border-radius: 11px;
          background: #110c0d;
        }

        .deletion-panel h2 {
          font-size: 22px;
        }

        .deletion-panel p {
          max-width: 650px;
          margin: 8px 0 0;
          color: #999;
          font-size: 11px;
          line-height: 1.6;
        }

        .deletion-panel p strong {
          color: #eee;
        }

        .deletion-panel small {
          display: block;
          margin-top: 8px;
          color: #888;
          font-size: 10px;
        }

        .deletion-button {
          flex: 0 0 auto;
          padding: 10px 13px;
          border: 1px solid #71313a;
          border-radius: 6px;
          background: transparent;
          color: #ed7a83;
          font-size: 10px;
          font-weight: 800;
          cursor: pointer;
          transition: background 0.2s;
        }

        .deletion-button:hover {
          background: #241114;
        }

        .profile-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 15px;
          padding: 35px 0 0;
          color: #777;
          font-size: 10px;
        }

        .footer-brand {
          font-size: 21px;
        }

        .profile-footer p {
          margin: 0;
          color: #999;
        }

        .modal-backdrop {
          position: fixed;
          z-index: 100;
          inset: 0;
          display: grid;
          place-items: center;
          padding: 20px;
          background: rgba(0, 0, 0, 0.78);
          backdrop-filter: blur(7px);
          animation: appear 0.2s ease;
        }

        .avatar-modal {
          width: 100%;
          max-width: 430px;
          padding: 24px;
          border: 1px solid #383838;
          border-radius: 14px;
          background: #111;
          box-shadow: 0 25px 90px rgba(0, 0, 0, 0.5);
          animation: modal-in 0.25s ease;
        }

        .modal-heading {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 15px;
          margin-bottom: 22px;
        }

        .modal-heading h2 {
          margin: 0;
          font-family: var(--font-palmyra-brand), sans-serif;
          font-size: 24px;
          font-weight: 400;
          line-height: 1.3;
        }

        .modal-close {
          width: 31px;
          height: 31px;
          border: 1px solid #333;
          border-radius: 7px;
          background: #191919;
          color: #ddd;
          font-size: 21px;
          cursor: pointer;
        }

        .avatar-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
        }

        .avatar-option {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 7px;
          padding: 13px 5px;
          border: 1px solid #303030;
          border-radius: 8px;
          background: #0b0b0b;
          color: #fff;
          cursor: pointer;
          transition: 0.2s;
        }

        .avatar-option:hover,
        .avatar-option.selected {
          border-color: #e32636;
          background: #1b1012;
        }

        .avatar-option > span {
          font-size: 27px;
        }

        .avatar-option small {
          color: #aaa;
          font-size: 9px;
        }

        .modal-footnote {
          margin: 18px 0 0;
          color: #777;
          font-size: 10px;
          text-align: center;
        }

        @keyframes appear {
          from {
            opacity: 0;
          }
          to {
            opacity: 1;
          }
        }

        @keyframes modal-in {
          from {
            opacity: 0;
            transform: translateY(8px) scale(0.98);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        @keyframes spin {
          to {
            transform: rotate(360deg);
          }
        }

        @media (max-width: 850px) {
          .account-hero {
            align-items: flex-start;
            flex-direction: column;
          }

          .account-stats {
            width: 100%;
            justify-content: space-around;
            padding-top: 18px;
            border-top: 1px solid #292929;
          }

          .content-grid {
            grid-template-columns: 1fr;
          }

          .saved-video-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .support-panel {
            align-items: flex-start;
            flex-direction: column;
          }

          .support-links {
            justify-content: flex-start;
          }
        }

        @media (max-width: 560px) {
          .profile-page {
            padding: 0 14px 35px;
          }

          .topbar {
            height: 65px;
          }

          .brand {
            font-size: 21px;
            letter-spacing: 0.8px;
          }

          .top-links {
            gap: 14px;
          }

          .top-links a {
            font-size: 10px;
          }

          .page-heading {
            align-items: flex-start;
            flex-direction: column;
            padding: 34px 0 23px;
          }

          .page-heading h1 {
            font-size: 42px;
            letter-spacing: 0;
          }

          .signout-button {
            align-self: flex-start;
          }

          .account-hero {
            padding: 19px;
          }

          .account-identity {
            gap: 13px;
          }

          .avatar-button {
            width: 69px;
            height: 69px;
            border-radius: 18px;
          }

          .avatar-emoji {
            font-size: 32px;
          }

          .identity-details h2 {
            font-size: 22px;
          }

          .account-email {
            max-width: 210px;
            font-size: 11px;
          }

          .account-stats {
            gap: 9px;
          }

          .stat {
            min-width: 0;
          }

          .stat strong {
            font-size: 23px;
          }

          .stat span {
            font-size: 7px;
            letter-spacing: 0.4px;
          }

          .stat-divider {
            height: 28px;
          }

          .panel {
            padding: 18px;
            margin-bottom: 15px;
          }

          .section-heading {
            align-items: flex-start;
            gap: 12px;
            flex-wrap: wrap;
          }

          .section-heading h2,
          .support-panel h2,
          .deletion-panel h2 {
            font-size: 20px;
          }

          .text-button {
            min-height: 39px;
            padding: 0 11px;
            font-size: 9px;
            white-space: normal;
            text-align: center;
          }

          .detail-row {
            gap: 10px;
            font-size: 11px;
          }

          .detail-row > span {
            flex: 0 0 37%;
          }

          .detail-row strong {
            flex: 1;
          }

          .order-row {
            flex-wrap: wrap;
            gap: 10px;
          }

          .order-info {
            min-width: calc(100% - 55px);
          }

          .order-amount {
            margin-left: auto;
          }

          .saved-video-grid {
            grid-template-columns: 1fr 1fr;
            gap: 10px;
          }

          .saved-video-details {
            padding: 9px;
          }

          .saved-video-copy h3 {
            font-size: 10px;
          }

          .remove-saved {
            width: 24px;
            height: 24px;
          }

          .address-grid {
            grid-template-columns: 1fr;
          }

          .support-links {
            display: grid;
            grid-template-columns: 1fr;
            width: 100%;
            max-width: none;
          }

          .support-links a {
            justify-content: space-between;
            width: 100%;
            box-sizing: border-box;
            min-height: 44px;
          }

          .deletion-panel {
            align-items: flex-start;
            flex-direction: column;
            padding: 19px;
          }

          .deletion-button {
            width: 100%;
          }

          .profile-footer {
            flex-wrap: wrap;
            justify-content: center;
            text-align: center;
          }

          .profile-footer > * {
            width: 100%;
          }

          .avatar-modal {
            padding: 19px;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          *,
          *::before,
          *::after {
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
            transition-duration: 0.01ms !important;
          }
        }
      `}</style>
    </main>
  );
}