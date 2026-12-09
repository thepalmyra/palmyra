
"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const supabase = createClient();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const requestedDestination = searchParams.get("next");

  // Only allow internal application paths.
  const destination =
    requestedDestination &&
    requestedDestination.startsWith("/") &&
    !requestedDestination.startsWith("//") &&
    !requestedDestination.includes("\\")
      ? requestedDestination
      : "/profile";

  const isAdminLogin =
    destination === "/admin" || destination.startsWith("/admin/");

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setLoading(true);

    try {
      const { error: loginError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (loginError) {
        setError(loginError.message);
        setLoading(false);
        return;
      }

      router.replace(destination);
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#090909] text-white">
      <div className="grid min-h-screen lg:grid-cols-2">

        {/* LEFT BRANDING PANEL - DESKTOP */}
        <section className="relative hidden overflow-hidden border-r border-white/10 bg-[#101010] lg:flex lg:flex-col lg:justify-between lg:p-14 xl:p-20">
          <div className="absolute -left-40 top-20 h-96 w-96 rounded-full bg-red-600/10 blur-[120px]" />
          <div className="absolute -right-40 bottom-0 h-96 w-96 rounded-full bg-red-600/10 blur-[120px]" />

          <Link
            href="/"
            className="relative z-10 text-3xl font-black tracking-[0.2em]"
          >
            PALMYRA<span className="text-red-500">.</span>
          </Link>

          <div className="relative z-10 max-w-xl">
            <div className="mb-6 inline-flex rounded-full border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.25em] text-red-400">
              Welcome to Palmyra
            </div>

            <h1 className="text-5xl font-bold leading-[1.15] xl:text-6xl">
              Entertainment.
              <br />
              Sports.
              <br />
              <span className="text-red-500">Your world.</span>
            </h1>

            <p className="mt-7 max-w-md text-base leading-8 text-white/55">
              Discover entertainment, sports, movies and the latest
              from the world of Palmyra.
            </p>

            <div className="mt-12 grid grid-cols-3 gap-4">
              {["Entertainment", "Sports", "Lifestyle"].map((item) => (
                <div
                  key={item}
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-4"
                >
                  <div className="mb-2 h-1 w-8 rounded-full bg-red-500" />
                  <p className="text-sm font-medium text-white/80">{item}</p>
                </div>
              ))}
            </div>
          </div>

          <p className="relative z-10 text-xs tracking-wide text-white/35">
            © {new Date().getFullYear()} Palmyra. All rights reserved.
          </p>
        </section>

        {/* LOGIN SECTION */}
        <section className="flex min-h-screen flex-col bg-[#090909]">
          {/* MOBILE HEADER */}
          <header className="flex items-center justify-between border-b border-white/10 px-6 py-5 lg:hidden">
            <Link
              href="/"
              className="text-xl font-black tracking-[0.18em]"
            >
              PALMYRA<span className="text-red-500">.</span>
            </Link>

            <Link
              href="/"
              className="text-sm text-white/55 transition hover:text-white"
            >
              Home
            </Link>
          </header>

          <div className="flex flex-1 items-center justify-center px-5 py-12 sm:px-8 lg:px-12">
            <div className="w-full max-w-md">

              {/* MOBILE INTRO */}
              <div className="mb-9 lg:hidden">
                <p className="mb-3 text-xs font-semibold uppercase tracking-[0.25em] text-red-400">
                  Welcome back
                </p>

                <h1 className="text-3xl font-bold tracking-tight">
                  Sign in to Palmyra
                </h1>

                <p className="mt-3 text-sm leading-6 text-white/50">
                  Access your account and continue exploring Palmyra.
                </p>
              </div>

              {/* DESKTOP INTRO */}
              <div className="mb-9 hidden lg:block">
                <p className="mb-3 text-xs font-semibold uppercase tracking-[0.25em] text-red-400">
                  {isAdminLogin ? "Administrator access" : "Your account"}
                </p>

                <h2 className="text-4xl font-bold tracking-tight">
                  {isAdminLogin ? "Admin Sign In" : "Welcome back"}
                </h2>

                <p className="mt-3 text-sm leading-6 text-white/50">
                  {isAdminLogin
                    ? "Sign in with your authorized administrator account."
                    : "Sign in to access your Palmyra account."}
                </p>
              </div>

              {/* FORM CARD */}
              <div className="rounded-2xl border border-white/10 bg-[#111111] p-6 shadow-2xl shadow-black/30 sm:p-8">
                <form onSubmit={handleLogin} className="space-y-6">

                  <div>
                    <label
                      htmlFor="email"
                      className="mb-2 block text-sm font-medium text-white/80"
                    >
                      Email address
                    </label>

                    <div className="relative">
                      <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/35">
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          className="h-5 w-5"
                        >
                          <rect x="3" y="5" width="18" height="14" rx="2" />
                          <path d="m3 7 9 6 9-6" />
                        </svg>
                      </span>

                      <input
                        id="email"
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Enter your email"
                        className="h-13 w-full rounded-xl border border-white/10 bg-[#090909] py-3 pl-12 pr-4 text-sm text-white outline-none transition placeholder:text-white/30 focus:border-red-500"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <label
                        htmlFor="password"
                        className="text-sm font-medium text-white/80"
                      >
                        Password
                      </label>

                      <Link
                        href="/forgot-password"
                        className="text-xs font-medium text-red-400 transition hover:text-red-300"
                      >
                        Forgot password?
                      </Link>
                    </div>

                    <div className="relative">
                      <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/35">
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          className="h-5 w-5"
                        >
                          <rect x="4" y="10" width="16" height="11" rx="2" />
                          <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                        </svg>
                      </span>

                      <input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="h-13 w-full rounded-xl border border-white/10 bg-[#090909] py-3 pl-12 pr-14 text-sm text-white outline-none transition placeholder:text-white/30 focus:border-red-500"
                      />

                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-medium text-white/45 transition hover:text-white"
                      >
                        {showPassword ? "Hide" : "Show"}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm leading-6 text-red-300"
                    >
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-5 text-sm font-bold text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loading ? "Signing in..." : "Sign In"}

                    {!loading && (
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        className="h-4 w-4"
                      >
                        <path d="M5 12h14M13 6l6 6-6 6" />
                      </svg>
                    )}
                  </button>
                </form>

                {!isAdminLogin && (
                  <p className="mt-7 text-center text-sm text-white/50">
                    Don&apos;t have an account?{" "}
                    <Link
                      href="/register"
                      className="font-semibold text-red-400 transition hover:text-red-300"
                    >
                      Create account
                    </Link>
                  </p>
                )}

                {isAdminLogin && (
                  <div className="mt-6 rounded-xl border border-white/10 bg-white/[0.03] p-4">
                    <p className="text-center text-xs leading-6 text-white/45">
                      Administrator access is restricted to authorized
                      accounts. Customer accounts cannot access the Admin
                      Dashboard.
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-7 flex items-center justify-center gap-2 text-xs text-white/35">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  className="h-4 w-4"
                >
                  <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
                Secure sign-in powered by Supabase
              </div>

              <div className="mt-8 text-center">
                <Link
                  href="/"
                  className="text-sm text-white/45 transition hover:text-white"
                >
                  ← Back to Palmyra
                </Link>
              </div>
            </div>
          </div>

          <footer className="px-6 pb-6 text-center text-xs text-white/25">
            © {new Date().getFullYear()} Palmyra
          </footer>
        </section>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#090909] text-sm text-white/60">
          Loading login...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
