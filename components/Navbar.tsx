
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type { User } from "@supabase/supabase-js";
import { useCart } from "@/components/CartContext";
import { createClient } from "@/lib/supabase/client";

const mainLinks = [
  { label: "Home", href: "/" },
  { label: "Watch", href: "/watch" },
  { label: "Store", href: "/store" },
  { label: "Cart", href: "/cart" },
];

const secondaryLinks = [
  { label: "About Palmyra", href: "/about" },
  { label: "Privacy Policy", href: "/privacy-policy" },
  { label: "Terms & Conditions", href: "/terms-and-conditions" },
  { label: "Shipping Policy", href: "/shipping-policy" },
  { label: "Returns & Refunds", href: "/returns-refund" },
];

function SearchIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 4.5 4.5" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      className="h-6 w-6"
    >
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      className="h-6 w-6"
    >
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

function CartIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-6 w-6"
    >
      <path d="M3 4h2l2.2 11a2 2 0 0 0 2 1.6h8.5a2 2 0 0 0 1.9-1.5L22 8H6" />
      <circle cx="10" cy="21" r="1" />
      <circle cx="18" cy="21" r="1" />
    </svg>
  );
}

function UserIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
    >
      <path d="m7 10 5 5 5-5" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
    >
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

function isActivePath(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();

  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const { items, ready } = useCart();

  const cartCount = items.reduce(
    (total, item) => total + item.quantity,
    0
  );

  const memberName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split("@")[0] ||
    "My Profile";

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    async function loadUser() {
      const { data, error } = await supabase.auth.getUser();

      if (!active) return;

      setUser(error ? null : data.user);
      setAuthLoading(false);
    }

    void loadUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;

      setUser(session?.user ?? null);
      setAuthLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!menuOpen && !searchOpen) return;

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setSearchOpen(false);
      }
    }

    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("keydown", handleEscape);
    };
  }, [menuOpen, searchOpen]);

  useEffect(() => {
    if (searchOpen) {
      const timer = window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 150);

      return () => window.clearTimeout(timer);
    }
  }, [searchOpen]);

  useEffect(() => {
    setMenuOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  function closeMenu() {
    setMenuOpen(false);
  }

  function toggleSearch() {
    setMenuOpen(false);
    setSearchOpen((open) => !open);
  }

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const query = search.trim();

    if (!query) {
      searchInputRef.current?.focus();
      return;
    }

    setSearchOpen(false);
    setMenuOpen(false);

    router.push(`/search?q=${encodeURIComponent(query)}`);
  }

  async function handleSignOut() {
    if (signingOut) return;

    setSigningOut(true);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut();

      if (error) {
        window.alert("Unable to sign out. Please try again.");
        return;
      }

      setUser(null);
      setMenuOpen(false);
      router.push("/");
      router.refresh();
    } catch {
      window.alert("Unable to sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  const searchSuggestions = [
    { label: "Watch videos", href: "/watch" },
    { label: "Explore products", href: "/store" },
    { label: "My profile", href: "/profile" },
  ];

  return (
    <>
      <header className="sticky top-0 z-50 w-full border-b border-white/[0.08] bg-black/90 text-white shadow-xl shadow-black/20 backdrop-blur-2xl">
        <nav
          aria-label="Main navigation"
          className="relative mx-auto flex h-[68px] w-full max-w-[1800px] items-center justify-between px-3 sm:px-6 lg:h-[76px] lg:px-10"
        >
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setMenuOpen(true);
            }}
            aria-label="Open navigation menu"
            aria-expanded={menuOpen}
            aria-controls="palmyra-side-menu"
            className="group flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-transparent transition duration-200 hover:border-white/10 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
          >
            <MenuIcon />
          </button>

          <Link
            href="/"
            aria-label="Palmyra Home"
            className="absolute left-1/2 flex max-w-[calc(100%-170px)] -translate-x-1/2 items-center gap-2 sm:gap-2.5"
          >
            <img
              src="/logo.png"
              alt=""
              className="h-8 w-8 shrink-0 object-contain sm:h-9 sm:w-9"
            />

            <span className="truncate text-lg font-black tracking-[0.07em] text-white sm:text-2xl sm:tracking-[0.1em]">
              PALMYRA<span className="text-red-500">.</span>
            </span>
          </Link>

          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
            {!authLoading && !user && (
              <div className="hidden items-center gap-2 sm:flex">
                <Link
                  href="/login"
                  className="rounded-full px-4 py-2.5 text-sm font-semibold text-zinc-300 transition hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                >
                  Login
                </Link>

                <Link
                  href="/register"
                  className="rounded-full border border-red-500/30 bg-red-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-red-950/20 transition hover:border-red-400 hover:bg-red-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                >
                  Register
                </Link>
              </div>
            )}

            {!authLoading && user && (
              <Link
                href="/profile"
                aria-label="Open your profile"
                className="hidden max-w-48 items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 transition hover:border-red-500/50 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 sm:flex"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-red-600/15 text-red-400">
                  <UserIcon className="h-4 w-4" />
                </span>

                <span className="max-w-32 truncate text-sm font-semibold">
                  {memberName}
                </span>

                <ChevronIcon />
              </Link>
            )}

            <button
              type="button"
              onClick={toggleSearch}
              aria-label={searchOpen ? "Close search" : "Open search"}
              aria-expanded={searchOpen}
              aria-controls="palmyra-search-panel"
              className={`flex h-11 w-11 items-center justify-center rounded-full border transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 ${
                searchOpen
                  ? "border-red-500/30 bg-red-600/10 text-red-400"
                  : "border-transparent hover:border-white/10 hover:bg-white/[0.06] text-white"
              }`}
            >
              {searchOpen ? <CloseIcon /> : <SearchIcon className="h-6 w-6" />}
            </button>

            <Link
              href="/cart"
              aria-label={
                ready && cartCount > 0
                  ? `Shopping cart, ${cartCount} items`
                  : "Shopping cart"
              }
              className="relative flex h-11 w-11 items-center justify-center rounded-full border border-transparent transition hover:border-white/10 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
            >
              <CartIcon />

              {ready && cartCount > 0 && (
                <span className="absolute right-0 top-0 flex h-[19px] min-w-[19px] items-center justify-center rounded-full border-2 border-black bg-red-600 px-1 text-[10px] font-extrabold leading-none text-white">
                  {cartCount > 99 ? "99+" : cartCount}
                </span>
              )}
            </Link>
          </div>
        </nav>

        {/* MODERN SEARCH EXPERIENCE */}
        <div
          id="palmyra-search-panel"
          aria-hidden={!searchOpen}
          className={`grid overflow-hidden transition-[grid-template-rows,opacity] duration-300 ease-out ${
            searchOpen
              ? "grid-rows-[1fr] opacity-100"
              : "pointer-events-none grid-rows-[0fr] opacity-0"
          }`}
        >
          <div className="min-h-0 overflow-hidden">
            <section className="relative border-t border-white/[0.08] bg-[#080808]">
              {/* Subtle background accents */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden"
              >
                <div className="absolute -right-24 -top-32 h-72 w-72 rounded-full bg-red-600/[0.09] blur-[100px]" />
                <div className="absolute -left-24 bottom-0 h-48 w-48 rounded-full bg-red-900/[0.08] blur-[90px]" />
              </div>

              <div className="relative mx-auto max-w-5xl px-4 py-8 sm:px-8 sm:py-11 lg:px-10 lg:py-14">
                <div className="mb-6 flex items-start justify-between gap-4 sm:mb-8">
                  <div>
                    <div className="mb-3 flex items-center gap-2">
                      <span className="h-1 w-7 rounded-full bg-red-500" />
                      <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-red-400 sm:text-xs">
                        PALMYRA SEARCH
                      </span>
                    </div>

                    <h2 className="text-2xl font-black tracking-tight text-white sm:text-3xl lg:text-4xl">
                      What are you looking for?
                    </h2>

                    <p className="mt-2 max-w-xl text-sm leading-6 text-zinc-500 sm:text-base">
                      Discover videos, products and more from the world of Palmyra.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSearchOpen(false)}
                    aria-label="Close search panel"
                    tabIndex={searchOpen ? 0 : -1}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-zinc-400 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                  >
                    <CloseIcon />
                  </button>
                </div>

                <form onSubmit={handleSearch} role="search">
                  <label
                    htmlFor="palmyra-navbar-search"
                    className="sr-only"
                  >
                    Search Palmyra
                  </label>

                  <div className="group flex min-h-[64px] items-center gap-3 rounded-2xl border border-white/[0.12] bg-[#111111] p-2 pl-4 shadow-2xl shadow-black/30 transition-all duration-200 focus-within:border-red-500/70 focus-within:shadow-[0_0_0_3px_rgba(239,68,68,0.10)] sm:min-h-[76px] sm:gap-4 sm:pl-6">
                    <SearchIcon className="h-6 w-6 shrink-0 text-zinc-500 transition-colors group-focus-within:text-red-400 sm:h-7 sm:w-7" />

                    <input
                      ref={searchInputRef}
                      id="palmyra-navbar-search"
                      type="search"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search anything..."
                      autoComplete="off"
                      tabIndex={searchOpen ? 0 : -1}
                      className="min-w-0 flex-1 appearance-none border-0 bg-transparent py-3 text-base font-medium text-white outline-none ring-0 placeholder:text-zinc-600 focus:border-0 focus:outline-none focus:ring-0 [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden sm:text-lg"
                    />

                    {search && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearch("");
                          searchInputRef.current?.focus();
                        }}
                        aria-label="Clear search"
                        tabIndex={searchOpen ? 0 : -1}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-500 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                      >
                        <CloseIcon />
                      </button>
                    )}

                    <button
                      type="submit"
                      tabIndex={searchOpen ? 0 : -1}
                      className="group/submit flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-bold text-white shadow-lg shadow-red-950/30 transition hover:bg-red-500 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#111111] sm:h-14 sm:px-7 sm:text-base"
                    >
                      <span>Search</span>
                      <ArrowIcon />
                    </button>
                  </div>

                  <div className="mt-7 sm:mt-9">
                    <div className="mb-3 flex items-center justify-between">
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500 sm:text-xs">
                        Explore Palmyra
                      </p>
                      <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-700">
                        Quick access
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
                      {searchSuggestions.map((item, index) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setSearchOpen(false)}
                          tabIndex={searchOpen ? 0 : -1}
                          className="group flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-4 transition duration-200 hover:-translate-y-0.5 hover:border-red-500/30 hover:bg-red-500/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 sm:px-5"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-xs font-black text-red-400 transition group-hover:border-red-500/20 group-hover:bg-red-500/10">
                              0{index + 1}
                            </span>

                            <span className="truncate text-sm font-semibold text-zinc-300 transition group-hover:text-white">
                              {item.label}
                            </span>
                          </div>

                          <ArrowIcon />
                        </Link>
                      ))}
                    </div>
                  </div>

                  <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-5">
                    <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-600">
                      Culture. Sport. Identity.
                    </p>
                    <p className="text-[10px] text-zinc-700">
                      Press ESC to close
                    </p>
                  </div>
                </form>
              </div>
            </section>
          </div>
        </div>
      </header>

      {/* MENU BACKDROP */}
      {menuOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={closeMenu}
          className="fixed inset-0 z-[60] cursor-default bg-black/75 backdrop-blur-sm"
        />
      )}

      {/* SLIDE-OUT MENU */}
      <aside
        id="palmyra-side-menu"
        aria-label="Palmyra navigation menu"
        aria-hidden={!menuOpen}
        inert={!menuOpen}
        className={`fixed left-0 top-0 z-[70] flex h-dvh w-[330px] max-w-[88vw] flex-col border-r border-white/10 bg-[#090909] text-white shadow-2xl shadow-black/60 transition-transform duration-300 ease-out ${
          menuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-5">
          <Link
            href="/"
            onClick={closeMenu}
            tabIndex={menuOpen ? 0 : -1}
            className="flex items-center gap-3"
          >
            <img
              src="/logo.png"
              alt=""
              className="h-9 w-9 object-contain"
            />

            <div>
              <p className="text-lg font-black tracking-[0.08em]">
                PALMYRA<span className="text-red-500">.</span>
              </p>
              <p className="mt-0.5 text-[9px] font-semibold uppercase tracking-[0.22em] text-zinc-500">
                Your world. Your passion.
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={closeMenu}
            aria-label="Close navigation menu"
            tabIndex={menuOpen ? 0 : -1}
            className="flex h-10 w-10 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/[0.07] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="border-b border-white/[0.08] p-4">
          {authLoading ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="h-3 w-28 animate-pulse rounded bg-white/10" />
              <div className="mt-3 h-3 w-40 animate-pulse rounded bg-white/[0.06]" />
            </div>
          ) : user ? (
            <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-red-950/30 via-white/[0.04] to-transparent p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-red-500/25 bg-red-600/15 text-red-400">
                  <UserIcon className="h-6 w-6" />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
                    Welcome back
                  </p>
                  <p className="mt-1 truncate text-sm font-bold text-white">
                    {memberName}
                  </p>
                  <p className="mt-1 truncate text-xs text-zinc-500">
                    {user.email}
                  </p>
                </div>
              </div>

              <Link
                href="/profile"
                onClick={closeMenu}
                tabIndex={menuOpen ? 0 : -1}
                className="mt-4 flex items-center justify-between rounded-xl bg-red-600 px-4 py-3 text-sm font-bold transition hover:bg-red-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
              >
                My Profile
                <ArrowIcon />
              </Link>

              <Link
                href="/orders"
                onClick={closeMenu}
                tabIndex={menuOpen ? 0 : -1}
                className="mt-2 flex items-center justify-between rounded-xl border border-white/10 px-4 py-3 text-sm font-semibold text-zinc-300 transition hover:bg-white/[0.05] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
              >
                My Orders
                <ArrowIcon />
              </Link>

              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
                tabIndex={menuOpen ? 0 : -1}
                className="mt-2 w-full rounded-xl px-4 py-3 text-left text-sm font-semibold text-red-400 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {signingOut ? "Signing out..." : "Sign Out"}
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.05] to-transparent p-4">
              <p className="text-base font-bold">Welcome to Palmyra</p>
              <p className="mt-1 text-sm leading-6 text-zinc-500">
                Sign in or create an account to manage your profile and orders.
              </p>

              <Link
                href="/login"
                onClick={closeMenu}
                tabIndex={menuOpen ? 0 : -1}
                className="mt-4 block rounded-xl bg-red-600 px-4 py-3 text-center text-sm font-bold transition hover:bg-red-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
              >
                Login
              </Link>

              <Link
                href="/register"
                onClick={closeMenu}
                tabIndex={menuOpen ? 0 : -1}
                className="mt-2 block rounded-xl border border-white/15 px-4 py-3 text-center text-sm font-semibold text-zinc-200 transition hover:border-white/30 hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
              >
                Create Account
              </Link>
            </div>
          )}
        </div>

        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-4 py-5">
          <p className="mb-2 px-4 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-600">
            Explore
          </p>

          {mainLinks.map((item) => {
            const active = isActivePath(pathname, item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                tabIndex={menuOpen ? 0 : -1}
                onClick={closeMenu}
                aria-current={active ? "page" : undefined}
                className={`group flex items-center justify-between rounded-xl border px-4 py-3.5 text-sm font-medium transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 ${
                  active
                    ? "border-red-500/20 bg-red-500/[0.08] text-red-400"
                    : "border-transparent text-zinc-300 hover:border-white/[0.06] hover:bg-white/[0.04] hover:text-white"
                }`}
              >
                <span>{item.label}</span>

                {item.label === "Cart" && ready && cartCount > 0 ? (
                  <span className="rounded-full border border-red-500/20 bg-red-600/10 px-2.5 py-1 text-xs font-bold text-red-400">
                    {cartCount > 99 ? "99+" : cartCount}
                  </span>
                ) : (
                  <span className="text-zinc-700 transition group-hover:translate-x-0.5 group-hover:text-red-400">
                    →
                  </span>
                )}
              </Link>
            );
          })}

          <div className="my-4 border-t border-white/[0.08]" />

          <p className="mb-2 px-4 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-600">
            Information & Policies
          </p>

          {secondaryLinks.map((item) => {
            const active = isActivePath(pathname, item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                tabIndex={menuOpen ? 0 : -1}
                onClick={closeMenu}
                aria-current={active ? "page" : undefined}
                className={`rounded-xl px-4 py-3 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 ${
                  active
                    ? "bg-red-500/[0.08] text-red-400"
                    : "text-zinc-500 hover:bg-white/[0.04] hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/[0.08] px-6 py-5">
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-500">
              Your world. Your passion.
            </p>
          </div>
          <p className="mt-2 text-[11px] text-zinc-700">
            © {new Date().getFullYear()} Palmyra by Assist Network Ltd. All rights reserved.
          </p>
        </div>
      </aside>
    </>
  );
}
