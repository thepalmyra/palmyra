
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const publishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();

const STORAGE_BUCKET = "products";
const MAX_IMAGE_SIZE = 50 * 1024 * 1024;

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

function validStock(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

function validText(value: unknown, maxLength: number): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.trim().length <= maxLength
  );
}

function validDescription(value: unknown): value is string {
  return typeof value === "string" && value.length <= 10000;
}

function validImage(value: unknown): value is string {
  return typeof value === "string" && value.length <= 4000;
}

function validBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

function validStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= 100 &&
    value.every(
      (item) =>
        typeof item === "string" &&
        item.trim().length > 0 &&
        item.length <= 200
    )
  );
}

function validColorImages(value: unknown): value is Record<string, string> {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return false;
  }

  const entries = Object.entries(value);

  return (
    entries.length <= 100 &&
    entries.every(
      ([color, image]) =>
        color.trim().length > 0 &&
        color.length <= 100 &&
        validImage(image)
    )
  );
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

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function safeFileName(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(-100);
}

function allowedImageType(type: string) {
  return [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/avif",
  ].includes(type);
}

// GET: Retrieve all products for Admin, including hidden products.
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

// POST: Upload images OR create a new product.
export async function POST(request: NextRequest) {
  try {
    const supabase = await authorize(request);

    if (!supabase) {
      return responseError("Administrator access required.", 403);
    }

    const contentType = request.headers.get("content-type") ?? "";

    // Image upload using multipart/form-data.
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const files = formData.getAll("files");

      if (files.length === 0) {
        return responseError("Select at least one image to upload.", 400);
      }

      if (files.length > 30) {
        return responseError("You can upload up to 30 images at a time.", 400);
      }

      const uploaded: string[] = [];

      for (const entry of files) {
        if (!(entry instanceof File)) {
          return responseError("Invalid image upload.", 400);
        }

        if (!allowedImageType(entry.type)) {
          return responseError(
            "Only JPG, PNG, WebP, GIF and AVIF images are supported.",
            400
          );
        }

        if (entry.size <= 0 || entry.size > MAX_IMAGE_SIZE) {
          return responseError(
            "Each image must be smaller than or equal to 50 MB.",
            400
          );
        }

        const originalName = safeFileName(entry.name || "product-image");
        const extension = originalName.includes(".")
          ? originalName.split(".").pop()
          : "jpg";

        const filePath = `${Date.now()}-${randomUUID()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from(STORAGE_BUCKET)
          .upload(filePath, entry, {
            contentType: entry.type,
            upsert: false,
          });

        if (uploadError) throw uploadError;

        const { data: publicData } = supabase.storage
          .from(STORAGE_BUCKET)
          .getPublicUrl(filePath);

        uploaded.push(publicData.publicUrl);
      }

      return NextResponse.json({
        message: "Images uploaded successfully.",
        images: uploaded,
      });
    }

    // Product creation using JSON.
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
      return responseError("Enter a valid product name.", 400);
    }

    if (!validText(category, 100)) {
      return responseError("Enter a valid product category.", 400);
    }

    const priceError = validatePrices(price, originalPrice);

    if (priceError) {
      return responseError(priceError, 400);
    }

    const description =
      body.description === undefined ? "" : body.description;

    const image = body.image === undefined ? "" : body.image;
    const images = body.images === undefined ? [] : body.images;
    const sizes = body.sizes === undefined ? [] : body.sizes;
    const colors = body.colors === undefined ? [] : body.colors;
    const colorImages =
      body.color_images === undefined ? {} : body.color_images;

    const stock = body.stock === undefined ? 0 : body.stock;
    const isOnSale =
      body.is_on_sale === undefined ? false : body.is_on_sale;
    const isOutOfStock =
      body.is_out_of_stock === undefined ? false : body.is_out_of_stock;
    const isActive =
      body.is_active === undefined ? true : body.is_active;

    if (!validDescription(description)) {
      return responseError("Invalid product description.", 400);
    }

    if (!validImage(image)) {
      return responseError("Invalid main product image.", 400);
    }

    if (!validStringArray(images)) {
      return responseError("Product gallery must be an array of image URLs.", 400);
    }

    if (!validStringArray(sizes)) {
      return responseError("Product sizes must be a list of text values.", 400);
    }

    if (!validStringArray(colors)) {
      return responseError("Product colours must be a list of text values.", 400);
    }

    if (!validColorImages(colorImages)) {
      return responseError("Invalid colour-specific images.", 400);
    }

    if (!validStock(stock)) {
      return responseError("Stock must be a non-negative whole number.", 400);
    }

    if (
      !validBoolean(isOnSale) ||
      !validBoolean(isOutOfStock) ||
      !validBoolean(isActive)
    ) {
      return responseError("Invalid product status value.", 400);
    }

    const baseId = slugify(name) || "product";
    const id = `${baseId}-${randomUUID().slice(0, 8)}`;

    const newProduct = {
      id,
      name,
      category,
      description,
      image,
      images,
      sizes,
      colors,
      color_images: colorImages,
      price,
      original_price: originalPrice,
      stock,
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

// PATCH: Update an existing product without changing its ID.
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

    const textFields = [
      ["name", 200, "Product name"],
      ["category", 100, "Product category"],
    ] as const;

    for (const [field, maxLength, label] of textFields) {
      if (Object.prototype.hasOwnProperty.call(body, field)) {
        if (!validText(body[field], maxLength)) {
          return responseError(`Enter a valid ${label.toLowerCase()}.`, 400);
        }

        updates[field] = (body[field] as string).trim();
      }
    }

    if (Object.prototype.hasOwnProperty.call(body, "description")) {
      if (!validDescription(body.description)) {
        return responseError("Invalid product description.", 400);
      }

      updates.description = body.description;
    }

    if (Object.prototype.hasOwnProperty.call(body, "image")) {
      if (!validImage(body.image)) {
        return responseError("Invalid main product image.", 400);
      }

      updates.image = body.image;
    }

    const jsonFields = [
      ["images", validStringArray, "Product gallery"],
      ["sizes", validStringArray, "Product sizes"],
      ["colors", validStringArray, "Product colours"],
      ["color_images", validColorImages, "Colour-specific images"],
    ] as const;

    for (const [field, validator, label] of jsonFields) {
      if (Object.prototype.hasOwnProperty.call(body, field)) {
        if (!validator(body[field])) {
          return responseError(`Invalid ${label.toLowerCase()}.`, 400);
        }

        updates[field] = body[field];
      }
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

    if (Object.prototype.hasOwnProperty.call(body, "stock")) {
      if (!validStock(body.stock)) {
        return responseError("Stock must be a non-negative whole number.", 400);
      }

      updates.stock = body.stock;
    }

    const booleanFields = [
      "is_on_sale",
      "is_out_of_stock",
      "is_active",
    ] as const;

    for (const field of booleanFields) {
      if (Object.prototype.hasOwnProperty.call(body, field)) {
        if (!validBoolean(body[field])) {
          return responseError(`Invalid ${field} value.`, 400);
        }

        updates[field] = body[field];
      }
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

// DELETE: Soft archive. Never permanently deletes a product.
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
