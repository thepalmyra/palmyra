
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
  colorImages: Record<string, string>;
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

function uniqueImages(images: string[]) {
  return Array.from(new Set(images.filter(Boolean)));
}

function normaliseProduct(item: Record<string, unknown>): Product {
  const image = String(item.image ?? "");
  const images = Array.isArray(item.images)
    ? item.images.filter((value): value is string => typeof value === "string")
    : [];

  return {
    id: String(item.id ?? ""),
    name: String(item.name ?? ""),
    price: Number(item.price ?? 0),
    original_price:
      item.original_price == null ? null : Number(item.original_price),
    category: String(item.category ?? ""),
    description: String(item.description ?? ""),
    image,
    images: uniqueImages([image, ...images]),
    sizes: Array.isArray(item.sizes)
      ? item.sizes.filter((value): value is string => typeof value === "string")
      : [],
    colors: Array.isArray(item.colors)
      ? item.colors.filter((value): value is string => typeof value === "string")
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
    colorImages: {},
    stock: "0",
    is_active: true,
    is_on_sale: false,
    is_out_of_stock: false,
  };
}

function productToForm(product: Product): ProductForm {
  const images = uniqueImages([product.image, ...product.images]);

  return {
    name: product.name,
    category: product.category,
    description: product.description,
    price: String(product.price),
    original_price: String(product.original_price ?? ""),
    image: product.image || images[0] || "",
    images,
    sizesText: product.sizes.join(", "),
    colorsText: product.colors.join(", "),
    colorImages: product.color_images || {},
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
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });

      const result = await response.json().catch(() => ({}));

      if (handleAuthResponse(response.status)) return;
      if (!response.ok) throw new Error(result.error || "Unable to load products.");
      if (!Array.isArray(result.products)) {
        throw new Error("Unexpected products API response.");
      }

      setProducts(
        result.products.map((item: Record<string, unknown>) =>
          normaliseProduct(item)
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load products.");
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
      Array.from(new Set(products.map((product) => product.category).filter(Boolean)))
        .sort((a, b) => a.localeCompare(b)),
    [products]
  );

  const activeProducts = products.filter((product) => product.is_active);
  const archivedProducts = products.filter((product) => !product.is_active);

  const saleCount = activeProducts.filter(
    (product) => product.is_on_sale && !product.is_out_of_stock
  ).length;

  const outOfStockCount = activeProducts.filter(
    (product) => product.is_out_of_stock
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
        categoryFilter === "all" || product.category === categoryFilter;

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

    if (!files.length) return;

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

    setSelectedFiles((current) => {
      const known = new Set(
        current.map((file) => `${file.name}-${file.size}-${file.lastModified}`)
      );

      const additions = files.filter((file) => {
        const key = `${file.name}-${file.size}-${file.lastModified}`;
        if (known.has(key)) return false;
        known.add(key);
        return true;
      });

      return [...current, ...additions].slice(0, 30);
    });

    setError("");
    event.target.value = "";
  }

  function removeSelectedFile(index: number) {
    setSelectedFiles((current) =>
      current.filter((_, fileIndex) => fileIndex !== index)
    );
  }

  async function uploadSelectedImages() {
    if (!selectedFiles.length || uploading) return;

    setUploading(true);
    setError("");
    setNotice("");

    try {
      const token = await getAccessToken();
      const formData = new FormData();

      selectedFiles.forEach((file) => formData.append("files", file));

      const response = await fetch("/api/admin/products", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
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

      const uploaded = result.images.filter(
        (url: unknown): url is string => typeof url === "string"
      );

      if (!uploaded.length) {
        throw new Error("No image URLs were returned by the server.");
      }

      setForm((current) => {
        const images = uniqueImages([...current.images, ...uploaded]);

        return {
          ...current,
          images,
          image: current.image || images[0] || "",
        };
      });

      setSelectedFiles([]);
      setNotice(
        `${uploaded.length} image(s) uploaded or reused. You can now assign them below.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploading(false);
    }
  }

  function removeGalleryImage(url: string) {
    const nextImages = form.images.filter((image) => image !== url);
    const nextColorImages = Object.fromEntries(
      Object.entries(form.colorImages).filter(([, image]) => image !== url)
    );

    updateForm({
      images: nextImages,
      image: form.image === url ? nextImages[0] ?? "" : form.image,
      colorImages: nextColorImages,
    });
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

    if (selectedFiles.length > 0) {
      setError("Please upload your selected images before saving the product.");
      return;
    }

    const sizes = splitList(form.sizesText);
    const colors = splitList(form.colorsText);
    const allImages = uniqueImages(form.images);
    const mainImage = form.image || allImages[0] || "";

    if (!mainImage) {
      setError("Upload at least one product image and select a main image.");
      return;
    }

    if (!allImages.includes(mainImage)) {
      setError("Your main image must be selected from the product gallery.");
      return;
    }

    const colorImages: Record<string, string> = {};

    for (const color of colors) {
      const selectedImage = form.colorImages[color];

      if (selectedImage) {
        if (!allImages.includes(selectedImage)) {
          setError(`The selected image for ${color} is not in the gallery.`);
          return;
        }

        colorImages[color] = selectedImage;
      }
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      const token = await getAccessToken();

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
          isEditing ? { id: editingProduct!.id, ...payload } : payload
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
            (isEditing ? "Unable to update product." : "Unable to create product.")
        );
      }

      if (!result.product) {
        throw new Error("The server did not return the saved product.");
      }

      const saved = normaliseProduct(result.product);

      setProducts((current) =>
        isEditing
          ? current.map((item) => (item.id === saved.id ? saved : item))
          : [saved, ...current]
      );

      setNotice(
        isEditing
          ? `${saved.name} updated successfully.`
          : `${saved.name} created successfully.`
      );

      setEditorOpen(false);
      setEditingProduct(null);
      setSelectedFiles([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save product.");
    } finally {
      setSaving(false);
    }
  }

  async function archiveProduct(product: Product) {
    if (
      !window.confirm(
        `Archive "${product.name}"? It will no longer be shown as an active product.`
      )
    ) {
      return;
    }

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
      if (!response.ok) throw new Error(result.error || "Unable to archive product.");

      setProducts((current) =>
        current.map((item) =>
          item.id === product.id ? { ...item, is_active: false } : item
        )
      );

      setNotice(`${product.name} archived successfully.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to archive product.");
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
        body: JSON.stringify({ id: product.id, is_active: true }),
      });

      const result = await response.json().catch(() => ({}));

      if (handleAuthResponse(response.status)) return;
      if (!response.ok) throw new Error(result.error || "Unable to restore product.");

      setProducts((current) =>
        current.map((item) =>
          item.id === product.id ? { ...item, is_active: true } : item
        )
      );

      setNotice(`${product.name} restored successfully.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to restore product.");
    } finally {
      setSavingArchiveId(null);
    }
  }

  if (signedOut || forbidden) {
    return (
      <main className="products-page">
        <section className="access-card">
          <div className="brand-mark">P</div>
          <p className="eyebrow">PALMYRA ADMIN</p>
          <h1>{signedOut ? "Sign-in required" : "Administrator access only"}</h1>
          <p className="muted">
            {signedOut
              ? "Sign in with your administrator account to manage products."
              : "Your account is not authorized to manage products."}
          </p>
          <Link href="/login?next=/admin/products" className="primary-button">
            Sign in
          </Link>
          <Link href="/admin" className="back-link">Return to Admin</Link>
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
            <div className="breadcrumb">PALMYRA ADMIN <span>/</span> PRODUCTS</div>
            <h1>Products</h1>
            <p className="subtitle">
              Manage your catalogue, pricing, product imagery and availability.
            </p>
          </div>

          <div className="header-actions">
            <Link href="/admin" className="secondary-button">Admin Dashboard</Link>
            <Link href="/" className="secondary-button">View Store ↗</Link>
            <button
              type="button"
              className="secondary-button"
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

        {error && <div className="feedback error" role="alert">{error}</div>}
        {notice && <div className="feedback success" role="status">✓ {notice}</div>}

        <section className="catalogue">
          <div className="catalogue-heading">
            <div>
              <h2>Product catalogue</h2>
              <p>Add products or update existing product information.</p>
            </div>
            <button type="button" className="primary-button" onClick={openNewProduct}>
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
              placeholder="Search product name, category or ID..."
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
                <option value={category} key={category}>{category}</option>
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
                <button type="button" className="primary-button" onClick={openNewProduct}>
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
                      ) : <span>P</span>}
                    </div>

                    <div className="product-info">
                      <span className="category-label">{product.category}</span>
                      <h3>{product.name}</h3>
                      <span className="product-id">ID: {product.id}</span>
                      <div className="badges">
                        {!product.is_active ? (
                          <span className="badge archived">Archived</span>
                        ) : product.is_out_of_stock ? (
                          <span className="badge unavailable">Out of Stock</span>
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
                      <strong className="selling-price">{money(product.price)}</strong>
                    </div>
                    <div>
                      <span>Discount</span>
                      <strong>
                        {product.original_price
                          ? `${discountPercentage(product.original_price, product.price)}%`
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
                          {savingArchiveId === product.id ? "Archiving..." : "Archive"}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="edit-button"
                        disabled={savingArchiveId === product.id}
                        onClick={() => void restoreProduct(product)}
                      >
                        {savingArchiveId === product.id ? "Restoring..." : "Restore Product"}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <footer className="footer">
          <span>PALMYRA ADMIN</span>
          <span>PRODUCT MANAGEMENT</span>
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
                <div className="breadcrumb">PALMYRA PRODUCT MANAGEMENT</div>
                <h2 id="editor-title">
                  {editingProduct ? "Edit Product" : "Add New Product"}
                </h2>
                <p>Product details, pricing, images and availability.</p>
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
                <div className="section-heading">
                  <span>01</span>
                  <div>
                    <h3>Basic information</h3>
                    <p>Product identity and description.</p>
                  </div>
                </div>

                <div className="form-grid">
                  <label className="form-field">
                    <span>Product name *</span>
                    <input
                      required
                      maxLength={200}
                      value={form.name}
                      onChange={(event) => updateForm({ name: event.target.value })}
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
                      onChange={(event) => updateForm({ category: event.target.value })}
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
                    rows={4}
                    maxLength={10000}
                    value={form.description}
                    onChange={(event) => updateForm({ description: event.target.value })}
                    placeholder="Describe the product..."
                  />
                </label>
              </div>

              <div className="form-section">
                <div className="section-heading">
                  <span>02</span>
                  <div>
                    <h3>Pricing and discount</h3>
                    <p>Set the MRP and current selling price.</p>
                  </div>
                </div>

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
                        updateForm({ original_price: event.target.value })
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
                      onChange={(event) => updateForm({ price: event.target.value })}
                      placeholder="599"
                    />
                  </label>
                </div>

                {Number(form.original_price) > 0 &&
                  Number(form.price) > 0 &&
                  Number(form.price) <= Number(form.original_price) && (
                    <div className="discount-preview">
                      <span>Customer discount</span>
                      <strong>
                        {discountPercentage(
                          Number(form.original_price),
                          Number(form.price)
                        )}% OFF
                      </strong>
                      <small>
                        Saves {money(Number(form.original_price) - Number(form.price))}
                      </small>
                    </div>
                  )}
              </div>

              <div className="form-section">
                <div className="section-heading">
                  <span>03</span>
                  <div>
                    <h3>Product image library</h3>
                    <p>Upload once. Reuse the same images for main, gallery and colours.</p>
                  </div>
                </div>

                <div className="image-workflow">
                  <div className="workflow-step">
                    <span className="step-number">1</span>
                    <div>
                      <strong>Select images</strong>
                      <small>JPG, PNG, WebP, GIF or AVIF · Maximum 4 MB each</small>
                    </div>
                  </div>

                  <label className="upload-area">
                    <span className="upload-icon">＋</span>
                    <strong>Choose product images</strong>
                    <small>Select multiple images from your computer.</small>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                      multiple
                      onChange={handleFileSelection}
                      disabled={uploading}
                    />
                  </label>

                  {selectedFiles.length > 0 && (
                    <div className="selected-files">
                      <div className="selected-files-heading">
                        <strong>{selectedFiles.length} image(s) ready to upload</strong>
                        <span>Not uploaded yet</span>
                      </div>

                      {selectedFiles.map((file, index) => (
                        <div className="file-row" key={`${file.name}-${file.size}-${index}`}>
                          <span>{file.name}</span>
                          <button
                            type="button"
                            onClick={() => removeSelectedFile(index)}
                            disabled={uploading}
                          >
                            Remove
                          </button>
                        </div>
                      ))}

                      <button
                        type="button"
                        className="upload-button"
                        onClick={() => void uploadSelectedImages()}
                        disabled={uploading}
                      >
                        {uploading ? "Uploading images..." : "Upload images to library"}
                      </button>
                    </div>
                  )}

                  <div className="workflow-step">
                    <span className="step-number">2</span>
                    <div>
                      <strong>Choose your main image</strong>
                      <small>Select one image from your library as the product cover.</small>
                    </div>
                  </div>

                  {form.images.length > 0 ? (
                    <div className="gallery-grid">
                      {form.images.map((url, index) => (
                        <div className="gallery-item" key={url}>
                          <div className="gallery-image">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={url} alt={`Product image ${index + 1}`} />
                          </div>
                          <button
                            type="button"
                            className={form.image === url ? "main-image-tag selected" : "main-image-tag"}
                            onClick={() => updateForm({ image: url })}
                          >
                            {form.image === url ? "✓ Main image" : "Set as main"}
                          </button>
                          <button
                            type="button"
                            className="remove-image"
                            onClick={() => removeGalleryImage(url)}
                            aria-label="Remove image from product"
                            title="Remove from this product"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="no-images">
                      Your image library is empty. Select and upload images above.
                    </div>
                  )}

                  <div className="main-image-status">
                    <span>Main image selected</span>
                    <strong>
                      {form.image
                        ? `Image ${form.images.indexOf(form.image) + 1}`
                        : "Not selected"}
                    </strong>
                  </div>

                  <div className="workflow-step">
                    <span className="step-number">3</span>
                    <div>
                      <strong>Assign colour images</strong>
                      <small>Choose from the same gallery. No URL copying required.</small>
                    </div>
                  </div>
                </div>
              </div>

              <div className="form-section">
                <div className="section-heading">
                  <span>04</span>
                  <div>
                    <h3>Sizes and colours</h3>
                    <p>Set available product variations.</p>
                  </div>
                </div>

                <label className="form-field">
                  <span>Sizes</span>
                  <input
                    value={form.sizesText}
                    onChange={(event) => updateForm({ sizesText: event.target.value })}
                    placeholder="S, M, L, XL or One Size"
                  />
                  <small>Separate values with commas.</small>
                </label>

                <label className="form-field">
                  <span>Colours</span>
                  <input
                    value={form.colorsText}
                    onChange={(event) => {
                      const nextColors = splitList(event.target.value);
                      const allowed = new Set(nextColors);

                      updateForm({
                        colorsText: event.target.value,
                        colorImages: Object.fromEntries(
                          Object.entries(form.colorImages).filter(([color]) =>
                            allowed.has(color)
                          )
                        ),
                      });
                    }}
                    placeholder="Black, Green, Red"
                  />
                  <small>Separate values with commas.</small>
                </label>

                {splitList(form.colorsText).length > 0 && (
                  <div className="colour-assignments">
                    <div className="assignment-heading">
                      <strong>Colour image assignments</strong>
                      <small>Optional · Select a gallery image for each colour.</small>
                    </div>

                    {splitList(form.colorsText).map((color) => (
                      <div className="colour-row" key={color}>
                        <div className="colour-name">
                          <span className="colour-dot" />
                          <strong>{color}</strong>
                        </div>

                        <select
                          value={form.colorImages[color] || ""}
                          onChange={(event) =>
                            updateForm({
                              colorImages: {
                                ...form.colorImages,
                                [color]: event.target.value,
                              },
                            })
                          }
                          disabled={form.images.length === 0}
                          aria-label={`Image for ${color}`}
                        >
                          <option value="">Use main/default image</option>
                          {form.images.map((url, index) => (
                            <option value={url} key={url}>
                              Gallery image {index + 1}
                              {url === form.image ? " (Main)" : ""}
                            </option>
                          ))}
                        </select>

                        {form.colorImages[color] && (
                          <div className="colour-preview">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={form.colorImages[color]} alt={`${color} product`} />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="form-section">
                <div className="section-heading">
                  <span>05</span>
                  <div>
                    <h3>Stock and availability</h3>
                    <p>Control product availability in your store.</p>
                  </div>
                </div>

                <label className="form-field">
                  <span>Stock quantity (Admin only)</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.stock}
                    onChange={(event) => updateForm({ stock: event.target.value })}
                  />
                  <small>Stock quantity is for administration and is not displayed to customers.</small>
                </label>

                <label className="check-row">
                  <span>
                    <strong>On Sale</strong>
                    <small>Display the On Sale label on the store.</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={form.is_on_sale}
                    onChange={(event) => updateForm({ is_on_sale: event.target.checked })}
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
                    onChange={(event) => updateForm({ is_out_of_stock: event.target.checked })}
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
                    onChange={(event) => updateForm({ is_active: event.target.checked })}
                  />
                </label>
              </div>

              {error && <div className="feedback error" role="alert">{error}</div>}
              {notice && <div className="feedback success" role="status">{notice}</div>}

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
                  disabled={saving || uploading || selectedFiles.length > 0}
                >
                  {saving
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
  .products-page { width:100%; min-height:100%; color:#f4f1e9; font-family:inherit; }
  .page-inner { width:100%; max-width:1440px; margin:0 auto; }
  .page-header { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:20px; margin-bottom:26px; }
  .breadcrumb { margin-bottom:9px; color:#a49b87; font-size:10px; font-weight:800; letter-spacing:1.8px; }
  .breadcrumb span { color:#c9a86a; padding:0 5px; }
  .page-header h1 { margin:0; font-size:clamp(29px,4vw,38px); font-weight:850; letter-spacing:-1.5px; }
  .subtitle { margin:8px 0 0; color:#aaa398; font-size:13px; line-height:1.7; }
  .header-actions { display:flex; flex-wrap:wrap; gap:9px; }
  .secondary-button,.primary-button,.edit-button,.archive-button,.cancel-button,.upload-button {
    display:inline-flex; align-items:center; justify-content:center; min-height:43px; padding:0 16px;
    border:1px solid #514832; border-radius:9px; background:#22211e; color:#eee9df;
    font:inherit; font-size:12px; font-weight:750; text-decoration:none; cursor:pointer; transition:.2s;
  }
  .secondary-button:hover,.cancel-button:hover { border-color:#c5a568; background:#302c23; }
  .primary-button,.edit-button,.upload-button { border-color:#c7a568; background:#b99453; color:#171511; }
  .primary-button:hover,.edit-button:hover,.upload-button:hover { border-color:#e0c58e; background:#d2b477; }
  button:disabled { opacity:.5; cursor:not-allowed; }
  .summary-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:15px; margin-bottom:24px; }
  .summary-card { display:flex; min-height:105px; flex-direction:column; justify-content:space-between; gap:15px; padding:19px; border:1px solid #39362e; border-radius:13px; background:linear-gradient(145deg,#25231e,#171715); }
  .summary-card span { color:#aaa398; font-size:11px; font-weight:650; }
  .summary-card strong { color:#d7ba80; font-size:30px; font-weight:850; line-height:1; }
  .catalogue { overflow:hidden; border:1px solid #39362e; border-radius:14px; background:#191917; }
  .catalogue-heading { display:flex; align-items:center; justify-content:space-between; gap:15px; padding:22px; border-bottom:1px solid #39362e; }
  .catalogue-heading h2 { margin:0; font-size:19px; font-weight:800; }
  .catalogue-heading p { margin:6px 0 0; color:#aaa398; font-size:12px; }
  .view-tabs { display:flex; gap:8px; padding:14px 20px 0; }
  .view-tab { padding:11px 15px; border:1px solid #39362e; border-radius:8px 8px 0 0; background:#24221e; color:#aaa398; font:inherit; font-size:11px; font-weight:750; cursor:pointer; }
  .view-tab.active { border-color:#a88a54; background:#332d20; color:#e4c78e; }
  .filters { display:grid; grid-template-columns:minmax(0,1fr) 200px 190px; gap:11px; padding:17px 20px; border-top:1px solid #39362e; border-bottom:1px solid #39362e; background:#201f1b; }
  .search-input,.category-select,.form-field input,.form-field textarea,.colour-row select {
    width:100%; min-width:0; min-height:44px; padding:11px 13px; border:1px solid #49453b; border-radius:9px;
    outline:none; background:#11110f; color:#f4f1e9; font:inherit; font-size:13px; transition:.2s;
  }
  .form-field textarea { resize:vertical; line-height:1.6; }
  .search-input:focus,.category-select:focus,.form-field input:focus,.form-field textarea:focus,.colour-row select:focus { border-color:#c5a568; box-shadow:0 0 0 3px rgba(197,165,104,.12); }
  .search-input::placeholder,.form-field input::placeholder,.form-field textarea::placeholder { color:#77736b; }
  .category-select option,.colour-row select option { background:#191917; }
  .feedback { margin:15px 20px 0; padding:13px 15px; border:1px solid; border-radius:9px; font-size:12px; line-height:1.6; overflow-wrap:anywhere; }
  .feedback.error { border-color:#854747; background:#2b1c20; color:#ffb8b8; }
  .feedback.success { border-color:#76613d; background:#29251b; color:#e5cb96; }
  .product-list { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:15px; padding:18px; }
  .product-card { min-width:0; padding:17px; border:1px solid #39362e; border-radius:12px; background:#22211d; transition:.2s; }
  .product-card:hover { border-color:#88734c; transform:translateY(-2px); }
  .product-top { display:flex; align-items:center; gap:15px; min-width:0; padding-bottom:17px; border-bottom:1px solid #39362e; }
  .product-image { display:grid; flex:0 0 88px; width:88px; height:92px; place-items:center; overflow:hidden; border:1px solid #49453b; border-radius:10px; background:#11110f; color:#c9a86a; font-size:25px; font-weight:850; }
  .product-image img { width:100%; height:100%; object-fit:contain; }
  .product-info { min-width:0; }
  .category-label { color:#d5b77e; font-size:10px; font-weight:800; letter-spacing:1px; text-transform:uppercase; }
  .product-info h3 { margin:6px 0; color:#f4f1e9; font-size:16px; font-weight:800; line-height:1.4; overflow-wrap:anywhere; }
  .product-id { color:#89847a; font-size:10px; overflow-wrap:anywhere; }
  .badges { display:flex; flex-wrap:wrap; gap:6px; margin-top:9px; }
  .badge { display:inline-flex; align-items:center; min-height:23px; padding:3px 9px; border:1px solid; border-radius:6px; font-size:9px; font-weight:800; }
  .badge.sale { border-color:#806b42; background:#352d1e; color:#e6c98f; }
  .badge.unavailable,.badge.archived { border-color:#76504e; background:#30201f; color:#ffb7b0; }
  .badge.neutral { border-color:#555044; background:#292821; color:#d8d0bd; }
  .product-prices { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px; padding:17px 0; border-bottom:1px solid #39362e; }
  .product-prices div { display:flex; flex-direction:column; gap:7px; min-width:0; }
  .product-prices span { color:#a49e91; font-size:10px; font-weight:600; }
  .product-prices strong { color:#eee9df; font-size:15px; font-weight:800; overflow-wrap:anywhere; }
  .product-prices .selling-price { color:#d8b878; }
  .product-meta { display:flex; flex-wrap:wrap; gap:9px 14px; padding:14px 0; color:#aaa398; font-size:10px; }
  .card-actions { display:flex; gap:9px; padding-top:5px; }
  .card-actions button { flex:1; }
  .archive-button { border-color:#654343; background:#2b1c1c; color:#ffb5b5; }
  .archive-button:hover { border-color:#a94b4b; background:#3a2020; }
  .empty-state { display:flex; min-height:250px; flex-direction:column; align-items:center; justify-content:center; gap:11px; padding:30px; text-align:center; }
  .empty-state strong { color:#eee9df; font-size:15px; }
  .empty-state span { color:#aaa398; font-size:12px; }
  .loader { width:28px; height:28px; border:3px solid #444; border-top-color:#c9a86a; border-radius:50%; animation:spin .8s linear infinite; }
  @keyframes spin { to { transform:rotate(360deg); } }
  .footer { display:flex; justify-content:space-between; gap:10px; padding:20px 2px; color:#a49b87; font-size:9px; letter-spacing:1px; }
  .access-card { max-width:440px; margin:50px auto; padding:32px; border:1px solid #39362e; border-radius:15px; background:#191917; text-align:center; }
  .brand-mark { display:grid; width:52px; height:52px; margin:0 auto 17px; place-items:center; border:1px solid #c9a86a; border-radius:13px; background:#30291c; color:#d7ba80; font-size:24px; font-weight:850; }
  .eyebrow { color:#d7ba80; font-size:10px; font-weight:850; letter-spacing:1.6px; }
  .access-card h1 { margin:9px 0; font-size:23px; }
  .muted { color:#aaa398; font-size:12px; line-height:1.7; }
  .access-card .primary-button { display:block; margin-top:21px; padding:13px; }
  .back-link { display:inline-block; margin-top:17px; color:#bbb; font-size:11px; text-decoration:none; }
  .modal-backdrop { position:fixed; z-index:100; inset:0; display:flex; align-items:flex-start; justify-content:center; overflow-y:auto; padding:24px 14px; background:rgba(0,0,0,.86); backdrop-filter:blur(7px); }
  .editor-modal { width:100%; max-width:850px; margin:auto; overflow:hidden; border:1px solid #514832; border-radius:15px; background:#191917; box-shadow:0 25px 90px rgba(0,0,0,.6); }
  .editor-header { position:sticky; top:0; z-index:2; display:flex; align-items:flex-start; justify-content:space-between; gap:15px; padding:22px; border-bottom:1px solid #39362e; background:#191917; }
  .editor-header h2 { margin:0; font-size:24px; font-weight:850; }
  .editor-header p { margin:7px 0 0; color:#aaa398; font-size:12px; line-height:1.6; }
  .close-button { flex:0 0 auto; width:38px; height:38px; border:1px solid #49453b; border-radius:9px; background:#25231e; color:#fff; font-size:24px; cursor:pointer; }
  .close-button:hover { border-color:#c5a568; }
  .form-section { display:flex; flex-direction:column; gap:15px; padding:22px; border-bottom:1px solid #39362e; }
  .section-heading { display:flex; align-items:center; gap:13px; }
  .section-heading > span { display:grid; flex:0 0 35px; width:35px; height:35px; place-items:center; border:1px solid #74603d; border-radius:9px; background:#30291c; color:#d7ba80; font-size:12px; font-weight:850; }
  .section-heading h3 { margin:0; color:#eee9df; font-size:15px; font-weight:850; }
  .section-heading p { margin:4px 0 0; color:#918b7e; font-size:10px; }
  .form-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:13px; }
  .form-field { display:flex; flex-direction:column; gap:8px; min-width:0; color:#ddd5c6; font-size:12px; font-weight:700; }
  .form-field small { color:#999184; font-size:10px; font-weight:400; }
  .discount-preview { display:flex; flex-wrap:wrap; align-items:center; gap:10px; padding:13px 15px; border:1px solid #74603d; border-radius:9px; background:#29251b; color:#ddd5c6; font-size:11px; }
  .discount-preview strong { color:#e6c98f; }
  .discount-preview small { color:#aaa398; }
  .image-workflow { display:flex; flex-direction:column; gap:13px; padding:15px; border:1px solid #39362e; border-radius:12px; background:#141411; }
  .workflow-step { display:flex; align-items:center; gap:11px; }
  .step-number { display:grid; flex:0 0 28px; width:28px; height:28px; place-items:center; border-radius:50%; background:#342d20; color:#d7ba80; font-size:11px; font-weight:850; }
  .workflow-step strong { display:block; color:#eee9df; font-size:12px; }
  .workflow-step small { display:block; margin-top:4px; color:#999184; font-size:10px; line-height:1.5; }
  .upload-area { display:flex; flex-direction:column; align-items:center; gap:8px; padding:23px 16px; border:1px dashed #8b754b; border-radius:11px; background:#211e17; color:#eee9df; text-align:center; cursor:pointer; }
  .upload-area:hover { border-color:#e0c58e; background:#2b261b; }
  .upload-icon { color:#d7ba80; font-size:27px; }
  .upload-area strong { font-size:13px; }
  .upload-area small { color:#aaa398; font-size:10px; }
  .upload-area input { width:100%; max-width:260px; color:#aaa398; font-size:10px; }
  .selected-files { display:flex; flex-direction:column; gap:9px; padding:13px; border:1px solid #49453b; border-radius:9px; background:#11110f; }
  .selected-files-heading { display:flex; flex-wrap:wrap; justify-content:space-between; gap:8px; }
  .selected-files-heading strong { color:#eee9df; font-size:11px; }
  .selected-files-heading span { color:#d7ba80; font-size:10px; }
  .file-row { display:flex; align-items:center; justify-content:space-between; gap:10px; color:#aaa398; font-size:10px; }
  .file-row span { overflow-wrap:anywhere; }
  .file-row button { flex:0 0 auto; border:0; background:transparent; color:#e3b5a9; font-size:10px; cursor:pointer; }
  .upload-button { width:100%; margin-top:5px; }
  .gallery-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(115px,1fr)); gap:11px; }
  .gallery-item { position:relative; display:flex; min-width:0; flex-direction:column; gap:6px; padding:7px; border:1px solid #49453b; border-radius:9px; background:#10100e; }
  .gallery-image { display:grid; height:105px; place-items:center; overflow:hidden; border-radius:6px; background:#090908; }
  .gallery-image img { width:100%; height:100%; object-fit:contain; }
  .main-image-tag { min-height:29px; border:1px solid #555044; border-radius:6px; background:#292821; color:#ddd5c6; font-size:9px; cursor:pointer; }
  .main-image-tag.selected { border-color:#c5a568; background:#3a3120; color:#e6c98f; }
  .remove-image { position:absolute; top:10px; right:10px; width:25px; height:25px; border:1px solid #76504e; border-radius:50%; background:#351c1c; color:#fff; font-size:16px; cursor:pointer; }
  .no-images { padding:25px 15px; border:1px dashed #49453b; border-radius:9px; color:#999184; font-size:11px; text-align:center; }
  .main-image-status { display:flex; justify-content:space-between; gap:10px; padding:11px 13px; border:1px solid #665637; border-radius:8px; background:#282318; color:#bdb29c; font-size:10px; }
  .main-image-status strong { color:#e6c98f; }
  .colour-assignments { display:flex; flex-direction:column; gap:10px; padding:14px; border:1px solid #39362e; border-radius:10px; background:#141411; }
  .assignment-heading strong { display:block; color:#eee9df; font-size:12px; }
  .assignment-heading small { display:block; margin-top:4px; color:#999184; font-size:10px; }
  .colour-row { display:grid; grid-template-columns:minmax(90px,.7fr) minmax(0,1.5fr) 42px; align-items:center; gap:10px; }
  .colour-name { display:flex; align-items:center; gap:8px; min-width:0; color:#ddd5c6; font-size:11px; }
  .colour-name strong { overflow-wrap:anywhere; }
  .colour-dot { width:9px; height:9px; flex:0 0 9px; border-radius:50%; background:#c5a568; }
  .colour-row select { min-height:38px; padding:8px; font-size:11px; }
  .colour-preview { width:42px; height:42px; overflow:hidden; border:1px solid #49453b; border-radius:7px; background:#090908; }
  .colour-preview img { width:100%; height:100%; object-fit:contain; }
  .check-row { display:flex; align-items:center; justify-content:space-between; gap:12px; min-height:58px; padding:8px 0; border-top:1px solid #39362e; cursor:pointer; }
  .check-row strong { display:block; color:#eee9df; font-size:12px; }
  .check-row small { display:block; margin-top:5px; color:#999184; font-size:10px; }
  .check-row input { flex:0 0 auto; width:20px; height:20px; accent-color:#c5a568; }
  .editor-actions { position:sticky; bottom:0; display:flex; justify-content:flex-end; gap:10px; padding:17px 22px; border-top:1px solid #39362e; background:#191917; }
  @media(max-width:1000px) { .product-list { grid-template-columns:1fr; } .filters { grid-template-columns:minmax(0,1fr) 170px 170px; } }
  @media(max-width:700px) {
    .page-header { align-items:stretch; flex-direction:column; }
    .header-actions { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); }
    .header-actions > * { width:100%; }
    .summary-grid { grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
    .summary-card { min-height:95px; padding:15px; }
    .summary-card strong { font-size:25px; }
    .catalogue-heading { align-items:flex-start; flex-direction:column; padding:17px; }
    .view-tabs { padding:12px 10px 0; }
    .view-tab { flex:1; padding:10px 5px; font-size:10px; }
    .filters { grid-template-columns:1fr; padding:13px; }
    .product-list { grid-template-columns:1fr; padding:11px; gap:11px; }
    .product-card { padding:14px; }
    .product-image { flex-basis:72px; width:72px; height:78px; }
    .form-grid { grid-template-columns:1fr; }
    .editor-actions { flex-direction:column-reverse; }
    .editor-actions button { width:100%; min-height:47px; }
    .modal-backdrop { padding:10px; }
    .editor-modal { border-radius:11px; }
    .editor-header,.form-section { padding:17px; }
  }
  @media(max-width:430px) {
    .product-prices { gap:6px; }
    .product-prices strong { font-size:12px; }
    .product-meta { gap:7px; }
    .card-actions { flex-direction:column; }
    .card-actions button { width:100%; }
    .colour-row { grid-template-columns:1fr 42px; }
    .colour-name { grid-column:1 / -1; }
  }
`;
