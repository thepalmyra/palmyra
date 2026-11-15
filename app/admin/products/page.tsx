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

const money = (value: number | null | undefined) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value ?? 0));

function discountPercent(mrp: number, price: number) {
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
        method: "GET",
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
        throw new Error("The products API returned an unexpected response.");
      }

      const received: Product[] = result.products.map(
        (product: Record<string, unknown>) => ({
          id: String(product.id ?? ""),
          name: String(product.name ?? "Unnamed product"),
          price: Number(product.price ?? 0),
          original_price:
            product.original_price == null
              ? null
              : Number(product.original_price),
          image: String(product.image ?? ""),
          category: String(product.category ?? "Uncategorised"),
          is_on_sale: product.is_on_sale === true,
          is_out_of_stock: product.is_out_of_stock === true,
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

  const totalProducts = products.length;
  const saleProducts = products.filter(
    (product) => product.is_on_sale && !product.is_out_of_stock
  ).length;
  const outOfStockProducts = products.filter(
    (product) => product.is_out_of_stock
  ).length;
  const changedProducts = products.filter((product) => {
    const draft = drafts[product.id];

    return (
      draft &&
      (draft.price !== String(product.price) ||
        draft.original_price !== String(product.original_price ?? "") ||
        draft.is_on_sale !== product.is_on_sale ||
        draft.is_out_of_stock !== product.is_out_of_stock)
    );
  }).length;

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

    setNotice("");
    setError("");
  };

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

  const saveProduct = async (product: Product) => {
    const draft = drafts[product.id];

    if (!draft) return;

    const priceText = draft.price.trim();
    const mrpText = draft.original_price.trim();
    const price = Number(priceText);
    const original_price = Number(mrpText);

    if (
      priceText === "" ||
      !Number.isSafeInteger(price) ||
      price <= 0
    ) {
      setError(`Enter a valid selling price for ${product.name}.`);
      setNotice("");
      return;
    }

    if (
      mrpText === "" ||
      !Number.isSafeInteger(original_price) ||
      original_price <= 0
    ) {
      setError(`Enter a valid MRP for ${product.name}.`);
      setNotice("");
      return;
    }

    if (price > original_price) {
      setError(
        `Selling price for ${product.name} cannot be greater than its MRP.`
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

      setNotice(`${product.name} has been updated successfully.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save product changes."
      );
    } finally {
      setSavingId(null);
    }
  };

  if (signedOut || forbidden) {
    return (
      <main className="products-page">
        <section className="access-card">
          <div className="access-mark">P</div>
          <p className="eyebrow">PALMYRA COMMERCE</p>
          <h1>
            {signedOut ? "Sign-in required" : "Administrator access only"}
          </h1>
          <p className="access-copy">
            {signedOut
              ? "Sign in with your administrator account to manage product pricing."
              : "Your signed-in account is not authorized to manage products."}
          </p>
          <Link href="/login?next=/admin/products" className="primary-button">
            Go to sign in <span>→</span>
          </Link>
          <Link href="/admin" className="quiet-link">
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
              <span>COMMERCE</span>
              <span className="breadcrumb-divider">/</span>
              <span>PRODUCTS</span>
            </div>
            <h1>Product management</h1>
            <p className="page-description">
              Manage product pricing, offers and availability from one place.
            </p>
          </div>

          <div className="header-actions">
            <Link href="/" className="secondary-button">
              <span>↗</span> View store
            </Link>
            <button
              type="button"
              className="primary-button refresh-button"
              onClick={() => void loadProducts()}
              disabled={loading}
            >
              <span className={loading ? "refresh-icon spinning" : "refresh-icon"}>
                ↻
              </span>
              {loading ? "Refreshing" : "Refresh"}
            </button>
          </div>
        </header>

        <section className="overview-grid">
          <article className="overview-card">
            <div className="overview-top">
              <span className="overview-label">TOTAL PRODUCTS</span>
              <span className="overview-icon">◇</span>
            </div>
            <strong className="overview-value">
              {loading ? "—" : totalProducts.toString().padStart(2, "0")}
            </strong>
            <span className="overview-foot">Products in your catalogue</span>
          </article>

          <article className="overview-card">
            <div className="overview-top">
              <span className="overview-label">ON SALE</span>
              <span className="overview-icon gold">%</span>
            </div>
            <strong className="overview-value">
              {loading ? "—" : saleProducts.toString().padStart(2, "0")}
            </strong>
            <span className="overview-foot">Products with sale enabled</span>
          </article>

          <article className="overview-card">
            <div className="overview-top">
              <span className="overview-label">OUT OF STOCK</span>
              <span className="overview-icon muted">○</span>
            </div>
            <strong className="overview-value">
              {loading ? "—" : outOfStockProducts.toString().padStart(2, "0")}
            </strong>
            <span className="overview-foot">Unavailable for checkout</span>
          </article>

          <article className="overview-card">
            <div className="overview-top">
              <span className="overview-label">UNSAVED CHANGES</span>
              <span className="overview-icon gold">✎</span>
            </div>
            <strong className="overview-value">
              {loading ? "—" : changedProducts.toString().padStart(2, "0")}
            </strong>
            <span className="overview-foot">Products waiting to be saved</span>
          </article>
        </section>

        <section className="management-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">YOUR CATALOGUE</p>
              <h2>Products</h2>
              <p className="panel-description">
                Edit MRP and selling price. Discounts are calculated automatically.
              </p>
            </div>
            <span className="catalogue-count">
              {filteredProducts.length}{" "}
              {filteredProducts.length === 1 ? "PRODUCT" : "PRODUCTS"}
            </span>
          </div>

          <div className="toolbar">
            <label className="search-box">
              <span className="search-icon">⌕</span>
              <input
                type="search"
                placeholder="Search products or category..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>

            <label className="filter-box">
              <span>Category</span>
              <select
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
              >
                <option value="all">All categories</option>
                {categories.map((category) => (
                  <option value={category} key={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {error && (
            <div className="feedback error-feedback" role="alert">
              <span>!</span>
              {error}
            </div>
          )}

          {notice && (
            <div className="feedback success-feedback" role="status">
              <span>✓</span>
              {notice}
            </div>
          )}

          {loading ? (
            <div className="loading-state">
              <div className="loader" />
              <strong>Loading your catalogue</strong>
              <span>Connecting securely to your product database...</span>
            </div>
          ) : products.length === 0 ? (
            <div className="empty-state">
              <span className="empty-symbol">◇</span>
              <h3>No products found</h3>
              <p>Your products will appear here once they are available.</p>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="empty-state">
              <span className="empty-symbol">⌕</span>
              <h3>No matching products</h3>
              <p>Try another search term or category.</p>
              <button
                type="button"
                className="text-button"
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
                const currentPrice = Number(draft.price);
                const currentMrp = Number(draft.original_price);
                const discount =
                  Number.isFinite(currentPrice) &&
                  Number.isFinite(currentMrp)
                    ? discountPercent(currentMrp, currentPrice)
                    : 0;

                return (
                  <article className="product-row" key={product.id}>
                    <div className="product-main">
                      <div className="product-image">
                        {product.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={product.image} alt={product.name} />
                        ) : (
                          <span>PALMYRA</span>
                        )}
                      </div>

                      <div className="product-identity">
                        <span className="product-category">
                          {product.category || "GENERAL"}
                        </span>
                        <h3>{product.name}</h3>
                        <span className="product-reference">
                          ID: {product.id}
                        </span>

                        <div className="product-badges">
                          {draft.is_out_of_stock ? (
                            <span className="status-badge unavailable">
                              Out of Stock
                            </span>
                          ) : draft.is_on_sale ? (
                            <span className="status-badge on-sale">
                              On Sale
                            </span>
                          ) : null}

                          {discount > 0 && (
                            <span className="discount-badge">
                              {discount}% OFF
                            </span>
                          )}
                          {changed && (
                            <span className="unsaved-badge">Unsaved</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="pricing-editor">
                      <label className="price-field">
                        <span className="field-heading">
                          MRP <span className="field-hint">Maximum retail price</span>
                        </span>
                        <span className="price-input-wrap">
                          <span className="rupee">₹</span>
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
                            aria-label={`MRP for ${product.name}`}
                            placeholder="Enter MRP"
                          />
                        </span>
                      </label>

                      <label className="price-field selling-field">
                        <span className="field-heading">
                          Selling price <span className="field-hint">Customer price</span>
                        </span>
                        <span className="price-input-wrap selling-input-wrap">
                          <span className="rupee">₹</span>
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
                            aria-label={`Selling price for ${product.name}`}
                            placeholder="Enter selling price"
                          />
                        </span>
                      </label>

                      <div className="discount-preview">
                        <span>Discount</span>
                        <strong>{discount}%</strong>
                        <small>
                          {discount > 0
                            ? `${money(currentMrp - currentPrice)} saved`
                            : "No discount"}
                        </small>
                      </div>
                    </div>

                    <div className="product-controls">
                      <label className="control-item">
                        <span>
                          <strong>Sale label</strong>
                          <small>Show On Sale</small>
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

                      <label className="control-item">
                        <span>
                          <strong>Availability</strong>
                          <small>Out of Stock</small>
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

                    <div className="product-save">
                      <span className={changed ? "save-state pending" : "save-state"}>
                        <span className="save-dot" />
                        {changed ? "Changes pending" : "Saved"}
                      </span>

                      <button
                        type="button"
                        className="save-button"
                        disabled={saving || !changed}
                        onClick={() => void saveProduct(product)}
                      >
                        {saving ? (
                          <>
                            <span className="button-spinner" />
                            Saving
                          </>
                        ) : (
                          <>
                            Save changes <span>→</span>
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <footer className="page-footer">
          <span>PALMYRA COMMERCE</span>
          <span>Product management</span>
        </footer>
      </div>

      <style jsx>{styles}</style>
    </main>
  );
}

const styles = `
  .products-page {
    min-height: 100%;
    width: 100%;
    color: #f3f0e9;
    font-family: inherit;
  }

  .page-inner {
    width: 100%;
    max-width: 1500px;
    margin: 0 auto;
  }

  .page-header {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 24px;
    margin-bottom: 30px;
  }

  .breadcrumb {
    display: flex;
    align-items: center;
    gap: 9px;
    margin-bottom: 13px;
    color: #c7ad77;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 1.8px;
  }

  .breadcrumb-divider {
    color: #57534a;
  }

  .page-header h1 {
    margin: 0;
    color: #f5f1e8;
    font-size: clamp(28px, 3.2vw, 38px);
    font-weight: 700;
    letter-spacing: -1.5px;
  }

  .page-description {
    margin: 9px 0 0;
    color: #918d83;
    font-size: 13px;
    line-height: 1.7;
  }

  .header-actions {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .primary-button,
  .secondary-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 9px;
    min-height: 42px;
    padding: 0 16px;
    border-radius: 9px;
    font-size: 12px;
    font-weight: 700;
    text-decoration: none;
    cursor: pointer;
    transition: 160ms ease;
  }

  .primary-button {
    border: 1px solid #d5b879;
    background: #d5b879;
    color: #17150f;
  }

  .primary-button:hover {
    border-color: #e7ce99;
    background: #e7ce99;
  }

  .primary-button:disabled {
    opacity: 0.6;
    cursor: wait;
  }

  .secondary-button {
    border: 1px solid #39372f;
    background: #171714;
    color: #e7e1d5;
  }

  .secondary-button:hover {
    border-color: #8e7951;
    background: #201e18;
  }

  .refresh-icon {
    display: inline-block;
    font-size: 18px;
    line-height: 1;
  }

  .spinning {
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  .overview-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 13px;
    margin-bottom: 26px;
  }

  .overview-card {
    min-width: 0;
    padding: 18px 19px;
    border: 1px solid #302e27;
    border-radius: 13px;
    background: linear-gradient(145deg, #1a1915, #141411);
  }

  .overview-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .overview-label {
    color: #969184;
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 1.35px;
  }

  .overview-icon {
    display: grid;
    width: 28px;
    height: 28px;
    place-items: center;
    border: 1px solid #484237;
    border-radius: 8px;
    color: #ded6c4;
    font-size: 17px;
  }

  .overview-icon.gold {
    border-color: #665535;
    background: #2a2418;
    color: #dfc185;
  }

  .overview-icon.muted {
    color: #a7a193;
  }

  .overview-value {
    display: block;
    margin-top: 15px;
    color: #f5f0e5;
    font-size: 30px;
    font-weight: 700;
    letter-spacing: -1px;
    font-variant-numeric: tabular-nums;
  }

  .overview-foot {
    display: block;
    margin-top: 5px;
    color: #858176;
    font-size: 11px;
  }

  .management-panel {
    overflow: hidden;
    border: 1px solid #302e27;
    border-radius: 15px;
    background: #151512;
  }

  .panel-heading {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 15px;
    padding: 23px 24px 20px;
    border-bottom: 1px solid #302e27;
  }

  .eyebrow {
    margin: 0 0 8px;
    color: #c7ad77;
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 1.8px;
  }

  .panel-heading h2 {
    margin: 0;
    color: #f2eee5;
    font-size: 21px;
    font-weight: 700;
    letter-spacing: -0.5px;
  }

  .panel-description {
    margin: 7px 0 0;
    color: #918d83;
    font-size: 12px;
    line-height: 1.6;
  }

  .catalogue-count {
    padding: 7px 10px;
    border: 1px solid #39362c;
    border-radius: 7px;
    color: #c5b991;
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 1px;
  }

  .toolbar {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 17px 24px;
    border-bottom: 1px solid #302e27;
  }

  .search-box {
    display: flex;
    align-items: center;
    flex: 1;
    min-width: 180px;
    height: 42px;
    padding: 0 12px;
    border: 1px solid #38362f;
    border-radius: 8px;
    background: #10100e;
  }

  .search-icon {
    margin-right: 9px;
    color: #b9a06d;
    font-size: 21px;
  }

  .search-box input {
    width: 100%;
    min-width: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: #f2eee5;
    font: inherit;
    font-size: 12px;
  }

  .search-box input::placeholder {
    color: #706d64;
  }

  .filter-box {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 42px;
    padding: 0 12px;
    border: 1px solid #38362f;
    border-radius: 8px;
    background: #10100e;
  }

  .filter-box span {
    color: #8d897e;
    font-size: 11px;
  }

  .filter-box select {
    max-width: 180px;
    border: 0;
    outline: 0;
    background: transparent;
    color: #e8e1d4;
    font: inherit;
    font-size: 12px;
  }

  .filter-box option {
    background: #171714;
  }

  .feedback {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    margin: 16px 24px 0;
    padding: 12px 14px;
    border: 1px solid;
    border-radius: 8px;
    font-size: 12px;
    line-height: 1.6;
    overflow-wrap: anywhere;
  }

  .feedback > span {
    font-weight: 900;
  }

  .error-feedback {
    border-color: #70413d;
    background: #251816;
    color: #f0b4aa;
  }

  .success-feedback {
    border-color: #4b6247;
    background: #172019;
    color: #b9d5ad;
  }

  .product-list {
    padding: 0 24px;
  }

  .product-row {
    display: grid;
    grid-template-columns: minmax(210px, 1.15fr) minmax(300px, 1.5fr) minmax(160px, 0.8fr) 150px;
    align-items: center;
    gap: 20px;
    padding: 22px 0;
    border-bottom: 1px solid #302e27;
  }

  .product-row:last-child {
    border-bottom: 0;
  }

  .product-main {
    display: flex;
    align-items: center;
    gap: 14px;
    min-width: 0;
  }

  .product-image {
    display: grid;
    flex: 0 0 76px;
    width: 76px;
    height: 82px;
    place-items: center;
    overflow: hidden;
    border: 1px solid #39362e;
    border-radius: 9px;
    background: #201f1a;
    color: #b9a777;
    font-size: 8px;
    font-weight: 800;
    letter-spacing: 1px;
  }

  .product-image img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .product-identity {
    min-width: 0;
  }

  .product-category {
    color: #c5aa70;
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 1.2px;
    text-transform: uppercase;
  }

  .product-identity h3 {
    margin: 6px 0;
    color: #f1ede4;
    font-size: 14px;
    font-weight: 700;
    line-height: 1.45;
    overflow-wrap: anywhere;
  }

  .product-reference {
    display: block;
    color: #77746a;
    font-size: 9px;
    overflow-wrap: anywhere;
  }

  .product-badges {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    margin-top: 9px;
  }

  .status-badge,
  .discount-badge,
  .unsaved-badge {
    display: inline-flex;
    align-items: center;
    min-height: 20px;
    padding: 0 7px;
    border-radius: 5px;
    font-size: 9px;
    font-weight: 800;
  }

  .status-badge.on-sale {
    border: 1px solid #665638;
    background: #2a2418;
    color: #e2c98f;
  }

  .status-badge.unavailable {
    border: 1px solid #70413d;
    background: #281b18;
    color: #e8aaa0;
  }

  .discount-badge {
    border: 1px solid #455b43;
    background: #1b251a;
    color: #b7d5a8;
  }

  .unsaved-badge {
    border: 1px solid #665638;
    background: #2a2418;
    color: #e2c98f;
  }

  .pricing-editor {
    display: grid;
    grid-template-columns: 1fr 1fr 82px;
    align-items: end;
    gap: 9px;
    min-width: 0;
  }

  .price-field {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }

  .field-heading {
    display: flex;
    flex-direction: column;
    gap: 3px;
    color: #d8d2c6;
    font-size: 11px;
    font-weight: 700;
  }

  .field-hint {
    color: #77746a;
    font-size: 9px;
    font-weight: 400;
  }

  .price-input-wrap {
    display: flex;
    align-items: center;
    height: 39px;
    min-width: 0;
    padding: 0 9px;
    border: 1px solid #454137;
    border-radius: 7px;
    background: #10100e;
    transition: border-color 150ms ease;
  }

  .price-input-wrap:focus-within {
    border-color: #c6a76c;
    box-shadow: 0 0 0 2px rgba(198, 167, 108, 0.1);
  }

  .selling-input-wrap {
    border-color: #655638;
    background: #1c1a14;
  }

  .rupee {
    margin-right: 5px;
    color: #b6a47e;
    font-size: 12px;
  }

  .price-input-wrap input {
    width: 100%;
    min-width: 0;
    padding: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: #f2eee5;
    font: inherit;
    font-size: 13px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .price-input-wrap input::-webkit-inner-spin-button,
  .price-input-wrap input::-webkit-outer-spin-button {
    margin: 0;
    appearance: none;
  }

  .price-input-wrap input[type="number"] {
    appearance: textfield;
  }

  .discount-preview {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding-bottom: 2px;
  }

  .discount-preview > span {
    color: #858176;
    font-size: 9px;
  }

  .discount-preview strong {
    color: #c8b17d;
    font-size: 18px;
    font-variant-numeric: tabular-nums;
  }

  .discount-preview small {
    color: #77746a;
    font-size: 9px;
    white-space: nowrap;
  }

  .product-controls {
    display: grid;
    gap: 11px;
  }

  .control-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    cursor: pointer;
  }

  .control-item strong {
    display: block;
    color: #ded8cc;
    font-size: 10px;
    font-weight: 700;
  }

  .control-item small {
    display: block;
    margin-top: 3px;
    color: #77746a;
    font-size: 9px;
  }

  .control-item input {
    flex: 0 0 auto;
    width: 16px;
    height: 16px;
    margin: 0;
    accent-color: #c9ad74;
    cursor: pointer;
  }

  .product-save {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 11px;
  }

  .save-state {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: #8caa82;
    font-size: 9px;
    white-space: nowrap;
  }

  .save-state.pending {
    color: #d8bd81;
  }

  .save-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
  }

  .save-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-width: 130px;
    min-height: 37px;
    padding: 0 12px;
    border: 1px solid #c7a96e;
    border-radius: 7px;
    background: #c7a96e;
    color: #17140e;
    font: inherit;
    font-size: 10px;
    font-weight: 800;
    cursor: pointer;
    transition: 150ms ease;
  }

  .save-button:hover:not(:disabled) {
    border-color: #e1c78f;
    background: #e1c78f;
  }

  .save-button:disabled {
    border-color: #38362e;
    background: #24231e;
    color: #77746a;
    cursor: not-allowed;
  }

  .button-spinner {
    width: 11px;
    height: 11px;
    border: 2px solid rgba(20, 18, 13, 0.25);
    border-top-color: #17140e;
    border-radius: 50%;
    animation: spin 0.7s linear infinite;
  }

  .loading-state,
  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 260px;
    padding: 35px 20px;
    text-align: center;
  }

  .loader {
    width: 27px;
    height: 27px;
    margin-bottom: 17px;
    border: 2px solid #39362e;
    border-top-color: #c7a96e;
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  .loading-state strong,
  .empty-state h3 {
    margin: 0;
    color: #eee8dc;
    font-size: 14px;
  }

  .loading-state span,
  .empty-state p {
    margin: 8px 0 0;
    color: #858176;
    font-size: 11px;
    line-height: 1.7;
  }

  .empty-symbol {
    margin-bottom: 12px;
    color: #c7a96e;
    font-size: 28px;
  }

  .text-button {
    margin-top: 16px;
    border: 0;
    background: transparent;
    color: #d6b979;
    font: inherit;
    font-size: 11px;
    cursor: pointer;
  }

  .page-footer {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 20px 2px;
    color: #706d63;
    font-size: 9px;
    letter-spacing: 1.1px;
  }

  .access-card {
    width: 100%;
    max-width: 430px;
    margin: 70px auto;
    padding: 34px;
    border: 1px solid #39362e;
    border-radius: 15px;
    background: #171714;
    text-align: center;
  }

  .access-mark {
    display: grid;
    width: 48px;
    height: 48px;
    margin: 0 auto 18px;
    place-items: center;
    border: 1px solid #c7a96e;
    border-radius: 13px;
    color: #d8bd81;
    font-size: 25px;
    font-weight: 800;
  }

  .access-card h1 {
    margin: 0;
    color: #f1ede4;
    font-size: 23px;
  }

  .access-copy {
    margin: 12px 0 0;
    color: #969184;
    font-size: 12px;
    line-height: 1.7;
  }

  .access-card .primary-button {
    width: 100%;
    margin-top: 24px;
  }

  .quiet-link {
    display: block;
    margin-top: 17px;
    color: #aaa394;
    font-size: 11px;
    text-decoration: none;
  }

  @media (max-width: 1250px) {
    .product-row {
      grid-template-columns: minmax(190px, 1fr) minmax(280px, 1.35fr);
      gap: 20px;
    }

    .product-controls {
      grid-column: 1;
      grid-row: 2;
      grid-template-columns: 1fr 1fr;
    }

    .product-save {
      grid-column: 2;
      grid-row: 2;
      flex-direction: row;
      align-items: center;
      justify-content: flex-end;
    }
  }

  @media (max-width: 800px) {
    .overview-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .product-row {
      grid-template-columns: 1fr;
      gap: 18px;
    }

    .product-controls {
      grid-column: auto;
      grid-row: auto;
    }

    .product-save {
      grid-column: auto;
      grid-row: auto;
      justify-content: space-between;
    }

    .pricing-editor {
      grid-template-columns: 1fr 1fr 82px;
    }
  }

  @media (max-width: 560px) {
    .page-header {
      align-items: stretch;
    }

    .header-actions {
      width: 100%;
    }

    .header-actions > * {
      flex: 1;
    }

    .overview-grid {
      gap: 9px;
    }

    .overview-card {
      padding: 14px;
    }

    .overview-value {
      font-size: 25px;
    }

    .toolbar {
      align-items: stretch;
      flex-direction: column;
      padding: 14px;
    }

    .filter-box {
      justify-content: space-between;
    }

    .filter-box select {
      max-width: 65%;
    }

    .panel-heading {
      padding: 18px 15px;
    }

    .product-list {
      padding: 0 15px;
    }

    .pricing-editor {
      grid-template-columns: 1fr 1fr;
    }

    .discount-preview {
      grid-column: 1 / -1;
      flex-direction: row;
      align-items: center;
      gap: 9px;
      padding: 7px 0 0;
    }

    .discount-preview strong {
      font-size: 14px;
    }

    .product-controls {
      grid-template-columns: 1fr 1fr;
    }

    .product-save {
      align-items: stretch;
      flex-direction: column;
    }

    .save-button {
      width: 100%;
    }

    .page-footer {
      font-size: 8px;
    }
  }

  @media (max-width: 360px) {
    .product-controls {
      grid-template-columns: 1fr;
    }

    .overview-label {
      font-size: 8px;
    }
  }
`;