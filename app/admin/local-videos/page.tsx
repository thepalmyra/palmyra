"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Category = {
  name: string;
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
  const supabase = createClient();

  const [videos, setVideos] = useState<LocalVideo[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [form, setForm] = useState(emptyForm);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [thumbnailPreview, setThumbnailPreview] = useState("");

  const [editing, setEditing] = useState<LocalVideo | null>(null);
  const [editForm, setEditForm] = useState(emptyForm);
  const [replacementThumbnail, setReplacementThumbnail] =
    useState<File | null>(null);
  const [replacementPreview, setReplacementPreview] = useState("");

  const videoInputRef = useRef<HTMLInputElement>(null);
  const thumbnailInputRef = useRef<HTMLInputElement>(null);

  const [accessDenied, setAccessDenied] = useState(false);

  const getToken = useCallback(async () => {
    const { data, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError || !data.session?.access_token) {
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
          throw new Error("Session expired. Please sign in again.");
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

  const loadData = useCallback(async () => {
    setLoading(true);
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
      setLoading(false);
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

  async function addVideo(event: React.FormEvent<HTMLFormElement>) {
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
      const signed = await apiRequest(
        "/api/admin/local-videos",
        "POST",
        {
          action: "create-upload",
          videoType: videoFile.type,
          videoSize: videoFile.size,
          thumbnailType: thumbnailFile.type,
          thumbnailSize: thumbnailFile.size,
        }
      );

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
      await loadData();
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

  async function saveEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!editing) return;

    setSaving(true);
    setError("");
    setNotice("");

    try {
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

      setEditing(null);
      setReplacementThumbnail(null);
      setNotice("Local video updated successfully.");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update video."
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleVisibility(video: LocalVideo) {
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

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update visibility."
      );
    }
  }

  async function deleteVideo(video: LocalVideo) {
    const confirmed = window.confirm(
      `Permanently delete "${video.title}" and its uploaded files?`
    );

    if (!confirmed) return;

    setError("");
    setNotice("");

    try {
      await apiRequest(
        "/api/admin/local-videos",
        "DELETE",
        { id: video.id }
      );

      setNotice("Local video deleted.");
      if (editing?.id === video.id) setEditing(null);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete video."
      );
    }
  }

  const inputClass =
    "w-full rounded-xl border border-white/10 bg-[#202024] px-4 py-3 text-sm text-white outline-none focus:border-[#ef3038]";

  const labelClass =
    "mb-2 block text-xs font-semibold uppercase tracking-wider text-gray-400";

  const buttonClass =
    "rounded-xl bg-[#ef3038] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#ff6872] disabled:cursor-not-allowed disabled:opacity-50";

  if (accessDenied) {
    return (
      <main className="min-h-screen bg-[#111114] p-8 text-white">
        <h1 className="text-2xl font-bold">Administrator access only</h1>
        <Link
          href="/login?next=/admin/local-videos"
          className="mt-4 inline-block text-[#ef3038]"
        >
          Sign in
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#111114] px-4 py-8 text-white sm:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#ef3038]">
              PALMYRA TV / ADMIN
            </p>
            <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
              Local Video Manager
            </h1>
            <p className="mt-2 text-sm text-gray-400">
              Manage new videos uploaded to Supabase Storage.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href="/admin/videos"
              className="rounded-xl border border-white/15 px-4 py-3 text-sm hover:bg-white/5"
            >
              YouTube Manager
            </Link>
            <Link
              href="/admin"
              className="rounded-xl border border-white/15 px-4 py-3 text-sm hover:bg-white/5"
            >
              Admin Home
            </Link>
          </div>
        </header>

        <div className="mb-6 rounded-2xl border border-[#ef3038]/25 bg-[#ef3038]/5 p-4 text-sm text-gray-300">
          <strong className="text-[#ef3038]">Protected:</strong>{" "}
          Your existing three Home banner videos remain in
          <code className="mx-1 text-[#ef3038]">public/videos</code>
          and are not managed by this page.
        </div>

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

        <section className="mb-10 rounded-2xl border border-white/10 bg-[#19191d] p-5 sm:p-7">
          <div className="mb-6">
            <h2 className="text-xl font-bold">Upload a new local video</h2>
            <p className="mt-1 text-sm text-gray-400">
              MP4 video up to 500 MB · Custom thumbnail up to 10 MB · 16:9 recommended
            </p>
          </div>

          <form onSubmit={addVideo} className="space-y-5">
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
                >
                  <option value="">Select category</option>
                  {categories.map((category) => (
                    <option key={category.name} value={category.name}>
                      {category.name}
                    </option>
                  ))}
                </select>
                {categories.length === 0 && (
                  <p className="mt-2 text-xs text-red-300">
                    Create a category in YouTube Manager first.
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
              />
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label className={labelClass}>MP4 video file</label>
                <input
                  ref={videoInputRef}
                  className={inputClass}
                  type="file"
                  accept="video/mp4,.mp4"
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
                  <p className="mt-2 text-xs text-gray-400">
                    {videoFile.name} · {(videoFile.size / (1024 * 1024)).toFixed(1)} MB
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
                  <p className="mt-2 text-xs text-gray-400">
                    {thumbnailFile.name} · {(thumbnailFile.size / (1024 * 1024)).toFixed(1)} MB
                  </p>
                )}
              </div>
            </div>

            {thumbnailPreview && (
              <div className="max-w-md">
                <p className={labelClass}>Thumbnail preview</p>
                <img
                  src={thumbnailPreview}
                  alt="Thumbnail preview"
                  className="aspect-video w-full rounded-xl border border-white/10 object-cover"
                />
              </div>
            )}

            <div className="flex flex-wrap gap-5">
              <label className="flex items-center gap-2 text-sm text-gray-300">
                <input
                  type="checkbox"
                  checked={form.show_on_home}
                  onChange={(e) =>
                    setForm({ ...form, show_on_home: e.target.checked })
                  }
                  className="accent-[#ef3038]"
                />
                Show on Home
              </label>

              <label className="flex items-center gap-2 text-sm text-gray-300">
                <input
                  type="checkbox"
                  checked={form.show_on_watch}
                  onChange={(e) =>
                    setForm({ ...form, show_on_watch: e.target.checked })
                  }
                  className="accent-[#ef3038]"
                />
                Show on Watch
              </label>
            </div>

            <button
              type="submit"
              disabled={uploading || categories.length === 0}
              className={buttonClass}
            >
              {uploading ? "Uploading video and thumbnail..." : "Upload local video"}
            </button>
          </form>
        </section>

        <section>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">Uploaded local videos</h2>
              <p className="mt-1 text-sm text-gray-400">
                {videos.length} Admin-uploaded video{videos.length === 1 ? "" : "s"}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void loadData()}
              className="rounded-xl border border-white/15 px-4 py-2 text-sm hover:bg-white/5"
            >
              Refresh
            </button>
          </div>

          {loading ? (
            <p className="py-10 text-center text-gray-400">Loading videos...</p>
          ) : videos.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 p-10 text-center text-gray-400">
              No new local videos uploaded yet.
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {videos.map((video) => (
                <article
                  key={video.id}
                  className="overflow-hidden rounded-2xl border border-white/10 bg-[#19191d]"
                >
                  <div className="relative">
                    <img
                      src={video.thumbnail_url}
                      alt={video.title}
                      className="aspect-video w-full bg-black object-cover"
                    />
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

                  <div className="space-y-3 p-4">
                    <div>
                      <h3 className="font-bold">{video.title}</h3>
                      <p className="mt-1 text-xs text-[#ef3038]">
                        {video.category}
                      </p>
                      <p className="mt-2 line-clamp-2 text-sm text-gray-400">
                        {video.description || "No description"}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2 text-xs text-gray-400">
                      <span className="rounded-lg bg-white/5 px-2 py-1">
                        {video.show_on_home ? "Home" : "No Home"}
                      </span>
                      <span className="rounded-lg bg-white/5 px-2 py-1">
                        {video.show_on_watch ? "Watch" : "No Watch"}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => startEditing(video)}
                        className="rounded-lg border border-white/15 px-2 py-2 text-xs hover:bg-white/5"
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => void toggleVisibility(video)}
                        className="rounded-lg border border-white/15 px-2 py-2 text-xs hover:bg-white/5"
                      >
                        {video.is_hidden ? "Unhide" : "Hide"}
                      </button>

                      <button
                        type="button"
                        onClick={() => void deleteVideo(video)}
                        className="rounded-lg border border-red-500/30 px-2 py-2 text-xs text-red-300 hover:bg-red-500/10"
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

        {editing && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-black/80 p-4">
            <div className="mx-auto my-8 max-w-2xl rounded-2xl border border-white/10 bg-[#19191d] p-5 sm:p-7">
              <div className="mb-6 flex items-center justify-between gap-3">
                <h2 className="text-xl font-bold">Edit local video</h2>
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-lg border border-white/15 px-3 py-2 text-sm"
                >
                  Close
                </button>
              </div>

              <form onSubmit={saveEdit} className="space-y-5">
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
                  >
                    {categories.map((category) => (
                      <option key={category.name} value={category.name}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelClass}>Replace thumbnail</label>
                  <input
                    className={inputClass}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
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
                  ) : (
                    <img
                      src={editing.thumbnail_url}
                      alt="Current thumbnail"
                      className="mt-3 aspect-video w-full max-w-md rounded-xl object-cover"
                    />
                  )}
                </div>

                <div className="flex flex-wrap gap-5">
                  <label className="flex items-center gap-2 text-sm text-gray-300">
                    <input
                      type="checkbox"
                      checked={editForm.show_on_home}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          show_on_home: e.target.checked,
                        })
                      }
                      className="accent-[#ef3038]"
                    />
                    Show on Home
                  </label>

                  <label className="flex items-center gap-2 text-sm text-gray-300">
                    <input
                      type="checkbox"
                      checked={editForm.show_on_watch}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          show_on_watch: e.target.checked,
                        })
                      }
                      className="accent-[#ef3038]"
                    />
                    Show on Watch
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className={buttonClass}
                >
                  {saving ? "Saving..." : "Save changes"}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}