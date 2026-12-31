
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Notice = { type: "success" | "error"; text: string };

export default function SecurityPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [verified, setVerified] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const strength = useMemo(() => {
    let score = 0;
    if (password.length >= 8) score++;
    if (password.length >= 12) score++;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
    if (/\d/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    return score;
  }, [password]);

  const strengthLabel = ["Very weak", "Weak", "Fair", "Good", "Strong", "Excellent"];

  const loadUser = useCallback(async () => {
    const { data, error } = await supabase.auth.getUser();

    if (error || !data.user) {
      setLoading(false);
      return;
    }

    setEmail(data.user.email ?? "");
    setVerified(Boolean(data.user.email_confirmed_at));
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadUser();

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session?.user) {
        router.replace("/login");
        return;
      }

      setEmail(session.user.email ?? "");
      setVerified(Boolean(session.user.email_confirmed_at));
      setLoading(false);
    });

    return () => data.subscription.unsubscribe();
  }, [loadUser, router, supabase]);

  async function updatePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setNotice(null);

    if (password.length < 8 || password.length > 128) {
      setNotice({ type: "error", text: "Password must be 8–128 characters." });
      return;
    }

    if (password !== confirm) {
      setNotice({ type: "error", text: "Passwords do not match." });
      return;
    }

    if (strength < 4) {
      setNotice({
        type: "error",
        text: "Use uppercase and lowercase letters, a number, and a symbol.",
      });
      return;
    }

    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSaving(false);

    if (error) {
      setNotice({ type: "error", text: error.message });
      return;
    }

    setPassword("");
    setConfirm("");
    setNotice({ type: "success", text: "Your password has been updated." });
  }

  async function resendVerification() {
    if (!email) return;

    setSending(true);
    setNotice(null);

    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
    });

    setSending(false);
    setNotice(
      error
        ? { type: "error", text: error.message }
        : { type: "success", text: "Verification email sent. Check your inbox." }
    );
  }

  async function signOutAll() {
    if (!window.confirm("Sign out of Palmyra on all devices?")) return;

    setSigningOut(true);
    setNotice(null);

    const { error } = await supabase.auth.signOut({ scope: "global" });

    if (error) {
      setSigningOut(false);
      setNotice({ type: "error", text: error.message });
      return;
    }

    router.replace("/login");
    router.refresh();
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-black text-white grid place-items-center">
        <div className="text-center">
          <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2 border-white/15 border-t-red-500" />
          <p className="text-sm text-white/50">Loading security settings...</p>
        </div>
      </main>
    );
  }

  if (!email) {
    return (
      <main className="min-h-screen bg-black text-white grid place-items-center px-5">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-zinc-950 p-7 text-center">
          <h1 className="text-2xl font-bold">Sign in required</h1>
          <p className="mt-2 text-sm text-white/50">
            Sign in to manage your account security.
          </p>
          <Link
            href="/login"
            className="mt-6 inline-flex rounded-xl bg-red-600 px-6 py-3 text-sm font-bold hover:bg-red-500"
          >
            SIGN IN
          </Link>
        </div>
      </main>
    );
  }

  const inputClass =
    "w-full rounded-xl border border-white/10 bg-black px-4 py-3 text-sm text-white outline-none transition placeholder:text-white/30 focus:border-red-500";

  const actionClass =
    "inline-flex min-h-11 items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-5 py-3 text-xs font-bold tracking-wider text-white transition hover:border-red-500 hover:bg-red-600";

  return (
    <main className="min-h-screen bg-black px-4 py-8 text-white sm:px-6 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <Link
          href="/profile"
          className="inline-flex items-center gap-2 text-sm text-white/50 transition hover:text-white"
        >
          <span aria-hidden="true">←</span> Back to profile
        </Link>

        <header className="mt-8 border-b border-white/10 pb-7">
          <p className="text-xs font-bold tracking-[0.25em] text-red-500">
            PALMYRA ACCOUNT
          </p>
          <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">
            SECURITY
          </h1>
          <p className="mt-2 text-sm text-white/50">
            Manage your password, email verification and account access.
          </p>
        </header>

        {notice && (
          <div
            role="status"
            className={`mt-6 rounded-xl border px-4 py-3 text-sm ${
              notice.type === "success"
                ? "border-green-500/30 bg-green-500/10 text-green-300"
                : "border-red-500/30 bg-red-500/10 text-red-300"
            }`}
          >
            {notice.text}
          </div>
        )}

        <section className="mt-7 rounded-2xl border border-white/10 bg-zinc-950 p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold tracking-widest text-red-500">
                EMAIL ADDRESS
              </p>
              <h2 className="mt-2 text-lg font-bold">Email verification</h2>
              <p className="mt-1 break-all text-sm text-white/50">{email}</p>
            </div>
            <span
              className={`rounded-full border px-3 py-1.5 text-xs font-bold ${
                verified
                  ? "border-green-500/30 bg-green-500/10 text-green-400"
                  : "border-red-500/30 bg-red-500/10 text-red-400"
              }`}
            >
              {verified ? "VERIFIED" : "NOT VERIFIED"}
            </span>
          </div>

          {!verified && (
            <button
              onClick={resendVerification}
              disabled={sending}
              className={`${actionClass} mt-5 disabled:cursor-not-allowed disabled:opacity-50`}
            >
              {sending ? "SENDING..." : "RESEND VERIFICATION EMAIL"}
            </button>
          )}
        </section>

        <section className="mt-5 rounded-2xl border border-white/10 bg-zinc-950 p-5 sm:p-7">
          <p className="text-xs font-bold tracking-widest text-red-500">
            PASSWORD
          </p>
          <h2 className="mt-2 text-lg font-bold">Change password</h2>
          <p className="mt-1 text-sm text-white/50">
            Choose a strong password you do not use on other websites.
          </p>

          <form onSubmit={updatePassword} className="mt-6 space-y-5">
            <div>
              <label className="mb-2 block text-xs font-semibold text-white/70">
                NEW PASSWORD
              </label>
              <div className="relative">
                <input
                  className={`${inputClass} pr-20`}
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter new password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-white/50 hover:text-white"
                >
                  {showPassword ? "HIDE" : "SHOW"}
                </button>
              </div>
            </div>

            {password && (
              <div>
                <div className="mb-2 flex justify-between text-xs">
                  <span className="text-white/50">Password strength</span>
                  <span className="font-semibold text-white">
                    {strengthLabel[strength]}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((level) => (
                    <div
                      key={level}
                      className={`h-1.5 rounded-full ${
                        strength >= level ? "bg-red-500" : "bg-white/10"
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="mb-2 block text-xs font-semibold text-white/70">
                CONFIRM PASSWORD
              </label>
              <div className="relative">
                <input
                  className={`${inputClass} pr-20`}
                  type={showConfirm ? "text" : "password"}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Confirm new password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm(!showConfirm)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-white/50 hover:text-white"
                >
                  {showConfirm ? "HIDE" : "SHOW"}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving || !password || !confirm}
              className="min-h-12 w-full rounded-xl bg-red-600 px-5 py-3 text-xs font-black tracking-widest text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              {saving ? "UPDATING..." : "UPDATE PASSWORD"}
            </button>
          </form>
        </section>

        <section className="mt-5 rounded-2xl border border-red-500/20 bg-red-500/[0.04] p-5 sm:p-7">
          <p className="text-xs font-bold tracking-widest text-red-500">
            ACCOUNT ACCESS
          </p>
          <h2 className="mt-2 text-lg font-bold">Sign out all devices</h2>
          <p className="mt-2 text-sm leading-6 text-white/50">
            Sign out of your Palmyra account across all devices and sessions.
            You will need to sign in again.
          </p>
          <button
            onClick={signOutAll}
            disabled={signingOut}
            className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl border border-red-500/50 bg-red-600/10 px-5 py-3 text-xs font-black tracking-widest text-red-400 transition hover:bg-red-600 hover:text-white disabled:opacity-50"
          >
            {signingOut ? "SIGNING OUT..." : "SIGN OUT ALL DEVICES"}
          </button>
        </section>

        <footer className="mt-10 border-t border-white/10 pt-5 text-center text-xs text-white/30">
          PALMYRA · CULTURE. SPORT. IDENTITY.
        </footer>
      </div>
    </main>
  );
}