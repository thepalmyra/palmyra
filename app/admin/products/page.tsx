
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Product = {
  id: string;
  name: string;
  price: number;
  original_price: number | null;
  category: string;
  description: string;
  image: string;
  images: string[];
  sizes: string[];
  colors: string[];
  color_images: Record<string, string>;
  stock: number;
  is_active: boolean;
  is_on_sale: boolean;
  is_out_of_stock: boolean;
  created_at?: string;
};

type ProductForm = {
  name: string;
  category: string;
  description: string;
  price: string;
  original_price: string;
  image: string;
  images: string[];
  sizesText: string;
  colorsText: string;
  colorImagesText: string;
  stock: string;
  is_active: boolean;
  is_on_sale: boolean;
  is_out_of_stock: boolean;
};

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);

function discountPercentage(mrp: number, price: number) {
  if (!mrp || mrp <= 0 || price < 0 || price > mrp) return 0;
  return Math.round(((mrp - price) / mrp) * 100);
}

function normaliseProduct(item: Record<string, unknown>): Product {
  return {
    id: String(item.id ?? ""),
    name: String(item.name ?? ""),
    price: Number(item.price ?? 0),
    original_price:
      item.original_price == null ? null : Number(item.original_price),
    category: String(item.category ?? ""),
    description: String(item.description ?? ""),
    image: String(item.image ?? ""),
    images: Array.isArray(item.images)
      ? item.images.filter((v): v is string => typeof v === "string")
      : [],
    sizes: Array.isArray(item.sizes)
      ? item.sizes.filter((v): v is string => typeof v === "string")
      : [],
    colors: Array.isArray(item.colors)
      ? item.colors.filter((v): v is string => typeof v === "string")
      : [],
    color_images:
      item.color_images &&
      typeof item.color_images === "object" &&
      !Array.isArray(item.color_images)
        ? (item.color_images as Record<string, string>)
        : {},
    stock: Number(item.stock ?? 0),
    is_active: item.is_active !== false,
    is_on_sale: item.is_on_sale === true,
    is_out_of_stock: item.is_out_of_stock === true,
    created_at: typeof item.created_at === "string" ? item.created_at : "",
  };
}

function emptyForm(): ProductForm {
  return {
    name: "",
    category: "Accessories",
    description: "",
    price: "",
    original_price: "",
    image: "",
    images: [],
    sizesText: "",
    colorsText: "",
    colorImagesText: "",
    stock: "0",
    is_active: true,
    is_on_sale: false,
    is_out_of_stock: false,
  };
}

function productToForm(product: Product): ProductForm {
  return {
    name: product.name,
    category: product.category,
    description: product.description,
    price: String(product.price),
    original_price: String(product.original_price ?? ""),
    image: product.image,
    images: product.images.length
      ? product.images
      : product.image
        ? [product.image]
        : [],
    sizesText: product.sizes.join(", "),
    colorsText: product.colors.join(", "),
    colorImagesText: Object.entries(product.color_images)
      .map(([color, url]) => `${color} = ${url}`)
      .join("\n"),
    stock: String(product.stock),
    is_active: product.is_active,
    is_on_sale: product.is_on_sale,
    is_out_of_stock: product.is_out_of_stock,
  };
}

function splitList(value: string) {
  return Array.from(
    new Set(
      value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    )
  );
}

function parseColorImages(value: string): Record<string, string> {
  const result: Record<string, string> = {};

  for (const line of value.split("\n")) {
    const separator = line.indexOf("=");

    if (separator < 1) continue;

    const color = line.slice(0, separator).trim();
    const url = line.slice(separator + 1).trim();

    if (color && url) result[color] = url;
  }

  return result;
}

export default function AdminProductsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [savingArchiveId, setSavingArchiveId] = useState<string | null>(null);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [signedOut, setSignedOut] = useState(false);
  const [forbidden, setForbidden] = useState(false);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showArchived, setShowArchived] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductForm>(emptyForm());
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

  const getAccessToken = useCallback(async () => {
    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError || !session?.access_token) {
      setSignedOut(true);
      throw new Error("Your session has expired. Please sign in again.");
    }

    return session.access_token;
  }, [supabase]);

  const handleAuthResponse = useCallback((status: number) => {
    if (status === 401) {
      setSignedOut(true);
      return true;
    }

    if (status === 403) {
      setForbidden(true);
      return true;
    }

    return false;
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError("");
    setNotice("");

    try {
      const token = await getAccessToken();

      const response = await fetch("/api/admin/products", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });

      const result = await response.json().catch(() => ({}));

      if (handleAuthResponse(response.status)) return;

      if (!response.ok) {
        throw new Error(result.error || "Unable to load products.");
      }

      if (!Array.isArray(result.products)) {
        throw new Error("Unexpected products API response.");
      }

      setProducts(
        result.products.map((item: Record<string, unknown>) =>
          normaliseProduct(item)
        )
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load products."
      );
    } finally {
      setLoading(false);
    }
  }, [getAccessToken, handleAuthResponse]);

  useEffect(() => {
    void loadProducts();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        setSignedOut(true);
        setProducts([]);
      } else if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        void loadProducts();
      }
    });

    return () => subscription.unsubscribe();
  }, [loadProducts, supabase]);

  const categories = useMemo(
    () =>
      Array.from(
        new Set(products.map((p) => p.category).filter(Boolean))
      ).sort((a, b) => a.localeCompare(b)),
    [products]
  );

  const activeProducts = products.filter((p) => p.is_active);
  const archivedProducts = products.filter((p) => !p.is_active);

  const saleCount = activeProducts.filter(
    (p) => p.is_on_sale && !p.is_out_of_stock
  ).length;

  const outOfStockCount = activeProducts.filter(
    (p) => p.is_out_of_stock
  ).length;

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();

    return products.filter((product) => {
      if (!showArchived && !product.is_active) return false;
      if (showArchived && product.is_active) return false;

      const matchesSearch =
        !term ||
        product.name.toLowerCase().includes(term) ||
        product.category.toLowerCase().includes(term) ||
        product.id.toLowerCase().includes(term);

      const matchesCategory =
        categoryFilter === "all" ||
        product.category === categoryFilter;

      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "sale" && product.is_on_sale) ||
        (statusFilter === "out" && product.is_out_of_stock) ||
        (statusFilter === "available" &&
          !product.is_out_of_stock &&
          product.is_active);

      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [products, search, categoryFilter, statusFilter, showArchived]);

  function updateForm(changes: Partial<ProductForm>) {
    setForm((current) => ({ ...current, ...changes }));
    setError("");
    setNotice("");
  }

  function openNewProduct() {
    setEditingProduct(null);
    setForm(emptyForm());
    setSelectedFiles([]);
    setError("");
    setNotice("");
    setEditorOpen(true);
  }

  function openEditProduct(product: Product) {
    setEditingProduct(product);
    setForm(productToForm(product));
    setSelectedFiles([]);
    setError("");
    setNotice("");
    setEditorOpen(true);
  }

  function closeEditor() {
    if (saving || uploading) return;
    setEditorOpen(false);
    setEditingProduct(null);
    setSelectedFiles([]);
  }

  function handleFileSelection(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);

    if (files.length === 0) return;

    if (files.some((file) => !file.type.startsWith("image/"))) {
      setError("Please select image files only.");
      event.target.value = "";
      return;
    }

    if (files.some((file) => file.size > 4 * 1024 * 1024)) {
      setError("Each image must be no larger than 4 MB.");
      event.target.value = "";
      return;
    }

    setSelectedFiles((current) => [...current, ...files].slice(0, 30));
    setError("");
    event.target.value = "";
  }

  function removeSelectedFile(index: number) {
    setSelectedFiles((current) =>
      current.filter((_, fileIndex) => fileIndex !== index)
    );
  }

  function removeGalleryImage(url: string) {
    const nextImages = form.images.filter((image) => image !== url);

    updateForm({
      images: nextImages,
      image: form.image === url ? nextImages[0] ?? "" : form.image,
    });
  }

  async function uploadSelectedImages(token: string): Promise<string[]> {
    if (selectedFiles.length === 0) return [];

    const formData = new FormData();
    selectedFiles.forEach((file) => formData.append("files", file));

    setUploading(true);

    try {
      const response = await fetch("/api/admin/products", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const result = await response.json().catch(() => ({}));

      if (handleAuthResponse(response.status)) {
        throw new Error("Administrator authentication is required.");
      }

      if (!response.ok) {
        throw new Error(result.error || "Image upload failed.");
      }

      if (!Array.isArray(result.images)) {
        throw new Error("The image upload response was invalid.");
      }

      return result.images.filter(
        (url: unknown): url is string => typeof url === "string"
      );
    } finally {
      setUploading(false);
    }
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const name = form.name.trim();
    const category = form.category.trim();
    const price = Number(form.price);
    const originalPrice = Number(form.original_price);
    const stock = Number(form.stock);

    if (!name || !category) {
      setError("Enter a product name and category.");
      return;
    }

    if (
      !Number.isSafeInteger(price) ||
      price <= 0 ||
      !Number.isSafeInteger(originalPrice) ||
      originalPrice <= 0
    ) {
      setError("Enter valid whole-number MRP and selling prices.");
      return;
    }

    if (price > originalPrice) {
      setError("Selling price cannot be greater than MRP.");
      return;
    }

    if (!Number.isSafeInteger(stock) || stock < 0) {
      setError("Stock must be a whole number of zero or more.");
      return;
    }

    const sizes = splitList(form.sizesText);
    const colors = splitList(form.colorsText);
    const colorImages = parseColorImages(form.colorImagesText);

    if (
      form.colorImagesText.trim() &&
      Object.keys(colorImages).length === 0
    ) {
      setError("Enter colour images as: Colour = image URL.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const token = await getAccessToken();

      const uploadedUrls = await uploadSelectedImages(token);

      const allImages = Array.from(
        new Set([...form.images, ...uploadedUrls])
      );

      const mainImage = form.image || allImages[0] || "";

      if (!mainImage) {
        throw new Error("Upload or add a main product image.");
      }

      if (allImages.length === 0) {
        allImages.push(mainImage);
      }

      const payload = {
        name,
        category,
        description: form.description,
        price,
        original_price: originalPrice,
        image: mainImage,
        images: allImages,
        sizes,
        colors,
        color_images: colorImages,
        stock,
        is_active: form.is_active,
        is_on_sale: form.is_on_sale,
        is_out_of_stock: form.is_out_of_stock,
      };

      const isEditing = Boolean(editingProduct);

      const response = await fetch("/api/admin/products", {
        method: isEditing ? "PATCH" : "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          isEditing
            ? { id: editingProduct!.id, ...payload }
            : payload
        ),
        cache: "no-store",
      });

      const result = await response.json().catch(() => ({}));

      if (handleAuthResponse(response.status)) {
        throw new Error("Administrator authentication is required.");
      }

      if (!response.ok) {
        throw new Error(
          result.error ||
            (isEditing
              ? "Unable to update product."
              : "Unable to create product.")
        );
      }

      if (!result.product) {
        throw new Error("The server did not return the saved product.");
      }

      const saved = normaliseProduct(result.product);

      setProducts((current) => {
        if (isEditing) {
          return current.map((item) =>
            item.id === saved.id ? saved : item
          );
        }

        return [saved, ...current];
      });

      setNotice(
        isEditing
          ? `${saved.name} updated successfully.`
          : `${saved.name} created successfully.`
      );

      setEditorOpen(false);
      setEditingProduct(null);
      setSelectedFiles([]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save product."
      );
    } finally {
      setSaving(false);
      setUploading(false);
    }
  }

  async function archiveProduct(product: Product) {
    const confirmed = window.confirm(
      `Archive "${product.name}"? It will no longer be shown as an active product.`
    );

    if (!confirmed) return;

    setSavingArchiveId(product.id);
    setError("");
    setNotice("");

    try {
      const token = await getAccessToken();

      const response = await fetch("/api/admin/products", {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id: product.id }),
      });

      const result = await response.json().catch(() => ({}));

      if (handleAuthResponse(response.status)) return;

      if (!response.ok) {
        throw new Error(result.error || "Unable to archive product.");
      }

      setProducts((current) =>
        current.map((item) =>
          item.id === product.id
            ? { ...item, is_active: false }
            : item
        )
      );

      setNotice(`${product.name} archived successfully.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to archive product."
      );
    } finally {
      setSavingArchiveId(null);
    }
  }

  async function restoreProduct(product: Product) {
    setSavingArchiveId(product.id);
    setError("");
    setNotice("");

    try {
      const token = await getAccessToken();

      const response = await fetch("/api/admin/products", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: product.id,
          is_active: true,
        }),
      });

      const result = await response.json().catch(() => ({}));

      if (handleAuthResponse(response.status)) return;

      if (!response.ok) {
        throw new Error(result.error || "Unable to restore product.");
      }

      setProducts((current) =>
        current.map((item) =>
          item.id === product.id
            ? { ...item, is_active: true }
            : item
        )
      );

      setNotice(`${product.name} restored successfully.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to restore product."
      );
    } finally {
      setSavingArchiveId(null);
    }
  }

  if (signedOut || forbidden) {
    return (
      <main className="products-page">
        <section className="access-card">
          <div className="access-icon">P</div>
          <p className="eyebrow">PALMYRA ADMIN</p>
          <h1>
            {signedOut ? "Sign-in required" : "Administrator access only"}
          </h1>
          <p className="muted">
            {signedOut
              ? "Sign in with your administrator account to manage products."
              : "Your account is not authorized to manage products."}
          </p>
          <Link href="/login?next=/admin/products" className="primary-button">
            Sign in
          </Link>
          <Link href="/admin" className="back-link">
            Return to Admin
          </Link>
        </section>
        <style jsx>{styles}</style>
      </main>
    );
  }

  return (
    <main className="products-page">
      <div className="page-inner">
        <header className="page-header">
          <div>
            <div className="breadcrumb">
              ADMIN <span>/</span> PRODUCTS
            </div>
            <h1>Products</h1>
            <p className="subtitle">
              Manage your product catalogue, prices, images and availability.
            </p>
          </div>

          <div className="header-actions">
            <Link href="/admin" className="secondary-button">
              Admin Dashboard
            </Link>
            <Link href="/" className="secondary-button">
              View Store ↗
            </Link>
            <button
              type="button"
              className="refresh-button"
              onClick={() => void loadProducts()}
              disabled={loading}
            >
              {loading ? "Loading..." : "↻ Refresh"}
            </button>
          </div>
        </header>

        <section className="summary-grid">
          <div className="summary-card">
            <span>Active products</span>
            <strong>{loading ? "—" : activeProducts.length}</strong>
          </div>
          <div className="summary-card">
            <span>On Sale</span>
            <strong>{loading ? "—" : saleCount}</strong>
          </div>
          <div className="summary-card">
            <span>Out of Stock</span>
            <strong>{loading ? "—" : outOfStockCount}</strong>
          </div>
          <div className="summary-card">
            <span>Archived</span>
            <strong>{loading ? "—" : archivedProducts.length}</strong>
          </div>
        </section>

        {error && (
          <div className="feedback error" role="alert">
            {error}
          </div>
        )}

        {notice && (
          <div className="feedback success" role="status">
            ✓ {notice}
          </div>
        )}

        <section className="catalogue">
          <div className="catalogue-heading">
            <div>
              <h2>Product catalogue</h2>
              <p>
                Add products or update existing product information.
              </p>
            </div>

            <button
              type="button"
              className="primary-button"
              onClick={openNewProduct}
            >
              + Add Product
            </button>
          </div>

          <div className="view-tabs">
            <button
              type="button"
              className={!showArchived ? "view-tab active" : "view-tab"}
              onClick={() => setShowArchived(false)}
            >
              Active products ({activeProducts.length})
            </button>
            <button
              type="button"
              className={showArchived ? "view-tab active" : "view-tab"}
              onClick={() => setShowArchived(true)}
            >
              Archived ({archivedProducts.length})
            </button>
          </div>

          <div className="filters">
            <input
              type="search"
              className="search-input"
              placeholder="Search name, category or product ID..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            <select
              className="category-select"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              aria-label="Filter by category"
            >
              <option value="all">All categories</option>
              {categories.map((category) => (
                <option value={category} key={category}>
                  {category}
                </option>
              ))}
            </select>

            {!showArchived && (
              <select
                className="category-select"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                aria-label="Filter by availability"
              >
                <option value="all">All statuses</option>
                <option value="sale">On Sale</option>
                <option value="out">Out of Stock</option>
                <option value="available">Available</option>
              </select>
            )}
          </div>

          {loading ? (
            <div className="empty-state">
              <div className="loader" />
              <strong>Loading products...</strong>
              <span>Please wait while your catalogue loads.</span>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="empty-state">
              <strong>No products found</strong>
              <span>
                {showArchived
                  ? "There are no archived products matching your search."
                  : "Add a product or change your search filters."}
              </span>
              {!showArchived && (
                <button
                  type="button"
                  className="primary-button"
                  onClick={openNewProduct}
                >
                  Add your first product
                </button>
              )}
            </div>
          ) : (
            <div className="product-list">
              {filteredProducts.map((product) => (
                <article className="product-card" key={product.id}>
                  <div className="product-top">
                    <div className="product-image">
                      {product.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={product.image} alt={product.name} />
                      ) : (
                        <span>P</span>
                      )}
                    </div>

                    <div className="product-info">
                      <span className="category-label">
                        {product.category}
                      </span>
                      <h3>{product.name}</h3>
                      <span className="product-id">ID: {product.id}</span>

                      <div className="badges">
                        {!product.is_active ? (
                          <span className="badge archived">Archived</span>
                        ) : product.is_out_of_stock ? (
                          <span className="badge unavailable">
                            Out of Stock
                          </span>
                        ) : product.is_on_sale ? (
                          <span className="badge sale">On Sale</span>
                        ) : (
                          <span className="badge neutral">Active</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="product-prices">
                    <div>
                      <span>MRP</span>
                      <strong>
                        {product.original_price == null
                          ? "Not set"
                          : money(product.original_price)}
                      </strong>
                    </div>
                    <div>
                      <span>Selling price</span>
                      <strong className="selling-price">
                        {money(product.price)}
                      </strong>
                    </div>
                    <div>
                      <span>Discount</span>
                      <strong>
                        {product.original_price
                          ? `${discountPercentage(
                              product.original_price,
                              product.price
                            )}%`
                          : "—"}
                      </strong>
                    </div>
                  </div>

                  <div className="product-meta">
                    <span>{product.images.length} gallery images</span>
                    <span>{product.sizes.length} sizes</span>
                    <span>{product.colors.length} colours</span>
                    <span>Stock: {product.stock}</span>
                  </div>

                  <div className="card-actions">
                    {product.is_active ? (
                      <>
                        <button
                          type="button"
                          className="edit-button"
                          onClick={() => openEditProduct(product)}
                        >
                          Edit Product
                        </button>
                        <button
                          type="button"
                          className="archive-button"
                          disabled={savingArchiveId === product.id}
                          onClick={() => void archiveProduct(product)}
                        >
                          {savingArchiveId === product.id
                            ? "Archiving..."
                            : "Archive"}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="edit-button"
                        disabled={savingArchiveId === product.id}
                        onClick={() => void restoreProduct(product)}
                      >
                        {savingArchiveId === product.id
                          ? "Restoring..."
                          : "Restore Product"}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <footer className="footer">
          PALMYRA ADMIN <span>PRODUCT MANAGEMENT</span>
        </footer>
      </div>

      {editorOpen && (
        <div className="modal-backdrop">
          <section
            className="editor-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="editor-title"
          >
            <div className="editor-header">
              <div>
                <div className="breadcrumb">PRODUCT MANAGEMENT</div>
                <h2 id="editor-title">
                  {editingProduct ? "Edit Product" : "Add New Product"}
                </h2>
                <p>
                  Manage product details, prices, images and availability.
                </p>
              </div>

              <button
                type="button"
                className="close-button"
                onClick={closeEditor}
                disabled={saving || uploading}
                aria-label="Close editor"
              >
                ×
              </button>
            </div>

            <form onSubmit={saveProduct}>
              <div className="form-section">
                <h3>01. Basic information</h3>

                <div className="form-grid">
                  <label className="form-field">
                    <span>Product name *</span>
                    <input
                      required
                      maxLength={200}
                      value={form.name}
                      onChange={(event) =>
                        updateForm({ name: event.target.value })
                      }
                      placeholder="e.g. Palmyra Training Tee"
                    />
                  </label>

                  <label className="form-field">
                    <span>Category *</span>
                    <input
                      required
                      maxLength={100}
                      list="product-categories"
                      value={form.category}
                      onChange={(event) =>
                        updateForm({ category: event.target.value })
                      }
                      placeholder="e.g. Sportswear"
                    />
                    <datalist id="product-categories">
                      {categories.map((category) => (
                        <option value={category} key={category} />
                      ))}
                    </datalist>
                  </label>
                </div>

                <label className="form-field">
                  <span>Product description</span>
                  <textarea
                    maxLength={10000}
                    rows={4}
                    value={form.description}
                    onChange={(event) =>
                      updateForm({ description: event.target.value })
                    }
                    placeholder="Describe the product..."
                  />
                </label>
              </div>

              <div className="form-section">
                <h3>02. Pricing and discount</h3>

                <div className="form-grid">
                  <label className="form-field">
                    <span>MRP (₹) *</span>
                    <input
                      required
                      type="number"
                      min="1"
                      step="1"
                      value={form.original_price}
                      onChange={(event) =>
                        updateForm({
                          original_price: event.target.value,
                        })
                      }
                      placeholder="799"
                    />
                  </label>

                  <label className="form-field">
                    <span>Selling price (₹) *</span>
                    <input
                      required
                      type="number"
                      min="1"
                      step="1"
                      value={form.price}
                      onChange={(event) =>
                        updateForm({ price: event.target.value })
                      }
                      placeholder="599"
                    />
                  </label>
                </div>

                {Number(form.original_price) > 0 &&
                  Number(form.price) > 0 &&
                  Number(form.price) <= Number(form.original_price) && (
                    <div className="discount-preview">
                      Discount:
                      <strong>
                        {discountPercentage(
                          Number(form.original_price),
                          Number(form.price)
                        )}
                        % OFF
                      </strong>
                      <span>
                        Customer saves{" "}
                        {money(
                          Number(form.original_price) - Number(form.price)
                        )}
                      </span>
                    </div>
                  )}
              </div>

              <div className="form-section">
                <h3>03. Product images</h3>
                <p className="section-help">
                  Upload JPG, PNG, WebP, GIF or AVIF images. Maximum 4 MB per
                  image. Images are uploaded to your Supabase products bucket.
                </p>

                <label className="upload-area">
                  <span className="upload-symbol">＋</span>
                  <strong>Select product images</strong>
                  <small>
                    Choose multiple images. They will be uploaded when you save.
                  </small>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                    multiple
                    onChange={handleFileSelection}
                  />
                </label>

                {selectedFiles.length > 0 && (
                  <div className="selected-files">
                    <strong>{selectedFiles.length} new image(s) selected</strong>
                    {selectedFiles.map((file, index) => (
                      <div className="file-row" key={`${file.name}-${index}`}>
                        <span>{file.name}</span>
                        <button
                          type="button"
                          onClick={() => removeSelectedFile(index)}
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <label className="form-field">
                  <span>Main image URL</span>
                  <input
                    value={form.image}
                    onChange={(event) =>
                      updateForm({ image: event.target.value })
                    }
                    placeholder="Uploaded image URL will appear here"
                  />
                </label>

                {form.images.length > 0 && (
                  <div className="gallery-grid">
                    {form.images.map((url, index) => (
                      <div className="gallery-item" key={`${url}-${index}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt={`Product image ${index + 1}`} />
                        <button
                          type="button"
                          className={
                            form.image === url
                              ? "main-image-tag selected"
                              : "main-image-tag"
                          }
                          onClick={() => updateForm({ image: url })}
                        >
                          {form.image === url ? "Main image" : "Set as main"}
                        </button>
                        <button
                          type="button"
                          className="remove-image"
                          onClick={() => removeGalleryImage(url)}
                          aria-label="Remove image"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <p className="section-help">
                  Existing gallery images are kept unless you remove them.
                  Select an image as the main image before saving.
                </p>
              </div>

              <div className="form-section">
                <h3>04. Sizes and colours</h3>

                <label className="form-field">
                  <span>Sizes</span>
                  <input
                    value={form.sizesText}
                    onChange={(event) =>
                      updateForm({ sizesText: event.target.value })
                    }
                    placeholder="S, M, L, XL or One Size"
                  />
                  <small>Separate values with commas.</small>
                </label>

                <label className="form-field">
                  <span>Colours</span>
                  <input
                    value={form.colorsText}
                    onChange={(event) =>
                      updateForm({ colorsText: event.target.value })
                    }
                    placeholder="Black, Green, Red"
                  />
                  <small>Separate values with commas.</small>
                </label>

                <label className="form-field">
                  <span>Colour-specific image URLs</span>
                  <textarea
                    rows={4}
                    value={form.colorImagesText}
                    onChange={(event) =>
                      updateForm({ colorImagesText: event.target.value })
                    }
                    placeholder={"Black = https://...\nRed = https://..."}
                  />
                  <small>
                    Enter one colour per line using: Colour = image URL.
                  </small>
                </label>
              </div>

              <div className="form-section">
                <h3>05. Stock and availability</h3>

                <label className="form-field">
                  <span>Stock quantity (Admin only)</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.stock}
                    onChange={(event) =>
                      updateForm({ stock: event.target.value })
                    }
                  />
                  <small>
                    Stock quantity is for administration. It is not displayed
                    to customers.
                  </small>
                </label>

                <label className="check-row">
                  <span>
                    <strong>On Sale</strong>
                    <small>Display the On Sale label on the store.</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={form.is_on_sale}
                    onChange={(event) =>
                      updateForm({ is_on_sale: event.target.checked })
                    }
                  />
                </label>

                <label className="check-row">
                  <span>
                    <strong>Out of Stock</strong>
                    <small>Prevent customers from purchasing this product.</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={form.is_out_of_stock}
                    onChange={(event) =>
                      updateForm({ is_out_of_stock: event.target.checked })
                    }
                  />
                </label>

                <label className="check-row">
                  <span>
                    <strong>Active product</strong>
                    <small>Show this product in the active catalogue.</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(event) =>
                      updateForm({ is_active: event.target.checked })
                    }
                  />
                </label>
              </div>

              {error && (
                <div className="feedback error" role="alert">
                  {error}
                </div>
              )}

              <div className="editor-actions">
                <button
                  type="button"
                  className="cancel-button"
                  onClick={closeEditor}
                  disabled={saving || uploading}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-button"
                  disabled={saving || uploading}
                >
                  {uploading
                    ? "Uploading images..."
                    : saving
                      ? "Saving product..."
                      : editingProduct
                        ? "Save Product Changes"
                        : "Create Product"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      <style jsx>{styles}</style>
    </main>
  );
}

const styles = `
  .products-page {
    width: 100%;
    min-height: 100%;
    color: #f5f5f5;
    font-family: inherit;
  }

  .page-inner {
    width: 100%;
    max-width: 1440px;
    margin: 0 auto;
  }

  .page-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 20px;
    margin-bottom: 26px;
  }

  .breadcrumb {
    margin-bottom: 9px;
    color: #999;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 1.8px;
  }

  .breadcrumb span { color: #e33b43; padding: 0 5px; }

  .page-header h1 {
    margin: 0;
    font-size: clamp(29px, 4vw, 38px);
    font-weight: 850;
    letter-spacing: -1.5px;
  }

  .subtitle {
    margin: 8px 0 0;
    color: #999;
    font-size: 13px;
    line-height: 1.7;
  }

  .header-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 9px;
  }

  .secondary-button,
  .refresh-button,
  .primary-button,
  .edit-button,
  .archive-button,
  .cancel-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 43px;
    padding: 0 16px;
    border: 1px solid #3b3b3b;
    border-radius: 9px;
    background: #202020;
    color: #eee;
    font: inherit;
    font-size: 12px;
    font-weight: 750;
    text-decoration: none;
    cursor: pointer;
    transition: background .2s, border-color .2s, transform .2s;
  }

  .secondary-button:hover,
  .cancel-button:hover {
    border-color: #666;
    background: #2a2a2a;
  }

  .primary-button,
  .refresh-button,
  .edit-button {
    border-color: #e43b43;
    background: #e43b43;
    color: white;
  }

  .primary-button:hover,
  .refresh-button:hover,
  .edit-button:hover {
    border-color: #ff555d;
    background: #ff555d;
  }

  button:disabled {
    opacity: .5;
    cursor: not-allowed;
  }

  .summary-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 15px;
    margin-bottom: 24px;
  }

  .summary-card {
    position: relative;
    display: flex;
    min-height: 112px;
    flex-direction: column;
    justify-content: space-between;
    gap: 15px;
    padding: 19px;
    overflow: hidden;
    border: 1px solid #333;
    border-radius: 13px;
    background: linear-gradient(145deg, #202020, #151515);
  }

  .summary-card::after {
    position: absolute;
    right: -20px;
    bottom: -35px;
    width: 90px;
    height: 90px;
    border: 1px solid rgba(255,255,255,.04);
    border-radius: 50%;
    content: "";
  }

  .summary-card span {
    color: #aaa;
    font-size: 11px;
    font-weight: 650;
  }

  .summary-card strong {
    color: #fff;
    font-size: 30px;
    font-weight: 850;
    line-height: 1;
  }

  .catalogue {
    overflow: hidden;
    border: 1px solid #353535;
    border-radius: 14px;
    background: #171717;
  }

  .catalogue-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 15px;
    padding: 22px;
    border-bottom: 1px solid #333;
  }

  .catalogue-heading h2 {
    margin: 0;
    font-size: 19px;
    font-weight: 800;
    letter-spacing: -.4px;
  }

  .catalogue-heading p {
    margin: 6px 0 0;
    color: #999;
    font-size: 12px;
    line-height: 1.6;
  }

  .view-tabs {
    display: flex;
    gap: 8px;
    padding: 14px 20px 0;
  }

  .view-tab {
    padding: 11px 15px;
    border: 1px solid #383838;
    border-radius: 8px 8px 0 0;
    background: #202020;
    color: #aaa;
    font: inherit;
    font-size: 11px;
    font-weight: 750;
    cursor: pointer;
  }

  .view-tab:hover { color: #fff; }

  .view-tab.active {
    border-color: #a9343a;
    background: #321b1d;
    color: #fff;
  }

  .filters {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 200px 190px;
    gap: 11px;
    padding: 17px 20px;
    border-top: 1px solid #333;
    border-bottom: 1px solid #333;
    background: #1b1b1b;
  }

  .search-input,
  .category-select,
  .form-field input,
  .form-field textarea {
    width: 100%;
    min-width: 0;
    min-height: 44px;
    padding: 11px 13px;
    border: 1px solid #414141;
    border-radius: 9px;
    outline: none;
    background: #101010;
    color: #f5f5f5;
    font: inherit;
    font-size: 13px;
    transition: border-color .2s, box-shadow .2s;
  }

  .form-field textarea {
    resize: vertical;
    line-height: 1.6;
  }

  .search-input::placeholder,
  .form-field input::placeholder,
  .form-field textarea::placeholder {
    color: #777;
  }

  .search-input:focus,
  .category-select:focus,
  .form-field input:focus,
  .form-field textarea:focus {
    border-color: #e43b43;
    box-shadow: 0 0 0 3px rgba(228,59,67,.13);
  }

  .category-select option { background: #171717; }

  .feedback {
    margin: 15px 20px 0;
    padding: 13px 15px;
    border: 1px solid;
    border-radius: 9px;
    font-size: 12px;
    line-height: 1.6;
    overflow-wrap: anywhere;
  }

  .feedback.error {
    border-color: #854747;
    background: #2b1c20;
    color: #ffb8b8;
  }

  .feedback.success {
    border-color: #37634d;
    background: #172a23;
    color: #a9e4c1;
  }

  .product-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 15px;
    padding: 18px;
  }

  .product-card {
    min-width: 0;
    padding: 17px;
    border: 1px solid #383838;
    border-radius: 12px;
    background: #202020;
    transition: border-color .2s, transform .2s;
  }

  .product-card:hover {
    border-color: #666;
    transform: translateY(-2px);
  }

  .product-top {
    display: flex;
    align-items: center;
    gap: 15px;
    min-width: 0;
    padding-bottom: 17px;
    border-bottom: 1px solid #383838;
  }

  .product-image {
    display: grid;
    flex: 0 0 88px;
    width: 88px;
    height: 92px;
    place-items: center;
    overflow: hidden;
    border: 1px solid #414141;
    border-radius: 10px;
    background: #111;
    color: #ef454d;
    font-size: 25px;
    font-weight: 850;
  }

  .product-image img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .product-info { min-width: 0; }

  .category-label {
    color: #ff777d;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 1px;
    text-transform: uppercase;
  }

  .product-info h3 {
    margin: 6px 0;
    color: #fff;
    font-size: 16px;
    font-weight: 800;
    line-height: 1.4;
    overflow-wrap: anywhere;
  }

  .product-id {
    color: #888;
    font-size: 10px;
    overflow-wrap: anywhere;
  }

  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 9px;
  }

  .badge {
    display: inline-flex;
    align-items: center;
    min-height: 23px;
    padding: 3px 9px;
    border: 1px solid;
    border-radius: 6px;
    font-size: 9px;
    font-weight: 800;
  }

  .badge.sale {
    border-color: #8d3939;
    background: #3b2020;
    color: #ffb2b2;
  }

  .badge.unavailable,
  .badge.archived {
    border-color: #76504e;
    background: #30201f;
    color: #ffb7b0;
  }

  .badge.neutral {
    border-color: #555;
    background: #292929;
    color: #ddd;
  }

  .product-prices {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
    padding: 17px 0;
    border-bottom: 1px solid #383838;
  }

  .product-prices div {
    display: flex;
    flex-direction: column;
    gap: 7px;
    min-width: 0;
  }

  .product-prices span {
    color: #999;
    font-size: 10px;
    font-weight: 600;
  }

  .product-prices strong {
    color: #eee;
    font-size: 15px;
    font-weight: 800;
    overflow-wrap: anywhere;
  }

  .product-prices .selling-price { color: #ff777d; }

  .product-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 9px 14px;
    padding: 14px 0;
    color: #aaa;
    font-size: 10px;
  }

  .card-actions {
    display: flex;
    gap: 9px;
    padding-top: 5px;
  }

  .card-actions button { flex: 1; }

  .archive-button {
    border-color: #5b3737;
    background: #2b1c1c;
    color: #ffb5b5;
  }

  .archive-button:hover {
    border-color: #a94b4b;
    background: #3a2020;
  }

  .empty-state {
    display: flex;
    min-height: 250px;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 11px;
    padding: 30px;
    text-align: center;
  }

  .empty-state strong {
    color: #eee;
    font-size: 15px;
  }

  .empty-state span {
    color: #999;
    font-size: 12px;
  }

  .loader {
    width: 28px;
    height: 28px;
    border: 3px solid #444;
    border-top-color: #ef454d;
    border-radius: 50%;
    animation: spin .8s linear infinite;
  }

  @keyframes spin { to { transform: rotate(360deg); } }

  .footer {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    padding: 20px 2px;
    color: #999;
    font-size: 9px;
    letter-spacing: 1px;
  }

  .footer span { color: #666; }

  .access-card {
    max-width: 440px;
    margin: 50px auto;
    padding: 32px;
    border: 1px solid #383838;
    border-radius: 15px;
    background: #191919;
    text-align: center;
  }

  .access-icon {
    display: grid;
    width: 52px;
    height: 52px;
    margin: 0 auto 17px;
    place-items: center;
    border: 1px solid #e43b43;
    border-radius: 13px;
    background: #321b1d;
    color: #ff777d;
    font-size: 24px;
    font-weight: 850;
  }

  .eyebrow {
    color: #ff777d;
    font-size: 10px;
    font-weight: 850;
    letter-spacing: 1.6px;
  }

  .access-card h1 { margin: 9px 0; font-size: 23px; }

  .muted {
    color: #aaa;
    font-size: 12px;
    line-height: 1.7;
  }

  .access-card .primary-button {
    display: block;
    margin-top: 21px;
    padding: 13px;
    border-radius: 9px;
    background: #e43b43;
    color: white;
    font-size: 12px;
    font-weight: 800;
    text-decoration: none;
  }

  .back-link {
    display: inline-block;
    margin-top: 17px;
    color: #bbb;
    font-size: 11px;
    text-decoration: none;
  }

  .modal-backdrop {
    position: fixed;
    z-index: 100;
    inset: 0;
    display: flex;
    align-items: flex-start;
    justify-content: center;
    overflow-y: auto;
    padding: 24px 14px;
    background: rgba(0,0,0,.84);
    backdrop-filter: blur(7px);
  }

  .editor-modal {
    width: 100%;
    max-width: 850px;
    margin: auto;
    overflow: hidden;
    border: 1px solid #454545;
    border-radius: 15px;
    background: #191919;
    box-shadow: 0 25px 90px rgba(0,0,0,.6);
  }

  .editor-header {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 15px;
    padding: 22px;
    border-bottom: 1px solid #393939;
    background: #191919;
  }

  .editor-header h2 {
    margin: 0;
    font-size: 24px;
    font-weight: 850;
  }

  .editor-header p {
    margin: 7px 0 0;
    color: #aaa;
    font-size: 12px;
    line-height: 1.6;
  }

  .close-button {
    flex: 0 0 auto;
    width: 38px;
    height: 38px;
    border: 1px solid #444;
    border-radius: 9px;
    background: #252525;
    color: #fff;
    font-size: 24px;
    cursor: pointer;
  }

  .close-button:hover { border-color: #e43b43; }

  .form-section {
    display: flex;
    flex-direction: column;
    gap: 15px;
    padding: 22px;
    border-bottom: 1px solid #383838;
  }

  .form-section h3 {
    margin: 0;
    color: #fff;
    font-size: 15px;
    font-weight: 850;
  }

  .section-help {
    margin: -7px 0 0;
    color: #999;
    font-size: 11px;
    line-height: 1.7;
  }

  .form-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 13px;
  }

  .form-field {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
    color: #ddd;
    font-size: 12px;
    font-weight: 700;
  }

  .form-field small {
    color: #999;
    font-size: 10px;
    font-weight: 400;
  }

  .discount-preview {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    padding: 13px 15px;
    border: 1px solid #663535;
    border-radius: 9px;
    background: #2b1c1c;
    color: #ddd;
    font-size: 11px;
  }

  .discount-preview strong { color: #ff9999; }
  .discount-preview span { color: #aaa; }

  .upload-area {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 25px 16px;
    border: 1px dashed #775050;
    border-radius: 11px;
    background: #211818;
    color: #eee;
    text-align: center;
    cursor: pointer;
    transition: background .2s, border-color .2s;
  }

  .upload-area:hover {
    border-color: #e43b43;
    background: #2a1a1a;
  }

  .upload-symbol { color: #ff777d; font-size: 28px; }
  .upload-area strong { font-size: 13px; }
  .upload-area small { color: #aaa; font-size: 10px; }

  .upload-area input {
    width: 100%;
    max-width: 260px;
    color: #aaa;
    font-size: 10px;
  }

  .selected-files {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 13px;
    border: 1px solid #3b3b3b;
    border-radius: 9px;
    background: #111;
  }

  .selected-files > strong {
    color: #eee;
    font-size: 11px;
  }

  .file-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    color: #aaa;
    font-size: 10px;
  }

  .file-row span { overflow-wrap: anywhere; }

  .file-row button {
    flex: 0 0 auto;
    border: 0;
    background: transparent;
    color: #ff8d8d;
    font-size: 10px;
    cursor: pointer;
  }

  .gallery-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
    gap: 11px;
  }

  .gallery-item {
    position: relative;
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 6px;
    padding: 7px;
    border: 1px solid #3e3e3e;
    border-radius: 9px;
    background: #101010;
  }

  .gallery-item img {
    width: 100%;
    height: 100px;
    border-radius: 6px;
    object-fit: contain;
  }

  .main-image-tag {
    min-height: 29px;
    border: 1px solid #555;
    border-radius: 6px;
    background: #292929;
    color: #ddd;
    font-size: 9px;
    cursor: pointer;
  }

  .main-image-tag.selected {
    border-color: #e43b43;
    background: #3b2020;
    color: #ffb5b5;
  }

  .remove-image {
    position: absolute;
    top: 10px;
    right: 10px;
    width: 25px;
    height: 25px;
    border: 1px solid #7e3c3c;
    border-radius: 50%;
    background: #351c1c;
    color: #fff;
    font-size: 16px;
    cursor: pointer;
  }

  .check-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 58px;
    padding: 8px 0;
    border-top: 1px solid #353535;
    cursor: pointer;
  }

  .check-row strong {
    display: block;
    color: #eee;
    font-size: 12px;
  }

  .check-row small {
    display: block;
    margin-top: 5px;
    color: #999;
    font-size: 10px;
  }

  .check-row input {
    flex: 0 0 auto;
    width: 20px;
    height: 20px;
    accent-color: #e43b43;
  }

  .editor-actions {
    position: sticky;
    bottom: 0;
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    padding: 17px 22px;
    border-top: 1px solid #393939;
    background: #191919;
  }

  @media (max-width: 1000px) {
    .product-list { grid-template-columns: 1fr; }
    .filters { grid-template-columns: minmax(0, 1fr) 170px 170px; }
  }

  @media (max-width: 700px) {
    .page-header {
      align-items: stretch;
      flex-direction: column;
    }

    .header-actions {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .header-actions > * { width: 100%; }

    .summary-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }

    .summary-card {
      min-height: 95px;
      padding: 15px;
    }

    .summary-card strong { font-size: 25px; }

    .catalogue-heading {
      align-items: flex-start;
      flex-direction: column;
      padding: 17px;
    }

    .view-tabs { padding: 12px 10px 0; }

    .view-tab {
      flex: 1;
      padding: 10px 5px;
      font-size: 10px;
    }

    .filters {
      grid-template-columns: 1fr;
      padding: 13px;
    }

    .product-list {
      grid-template-columns: 1fr;
      padding: 11px;
      gap: 11px;
    }

    .product-card { padding: 14px; }

    .product-image {
      flex-basis: 72px;
      width: 72px;
      height: 78px;
    }

    .form-grid { grid-template-columns: 1fr; }

    .editor-actions {
      flex-direction: column-reverse;
    }

    .editor-actions button {
      width: 100%;
      min-height: 47px;
    }

    .modal-backdrop { padding: 10px; }

    .editor-modal { border-radius: 11px; }

    .editor-header,
    .form-section {
      padding: 17px;
    }
  }

  @media (max-width: 400px) {
    .product-prices { gap: 6px; }

    .product-prices strong { font-size: 12px; }

    .product-meta { gap: 7px; }

    .card-actions { flex-direction: column; }

    .card-actions button { width: 100%; }
  }
`;
