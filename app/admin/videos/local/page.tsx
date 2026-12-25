
"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { createClient } from "@/lib/supabase/client";

type Category = {
  name: string;
  home_enabled?: boolean;
  watch_enabled?: boolean;
};

type LocalVideo = {
  id: string;
  title: string;
  description: string;
  category: string;
  video_path: string;
  thumbnail_path: string;
  video_url: string;
  thumbnail_url: string;
  show_on_home: boolean;
  show_on_watch: boolean;
  is_hidden: boolean;
  created_at: string;
};

type UploadResult = {
  path: string;
  token: string;
  signedUrl: string;
};

type VideoUploadResponse = {
  video: UploadResult;
  thumbnail: UploadResult;
};

const MAX_VIDEO_SIZE = 500 * 1024 * 1024;
const MAX_THUMBNAIL_SIZE = 10 * 1024 * 1024;

const emptyForm = {
  title: "",
  description: "",
  category: "",
  show_on_home: true,
  show_on_watch: true,
};

export default function AdminLocalVideosPage() {
  const supabase = useMemo(() => createClient(), []);

  const [videos, setVideos] = useState<LocalVideo[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyVideoId, setBusyVideoId] = useState<string | null>(null);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [authRequired, setAuthRequired] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);

  const [form, setForm] = useState(emptyForm);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [thumbnailPreview, setThumbnailPreview] = useState("");
  const [videoPreview, setVideoPreview] = useState("");

  const [editing, setEditing] = useState<LocalVideo | null>(null);
  const [editForm, setEditForm] = useState(emptyForm);
  const [replacementThumbnail, setReplacementThumbnail] =
    useState<File | null>(null);
  const [replacementPreview, setReplacementPreview] = useState("");

  const [search, setSearch] = useState("");
  const [visibilityFilter, setVisibilityFilter] = useState("all");

  const videoInputRef = useRef<HTMLInputElement>(null);
  const thumbnailInputRef = useRef<HTMLInputElement>(null);
  const replacementInputRef = useRef<HTMLInputElement>(null);

  const getToken = useCallback(async () => {
    const { data, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError || !data.session?.access_token) {
      setAuthRequired(true);
      throw new Error("Please sign in to your administrator account.");
    }

    return data.session.access_token;
  }, [supabase]);

  const apiRequest = useCallback(
    async (
      url: string,
      method = "GET",
      body?: Record<string, unknown>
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

      if (!response.ok) {
        if (response.status === 401) {
          setAuthRequired(true);
          throw new Error("Your session has expired. Please sign in again.");
        }

        if (response.status === 403) {
          setAccessDenied(true);
          throw new Error("Administrator access only.");
        }

        throw new Error(result.error || "Request failed.");
      }

      return result;
    },
    [getToken]
  );

  const loadData = useCallback(async (showLoader = true) => {
    if (showLoader) setLoading(true);
    setError("");

    try {
      const [videoResult, categoryResult] = await Promise.all([
        apiRequest("/api/admin/local-videos"),
        apiRequest("/api/admin/videos"),
      ]);

      setVideos(videoResult.videos || []);
      setCategories(categoryResult.categories || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load videos."
      );
    } finally {
      if (showLoader) setLoading(false);
    }
  }, [apiRequest]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!thumbnailFile) {
      setThumbnailPreview("");
      return;
    }

    const url = URL.createObjectURL(thumbnailFile);
    setThumbnailPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [thumbnailFile]);

  useEffect(() => {
    if (!videoFile) {
      setVideoPreview("");
      return;
    }

    const url = URL.createObjectURL(videoFile);
    setVideoPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [videoFile]);

  useEffect(() => {
    if (!replacementThumbnail) {
      setReplacementPreview("");
      return;
    }

    const url = URL.createObjectURL(replacementThumbnail);
    setReplacementPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [replacementThumbnail]);

  function validateThumbnail(file: File): string | null {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      return "Thumbnail must be JPG, PNG or WebP.";
    }

    if (file.size > MAX_THUMBNAIL_SIZE) {
      return "Thumbnail must be 10 MB or smaller.";
    }

    return null;
  }

  function validateVideo(file: File): string | null {
    if (file.type !== "video/mp4") {
      return "Please select an MP4 video.";
    }

    if (file.size > MAX_VIDEO_SIZE) {
      return "Video must be 500 MB or smaller.";
    }

    return null;
  }

  function formatSize(bytes: number) {
    if (bytes >= 1024 * 1024 * 1024) {
      return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  async function uploadToStorage(
    bucket: string,
    file: File,
    upload: UploadResult
  ) {
    const { error } = await supabase.storage
      .from(bucket)
      .uploadToSignedUrl(upload.path, upload.token, file, {
        contentType: file.type,
        upsert: false,
      });

    if (error) {
      throw new Error(error.message);
    }
  }

  async function addVideo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!videoFile || !thumbnailFile) {
      setError("Choose both an MP4 video and a custom thumbnail.");
      return;
    }

    const videoValidation = validateVideo(videoFile);
    const thumbnailValidation = validateThumbnail(thumbnailFile);

    if (videoValidation || thumbnailValidation) {
      setError(videoValidation || thumbnailValidation || "");
      return;
    }

    if (!form.title.trim() || !form.category) {
      setError("Enter a title and select a category.");
      return;
    }

    setUploading(true);

    try {
      const signed = (await apiRequest(
        "/api/admin/local-videos",
        "POST",
        {
          action: "create-upload",
          videoType: videoFile.type,
          videoSize: videoFile.size,
          thumbnailType: thumbnailFile.type,
          thumbnailSize: thumbnailFile.size,
        }
      )) as VideoUploadResponse;

      if (!signed.video || !signed.thumbnail) {
        throw new Error("The server did not return valid upload details.");
      }

      await uploadToStorage(
        "palmyra-local-videos",
        videoFile,
        signed.video
      );

      await uploadToStorage(
        "palmyra-local-thumbnails",
        thumbnailFile,
        signed.thumbnail
      );

      await apiRequest(
        "/api/admin/local-videos",
        "POST",
        {
          action: "save-video",
          title: form.title.trim(),
          description: form.description.trim(),
          category: form.category,
          videoPath: signed.video.path,
          thumbnailPath: signed.thumbnail.path,
          show_on_home: form.show_on_home,
          show_on_watch: form.show_on_watch,
        }
      );

      setForm(emptyForm);
      setVideoFile(null);
      setThumbnailFile(null);

      if (videoInputRef.current) videoInputRef.current.value = "";
      if (thumbnailInputRef.current) thumbnailInputRef.current.value = "";

      setNotice("Local video uploaded successfully.");
      await loadData(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Video upload failed."
      );
    } finally {
      setUploading(false);
    }
  }

  function startEditing(video: LocalVideo) {
    setEditing(video);

    setEditForm({
      title: video.title,
      description: video.description || "",
      category: video.category,
      show_on_home: video.show_on_home,
      show_on_watch: video.show_on_watch,
    });

    setReplacementThumbnail(null);
    setError("");
    setNotice("");
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!editing) return;

    if (!editForm.title.trim() || !editForm.category) {
      setError("Title and category are required.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      if (replacementThumbnail) {
        const validation = validateThumbnail(replacementThumbnail);
        if (validation) throw new Error(validation);

        const signed = await apiRequest(
          "/api/admin/local-videos/thumbnail",
          "POST",
          {
            id: editing.id,
            contentType: replacementThumbnail.type,
            size: replacementThumbnail.size,
          }
        );

        await uploadToStorage(
          "palmyra-local-thumbnails",
          replacementThumbnail,
          signed
        );

        await apiRequest(
          "/api/admin/local-videos/thumbnail",
          "PATCH",
          {
            id: editing.id,
            path: signed.path,
          }
        );
      }

      await apiRequest(
        "/api/admin/local-videos",
        "PATCH",
        {
          id: editing.id,
          title: editForm.title.trim(),
          description: editForm.description.trim(),
          category: editForm.category,
          show_on_home: editForm.show_on_home,
          show_on_watch: editForm.show_on_watch,
        }
      );

      setEditing(null);
      setReplacementThumbnail(null);
      setNotice("Local video updated successfully.");

      await loadData(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update video."
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleVisibility(video: LocalVideo) {
    setBusyVideoId(video.id);
    setError("");
    setNotice("");

    try {
      await apiRequest(
        "/api/admin/local-videos",
        "PATCH",
        {
          id: video.id,
          is_hidden: !video.is_hidden,
        }
      );

      setNotice(
        video.is_hidden ? "Video is now visible." : "Video hidden."
      );

      await loadData(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update visibility."
      );
    } finally {
      setBusyVideoId(null);
    }
  }

  async function deleteVideo(video: LocalVideo) {
    const confirmed = window.confirm(
      `Permanently delete "${video.title}" and its uploaded files? This cannot be undone.`
    );

    if (!confirmed) return;

    setBusyVideoId(video.id);
    setError("");
    setNotice("");

    try {
      await apiRequest(
        "/api/admin/local-videos",
        "DELETE",
        { id: video.id }
      );

      setNotice("Local video deleted.");

      if (editing?.id === video.id) {
        setEditing(null);
      }

      await loadData(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete video."
      );
    } finally {
      setBusyVideoId(null);
    }
  }

  const filteredVideos = useMemo(() => {
    const query = search.trim().toLowerCase();

    return videos.filter((video) => {
      const matchesSearch =
        !query ||
        video.title.toLowerCase().includes(query) ||
        video.category.toLowerCase().includes(query) ||
        (video.description || "").toLowerCase().includes(query);

      const matchesVisibility =
        visibilityFilter === "all" ||
        (visibilityFilter === "visible" && !video.is_hidden) ||
        (visibilityFilter === "hidden" && video.is_hidden);

      return matchesSearch && matchesVisibility;
    });
  }, [videos, search, visibilityFilter]);

  const inputClass =
    "w-full min-w-0 rounded-xl border border-white/10 bg-[#202024] px-4 py-3 text-sm text-white outline-none transition placeholder:text-gray-500 focus:border-[#ef3038]";

  const labelClass =
    "mb-2 block text-xs font-semibold uppercase tracking-wider text-gray-400";

  const buttonClass =
    "rounded-xl bg-[#ef3038] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#ff4d55] disabled:cursor-not-allowed disabled:opacity-50";

  if (accessDenied) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#111114] px-4 text-white">
        <div className="w-full max-w-md rounded-2xl border border-red-500/20 bg-[#19191d] p-7 text-center">
          <h1 className="text-2xl font-bold">Administrator access only</h1>
          <p className="mt-3 text-sm text-gray-400">
            Your account does not have permission to manage local videos.
          </p>
          <Link
            href="/admin"
            className="mt-6 inline-flex rounded-xl border border-white/15 px-5 py-3 text-sm"
          >
            Back to Admin Home
          </Link>
        </div>
      </main>
    );
  }

  if (authRequired) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#111114] px-4 text-white">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#19191d] p-7 text-center">
          <h1 className="text-2xl font-bold">Sign in required</h1>
          <p className="mt-3 text-sm text-gray-400">
            Please sign in to your administrator account to continue.
          </p>
          <Link
            href="/login?next=/admin/videos/local"
            className="mt-6 inline-flex rounded-xl bg-[#ef3038] px-6 py-3 text-sm font-bold text-white"
          >
            Sign in
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#111114] px-4 py-6 text-white sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#ef3038]">
              PALMYRA TV / ADMIN
            </p>
            <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
              Local Video Manager
            </h1>
            <p className="mt-2 text-sm text-gray-400">
              Upload and manage videos stored in Supabase.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Link
              href="/admin/videos/youtube"
              className="rounded-xl border border-white/15 px-4 py-3 text-center text-sm transition hover:bg-white/5"
            >
              YouTube Manager
            </Link>
            <Link
              href="/admin/videos"
              className="rounded-xl border border-white/15 px-4 py-3 text-center text-sm transition hover:bg-white/5"
            >
              Video Studio
            </Link>
            <Link
              href="/admin"
              className="col-span-2 rounded-xl border border-white/15 px-4 py-3 text-center text-sm transition hover:bg-white/5 sm:col-span-1"
            >
              Admin Home
            </Link>
          </div>
        </header>

        <div className="mb-6 rounded-2xl border border-[#ef3038]/25 bg-[#ef3038]/5 p-4 text-sm leading-6 text-gray-300">
          <strong className="text-[#ef3038]">Protected local banner videos:</strong>{" "}
          Your existing three Home banner videos in{" "}
          <code className="text-[#ef3038]">public/videos</code> are not
          managed, edited or deleted by this page. This manager only handles
          videos uploaded through Admin to Supabase Storage.
        </div>

        {error && (
          <div className="mb-5 flex flex-col justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300 sm:flex-row sm:items-center">
            <span>{error}</span>
            {authRequired && (
              <Link
                href="/login?next=/admin/videos/local"
                className="font-bold underline"
              >
                Sign in again
              </Link>
            )}
          </div>
        )}

        {notice && (
          <div className="mb-5 rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-sm text-green-300">
            {notice}
          </div>
        )}

        <section className="mb-10 overflow-hidden rounded-2xl border border-white/10 bg-[#19191d]">
          <div className="border-b border-white/10 p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[#ef3038]">
                  NEW UPLOAD
                </p>
                <h2 className="mt-2 text-xl font-bold sm:text-2xl">
                  Upload a local video
                </h2>
                <p className="mt-2 text-sm text-gray-400">
                  MP4 up to 500 MB · Thumbnail up to 10 MB · 16:9 recommended
                </p>
              </div>
              <span className="rounded-full border border-white/10 px-3 py-2 text-xs text-gray-400">
                Supabase Storage
              </span>
            </div>
          </div>

          <form onSubmit={addVideo} className="space-y-6 p-5 sm:p-7">
            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label className={labelClass}>Video title</label>
                <input
                  className={inputClass}
                  value={form.title}
                  onChange={(e) =>
                    setForm({ ...form, title: e.target.value })
                  }
                  placeholder="Enter video title"
                  maxLength={180}
                  required
                  disabled={uploading}
                />
              </div>

              <div>
                <label className={labelClass}>Category</label>
                <select
                  className={inputClass}
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value })
                  }
                  required
                  disabled={uploading || categories.length === 0}
                >
                  <option value="">Select category</option>
                  {categories.map((category) => (
                    <option key={category.name} value={category.name}>
                      {category.name}
                    </option>
                  ))}
                </select>

                {categories.length === 0 && (
                  <p className="mt-2 text-xs text-amber-300">
                    No categories available. Create one in Video Studio first.
                  </p>
                )}
              </div>
            </div>

            <div>
              <label className={labelClass}>Description</label>
              <textarea
                className={inputClass}
                rows={3}
                maxLength={1000}
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                placeholder="Describe this video"
                disabled={uploading}
              />
              <p className="mt-1 text-right text-xs text-gray-500">
                {form.description.length}/1000
              </p>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label className={labelClass}>MP4 video file</label>
                <input
                  ref={videoInputRef}
                  className={inputClass}
                  type="file"
                  accept="video/mp4,.mp4"
                  disabled={uploading}
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;

                    if (file) {
                      const validation = validateVideo(file);
                      if (validation) {
                        setError(validation);
                        e.target.value = "";
                        setVideoFile(null);
                        return;
                      }
                    }

                    setError("");
                    setVideoFile(file);
                  }}
                  required
                />

                {videoFile && (
                  <p className="mt-2 break-all text-xs text-gray-400">
                    {videoFile.name} · {formatSize(videoFile.size)}
                  </p>
                )}
              </div>

              <div>
                <label className={labelClass}>Custom thumbnail</label>
                <input
                  ref={thumbnailInputRef}
                  className={inputClass}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploading}
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;

                    if (file) {
                      const validation = validateThumbnail(file);
                      if (validation) {
                        setError(validation);
                        e.target.value = "";
                        setThumbnailFile(null);
                        return;
                      }
                    }

                    setError("");
                    setThumbnailFile(file);
                  }}
                  required
                />

                {thumbnailFile && (
                  <p className="mt-2 break-all text-xs text-gray-400">
                    {thumbnailFile.name} · {formatSize(thumbnailFile.size)}
                  </p>
                )}
              </div>
            </div>

            {(videoPreview || thumbnailPreview) && (
              <div className="grid gap-5 md:grid-cols-2">
                {videoPreview && (
                  <div>
                    <p className={labelClass}>Video preview</p>
                    <video
                      src={videoPreview}
                      controls
                      playsInline
                      preload="metadata"
                      className="aspect-video w-full rounded-xl border border-white/10 bg-black object-contain"
                    />
                  </div>
                )}

                {thumbnailPreview && (
                  <div>
                    <p className={labelClass}>Thumbnail preview</p>
                    <img
                      src={thumbnailPreview}
                      alt="Selected thumbnail preview"
                      className="aspect-video w-full rounded-xl border border-white/10 object-cover"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="rounded-xl border border-white/10 bg-black/20 p-4">
              <p className={labelClass}>Where should this video appear?</p>

              <div className="flex flex-col gap-4 sm:flex-row sm:gap-8">
                <label className="flex cursor-pointer items-center gap-3 text-sm text-gray-300">
                  <input
                    type="checkbox"
                    checked={form.show_on_home}
                    disabled={uploading}
                    onChange={(e) =>
                      setForm({ ...form, show_on_home: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#ef3038]"
                  />
                  Show on Home
                </label>

                <label className="flex cursor-pointer items-center gap-3 text-sm text-gray-300">
                  <input
                    type="checkbox"
                    checked={form.show_on_watch}
                    disabled={uploading}
                    onChange={(e) =>
                      setForm({ ...form, show_on_watch: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#ef3038]"
                  />
                  Show on Watch
                </label>
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-white/10 pt-5 sm:flex-row sm:items-center">
              <button
                type="submit"
                disabled={
                  uploading ||
                  categories.length === 0 ||
                  !videoFile ||
                  !thumbnailFile
                }
                className={`${buttonClass} w-full sm:w-auto`}
              >
                {uploading ? "Uploading files and saving..." : "Upload local video"}
              </button>

              {uploading && (
                <p className="text-xs text-gray-400">
                  Keep this page open until the upload finishes. Large videos
                  may take some time.
                </p>
              )}
            </div>
          </form>
        </section>

        <section>
          <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#ef3038]">
                LIBRARY
              </p>
              <h2 className="mt-2 text-xl font-bold sm:text-2xl">
                Uploaded local videos
              </h2>
              <p className="mt-1 text-sm text-gray-400">
                {videos.length} uploaded video{videos.length === 1 ? "" : "s"}
                {" · "}
                {filteredVideos.length} shown
              </p>
            </div>

            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="rounded-xl border border-white/15 px-4 py-3 text-sm transition hover:bg-white/5 disabled:opacity-50"
            >
              {loading ? "Refreshing..." : "Refresh library"}
            </button>
          </div>

          <div className="mb-5 grid gap-3 sm:grid-cols-2">
            <input
              className={inputClass}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, description or category..."
            />

            <select
              className={inputClass}
              value={visibilityFilter}
              onChange={(e) => setVisibilityFilter(e.target.value)}
            >
              <option value="all">All videos</option>
              <option value="visible">Visible videos</option>
              <option value="hidden">Hidden videos</option>
            </select>
          </div>

          {loading ? (
            <div className="rounded-2xl border border-white/10 bg-[#19191d] p-12 text-center text-gray-400">
              Loading your video library...
            </div>
          ) : filteredVideos.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-[#19191d] p-10 text-center">
              <p className="font-semibold text-white">
                {videos.length === 0
                  ? "No local videos uploaded yet."
                  : "No matching videos found."}
              </p>
              <p className="mt-2 text-sm text-gray-400">
                {videos.length === 0
                  ? "Your new Admin-uploaded videos will appear here."
                  : "Try a different search or visibility filter."}
              </p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {filteredVideos.map((video) => {
                const isBusy = busyVideoId === video.id;

                return (
                  <article
                    key={video.id}
                    className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#19191d]"
                  >
                    <div className="relative">
                      {video.thumbnail_url ? (
                        <img
                          src={video.thumbnail_url}
                          alt={video.title}
                          loading="lazy"
                          className="aspect-video w-full bg-black object-cover"
                        />
                      ) : (
                        <div className="flex aspect-video items-center justify-center bg-black text-sm text-gray-500">
                          No thumbnail
                        </div>
                      )}

                      <span
                        className={`absolute right-3 top-3 rounded-full px-3 py-1 text-xs font-bold ${
                          video.is_hidden
                            ? "bg-red-500/90 text-white"
                            : "bg-green-500/90 text-white"
                        }`}
                      >
                        {video.is_hidden ? "Hidden" : "Visible"}
                      </span>
                    </div>

                    <div className="space-y-4 p-4">
                      <div>
                        <h3 className="break-words font-bold">
                          {video.title}
                        </h3>
                        <p className="mt-1 text-xs font-semibold text-[#ef3038]">
                          {video.category}
                        </p>
                        <p className="mt-2 line-clamp-2 text-sm leading-6 text-gray-400">
                          {video.description || "No description"}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2 text-xs">
                        <span className={`rounded-lg px-2 py-1 ${
                          video.show_on_home
                            ? "bg-white/10 text-gray-200"
                            : "bg-black/30 text-gray-500"
                        }`}>
                          {video.show_on_home ? "Home enabled" : "Home disabled"}
                        </span>

                        <span className={`rounded-lg px-2 py-1 ${
                          video.show_on_watch
                            ? "bg-white/10 text-gray-200"
                            : "bg-black/30 text-gray-500"
                        }`}>
                          {video.show_on_watch ? "Watch enabled" : "Watch disabled"}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 border-t border-white/10 pt-3">
                        <button
                          type="button"
                          onClick={() => startEditing(video)}
                          disabled={isBusy || uploading || saving}
                          className="rounded-lg border border-white/15 px-2 py-2.5 text-xs font-semibold transition hover:bg-white/5 disabled:opacity-40"
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => void toggleVisibility(video)}
                          disabled={isBusy || uploading || saving}
                          className="rounded-lg border border-white/15 px-2 py-2.5 text-xs font-semibold transition hover:bg-white/5 disabled:opacity-40"
                        >
                          {isBusy
                            ? "Please wait"
                            : video.is_hidden
                              ? "Unhide"
                              : "Hide"}
                        </button>

                        <button
                          type="button"
                          onClick={() => void deleteVideo(video)}
                          disabled={isBusy || uploading || saving}
                          className="rounded-lg border border-red-500/30 px-2 py-2.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/10 disabled:opacity-40"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {editing && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-black/85 p-3 sm:p-5">
            <div className="mx-auto my-4 w-full max-w-2xl rounded-2xl border border-white/10 bg-[#19191d] shadow-2xl sm:my-8">
              <div className="flex items-center justify-between gap-3 border-b border-white/10 p-5 sm:p-6">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-[#ef3038]">
                    VIDEO SETTINGS
                  </p>
                  <h2 className="mt-1 text-xl font-bold">
                    Edit local video
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setEditing(null);
                    setReplacementThumbnail(null);
                  }}
                  disabled={saving}
                  className="rounded-lg border border-white/15 px-3 py-2 text-sm transition hover:bg-white/5 disabled:opacity-50"
                >
                  Close
                </button>
              </div>

              <form onSubmit={saveEdit} className="space-y-5 p-5 sm:p-6">
                <div>
                  <label className={labelClass}>Title</label>
                  <input
                    className={inputClass}
                    value={editForm.title}
                    onChange={(e) =>
                      setEditForm({ ...editForm, title: e.target.value })
                    }
                    maxLength={180}
                    required
                    disabled={saving}
                  />
                </div>

                <div>
                  <label className={labelClass}>Description</label>
                  <textarea
                    className={inputClass}
                    rows={3}
                    value={editForm.description}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        description: e.target.value,
                      })
                    }
                    maxLength={1000}
                    disabled={saving}
                  />
                </div>

                <div>
                  <label className={labelClass}>Category</label>
                  <select
                    className={inputClass}
                    value={editForm.category}
                    onChange={(e) =>
                      setEditForm({ ...editForm, category: e.target.value })
                    }
                    required
                    disabled={saving}
                  >
                    {!categories.some(
                      (category) => category.name === editForm.category
                    ) && editForm.category && (
                      <option value={editForm.category}>
                        {editForm.category} (existing)
                      </option>
                    )}

                    {categories.map((category) => (
                      <option key={category.name} value={category.name}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelClass}>Replace thumbnail (optional)</label>
                  <input
                    ref={replacementInputRef}
                    className={inputClass}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={saving}
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;

                      if (file) {
                        const validation = validateThumbnail(file);

                        if (validation) {
                          setError(validation);
                          e.target.value = "";
                          setReplacementThumbnail(null);
                          return;
                        }
                      }

                      setError("");
                      setReplacementThumbnail(file);
                    }}
                  />

                  {replacementPreview ? (
                    <img
                      src={replacementPreview}
                      alt="New thumbnail preview"
                      className="mt-3 aspect-video w-full max-w-md rounded-xl object-cover"
                    />
                  ) : editing.thumbnail_url ? (
                    <img
                      src={editing.thumbnail_url}
                      alt="Current thumbnail"
                      className="mt-3 aspect-video w-full max-w-md rounded-xl object-cover"
                    />
                  ) : null}
                </div>

                <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                  <p className={labelClass}>Display settings</p>

                  <div className="flex flex-col gap-4 sm:flex-row sm:gap-8">
                    <label className="flex items-center gap-3 text-sm text-gray-300">
                      <input
                        type="checkbox"
                        checked={editForm.show_on_home}
                        disabled={saving}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            show_on_home: e.target.checked,
                          })
                        }
                        className="h-4 w-4 accent-[#ef3038]"
                      />
                      Show on Home
                    </label>

                    <label className="flex items-center gap-3 text-sm text-gray-300">
                      <input
                        type="checkbox"
                        checked={editForm.show_on_watch}
                        disabled={saving}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            show_on_watch: e.target.checked,
                          })
                        }
                        className="h-4 w-4 accent-[#ef3038]"
                      />
                      Show on Watch
                    </label>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={saving || !categories.length}
                  className={`${buttonClass} w-full`}
                >
                  {saving ? "Saving changes..." : "Save changes"}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
