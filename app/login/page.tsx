
"use client";

import { Suspense, useState, type FormEvent } from "react";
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

  const requestedNext = searchParams.get("next") || "/profile";

  const destination =
    requestedNext.startsWith("/") &&
    !requestedNext.startsWith("//") &&
    !requestedNext.includes("\\")
      ? requestedNext
      : "/profile";

  const isAdminLogin =
    destination === "/admin" || destination.startsWith("/admin/");

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError("");
    setLoading(true);

    try {
      const { error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (loginError) {
        setError(
          loginError.message === "Invalid login credentials"
            ? "Incorrect email or password. Please try again."
            : loginError.message,
        );
        return;
      }

      router.replace(destination);
      router.refresh();
    } catch {
      setError("Unable to sign in right now. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      <style jsx>{`
        .login-page {
          min-height: 100vh;
          display: grid;
          grid-template-columns: 1.05fr .95fr;
          background: #08090b;
          color: #fff;
          font-family: Arial, Helvetica, sans-serif;
        }

        .visual-panel {
          position: relative;
          display: flex;
          min-height: 100vh;
          flex-direction: column;
          justify-content: space-between;
          overflow: hidden;
          padding: 42px 7%;
          box-sizing: border-box;
          border-right: 1px solid #292a30;
          background:
            radial-gradient(ellipse at 15% 20%, rgba(237,38,56,.18), transparent 38%),
            radial-gradient(ellipse at 90% 85%, rgba(237,38,56,.10), transparent 35%),
            linear-gradient(145deg, #17181d, #0a0b0e 75%);
        }

        .visual-panel::before {
          position: absolute;
          inset: 0;
          background-image:
            linear-gradient(rgba(255,255,255,.025) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,.025) 1px, transparent 1px);
          background-size: 48px 48px;
          content: "";
          mask-image: linear-gradient(to bottom, black, transparent 90%);
          pointer-events: none;
        }

        .visual-content,
        .visual-footer,
        .visual-brand {
          position: relative;
          z-index: 1;
        }

        .brand {
          display: inline-flex;
          align-items: center;
          color: #fff;
          font-size: 30px;
          font-weight: 950;
          letter-spacing: 4px;
          text-decoration: none;
        }

        .brand span {
          color: #ed2638;
        }

        .brand-caption {
          margin-top: 9px;
          color: #898a92;
          font-size: 9px;
          letter-spacing: 3px;
          text-transform: uppercase;
        }

        .visual-content {
          max-width: 620px;
          margin: auto 0;
          padding: 65px 0;
        }

        .visual-tag {
          display: inline-flex;
          align-items: center;
          gap: 9px;
          padding: 9px 12px;
          border: 1px solid #493037;
          border-radius: 30px;
          background: rgba(237,38,56,.08);
          color: #ff8d98;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1.8px;
          text-transform: uppercase;
        }

        .tag-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #ed2638;
          box-shadow: 0 0 12px rgba(237,38,56,.7);
        }

        .visual-content h1 {
          margin: 28px 0 18px;
          font-size: clamp(42px, 5vw, 68px);
          font-weight: 900;
          letter-spacing: -3px;
          line-height: 1.06;
        }

        .visual-content h1 span {
          color: #ed2638;
        }

        .visual-description {
          max-width: 480px;
          color: #a1a2a9;
          font-size: 15px;
          line-height: 1.9;
        }

        .feature-list {
          display: grid;
          gap: 16px;
          margin-top: 42px;
        }

        .feature {
          display: flex;
          align-items: center;
          gap: 13px;
          color: #d6d6dc;
          font-size: 12px;
        }

        .feature-icon {
          display: grid;
          width: 34px;
          height: 34px;
          flex-shrink: 0;
          place-items: center;
          border: 1px solid #373941;
          border-radius: 10px;
          background: #1b1c22;
          color: #ff7581;
          font-size: 14px;
        }

        .visual-footer {
          display: flex;
          justify-content: space-between;
          gap: 15px;
          padding-top: 20px;
          border-top: 1px solid #303138;
          color: #73757d;
          font-size: 10px;
          letter-spacing: .5px;
        }

        .form-panel {
          display: flex;
          min-height: 100vh;
          align-items: center;
          justify-content: center;
          padding: 45px 8%;
          box-sizing: border-box;
          background:
            radial-gradient(ellipse at 80% 0%, rgba(255,255,255,.035), transparent 35%),
            #0c0d10;
        }

        .mobile-brand {
          display: none;
        }

        .form-wrap {
          width: 100%;
          max-width: 440px;
        }

        .form-eyebrow {
          color: #ed5361;
          font-size: 10px;
          font-weight: 850;
          letter-spacing: 2.3px;
          text-transform: uppercase;
        }

        .form-wrap h2 {
          margin: 13px 0 9px;
          font-size: clamp(30px, 3vw, 38px);
          font-weight: 850;
          letter-spacing: -1.4px;
        }

        .form-intro {
          margin: 0 0 31px;
          color: #90919a;
          font-size: 13px;
          line-height: 1.8;
        }

        .admin-notice {
          display: flex;
          gap: 11px;
          margin-bottom: 23px;
          padding: 14px;
          border: 1px solid #63303a;
          border-radius: 11px;
          background: #211216;
          color: #ffb3bc;
          font-size: 11px;
          line-height: 1.7;
        }

        .admin-notice strong {
          display: block;
          margin-bottom: 2px;
          color: #fff;
          font-size: 12px;
        }

        .field {
          margin-bottom: 19px;
        }

        .field-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          margin-bottom: 9px;
        }

        label {
          color: #d4d5da;
          font-size: 11px;
          font-weight: 750;
        }

        .forgot-link {
          color: #ff7b86;
          font-size: 11px;
          font-weight: 700;
          text-decoration: none;
        }

        .input-wrap {
          position: relative;
        }

        .input-icon {
          position: absolute;
          top: 50%;
          left: 15px;
          transform: translateY(-50%);
          color: #777983;
          font-size: 15px;
          pointer-events: none;
        }

        input {
          width: 100%;
          height: 52px;
          padding: 0 48px 0 43px;
          box-sizing: border-box;
          border: 1px solid #34363d;
          border-radius: 10px;
          outline: none;
          background: #15161b;
          color: #fff;
          font: inherit;
          font-size: 13px;
          transition: border-color .2s, background .2s;
        }

        input::placeholder {
          color: #686a73;
        }

        input:focus {
          border-color: #d83a49;
          background: #191a20;
        }

        .password-toggle {
          position: absolute;
          top: 50%;
          right: 12px;
          transform: translateY(-50%);
          padding: 7px;
          border: 0;
          background: transparent;
          color: #a2a3aa;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
        }

        .password-toggle:hover {
          color: #fff;
        }

        .error-box {
          margin: 3px 0 17px;
          padding: 12px 14px;
          border: 1px solid #71313a;
          border-radius: 9px;
          background: #291317;
          color: #ffabb4;
          font-size: 12px;
          line-height: 1.7;
        }

        .submit-button {
          display: flex;
          width: 100%;
          height: 53px;
          align-items: center;
          justify-content: center;
          gap: 10px;
          margin-top: 7px;
          border: 1px solid #ed2638;
          border-radius: 10px;
          background: #ed2638;
          color: #fff;
          font-size: 13px;
          font-weight: 850;
          cursor: pointer;
          transition: background .2s, transform .2s;
        }

        .submit-button:hover:not(:disabled) {
          transform: translateY(-1px);
          background: #d91f30;
        }

        .submit-button:disabled {
          opacity: .6;
          cursor: not-allowed;
        }

        .button-arrow {
          font-size: 17px;
        }

        .divider {
          display: flex;
          align-items: center;
          gap: 13px;
          margin: 26px 0;
          color: #666871;
          font-size: 10px;
        }

        .divider::before,
        .divider::after {
          height: 1px;
          flex: 1;
          background: #303138;
          content: "";
        }

        .register-line {
          color: #92939a;
          font-size: 12px;
          text-align: center;
        }

        .register-line a {
          margin-left: 4px;
          color: #ff7b86;
          font-weight: 800;
          text-decoration: none;
        }

        .security-note {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          margin-top: 35px;
          padding: 14px;
          border: 1px solid #292b31;
          border-radius: 10px;
          background: #121318;
          color: #85868e;
          font-size: 10px;
          line-height: 1.8;
        }

        .security-icon {
          color: #8ccea9;
          font-size: 15px;
        }

        .bottom-links {
          display: flex;
          justify-content: center;
          gap: 18px;
          margin-top: 25px;
        }

        .bottom-links a {
          color: #777982;
          font-size: 10px;
          text-decoration: none;
        }

        .bottom-links a:hover,
        .forgot-link:hover,
        .register-line a:hover {
          color: #fff;
        }

        @media(max-width: 900px) {
          .login-page {
            grid-template-columns: .85fr 1.15fr;
          }

          .visual-panel {
            padding: 35px 7%;
          }

          .visual-content h1 {
            font-size: 48px;
          }

          .form-panel {
            padding: 35px 7%;
          }
        }

        @media(max-width: 700px) {
          .login-page {
            display: block;
          }

          .visual-panel {
            display: none;
          }

          .form-panel {
            min-height: 100vh;
            align-items: flex-start;
            padding: 30px 22px 35px;
          }

          .form-wrap {
            max-width: 460px;
            margin: auto;
          }

          .mobile-brand {
            display: block;
            margin-bottom: 58px;
          }

          .mobile-brand .brand {
            font-size: 25px;
          }

          .mobile-brand .brand-caption {
            margin-top: 6px;
          }

          .form-wrap h2 {
            font-size: 34px;
          }

          .form-intro {
            margin-bottom: 27px;
          }
        }

        @media(max-width: 380px) {
          .form-panel {
            padding-right: 17px;
            padding-left: 17px;
          }

          .mobile-brand {
            margin-bottom: 42px;
          }

          .form-wrap h2 {
            font-size: 30px;
          }
        }

        @media(prefers-reduced-motion: reduce) {
          *,
          *::before,
          *::after {
            scroll-behavior: auto !important;
            transition-duration: .01ms !important;
            animation-duration: .01ms !important;
          }
        }
      `}</style>

      <section className="visual-panel">
        <div className="visual-brand">
          <Link href="/" className="brand">
            PALMYRA<span>.</span>
          </Link>
          <div className="brand-caption">Entertainment · Sports · Culture</div>
        </div>

        <div className="visual-content">
          <div className="visual-tag">
            <span className="tag-dot" />
            Your world. Your Palmyra.
          </div>

          <h1>
            Everything
            <br />
            starts <span>here.</span>
          </h1>

          <p className="visual-description">
            Welcome to Palmyra. Sign in to access your account and continue
            exploring entertainment, sports, products and the Palmyra experience.
          </p>

          <div className="feature-list">
            <div className="feature">
              <span className="feature-icon">▶</span>
              Discover videos and entertainment
            </div>
            <div className="feature">
              <span className="feature-icon">◈</span>
              Explore the Palmyra collection
            </div>
            <div className="feature">
              <span className="feature-icon">↗</span>
              Access your account and orders
            </div>
          </div>
        </div>

        <div className="visual-footer">
          <span>PALMYRA DIGITAL EXPERIENCE</span>
          <span>© {new Date().getFullYear()} PALMYRA</span>
        </div>
      </section>

      <section className="form-panel">
        <div className="form-wrap">
          <div className="mobile-brand">
            <Link href="/" className="brand">
              PALMYRA<span>.</span>
            </Link>
            <div className="brand-caption">Entertainment · Sports · Culture</div>
          </div>

          <div className="form-eyebrow">
            {isAdminLogin ? "Administrator access" : "Welcome back"}
          </div>

          <h2>{isAdminLogin ? "Admin sign in." : "Sign in to Palmyra."}</h2>

          <p className="form-intro">
            {isAdminLogin
              ? "Use your authorized administrator account to access the private control center."
              : "Enter your account details below to continue your Palmyra experience."}
          </p>

          {isAdminLogin && (
            <div className="admin-notice">
              <span>◆</span>
              <div>
                <strong>Secure administrator login</strong>
                This area is restricted to authorized Palmyra administrators.
                Access is verified by the server.
              </div>
            </div>
          )}

          <form onSubmit={handleLogin}>
            <div className="field">
              <div className="field-top">
                <label htmlFor="email">EMAIL ADDRESS</label>
              </div>

              <div className="input-wrap">
                <span className="input-icon">✉</span>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                  disabled={loading}
                />
              </div>
            </div>

            <div className="field">
              <div className="field-top">
                <label htmlFor="password">PASSWORD</label>
                <Link href="/forgot-password" className="forgot-link">
                  Forgot password?
                </Link>
              </div>

              <div className="input-wrap">
                <span className="input-icon">▣</span>
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                  disabled={loading}
                />

                <button
                  className="password-toggle"
                  type="button"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  disabled={loading}
                >
                  {showPassword ? "HIDE" : "SHOW"}
                </button>
              </div>
            </div>

            {error && (
              <div className="error-box" role="alert">
                {error}
              </div>
            )}

            <button
              className="submit-button"
              type="submit"
              disabled={loading || !email.trim() || !password}
            >
              {loading ? "Signing you in..." : "Sign in securely"}
              {!loading && <span className="button-arrow">→</span>}
            </button>
          </form>

          {!isAdminLogin && (
            <>
              <div className="divider">NEW TO PALMYRA?</div>
              <div className="register-line">
                Don&apos;t have an account?
                <Link href="/register">Create account</Link>
              </div>
            </>
          )}

          <div className="security-note">
            <span className="security-icon">✓</span>
            <span>
              Your sign-in is securely handled by Supabase authentication.
              Never share your password or verification codes with anyone.
            </span>
          </div>

          <div className="bottom-links">
            <Link href="/">Home</Link>
            <Link href="/store">Store</Link>
            <Link href="/watch">Watch</Link>
          </div>
        </div>
      </section>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main
          style={{
            minHeight: "100vh",
            display: "grid",
            placeItems: "center",
            background: "#08090b",
            color: "#fff",
            fontFamily: "Arial, sans-serif",
          }}
        >
          Loading Palmyra...
        </main>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
