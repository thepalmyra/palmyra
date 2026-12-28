
import { createClient } from "@supabase/supabase-js";
import type { CSSProperties } from "react";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type MaintenanceSettings = {
  maintenance_title: string | null;
  maintenance_message: string | null;
};

const styles: Record<string, CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "#080808",
    color: "#ffffff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "32px 20px",
    fontFamily: "Arial, Helvetica, sans-serif",
    textAlign: "center",
  },
  content: {
    width: "100%",
    maxWidth: "720px",
    margin: "0 auto",
  },
  logo: {
    fontSize: "30px",
    fontWeight: 900,
    letterSpacing: "7px",
    marginBottom: "55px",
  },
  accent: {
    color: "#ed1c24",
  },
  line: {
    width: "54px",
    height: "4px",
    background: "#ed1c24",
    margin: "0 auto 30px",
    borderRadius: "5px",
  },
  heading: {
    fontSize: "clamp(34px, 7vw, 58px)",
    lineHeight: 1.08,
    fontWeight: 900,
    letterSpacing: "-1.8px",
    margin: "0 0 22px",
    textTransform: "uppercase",
  },
  message: {
    color: "#b8b8b8",
    fontSize: "16px",
    lineHeight: 1.8,
    maxWidth: "560px",
    margin: "0 auto",
    whiteSpace: "pre-wrap",
  },
  status: {
    display: "inline-flex",
    alignItems: "center",
    gap: "9px",
    marginTop: "38px",
    padding: "11px 17px",
    border: "1px solid #333333",
    borderRadius: "30px",
    color: "#dddddd",
    fontSize: "11px",
    fontWeight: 700,
    letterSpacing: "2px",
  },
  dot: {
    width: "8px",
    height: "8px",
    borderRadius: "50%",
    background: "#ed1c24",
    display: "inline-block",
  },
  footer: {
    marginTop: "75px",
    color: "#666666",
    fontSize: "11px",
    letterSpacing: "1.5px",
  },
};

async function getMaintenanceSettings(): Promise<MaintenanceSettings | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();

  if (!supabaseUrl || !secretKey) {
    return null;
  }

  try {
    const supabase = createClient(supabaseUrl, secretKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const { data, error } = await supabase
      .from("website_maintenance")
      .select("maintenance_title, maintenance_message")
      .eq("id", 1)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    return data as MaintenanceSettings;
  } catch {
    return null;
  }
}

export default async function MaintenancePage() {
  const settings = await getMaintenanceSettings();

  const title =
    settings?.maintenance_title?.trim() || "We'll Be Back Soon";

  const message =
    settings?.maintenance_message?.trim() ||
    "Palmyra is currently undergoing scheduled maintenance. We're working to improve your experience. Please check back soon.";

  return (
    <main style={styles.page}>
      <div style={styles.content}>
        <div style={styles.logo}>
          PALMYRA<span style={styles.accent}>.</span>
        </div>

        <div style={styles.line} />

        <h1 style={styles.heading}>{title}</h1>

        <p style={styles.message}>{message}</p>

        <div style={styles.status}>
          <span style={styles.dot} />
          TEMPORARILY UNAVAILABLE
        </div>

        <footer style={styles.footer}>
          © {new Date().getFullYear()} PALMYRA. ALL RIGHTS RESERVED.
        </footer>
      </div>
    </main>
  );
}
