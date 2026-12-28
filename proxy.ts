
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

type MaintenanceSettings = {
  full_maintenance_enabled: boolean;
  schedule_enabled: boolean;
  scheduled_start: string | null;
  scheduled_end: string | null;
  section_settings: Record<string, boolean> | null;
};

function isWithinSchedule(settings: MaintenanceSettings): boolean {
  if (
    !settings.schedule_enabled ||
    !settings.scheduled_start ||
    !settings.scheduled_end
  ) {
    return false;
  }

  const now = Date.now();
  const start = new Date(settings.scheduled_start).getTime();
  const end = new Date(settings.scheduled_end).getTime();

  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return false;
  }

  return now >= start && now < end;
}

function getDisabledSection(pathname: string, sections: Record<string, boolean>) {
  const routes: Record<string, string[]> = {
    home: ["/"],
    store: ["/store"],
    watch: ["/watch"],
    web: ["/web"],
    games: ["/games"],
    accounts: ["/account", "/accounts", "/profile", "/my-account"],
    registration: ["/register", "/registration", "/signup"],
    checkout: ["/checkout"],
  };

  for (const [section, paths] of Object.entries(routes)) {
    if (!sections[section]) continue;

    const matches = paths.some(
      (path) =>
        pathname === path ||
        (path !== "/" && pathname.startsWith(`${path}/`))
    );

    if (matches) return section;
  }

  return null;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Keep Admin, login and the maintenance page accessible.
  if (
    pathname === "/maintenance" ||
    pathname.startsWith("/maintenance/") ||
    pathname === "/login" ||
    pathname.startsWith("/login/") ||
    pathname === "/admin" ||
    pathname.startsWith("/admin/")
  ) {
    return NextResponse.next();
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();

  // Fail open if configuration is missing.
  if (!supabaseUrl || !secretKey) {
    return NextResponse.next();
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
      .select(
        "full_maintenance_enabled, schedule_enabled, scheduled_start, scheduled_end, section_settings"
      )
      .eq("id", 1)
      .maybeSingle();

    // Do not take the website offline because of a database error.
    if (error || !data) {
      return NextResponse.next();
    }

    const settings = data as MaintenanceSettings;

    const fullMaintenance =
      settings.full_maintenance_enabled ||
      isWithinSchedule(settings);

    if (fullMaintenance) {
      return NextResponse.redirect(
        new URL("/maintenance", request.url)
      );
    }

    const disabledSection = getDisabledSection(
      pathname,
      settings.section_settings ?? {}
    );

    if (disabledSection) {
      return NextResponse.redirect(
        new URL("/maintenance", request.url)
      );
    }

    return NextResponse.next();
  } catch {
    // Fail open to protect normal website access.
    return NextResponse.next();
  }
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)",
  ],
};
