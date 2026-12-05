import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const allowedStatuses = [
  "pending",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
] as const;

const ORDER_COLUMNS = [
  "id",
  "order_number",
  "created_at",
  "status",
  "payment_status",
  "subtotal",
  "platform_fee",
  "delivery_fee",
  "total_amount",
  "items",
  "customer_name",
  "phone",
  "email",
  "address",
  "city",
  "state",
  "pincode",
  "country",
  "tracking_id",
  "tracking_link",
].join(", ");

async function authorizeAdmin(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publicKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();

  if (!url || !publicKey || !secretKey || !adminEmail) {
    return {
      client: null,
      response: NextResponse.json(
        { error: "Admin environment variables are not configured." },
        { status: 503 },
      ),
    };
  }

  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer\s+(.+)$/i)?.[1];

  if (!token) {
    return {
      client: null,
      response: NextResponse.json(
        { error: "Please sign in first." },
        { status: 401 },
      ),
    };
  }

  const authClient = createClient(url, publicKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const {
    data: { user },
    error: authError,
  } = await authClient.auth.getUser(token);

  if (authError || !user?.email) {
    return {
      client: null,
      response: NextResponse.json(
        { error: "Your session is invalid. Please sign in again." },
        { status: 401 },
      ),
    };
  }

  if (user.email.toLowerCase() !== adminEmail) {
    return {
      client: null,
      response: NextResponse.json(
        { error: "Administrator access only." },
        { status: 403 },
      ),
    };
  }

  const client = createClient(url, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return { client, response: null };
}

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function cleanOptionalText(value: unknown, maxLength: number) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return undefined;

  const cleaned = value.trim();

  if (cleaned.length > maxLength) return undefined;

  return cleaned || null;
}

function isValidTrackingLink(value: string | null) {
  if (!value) return true;

  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export async function GET(request: NextRequest) {
  try {
    const auth = await authorizeAdmin(request);

    if (auth.response) return auth.response;

    const searchParams = request.nextUrl.searchParams;

    const requestedPage = Number(searchParams.get("page") || "1");
    const requestedLimit = Number(searchParams.get("limit") || "100");

    if (
      !Number.isInteger(requestedPage) ||
      requestedPage < 1 ||
      !Number.isInteger(requestedLimit) ||
      requestedLimit < 1
    ) {
      return errorResponse("Invalid pagination parameters.", 400);
    }

    const page = Math.min(requestedPage, 100000);
    const pageSize = Math.min(requestedLimit, 500);
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data, error, count } = await auth.client!
      .from("orders")
      .select(ORDER_COLUMNS, { count: "exact" })
      .order("created_at", { ascending: false })
      .range(from, to);

    if (error) {
      console.error("Admin order query failed:", error.message);
      return errorResponse("Unable to load orders.", 500);
    }

    const orders = data ?? [];
    const total = count ?? 0;

    return NextResponse.json(
      {
        orders,
        pagination: {
          page,
          pageSize,
          total,
          hasMore: from + orders.length < total,
        },
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      },
    );
  } catch (error) {
    console.error("Admin GET error:", error);
    return errorResponse("An unexpected error occurred.", 500);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await authorizeAdmin(request);

    if (auth.response) return auth.response;

    let body: {
      id?: unknown;
      status?: unknown;
      tracking_id?: unknown;
      tracking_link?: unknown;
    };

    try {
      body = await request.json();
    } catch {
      return errorResponse("Invalid request body.", 400);
    }

    const { id } = body;

    if (
      (typeof id !== "number" && typeof id !== "string") ||
      !String(id).trim()
    ) {
      return errorResponse("Invalid order ID.", 400);
    }

    const hasStatus = body.status !== undefined;
    const hasTrackingId = body.tracking_id !== undefined;
    const hasTrackingLink = body.tracking_link !== undefined;

    if (!hasStatus && !hasTrackingId && !hasTrackingLink) {
      return errorResponse("No order changes were provided.", 400);
    }

    const updates: Record<string, string | null> = {};

    if (hasStatus) {
      if (
        typeof body.status !== "string" ||
        !allowedStatuses.includes(
          body.status as (typeof allowedStatuses)[number],
        )
      ) {
        return errorResponse("Invalid fulfilment status.", 400);
      }

      updates.status = body.status;
    }

    if (hasTrackingId) {
      const trackingId = cleanOptionalText(body.tracking_id, 150);

      if (trackingId === undefined) {
        return errorResponse("Invalid tracking ID.", 400);
      }

      updates.tracking_id = trackingId;
    }

    if (hasTrackingLink) {
      const trackingLink = cleanOptionalText(body.tracking_link, 2048);

      if (trackingLink === undefined) {
        return errorResponse("Invalid tracking link.", 400);
      }

      if (!isValidTrackingLink(trackingLink)) {
        return errorResponse(
          "Tracking link must be a valid HTTP or HTTPS URL.",
          400,
        );
      }

      updates.tracking_link = trackingLink;
    }

    const { data, error } = await auth.client!
      .from("orders")
      .update(updates)
      .eq("id", id)
      .select(
        [
          "id",
          "order_number",
          "status",
          "payment_status",
          "tracking_id",
          "tracking_link",
        ].join(", "),
      )
      .maybeSingle();

    if (error) {
      console.error("Admin order update failed:", error.message);
      return errorResponse("Unable to update the order.", 500);
    }

    if (!data) {
      return errorResponse("Order not found.", 404);
    }

    return NextResponse.json({ order: data });
  } catch (error) {
    console.error("Admin PATCH error:", error);
    return errorResponse("An unexpected error occurred.", 500);
  }
}