
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

function jsonError(message: string, status = 400) {
  return NextResponse.json(
    { success: false, error: message },
    { status },
  );
}

function getEnvironment() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();

  if (!url || !publishableKey || !secretKey || !adminEmail) {
    throw new Error(
      "Required Supabase or Admin environment variables are missing.",
    );
  }

  return { url, publishableKey, secretKey, adminEmail };
}

async function getAdminClient(request: NextRequest) {
  const authorization = request.headers.get("authorization");

  if (!authorization?.startsWith("Bearer ")) {
    return {
      error: jsonError("Authentication required.", 401),
      supabase: null,
      adminEmail: null,
    };
  }

  const token = authorization.slice(7).trim();

  if (!token) {
    return {
      error: jsonError("Authentication token is missing.", 401),
      supabase: null,
      adminEmail: null,
    };
  }

  let env: ReturnType<typeof getEnvironment>;

  try {
    env = getEnvironment();
  } catch (error) {
    return {
      error: jsonError(
        error instanceof Error
          ? error.message
          : "Server configuration error.",
        500,
      ),
      supabase: null,
      adminEmail: null,
    };
  }

  const authClient = createClient(
    env.url,
    env.publishableKey,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );

  const {
    data: { user },
    error: authError,
  } = await authClient.auth.getUser(token);

  if (authError || !user) {
    return {
      error: jsonError("Your session is invalid or expired.", 401),
      supabase: null,
      adminEmail: null,
    };
  }

  const userEmail = user.email?.trim().toLowerCase();

  if (!userEmail || userEmail !== env.adminEmail) {
    return {
      error: jsonError("Administrator access only.", 403),
      supabase: null,
      adminEmail: null,
    };
  }

  const supabase = createClient(
    env.url,
    env.secretKey,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );

  return {
    error: null,
    supabase,
    adminEmail: userEmail,
  };
}

function isValidSections(value: unknown): value is SectionSettings {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const sections = value as Record<string, unknown>;

  return SECTION_KEYS.every(
    (key) => typeof sections[key] === "boolean",
  );
}

function isValidDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    !Number.isNaN(new Date(value).getTime())
  );
}

export async function GET(request: NextRequest) {
  try {
    const auth = await getAdminClient(request);

    if (auth.error || !auth.supabase) {
      return (
        auth.error ??
        jsonError("Administrator authentication failed.", 500)
      );
    }

    const { data, error } = await auth.supabase
      .from("website_maintenance")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (error) {
      return jsonError(error.message, 500);
    }

    if (!data) {
      return jsonError("Maintenance settings were not found.", 404);
    }

    return NextResponse.json({
      success: true,
      settings: data,
    });
  } catch (error) {
    return jsonError(
      error instanceof Error
        ? error.message
        : "Unable to load maintenance settings.",
      500,
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await getAdminClient(request);

    if (auth.error || !auth.supabase || !auth.adminEmail) {
      return (
        auth.error ??
        jsonError("Administrator authentication failed.", 500)
      );
    }

    let body: Record<string, unknown>;

    try {
      body = await request.json();
    } catch {
      return jsonError("Invalid request body.");
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonError("Invalid maintenance settings.");
    }

    const { data: existing, error: readError } = await auth.supabase
      .from("website_maintenance")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (readError) {
      return jsonError(readError.message, 500);
    }

    if (!existing) {
      return jsonError("Maintenance settings were not found.", 404);
    }

    const updates: Record<string, unknown> = {};

    if ("full_maintenance_enabled" in body) {
      if (typeof body.full_maintenance_enabled !== "boolean") {
        return jsonError("Invalid full maintenance setting.");
      }

      updates.full_maintenance_enabled =
        body.full_maintenance_enabled;
    }

    if ("maintenance_title" in body) {
      if (
        typeof body.maintenance_title !== "string" ||
        body.maintenance_title.length > 120
      ) {
        return jsonError(
          "Maintenance title must be 120 characters or fewer.",
        );
      }

      updates.maintenance_title = body.maintenance_title.trim();
    }

    if ("maintenance_message" in body) {
      if (
        typeof body.maintenance_message !== "string" ||
        body.maintenance_message.length > 1000
      ) {
        return jsonError(
          "Maintenance message must be 1000 characters or fewer.",
        );
      }

      updates.maintenance_message = body.maintenance_message.trim();
    }

    if ("section_settings" in body) {
      if (!isValidSections(body.section_settings)) {
        return jsonError("Invalid section settings.");
      }

      updates.section_settings = body.section_settings;
    }

    if ("schedule_enabled" in body) {
      if (typeof body.schedule_enabled !== "boolean") {
        return jsonError("Invalid schedule setting.");
      }

      updates.schedule_enabled = body.schedule_enabled;
    }

    if ("scheduled_start" in body) {
      if (
        body.scheduled_start !== null &&
        !isValidDate(body.scheduled_start)
      ) {
        return jsonError("Invalid scheduled start date.");
      }

      updates.scheduled_start =
        body.scheduled_start === null
          ? null
          : new Date(body.scheduled_start as string).toISOString();
    }

    if ("scheduled_end" in body) {
      if (
        body.scheduled_end !== null &&
        !isValidDate(body.scheduled_end)
      ) {
        return jsonError("Invalid scheduled end date.");
      }

      updates.scheduled_end =
        body.scheduled_end === null
          ? null
          : new Date(body.scheduled_end as string).toISOString();
    }

    const nextScheduleEnabled =
      typeof updates.schedule_enabled === "boolean"
        ? updates.schedule_enabled
        : Boolean(existing.schedule_enabled);

    const nextStart =
      "scheduled_start" in updates
        ? updates.scheduled_start
        : existing.scheduled_start;

    const nextEnd =
      "scheduled_end" in updates
        ? updates.scheduled_end
        : existing.scheduled_end;

    if (nextScheduleEnabled) {
      if (
        typeof nextStart !== "string" ||
        typeof nextEnd !== "string" ||
        !isValidDate(nextStart) ||
        !isValidDate(nextEnd)
      ) {
        return jsonError(
          "Both scheduled start and end dates are required.",
        );
      }

      if (
        new Date(nextStart).getTime() >=
        new Date(nextEnd).getTime()
      ) {
        return jsonError(
          "Scheduled end must be later than scheduled start.",
        );
      }
    }

    if (Object.keys(updates).length === 0) {
      return jsonError("No settings were provided.");
    }

    updates.updated_at = new Date().toISOString();
    updates.updated_by = auth.adminEmail;

    const { data, error } = await auth.supabase
      .from("website_maintenance")
      .update(updates)
      .eq("id", 1)
      .select("*")
      .single();

    if (error) {
      return jsonError(error.message, 500);
    }

    return NextResponse.json({
      success: true,
      settings: data,
      message: "Maintenance settings saved successfully.",
    });
  } catch (error) {
    return jsonError(
      error instanceof Error
        ? error.message
        : "Unable to save maintenance settings.",
      500,
    );
  }
}
