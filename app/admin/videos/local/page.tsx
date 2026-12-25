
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

type UploadResponse = {
  video: UploadResult;
  thumbnail: UploadResult;
};

type UploadProgress = {
  video: number;
  thumbnail: number;
  stage: string;
};

const VIDEO_BUCKET = "palmyra-local-videos";
const THUMBNAIL_BUCKET = "palmyra-local-thumbnails";

const MAX_VIDEO_SIZE = 500 * 1024 * 1024;
const MAX_THUMBNAIL_SIZE = 10 * 1024 * 1024;

const emptyForm = {
  title: "",
  description: "",
  category: "",
  show_on_home: true,
  show_on_watch: true,
};

type Notice = {
  type: "success" | "error";
  message: string;
};

export default function AdminLocalVideosPage() {
  const supabase = useMemo(() => createClient(), []);

  const [videos, setVideos] = useState<LocalVideo[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyVideoId, setBusyVideoId] = useState<string | null>(null);

  const [notice, setNotice] = useState<Notice | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);

  const [form, setForm] = useState(emptyForm);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);

  const [videoPreview, setVideoPreview] = useState("");
  const [thumbnailPreview, setThumbnailPreview] = useState("");

  const [uploadProgress, setUploadProgress] = useState<UploadProgress>({
    video: 0,
    thumbnail: 0,
    stage: "",
  });

  const [editing, setEditing] = useState<LocalVideo | null>(null);
  const [editForm, setEditForm] = useState(emptyForm);
  const [replacementThumbnail, setReplacementThumbnail] =
    useState<File | null>(null);
  const [replacementPreview, setReplacementPreview] = useState("");

  const [previewVideo, setPreviewVideo] = useState<LocalVideo | null>(null);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [visibilityFilter, setVisibilityFilter] = useState("all");
  const [placementFilter, setPlacementFilter] = useState("all");

  const videoInputRef = useRef<HTMLInputElement>(null);
  const thumbnailInputRef = useRef<HTMLInputElement>(null);
  const replacementInputRef = useRef<HTMLInputElement>(null);

  // --------------------------------------------------
  // AUTHENTICATION AND API
  // --------------------------------------------------

  const getToken = useCallback(async () => {
    const { data, error } = await supabase.auth.getSession();

    if (error || !data.session?.access_token) {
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

  const loadData = useCallback(
    async (showLoader = true) => {
      if (showLoader) setLoading(true);

      try {
        const [videoResult, categoryResult] = await Promise.all([
          apiRequest("/api/admin/videos/local"),
          apiRequest("/api/admin/videos"),
        ]);

        setVideos(videoResult.videos || []);
        setCategories(categoryResult.categories || []);
      } catch (error) {
        setNotice({
          type: "error",
          message:
            error instanceof Error
              ? error.message
              : "Unable to load your video library.",
        });
      } finally {
        if (showLoader) setLoading(false);
      }
    },
    [apiRequest]
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // --------------------------------------------------
  // PREVIEW URL MANAGEMENT
  // --------------------------------------------------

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
    if (!thumbnailFile) {
      setThumbnailPreview("");
      return;
    }

    const url = URL.createObjectURL(thumbnailFile);
    setThumbnailPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [thumbnailFile]);

  useEffect(() => {
    if (!replacementThumbnail) {
      setReplacementPreview("");
      return;
    }

    const url = URL.createObjectURL(replacementThumbnail);
    setReplacementPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [replacementThumbnail]);

  // --------------------------------------------------
  // VALIDATION AND HELPERS
  // --------------------------------------------------

  function validateVideo(file: File): string | null {
    if (file.type !== "video/mp4") {
      return "Please select an MP4 video.";
    }

    if (file.size <= 0 || file.size > MAX_VIDEO_SIZE) {
      return "Video must be greater than 0 bytes and no larger than 500 MB.";
    }

    return null;
  }

  function validateThumbnail(file: File): string | null {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      return "Thumbnail must be JPG, PNG or WebP.";
    }

    if (file.size <= 0 || file.size > MAX_THUMBNAIL_SIZE) {
      return "Thumbnail must be greater than 0 bytes and no larger than 10 MB.";
    }

    return null;
  }

  function formatSize(bytes: number) {
    if (bytes >= 1024 * 1024 * 1024) {
      return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    }

    if (bytes >= 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    }

    return `${(bytes / 1024).toFixed(0)} KB`;
  }

  function formatDate(value: string) {
    if (!value) return "Date unavailable";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "Date unavailable";

    return date.toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  function showMessage(type: Notice["type"], message: string) {
    setNotice({ type, message });
  }

  function clearSelectedFiles() {
    setVideoFile(null);
    setThumbnailFile(null);

    if (videoInputRef.current) videoInputRef.current.value = "";
    if (thumbnailInputRef.current) thumbnailInputRef.current.value = "";
  }

  // --------------------------------------------------
  // UPLOAD WITH PROGRESS
  // --------------------------------------------------

  function uploadWithProgress(
    upload: UploadResult,
    file: File,
    onProgress: (percentage: number) => void
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();

      xhr.open("POST", upload.signedUrl);
      xhr.setRequestHeader("Content-Type", file.type);
      xhr.setRequestHeader("x-upsert", "false");

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          onProgress(
            Math.min(100, Math.round((event.loaded / event.total) * 100))
          );
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          onProgress(100);
          resolve();
          return;
        }

        let message = "Storage upload failed.";

        try {
          const response = JSON.parse(xhr.responseText);
          message = response.message || response.error || message;
        } catch {
          // Keep the default error message.
        }

        reject(new Error(message));
      };

      xhr.onerror = () => {
        reject(new Error("Network error while uploading. Check your connection."));
      };

      xhr.onabort = () => {
        reject(new Error("Upload was interrupted."));
      };

      xhr.send(file);
    });
  }

  // --------------------------------------------------
  // ADD NEW VIDEO
  // --------------------------------------------------

  async function addVideo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);

    if (!videoFile || !thumbnailFile) {
      showMessage("error", "Select both an MP4 video and a thumbnail.");
      return;
    }

    const videoError = validateVideo(videoFile);
    const thumbnailError = validateThumbnail(thumbnailFile);

    if (videoError || thumbnailError) {
      showMessage("error", videoError || thumbnailError || "Invalid files.");
      return;
    }

    if (!form.title.trim() || !form.category) {
      showMessage("error", "Enter a title and choose a category.");
      return;
    }

    setUploading(true);
    setUploadProgress({
      video: 0,
      thumbnail: 0,
      stage: "Preparing secure upload...",
    });

    try {
      const signed = (await apiRequest(
        "/api/admin/videos/local",
        "POST",
        {
          action: "create-upload",
          videoType: videoFile.type,
          videoSize: videoFile.size,
          thumbnailType: thumbnailFile.type,
          thumbnailSize: thumbnailFile.size,
        }
      )) as UploadResponse;

      if (
        !signed.video?.signedUrl ||
        !signed.video?.token ||
        !signed.thumbnail?.signedUrl ||
        !signed.thumbnail?.token
      ) {
        throw new Error("The server returned incomplete upload details.");
      }

      setUploadProgress((current) => ({
        ...current,
        stage: "Uploading video...",
      }));

      await uploadWithProgress(
        signed.video,
        videoFile,
        (percentage) => {
          setUploadProgress((current) => ({
            ...current,
            video: percentage,
          }));
        }
      );

      setUploadProgress((current) => ({
        ...current,
        stage: "Uploading thumbnail...",
      }));

      await uploadWithProgress(
        signed.thumbnail,
        thumbnailFile,
        (percentage) => {
          setUploadProgress((current) => ({
            ...current,
            thumbnail: percentage,
          }));
        }
      );

      setUploadProgress((current) => ({
        ...current,
        stage: "Saving video information...",
      }));

      await apiRequest("/api/admin/videos/local", "POST", {
        action: "save-video",
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        videoPath: signed.video.path,
        thumbnailPath: signed.thumbnail.path,
        show_on_home: form.show_on_home,
        show_on_watch: form.show_on_watch,
      });

      setForm(emptyForm);
      clearSelectedFiles();

      setUploadProgress({
        video: 0,
        thumbnail: 0,
        stage: "",
      });

      showMessage("success", "Your local video was uploaded successfully.");

      await loadData(false);
    } catch (error) {
      showMessage(
        "error",
        error instanceof Error ? error.message : "Video upload failed."
      );
    } finally {
      setUploading(false);
    }
  }

  // --------------------------------------------------
  // EDIT VIDEO
  // --------------------------------------------------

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
    setNotice(null);

    if (replacementInputRef.current) {
      replacementInputRef.current.value = "";
    }
  }

  function closeEditor() {
    if (saving) return;

    setEditing(null);
    setReplacementThumbnail(null);

    if (replacementInputRef.current) {
      replacementInputRef.current.value = "";
    }
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!editing) return;

    if (!editForm.title.trim() || !editForm.category) {
      showMessage("error", "Title and category are required.");
      return;
    }

    if (replacementThumbnail) {
      const validation = validateThumbnail(replacementThumbnail);

      if (validation) {
        showMessage("error", validation);
        return;
      }
    }

    setSaving(true);
    setNotice(null);

    try {
      if (replacementThumbnail) {
        const signed = await apiRequest(
          "/api/admin/videos/local/thumbnail",
          "POST",
          {
            id: editing.id,
            contentType: replacementThumbnail.type,
            size: replacementThumbnail.size,
          }
        );

        await uploadWithProgress(
          signed,
          replacementThumbnail,
          () => undefined
        );

        await apiRequest(
          "/api/admin/videos/local/thumbnail",
          "PATCH",
          {
            id: editing.id,
            path: signed.path,
          }
        );
      }

      await apiRequest("/api/admin/videos/local", "PATCH", {
        id: editing.id,
        title: editForm.title.trim(),
        description: editForm.description.trim(),
        category: editForm.category,
        show_on_home: editForm.show_on_home,
        show_on_watch: editForm.show_on_watch,
      });

      setEditing(null);
      setReplacementThumbnail(null);

      if (replacementInputRef.current) {
        replacementInputRef.current.value = "";
      }

      showMessage("success", "Video details updated successfully.");

      await loadData(false);
    } catch (error) {
      showMessage(
        "error",
        error instanceof Error ? error.message : "Unable to update video."
      );
    } finally {
      setSaving(false);
    }
  }

  // --------------------------------------------------
  // QUICK VISIBILITY
  // --------------------------------------------------

  async function toggleVisibility(video: LocalVideo) {
    setBusyVideoId(video.id);
    setNotice(null);

    try {
      await apiRequest("/api/admin/videos/local", "PATCH", {
        id: video.id,
        is_hidden: !video.is_hidden,
      });

      setVideos((current) =>
        current.map((item) =>
          item.id === video.id
            ? { ...item, is_hidden: !item.is_hidden }
            : item
        )
      );

      showMessage(
        "success",
        video.is_hidden ? "Video is now visible." : "Video is now hidden."
      );
    } catch (error) {
      showMessage(
        "error",
        error instanceof Error ? error.message : "Unable to change visibility."
      );
    } finally {
      setBusyVideoId(null);
    }
  }

  // --------------------------------------------------
  // DELETE VIDEO
  // --------------------------------------------------

  async function deleteVideo(video: LocalVideo) {
    const confirmed = window.confirm(
      `Permanently delete "${video.title}" and its uploaded video and thumbnail files? This cannot be undone.`
    );

    if (!confirmed) return;

    setBusyVideoId(video.id);
    setNotice(null);

    try {
      await apiRequest("/api/admin/videos/local", "DELETE", {
        id: video.id,
      });

      setVideos((current) =>
        current.filter((item) => item.id !== video.id)
      );

      if (editing?.id === video.id) {
        setEditing(null);
      }

      if (previewVideo?.id === video.id) {
        setPreviewVideo(null);
      }

      showMessage("success", "Local video and its uploaded files were deleted.");
    } catch (error) {
      showMessage(
        "error",
        error instanceof Error ? error.message : "Unable to delete video."
      );
    } finally {
      setBusyVideoId(null);
    }
  }

  // --------------------------------------------------
  // FILTERS AND COUNTS
  // --------------------------------------------------

  const counts = useMemo(() => {
    return {
      total: videos.length,
      visible: videos.filter((video) => !video.is_hidden).length,
      hidden: videos.filter((video) => video.is_hidden).length,
      home: videos.filter((video) => video.show_on_home).length,
      watch: videos.filter((video) => video.show_on_watch).length,
    };
  }, [videos]);

  const filteredVideos = useMemo(() => {
    const query = search.trim().toLowerCase();

    return videos.filter((video) => {
      const matchesSearch =
        !query ||
        video.title.toLowerCase().includes(query) ||
        video.category.toLowerCase().includes(query) ||
        (video.description || "").toLowerCase().includes(query);

      const matchesCategory =
        categoryFilter === "all" || video.category === categoryFilter;

      const matchesVisibility =
        visibilityFilter === "all" ||
        (visibilityFilter === "visible" && !video.is_hidden) ||
        (visibilityFilter === "hidden" && video.is_hidden);

      const matchesPlacement =
        placementFilter === "all" ||
        (placementFilter === "home" && video.show_on_home) ||
        (placementFilter === "watch" && video.show_on_watch) ||
        (placementFilter === "neither" &&
          !video.show_on_home &&
          !video.show_on_watch);

      return (
        matchesSearch &&
        matchesCategory &&
        matchesVisibility &&
        matchesPlacement
      );
    });
  }, [
    videos,
    search,
    categoryFilter,
    visibilityFilter,
    placementFilter,
  ]);

  // --------------------------------------------------
  // STYLING
  // --------------------------------------------------

  const inputClass =
    "w-full min-w-0 rounded-xl border border-white/10 bg-[#202024] px-4 py-3 text-sm text-white outline-none transition placeholder:text-gray-500 focus:border-[#ef3038] disabled:cursor-not-allowed disabled:opacity-50";

  const labelClass =
    "mb-2 block text-xs font-bold uppercase tracking-wider text-gray-400";

  const primaryButton =
    "inline-flex items-center justify-center rounded-xl bg-[#ef3038] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#ff4d55] disabled:cursor-not-allowed disabled:opacity-50";

  const secondaryButton =
    "inline-flex items-center justify-center rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-gray-200 transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50";

  // --------------------------------------------------
  // AUTH SCREENS
  // --------------------------------------------------

  if (accessDenied) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#111114] px-4 text-white">
        <div className="w-full max-w-md rounded-2xl border border-red-500/20 bg-[#19191d] p-7 text-center">
          <h1 className="text-2xl font-bold">Administrator access only</h1>
          <p className="mt-3 text-sm leading-6 text-gray-400">
            Your account does not have permission to manage local videos.
          </p>
          <Link href="/admin" className={`${primaryButton} mt-6`}>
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
          <p className="mt-3 text-sm leading-6 text-gray-400">
            Sign in to your administrator account to continue.
          </p>
          <Link
            href="/login?next=/admin/videos/local"
            className={`${primaryButton} mt-6`}
          >
            Sign in
          </Link>
        </div>
      </main>
    );
  }

  // --------------------------------------------------
  // MAIN PAGE
  // --------------------------------------------------

  return (
    <main className="min-h-screen bg-[#111114] px-3 py-5 text-white sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto max-w-7xl">

        {/* HEADER */}

        <header className="mb-7 flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#ef3038]">
              PALMYRA TV / ADMIN
            </p>
            <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
              Local Video Studio
            </h1>
            <p className="mt-2 text-sm text-gray-400">
              Upload, organise, preview and manage your local video library.
            </p>
          </div>

          <nav className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <Link href="/admin/videos" className={secondaryButton}>
              Video Studio
            </Link>
            <Link href="/admin/videos/youtube" className={secondaryButton}>
              YouTube Manager
            </Link>
            <Link href="/admin" className={`${secondaryButton} col-span-2 sm:col-span-1`}>
              Admin Home
            </Link>
          </nav>
        </header>

        {/* PROTECTED BANNER NOTICE */}

        <section className="mb-7 rounded-2xl border border-red-500/25 bg-red-500/[0.06] p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/15 text-lg text-red-400">
              !
            </div>
            <div>
              <h2 className="font-bold text-red-300">
                Protected Home banner videos
              </h2>
              <p className="mt-1 text-sm leading-6 text-gray-300">
                The three existing Home hero videos are permanently outside
                this manager. This page only reads and manages records from
                the Admin local-video library in Supabase Storage. It does
                not manage files in public/videos or public/thumbnails.
              </p>
              <p className="mt-2 break-all text-xs text-gray-500">
                palmyraintro1.mp4 · palmyraintro2.mp4 · palmyraintro3.mp4
              </p>
            </div>
          </div>
        </section>

        {/* NOTICE */}

        {notice && (
          <div
            role="status"
            className={`mb-6 flex items-start justify-between gap-3 rounded-xl border p-4 text-sm ${
              notice.type === "success"
                ? "border-green-500/25 bg-green-500/10 text-green-300"
                : "border-red-500/25 bg-red-500/10 text-red-300"
            }`}
          >
            <span>{notice.message}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="shrink-0 text-lg leading-none opacity-70 hover:opacity-100"
              aria-label="Dismiss message"
            >
              ×
            </button>
          </div>
        )}

        {/* OVERVIEW */}

        <section className="mb-9 grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            { label: "Total videos", value: counts.total, icon: "▣" },
            { label: "Visible", value: counts.visible, icon: "◉" },
            { label: "Hidden", value: counts.hidden, icon: "◌" },
            { label: "Home enabled", value: counts.home, icon: "⌂" },
            { label: "Watch enabled", value: counts.watch, icon: "▶" },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-white/10 bg-[#19191d] p-4 sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-gray-400">
                  {item.label}
                </span>
                <span className="text-lg text-[#ef3038]">{item.icon}</span>
              </div>
              <p className="mt-3 text-3xl font-black tabular-nums">
                {item.value}
              </p>
            </div>
          ))}
        </section>

        {/* UPLOAD STUDIO */}

        <section className="mb-10 overflow-hidden rounded-2xl border border-white/10 bg-[#19191d]">
          <div className="border-b border-white/10 p-5 sm:p-7">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ef3038]">
                  CREATE / UPLOAD
                </p>
                <h2 className="mt-2 text-2xl font-black">
                  Add a new local video
                </h2>
                <p className="mt-2 text-sm text-gray-400">
                  Upload your MP4 and thumbnail, then choose where it appears.
                </p>
              </div>
              <span className="w-fit rounded-full border border-white/10 bg-black/20 px-3 py-2 text-xs text-gray-400">
                Supabase Storage
              </span>
            </div>
          </div>

          <form onSubmit={addVideo} className="space-y-6 p-5 sm:p-7">

            {/* DETAILS */}

            <div>
              <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-gray-300">
                01 / Video information
              </h3>

              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <label className={labelClass}>Video title</label>
                  <input
                    className={inputClass}
                    value={form.title}
                    onChange={(event) =>
                      setForm({ ...form, title: event.target.value })
                    }
                    placeholder="Example: Palmyra Originals"
                    maxLength={180}
                    required
                    disabled={uploading}
                  />
                  <p className="mt-1 text-right text-xs text-gray-500">
                    {form.title.length}/180
                  </p>
                </div>

                <div>
                  <label className={labelClass}>Category</label>
                  <select
                    className={inputClass}
                    value={form.category}
                    onChange={(event) =>
                      setForm({ ...form, category: event.target.value })
                    }
                    required
                    disabled={uploading || categories.length === 0}
                  >
                    <option value="">Choose a category</option>
                    {categories.map((category) => (
                      <option key={category.name} value={category.name}>
                        {category.name}
                      </option>
                    ))}
                  </select>

                  {categories.length === 0 && (
                    <p className="mt-2 text-xs text-amber-300">
                      Create a category in Video Studio before uploading.
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-5">
                <label className={labelClass}>Description</label>
                <textarea
                  className={inputClass}
                  rows={3}
                  maxLength={1000}
                  value={form.description}
                  onChange={(event) =>
                    setForm({ ...form, description: event.target.value })
                  }
                  placeholder="Write a short description..."
                  disabled={uploading}
                />
                <p className="mt-1 text-right text-xs text-gray-500">
                  {form.description.length}/1000
                </p>
              </div>
            </div>

            <div className="border-t border-white/10" />

            {/* FILE SELECTION */}

            <div>
              <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-gray-300">
                02 / Media files
              </h3>

              <div className="grid gap-5 md:grid-cols-2">
                <div className="rounded-2xl border border-dashed border-white/20 bg-black/20 p-4 sm:p-5">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold">MP4 video</p>
                      <p className="mt-1 text-xs text-gray-500">
                        Maximum file size: 500 MB
                      </p>
                    </div>
                    <span className="rounded-lg bg-red-500/10 px-3 py-2 text-xs font-bold text-red-300">
                      VIDEO
                    </span>
                  </div>

                  <input
                    ref={videoInputRef}
                    type="file"
                    accept="video/mp4,.mp4"
                    className="w-full text-sm text-gray-400 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-xs file:font-bold file:text-white hover:file:bg-white/15"
                    disabled={uploading}
                    required
                    onChange={(event) => {
                      const file = event.target.files?.[0] || null;

                      if (file) {
                        const validation = validateVideo(file);

                        if (validation) {
                          showMessage("error", validation);
                          event.target.value = "";
                          setVideoFile(null);
                          return;
                        }
                      }

                      setNotice(null);
                      setVideoFile(file);
                    }}
                  />

                  {videoFile && (
                    <div className="mt-3 rounded-lg bg-white/5 p-3">
                      <p className="break-all text-xs font-semibold text-white">
                        {videoFile.name}
                      </p>
                      <p className="mt-1 text-xs text-gray-400">
                        {formatSize(videoFile.size)}
                      </p>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-dashed border-white/20 bg-black/20 p-4 sm:p-5">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold">Custom thumbnail</p>
                      <p className="mt-1 text-xs text-gray-500">
                        JPG, PNG or WebP · Maximum 10 MB
                      </p>
                    </div>
                    <span className="rounded-lg bg-white/10 px-3 py-2 text-xs font-bold text-gray-300">
                      IMAGE
                    </span>
                  </div>

                  <input
                    ref={thumbnailInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="w-full text-sm text-gray-400 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-xs file:font-bold file:text-white hover:file:bg-white/15"
                    disabled={uploading}
                    required
                    onChange={(event) => {
                      const file = event.target.files?.[0] || null;

                      if (file) {
                        const validation = validateThumbnail(file);

                        if (validation) {
                          showMessage("error", validation);
                          event.target.value = "";
                          setThumbnailFile(null);
                          return;
                        }
                      }

                      setNotice(null);
                      setThumbnailFile(file);
                    }}
                  />

                  {thumbnailFile && (
                    <div className="mt-3 rounded-lg bg-white/5 p-3">
                      <p className="break-all text-xs font-semibold text-white">
                        {thumbnailFile.name}
                      </p>
                      <p className="mt-1 text-xs text-gray-400">
                        {formatSize(thumbnailFile.size)}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {(videoPreview || thumbnailPreview) && (
                <div className="mt-5 grid gap-5 md:grid-cols-2">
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
                        alt="Selected thumbnail"
                        className="aspect-video w-full rounded-xl border border-white/10 object-cover"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="border-t border-white/10" />

            {/* PLACEMENT */}

            <div>
              <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-gray-300">
                03 / Display placement
              </h3>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-black/20 p-4">
                  <input
                    type="checkbox"
                    checked={form.show_on_home}
                    disabled={uploading}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        show_on_home: event.target.checked,
                      })
                    }
                    className="h-5 w-5 accent-[#ef3038]"
                  />
                  <span>
                    <span className="block text-sm font-bold">Home</span>
                    <span className="mt-1 block text-xs text-gray-500">
                      Allow this video on Home.
                    </span>
                  </span>
                </label>

                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-black/20 p-4">
                  <input
                    type="checkbox"
                    checked={form.show_on_watch}
                    disabled={uploading}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        show_on_watch: event.target.checked,
                      })
                    }
                    className="h-5 w-5 accent-[#ef3038]"
                  />
                  <span>
                    <span className="block text-sm font-bold">Watch</span>
                    <span className="mt-1 block text-xs text-gray-500">
                      Allow this video on Watch.
                    </span>
                  </span>
                </label>
              </div>
            </div>

            {/* UPLOAD PROGRESS */}

            {uploading && (
              <div className="space-y-4 rounded-2xl border border-white/10 bg-black/30 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold">Upload in progress</p>
                  <span className="text-xs text-[#ef3038]">
                    {uploadProgress.stage}
                  </span>
                </div>

                {[
                  { label: "Video", value: uploadProgress.video },
                  { label: "Thumbnail", value: uploadProgress.thumbnail },
                ].map((item) => (
                  <div key={item.label}>
                    <div className="mb-2 flex justify-between text-xs">
                      <span className="text-gray-400">{item.label}</span>
                      <span className="font-bold tabular-nums">
                        {item.value}%
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-[#ef3038] transition-all duration-200"
                        style={{ width: `${item.value}%` }}
                      />
                    </div>
                  </div>
                ))}

                <p className="text-xs leading-5 text-gray-500">
                  Keep this page open until the upload and save process finishes.
                </p>
              </div>
            )}

            {/* ACTIONS */}

            <div className="flex flex-col gap-3 border-t border-white/10 pt-5 sm:flex-row sm:items-center">
              <button
                type="submit"
                disabled={
                  uploading ||
                  categories.length === 0 ||
                  !videoFile ||
                  !thumbnailFile
                }
                className={`${primaryButton} w-full sm:w-auto`}
              >
                {uploading ? "Uploading..." : "Upload local video"}
              </button>

              <button
                type="button"
                disabled={uploading || (!videoFile && !thumbnailFile)}
                onClick={clearSelectedFiles}
                className={`${secondaryButton} w-full sm:w-auto`}
              >
                Clear selected files
              </button>

              {!uploading && (
                <p className="text-xs text-gray-500 sm:ml-auto">
                  Both video and thumbnail are required.
                </p>
              )}
            </div>
          </form>
        </section>

        {/* LIBRARY */}

        <section>
          <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ef3038]">
                YOUR COLLECTION
              </p>
              <h2 className="mt-2 text-2xl font-black">
                Local video library
              </h2>
              <p className="mt-1 text-sm text-gray-400">
                {counts.total} total videos · {filteredVideos.length} displayed
              </p>
            </div>

            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className={secondaryButton}
            >
              {loading ? "Refreshing..." : "↻ Refresh library"}
            </button>
          </div>

          {/* FILTERS */}

          <div className="mb-5 rounded-2xl border border-white/10 bg-[#19191d] p-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <input
                className={inputClass}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search videos..."
                aria-label="Search videos"
              />

              <select
                className={inputClass}
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
                aria-label="Filter by category"
              >
                <option value="all">All categories</option>
                {categories.map((category) => (
                  <option key={category.name} value={category.name}>
                    {category.name}
                  </option>
                ))}
              </select>

              <select
                className={inputClass}
                value={visibilityFilter}
                onChange={(event) => setVisibilityFilter(event.target.value)}
                aria-label="Filter by visibility"
              >
                <option value="all">All visibility</option>
                <option value="visible">Visible only</option>
                <option value="hidden">Hidden only</option>
              </select>

              <select
                className={inputClass}
                value={placementFilter}
                onChange={(event) => setPlacementFilter(event.target.value)}
                aria-label="Filter by placement"
              >
                <option value="all">All placements</option>
                <option value="home">Home enabled</option>
                <option value="watch">Watch enabled</option>
                <option value="neither">Neither enabled</option>
              </select>
            </div>

            {(search ||
              categoryFilter !== "all" ||
              visibilityFilter !== "all" ||
              placementFilter !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setCategoryFilter("all");
                  setVisibilityFilter("all");
                  setPlacementFilter("all");
                }}
                className="mt-3 text-xs font-bold text-[#ef3038] hover:text-red-300"
              >
                Clear all filters
              </button>
            )}
          </div>

          {/* LOADING */}

          {loading ? (
            <div className="rounded-2xl border border-white/10 bg-[#19191d] p-12 text-center">
              <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-white/15 border-t-[#ef3038]" />
              <p className="mt-4 text-sm text-gray-400">
                Loading your local video library...
              </p>
            </div>
          ) : filteredVideos.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-[#19191d] px-5 py-14 text-center">
              <div className="text-4xl text-gray-600">▶</div>
              <h3 className="mt-4 font-bold">
                {videos.length === 0
                  ? "Your local library is empty"
                  : "No matching videos"}
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-400">
                {videos.length === 0
                  ? "Upload your first local video using the upload studio above."
                  : "Try another search or change your filters."}
              </p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {filteredVideos.map((video) => {
                const isBusy = busyVideoId === video.id;

                return (
                  <article
                    key={video.id}
                    className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#19191d] transition hover:border-white/20"
                  >
                    {/* THUMBNAIL */}

                    <button
                      type="button"
                      onClick={() => setPreviewVideo(video)}
                      className="group relative block w-full overflow-hidden bg-black text-left"
                      aria-label={`Preview ${video.title}`}
                    >
                      {video.thumbnail_url ? (
                        <img
                          src={video.thumbnail_url}
                          alt={video.title}
                          loading="lazy"
                          className="aspect-video w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="flex aspect-video items-center justify-center text-sm text-gray-500">
                          No thumbnail
                        </div>
                      )}

                      <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition group-hover:bg-black/35">
                        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#ef3038] text-xl shadow-xl">
                          ▶
                        </span>
                      </span>

                      <span
                        className={`absolute right-3 top-3 rounded-full px-3 py-1 text-xs font-bold ${
                          video.is_hidden
                            ? "bg-red-500 text-white"
                            : "bg-green-600 text-white"
                        }`}
                      >
                        {video.is_hidden ? "Hidden" : "Visible"}
                      </span>
                    </button>

                    {/* VIDEO DETAILS */}

                    <div className="space-y-4 p-4">
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-[#ef3038]">
                            {video.category}
                          </span>
                          <span className="text-xs text-gray-500">
                            {formatDate(video.created_at)}
                          </span>
                        </div>

                        <h3 className="mt-2 break-words text-base font-bold">
                          {video.title}
                        </h3>

                        <p className="mt-2 line-clamp-2 min-h-10 text-sm leading-5 text-gray-400">
                          {video.description || "No description provided."}
                        </p>
                      </div>

                      {/* PLACEMENT TAGS */}

                      <div className="flex flex-wrap gap-2">
                        <span
                          className={`rounded-lg px-2.5 py-1.5 text-xs ${
                            video.show_on_home
                              ? "bg-white/10 text-gray-200"
                              : "bg-black/30 text-gray-500"
                          }`}
                        >
                          Home {video.show_on_home ? "✓" : "—"}
                        </span>

                        <span
                          className={`rounded-lg px-2.5 py-1.5 text-xs ${
                            video.show_on_watch
                              ? "bg-white/10 text-gray-200"
                              : "bg-black/30 text-gray-500"
                          }`}
                        >
                          Watch {video.show_on_watch ? "✓" : "—"}
                        </span>
                      </div>

                      {/* ACTIONS */}

                      <div className="grid grid-cols-3 gap-2 border-t border-white/10 pt-3">
                        <button
                          type="button"
                          onClick={() => startEditing(video)}
                          disabled={isBusy || uploading || saving}
                          className="rounded-lg border border-white/15 px-2 py-2.5 text-xs font-bold transition hover:bg-white/5 disabled:opacity-40"
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => void toggleVisibility(video)}
                          disabled={isBusy || uploading || saving}
                          className="rounded-lg border border-white/15 px-2 py-2.5 text-xs font-bold transition hover:bg-white/5 disabled:opacity-40"
                        >
                          {isBusy
                            ? "Wait..."
                            : video.is_hidden
                              ? "Unhide"
                              : "Hide"}
                        </button>

                        <button
                          type="button"
                          onClick={() => void deleteVideo(video)}
                          disabled={isBusy || uploading || saving}
                          className="rounded-lg border border-red-500/30 px-2 py-2.5 text-xs font-bold text-red-300 transition hover:bg-red-500/10 disabled:opacity-40"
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

        {/* EDIT MODAL */}

        {editing && (
          <div
            className="fixed inset-0 z-50 overflow-y-auto bg-black/85 p-3 sm:p-5"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeEditor();
            }}
          >
            <div className="mx-auto my-4 w-full max-w-2xl overflow-hidden rounded-2xl border border-white/10 bg-[#19191d] shadow-2xl sm:my-8">
              <div className="flex items-center justify-between gap-3 border-b border-white/10 p-5 sm:p-6">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-[#ef3038]">
                    VIDEO SETTINGS
                  </p>
                  <h2 className="mt-1 text-xl font-black">
                    Edit local video
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={closeEditor}
                  disabled={saving}
                  className={secondaryButton}
                >
                  Close
                </button>
              </div>

              <form onSubmit={saveEdit} className="space-y-5 p-5 sm:p-6">
                <div>
                  <label className={labelClass}>Video title</label>
                  <input
                    className={inputClass}
                    value={editForm.title}
                    onChange={(event) =>
                      setEditForm({
                        ...editForm,
                        title: event.target.value,
                      })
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
                    onChange={(event) =>
                      setEditForm({
                        ...editForm,
                        description: event.target.value,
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
                    onChange={(event) =>
                      setEditForm({
                        ...editForm,
                        category: event.target.value,
                      })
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
                  <label className={labelClass}>
                    Replace thumbnail (optional)
                  </label>

                  <input
                    ref={replacementInputRef}
                    className="w-full text-sm text-gray-400 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-xs file:font-bold file:text-white"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={saving}
                    onChange={(event) => {
                      const file = event.target.files?.[0] || null;

                      if (file) {
                        const validation = validateThumbnail(file);

                        if (validation) {
                          showMessage("error", validation);
                          event.target.value = "";
                          setReplacementThumbnail(null);
                          return;
                        }
                      }

                      setNotice(null);
                      setReplacementThumbnail(file);
                    }}
                  />

                  {(replacementPreview || editing.thumbnail_url) && (
                    <img
                      src={replacementPreview || editing.thumbnail_url}
                      alt="Video thumbnail preview"
                      className="mt-3 aspect-video w-full max-w-md rounded-xl border border-white/10 object-cover"
                    />
                  )}
                </div>

                <div className="rounded-xl border border-white/10 bg-black/20 p-4">
                  <p className={labelClass}>Display placement</p>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="flex items-center gap-3 text-sm text-gray-300">
                      <input
                        type="checkbox"
                        checked={editForm.show_on_home}
                        disabled={saving}
                        onChange={(event) =>
                          setEditForm({
                            ...editForm,
                            show_on_home: event.target.checked,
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
                        onChange={(event) =>
                          setEditForm({
                            ...editForm,
                            show_on_watch: event.target.checked,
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
                  className={`${primaryButton} w-full`}
                >
                  {saving ? "Saving changes..." : "Save video changes"}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* VIDEO PREVIEW MODAL */}

        {previewVideo && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/90 p-3 sm:p-6"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                setPreviewVideo(null);
              }
            }}
          >
            <div className="my-auto w-full max-w-4xl overflow-hidden rounded-2xl border border-white/10 bg-[#19191d] shadow-2xl">
              <div className="flex items-center justify-between gap-3 p-4 sm:p-5">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-widest text-[#ef3038]">
                    VIDEO PREVIEW
                  </p>
                  <h2 className="mt-1 truncate font-bold">
                    {previewVideo.title}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewVideo(null)}
                  className={secondaryButton}
                >
                  Close
                </button>
              </div>

              <div className="bg-black">
                <video
                  key={previewVideo.id}
                  src={previewVideo.video_url}
                  poster={previewVideo.thumbnail_url || undefined}
                  controls
                  autoPlay
                  playsInline
                  preload="metadata"
                  className="max-h-[70vh] w-full bg-black"
                />
              </div>

              <div className="space-y-2 p-4 sm:p-5">
                <p className="text-sm font-bold text-[#ef3038]">
                  {previewVideo.category}
                </p>
                <p className="text-sm leading-6 text-gray-300">
                  {previewVideo.description || "No description provided."}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
