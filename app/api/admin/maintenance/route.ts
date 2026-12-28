
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const publishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();

const SECTION_KEYS = [
  "home",
  "store",
  "watch",
  "web",
  "games",
  "accounts",
  "registration",
  "checkout",
] as const;

type SectionKey = (typeof SECTION_KEYS)[number];

type SectionSettings = Record<SectionKey, boolean>;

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

function responseError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

async function getAdminClient(request: NextRequest) {
  if (!supabaseUrl || !publishableKey || !secretKey || !adminEmail) {
    throw new Error("Maintenance API environment configuration is incomplete.");
  }

  const authorization = request.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : "";

  if (!token) {
    return { error: "Authentication required.", status: 401 as const };
  }

  const authClient = createClient(supabaseUrl, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  const {
    data: { user },
    error,
  } = await authClient.auth.getUser(token);

  if (error || !user) {
    return { error: "Your session is invalid. Please sign in again.", status: 401 as const };
  }

  if ((user.email || "").trim().toLowerCase() !== adminEmail) {
    return { error: "Administrator access only.", status: 403 as const };
  }

  const serviceClient = createClient(supabaseUrl, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return { client: serviceClient, email: user.email || adminEmail };
}

function cleanSections(value: unknown): SectionSettings | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const input = value as Record<string, unknown>;
  const result = { ...DEFAULT_SECTIONS };

  for (const key of SECTION_KEYS) {
    if (typeof input[key] !== "boolean") {
      return null;
    }

    result[key] = input[key] as boolean;
  }

  return result;
}

export async function GET(request: NextRequest) {
  try {
    const auth = await getAdminClient(request);

    if ("error" in auth) {
      return responseError(auth.error, auth.status);
    }

    const { data, error } = await auth.client
      .from("website_maintenance")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (error) {
      return responseError(error.message, 500);
    }

    if (!data) {
      return responseError(
        "Maintenance settings row was not found. Check that website_maintenance contains id 1.",
        404,
      );
    }

    return NextResponse.json({ ok: true, settings: data });
  } catch (error) {
    return responseError(
      error instanceof Error ? error.message : "Unable to load maintenance settings.",
      500,
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await getAdminClient(request);

    if ("error" in auth) {
      return responseError(auth.error, auth.status);
    }

    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return responseError("A valid settings object is required.");
    }

    const update: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
      updated_by: auth.email,
    };

    if ("full_maintenance_enabled" in body) {
      if (typeof body.full_maintenance_enabled !== "boolean") {
        return responseError("Invalid full maintenance setting.");
      }

      update.full_maintenance_enabled = body.full_maintenance_enabled;
    }

    if ("maintenance_title" in body) {
      if (
        typeof body.maintenance_title !== "string" ||
        body.maintenance_title.trim().length < 1 ||
        body.maintenance_title.trim().length > 120
      ) {
        return responseError("The maintenance heading must be 1–120 characters.");
      }

      update.maintenance_title = body.maintenance_title.trim();
    }

    if ("maintenance_message" in body) {
      if (
        typeof body.maintenance_message !== "string" ||
        body.maintenance_message.trim().length < 1 ||
        body.maintenance_message.trim().length > 1000
      ) {
        return responseError("The maintenance message must be 1–1000 characters.");
      }

      update.maintenance_message = body.maintenance_message.trim();
    }

    if ("section_settings" in body) {
      const sections = cleanSections(body.section_settings);

      if (!sections) {
        return responseError("Section settings must contain valid true/false values.");
      }

      update.section_settings = sections;
    }

    if ("schedule_enabled" in body) {
      if (typeof body.schedule_enabled !== "boolean") {
        return responseError("Invalid schedule setting.");
      }

      update.schedule_enabled = body.schedule_enabled;
    }

    
    if ("scheduled_start" in body || "scheduled_end" in body) {
      const start = body.scheduled_start;
      const end = body.scheduled_end;
      const scheduleIsBeingDisabled = body.schedule_enabled === false;

      if (start === null && end === null && scheduleIsBeingDisabled) {
        update.scheduled_start = null;
        update.scheduled_end = null;
      } else {
        if (typeof start !== "string" || typeof end !== "string") {
          return responseError("Choose both schedule dates.");
        }

        const startTime = new Date(start).getTime();
        const endTime = new Date(end).getTime();

        if (
          !Number.isFinite(startTime) ||
          !Number.isFinite(endTime) ||
          startTime >= endTime
        ) {
          return responseError("Choose a valid schedule start and end time.");
        }

        update.scheduled_start = start;
        update.scheduled_end = end;
      }
    }
