
"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type SectionKey =
  | "home"
  | "store"
  | "watch"
  | "web"
  | "games"
  | "accounts"
  | "registration"
  | "checkout";

type SectionSettings = Record<SectionKey, boolean>;

type MaintenanceSettings = {
  id: number;
  full_maintenance_enabled: boolean;
  maintenance_title: string;
  maintenance_message: string;
  section_settings: SectionSettings;
  schedule_enabled: boolean;
  scheduled_start: string | null;
  scheduled_end: string | null;
  updated_at: string | null;
  updated_by: string | null;
};

type AccessState = "loading" | "ready" | "error" | "signed-out";

const DEFAULT_SECTIONS: SectionSettings = {
  home: false,
  store: false,
  watch: false,
  web: false,
  games: false,
  accounts: false,
  registration: false,
  checkout: false,
};

const SECTION_LIST: {
  key: SectionKey;
  title: string;
  description: string;
  icon: string;
}[] = [
  {
    key: "home",
    title: "Home",
    description: "Main Palmyra landing page",
    icon: "⌂",
  },
  {
    key: "store",
    title: "Store",
    description: "Product browsing and shopping pages",
    icon: "▣",
  },
  {
    key: "watch",
    title: "Watch",
    description: "Video and streaming pages",
    icon: "▷",
  },
  {
    key: "web",
    title: "Web",
    description: "Web section and its pages",
    icon: "◎",
  },
  {
    key: "games",
    title: "Games",
    description: "Games section",
    icon: "✣",
  },
  {
    key: "accounts",
    title: "Customer accounts",
    description: "Customer account access",
    icon: "♙",
  },
  {
    key: "registration",
    title: "Registration",
    description: "New customer registration",
    icon: "+",
  },
  {
    key: "checkout",
    title: "Checkout",
    description: "Cart checkout and order placement",
    icon: "↗",
  },
];

function toLocalInput(value: string | null) {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const local = new Date(
    date.getTime() - date.getTimezoneOffset() * 60000,
  );

  return local.toISOString().slice(0, 16);
}

function toIso(value: string) {
  if (!value) return null;

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function formatDate(value: string | null) {
  if (!value) return "Not set";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not set";

  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function Switch({
  checked,
  onChange,
  disabled = false,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={checked ? "Turn off" : "Turn on"}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`switch ${checked ? "switch-on" : ""}`}
    >
      <span />
    </button>
  );
}

export default function MaintenanceAdminPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [access, setAccess] = useState<AccessState>("loading");
  const [settings, setSettings] = useState<MaintenanceSettings | null>(null);
  const [draft, setDraft] = useState<MaintenanceSettings | null>(null);

  const [loadingError, setLoadingError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState("");
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);

  const getToken = useCallback(async () => {
    const {
      data: { session },
      error,
    } = await supabase.auth.getSession();

    if (error) throw new Error(error.message);

    if (!session?.access_token) {
      setAccess("signed-out");
      throw new Error("Your Admin session has expired. Please sign in again.");
    }

    return session.access_token;
  }, [supabase]);

  const loadSettings = useCallback(async () => {
    setAccess("loading");
    setLoadingError("");

    try {
      const token = await getToken();

      const response = await fetch("/api/admin/maintenance", {
        method: "GET",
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

      if (!response.ok) {
        throw new Error(result.error || "Unable to load maintenance settings.");
      }

      const row = result.settings as MaintenanceSettings;

      const normalized: MaintenanceSettings = {
        ...row,
        section_settings: {
          ...DEFAULT_SECTIONS,
          ...(row.section_settings || {}),
        },
      };

      setSettings(normalized);
      setDraft(normalized);
      setAccess("ready");
    } catch (error) {
      setAccess((current) =>
        current === "signed-out" ? "signed-out" : "error",
      );
      setLoadingError(
        error instanceof Error ? error.message : "Unable to load settings.",
      );
    }
  }, [getToken]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const updateDraft = (changes: Partial<MaintenanceSettings>) => {
    setDraft((current) =>
      current ? { ...current, ...changes } : current,
    );
    setSaveSuccess("");
    setSaveError("");
  };

  const updateSection = (key: SectionKey, value: boolean) => {
    if (!draft) return;

    updateDraft({
      section_settings: {
        ...draft.section_settings,
        [key]: value,
      },
    });
  };

  const saveSettings = async () => {
    if (!draft) return;

    setSaving(true);
    setSaveError("");
    setSaveSuccess("");

    try {
      const token = await getToken();

      const payload = {
        full_maintenance_enabled: draft.full_maintenance_enabled,
        maintenance_title: draft.maintenance_title,
        maintenance_message: draft.maintenance_message,
        section_settings: draft.section_settings,
        schedule_enabled: draft.schedule_enabled,
        scheduled_start: draft.schedule_enabled
          ? toIso(draft.scheduled_start || "")
          : null,
        scheduled_end: draft.schedule_enabled
          ? toIso(draft.scheduled_end || "")
          : null,
      };

      if (
        draft.schedule_enabled &&
        (!payload.scheduled_start || !payload.scheduled_end)
      ) {
        throw new Error("Choose both a schedule start and end time.");
      }

      const response = await fetch("/api/admin/maintenance", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json().catch(() => ({}));

      if (response.status === 401) {
        setAccess("signed-out");
        throw new Error("Your session expired. Please sign in again.");
      }

      if (!response.ok) {
        throw new Error(result.error || "Unable to save maintenance settings.");
      }

      const saved = result.settings as MaintenanceSettings;
      const normalized: MaintenanceSettings = {
        ...saved,
        section_settings: {
          ...DEFAULT_SECTIONS,
          ...(saved.section_settings || {}),
        },
      };

      setSettings(normalized);
      setDraft(normalized);
      setSaveSuccess("Maintenance settings saved successfully.");
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "Unable to save settings.",
      );
    } finally {
      setSaving(false);
    }
  };

  const restoreWebsite = async () => {
    if (!draft) return;

    const restored: MaintenanceSettings = {
      ...draft,
      full_maintenance_enabled: false,
      schedule_enabled: false,
      scheduled_start: null,
      scheduled_end: null,
      section_settings: { ...DEFAULT_SECTIONS },
    };

    setDraft(restored);
    setConfirmRestore(false);

    setSaving(true);
    setSaveError("");
    setSaveSuccess("");

    try {
      const token = await getToken();

      const response = await fetch("/api/admin/maintenance", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          full_maintenance_enabled: false,
          schedule_enabled: false,
          scheduled_start: null,
          scheduled_end: null,
          section_settings: DEFAULT_SECTIONS,
        }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result.error || "Emergency restore failed.");
      }

      const saved = result.settings as MaintenanceSettings;
      const normalized = {
        ...saved,
        section_settings: {
          ...DEFAULT_SECTIONS,
          ...(saved.section_settings || {}),
        },
      };

      setSettings(normalized);
      setDraft(normalized);
      setSaveSuccess("All maintenance controls have been switched off and saved.");
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "Emergency restore failed.",
      );
    } finally {
      setSaving(false);
    }
  };

  const selectedCount = useMemo(
    () =>
      draft
        ? Object.values(draft.section_settings).filter(Boolean).length
        : 0,
    [draft],
  );

  const scheduleStatus = useMemo(() => {
    if (!draft?.schedule_enabled) return "Not scheduled";

    const start = draft.scheduled_start
      ? new Date(draft.scheduled_start).getTime()
      : NaN;
    const end = draft.scheduled_end
      ? new Date(draft.scheduled_end).getTime()
      : NaN;
    const now = Date.now();

    if (!Number.isFinite(start) || !Number.isFinite(end)) {
      return "Schedule incomplete";
    }

    if (now < start) return "Scheduled";
    if (now >= start && now < end) return "Schedule active";

    return "Schedule ended";
  }, [draft]);

  const isDirty = useMemo(
    () =>
      !!draft &&
      !!settings &&
      JSON.stringify(draft) !== JSON.stringify(settings),
    [draft, settings],
  );

  if (access !== "ready" || !draft) {
    return (
      <main className="maintenance-shell">
        <div className="loading-card">
          <div className="brand">PALMYRA<span>.</span></div>
          {access === "loading" ? (
            <>
              <div className="loader" />
              <h1>Loading maintenance centre</h1>
              <p>Checking administrator access and settings.</p>
            </>
          ) : access === "signed-out" ? (
            <>
              <h1>Admin sign-in required</h1>
              <p>Your administrator session is not active.</p>
              <Link href="/login?next=/admin/maintenance" className="primary">
                Sign in to Admin
              </Link>
            </>
          ) : (
            <>
              <h1>Maintenance settings unavailable</h1>
              <p>{loadingError || "Unable to load the settings."}</p>
              <button className="primary" onClick={() => void loadSettings()}>
                Try again
              </button>
            </>
          )}
          <Link href="/admin" className="back-link">← Admin dashboard</Link>
        </div>

        <style jsx>{`
          .maintenance-shell {
            min-height: 100vh;
            display: grid;
            place-items: center;
            padding: 22px;
            background: #08090b;
            color: #fff;
            font-family: Arial, Helvetica, sans-serif;
          }
          .loading-card {
            width: 100%;
            max-width: 460px;
            padding: 36px;
            border: 1px solid #303139;
            border-radius: 18px;
            background: #121318;
            text-align: center;
          }
          .brand {
            margin-bottom: 32px;
            font-size: 28px;
            font-weight: 950;
            letter-spacing: 2px;
          }
          .brand span { color: #ef3038; }
          h1 { font-size: 22px; }
          p { color: #a0a1a8; font-size: 13px; line-height: 1.7; }
          .primary {
            display: inline-flex;
            margin-top: 15px;
            padding: 12px 18px;
            border: 0;
            border-radius: 8px;
            background: #ef3038;
            color: white;
            font-weight: 800;
            text-decoration: none;
            cursor: pointer;
          }
          .back-link {
            display: block;
            margin-top: 28px;
            color: #aaa;
            font-size: 12px;
            text-decoration: none;
          }
          .loader {
            width: 30px;
            height: 30px;
            margin: 0 auto 18px;
            border: 3px solid #34353d;
            border-top-color: #ef3038;
            border-radius: 50%;
            animation: spin .8s linear infinite;
          }
          @keyframes spin { to { transform: rotate(360deg); } }
        `}</style>
      </main>
    );
  }

  return (
    <main className="maintenance-page">
      <style jsx global>{`
        .maintenance-page {
          --red: #ef3038;
          --red2: #ff6872;
          --bg: #08090b;
          --panel: #121318;
          --panel2: #191a20;
          --line: #2c2e36;
          --white: #f5f5f6;
          --muted: #999aa3;
          min-height: 100vh;
          padding: 28px;
          background: var(--bg);
          color: var(--white);
          font-family: Arial, Helvetica, sans-serif;
        }
        .maintenance-page * { box-sizing: border-box; }
        .maintenance-container { max-width: 1380px; margin: 0 auto; }
        .maintenance-topbar {
          display: flex; align-items: center; justify-content: space-between;
          gap: 18px; margin-bottom: 25px;
        }
        .brand { font-size: 27px; font-weight: 950; letter-spacing: 2px; }
        .brand span { color: var(--red); }
        .brand-caption {
          margin-top: 5px; color: #85868e; font-size: 10px;
          letter-spacing: 2px; text-transform: uppercase;
        }
        .top-actions { display: flex; flex-wrap: wrap; gap: 9px; }
        .btn {
          min-height: 40px; display: inline-flex; align-items: center;
          justify-content: center; padding: 10px 14px; border: 1px solid #3a3c44;
          border-radius: 8px; background: #17181d; color: #eee;
          font-size: 11px; font-weight: 800; text-decoration: none; cursor: pointer;
        }
        .btn:hover { border-color: var(--red); }
        .btn:disabled { opacity: .55; cursor: not-allowed; }
        .btn-red { border-color: var(--red); background: var(--red); color: #fff; }
        .hero {
          display: flex; align-items: center; justify-content: space-between;
          gap: 25px; padding: 30px; border: 1px solid #493037;
          border-radius: 17px;
          background: radial-gradient(ellipse at 90% 0%, rgba(239,48,56,.2), transparent 43%),
            linear-gradient(120deg, #1b191f, #101115);
        }
        .eyebrow {
          color: var(--red2); font-size: 10px; font-weight: 900;
          letter-spacing: 2px; text-transform: uppercase;
        }
        .hero h1 {
          margin: 12px 0 9px; font-size: clamp(27px, 4vw, 39px);
          letter-spacing: -1px;
        }
        .hero p { max-width: 720px; margin: 0; color: #a5a6ad; font-size: 13px; line-height: 1.8; }
        .hero-side { min-width: 185px; color: #aaa; font-size: 11px; line-height: 2; text-align: right; }
        .hero-side strong { color: #fff; }
        .status-dot {
          display: inline-block; width: 7px; height: 7px; margin-right: 7px;
          border-radius: 50%; background: #48c98a;
        }
        .notice {
          margin-top: 17px; padding: 13px 15px; border: 1px solid #59452a;
          border-radius: 9px; background: #211b13; color: #e9c68c;
          font-size: 11px; line-height: 1.7;
        }
        .notice strong { color: #ffe1a8; }
        .summary-grid {
          display: grid; grid-template-columns: repeat(3, minmax(0,1fr));
          gap: 13px; margin: 18px 0 25px;
        }
        .summary-card {
          padding: 17px; border: 1px solid var(--line);
          border-radius: 12px; background: var(--panel);
        }
        .summary-label { color: var(--muted); font-size: 10px; font-weight: 800; letter-spacing: 1px; }
        .summary-value { margin-top: 10px; font-size: 23px; font-weight: 900; }
        .summary-sub { margin-top: 5px; color: #85868e; font-size: 10px; }
        .content-grid {
          display: grid; grid-template-columns: minmax(0,1.15fr) minmax(310px,.85fr);
          gap: 15px; align-items: start;
        }
        .panel {
          min-width: 0; padding: 21px; border: 1px solid var(--line);
          border-radius: 14px; background: var(--panel);
        }
        .panel + .panel { margin-top: 15px; }
        .panel-heading {
          display: flex; align-items: flex-start; justify-content: space-between;
          gap: 12px; margin-bottom: 17px;
        }
        .panel-heading h2 { margin: 0; font-size: 17px; }
        .panel-heading p { margin: 6px 0 0; color: var(--muted); font-size: 11px; line-height: 1.6; }
        .mode-card {
          padding: 17px; border: 1px solid #373941; border-radius: 11px;
          background: #18191f;
        }
        .mode-card + .mode-card { margin-top: 12px; }
        .mode-top { display: flex; justify-content: space-between; gap: 15px; }
        .mode-title { font-size: 13px; font-weight: 850; }
        .mode-description { margin-top: 6px; color: #9697a0; font-size: 11px; line-height: 1.7; }
        .mode-card.danger-mode { border-color: #63323a; background: #211519; }
        .mode-card.danger-mode .mode-title { color: #ff8b94; }
        .section-list { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 9px; }
        .section-item {
          display: flex; align-items: center; justify-content: space-between;
          gap: 10px; min-width: 0; padding: 13px;
          border: 1px solid #30323a; border-radius: 9px; background: #18191f;
        }
        .section-info { display: flex; align-items: center; gap: 10px; min-width: 0; }
        .section-icon {
          display: grid; width: 34px; height: 34px; flex: 0 0 34px;
          place-items: center; border: 1px solid #513139;
          border-radius: 9px; background: #28181d; color: #ff8992;
        }
        .section-name { font-size: 11px; font-weight: 800; }
        .section-description { margin-top: 4px; color: #85868e; font-size: 9px; line-height: 1.5; }
        .switch {
          position: relative; width: 42px; height: 24px; flex: 0 0 42px;
          padding: 0; border: 1px solid #555761; border-radius: 20px;
          background: #33353d; cursor: pointer; transition: .2s;
        }
        .switch span {
          position: absolute; top: 3px; left: 3px; width: 16px; height: 16px;
          border-radius: 50%; background: white; transition: .2s;
        }
        .switch-on { border-color: var(--red); background: var(--red); }
        .switch-on span { left: 21px; }
        .switch:disabled { opacity: .45; cursor: not-allowed; }
        .field { display: block; margin-top: 14px; }
        .field label {
          display: block; margin-bottom: 7px; color: #c9c9ce;
          font-size: 10px; font-weight: 800; letter-spacing: .6px;
        }
        .field input, .field textarea {
          width: 100%; padding: 12px; border: 1px solid #393b44;
          border-radius: 8px; outline: none; background: #0d0e12;
          color: #fff; font: inherit; font-size: 12px;
        }
        .field input:focus, .field textarea:focus { border-color: var(--red); }
        .field textarea { min-height: 105px; resize: vertical; line-height: 1.7; }
        .field-help { margin-top: 6px; color: #777982; font-size: 10px; line-height: 1.6; }
        .schedule-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        .schedule-status {
          display: inline-flex; margin-top: 12px; padding: 6px 9px;
          border: 1px solid #42444c; border-radius: 20px;
          color: #d2d2d7; font-size: 10px;
        }
        .preview-box {
          padding: 22px; border: 1px solid #3a3c44; border-radius: 11px;
          background: radial-gradient(ellipse at top, rgba(239,48,56,.18), transparent 60%), #0c0d10;
          text-align: center;
        }
        .preview-logo { font-size: 20px; font-weight: 950; letter-spacing: 2px; }
        .preview-logo span { color: var(--red); }
        .preview-box h3 { margin: 23px 0 9px; font-size: 22px; }
        .preview-box p { color: #aaaab2; font-size: 12px; line-height: 1.8; white-space: pre-wrap; }
        .feedback {
          margin-top: 14px; padding: 11px 13px; border-radius: 8px;
          font-size: 11px; line-height: 1.6;
        }
        .feedback.success { border: 1px solid #286044; background: #10251b; color: #9ae2bb; }
        .feedback.error { border: 1px solid #74313a; background: #2a1418; color: #ffabb2; }
        .action-row { display: flex; flex-wrap: wrap; gap: 9px; margin-top: 17px; }
        .danger-button { border-color: #71343c; color: #ff9aa3; }
        .modal-backdrop {
          position: fixed; z-index: 100; inset: 0; display: grid;
          place-items: center; padding: 18px; background: rgba(0,0,0,.78);
        }
        .modal {
          width: 100%; max-width: 500px; padding: 23px;
          border: 1px solid #444650; border-radius: 14px; background: #15161b;
          box-shadow: 0 25px 90px rgba(0,0,0,.5);
        }
        .modal h2 { margin: 0 0 10px; font-size: 19px; }
        .modal p { color: #a5a6ad; font-size: 12px; line-height: 1.8; }
        .footer {
          display: flex; justify-content: space-between; gap: 12px;
          margin-top: 25px; padding-top: 17px; border-top: 1px solid #292b32;
          color: #777982; font-size: 10px;
        }
        .footer a { color: #c6c7cd; text-decoration: none; }
        @media (max-width: 900px) {
          .content-grid { grid-template-columns: 1fr; }
        }
        @media (max-width: 620px) {
          .maintenance-page { padding: 16px 11px; }
          .maintenance-topbar, .hero, .footer { align-items: flex-start; flex-direction: column; }
          .top-actions { width: 100%; }
          .top-actions .btn { flex: 1; }
          .hero { padding: 22px 17px; }
          .hero-side { text-align: left; }
          .summary-grid { grid-template-columns: 1fr; gap: 8px; }
          .section-list { grid-template-columns: 1fr; }
          .panel { padding: 15px; }
          .schedule-grid { grid-template-columns: 1fr; gap: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .maintenance-page *, .maintenance-page *::before, .maintenance-page *::after {
            animation-duration: .01ms !important;
            transition-duration: .01ms !important;
          }
        }
      `}</style>

      <div className="maintenance-container">
        <header className="maintenance-topbar">
          <div>
            <div className="brand">PALMYRA<span>.</span></div>
            <div className="brand-caption">Website maintenance control</div>
          </div>

          <div className="top-actions">
            <Link href="/admin" className="btn">← Admin dashboard</Link>
            <button className="btn" onClick={() => void loadSettings()}>
              ↻ Refresh
            </button>
            <button
              className="btn btn-red"
              disabled={saving || !isDirty}
              onClick={() => void saveSettings()}
            >
              {saving ? "Saving..." : "Save changes"}
            </button>
          </div>
        </header>

        <section className="hero">
          <div>
            <div className="eyebrow">PALMYRA / WEBSITE CONTROL</div>
            <h1>Maintenance centre</h1>
            <p>
              Manage website availability, planned downtime and temporary
              section closures from one place. Your Admin workspace remains
              separate from public website controls.
            </p>
          </div>
          <div className="hero-side">
            <div><span className="status-dot" />Settings connected</div>
            <div>Last saved: <strong>{formatDate(settings?.updated_at || null)}</strong></div>
            <div>Updated by: <strong>{settings?.updated_by || "—"}</strong></div>
          </div>
        </section>

        <div className="notice">
          <strong>Important:</strong> These settings are saved in Supabase.
          Public-page enforcement is a separate deployment step. Do not turn
          on maintenance for visitors until the Next.js 16 <code>proxy.ts</code>
          enforcement and recovery exclusions have been installed and checked.
        </div>

        <section className="summary-grid">
          <div className="summary-card">
            <div className="summary-label">FULL MAINTENANCE</div>
            <div className="summary-value">
              {draft.full_maintenance_enabled ? "Enabled" : "Disabled"}
            </div>
            <div className="summary-sub">Whole public website control</div>
          </div>
          <div className="summary-card">
            <div className="summary-label">SELECTED SECTIONS</div>
            <div className="summary-value">{selectedCount} / 8</div>
            <div className="summary-sub">Sections marked unavailable</div>
          </div>
          <div className="summary-card">
            <div className="summary-label">SCHEDULE</div>
            <div className="summary-value">{scheduleStatus}</div>
            <div className="summary-sub">Based on your selected local times</div>
          </div>
        </section>

        <div className="content-grid">
          <div>
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>Website availability</h2>
                  <p>Choose how Palmyra should be made unavailable.</p>
                </div>
              </div>

              <div className="mode-card danger-mode">
                <div className="mode-top">
                  <div>
                    <div className="mode-title">Full website maintenance</div>
                    <div className="mode-description">
                      Use for server maintenance, development work or serious
                      website issues. This mode is intended to show a
                      maintenance page across public pages.
                    </div>
                  </div>
                  <Switch
                    checked={draft.full_maintenance_enabled}
                    onChange={(value) =>
                      updateDraft({ full_maintenance_enabled: value })
                    }
                  />
                </div>
              </div>

              <div className="mode-card">
                <div className="mode-top">
                  <div>
                    <div className="mode-title">Selected sections / vacation mode</div>
                    <div className="mode-description">
                      Use when you are away or temporarily closing selected
                      parts of the website. Other sections can remain available.
                    </div>
                  </div>
                  <span className="schedule-status">{selectedCount} selected</span>
                </div>

                <div className="section-list" style={{ marginTop: 15 }}>
                  {SECTION_LIST.map((section) => (
                    <div className="section-item" key={section.key}>
                      <div className="section-info">
                        <span className="section-icon">{section.icon}</span>
                        <div>
                          <div className="section-name">{section.title}</div>
                          <div className="section-description">{section.description}</div>
                        </div>
                      </div>
                      <Switch
                        checked={draft.section_settings[section.key]}
                        onChange={(value) => updateSection(section.key, value)}
                        disabled={draft.full_maintenance_enabled}
                      />
                    </div>
                  ))}
                </div>
                {draft.full_maintenance_enabled && (
                  <div className="field-help">
                    Turn off full maintenance to edit individual section controls.
                  </div>
                )}
              </div>
            </section>

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>Visitor maintenance page</h2>
                  <p>Customize the heading and message visitors will see.</p>
                </div>
                <button className="btn" onClick={() => setPreviewOpen(true)}>
                  Preview page ↗
                </button>
              </div>

              <div className="field">
                <label htmlFor="maintenance-title">PAGE HEADING</label>
                <input
                  id="maintenance-title"
                  maxLength={120}
                  value={draft.maintenance_title || ""}
                  onChange={(event) =>
                    updateDraft({ maintenance_title: event.target.value })
                  }
                  placeholder="We'll be back soon"
                />
              </div>

              <div className="field">
                <label htmlFor="maintenance-message">VISITOR MESSAGE</label>
                <textarea
                  id="maintenance-message"
                  maxLength={1000}
                  value={draft.maintenance_message || ""}
                  onChange={(event) =>
                    updateDraft({ maintenance_message: event.target.value })
                  }
                  placeholder="We are improving the Palmyra experience. Please check back soon."
                />
                <div className="field-help">
                  {(draft.maintenance_message || "").length} / 1000 characters
                </div>
              </div>
            </section>
          </div>

          <div>
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>Maintenance schedule</h2>
                  <p>Set a planned maintenance window.</p>
                </div>
                <Switch
                  checked={draft.schedule_enabled}
                  onChange={(value) =>
                    updateDraft({ schedule_enabled: value })
                  }
                />
              </div>

              <div className="field-help">
                When enabled, the schedule is stored with your settings.
                Automatic activation requires the public enforcement layer
                to evaluate these dates.
              </div>

              <div className="schedule-grid">
                <div className="field">
                  <label htmlFor="schedule-start">START DATE & TIME</label>
                  <input
                    id="schedule-start"
                    type="datetime-local"
                    value={toLocalInput(draft.scheduled_start)}
                    disabled={!draft.schedule_enabled}
                    onChange={(event) =>
                      updateDraft({
                        scheduled_start: event.target.value,
                      })
                    }
                  />
                </div>

                <div className="field">
                  <label htmlFor="schedule-end">END DATE & TIME</label>
                  <input
                    id="schedule-end"
                    type="datetime-local"
                    value={toLocalInput(draft.scheduled_end)}
                    disabled={!draft.schedule_enabled}
                    onChange={(event) =>
                      updateDraft({
                        scheduled_end: event.target.value,
                      })
                    }
                  />
                </div>
              </div>

              <span className="schedule-status">{scheduleStatus}</span>

              {draft.schedule_enabled && (
                <div className="field-help">
                  Start: {formatDate(toIso(draft.scheduled_start || ""))}
                  <br />
                  End: {formatDate(toIso(draft.scheduled_end || ""))}
                </div>
              )}
            </section>

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>Emergency recovery</h2>
                  <p>Restore all public sections to their normal settings.</p>
                </div>
              </div>

              <div className="mode-description">
                This turns off full maintenance, disables the schedule and
                switches all selected-section controls off. It does not delete
                content, products, orders or customer data.
              </div>

              <div className="action-row">
                <button
                  className="btn danger-button"
                  onClick={() => setConfirmRestore(true)}
                  disabled={saving}
                >
                  Restore normal settings
                </button>
              </div>
            </section>

            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>Save controls</h2>
                  <p>Changes are not published until you save.</p>
                </div>
              </div>

              <div className="action-row">
                <button
                  className="btn btn-red"
                  onClick={() => void saveSettings()}
                  disabled={saving || !isDirty}
                >
                  {saving ? "Saving..." : "Save all settings"}
                </button>
                <button
                  className="btn"
                  onClick={() => {
                    setDraft(settings);
                    setSaveError("");
                    setSaveSuccess("");
                  }}
                  disabled={saving || !isDirty}
                >
                  Discard changes
                </button>
              </div>

              {saveSuccess && <div className="feedback success">{saveSuccess}</div>}
              {saveError && <div className="feedback error">{saveError}</div>}
              {isDirty && (
                <div className="field-help">
                  You have unsaved changes.
                </div>
              )}
            </section>
          </div>
        </div>

        <footer className="footer">
          <span>PALMYRA ADMIN · WEBSITE MAINTENANCE</span>
          <Link href="/admin">Return to Admin dashboard ↗</Link>
        </footer>
      </div>

      {previewOpen && (
        <div className="modal-backdrop" onClick={() => setPreviewOpen(false)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <div className="preview-box">
              <div className="preview-logo">PALMYRA<span>.</span></div>
              <h3>{draft.maintenance_title || "We'll be back soon"}</h3>
              <p>
                {draft.maintenance_message ||
                  "We are improving the Palmyra experience. Please check back soon."}
              </p>
            </div>
            <div className="action-row">
              <button className="btn btn-red" onClick={() => setPreviewOpen(false)}>
                Close preview
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmRestore && (
        <div className="modal-backdrop" onClick={() => setConfirmRestore(false)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <h2>Restore normal website settings?</h2>
            <p>
              This will switch off full maintenance, clear the schedule and
              reopen all selected sections in the saved settings. Continue?
            </p>
            <div className="action-row">
              <button
                className="btn btn-red"
                onClick={() => void restoreWebsite()}
                disabled={saving}
              >
                {saving ? "Restoring..." : "Yes, restore"}
              </button>
              <button className="btn" onClick={() => setConfirmRestore(false)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
