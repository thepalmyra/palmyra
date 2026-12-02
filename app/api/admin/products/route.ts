
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const publishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();

type JsonObject = Record<string, unknown>;

function responseError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

async function authorize(request: NextRequest) {
  if (!supabaseUrl || !publishableKey || !secretKey || !adminEmail) {
    throw new Error("Admin API environment configuration is incomplete.");
  }

  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer\s+(.+)$/i)?.[1];

  if (!token) return null;

  const authClient = createClient(supabaseUrl, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data, error } = await authClient.auth.getUser(token);

  if (error || !data.user?.email) return null;

  if (data.user.email.trim().toLowerCase() !== adminEmail) {
    return null;
  }

  return createClient(supabaseUrl, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

async function readBody(request: NextRequest): Promise<JsonObject | null> {
  try {
    const parsed: unknown = await request.json();

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }

    return parsed as JsonObject;
  } catch {
    return null;
  }
}

function serverError(error: unknown) {
  console.error(
    "Admin products API error:",
    error instanceof Error ? error.message : "Unknown error"
  );

  return responseError(
    "The products request could not be completed.",
    500
  );
}

function validPrice(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > 0
  );
}

function validText(value: unknown, maxLength: number): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.trim().length <= maxLength
  );
}

function validImage(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 4000
  );
}

function validBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

function validatePrices(price: unknown, mrp: unknown) {
  if (!validPrice(price)) {
    return "Selling price must be a positive whole number.";
  }

  if (!validPrice(mrp)) {
    return "MRP must be a positive whole number.";
  }

  if (price > mrp) {
    return "Selling price cannot be greater than MRP.";
  }

  return null;
}

// GET: Retrieve products for the Admin dashboard.
export async function GET(request: NextRequest) {
  try {
    const supabase = await authorize(request);

    if (!supabase) {
      return responseError("Administrator access required.", 403);
    }

    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    return NextResponse.json(
      { products: data ?? [] },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    return serverError(error);
  }
}

// POST: Create a new product.
export async function POST(request: NextRequest) {
  try {
    const supabase = await authorize(request);

    if (!supabase) {
      return responseError("Administrator access required.", 403);
    }

    const body = await readBody(request);

    if (!body) {
      return responseError("Invalid JSON request body.", 400);
    }

    const name =
      typeof body.name === "string" ? body.name.trim() : "";

    const category =
      typeof body.category === "string" ? body.category.trim() : "";

    const price = body.price;
    const originalPrice = body.original_price;

    if (!validText(name, 200)) {
      return responseError(
        "Product name is required and must be under 200 characters.",
        400
      );
    }

    if (!validText(category, 100)) {
      return responseError(
        "Product category is required and must be under 100 characters.",
        400
      );
    }

    const priceError = validatePrices(price, originalPrice);

    if (priceError) {
      return responseError(priceError, 400);
    }

    const image =
      body.image === undefined ? "" : body.image;

    if (!validImage(image)) {
      return responseError("Invalid product image value.", 400);
    }

    const isOnSale =
      body.is_on_sale === undefined ? false : body.is_on_sale;

    const isOutOfStock =
      body.is_out_of_stock === undefined
        ? false
        : body.is_out_of_stock;

    const isActive =
      body.is_active === undefined ? true : body.is_active;

    if (!validBoolean(isOnSale)) {
      return responseError("Sale status must be true or false.", 400);
    }

    if (!validBoolean(isOutOfStock)) {
      return responseError(
        "Availability status must be true or false.",
        400
      );
    }

    if (!validBoolean(isActive)) {
      return responseError(
        "Product visibility must be true or false.",
        400
      );
    }

    const newProduct = {
      name,
      category,
      image,
      price,
      original_price: originalPrice,
      is_on_sale: isOnSale,
      is_out_of_stock: isOutOfStock,
      is_active: isActive,
    };

    const { data, error } = await supabase
      .from("products")
      .insert(newProduct)
      .select("*")
      .single();

    if (error) throw error;

    return NextResponse.json(
      {
        message: "Product created successfully.",
        product: data,
      },
      { status: 201 }
    );
  } catch (error) {
    return serverError(error);
  }
}

// PATCH: Update product details, pricing, offers and availability.
export async function PATCH(request: NextRequest) {
  try {
    const supabase = await authorize(request);

    if (!supabase) {
      return responseError("Administrator access required.", 403);
    }

    const body = await readBody(request);

    if (!body) {
      return responseError("Invalid JSON request body.", 400);
    }

    const id = typeof body.id === "string" ? body.id.trim() : "";

    if (!id) {
      return responseError("A product ID is required.", 400);
    }

    const { data: existing, error: existingError } = await supabase
      .from("products")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (existingError) throw existingError;

    if (!existing) {
      return responseError("Product not found.", 404);
    }

    const updates: JsonObject = {};

    if (Object.prototype.hasOwnProperty.call(body, "name")) {
      if (!validText(body.name, 200)) {
        return responseError("Enter a valid product name.", 400);
      }

      updates.name = body.name.trim();
    }

    if (Object.prototype.hasOwnProperty.call(body, "category")) {
      if (!validText(body.category, 100)) {
        return responseError("Enter a valid product category.", 400);
      }

      updates.category = body.category.trim();
    }

    if (Object.prototype.hasOwnProperty.call(body, "image")) {
      if (!validImage(body.image)) {
        return responseError("Invalid product image value.", 400);
      }

      updates.image = body.image;
    }

    const hasPrice = Object.prototype.hasOwnProperty.call(body, "price");
    const hasMrp = Object.prototype.hasOwnProperty.call(
      body,
      "original_price"
    );

    if (hasPrice || hasMrp) {
      const nextPrice = hasPrice ? body.price : Number(existing.price);

      const nextMrp = hasMrp
        ? body.original_price
        : Number(existing.original_price);

      const priceError = validatePrices(nextPrice, nextMrp);

      if (priceError) {
        return responseError(priceError, 400);
      }

      updates.price = nextPrice;
      updates.original_price = nextMrp;
    }

    if (Object.prototype.hasOwnProperty.call(body, "is_on_sale")) {
      if (!validBoolean(body.is_on_sale)) {
        return responseError(
          "Sale status must be true or false.",
          400
        );
      }

      updates.is_on_sale = body.is_on_sale;
    }

    if (Object.prototype.hasOwnProperty.call(body, "is_out_of_stock")) {
      if (!validBoolean(body.is_out_of_stock)) {
        return responseError(
          "Availability status must be true or false.",
          400
        );
      }

      updates.is_out_of_stock = body.is_out_of_stock;
    }

    if (Object.prototype.hasOwnProperty.call(body, "is_active")) {
      if (!validBoolean(body.is_active)) {
        return responseError(
          "Product visibility must be true or false.",
          400
        );
      }

      updates.is_active = body.is_active;
    }

    if (Object.keys(updates).length === 0) {
      return responseError(
        "No supported product changes were provided.",
        400
      );
    }

    updates.updated_at = new Date().toISOString();

    const { data, error } = await supabase
      .from("products")
      .update(updates)
      .eq("id", id)
      .select("*")
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return responseError("Product not found.", 404);
    }

    return NextResponse.json({
      message: "Product updated successfully.",
      product: data,
    });
  } catch (error) {
    return serverError(error);
  }
}

// DELETE: Safely archive a product instead of permanently deleting it.
export async function DELETE(request: NextRequest) {
  try {
    const supabase = await authorize(request);

    if (!supabase) {
      return responseError("Administrator access required.", 403);
    }

    const body = await readBody(request);

    if (!body) {
      return responseError("Invalid JSON request body.", 400);
    }

    const id = typeof body.id === "string" ? body.id.trim() : "";

    if (!id) {
      return responseError("A product ID is required.", 400);
    }

    const { data, error } = await supabase
      .from("products")
      .update({
        is_active: false,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("id, name, is_active")
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return responseError("Product not found.", 404);
    }

    return NextResponse.json({
      message: "Product archived successfully.",
      product: data,
    });
  } catch (error) {
    return serverError(error);
  }
}
