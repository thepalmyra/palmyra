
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

type Category = {
  name: string;
  description?: string;
  home_enabled?: boolean;
  watch_enabled?: boolean;
  home_sort_order?: number;
  watch_sort_order?: number;
};

type AdminVideo = {
  youtube_id: string;
  title: string;
  name?: string | null;
  description?: string | null;
  category: string;
  featured: boolean;
  is_hidden: boolean;
  show_on_home?: boolean;
  show_on_watch?: boolean;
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
  show_on_home: boolean;
  show_on_watch: boolean;
};

const EMPTY_FORM: VideoForm = {
  youtubeUrl: "",
  title: "",
  name: "",
  description: "",
  category: "",
  featured: false,
  show_on_home: true,
  show_on_watch: true,
};

export default function AdminYoutubeVideosPage() {
  const supabase = useMemo(() => createClient(), []);

  const [videos, setVideos] = useState<AdminVideo[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [access, setAccess] = useState<AccessState>("checking");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [form, setForm] = useState<VideoForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [selected, setSelected] = useState<string[]>([]);
  const [previewVideo, setPreviewVideo] = useState<AdminVideo | null>(null);

  const getToken = useCallback(async () => {
    const { data, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError || !data.session?.access_token) {
      throw new Error("Your session has expired. Please sign in again.");
    }

    return data.session.access_token;
  }, [supabase]);

  const apiRequest = useCallback(
    async (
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
    },
    [getToken],
  );

  const loadVideos = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const result = await apiRequest("GET");

      if (!Array.isArray(result.videos)) {
        throw new Error("Unexpected response from the videos API.");
      }

      setVideos(result.videos as AdminVideo[]);
      setCategories(
        Array.isArray(result.categories) ? result.categories : [],
      );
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
  }, [apiRequest]);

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

  const categoryNames = useMemo(() => {
    return Array.from(
      new Set([
        ...categories.map((category) => category.name),
        ...videos.map((video) => video.category).filter(Boolean),
      ]),
    ).sort((a, b) => a.localeCompare(b));
  }, [categories, videos]);

  const stats = useMemo(
    () => ({
      total: videos.length,
      visible: videos.filter((video) => !video.is_hidden).length,
      hidden: videos.filter((video) => video.is_hidden).length,
      featured: videos.filter((video) => video.featured).length,
      home: videos.filter((video) => video.show_on_home !== false).length,
      watch: videos.filter((video) => video.show_on_watch !== false).length,
    }),
    [videos],
  );

  const filteredVideos = useMemo(() => {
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
    setForm({
      ...EMPTY_FORM,
      category: categoryNames[0] || "",
    });
    setEditingId(null);
  };

  const addVideo = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!form.title.trim() || !form.youtubeUrl.trim() || !form.category.trim()) {
      setError("Enter a YouTube URL, title and category.");
      return;
    }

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
        show_on_home: form.show_on_home,
        show_on_watch: form.show_on_watch,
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
      show_on_home: video.show_on_home !== false,
      show_on_watch: video.show_on_watch !== false,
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
        show_on_home: form.show_on_home,
        show_on_watch: form.show_on_watch,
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
        video.is_hidden ? "Video is now visible." : "Video has been hidden.",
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

  const selectAllFiltered = () => {
    const ids = filteredVideos.map((video) => video.youtube_id);

    setSelected((current) => {
      const allSelected =
        ids.length > 0 && ids.every((id) => current.includes(id));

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

  const inputClass =
    "w-full rounded-xl border border-white/10 bg-[#202024] px-4 py-3 text-sm text-white outline-none focus:border-[#ef3038]";

  const labelClass =
    "mb-2 block text-xs font-semibold uppercase tracking-wider text-gray-400";

  const buttonClass =
    "rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-white transition hover:border-[#ef3038] hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50";

  const primaryClass =
    "rounded-xl bg-[#ef3038] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#ff5159] disabled:cursor-not-allowed disabled:opacity-50";

  if (access !== "ready") {
    const signedOut = access === "signed-out";
    const forbidden = access === "forbidden";
    const checking = access === "checking";

    return (
      <main className="grid min-h-screen place-items-center bg-[#101012] p-5 text-white">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#19191d] p-8 text-center">
          <div className="text-3xl font-black tracking-[0.2em]">
            PALMYRA<span className="text-[#ef3038]">.</span>
          </div>

          <p className="mt-4 text-xs font-bold uppercase tracking-[0.2em] text-[#ef3038]">
            YouTube Video Manager
          </p>

          {checking ? (
            <>
              <h1 className="mt-6 text-xl font-bold">Verifying access</h1>
              <p className="mt-2 text-sm text-gray-400">
                Please wait while we verify your administrator access.
              </p>
            </>
          ) : signedOut ? (
            <>
              <h1 className="mt-6 text-xl font-bold">Sign-in required</h1>
              <p className="mt-2 text-sm text-gray-400">
                Sign in with your administrator account to manage videos.
              </p>
              <Link
                href="/login?next=/admin/videos/youtube"
                className="mt-6 inline-block rounded-xl bg-[#ef3038] px-5 py-3 text-sm font-bold"
              >
                Go to sign in
              </Link>
            </>
          ) : forbidden ? (
            <>
              <h1 className="mt-6 text-xl font-bold">
                Administrator access only
              </h1>
              <p className="mt-2 text-sm text-gray-400">
                Your account is not authorized to manage videos.
              </p>
              <Link
                href="/login?next=/admin/videos/youtube"
                className="mt-6 inline-block rounded-xl bg-[#ef3038] px-5 py-3 text-sm font-bold"
              >
                Return to sign in
              </Link>
            </>
          ) : (
            <>
              <h1 className="mt-6 text-xl font-bold">Unable to load videos</h1>
              <p className="mt-2 text-sm text-red-300">
                {error || "Something went wrong."}
              </p>
              <button
                className={`${primaryClass} mt-6`}
                onClick={() => void loadVideos()}
              >
                Try again
              </button>
            </>
          )}

          <Link
            href="/admin/videos"
            className="mt-7 block text-sm text-gray-400 hover:text-white"
          >
            Back to Video Studio
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#101012] px-4 py-7 text-white sm:px-7">
      <div className="mx-auto max-w-7xl">
        <header className="mb-7 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#ef3038]">
              PALMYRA TV / ADMIN
            </p>
            <h1 className="mt-2 text-3xl font-black sm:text-4xl">
              YouTube Manager
            </h1>
            <p className="mt-2 text-sm text-gray-400">
              Add, organize and manage your YouTube content library.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link href="/admin/videos" className={buttonClass}>
              Video Studio
            </Link>
            <Link href="/admin/videos/local" className={buttonClass}>
              Local Video Manager
            </Link>
            <button
              className={primaryClass}
              onClick={() => void loadVideos()}
              disabled={loading}
            >
              {loading ? "Refreshing..." : "Refresh library"}
            </button>
          </div>
        </header>

        {error && (
          <div className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            {error}
          </div>
        )}

        {notice && (
          <div className="mb-5 rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-sm text-green-300">
            {notice}
          </div>
        )}

        <section className="mb-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: "TOTAL VIDEOS", value: stats.total },
            { label: "VISIBLE VIDEOS", value: stats.visible },
            { label: "FEATURED VIDEOS", value: stats.featured },
            { label: "HIDDEN VIDEOS", value: stats.hidden },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-white/10 bg-[#19191d] p-5"
            >
              <p className="text-[10px] font-bold tracking-[0.15em] text-gray-400">
                {item.label}
              </p>
              <p className="mt-3 text-3xl font-black">{item.value}</p>
              <div className="mt-4 h-0.5 w-full bg-[#ef3038]" />
            </div>
          ))}
        </section>

        <section className="mb-7 rounded-2xl border border-[#ef3038]/25 bg-[#ef3038]/5 p-4">
          <p className="text-sm leading-6 text-gray-300">
            <strong className="text-[#ef3038]">Video separation:</strong>{" "}
            This page manages YouTube entries only. Local uploads are managed
            separately. Your three permanent Home banner videos remain
            protected and are not managed here.
          </p>
        </section>

        <section className="mb-8 rounded-2xl border border-white/10 bg-[#19191d] p-5 sm:p-7">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">
                {editingId ? "Edit YouTube video" : "Add a YouTube video"}
              </h2>
              <p className="mt-1 text-sm text-gray-400">
                Paste a YouTube link, enter the details and choose where it
                should appear.
              </p>
            </div>

            {editingId && (
              <span className="rounded-full border border-[#ef3038]/40 bg-[#ef3038]/10 px-3 py-1 text-xs font-bold text-[#ff7379]">
                EDITING
              </span>
            )}
          </div>

          <form onSubmit={editingId ? saveEdit : addVideo} className="space-y-5">
            <div>
              <label className={labelClass}>YouTube video URL or ID</label>
              <input
                className={inputClass}
                value={form.youtubeUrl}
                onChange={(event) =>
                  updateForm("youtubeUrl", event.target.value)
                }
                placeholder="https://www.youtube.com/watch?v=XXXXXXXXXXX"
                required
                disabled={Boolean(editingId)}
              />
              {editingId && (
                <p className="mt-2 text-xs text-gray-500">
                  The YouTube video ID cannot be changed while editing.
                </p>
              )}
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label className={labelClass}>Video title</label>
                <input
                  className={inputClass}
                  value={form.title}
                  onChange={(event) => updateForm("title", event.target.value)}
                  placeholder="Enter video title"
                  maxLength={180}
                  required
                />
              </div>

              <div>
                <label className={labelClass}>Creator / Channel name</label>
                <input
                  className={inputClass}
                  value={form.name}
                  onChange={(event) => updateForm("name", event.target.value)}
                  placeholder="Enter channel or creator"
                  maxLength={120}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Category</label>
              <select
                className={inputClass}
                value={form.category}
                onChange={(event) =>
                  updateForm("category", event.target.value)
                }
                required
              >
                <option value="">Select a category</option>
                {categoryNames.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
              {categoryNames.length === 0 && (
                <p className="mt-2 text-xs text-red-300">
                  Create a category in the Video Studio dashboard first.
                </p>
              )}
            </div>

            <div>
              <label className={labelClass}>Description</label>
              <textarea
                className={inputClass}
                rows={4}
                value={form.description}
                onChange={(event) =>
                  updateForm("description", event.target.value)
                }
                placeholder="Write a short description..."
                maxLength={1000}
              />
            </div>

            <div className="grid gap-4 rounded-xl border border-white/10 bg-black/20 p-4 sm:grid-cols-2">
              <label className="flex items-center gap-3 text-sm text-gray-300">
                <input
                  type="checkbox"
                  checked={form.show_on_home}
                  onChange={(event) =>
                    updateForm("show_on_home", event.target.checked)
                  }
                  className="h-4 w-4 accent-[#ef3038]"
                />
                Show on Home
              </label>

              <label className="flex items-center gap-3 text-sm text-gray-300">
                <input
                  type="checkbox"
                  checked={form.show_on_watch}
                  onChange={(event) =>
                    updateForm("show_on_watch", event.target.checked)
                  }
                  className="h-4 w-4 accent-[#ef3038]"
                />
                Show on Watch
              </label>

              <label className="flex items-center gap-3 text-sm text-gray-300 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={form.featured}
                  onChange={(event) =>
                    updateForm("featured", event.target.checked)
                  }
                  className="h-4 w-4 accent-[#ef3038]"
                />
                Mark this video as featured
              </label>
            </div>

            <div className="flex flex-wrap gap-3 border-t border-white/10 pt-5">
              <button
                type="submit"
                className={primaryClass}
                disabled={saving || categoryNames.length === 0}
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Save video changes"
                    : "Add YouTube video"}
              </button>

              {editingId && (
                <button
                  type="button"
                  className={buttonClass}
                  onClick={resetForm}
                  disabled={saving}
                >
                  Cancel editing
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#19191d] p-5 sm:p-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">YouTube Content Library</h2>
              <p className="mt-1 text-sm text-gray-400">
                {filteredVideos.length} of {videos.length} videos displayed
              </p>
            </div>

            <span className="rounded-full border border-white/10 bg-black/20 px-3 py-2 text-xs font-bold text-gray-300">
              {videos.length} VIDEOS
            </span>
          </div>

          <div className="mb-5 grid gap-3 md:grid-cols-3">
            <input
              className={inputClass}
              type="search"
              placeholder="Search title, creator or ID..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search videos"
            />

            <select
              className={inputClass}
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
              className={inputClass}
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              aria-label="Filter video category"
            >
              <option value="all">All categories</option>
              {categoryNames.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </div>

          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/20 p-4">
            <label className="flex items-center gap-2 text-sm text-gray-300">
              <input
                type="checkbox"
                checked={
                  filteredVideos.length > 0 &&
                  filteredVideos.every((video) =>
                    selected.includes(video.youtube_id),
                  )
                }
                onChange={selectAllFiltered}
                className="h-4 w-4 accent-[#ef3038]"
              />
              Select all filtered videos
            </label>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={buttonClass}
                disabled={selected.length === 0 || bulkLoading}
                onClick={() => void bulkVisibility(true)}
              >
                {bulkLoading ? "Updating..." : "Hide selected"}
              </button>

              <button
                type="button"
                className={buttonClass}
                disabled={selected.length === 0 || bulkLoading}
                onClick={() => void bulkVisibility(false)}
              >
                {bulkLoading ? "Updating..." : "Unhide selected"}
              </button>
            </div>

            <span className="text-xs text-gray-400">
              {selected.length} selected
            </span>
          </div>

          {loading ? (
            <div className="py-12 text-center text-sm text-gray-400">
              Loading YouTube library...
            </div>
          ) : filteredVideos.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/15 p-10 text-center text-sm text-gray-400">
              No videos found. Add a video or change your filters.
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {filteredVideos.map((video) => (
                <article
                  key={video.youtube_id}
                  className="overflow-hidden rounded-2xl border border-white/10 bg-[#111113]"
                >
                  <div className="relative">
                    <img
                      src={`https://i.ytimg.com/vi/${encodeURIComponent(
                        video.youtube_id,
                      )}/hqdefault.jpg`}
                      alt={`${video.title} thumbnail`}
                      loading="lazy"
                      className="aspect-video w-full bg-black object-cover"
                    />

                    <button
                      type="button"
                      onClick={() => setPreviewVideo(video)}
                      className="absolute inset-0 grid place-items-center bg-black/20 text-4xl text-white transition hover:bg-black/40"
                      aria-label={`Preview ${video.title}`}
                    >
                      <span className="grid h-14 w-14 place-items-center rounded-full border border-white/70 bg-black/60">
                        ▶
                      </span>
                    </button>

                    <label className="absolute left-3 top-3 grid h-8 w-8 place-items-center rounded-lg border border-white/20 bg-black/80">
                      <input
                        type="checkbox"
                        checked={selected.includes(video.youtube_id)}
                        onChange={() => toggleSelected(video.youtube_id)}
                        aria-label={`Select ${video.title}`}
                        className="h-4 w-4 accent-[#ef3038]"
                      />
                    </label>

                    <span
                      className={`absolute right-3 top-3 rounded-full px-3 py-1 text-xs font-bold ${
                        video.is_hidden
                          ? "bg-red-600 text-white"
                          : "bg-green-700 text-white"
                      }`}
                    >
                      {video.is_hidden ? "Hidden" : "Visible"}
                    </span>
                  </div>

                  <div className="space-y-3 p-4">
                    <div>
                      <h3 className="font-bold leading-6">{video.title}</h3>
                      <p className="mt-1 text-xs text-[#ff656c]">
                        {video.name || "Creator not specified"} · {video.category}
                      </p>
                      {video.description && (
                        <p className="mt-2 line-clamp-3 text-sm leading-6 text-gray-400">
                          {video.description}
                        </p>
                      )}
                      <p className="mt-2 break-all text-[11px] text-gray-500">
                        YouTube ID: {video.youtube_id}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <span className="rounded-lg bg-white/5 px-2 py-1 text-[11px] text-gray-300">
                        {video.show_on_home === false ? "No Home" : "Home"}
                      </span>
                      <span className="rounded-lg bg-white/5 px-2 py-1 text-[11px] text-gray-300">
                        {video.show_on_watch === false ? "No Watch" : "Watch"}
                      </span>
                      {video.featured && (
                        <span className="rounded-lg border border-[#ef3038]/30 bg-[#ef3038]/10 px-2 py-1 text-[11px] text-[#ff777d]">
                          Featured
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      <button
                        type="button"
                        className={buttonClass}
                        onClick={() => setPreviewVideo(video)}
                      >
                        Preview
                      </button>

                      <button
                        type="button"
                        className={buttonClass}
                        onClick={() => startEditing(video)}
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        className={buttonClass}
                        onClick={() => void toggleFeatured(video)}
                      >
                        {video.featured ? "Unfeature" : "Feature"}
                      </button>

                      <button
                        type="button"
                        className={buttonClass}
                        onClick={() => void toggleHidden(video)}
                      >
                        {video.is_hidden ? "Unhide" : "Hide"}
                      </button>

                      <button
                        type="button"
                        className="rounded-xl border border-red-500/30 px-4 py-3 text-sm font-semibold text-red-300 transition hover:bg-red-500/10"
                        onClick={() => void deleteVideo(video)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <footer className="mt-6 rounded-xl border border-white/10 bg-[#19191d] p-4 text-xs leading-6 text-gray-400">
          <strong className="text-[#ef3038]">PALMYRA VIDEO SEPARATION:</strong>{" "}
          YouTube videos are managed here. Supabase Storage uploads are managed
          in Local Video Manager. The three permanent Home hero videos remain
          separate and are not managed by either page.
        </footer>
      </div>

      {previewVideo && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-3 sm:p-6"
          onClick={() => setPreviewVideo(null)}
          role="presentation"
        >
          <section
            className="w-full max-w-5xl overflow-hidden rounded-2xl border border-white/15 bg-[#171719]"
            role="dialog"
            aria-modal="true"
            aria-label="YouTube video preview"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 p-4">
              <h2 className="truncate text-sm font-bold">
                {previewVideo.title}
              </h2>
              <button
                type="button"
                onClick={() => setPreviewVideo(null)}
                className="rounded-lg border border-white/15 px-3 py-2 text-sm hover:bg-white/5"
                aria-label="Close preview"
              >
                Close
              </button>
            </div>

            <iframe
              className="aspect-video w-full bg-black"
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
