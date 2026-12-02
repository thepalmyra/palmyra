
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
  if (mrp <= 0 || price < 0 || price > mrp) return 0;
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
  const [availabilityFilter, setAvailabilityFilter] = useState("all");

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

  const hasChanges = useCallback(
    (product: Product) => {
      const draft = drafts[product.id];
      if (!draft) return false;

      return (
        draft.price !== String(product.price) ||
        draft.original_price !== String(product.original_price ?? "") ||
        draft.is_on_sale !== product.is_on_sale ||
        draft.is_out_of_stock !== product.is_out_of_stock
      );
    },
    [drafts]
  );

  const changedProducts = products.filter(hasChanges).length;

  const saleCount = products.filter(
    (product) => product.is_on_sale && !product.is_out_of_stock
  ).length;

  const outOfStockCount = products.filter(
    (product) => product.is_out_of_stock
  ).length;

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

      const matchesAvailability =
        availabilityFilter === "all" ||
        (availabilityFilter === "sale" &&
          product.is_on_sale &&
          !product.is_out_of_stock) ||
        (availabilityFilter === "out" && product.is_out_of_stock) ||
        (availabilityFilter === "unavailable" && !product.is_on_sale);

      return matchesSearch && matchesCategory && matchesAvailability;
    });
  }, [products, search, categoryFilter, availabilityFilter]);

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

    if (!priceText || !Number.isSafeInteger(price) || price <= 0) {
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

      const updated = result.product as Partial<Product> | undefined;

      const savedProduct: Product = {
        ...product,
        price: Number(updated?.price ?? price),
        original_price: Number(
          updated?.original_price ?? original_price
        ),
        is_on_sale: updated?.is_on_sale ?? draft.is_on_sale,
        is_out_of_stock:
          updated?.is_out_of_stock ?? draft.is_out_of_stock,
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
          original_price: String(savedProduct.original_price ?? ""),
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
          <div className="brand-mark">P</div>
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
            <div className="heading-row">
              <div className="heading-accent" />
              <div>
                <h1>Products</h1>
                <p className="subtitle">
                  Manage product pricing, offers and availability.
                </p>
              </div>
            </div>
          </div>

          <div className="header-actions">
            <Link href="/" className="secondary-button">
              View Store <span>↗</span>
            </Link>
            <button
              type="button"
              className="refresh-button"
              onClick={() => void loadProducts()}
              disabled={loading}
            >
              <span className="refresh-icon">↻</span>
              {loading ? "Loading..." : "Refresh"}
            </button>
          </div>
        </header>

        <section className="summary-grid">
          <div className="summary-card">
            <div className="summary-top">
              <span>Total products</span>
              <span className="summary-icon">▦</span>
            </div>
            <strong>{loading ? "—" : products.length}</strong>
            <small>Products in catalogue</small>
          </div>

          <div className="summary-card">
            <div className="summary-top">
              <span>On Sale</span>
              <span className="summary-icon red-icon">%</span>
            </div>
            <strong>{loading ? "—" : saleCount}</strong>
            <small>Available for customers</small>
          </div>

          <div className="summary-card">
            <div className="summary-top">
              <span>Out of Stock</span>
              <span className="summary-icon">!</span>
            </div>
            <strong>{loading ? "—" : outOfStockCount}</strong>
            <small>Currently unavailable</small>
          </div>

          <div className="summary-card">
            <div className="summary-top">
              <span>Unsaved changes</span>
              <span className="summary-icon red-icon">✎</span>
            </div>
            <strong className={changedProducts > 0 ? "red-text" : ""}>
              {loading ? "—" : changedProducts}
            </strong>
            <small>Changes waiting to be saved</small>
          </div>
        </section>

        <section className="catalogue">
          <div className="catalogue-heading">
            <div>
              <div className="section-kicker">CATALOGUE CONTROL</div>
              <h2>Manage your products</h2>
              <p>
                Edit MRP, selling price, discount and product availability.
              </p>
            </div>
            <span className="product-count">
              {filteredProducts.length}{" "}
              {filteredProducts.length === 1 ? "product" : "products"}
            </span>
          </div>

          <div className="filters">
            <label className="search-wrap">
              <span className="search-icon">⌕</span>
              <input
                type="search"
                placeholder="Search by product name or ID..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search products"
              />
            </label>

            <select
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

            <select
              value={availabilityFilter}
              onChange={(event) => setAvailabilityFilter(event.target.value)}
              aria-label="Filter by availability"
            >
              <option value="all">All availability</option>
              <option value="sale">On Sale</option>
              <option value="out">Out of Stock</option>
              <option value="unavailable">Sale label off</option>
            </select>
          </div>

          {error && (
            <div className="feedback error" role="alert">
              <strong>Something went wrong</strong>
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="feedback success" role="status">
              <span className="feedback-check">✓</span>
              {notice}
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
              <span>Try another search or filter.</span>
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  setSearch("");
                  setCategoryFilter("all");
                  setAvailabilityFilter("all");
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
                          <span className="image-placeholder">P</span>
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
                            <span className="badge sale">On Sale</span>
                          ) : (
                            <span className="badge inactive">
                              Sale label off
                            </span>
                          )}

                          {changed && (
                            <span className="badge pending">Unsaved</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="price-section">
                      <div className="section-heading">
                        <span className="section-number">01</span>
                        <div>
                          <strong>Product pricing</strong>
                          <small>Set the MRP and customer selling price</small>
                        </div>
                      </div>

                      <div className="price-grid">
                        <label className="price-field">
                          <span>MRP</span>
                          <div className="input-wrap">
                            <span className="currency">₹</span>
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
                          <span>Selling price</span>
                          <div className="input-wrap selling-input">
                            <span className="currency">₹</span>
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

                      <div className="discount-panel">
                        <div>
                          <small>Customer discount</small>
                          <strong>
                            {validPrices ? `${discount}% OFF` : "Check prices"}
                          </strong>
                        </div>
                        <div className="discount-saving">
                          {validPrices && discount > 0
                            ? `Customer saves ${money(mrp - price)}`
                            : "No discount"}
                        </div>
                      </div>
                    </div>

                    <div className="settings-section">
                      <div className="section-heading">
                        <span className="section-number">02</span>
                        <div>
                          <strong>Availability and offers</strong>
                          <small>Control how this product appears in Store</small>
                        </div>
                      </div>

                      <label className="setting-row">
                        <span>
                          <strong>Show On Sale label</strong>
                          <small>Display the sale label on the product</small>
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
                          <small>Prevent customers from purchasing</small>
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
                        {saving ? "Saving..." : "Save changes"}
                        {!saving && <span>→</span>}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <footer className="footer">
          <span>PALMYRA ADMIN</span>
          <span>PRODUCT MANAGEMENT</span>
        </footer>
      </div>

      <style jsx>{styles}</style>
    </main>
  );
}

const styles = `
  .products-page {
    --page-bg: #090909;
    --panel: #111111;
    --panel-raised: #171717;
    --panel-soft: #1d1d1d;
    --line: #303030;
    --line-soft: #252525;
    --white: #ffffff;
    --muted: #a1a1a1;
    --subtle: #737373;
    --red: #e21b2d;
    --red-dark: #a90f20;
    width: 100%;
    min-height: 100%;
    color: var(--white);
    font-family: inherit;
  }

  .page-inner {
    width: 100%;
    max-width: 1320px;
    margin: 0 auto;
  }

  .page-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 22px;
    margin-bottom: 25px;
  }

  .breadcrumb {
    margin-bottom: 13px;
    color: #929292;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 1.7px;
  }

  .breadcrumb span {
    padding: 0 7px;
    color: var(--red);
  }

  .heading-row {
    display: flex;
    align-items: stretch;
    gap: 13px;
  }

  .heading-accent {
    width: 4px;
    min-height: 48px;
    border-radius: 5px;
    background: var(--red);
  }

  .page-header h1 {
    margin: 0;
    font-size: clamp(28px, 4vw, 38px);
    font-weight: 800;
    letter-spacing: -1.2px;
  }

  .subtitle {
    margin: 7px 0 0;
    color: #a0a0a0;
    font-size: 13px;
  }

  .header-actions {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .secondary-button,
  .refresh-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 9px;
    min-height: 43px;
    padding: 0 16px;
    border: 1px solid #444;
    border-radius: 8px;
    background: #151515;
    color: #fff;
    font: inherit;
    font-size: 12px;
    font-weight: 700;
    text-decoration: none;
    cursor: pointer;
    transition: border-color .15s ease, background .15s ease;
  }

  .secondary-button:hover {
    border-color: #777;
    background: #202020;
  }

  .refresh-button {
    border-color: var(--red);
    background: var(--red);
    color: #fff;
  }

  .refresh-button:hover:not(:disabled) {
    border-color: #ff3345;
    background: #c91527;
  }

  .refresh-button:disabled {
    opacity: .6;
    cursor: wait;
  }

  .refresh-icon {
    font-size: 18px;
    line-height: 1;
  }

  .summary-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 13px;
    margin-bottom: 22px;
  }

  .summary-card {
    min-width: 0;
    padding: 17px 18px;
    border: 1px solid var(--line);
    border-radius: 11px;
    background: linear-gradient(145deg, #171717, #101010);
  }

  .summary-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .summary-top > span:first-child {
    color: #b5b5b5;
    font-size: 11px;
    font-weight: 600;
  }

  .summary-icon {
    display: grid;
    width: 28px;
    height: 28px;
    place-items: center;
    border: 1px solid #414141;
    border-radius: 7px;
    background: #202020;
    color: #eee;
    font-size: 14px;
    font-weight: 800;
  }

  .summary-icon.red-icon {
    border-color: #6d2028;
    background: #321317;
    color: #ff5362;
  }

  .summary-card > strong {
    display: block;
    margin-top: 15px;
    color: #fff;
    font-size: 29px;
    font-weight: 800;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }

  .summary-card > strong.red-text {
    color: #ff4658;
  }

  .summary-card > small {
    display: block;
    margin-top: 8px;
    color: #777;
    font-size: 10px;
  }

  .catalogue {
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: #101010;
  }

  .catalogue-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding: 21px;
    border-bottom: 1px solid var(--line);
  }

  .section-kicker {
    margin-bottom: 8px;
    color: #f04454;
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 1.7px;
  }

  .catalogue-heading h2 {
    margin: 0;
    color: #fff;
    font-size: 19px;
    font-weight: 750;
  }

  .catalogue-heading p {
    margin: 6px 0 0;
    color: #999;
    font-size: 12px;
    line-height: 1.5;
  }

  .product-count {
    flex-shrink: 0;
    padding: 7px 10px;
    border: 1px solid #3b3b3b;
    border-radius: 6px;
    background: #1a1a1a;
    color: #ddd;
    font-size: 10px;
    font-weight: 700;
  }

  .filters {
    display: grid;
    grid-template-columns: minmax(200px, 1fr) minmax(145px, 190px) minmax(145px, 190px);
    gap: 10px;
    padding: 15px 20px;
    border-bottom: 1px solid var(--line);
  }

  .search-wrap {
    display: flex;
    align-items: center;
    gap: 9px;
    min-width: 0;
    height: 43px;
    padding: 0 12px;
    border: 1px solid #3c3c3c;
    border-radius: 7px;
    background: #090909;
  }

  .search-icon {
    color: #999;
    font-size: 22px;
    line-height: 1;
  }

  .search-wrap input {
    width: 100%;
    min-width: 0;
    height: 100%;
    border: 0;
    outline: 0;
    background: transparent;
    color: #fff;
    font: inherit;
    font-size: 12px;
  }

  .search-wrap input::placeholder {
    color: #777;
  }

  .filters select {
    width: 100%;
    min-width: 0;
    height: 43px;
    padding: 0 11px;
    border: 1px solid #3c3c3c;
    border-radius: 7px;
    outline: 0;
    background: #090909;
    color: #eee;
    font: inherit;
    font-size: 11px;
  }

  .search-wrap:focus-within,
  .filters select:focus {
    border-color: var(--red);
    box-shadow: 0 0 0 2px rgba(226, 27, 45, .13);
  }

  .filters select option {
    background: #111;
    color: #fff;
  }

  .feedback {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    margin: 14px 20px 0;
    padding: 12px 14px;
    border: 1px solid;
    border-radius: 7px;
    font-size: 12px;
    line-height: 1.6;
    overflow-wrap: anywhere;
  }

  .feedback.error {
    flex-direction: column;
    gap: 3px;
    border-color: #8a3039;
    background: #281114;
    color: #ffb6bd;
  }

  .feedback.success {
    align-items: center;
    border-color: #565656;
    background: #1b1b1b;
    color: #eee;
  }

  .feedback-check {
    color: #ff5362;
    font-weight: 900;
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
    border: 1px solid #343434;
    border-radius: 10px;
    background: linear-gradient(145deg, #1a1a1a, #131313);
    transition: border-color .15s ease;
  }

  .product-card:hover {
    border-color: #555;
  }

  .product-top {
    display: flex;
    align-items: center;
    gap: 13px;
    min-width: 0;
    padding-bottom: 15px;
    border-bottom: 1px solid #333;
  }

  .product-image {
    display: grid;
    flex: 0 0 78px;
    width: 78px;
    height: 82px;
    place-items: center;
    overflow: hidden;
    border: 1px solid #393939;
    border-radius: 8px;
    background: #090909;
  }

  .product-image img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .image-placeholder {
    color: var(--red);
    font-size: 25px;
    font-weight: 900;
  }

  .product-info {
    min-width: 0;
  }

  .category-label {
    color: #ff5362;
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 1px;
    text-transform: uppercase;
  }

  .product-info h3 {
    margin: 5px 0;
    color: #fff;
    font-size: 15px;
    font-weight: 750;
    line-height: 1.4;
    overflow-wrap: anywhere;
  }

  .product-id {
    color: #777;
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
    padding: 2px 8px;
    border: 1px solid;
    border-radius: 5px;
    font-size: 9px;
    font-weight: 750;
  }

  .badge.sale {
    border-color: #8d202b;
    background: #351217;
    color: #ff8791;
  }

  .badge.unavailable {
    border-color: #666;
    background: #292929;
    color: #eee;
  }

  .badge.inactive {
    border-color: #555;
    background: #202020;
    color: #aaa;
  }

  .badge.pending {
    border-color: #8d202b;
    background: #351217;
    color: #ff8791;
  }

  .price-section,
  .settings-section {
    padding: 16px 0;
    border-bottom: 1px solid #333;
  }

  .section-heading {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 13px;
  }

  .section-number {
    display: grid;
    flex: 0 0 27px;
    width: 27px;
    height: 27px;
    place-items: center;
    border: 1px solid #70212a;
    border-radius: 6px;
    background: #2a1114;
    color: #ff5968;
    font-size: 9px;
    font-weight: 800;
  }

  .section-heading strong {
    display: block;
    color: #eee;
    font-size: 12px;
  }

  .section-heading small {
    display: block;
    margin-top: 3px;
    color: #858585;
    font-size: 10px;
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
    color: #ddd;
    font-size: 11px;
    font-weight: 700;
  }

  .input-wrap {
    display: flex;
    align-items: center;
    height: 47px;
    min-width: 0;
    padding: 0 11px;
    border: 1px solid #454545;
    border-radius: 7px;
    background: #090909;
  }

  .input-wrap:focus-within {
    border-color: var(--red);
    box-shadow: 0 0 0 2px rgba(226, 27, 45, .13);
  }

  .input-wrap .currency {
    margin-right: 7px;
    color: #aaa;
    font-size: 14px;
  }

  .input-wrap input {
    width: 100%;
    min-width: 0;
    height: 100%;
    padding: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: #fff;
    font: inherit;
    font-size: 17px;
    font-weight: 750;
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
    border-color: #8d202b;
    background: #1c0d0f;
  }

  .discount-panel {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 12px;
    padding: 11px 12px;
    border: 1px solid #3b2528;
    border-radius: 7px;
    background: #1d1113;
  }

  .discount-panel small {
    display: block;
    margin-bottom: 4px;
    color: #999;
    font-size: 9px;
  }

  .discount-panel strong {
    color: #ff6572;
    font-size: 15px;
    font-weight: 850;
  }

  .discount-saving {
    color: #c8c8c8;
    font-size: 10px;
    text-align: right;
  }

  .setting-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 53px;
    cursor: pointer;
  }

  .setting-row + .setting-row {
    border-top: 1px solid #303030;
  }

  .setting-row strong {
    display: block;
    color: #eee;
    font-size: 11px;
  }

  .setting-row small {
    display: block;
    margin-top: 4px;
    color: #858585;
    font-size: 10px;
  }

  .setting-row input {
    flex: 0 0 auto;
    width: 19px;
    height: 19px;
    accent-color: var(--red);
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
    color: #aaa;
    font-size: 10px;
  }

  .save-status.changed {
    color: #ff6875;
  }

  .status-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: currentColor;
  }

  .save-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    min-height: 42px;
    padding: 0 16px;
    border: 1px solid var(--red);
    border-radius: 7px;
    background: var(--red);
    color: #fff;
    font: inherit;
    font-size: 11px;
    font-weight: 800;
    cursor: pointer;
    transition: background .15s ease;
  }

  .save-button:hover:not(:disabled) {
    border-color: #ff3b4d;
    background: #c91427;
  }

  .save-button:disabled {
    border-color: #414141;
    background: #292929;
    color: #777;
    cursor: not-allowed;
  }

  .save-button span {
    font-size: 15px;
  }

  .empty-state {
    display: flex;
    min-height: 230px;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 9px;
    padding: 25px;
    text-align: center;
  }

  .empty-state strong {
    color: #eee;
    font-size: 14px;
  }

  .empty-state span {
    color: #888;
    font-size: 12px;
  }

  .loader {
    width: 27px;
    height: 27px;
    border: 3px solid #383838;
    border-top-color: var(--red);
    border-radius: 50%;
    animation: spin .8s linear infinite;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  .text-button {
    margin-top: 5px;
    border: 0;
    background: transparent;
    color: #ff5968;
    font: inherit;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
  }

  .footer {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    padding: 19px 2px;
    color: #888;
    font-size: 9px;
    font-weight: 750;
    letter-spacing: 1.4px;
  }

  .access-card {
    max-width: 430px;
    margin: 50px auto;
    padding: 30px;
    border: 1px solid #383838;
    border-radius: 12px;
    background: #141414;
    text-align: center;
  }

  .brand-mark {
    display: grid;
    width: 49px;
    height: 49px;
    margin: 0 auto 15px;
    place-items: center;
    border: 1px solid var(--red);
    border-radius: 10px;
    background: #281014;
    color: #ff5362;
    font-size: 24px;
    font-weight: 900;
  }

  .eyebrow {
    color: #ff5362;
    font-size: 10px;
    font-weight: 850;
    letter-spacing: 1.6px;
  }

  .access-card h1 {
    margin: 9px 0;
    color: #fff;
    font-size: 22px;
  }

  .muted {
    color: #aaa;
    font-size: 12px;
    line-height: 1.7;
  }

  .access-card .primary-button {
    display: block;
    margin-top: 20px;
    padding: 13px;
    border: 1px solid var(--red);
    border-radius: 7px;
    background: var(--red);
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

  @media (max-width: 900px) {
    .product-list {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 650px) {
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

    .summary-card > strong {
      font-size: 25px;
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
      min-height: 48px;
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

    .price-grid {
      gap: 7px;
    }

    .price-field > span {
      font-size: 10px;
    }

    .input-wrap {
      padding: 0 8px;
    }

    .input-wrap input {
      font-size: 15px;
    }

    .discount-saving {
      text-align: left;
    }

    .footer {
      font-size: 8px;
    }
  }
`;
