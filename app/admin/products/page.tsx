
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Product = {
  id: string;
  name: string;
  price: number;
  original_price: number | null;
  image: string;
  category: string;
  is_on_sale: boolean;
  is_out_of_stock: boolean;
};

type ProductDraft = {
  price: string;
  original_price: string;
  is_on_sale: boolean;
  is_out_of_stock: boolean;
};

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);

function getDiscount(mrp: number, price: number) {
  if (!mrp || mrp <= 0 || price < 0 || price > mrp) return 0;
  return Math.round(((mrp - price) / mrp) * 100);
}

export default function AdminProductsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [products, setProducts] = useState<Product[]>([]);
  const [drafts, setDrafts] = useState<Record<string, ProductDraft>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [signedOut, setSignedOut] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError("");
    setNotice("");
    setSignedOut(false);
    setForbidden(false);

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        setSignedOut(true);
        setProducts([]);
        setDrafts({});
        return;
      }

      const response = await fetch("/api/admin/products", {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        cache: "no-store",
      });

      const result = await response.json().catch(() => ({}));

      if (response.status === 401) {
        setSignedOut(true);
        setProducts([]);
        setDrafts({});
        return;
      }

      if (response.status === 403) {
        setForbidden(true);
        setProducts([]);
        setDrafts({});
        return;
      }

      if (!response.ok) {
        throw new Error(
          result.error || `Unable to load products (${response.status}).`
        );
      }

      if (!Array.isArray(result.products)) {
        throw new Error("Unexpected products API response.");
      }

      const received: Product[] = result.products.map(
        (item: Record<string, unknown>) => ({
          id: String(item.id ?? ""),
          name: String(item.name ?? "Unnamed product"),
          price: Number(item.price ?? 0),
          original_price:
            item.original_price == null
              ? null
              : Number(item.original_price),
          image: String(item.image ?? ""),
          category: String(item.category ?? "Uncategorised"),
          is_on_sale: item.is_on_sale === true,
          is_out_of_stock: item.is_out_of_stock === true,
        })
      );

      setProducts(received);

      const nextDrafts: Record<string, ProductDraft> = {};

      for (const product of received) {
        nextDrafts[product.id] = {
          price: String(product.price),
          original_price:
            product.original_price == null
              ? ""
              : String(product.original_price),
          is_on_sale: product.is_on_sale,
          is_out_of_stock: product.is_out_of_stock,
        };
      }

      setDrafts(nextDrafts);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load products."
      );
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    void loadProducts();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        setSignedOut(true);
        setProducts([]);
        setDrafts({});
      } else if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        void loadProducts();
      }
    });

    return () => subscription.unsubscribe();
  }, [loadProducts, supabase]);

  const categories = useMemo(
    () =>
      Array.from(
        new Set(products.map((product) => product.category).filter(Boolean))
      ).sort((a, b) => a.localeCompare(b)),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();

    return products.filter((product) => {
      const matchesSearch =
        !term ||
        product.name.toLowerCase().includes(term) ||
        product.category.toLowerCase().includes(term) ||
        product.id.toLowerCase().includes(term);

      const matchesCategory =
        categoryFilter === "all" || product.category === categoryFilter;

      return matchesSearch && matchesCategory;
    });
  }, [products, search, categoryFilter]);

  const changedProducts = products.filter((product) => {
    const draft = drafts[product.id];
    if (!draft) return false;

    return (
      draft.price !== String(product.price) ||
      draft.original_price !== String(product.original_price ?? "") ||
      draft.is_on_sale !== product.is_on_sale ||
      draft.is_out_of_stock !== product.is_out_of_stock
    );
  }).length;

  const saleCount = products.filter(
    (product) => product.is_on_sale && !product.is_out_of_stock
  ).length;

  const outOfStockCount = products.filter(
    (product) => product.is_out_of_stock
  ).length;

  const hasChanges = (product: Product) => {
    const draft = drafts[product.id];
    if (!draft) return false;

    return (
      draft.price !== String(product.price) ||
      draft.original_price !== String(product.original_price ?? "") ||
      draft.is_on_sale !== product.is_on_sale ||
      draft.is_out_of_stock !== product.is_out_of_stock
    );
  };

  const updateDraft = (
    id: string,
    changes: Partial<ProductDraft>
  ) => {
    setDrafts((current) => ({
      ...current,
      [id]: {
        ...current[id],
        ...changes,
      },
    }));

    setError("");
    setNotice("");
  };

  const saveProduct = async (product: Product) => {
    const draft = drafts[product.id];
    if (!draft) return;

    const priceText = draft.price.trim();
    const mrpText = draft.original_price.trim();
    const price = Number(priceText);
    const original_price = Number(mrpText);

    if (
      !priceText ||
      !Number.isSafeInteger(price) ||
      price <= 0
    ) {
      setError(`Enter a valid selling price for ${product.name}.`);
      setNotice("");
      return;
    }

    if (
      !mrpText ||
      !Number.isSafeInteger(original_price) ||
      original_price <= 0
    ) {
      setError(`Enter a valid MRP for ${product.name}.`);
      setNotice("");
      return;
    }

    if (price > original_price) {
      setError(
        `Selling price for ${product.name} cannot be higher than its MRP.`
      );
      setNotice("");
      return;
    }

    if (!hasChanges(product)) {
      setNotice(`No changes to save for ${product.name}.`);
      setError("");
      return;
    }

    setSavingId(product.id);
    setError("");
    setNotice("");

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        setSignedOut(true);
        return;
      }

      const response = await fetch("/api/admin/products", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: product.id,
          price,
          original_price,
          is_on_sale: draft.is_on_sale,
          is_out_of_stock: draft.is_out_of_stock,
        }),
        cache: "no-store",
      });

      const result = await response.json().catch(() => ({}));

      if (response.status === 401) {
        setSignedOut(true);
        return;
      }

      if (response.status === 403) {
        setForbidden(true);
        return;
      }

      if (!response.ok) {
        throw new Error(
          result.error || `Unable to save changes (${response.status}).`
        );
      }

      const updated = result.product as Partial<Product>;

      const savedProduct: Product = {
        ...product,
        price: Number(updated.price ?? price),
        original_price: Number(updated.original_price ?? original_price),
        is_on_sale: updated.is_on_sale ?? draft.is_on_sale,
        is_out_of_stock:
          updated.is_out_of_stock ?? draft.is_out_of_stock,
      };

      setProducts((current) =>
        current.map((item) =>
          item.id === product.id ? savedProduct : item
        )
      );

      setDrafts((current) => ({
        ...current,
        [product.id]: {
          price: String(savedProduct.price),
          original_price: String(savedProduct.original_price),
          is_on_sale: savedProduct.is_on_sale,
          is_out_of_stock: savedProduct.is_out_of_stock,
        },
      }));

      setNotice(`${product.name} saved successfully.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save product."
      );
    } finally {
      setSavingId(null);
    }
  };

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
            <div className="breadcrumb">ADMIN <span>/</span> PRODUCTS</div>
            <h1>Products</h1>
            <p className="subtitle">
              Update product prices and availability.
            </p>
          </div>

          <div className="header-actions">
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
            <span>Total products</span>
            <strong>{loading ? "—" : products.length}</strong>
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
            <span>Unsaved changes</span>
            <strong className={changedProducts > 0 ? "blue-text" : ""}>
              {loading ? "—" : changedProducts}
            </strong>
          </div>
        </section>

        <section className="catalogue">
          <div className="catalogue-heading">
            <div>
              <h2>Manage catalogue</h2>
              <p>Change MRP, selling price and product availability.</p>
            </div>
            <span className="product-count">
              {filteredProducts.length} products
            </span>
          </div>

          <div className="filters">
            <input
              type="search"
              className="search-input"
              placeholder="Search products..."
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
          </div>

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

          {loading ? (
            <div className="empty-state">
              <div className="loader" />
              <strong>Loading products...</strong>
              <span>Please wait while your catalogue loads.</span>
            </div>
          ) : products.length === 0 ? (
            <div className="empty-state">
              <strong>No products found</strong>
              <span>Your catalogue is currently empty.</span>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="empty-state">
              <strong>No matching products</strong>
              <span>Try another search or category.</span>
              <button
                type="button"
                className="clear-button"
                onClick={() => {
                  setSearch("");
                  setCategoryFilter("all");
                }}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="product-list">
              {filteredProducts.map((product) => {
                const draft = drafts[product.id];
                if (!draft) return null;

                const changed = hasChanges(product);
                const saving = savingId === product.id;
                const price = Number(draft.price);
                const mrp = Number(draft.original_price);
                const validPrices =
                  Number.isSafeInteger(price) &&
                  Number.isSafeInteger(mrp) &&
                  price > 0 &&
                  mrp > 0 &&
                  price <= mrp;

                const discount = validPrices
                  ? getDiscount(mrp, price)
                  : 0;

                return (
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
                          {draft.is_out_of_stock ? (
                            <span className="badge unavailable">
                              Out of Stock
                            </span>
                          ) : draft.is_on_sale ? (
                            <span className="badge sale">
                              On Sale
                            </span>
                          ) : null}

                          {changed && (
                            <span className="badge pending">Unsaved</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="price-section">
                      <div className="section-label">PRODUCT PRICING</div>

                      <div className="price-grid">
                        <label className="price-field">
                          <span>MRP</span>
                          <div className="input-wrap">
                            <span>₹</span>
                            <input
                              type="number"
                              min="1"
                              step="1"
                              inputMode="numeric"
                              value={draft.original_price}
                              onChange={(event) =>
                                updateDraft(product.id, {
                                  original_price: event.target.value,
                                })
                              }
                              placeholder="Enter MRP"
                              aria-label={`MRP for ${product.name}`}
                            />
                          </div>
                        </label>

                        <label className="price-field">
                          <span>Selling Price</span>
                          <div className="input-wrap selling-input">
                            <span>₹</span>
                            <input
                              type="number"
                              min="1"
                              step="1"
                              inputMode="numeric"
                              value={draft.price}
                              onChange={(event) =>
                                updateDraft(product.id, {
                                  price: event.target.value,
                                })
                              }
                              placeholder="Enter price"
                              aria-label={`Selling price for ${product.name}`}
                            />
                          </div>
                        </label>
                      </div>

                      <div className="discount-line">
                        <span>Discount</span>
                        <strong>
                          {validPrices ? `${discount}% OFF` : "Check prices"}
                        </strong>
                        <span className="saving-text">
                          {validPrices && discount > 0
                            ? `Customer saves ${money(mrp - price)}`
                            : "No discount"}
                        </span>
                      </div>
                    </div>

                    <div className="settings-section">
                      <div className="section-label">PRODUCT SETTINGS</div>

                      <label className="setting-row">
                        <span>
                          <strong>Sale label</strong>
                          <small>Show the On Sale label</small>
                        </span>
                        <input
                          type="checkbox"
                          checked={draft.is_on_sale}
                          onChange={(event) =>
                            updateDraft(product.id, {
                              is_on_sale: event.target.checked,
                            })
                          }
                        />
                      </label>

                      <label className="setting-row">
                        <span>
                          <strong>Out of Stock</strong>
                          <small>Prevent customers from buying</small>
                        </span>
                        <input
                          type="checkbox"
                          checked={draft.is_out_of_stock}
                          onChange={(event) =>
                            updateDraft(product.id, {
                              is_out_of_stock: event.target.checked,
                            })
                          }
                        />
                      </label>
                    </div>

                    <div className="save-area">
                      <div className={changed ? "save-status changed" : "save-status"}>
                        <span className="status-dot" />
                        {changed ? "Unsaved changes" : "All changes saved"}
                      </div>

                      <button
                        type="button"
                        className="save-button"
                        disabled={saving || !changed}
                        onClick={() => void saveProduct(product)}
                      >
                        {saving ? "Saving..." : "Save Changes"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <footer className="footer">
          PALMYRA ADMIN <span>PRODUCT MANAGEMENT</span>
        </footer>
      </div>

      <style jsx>{styles}</style>
    </main>
  );
}

const styles = `
  .products-page {
    width: 100%;
    min-height: 100%;
    color: #f1f4f8;
    font-family: inherit;
  }

  .page-inner {
    width: 100%;
    max-width: 1250px;
    margin: 0 auto;
  }

  .page-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 18px;
    margin-bottom: 22px;
  }

  .breadcrumb {
    margin-bottom: 9px;
    color: #8e9bad;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 1.5px;
  }

  .breadcrumb span {
    padding: 0 5px;
    color: #566273;
  }

  .page-header h1 {
    margin: 0;
    font-size: clamp(27px, 4vw, 35px);
    font-weight: 750;
    letter-spacing: -1px;
  }

  .subtitle {
    margin: 7px 0 0;
    color: #9aa5b4;
    font-size: 13px;
  }

  .header-actions {
    display: flex;
    gap: 9px;
  }

  .secondary-button,
  .refresh-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 42px;
    padding: 0 14px;
    border: 1px solid #384456;
    border-radius: 9px;
    background: #1b2430;
    color: #e7edf5;
    font: inherit;
    font-size: 12px;
    font-weight: 650;
    text-decoration: none;
    cursor: pointer;
  }

  .refresh-button {
    border-color: #3478e5;
    background: #2563c7;
    color: white;
  }

  .refresh-button:disabled {
    opacity: .6;
    cursor: wait;
  }

  .summary-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 20px;
  }

  .summary-card {
    display: flex;
    flex-direction: column;
    gap: 11px;
    padding: 17px;
    border: 1px solid #303b4a;
    border-radius: 12px;
    background: #19212c;
  }

  .summary-card span {
    color: #a3afbd;
    font-size: 11px;
  }

  .summary-card strong {
    color: #f4f7fb;
    font-size: 27px;
    line-height: 1;
  }

  .summary-card strong.blue-text {
    color: #65a4ff;
  }

  .catalogue {
    overflow: hidden;
    border: 1px solid #303b4a;
    border-radius: 13px;
    background: #171f29;
  }

  .catalogue-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 20px;
    border-bottom: 1px solid #303b4a;
  }

  .catalogue-heading h2 {
    margin: 0;
    font-size: 18px;
    font-weight: 700;
  }

  .catalogue-heading p {
    margin: 6px 0 0;
    color: #9aa5b4;
    font-size: 12px;
    line-height: 1.5;
  }

  .product-count {
    flex-shrink: 0;
    color: #aab7c7;
    font-size: 11px;
  }

  .filters {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 210px;
    gap: 10px;
    padding: 15px 20px;
    border-bottom: 1px solid #303b4a;
  }

  .search-input,
  .category-select {
    width: 100%;
    min-width: 0;
    height: 43px;
    padding: 0 12px;
    border: 1px solid #3b4859;
    border-radius: 8px;
    outline: none;
    background: #111923;
    color: #f1f4f8;
    font: inherit;
    font-size: 13px;
  }

  .search-input::placeholder {
    color: #788697;
  }

  .search-input:focus,
  .category-select:focus {
    border-color: #4389ee;
    box-shadow: 0 0 0 3px rgba(59, 130, 246, .15);
  }

  .category-select option {
    background: #171f29;
  }

  .feedback {
    margin: 14px 20px 0;
    padding: 12px 14px;
    border: 1px solid;
    border-radius: 8px;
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
    gap: 13px;
    padding: 16px;
  }

  .product-card {
    min-width: 0;
    padding: 16px;
    border: 1px solid #354253;
    border-radius: 11px;
    background: #1c2632;
  }

  .product-top {
    display: flex;
    align-items: center;
    gap: 13px;
    min-width: 0;
    padding-bottom: 15px;
    border-bottom: 1px solid #354253;
  }

  .product-image {
    display: grid;
    flex: 0 0 76px;
    width: 76px;
    height: 82px;
    place-items: center;
    overflow: hidden;
    border: 1px solid #3b4859;
    border-radius: 9px;
    background: #121b26;
    color: #8fbaff;
    font-size: 22px;
    font-weight: 800;
  }

  .product-image img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .product-info {
    min-width: 0;
  }

  .category-label {
    color: #76aaff;
    font-size: 10px;
    font-weight: 750;
    letter-spacing: .8px;
    text-transform: uppercase;
  }

  .product-info h3 {
    margin: 5px 0;
    color: #f3f6fa;
    font-size: 15px;
    line-height: 1.4;
    overflow-wrap: anywhere;
  }

  .product-id {
    color: #8390a0;
    font-size: 9px;
    overflow-wrap: anywhere;
  }

  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    margin-top: 8px;
  }

  .badge {
    display: inline-flex;
    align-items: center;
    min-height: 21px;
    padding: 2px 7px;
    border: 1px solid;
    border-radius: 5px;
    font-size: 9px;
    font-weight: 750;
  }

  .badge.sale {
    border-color: #315d92;
    background: #1b3452;
    color: #a8ceff;
  }

  .badge.unavailable {
    border-color: #82504e;
    background: #392321;
    color: #ffb7b0;
  }

  .badge.pending {
    border-color: #49658a;
    background: #24364d;
    color: #b5d1f8;
  }

  .price-section,
  .settings-section {
    padding: 15px 0;
    border-bottom: 1px solid #354253;
  }

  .section-label {
    margin-bottom: 12px;
    color: #9aa8b9;
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 1.2px;
  }

  .price-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }

  .price-field {
    display: flex;
    flex-direction: column;
    gap: 7px;
    min-width: 0;
  }

  .price-field > span {
    color: #dce4ed;
    font-size: 12px;
    font-weight: 650;
  }

  .input-wrap {
    display: flex;
    align-items: center;
    height: 49px;
    min-width: 0;
    padding: 0 11px;
    border: 1px solid #48576a;
    border-radius: 8px;
    background: #111923;
  }

  .input-wrap:focus-within {
    border-color: #4389ee;
    box-shadow: 0 0 0 3px rgba(59, 130, 246, .15);
  }

  .input-wrap > span {
    margin-right: 7px;
    color: #aab8c8;
    font-size: 14px;
  }

  .input-wrap input {
    width: 100%;
    min-width: 0;
    height: 100%;
    padding: 0;
    border: 0;
    outline: none;
    background: transparent;
    color: #f5f8fc;
    font: inherit;
    font-size: 17px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .input-wrap input::-webkit-inner-spin-button,
  .input-wrap input::-webkit-outer-spin-button {
    margin: 0;
    appearance: none;
  }

  .input-wrap input[type="number"] {
    appearance: textfield;
  }

  .selling-input {
    border-color: #3977c9;
    background: #14243a;
  }

  .discount-line {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 9px;
    margin-top: 12px;
    color: #a7b4c3;
    font-size: 11px;
  }

  .discount-line strong {
    color: #82b5ff;
    font-size: 13px;
  }

  .saving-text {
    color: #8e9cad;
  }

  .setting-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 51px;
    cursor: pointer;
  }

  .setting-row + .setting-row {
    border-top: 1px solid #303b4a;
  }

  .setting-row strong {
    display: block;
    color: #e5ebf2;
    font-size: 12px;
  }

  .setting-row small {
    display: block;
    margin-top: 4px;
    color: #8e9cad;
    font-size: 10px;
  }

  .setting-row input {
    flex: 0 0 auto;
    width: 22px;
    height: 22px;
    accent-color: #347ee5;
    cursor: pointer;
  }

  .save-area {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding-top: 15px;
  }

  .save-status {
    display: flex;
    align-items: center;
    gap: 7px;
    color: #8fb99d;
    font-size: 10px;
  }

  .save-status.changed {
    color: #91bcf5;
  }

  .status-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: currentColor;
  }

  .save-button {
    min-height: 44px;
    padding: 0 17px;
    border: 1px solid #3478e5;
    border-radius: 8px;
    background: #2563c7;
    color: white;
    font: inherit;
    font-size: 12px;
    font-weight: 750;
    cursor: pointer;
    transition: background .15s ease;
  }

  .save-button:hover:not(:disabled) {
    background: #3479df;
  }

  .save-button:disabled {
    border-color: #3b4859;
    background: #303b49;
    color: #8793a2;
    cursor: not-allowed;
  }

  .empty-state {
    display: flex;
    min-height: 220px;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 9px;
    padding: 25px;
    text-align: center;
  }

  .empty-state strong {
    color: #e9eef5;
    font-size: 14px;
  }

  .empty-state span {
    color: #94a1b1;
    font-size: 12px;
  }

  .loader {
    width: 25px;
    height: 25px;
    border: 3px solid #354253;
    border-top-color: #4389ee;
    border-radius: 50%;
    animation: spin .8s linear infinite;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  .clear-button {
    margin-top: 5px;
    border: 0;
    background: transparent;
    color: #83b5ff;
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }

  .footer {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    padding: 18px 2px;
    color: #8190a2;
    font-size: 9px;
    letter-spacing: 1px;
  }

  .footer span {
    color: #657487;
  }

  .access-card {
    max-width: 420px;
    margin: 50px auto;
    padding: 28px;
    border: 1px solid #354253;
    border-radius: 13px;
    background: #19212c;
    text-align: center;
  }

  .access-icon {
    display: grid;
    width: 48px;
    height: 48px;
    margin: 0 auto 15px;
    place-items: center;
    border: 1px solid #4389ee;
    border-radius: 12px;
    color: #83b5ff;
    font-size: 23px;
    font-weight: 800;
  }

  .eyebrow {
    color: #83b5ff;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 1.5px;
  }

  .access-card h1 {
    margin: 8px 0;
    font-size: 22px;
  }

  .muted {
    color: #9aa5b4;
    font-size: 12px;
    line-height: 1.7;
  }

  .access-card .primary-button {
    display: block;
    margin-top: 20px;
    padding: 13px;
    border-radius: 8px;
    background: #2563c7;
    color: white;
    font-size: 12px;
    font-weight: 700;
    text-decoration: none;
  }

  .back-link {
    display: inline-block;
    margin-top: 17px;
    color: #a9b7c8;
    font-size: 11px;
    text-decoration: none;
  }

  @media (max-width: 900px) {
    .product-list {
      grid-template-columns: 1fr;
    }

    .product-card {
      padding: 17px;
    }
  }

  @media (max-width: 600px) {
    .page-header {
      align-items: stretch;
      flex-direction: column;
    }

    .header-actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
    }

    .header-actions > * {
      width: 100%;
    }

    .summary-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 9px;
    }

    .summary-card {
      padding: 14px;
    }

    .summary-card strong {
      font-size: 24px;
    }

    .catalogue-heading {
      align-items: flex-start;
      padding: 16px;
    }

    .filters {
      grid-template-columns: 1fr;
      padding: 13px;
    }

    .product-list {
      padding: 10px;
      gap: 10px;
    }

    .product-card {
      padding: 14px;
    }

    .product-image {
      flex-basis: 68px;
      width: 68px;
      height: 74px;
    }

    .price-grid {
      gap: 8px;
    }

    .input-wrap {
      height: 52px;
      padding: 0 9px;
    }

    .input-wrap input {
      font-size: 18px;
    }

    .save-area {
      align-items: stretch;
      flex-direction: column;
      gap: 10px;
    }

    .save-status {
      min-height: 18px;
    }

    .save-button {
      width: 100%;
      min-height: 50px;
      font-size: 14px;
    }

    .footer {
      font-size: 8px;
    }
  }

  @media (max-width: 360px) {
    .product-top {
      align-items: flex-start;
    }

    .product-image {
      flex-basis: 58px;
      width: 58px;
      height: 64px;
    }

    .price-field > span {
      font-size: 11px;
    }

    .input-wrap input {
      font-size: 16px;
    }

    .discount-line {
      gap: 6px;
      font-size: 10px;
    }
  }
`;
