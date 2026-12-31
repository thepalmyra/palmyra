
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

function passwordStrength(value: string) {
  if (!value) return { score: 0, label: "Enter a password" };

  let score = 0;

  if (value.length >= 8) score++;
  if (value.length >= 12) score++;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score++;
  if (/\d/.test(value)) score++;
  if (/[^A-Za-z0-9]/.test(value)) score++;

  if (score <= 1) return { score, label: "Weak" };
  if (score <= 3) return { score, label: "Fair" };

  return { score, label: "Strong" };
}

function EyeIcon({ visible }: { visible: boolean }) {
  return visible ? (
    <svg
      viewBox="0 0 24 24"
      width="19"
      height="19"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 3l18 18" />
      <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
      <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5 0 8.3 4.5 9.5 7-.5 1.1-1.3 2.1-2.2 3" />
      <path d="M6.2 6.2C4.3 7.5 3 9.3 2.5 12c1.2 2.5 4.5 7 9.5 7 1.4 0 2.7-.4 3.8-1" />
    </svg>
  ) : (
    <svg
      viewBox="0 0 24 24"
      width="19"
      height="19"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.5 12s3.3-7 9.5-7 9.5 7 9.5 7-3.3 7-9.5 7-9.5-7-9.5-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function SectionIcon({
  type,
}: {
  type: "email" | "password" | "sessions";
}) {
  const paths = {
    email: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m3 7 9 6 9-6" />
      </>
    ),
    password: (
      <>
        <rect x="4" y="10" width="16" height="11" rx="2" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
        <path d="M12 14v3" />
      </>
    ),
    sessions: (
      <>
        <rect x="3" y="4" width="18" height="13" rx="2" />
        <path d="M8 21h8M12 17v4" />
      </>
    ),
  };

  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-red-500/20 bg-red-600/10 text-red-400">
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {paths[type]}
      </svg>
    </span>
  );
}

export default function SecurityPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [saving, setSaving] = useState(false);
  const [resending, setResending] = useState(false);
  const [signingOutAll, setSigningOutAll] = useState(false);

  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  const strength = passwordStrength(password);
  const verified = Boolean(user?.email_confirmed_at);

  useEffect(() => {
    let active = true;

    async function loadUser() {
      try {
        const { data, error } = await supabase.auth.getUser();

        if (error) throw error;

        if (active) {
          setUser(data.user ?? null);
        }
      } catch (error) {
        console.error("Security page authentication check:", error);

        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) {
        setUser(session?.user ?? null);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setSuccess(false);

    if (!user) {
      setMessage("Please sign in again to change your password.");
      return;
    }

    if (password.length < 8) {
      setMessage("Your new password must be at least 8 characters.");
      return;
    }

    if (password.length > 128) {
      setMessage("Your password must be 128 characters or fewer.");
      return;
    }

    if (password !== confirmPassword) {
      setMessage("The passwords do not match.");
      return;
    }

    setSaving(true);

    try {
      const { data, error } = await supabase.auth.updateUser({
        password,
      });

      if (error) throw error;

      if (data.user) {
        setUser(data.user);
      }

      setPassword("");
      setConfirmPassword("");
      setShowPassword(false);
      setShowConfirm(false);

      setSuccess(true);
      setMessage("Your password has been updated successfully.");
    } catch (error) {
      console.error("Password update failed:", error);

      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to update your password. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  async function resendVerification() {
    setMessage("");
    setSuccess(false);

    if (!user?.email) {
      setMessage("We couldn't find an email address for this account.");
      return;
    }

    setResending(true);

    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: user.email,
      });

      if (error) throw error;

      setSuccess(true);
      setMessage(
        "Verification email requested. Check your inbox and spam folder."
      );
    } catch (error) {
      console.error("Verification email request failed:", error);

      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to request a verification email. Please try again later."
      );
    } finally {
      setResending(false);
    }
  }

  async function signOutAllDevices() {
    setMessage("");
    setSuccess(false);
    setSigningOutAll(true);

    try {
      const { error } = await supabase.auth.signOut({
        scope: "global",
      });

      if (error) throw error;

      router.replace("/login");
      router.refresh();
    } catch (error) {
      console.error("Global sign out failed:", error);

      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to sign out all devices. Please try again."
      );

      setSigningOutAll(false);
    }
  }

  const strengthColor =
    strength.score >= 4
      ? "bg-green-500"
      : strength.score >= 2
        ? "bg-amber-500"
        : "bg-red-500";

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#080808] px-5 text-white">
        <div className="text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-white/10 border-t-red-500" />
          <p className="mt-5 text-sm text-zinc-400">
            Loading security settings...
          </p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#080808] px-5 text-white">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#111] p-8 text-center shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-600/10 text-red-400">
            <SectionIcon type="password" />
          </div>

          <h1 className="mt-6 text-2xl font-black">
            Sign in required
          </h1>

          <p className="mt-3 text-sm leading-6 text-zinc-400">
            Sign in to manage your Palmyra account security.
          </p>

          <Link
            href="/login"
            className="mt-7 block rounded-xl bg-red-600 px-5 py-3.5 text-sm font-bold transition hover:bg-red-700"
          >
            Sign In
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen overflow-hidden bg-[#080808] px-4 pb-16 pt-7 text-white sm:px-6 sm:pt-10 lg:px-8">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(150,0,0,0.12),transparent_55%)]" />

      <div className="relative mx-auto max-w-3xl">
        <Link
          href="/profile"
          className="group inline-flex min-h-10 items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-400 transition hover:text-white"
        >
          <span className="transition group-hover:-translate-x-1">←</span>
          Back to Profile
        </Link>

        <header className="mt-8 border-b border-white/[0.08] pb-7 sm:mt-10 sm:pb-9">
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-red-500">
            Palmyra Account
          </p>

          <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl lg:text-5xl">
            Account Security<span className="text-red-600">.</span>
          </h1>

          <p className="mt-4 max-w-xl text-sm leading-7 text-zinc-400 sm:text-base">
            Protect your account and manage your password, email verification
            and sign-in sessions.
          </p>
        </header>

        {message && (
          <div
            role={success ? "status" : "alert"}
            className={`mt-6 rounded-xl border px-4 py-4 text-sm leading-6 ${
              success
                ? "border-green-500/25 bg-green-950/20 text-green-300"
                : "border-red-500/30 bg-red-950/25 text-red-300"
            }`}
          >
            <div className="flex items-start gap-3">
              <span className="font-black">
                {success ? "✓" : "!"}
              </span>
              <p>{message}</p>
            </div>
          </div>
        )}

        {/* EMAIL VERIFICATION */}
        <section className="mt-7 rounded-2xl border border-white/[0.09] bg-[#101010] p-5 shadow-xl sm:p-7">
          <div className="flex items-start gap-4">
            <SectionIcon type="email" />

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-lg font-black">
                  Email verification
                </h2>

                <span
                  className={`rounded-full border px-3 py-1 text-[9px] font-black uppercase tracking-wider ${
                    verified
                      ? "border-green-500/25 bg-green-500/10 text-green-300"
                      : "border-amber-500/25 bg-amber-500/10 text-amber-300"
                  }`}
                >
                  {verified ? "Verified" : "Not verified"}
                </span>
              </div>

              <p className="mt-2 break-all text-sm text-zinc-400">
                {user.email}
              </p>
            </div>
          </div>

          <div className="mt-6 border-t border-white/[0.07] pt-5">
            {verified ? (
              <p className="text-sm leading-6 text-zinc-400">
                Your email address has been verified and is associated with
                your Palmyra account.
              </p>
            ) : (
              <>
                <p className="text-sm leading-6 text-zinc-400">
                  If you haven't received your verification email, request
                  another one. Remember to check your spam folder.
                </p>

                <button
                  type="button"
                  onClick={resendVerification}
                  disabled={resending || !user.email}
                  className="mt-5 min-h-11 rounded-xl border border-white/15 bg-white/[0.03] px-5 py-3 text-xs font-black uppercase tracking-wider transition hover:border-red-500 hover:bg-red-600/10 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {resending
                    ? "Requesting email..."
                    : "Resend verification email"}
                </button>
              </>
            )}
          </div>
        </section>

        {/* CHANGE PASSWORD */}
        <section className="mt-5 rounded-2xl border border-white/[0.09] bg-[#101010] p-5 shadow-xl sm:p-7">
          <div className="flex items-start gap-4">
            <SectionIcon type="password" />

            <div>
              <h2 className="text-lg font-black">
                Change password
              </h2>
              <p className="mt-2 text-sm leading-6 text-zinc-400">
                Choose a strong, unique password that you don't use on other
                websites.
              </p>
            </div>
          </div>

          <form onSubmit={updatePassword} className="mt-7 space-y-6">
            <div>
              <label
                htmlFor="newPassword"
                className="mb-2 block text-xs font-bold uppercase tracking-wider text-zinc-300"
              >
                New password
              </label>

              <div className="flex overflow-hidden rounded-xl border border-white/15 bg-black transition focus-within:border-red-500">
                <input
                  id="newPassword"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter a new password"
                  className="min-w-0 flex-1 bg-transparent px-4 py-3.5 text-sm text-white outline-none placeholder:text-zinc-600"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="flex items-center gap-2 px-4 text-xs font-bold text-zinc-400 transition hover:text-white"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  <EyeIcon visible={showPassword} />
                  <span className="hidden sm:inline">
                    {showPassword ? "Hide" : "Show"}
                  </span>
                </button>
              </div>

              <div className="mt-4">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <span className="font-semibold text-zinc-500">
                    Password strength
                  </span>

                  <span
                    className={
                      strength.score >= 4
                        ? "font-bold text-green-400"
                        : strength.score >= 2
                          ? "font-bold text-amber-400"
                          : "font-bold text-zinc-400"
                    }
                  >
                    {strength.label}
                  </span>
                </div>

                <div className="mt-2 grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((part) => (
                    <div
                      key={part}
                      className={`h-1.5 rounded-full transition-colors ${
                        part <= strength.score
                          ? strengthColor
                          : "bg-white/10"
                      }`}
                    />
                  ))}
                </div>

                <p className="mt-3 text-xs leading-5 text-zinc-500">
                  For a stronger password, aim for 12 or more characters,
                  uppercase and lowercase letters, numbers and symbols.
                </p>
              </div>
            </div>

            <div>
              <label
                htmlFor="confirmPassword"
                className="mb-2 block text-xs font-bold uppercase tracking-wider text-zinc-300"
              >
                Confirm new password
              </label>

              <div className="flex overflow-hidden rounded-xl border border-white/15 bg-black transition focus-within:border-red-500">
                <input
                  id="confirmPassword"
                  type={showConfirm ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={confirmPassword}
                  onChange={(event) =>
                    setConfirmPassword(event.target.value)
                  }
                  placeholder="Enter the password again"
                  className="min-w-0 flex-1 bg-transparent px-4 py-3.5 text-sm text-white outline-none placeholder:text-zinc-600"
                />

                <button
                  type="button"
                  onClick={() => setShowConfirm((value) => !value)}
                  className="flex items-center gap-2 px-4 text-xs font-bold text-zinc-400 transition hover:text-white"
                  aria-label={
                    showConfirm
                      ? "Hide confirmation"
                      : "Show confirmation"
                  }
                >
                  <EyeIcon visible={showConfirm} />
                  <span className="hidden sm:inline">
                    {showConfirm ? "Hide" : "Show"}
                  </span>
                </button>
              </div>

              {confirmPassword && password !== confirmPassword && (
                <p className="mt-2 text-xs font-medium text-red-400">
                  The passwords do not match yet.
                </p>
              )}

              {confirmPassword && password === confirmPassword && (
                <p className="mt-2 text-xs font-medium text-green-400">
                  Passwords match.
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={
                saving ||
                !password ||
                !confirmPassword ||
                password !== confirmPassword
              }
              className="flex min-h-12 w-full items-center justify-center rounded-xl bg-red-600 px-5 py-3.5 text-xs font-black uppercase tracking-[0.15em] text-white transition hover:bg-red-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Updating password..." : "Update password"}
            </button>

            <p className="text-center text-[11px] leading-5 text-zinc-600">
              Your password is securely handled by Supabase Authentication.
              This page does not store it in browser storage.
            </p>
          </form>
        </section>

        {/* SIGN OUT ALL DEVICES */}
        <section className="mt-5 rounded-2xl border border-white/[0.09] bg-[#101010] p-5 shadow-xl sm:p-7">
          <div className="flex items-start gap-4">
            <SectionIcon type="sessions" />

            <div>
              <h2 className="text-lg font-black">
                Sign-in sessions
              </h2>

              <p className="mt-2 text-sm leading-6 text-zinc-400">
                If you believe someone else may have access to your account,
                sign out all sessions. You will need to sign in again on this
                device too.
              </p>
            </div>
          </div>

          <div className="mt-6 border-t border-white/[0.07] pt-5">
            <button
              type="button"
              onClick={signOutAllDevices}
              disabled={signingOutAll}
              className="min-h-11 rounded-xl border border-red-500/40 bg-red-600/[0.06] px-5 py-3 text-xs font-black uppercase tracking-wider text-red-300 transition hover:border-red-500 hover:bg-red-600/15 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {signingOutAll
                ? "Signing out..."
                : "Sign out all devices"}
            </button>

            <p className="mt-4 text-xs leading-5 text-zinc-500">
              This action requests a global sign-out through Supabase. This
              page does not display device lists or IP addresses.
            </p>
          </div>
        </section>

        <footer className="mt-10 border-t border-white/[0.08] py-7 text-center">
          <Link
            href="/profile"
            className="text-xs font-bold uppercase tracking-wider text-zinc-500 transition hover:text-white"
          >
            Return to Profile
          </Link>

          <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-700">
            © {new Date().getFullYear()} Palmyra. All rights reserved.
          </p>
        </footer>
      </div>
    </main>
  );
}
