
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type AdminVideo = {
  youtube_id: string;
  title: string;
  name?: string | null;
  description?: string | null;
  category: string;
  featured: boolean;
  is_hidden: boolean;
  created_at?: string;
};

type AccessState =
  | "checking"
  | "signed-out"
  | "forbidden"
  | "error"
  | "ready";

type VideoForm = {
  youtubeUrl: string;
  title: string;
  name: string;
  description: string;
  category: string;
  featured: boolean;
};

const DEFAULT_CATEGORIES = [
  "Live Stream",
  "LevelUp",
  "Featured",
  "Football",
  "Movies",
];

const EMPTY_FORM: VideoForm = {
  youtubeUrl: "",
  title: "",
  name: "",
  description: "",
  category: "Football",
  featured: false,
};

export default function AdminVideosPage() {
  const supabase = useMemo(() => createClient(), []);

  const [videos, setVideos] = useState<AdminVideo[]>([]);
  const [access, setAccess] = useState<AccessState>("checking");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [form, setForm] = useState<VideoForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const [selected, setSelected] = useState<string[]>([]);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [previewVideo, setPreviewVideo] = useState<AdminVideo | null>(null);

  const getToken = async () => {
    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError || !session?.access_token) {
      throw new Error("Your session has expired. Please sign in again.");
    }

    return session.access_token;
  };

  const apiRequest = async (
    method: "GET" | "POST" | "PATCH" | "DELETE",
    body?: Record<string, unknown>,
  ) => {
    const token = await getToken();

    const response = await fetch("/api/admin/videos", {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: "no-store",
    });

    const result = await response.json().catch(() => ({}));

    if (response.status === 401) {
      setAccess("signed-out");
      throw new Error("Please sign in again.");
    }

    if (response.status === 403) {
      setAccess("forbidden");
      throw new Error("Administrator access only.");
    }

    if (!response.ok) {
      throw new Error(
        result.error || `Request failed (${response.status}).`,
      );
    }

    return result;
  };

  const loadVideos = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const token = await getToken();

      const response = await fetch("/api/admin/videos", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });

      const result = await response.json().catch(() => ({}));

      if (response.status === 401) {
        setAccess("signed-out");
        return;
      }

      if (response.status === 403) {
        setAccess("forbidden");
        return;
      }

      if (!response.ok) {
        throw new Error(result.error || "Unable to load videos.");
      }

      if (!Array.isArray(result.videos)) {
        throw new Error("Unexpected response from the videos API.");
      }

      setVideos(result.videos as AdminVideo[]);
      setSelected([]);
      setAccess("ready");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load videos.",
      );

      setAccess((current) =>
        current === "signed-out" || current === "forbidden"
          ? current
          : "error",
      );
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void loadVideos();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        setVideos([]);
        setAccess("signed-out");
      } else if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED"
      ) {
        void loadVideos();
      }
    });

    return () => subscription.unsubscribe();
  }, [loadVideos, supabase]);

  useEffect(() => {
    if (!previewVideo) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreviewVideo(null);
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewVideo]);

  const categories = useMemo(() => {
    return Array.from(
      new Set([
        ...DEFAULT_CATEGORIES,
        ...videos.map((video) => video.category).filter(Boolean),
      ]),
    ).sort((a, b) => a.localeCompare(b));
  }, [videos]);

  const stats = useMemo(
    () => ({
      total: videos.length,
      visible: videos.filter((video) => !video.is_hidden).length,
      hidden: videos.filter((video) => video.is_hidden).length,
      featured: videos.filter((video) => video.featured).length,
    }),
    [videos],
  );

  const visibleVideos = useMemo(() => {
    const term = search.trim().toLowerCase();

    return videos.filter((video) => {
      const matchesSearch = [
        video.title,
        video.name,
        video.description,
        video.category,
        video.youtube_id,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(term);

      const matchesStatus =
        filter === "all" ||
        (filter === "visible" && !video.is_hidden) ||
        (filter === "hidden" && video.is_hidden) ||
        (filter === "featured" && video.featured);

      const matchesCategory =
        categoryFilter === "all" ||
        video.category === categoryFilter;

      return matchesSearch && matchesStatus && matchesCategory;
    });
  }, [videos, search, filter, categoryFilter]);

  const updateForm = (
    field: keyof VideoForm,
    value: string | boolean,
  ) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
  };

  const addVideo = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");

    try {
      await apiRequest("POST", {
        youtubeUrl: form.youtubeUrl.trim(),
        title: form.title.trim(),
        name: form.name.trim(),
        description: form.description.trim(),
        category: form.category.trim(),
        featured: form.featured,
      });

      resetForm();
      setNotice("YouTube video added successfully.");
      await loadVideos();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to add video.");
    } finally {
      setSaving(false);
    }
  };

  const startEditing = (video: AdminVideo) => {
    setEditingId(video.youtube_id);

    setForm({
      youtubeUrl: `https://www.youtube.com/watch?v=${video.youtube_id}`,
      title: video.title,
      name: video.name || "",
      description: video.description || "",
      category: video.category,
      featured: video.featured,
    });

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const saveEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingId) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
      await apiRequest("PATCH", {
        youtube_id: editingId,
        title: form.title.trim(),
        name: form.name.trim(),
        description: form.description.trim(),
        category: form.category.trim(),
        featured: form.featured,
      });

      resetForm();
      setNotice("Video details updated successfully.");
      await loadVideos();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update video.",
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleHidden = async (video: AdminVideo) => {
    setError("");
    setNotice("");

    try {
      await apiRequest("PATCH", {
        youtube_id: video.youtube_id,
        is_hidden: !video.is_hidden,
      });

      setNotice(
        video.is_hidden
          ? "Video is now visible."
          : "Video has been hidden.",
      );

      await loadVideos();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to change visibility.",
      );
    }
  };

  const toggleFeatured = async (video: AdminVideo) => {
    setError("");
    setNotice("");

    try {
      await apiRequest("PATCH", {
        youtube_id: video.youtube_id,
        featured: !video.featured,
      });

      setNotice("Featured setting updated.");
      await loadVideos();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update video.",
      );
    }
  };

  const deleteVideo = async (video: AdminVideo) => {
    const confirmed = window.confirm(
      `Permanently delete "${video.title}" from the Admin YouTube library? This cannot be undone.`,
    );

    if (!confirmed) return;

    setError("");
    setNotice("");

    try {
      await apiRequest("DELETE", {
        youtube_id: video.youtube_id,
      });

      if (editingId === video.youtube_id) resetForm();

      setNotice("Video deleted from the Admin YouTube library.");
      await loadVideos();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete video.",
      );
    }
  };

  const toggleSelected = (id: string) => {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  };

  const selectAllVisible = () => {
    const ids = visibleVideos.map((video) => video.youtube_id);

    setSelected((current) => {
      const allSelected = ids.every((id) => current.includes(id));

      if (allSelected) {
        return current.filter((id) => !ids.includes(id));
      }

      return Array.from(new Set([...current, ...ids]));
    });
  };

  const bulkVisibility = async (hide: boolean) => {
    if (selected.length === 0) return;

    setBulkLoading(true);
    setError("");
    setNotice("");

    try {
      for (const youtube_id of selected) {
        await apiRequest("PATCH", {
          youtube_id,
          is_hidden: hide,
        });
      }

      setNotice(
        `${selected.length} video(s) ${hide ? "hidden" : "made visible"}.`,
      );

      await loadVideos();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update selected videos.",
      );
      await loadVideos();
    } finally {
      setBulkLoading(false);
    }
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

          <div className="caption">PALMYRA CONTENT MANAGEMENT</div>

          {checking ? (
            <>
              <div className="loader" />
              <h1>Verifying access</h1>
              <p>Please wait while we verify your administrator access.</p>
            </>
          ) : signedOut ? (
            <>
              <h1>Sign-in required</h1>
              <p>Sign in with your administrator account to manage videos.</p>
              <Link
                href="/login?next=/admin/videos"
                className="auth-button"
              >
                Go to sign in <span>→</span>
              </Link>
            </>
          ) : forbidden ? (
            <>
              <h1>Administrator access only</h1>
              <p>Your account is not authorized to manage videos.</p>
              <Link
                href="/login?next=/admin/videos"
                className="auth-button"
              >
                Return to sign in <span>→</span>
              </Link>
            </>
          ) : (
            <>
              <h1>Unable to load videos</h1>
              <p>{error || "Something went wrong."}</p>
              <button
                className="auth-button"
                onClick={() => void loadVideos()}
              >
                Try again <span>↻</span>
              </button>
            </>
          )}

          <Link href="/admin" className="back-link">
            ← Back to Admin Dashboard
          </Link>
        </div>

        <style jsx>{`
          .auth-screen {
            min-height: 100vh;
            display: grid;
            place-items: center;
            padding: 24px;
            background: #0b0b0c;
            color: #f5f5f5;
            font-family: Arial, Helvetica, sans-serif;
          }
          .auth-card {
            width: 100%;
            max-width: 440px;
            padding: 42px;
            box-sizing: border-box;
            border: 1px solid #38383c;
            border-radius: 20px;
            background: #151516;
            text-align: center;
            box-shadow: 0 24px 80px rgba(0,0,0,.35);
          }
          .brand {
            color: #f5f5f5;
            font-size: 31px;
            font-weight: 900;
            letter-spacing: 4px;
            text-decoration: none;
          }
          .brand span { color: #ef3038; }
          .caption {
            margin: 12px 0 32px;
            color: #ef555b;
            font-size: 10px;
            font-weight: 800;
            letter-spacing: 2.5px;
          }
          h1 { font-size: 25px; }
          p { color: #a5a5aa; font-size: 14px; line-height: 1.8; }
          .auth-button {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 12px;
            margin-top: 20px;
            padding: 14px 22px;
            border: 1px solid #ef3038;
            border-radius: 9px;
            background: #ef3038;
            color: #fff;
            font-size: 13px;
            font-weight: 800;
            text-decoration: none;
            cursor: pointer;
          }
          .auth-button:hover {
            border-color: #ff454d;
            background: #ff454d;
          }
          .back-link {
            display: block;
            margin-top: 30px;
            color: #a5a5aa;
            font-size: 13px;
            text-decoration: none;
          }
          .back-link:hover { color: #ff454d; }
          .loader {
            width: 32px;
            height: 32px;
            margin: 0 auto 20px;
            border: 3px solid #38383c;
            border-top-color: #ef3038;
            border-radius: 50%;
            animation: spin .8s linear infinite;
          }
          @keyframes spin { to { transform: rotate(360deg); } }
          @media (max-width: 480px) {
            .auth-card { padding: 30px 22px; }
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
          box-sizing: border-box;
          background: #0b0b0c;
          color: #f5f5f5;
          font-family: Arial, Helvetica, sans-serif;
        }
        .container {
          width: 100%;
          max-width: 1500px;
          margin: 0 auto;
        }
        .topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;
          margin-bottom: 25px;
        }
        .brand {
          color: #f5f5f5;
          font-size: 27px;
          font-weight: 900;
          letter-spacing: 3px;
        }
        .brand span { color: #ef3038; }
        .subtitle {
          margin-top: 7px;
          color: #929298;
          font-size: 12px;
          letter-spacing: .4px;
        }
        .actions {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
        }
        .button, .nav-link {
          display: inline-flex;
          min-height: 42px;
          align-items: center;
          justify-content: center;
          gap: 8px;
          padding: 10px 16px;
          box-sizing: border-box;
          border: 1px solid #39393e;
          border-radius: 9px;
          background: #19191b;
          color: #e9e9ec;
          font-size: 12px;
          font-weight: 700;
          text-decoration: none;
          cursor: pointer;
          transition: border-color .2s, background .2s, color .2s;
        }
        .button:hover, .nav-link:hover {
          border-color: #ef3038;
          color: #ff555c;
        }
        .primary {
          border-color: #ef3038;
          background: #ef3038;
          color: #fff;
        }
        .primary:hover {
          border-color: #ff454d;
          background: #ff454d;
          color: #fff;
        }
        button:disabled { opacity: .5; cursor: not-allowed; }
        .navigation {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          margin-bottom: 30px;
          padding: 10px;
          border: 1px solid #303035;
          border-radius: 13px;
          background: #121214;
        }
        .active {
          border-color: #ef3038;
          background: rgba(239,48,56,.13);
          color: #ff555c;
        }
        .heading {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 20px;
          margin: 30px 0 22px;
        }
        .eyebrow {
          margin-bottom: 10px;
          color: #ef454d;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 2.5px;
          text-transform: uppercase;
        }
        .heading h1 {
          margin: 0;
          color: #f5f5f5;
          font-size: clamp(30px, 4vw, 44px);
          font-weight: 800;
          letter-spacing: -1.7px;
        }
        .heading p {
          max-width: 690px;
          margin: 12px 0 0;
          color: #a4a4aa;
          font-size: 13px;
          line-height: 1.8;
        }
        .heading-side {
          flex-shrink: 0;
          padding: 11px 14px;
          border: 1px solid #503237;
          border-radius: 9px;
          background: #1d1416;
          color: #ff555c;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 1px;
        }
        .stats {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 14px;
          margin: 24px 0;
        }
        .stat {
          position: relative;
          overflow: hidden;
          min-width: 0;
          padding: 21px;
          border: 1px solid #343439;
          border-radius: 14px;
          background: linear-gradient(145deg, #1c1c1f, #121214 75%);
        }
        .stat-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }
        .stat-label {
          color: #a6a6ad;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1.3px;
        }
        .stat-icon {
          display: grid;
          width: 32px;
          height: 32px;
          place-items: center;
          border: 1px solid #59363a;
          border-radius: 9px;
          background: #291719;
          color: #ff555c;
          font-size: 15px;
        }
        .stat-number {
          margin-top: 13px;
          color: #f5f5f5;
          font-size: 34px;
          font-weight: 800;
          letter-spacing: -1.5px;
        }
        .stat-line {
          position: absolute;
          right: 0;
          bottom: 0;
          left: 0;
          height: 2px;
          background: #ef3038;
          opacity: .85;
        }
        .panel {
          margin-top: 19px;
          padding: 24px;
          border: 1px solid #343439;
          border-radius: 15px;
          background: #131315;
          box-shadow: 0 10px 35px rgba(0,0,0,.12);
        }
        .panel-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 15px;
          margin-bottom: 20px;
        }
        .panel-title-wrap {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .panel-icon {
          display: grid;
          width: 38px;
          height: 38px;
          flex-shrink: 0;
          place-items: center;
          border: 1px solid #59363a;
          border-radius: 10px;
          background: #241517;
          color: #ff555c;
          font-size: 16px;
        }
        .panel h2 {
          margin: 0;
          color: #f1f1f3;
          font-size: 17px;
          font-weight: 800;
        }
        .panel-subtitle {
          margin-top: 5px;
          color: #898990;
          font-size: 11px;
        }
        .muted {
          color: #9999a0;
          font-size: 12px;
          line-height: 1.7;
        }
        .notice, .error {
          margin: 15px 0;
          padding: 13px 15px;
          border-radius: 10px;
          font-size: 13px;
          line-height: 1.7;
          overflow-wrap: anywhere;
        }
        .notice {
          border: 1px solid #3f6548;
          background: #142019;
          color: #b8dfc1;
        }
        .error {
          border: 1px solid #704044;
          background: #251416;
          color: #f0b7bb;
        }
        .form-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px;
        }
        .field {
          display: flex;
          min-width: 0;
          flex-direction: column;
          gap: 8px;
        }
        .full { grid-column: 1 / -1; }
        label {
          color: #c9c9cf;
          font-size: 11px;
          font-weight: 700;
        }
        input, textarea, select {
          width: 100%;
          min-height: 45px;
          padding: 12px 13px;
          box-sizing: border-box;
          border: 1px solid #3b3b41;
          border-radius: 9px;
          outline: none;
          background: #1a1a1d;
          color: #f5f5f5;
          font: inherit;
          font-size: 13px;
          transition: border-color .2s, box-shadow .2s;
        }
        input::placeholder, textarea::placeholder { color: #707078; }
        input:focus, textarea:focus, select:focus {
          border-color: #ef3038;
          box-shadow: 0 0 0 3px rgba(239,48,56,.12);
        }
        textarea { min-height: 100px; resize: vertical; }
        select option { background: #1a1a1d; color: #f5f5f5; }
        .check-row {
          display: flex;
          align-items: center;
          gap: 10px;
          color: #dedee3;
          font-size: 12px;
        }
        .check-row input {
          width: 17px;
          min-height: 17px;
          margin: 0;
          accent-color: #ef3038;
        }
        .form-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          margin-top: 20px;
          padding-top: 17px;
          border-top: 1px solid #303035;
        }
        .toolbar {
          display: grid;
          grid-template-columns: minmax(180px, 1fr) 180px 190px;
          gap: 11px;
          margin-bottom: 16px;
        }
        .toolbar input, .toolbar select { min-width: 0; }
        .bulkbar {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin: 14px 0;
          padding: 13px;
          border: 1px solid #343439;
          border-radius: 10px;
          background: #19191c;
        }
        .bulk-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }
        .small-button {
          min-height: 35px;
          padding: 8px 12px;
          border: 1px solid #49494f;
          border-radius: 8px;
          background: #222226;
          color: #e6e6eb;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          transition: .2s ease;
        }
        .small-button:hover {
          border-color: #ef3038;
          color: #ff555c;
        }
        .small-button:disabled { opacity: .45; cursor: not-allowed; }
        .danger {
          border-color: #684044;
          color: #e9a9ae;
        }
        .danger:hover {
          border-color: #ef3038;
          color: #ffb5ba;
        }
        .video-list {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px;
          margin-top: 18px;
        }
        .video-card {
          min-width: 0;
          overflow: hidden;
          border: 1px solid #38383e;
          border-radius: 13px;
          background: #19191b;
          transition: border-color .2s, transform .2s, box-shadow .2s;
        }
        .video-card:hover {
          border-color: #a33a40;
          transform: translateY(-2px);
          box-shadow: 0 12px 28px rgba(0,0,0,.22);
        }
        .thumb-wrap {
          position: relative;
          overflow: hidden;
          background: #242427;
        }
        .thumbnail {
          display: block;
          width: 100%;
          aspect-ratio: 16 / 9;
          object-fit: cover;
          transition: transform .3s ease;
        }
        .video-card:hover .thumbnail { transform: scale(1.025); }
        .preview-button {
          position: absolute;
          inset: 0;
          display: grid;
          place-items: center;
          border: 0;
          background: rgba(0,0,0,.16);
          color: #fff;
          font-size: 38px;
          cursor: pointer;
          text-shadow: 0 2px 12px #000;
        }
        .play-circle {
          display: grid;
          width: 58px;
          height: 58px;
          place-items: center;
          border: 1px solid rgba(255,255,255,.65);
          border-radius: 50%;
          background: rgba(15,15,15,.72);
          transition: transform .2s, background .2s;
        }
        .preview-button:hover .play-circle {
          transform: scale(1.08);
          background: rgba(239,48,56,.94);
          color: #fff;
        }
        .select-check {
          position: absolute;
          top: 12px;
          left: 12px;
          display: grid;
          width: 30px;
          height: 30px;
          place-items: center;
          border: 1px solid #77777f;
          border-radius: 8px;
          background: rgba(0,0,0,.78);
        }
        .select-check input {
          width: 16px;
          min-height: 16px;
          margin: 0;
          accent-color: #ef3038;
        }
        .video-content { padding: 16px; }
        .video-title {
          margin: 0;
          color: #f4f4f6;
          font-size: 15px;
          font-weight: 800;
          line-height: 1.5;
          overflow-wrap: anywhere;
        }
        .video-meta {
          margin-top: 7px;
          color: #a4a4ab;
          font-size: 11px;
          line-height: 1.7;
          overflow-wrap: anywhere;
        }
        .badges {
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
          margin-top: 13px;
        }
        .badge {
          display: inline-flex;
          align-items: center;
          padding: 5px 9px;
          border: 1px solid #49494f;
          border-radius: 20px;
          background: #212125;
          color: #c9c9cf;
          font-size: 10px;
          font-weight: 700;
        }
        .badge-gold {
          border-color: #78383d;
          background: #2b1719;
          color: #ff6269;
        }
        .badge-green {
          border-color: #3f5a3c;
          background: #182218;
          color: #b5d5a7;
        }
        .badge-red {
          border-color: #68413b;
          background: #281619;
          color: #f0a5aa;
        }
        .video-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
          margin-top: 15px;
          padding-top: 14px;
          border-top: 1px solid #343439;
        }
        .empty {
          grid-column: 1 / -1;
          padding: 42px 15px;
          border: 1px dashed #49494f;
          border-radius: 12px;
          color: #a4a4ab;
          text-align: center;
          line-height: 1.8;
        }
        .empty-icon {
          margin-bottom: 10px;
          color: #ef454d;
          font-size: 26px;
        }
        .footer-note {
          margin-top: 20px;
          padding: 14px 16px;
          border: 1px solid #343439;
          border-radius: 10px;
          background: #141416;
          color: #919198;
          font-size: 11px;
          line-height: 1.8;
        }
        .footer-note strong { color: #ff555c; }
        .modal-backdrop {
          position: fixed;
          z-index: 100;
          inset: 0;
          display: grid;
          place-items: center;
          padding: 20px;
          background: rgba(0,0,0,.88);
          backdrop-filter: blur(5px);
        }
        .modal {
          width: 100%;
          max-width: 900px;
          overflow: hidden;
          border: 1px solid #66363a;
          border-radius: 15px;
          background: #151517;
          box-shadow: 0 25px 90px rgba(0,0,0,.6);
        }
        .modal-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 15px 18px;
          border-bottom: 1px solid #39393e;
        }
        .modal-title {
          overflow: hidden;
          color: #f5f5f5;
          font-size: 14px;
          font-weight: 800;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .close-button {
          width: 35px;
          height: 35px;
          flex-shrink: 0;
          border: 1px solid #51464a;
          border-radius: 8px;
          background: #222226;
          color: #ff555c;
          cursor: pointer;
        }
        .player {
          display: block;
          width: 100%;
          aspect-ratio: 16 / 9;
          border: 0;
          background: #000;
        }
        @media (max-width: 900px) {
          .video-list { grid-template-columns: 1fr; }
          .toolbar { grid-template-columns: 1fr 1fr; }
          .toolbar input { grid-column: 1 / -1; }
        }
        @media (max-width: 650px) {
          .page { padding: 18px 12px; }
          .topbar, .heading {
            align-items: flex-start;
            flex-direction: column;
          }
          .actions { width: 100%; }
          .actions .button { flex: 1; }
          .navigation {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .nav-link { padding: 10px 7px; text-align: center; }
          .heading-side { align-self: flex-start; }
          .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .stat { padding: 15px; }
          .stat-number { font-size: 28px; }
          .panel { padding: 15px; }
          .form-grid { grid-template-columns: 1fr; }
          .full { grid-column: auto; }
          .toolbar { grid-template-columns: 1fr; }
          .toolbar input { grid-column: auto; }
          .bulkbar {
            align-items: flex-start;
            flex-direction: column;
          }
          .bulk-actions { width: 100%; }
          .bulk-actions button { flex: 1; }
          .video-actions button { flex: 1 1 auto; }
          .modal-backdrop { padding: 10px; }
        }
        @media (max-width: 380px) {
          .stats { gap: 8px; }
          .stat-label { font-size: 9px; }
          .stat-number { font-size: 25px; }
          .panel-head { align-items: flex-start; }
        }
      `}</style>

      <div className="container">
        <header className="topbar">
          <div>
            <div className="brand">PALMYRA<span>.</span></div>
            <div className="subtitle">
              ADMINISTRATION / CONTENT MANAGEMENT
            </div>
          </div>

          <div className="actions">
            <Link href="/" className="button">
              View website ↗
            </Link>
            <button
              className="button primary"
              onClick={() => void loadVideos()}
              disabled={loading}
            >
              {loading ? "Refreshing..." : "↻ Refresh library"}
            </button>
          </div>
        </header>

        <nav className="navigation" aria-label="Admin navigation">
          <Link href="/admin" className="nav-link">
            Orders
          </Link>

          <Link href="/admin/analytics" className="nav-link">
            Analytics
          </Link>

          <Link href="/admin/products" className="nav-link">
            Products
          </Link>

          <Link href="/admin/videos" className="nav-link active">
            YouTube Video Manager
          </Link>

          <Link href="/admin/local-videos" className="nav-link">
            Local Video Manager
          </Link>
        </nav>

        <section className="heading">
          <div>
            <div className="eyebrow">Palmyra Media / Content Studio</div>
            <h1>YouTube Video Manager</h1>
            <p>
              Manage your YouTube content library. Add videos, organize
              categories, update information, control visibility and select
              featured content. Your separately uploaded local videos are
              managed in the Local Video Manager.
            </p>
          </div>

          <div className="heading-side">
            YOUTUBE LIBRARY
          </div>
        </section>

        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}

        {notice && (
          <div className="notice" role="status">
            {notice}
          </div>
        )}

        <section className="stats">
          <div className="stat">
            <div className="stat-top">
              <div className="stat-label">TOTAL VIDEOS</div>
              <div className="stat-icon">▤</div>
            </div>
            <div className="stat-number">{stats.total}</div>
            <div className="stat-line" />
          </div>

          <div className="stat">
            <div className="stat-top">
              <div className="stat-label">VISIBLE VIDEOS</div>
              <div className="stat-icon">◉</div>
            </div>
            <div className="stat-number">{stats.visible}</div>
            <div className="stat-line" />
          </div>

          <div className="stat">
            <div className="stat-top">
              <div className="stat-label">FEATURED VIDEOS</div>
              <div className="stat-icon">✦</div>
            </div>
            <div className="stat-number">{stats.featured}</div>
            <div className="stat-line" />
          </div>

          <div className="stat">
            <div className="stat-top">
              <div className="stat-label">HIDDEN VIDEOS</div>
              <div className="stat-icon">◌</div>
            </div>
            <div className="stat-number">{stats.hidden}</div>
            <div className="stat-line" />
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div className="panel-title-wrap">
              <div className="panel-icon">＋</div>
              <div>
                <h2>
                  {editingId ? "Edit YouTube video" : "Add a YouTube video"}
                </h2>
                <div className="panel-subtitle">
                  {editingId
                    ? "Update the selected video's information."
                    : "Add a new video to your Palmyra content library."}
                </div>
              </div>
            </div>

            {editingId && (
              <span className="badge badge-gold">EDITING</span>
            )}
          </div>

          <form onSubmit={editingId ? saveEdit : addVideo}>
            <div className="form-grid">
              <div className="field full">
                <label htmlFor="youtubeUrl">
                  YouTube video URL or ID
                </label>
                <input
                  id="youtubeUrl"
                  value={form.youtubeUrl}
                  onChange={(event) =>
                    updateForm("youtubeUrl", event.target.value)
                  }
                  placeholder="https://www.youtube.com/watch?v=XXXXXXXXXXX"
                  required
                  disabled={Boolean(editingId)}
                />
                {editingId && (
                  <span className="muted">
                    The YouTube video ID cannot be changed while editing.
                  </span>
                )}
              </div>

              <div className="field">
                <label htmlFor="videoTitle">Video title</label>
                <input
                  id="videoTitle"
                  value={form.title}
                  onChange={(event) =>
                    updateForm("title", event.target.value)
                  }
                  placeholder="Enter video title"
                  maxLength={180}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="videoName">Creator / Channel name</label>
                <input
                  id="videoName"
                  value={form.name}
                  onChange={(event) =>
                    updateForm("name", event.target.value)
                  }
                  placeholder="Enter channel or creator"
                  maxLength={120}
                />
              </div>

              <div className="field">
                <label htmlFor="videoCategory">Category</label>
                <input
                  id="videoCategory"
                  list="video-categories"
                  value={form.category}
                  onChange={(event) =>
                    updateForm("category", event.target.value)
                  }
                  placeholder="Choose or type a category"
                  maxLength={80}
                  required
                />
                <datalist id="video-categories">
                  {categories.map((category) => (
                    <option key={category} value={category} />
                  ))}
                </datalist>
                <span className="muted">
                  Select an existing category or enter a category name.
                </span>
              </div>

              <div className="field full">
                <label htmlFor="videoDescription">Description</label>
                <textarea
                  id="videoDescription"
                  value={form.description}
                  onChange={(event) =>
                    updateForm("description", event.target.value)
                  }
                  placeholder="Write a short description for this video..."
                  maxLength={500}
                />
              </div>

              <div className="field full">
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={form.featured}
                    onChange={(event) =>
                      updateForm("featured", event.target.checked)
                    }
                  />
                  Mark this video as featured
                </label>
              </div>
            </div>

            <div className="form-actions">
              <button
                className="button primary"
                type="submit"
                disabled={saving}
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Save video changes"
                    : "＋ Add YouTube video"}
              </button>

              {editingId && (
                <button
                  className="button"
                  type="button"
                  onClick={resetForm}
                  disabled={saving}
                >
                  Cancel editing
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div className="panel-title-wrap">
              <div className="panel-icon">▤</div>
              <div>
                <h2>YouTube Content Library</h2>
                <div className="panel-subtitle">
                  Search, filter, preview and manage your video entries.
                </div>
              </div>
            </div>

            <span className="badge badge-gold">
              {videos.length} VIDEOS
            </span>
          </div>

          <div className="toolbar">
            <input
              type="search"
              placeholder="⌕  Search title, creator or video ID..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search videos"
            />

            <select
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              aria-label="Filter video visibility"
            >
              <option value="all">All videos</option>
              <option value="visible">Visible</option>
              <option value="hidden">Hidden</option>
              <option value="featured">Featured</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              aria-label="Filter video category"
            >
              <option value="all">All categories</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </div>

          <div className="muted">
            Showing {visibleVideos.length} of {videos.length} videos.
            Select videos to apply bulk visibility actions.
          </div>

          <div className="bulkbar">
            <label className="check-row">
              <input
                type="checkbox"
                checked={
                  visibleVideos.length > 0 &&
                  visibleVideos.every((video) =>
                    selected.includes(video.youtube_id),
                  )
                }
                onChange={selectAllVisible}
              />
              Select all filtered videos
            </label>

            <div className="bulk-actions">
              <button
                className="small-button"
                type="button"
                disabled={selected.length === 0 || bulkLoading}
                onClick={() => void bulkVisibility(true)}
              >
                {bulkLoading ? "Updating..." : "Hide selected"}
              </button>

              <button
                className="small-button"
                type="button"
                disabled={selected.length === 0 || bulkLoading}
                onClick={() => void bulkVisibility(false)}
              >
                {bulkLoading ? "Updating..." : "Unhide selected"}
              </button>
            </div>

            <span className="muted">{selected.length} selected</span>
          </div>

          <div className="video-list">
            {loading ? (
              <div className="empty">
                <div className="empty-icon">◌</div>
                Loading YouTube library...
              </div>
            ) : visibleVideos.length === 0 ? (
              <div className="empty">
                <div className="empty-icon">▤</div>
                No videos found.
                <br />
                Add a YouTube video using the form above or change your filters.
              </div>
            ) : (
              visibleVideos.map((video) => (
                <article className="video-card" key={video.youtube_id}>
                  <div className="thumb-wrap">
                    <img
                      className="thumbnail"
                      src={`https://img.youtube.com/vi/${encodeURIComponent(
                        video.youtube_id,
                      )}/hqdefault.jpg`}
                      alt={`${video.title} thumbnail`}
                      loading="lazy"
                    />

                    <button
                      className="preview-button"
                      type="button"
                      onClick={() => setPreviewVideo(video)}
                      aria-label={`Preview ${video.title}`}
                    >
                      <span className="play-circle">▶</span>
                    </button>

                    <label className="select-check">
                      <input
                        type="checkbox"
                        checked={selected.includes(video.youtube_id)}
                        onChange={() => toggleSelected(video.youtube_id)}
                        aria-label={`Select ${video.title}`}
                      />
                    </label>
                  </div>

                  <div className="video-content">
                    <h3 className="video-title">{video.title}</h3>

                    <div className="video-meta">
                      {video.name || "Creator not specified"} ·{" "}
                      {video.category}
                    </div>

                    {video.description && (
                      <div className="video-meta">
                        {video.description}
                      </div>
                    )}

                    <div className="video-meta">
                      YouTube ID: {video.youtube_id}
                    </div>

                    <div className="badges">
                      <span className="badge">{video.category}</span>

                      {video.featured && (
                        <span className="badge badge-gold">
                          ✦ Featured
                        </span>
                      )}

                      {video.is_hidden ? (
                        <span className="badge badge-red">Hidden</span>
                      ) : (
                        <span className="badge badge-green">Visible</span>
                      )}
                    </div>

                    <div className="video-actions">
                      <button
                        className="small-button"
                        type="button"
                        onClick={() => setPreviewVideo(video)}
                      >
                        ▶ Preview
                      </button>

                      <button
                        className="small-button"
                        type="button"
                        onClick={() => startEditing(video)}
                      >
                        Edit
                      </button>

                      <button
                        className="small-button"
                        type="button"
                        onClick={() => void toggleFeatured(video)}
                      >
                        {video.featured ? "Remove featured" : "✦ Feature"}
                      </button>

                      <button
                        className="small-button"
                        type="button"
                        onClick={() => void toggleHidden(video)}
                      >
                        {video.is_hidden ? "Unhide" : "Hide"}
                      </button>

                      <button
                        className="small-button danger"
                        type="button"
                        onClick={() => void deleteVideo(video)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
        </section>

        <div className="footer-note">
          <strong>VIDEO LIBRARY SEPARATION:</strong> This page manages
          YouTube video entries only. Use the Local Video Manager for videos
          uploaded to Supabase Storage. Your three permanent Home hero/banner
          videos remain separate and are not managed or changed by this page.
        </div>
      </div>

      {previewVideo && (
        <div
          className="modal-backdrop"
          onClick={() => setPreviewVideo(null)}
          role="presentation"
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label="YouTube video preview"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-head">
              <div className="modal-title">{previewVideo.title}</div>

              <button
                className="close-button"
                type="button"
                onClick={() => setPreviewVideo(null)}
                aria-label="Close preview"
              >
                ✕
              </button>
            </div>

            <iframe
              className="player"
              src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(
                previewVideo.youtube_id,
              )}?autoplay=1&rel=0`}
              title={previewVideo.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          </section>
        </div>
      )}
    </main>
  );
}
