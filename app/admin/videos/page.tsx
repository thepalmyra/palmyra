
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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

  const categories = useMemo(() => {
    return Array.from(
      new Set([
        ...DEFAULT_CATEGORIES,
        ...videos.map((video) => video.category).filter(Boolean),
      ]),
    ).sort((a, b) => a.localeCompare(b));
  }, [videos]);

  const stats = useMemo(() => ({
    total: videos.length,
    visible: videos.filter((video) => !video.is_hidden).length,
    hidden: videos.filter((video) => video.is_hidden).length,
    featured: videos.filter((video) => video.featured).length,
  }), [videos]);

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

  const addVideo = async (event: React.FormEvent<HTMLFormElement>) => {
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

  const saveEdit = async (event: React.FormEvent<HTMLFormElement>) => {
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

          <div className="caption">STORE ADMINISTRATION</div>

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
              <Link href="/login?next=/admin/videos" className="button primary">
                Go to sign in →
              </Link>
            </>
          ) : forbidden ? (
            <>
              <h1>Administrator access only</h1>
              <p>Your account is not authorized to manage videos.</p>
              <Link href="/login?next=/admin/videos" className="button primary">
                Return to sign in →
              </Link>
            </>
          ) : (
            <>
              <h1>Unable to load videos</h1>
              <p>{error || "Something went wrong."}</p>
              <button className="button primary" onClick={() => void loadVideos()}>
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
            max-width: 430px;
            padding: 38px;
            border: 1px solid #343434;
            border-radius: 20px;
            background: #141414;
            text-align: center;
            box-sizing: border-box;
          }
          .brand {
            color: #fff;
            font-size: 30px;
            font-weight: 900;
            letter-spacing: 3px;
            text-decoration: none;
          }
          .brand span { color: #e11d2e; }
          .caption {
            margin: 10px 0 30px;
            color: #888;
            font-size: 10px;
            letter-spacing: 2px;
          }
          h1 { font-size: 25px; }
          p { color: #aaa; font-size: 14px; line-height: 1.7; }
          .button {
            display: inline-flex;
            justify-content: center;
            margin-top: 18px;
            padding: 13px 20px;
            border: 1px solid #444;
            border-radius: 9px;
            background: #202020;
            color: #fff;
            font-weight: 700;
            text-decoration: none;
            cursor: pointer;
          }
          .primary {
            border-color: #e11d2e;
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
            animation: spin .8s linear infinite;
          }
          @keyframes spin { to { transform: rotate(360deg); } }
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
          background: #090909;
          color: #f5f5f5;
          font-family: Arial, Helvetica, sans-serif;
        }
        .container { max-width: 1450px; margin: 0 auto; }
        .topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 18px;
          margin-bottom: 28px;
        }
        .brand {
          font-size: 26px;
          font-weight: 900;
          letter-spacing: 2px;
        }
        .brand span { color: #e11d2e; }
        .subtitle {
          margin-top: 7px;
          color: #929292;
          font-size: 13px;
        }
        .actions { display: flex; flex-wrap: wrap; gap: 10px; }
        .button, .nav-link {
          display: inline-flex;
          min-height: 42px;
          align-items: center;
          justify-content: center;
          padding: 10px 15px;
          border: 1px solid #383838;
          border-radius: 9px;
          background: #191919;
          color: #fff;
          font-size: 12px;
          font-weight: 700;
          text-decoration: none;
          cursor: pointer;
          box-sizing: border-box;
        }
        .primary {
          border-color: #e11d2e;
          background: #e11d2e;
        }
        button:disabled { opacity: .5; cursor: not-allowed; }
        .navigation {
          display: flex;
          flex-wrap: wrap;
          gap: 9px;
          margin-bottom: 28px;
          padding: 12px;
          border: 1px solid #292929;
          border-radius: 13px;
          background: #111;
        }
        .active {
          border-color: #87313a;
          background: #291114;
          color: #ffb5bc;
        }
        .heading {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 20px;
          margin-bottom: 23px;
        }
        .eyebrow {
          margin-bottom: 9px;
          color: #e11d2e;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 2px;
          text-transform: uppercase;
        }
        .heading h1 {
          margin: 0;
          font-size: clamp(29px, 4vw, 42px);
          letter-spacing: -1.5px;
        }
        .heading p {
          max-width: 650px;
          color: #999;
          font-size: 13px;
          line-height: 1.7;
        }
        .stats {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 13px;
          margin: 22px 0;
        }
        .stat {
          position: relative;
          overflow: hidden;
          padding: 20px;
          border: 1px solid #2d2d2d;
          border-radius: 14px;
          background: linear-gradient(145deg, #191919, #101010);
        }
        .stat-label {
          color: #999;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: .5px;
        }
        .stat-number {
          margin-top: 12px;
          font-size: 32px;
          font-weight: 800;
          letter-spacing: -1px;
        }
        .stat-line {
          position: absolute;
          right: 0;
          bottom: 0;
          left: 0;
          height: 3px;
          background: #e11d2e;
          opacity: .8;
        }
        .panel {
          margin-top: 20px;
          padding: 23px;
          border: 1px solid #2b2b2b;
          border-radius: 15px;
          background: #111;
        }
        .panel-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 15px;
          margin-bottom: 18px;
        }
        .panel h2 {
          margin: 0;
          font-size: 18px;
        }
        .muted {
          color: #929292;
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
          border: 1px solid #285c3c;
          background: #102117;
          color: #a9edc0;
        }
        .error {
          border: 1px solid #71313a;
          background: #241114;
          color: #ffb8bf;
        }
        .form-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 15px;
        }
        .field {
          display: flex;
          min-width: 0;
          flex-direction: column;
          gap: 8px;
        }
        .full { grid-column: 1 / -1; }
        label {
          color: #bdbdbd;
          font-size: 11px;
          font-weight: 700;
        }
        input, textarea, select {
          width: 100%;
          min-height: 44px;
          padding: 11px 12px;
          box-sizing: border-box;
          border: 1px solid #363636;
          border-radius: 9px;
          outline: none;
          background: #181818;
          color: #fff;
          font: inherit;
          font-size: 13px;
        }
        textarea { min-height: 95px; resize: vertical; }
        input:focus, textarea:focus, select:focus {
          border-color: #a43a44;
        }
        .check-row {
          display: flex;
          align-items: center;
          gap: 10px;
          color: #ddd;
          font-size: 13px;
        }
        .check-row input {
          width: 17px;
          min-height: 17px;
          accent-color: #e11d2e;
        }
        .form-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          margin-top: 19px;
        }
        .toolbar {
          display: grid;
          grid-template-columns: minmax(180px, 1fr) 180px 190px;
          gap: 11px;
          margin-bottom: 15px;
        }
        .toolbar input { min-width: 0; }
        .toolbar select { width: 100%; }
        .bulkbar {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin: 13px 0;
          padding: 12px;
          border: 1px solid #343434;
          border-radius: 10px;
          background: #191919;
        }
        .bulk-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }
        .small-button {
          min-height: 34px;
          padding: 8px 11px;
          border: 1px solid #414141;
          border-radius: 8px;
          background: #222;
          color: #eee;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
        }
        .small-button:hover, .button:hover, .nav-link:hover {
          border-color: #a43a44;
        }
        .danger {
          border-color: #71313a;
          color: #ff9ca5;
        }
        .video-list {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 15px;
          margin-top: 17px;
        }
        .video-card {
          min-width: 0;
          overflow: hidden;
          border: 1px solid #303030;
          border-radius: 13px;
          background: #171717;
        }
        .thumb-wrap {
          position: relative;
          overflow: hidden;
          background: #222;
        }
        .thumbnail {
          display: block;
          width: 100%;
          aspect-ratio: 16 / 9;
          object-fit: cover;
          transition: transform .25s ease;
        }
        .video-card:hover .thumbnail { transform: scale(1.025); }
        .preview-button {
          position: absolute;
          inset: 0;
          display: grid;
          place-items: center;
          border: 0;
          background: rgba(0,0,0,.12);
          color: #fff;
          font-size: 34px;
          cursor: pointer;
          text-shadow: 0 2px 10px #000;
        }
        .select-check {
          position: absolute;
          top: 12px;
          left: 12px;
          display: grid;
          width: 28px;
          height: 28px;
          place-items: center;
          border: 1px solid #777;
          border-radius: 7px;
          background: rgba(0,0,0,.8);
        }
        .select-check input {
          width: 16px;
          min-height: 16px;
          accent-color: #e11d2e;
        }
        .video-content { padding: 15px; }
        .video-title {
          margin: 0;
          color: #fff;
          font-size: 15px;
          line-height: 1.5;
          overflow-wrap: anywhere;
        }
        .video-meta {
          margin-top: 6px;
          color: #999;
          font-size: 11px;
          line-height: 1.6;
          overflow-wrap: anywhere;
        }
        .badges {
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
          margin-top: 12px;
        }
        .badge {
          padding: 5px 9px;
          border: 1px solid #414141;
          border-radius: 20px;
          color: #ccc;
          font-size: 10px;
          font-weight: 700;
        }
        .badge-red {
          border-color: #71313a;
          background: #281215;
          color: #ff9ca5;
        }
        .badge-green {
          border-color: #285c3c;
          background: #102117;
          color: #a9edc0;
        }
        .video-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
          margin-top: 14px;
          padding-top: 13px;
          border-top: 1px solid #303030;
        }
        .empty {
          grid-column: 1 / -1;
          padding: 38px 15px;
          color: #999;
          text-align: center;
          line-height: 1.7;
        }
        .modal-backdrop {
          position: fixed;
          z-index: 100;
          inset: 0;
          display: grid;
          place-items: center;
          padding: 20px;
          background: rgba(0,0,0,.85);
        }
        .modal {
          width: 100%;
          max-width: 850px;
          overflow: hidden;
          border: 1px solid #444;
          border-radius: 15px;
          background: #151515;
        }
        .modal-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 14px 17px;
        }
        .modal-title {
          overflow: hidden;
          color: #fff;
          font-size: 14px;
          font-weight: 700;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .close-button {
          width: 34px;
          height: 34px;
          border: 1px solid #444;
          border-radius: 8px;
          background: #222;
          color: #fff;
          cursor: pointer;
        }
        .player {
          display: block;
          width: 100%;
          aspect-ratio: 16 / 9;
          border: 0;
          background: #000;
        }
        @media (max-width: 850px) {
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
          .nav-link { text-align: center; }
          .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .stat { padding: 15px; }
          .stat-number { font-size: 27px; }
          .panel { padding: 15px; }
          .form-grid { grid-template-columns: 1fr; }
          .full { grid-column: auto; }
          .toolbar { grid-template-columns: 1fr; }
          .toolbar input { grid-column: auto; }
          .bulkbar { align-items: flex-start; flex-direction: column; }
          .bulk-actions { width: 100%; }
          .bulk-actions button { flex: 1; }
        }
      `}</style>

      <div className="container">
        <header className="topbar">
          <div>
            <div className="brand">PALMYRA<span>.</span></div>
            <div className="subtitle">Store administration / Video studio</div>
          </div>

          <div className="actions">
            <Link href="/" className="button">View website ↗</Link>
            <button
              className="button primary"
              onClick={() => void loadVideos()}
              disabled={loading}
            >
              {loading ? "Refreshing..." : "↻ Refresh library"}
            </button>
          </div>
        </header>

        <nav className="navigation">
          <Link href="/admin" className="nav-link">Orders</Link>
          <Link href="/admin/analytics" className="nav-link">Analytics</Link>
          <Link href="/admin/products" className="nav-link">Products</Link>
          <Link href="/admin/videos" className="nav-link active">
            Video studio
          </Link>
        </nav>

        <section className="heading">
          <div>
            <div className="eyebrow">Content management</div>
            <h1>Video Studio</h1>
            <p>
              Manage your Palmyra YouTube library, organize categories,
              control visibility and choose featured videos.
              Local videos and permanent banners remain managed in VS Code.
            </p>
          </div>
        </section>

        {error && <div className="error" role="alert">{error}</div>}
        {notice && <div className="notice" role="status">{notice}</div>}

        <section className="stats">
          <div className="stat">
            <div className="stat-label">TOTAL VIDEOS</div>
            <div className="stat-number">{stats.total}</div>
            <div className="stat-line" />
          </div>
          <div className="stat">
            <div className="stat-label">VISIBLE</div>
            <div className="stat-number">{stats.visible}</div>
            <div className="stat-line" />
          </div>
          <div className="stat">
            <div className="stat-label">FEATURED</div>
            <div className="stat-number">{stats.featured}</div>
            <div className="stat-line" />
          </div>
          <div className="stat">
            <div className="stat-label">HIDDEN</div>
            <div className="stat-number">{stats.hidden}</div>
            <div className="stat-line" />
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>{editingId ? "Edit video details" : "Add a YouTube video"}</h2>
            {editingId && <span className="badge badge-red">Editing</span>}
          </div>

          <form onSubmit={editingId ? saveEdit : addVideo}>
            <div className="form-grid">
              <div className="field full">
                <label htmlFor="youtubeUrl">YouTube video URL or ID</label>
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
                    The video ID cannot be changed when editing.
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
                  Choose an existing category or type a new category name.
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
                  placeholder="Enter a short description"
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
                    ? "Save changes"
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
            <h2>Video library</h2>
            <span className="badge">{videos.length} videos</span>
          </div>

          <div className="toolbar">
            <input
              type="search"
              placeholder="Search title, creator or video ID..."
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
              Select all visible results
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
              <div className="empty">Loading video library...</div>
            ) : visibleVideos.length === 0 ? (
              <div className="empty">
                No videos found. Add a YouTube video using the form above.
              </div>
            ) : (
              visibleVideos.map((video) => (
                <article className="video-card" key={video.youtube_id}>
                  <div className="thumb-wrap">
                    <img
                      className="thumbnail"
                      src={`https://img.youtube.com/vi/${video.youtube_id}/hqdefault.jpg`}
                      alt={`${video.title} thumbnail`}
                      loading="lazy"
                    />

                    <button
                      className="preview-button"
                      type="button"
                      onClick={() => setPreviewVideo(video)}
                      aria-label={`Preview ${video.title}`}
                    >
                      ▶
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
                      {video.name || "Creator not specified"} · {video.category}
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
                        <span className="badge badge-red">Featured</span>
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
                        Preview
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
                        {video.featured ? "Unfeature" : "Make featured"}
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

        <div className="muted" style={{ marginTop: 20 }}>
          Note: This page manages Admin YouTube library entries only.
          Local videos, thumbnails and permanent banners remain managed
          through lib/videos.ts and your project files.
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
            aria-label="Video preview"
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
              src={`https://www.youtube-nocookie.com/embed/${previewVideo.youtube_id}?autoplay=1&rel=0`}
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
