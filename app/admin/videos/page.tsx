
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type AccessState =
  | "checking"
  | "signed-out"
  | "forbidden"
  | "error"
  | "ready";

type Video = {
  id: string;
  title?: string;
  name?: string;
  category?: string;
  is_hidden?: boolean;
};

type Category = {
  name: string;
  description?: string | null;
  home_enabled?: boolean;
  watch_enabled?: boolean;
  home_sort_order?: number;
  watch_sort_order?: number;
  created_at?: string;
};

const EMPTY_CATEGORY = {
  name: "",
  description: "",
  home_enabled: true,
  watch_enabled: true,
  home_sort_order: 0,
  watch_sort_order: 0,
};

export default function VideoStudioPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  const [access, setAccess] = useState<AccessState>("checking");
  const [videos, setVideos] = useState<Video[]>([]);
  const [localVideos, setLocalVideos] = useState<Video[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [showCategoryForm, setShowCategoryForm] = useState(false);
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [categoryForm, setCategoryForm] = useState(EMPTY_CATEGORY);
  const [categorySearch, setCategorySearch] = useState("");

  const getToken = useCallback(async () => {
    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError || !session?.access_token) {
      throw new Error("Your session has expired. Please sign in again.");
    }

    return session.access_token;
  }, [supabase]);

  const apiRequest = useCallback(
    async (
      url: string,
      method: "GET" | "POST" | "PATCH" | "DELETE",
      body?: Record<string, unknown>,
    ) => {
      const token = await getToken();

      const response = await fetch(url, {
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

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [youtubeResult, localResult] = await Promise.all([
        apiRequest("/api/admin/videos/youtube", "GET"),
        apiRequest("/api/admin/videos/local", "GET"),
      ]);

      setVideos(
        Array.isArray(youtubeResult.videos)
          ? youtubeResult.videos
          : [],
      );

      setLocalVideos(
        Array.isArray(localResult.videos)
          ? localResult.videos
          : Array.isArray(localResult.localVideos)
            ? localResult.localVideos
            : [],
      );

      setCategories(
        Array.isArray(youtubeResult.categories)
          ? youtubeResult.categories
          : [],
      );

      setAccess("ready");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load Video Studio.",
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
    void loadDashboard();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        setVideos([]);
        setLocalVideos([]);
        setCategories([]);
        setAccess("signed-out");
      } else if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED"
      ) {
        void loadDashboard();
      }
    });

    return () => subscription.unsubscribe();
  }, [loadDashboard, supabase]);

  const visibleYoutube = videos.filter((video) => !video.is_hidden).length;
  const hiddenYoutube = videos.length - visibleYoutube;
  const visibleLocal = localVideos.filter((video) => !video.is_hidden).length;
  const hiddenLocal = localVideos.length - visibleLocal;

  const filteredCategories = categories.filter((category) =>
    category.name.toLowerCase().includes(categorySearch.toLowerCase()),
  );

  function startCreateCategory() {
    setEditingCategory(null);
    setCategoryForm({
      ...EMPTY_CATEGORY,
      home_sort_order: categories.length + 1,
      watch_sort_order: categories.length + 1,
    });
    setShowCategoryForm(true);
    setError("");
    setNotice("");
  }

  function startEditCategory(category: Category) {
    setEditingCategory(category.name);
    setCategoryForm({
      name: category.name,
      description: category.description || "",
      home_enabled: category.home_enabled ?? true,
      watch_enabled: category.watch_enabled ?? true,
      home_sort_order: category.home_sort_order ?? 0,
      watch_sort_order: category.watch_sort_order ?? 0,
    });
    setShowCategoryForm(true);
    setError("");
    setNotice("");
  }

  async function saveCategory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const name = categoryForm.name.trim();

    if (!name) {
      setError("Enter a category name.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      if (editingCategory) {
        await apiRequest("/api/admin/videos", "PATCH", {
          resource: "category",
          oldName: editingCategory,
          name,
          description: categoryForm.description.trim(),
          home_enabled: categoryForm.home_enabled,
          watch_enabled: categoryForm.watch_enabled,
          home_sort_order: Number(categoryForm.home_sort_order),
          watch_sort_order: Number(categoryForm.watch_sort_order),
        });

        setNotice("Category updated successfully.");
      } else {
        await apiRequest("/api/admin/videos", "POST", {
          resource: "category",
          name,
          description: categoryForm.description.trim(),
          home_enabled: categoryForm.home_enabled,
          watch_enabled: categoryForm.watch_enabled,
          home_sort_order: Number(categoryForm.home_sort_order),
          watch_sort_order: Number(categoryForm.watch_sort_order),
        });

        setNotice("New category created successfully.");
      }

      setShowCategoryForm(false);
      setEditingCategory(null);
      setCategoryForm(EMPTY_CATEGORY);
      await loadDashboard();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save category.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteCategory(category: Category) {
    const confirmed = window.confirm(
      `Delete the category "${category.name}"? This is allowed only when no videos are assigned to it.`,
    );

    if (!confirmed) return;

    setError("");
    setNotice("");

    try {
      await apiRequest("/api/admin/videos", "DELETE", {
        resource: "category",
        name: category.name,
      });

      setNotice("Category deleted successfully.");
      await loadDashboard();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete category.",
      );
    }
  }

  const inputClass =
    "w-full rounded-xl border border-white/10 bg-[#17171b] px-4 py-3 text-sm text-white outline-none transition focus:border-red-500";

  const labelClass =
    "mb-2 block text-xs font-semibold uppercase tracking-wider text-gray-400";

  if (access === "checking" || loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#101014] text-white">
        <div className="text-center">
          <div className="mx-auto mb-4 h-9 w-9 animate-spin rounded-full border-2 border-white/10 border-t-red-500" />
          <p className="text-sm text-gray-400">Loading Palmyra Video Studio...</p>
        </div>
      </main>
    );
  }

  if (access === "signed-out" || access === "forbidden") {
    return (
      <main className="min-h-screen bg-[#101014] p-6 text-white">
        <div className="mx-auto max-w-xl rounded-2xl border border-white/10 bg-[#19191e] p-8">
          <h1 className="text-2xl font-bold">
            {access === "signed-out"
              ? "Sign in required"
              : "Administrator access only"}
          </h1>
          <p className="mt-2 text-sm text-gray-400">
            Sign in with your administrator account to manage Palmyra videos.
          </p>
          <Link
            href="/login?next=/admin/videos"
            className="mt-6 inline-flex rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white hover:bg-red-500"
          >
            Go to login
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#101014] px-4 py-6 text-white sm:px-6 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex flex-col gap-5 border-b border-white/10 pb-7 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-red-500">
              <span className="h-2 w-2 rounded-full bg-red-500" />
              Palmyra Administration
            </div>
            <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
              Video Studio<span className="text-red-500">.</span>
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-gray-400">
              One control center for your YouTube videos, uploaded videos, and
              Home and Watch categories.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link href="/admin" className="rounded-lg border border-white/10 px-4 py-2.5 text-sm text-gray-300 hover:bg-white/5">
              Orders
            </Link>
            <Link href="/admin/analytics" className="rounded-lg border border-white/10 px-4 py-2.5 text-sm text-gray-300 hover:bg-white/5">
              Analytics
            </Link>
            <Link href="/admin/products" className="rounded-lg border border-white/10 px-4 py-2.5 text-sm text-gray-300 hover:bg-white/5">
              Products
            </Link>
            <button
              onClick={() => void loadDashboard()}
              className="rounded-lg bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/15"
            >
              Refresh
            </button>
          </div>
        </header>

        {error && (
          <div className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {notice && (
          <div className="mb-5 rounded-xl border border-green-500/20 bg-green-500/10 px-4 py-3 text-sm text-green-300">
            {notice}
          </div>
        )}

        {access === "error" && (
          <div className="mb-6 rounded-2xl border border-white/10 bg-[#19191e] p-6">
            <h2 className="font-bold">Unable to load Video Studio</h2>
            <p className="mt-2 text-sm text-gray-400">
              Check your connection and administrator session, then try again.
            </p>
            <button
              onClick={() => void loadDashboard()}
              className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-bold hover:bg-red-500"
            >
              Try again
            </button>
          </div>
        )}

        <section className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: "YouTube videos",
              value: videos.length,
              detail: `${visibleYoutube} visible · ${hiddenYoutube} hidden`,
            },
            {
              label: "Local uploads",
              value: localVideos.length,
              detail: `${visibleLocal} visible · ${hiddenLocal} hidden`,
            },
            {
              label: "Total managed videos",
              value: videos.length + localVideos.length,
              detail: "YouTube + uploaded videos",
            },
            {
              label: "Categories",
              value: categories.length,
              detail: "Shared Home and Watch categories",
            },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-white/10 bg-[#19191e] p-5"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
                {item.label}
              </p>
              <p className="mt-3 text-3xl font-black tabular-nums">
                {item.value}
              </p>
              <p className="mt-2 text-xs text-gray-500">{item.detail}</p>
            </div>
          ))}
        </section>

        <section className="mb-10">
          <div className="mb-5">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-red-500">
              Management areas
            </p>
            <h2 className="mt-2 text-2xl font-bold">Choose your video manager</h2>
            <p className="mt-1 text-sm text-gray-400">
              Each manager has its own tools and upload workflow.
            </p>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Link
              href="/admin/videos/youtube"
              className="group relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#222229] to-[#17171b] p-6 transition hover:-translate-y-1 hover:border-red-500/50 sm:p-8"
            >
              <div className="absolute -right-8 -top-10 h-40 w-40 rounded-full bg-red-600/10 blur-3xl transition group-hover:bg-red-600/20" />
              <div className="relative">
                <div className="flex items-start justify-between">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-600/15 text-2xl text-red-400">
                    ▶
                  </div>
                  <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-gray-400">
                    YouTube
                  </span>
                </div>
                <h3 className="mt-7 text-2xl font-black">YouTube Manager</h3>
                <p className="mt-2 max-w-md text-sm leading-6 text-gray-400">
                  Add and edit YouTube videos, organize content, manage
                  visibility, featured videos, and Home or Watch placement.
                </p>
                <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-5">
                  <span className="text-sm text-gray-400">
                    {videos.length} managed videos
                  </span>
                  <span className="font-bold text-red-400 transition group-hover:translate-x-1">
                    Open manager →
                  </span>
                </div>
              </div>
            </Link>

            <Link
              href="/admin/videos/local"
              className="group relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#222229] to-[#17171b] p-6 transition hover:-translate-y-1 hover:border-red-500/50 sm:p-8"
            >
              <div className="absolute -right-8 -top-10 h-40 w-40 rounded-full bg-red-600/10 blur-3xl transition group-hover:bg-red-600/20" />
              <div className="relative">
                <div className="flex items-start justify-between">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-600/15 text-2xl text-red-400">
                    <span>▣</span>
                  </div>
                  <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-gray-400">
                    MP4 uploads
                  </span>
                </div>
                <h3 className="mt-7 text-2xl font-black">Local Video Manager</h3>
                <p className="mt-2 max-w-md text-sm leading-6 text-gray-400">
                  Upload MP4 videos and custom thumbnails, edit details,
                  organize categories, and manage video visibility and placement.
                </p>
                <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-5">
                  <span className="text-sm text-gray-400">
                    {localVideos.length} managed uploads
                  </span>
                  <span className="font-bold text-red-400 transition group-hover:translate-x-1">
                    Open manager →
                  </span>
                </div>
              </div>
            </Link>
          </div>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#19191e] p-5 sm:p-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-red-500">
                Shared organization
              </p>
              <h2 className="mt-2 text-2xl font-bold">Category Manager</h2>
              <p className="mt-1 text-sm text-gray-400">
                Manage categories used by both YouTube and local videos.
              </p>
            </div>
            <button
              onClick={startCreateCategory}
              className="rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-red-500"
            >
              + Create category
            </button>
          </div>

          <div className="mt-6">
            <input
              value={categorySearch}
              onChange={(event) => setCategorySearch(event.target.value)}
              placeholder="Search categories..."
              className={inputClass}
            />
          </div>

          {showCategoryForm && (
            <form
              onSubmit={saveCategory}
              className="mt-6 rounded-xl border border-red-500/20 bg-[#111114] p-5"
            >
              <div className="mb-5 flex items-center justify-between gap-3">
                <h3 className="font-bold">
                  {editingCategory ? "Edit category" : "Create category"}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowCategoryForm(false)}
                  className="text-sm text-gray-400 hover:text-white"
                >
                  Close ✕
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label>
                  <span className={labelClass}>Category name</span>
                  <input
                    required
                    maxLength={60}
                    value={categoryForm.name}
                    onChange={(event) =>
                      setCategoryForm((current) => ({
                        ...current,
                        name: event.target.value,
                      }))
                    }
                    className={inputClass}
                    placeholder="e.g. Football"
                  />
                </label>

                <label>
                  <span className={labelClass}>Description (optional)</span>
                  <input
                    value={categoryForm.description}
                    onChange={(event) =>
                      setCategoryForm((current) => ({
                        ...current,
                        description: event.target.value,
                      }))
                    }
                    className={inputClass}
                    placeholder="Short category description"
                  />
                </label>

                <label>
                  <span className={labelClass}>Home display order</span>
                  <input
                    type="number"
                    value={categoryForm.home_sort_order}
                    onChange={(event) =>
                      setCategoryForm((current) => ({
                        ...current,
                        home_sort_order: Number(event.target.value),
                      }))
                    }
                    className={inputClass}
                  />
                </label>

                <label>
                  <span className={labelClass}>Watch display order</span>
                  <input
                    type="number"
                    value={categoryForm.watch_sort_order}
                    onChange={(event) =>
                      setCategoryForm((current) => ({
                        ...current,
                        watch_sort_order: Number(event.target.value),
                      }))
                    }
                    className={inputClass}
                  />
                </label>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <label className="flex items-center gap-3 rounded-xl border border-white/10 p-4">
                  <input
                    type="checkbox"
                    checked={categoryForm.home_enabled}
                    onChange={(event) =>
                      setCategoryForm((current) => ({
                        ...current,
                        home_enabled: event.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-red-500"
                  />
                  <span>
                    <span className="block text-sm font-semibold">Show on Home</span>
                    <span className="text-xs text-gray-500">
                      Enable this category on the Home page.
                    </span>
                  </span>
                </label>

                <label className="flex items-center gap-3 rounded-xl border border-white/10 p-4">
                  <input
                    type="checkbox"
                    checked={categoryForm.watch_enabled}
                    onChange={(event) =>
                      setCategoryForm((current) => ({
                        ...current,
                        watch_enabled: event.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-red-500"
                  />
                  <span>
                    <span className="block text-sm font-semibold">Show on Watch</span>
                    <span className="text-xs text-gray-500">
                      Enable this category on the Watch page.
                    </span>
                  </span>
                </label>
              </div>

              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white hover:bg-red-500 disabled:opacity-50"
                >
                  {saving
                    ? "Saving..."
                    : editingCategory
                      ? "Save changes"
                      : "Create category"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCategoryForm(false)}
                  className="rounded-xl border border-white/10 px-5 py-3 text-sm text-gray-300 hover:bg-white/5"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="mt-6 space-y-3">
            {filteredCategories.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 px-5 py-10 text-center">
                <p className="font-semibold text-gray-300">
                  {categories.length === 0
                    ? "No categories returned by the API."
                    : "No matching categories."}
                </p>
                <p className="mt-2 text-xs text-gray-500">
                  Create a category or change your search.
                </p>
              </div>
            ) : (
              filteredCategories.map((category) => (
                <div
                  key={category.name}
                  className="flex flex-col gap-4 rounded-xl border border-white/10 bg-[#111114] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <h3 className="font-bold">{category.name}</h3>
                    {category.description && (
                      <p className="mt-1 text-xs text-gray-500">
                        {category.description}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className={`rounded-full px-3 py-1 text-xs ${category.home_enabled ? "bg-green-500/10 text-green-300" : "bg-white/5 text-gray-500"}`}>
                        Home {category.home_enabled ? "Enabled" : "Disabled"}
                      </span>
                      <span className={`rounded-full px-3 py-1 text-xs ${category.watch_enabled ? "bg-green-500/10 text-green-300" : "bg-white/5 text-gray-500"}`}>
                        Watch {category.watch_enabled ? "Enabled" : "Disabled"}
                      </span>
                      <span className="rounded-full bg-white/5 px-3 py-1 text-xs text-gray-400">
                        Home order: {category.home_sort_order ?? 0}
                      </span>
                      <span className="rounded-full bg-white/5 px-3 py-1 text-xs text-gray-400">
                        Watch order: {category.watch_sort_order ?? 0}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 gap-2">
                    <button
                      onClick={() => startEditCategory(category)}
                      className="rounded-lg border border-white/10 px-4 py-2 text-xs font-semibold text-gray-200 hover:bg-white/5"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => void deleteCategory(category)}
                      className="rounded-lg border border-red-500/20 px-4 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/10"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="mt-8 rounded-2xl border border-white/10 bg-[#19191e] p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/10 text-red-400">
              !
            </span>
            <div>
              <h3 className="font-bold">Protected Home banner videos</h3>
              <p className="mt-1 text-sm leading-6 text-gray-400">
                Your three existing local Home hero/banner videos are not
                managed by this dashboard or the Local Video Manager. They
                remain controlled through VS Code as requested.
              </p>
            </div>
          </div>
        </section>

        <footer className="mt-8 border-t border-white/10 py-6 text-center text-xs text-gray-600">
          PALMYRA VIDEO STUDIO · CONTENT MANAGEMENT
        </footer>
      </div>
    </main>
  );
}
