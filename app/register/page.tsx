
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function RegisterPage() {
  const router = useRouter();
  const supabase = createClient();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleRegister = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName) {
      setError("Please enter your full name.");
      return;
    }

    if (cleanName.length > 100) {
      setError("Your name must be 100 characters or less.");
      return;
    }

    if (cleanEmail.length > 254) {
      setError("Please enter a valid email address.");
      return;
    }

    if (password.length < 8) {
      setError("Your password must contain at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Your passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const { data, error: signupError } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo:
            "https://palmyras.vercel.app/auth/callback",
          data: {
            full_name: cleanName,
          },
        },
      });

      if (signupError) {
        setError(signupError.message);
        return;
      }

      if (data.session) {
        router.replace("/store");
        router.refresh();
        return;
      }

      setSuccess(
        "Your account has been created. Please check your email and confirm your email address before signing in.",
      );
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="register-page">
      <style jsx>{`
        .register-page {
          min-height: 100vh;
          display: grid;
          grid-template-columns: 1fr 1fr;
          background: #08090b;
          color: #f5f5f6;
          font-family: Arial, Helvetica, sans-serif;
        }

        .visual-panel {
          position: relative;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          min-height: 100vh;
          overflow: hidden;
          padding: 45px;
          box-sizing: border-box;
          border-right: 1px solid #25262c;
          background:
            radial-gradient(
              ellipse at 75% 40%,
              rgba(237, 38, 56, 0.19),
              transparent 48%
            ),
            linear-gradient(145deg, #17181d, #090a0d 75%);
        }

        .brand {
          position: relative;
          z-index: 1;
          font-size: 30px;
          font-weight: 950;
          letter-spacing: 3px;
        }

        .brand span {
          color: #ed2638;
        }

        .visual-content {
          position: relative;
          z-index: 1;
          max-width: 510px;
          margin: auto 0;
          padding: 65px 0;
        }

        .eyebrow {
          color: #ff6472;
          font-size: 10px;
          font-weight: 850;
          letter-spacing: 3px;
          text-transform: uppercase;
        }

        .visual-content h1 {
          margin: 19px 0;
          font-size: clamp(38px, 5vw, 65px);
          line-height: 1.08;
          letter-spacing: -2.5px;
        }

        .visual-content h1 span {
          color: #ed2638;
        }

        .visual-content p {
          max-width: 420px;
          color: #a1a2aa;
          font-size: 14px;
          line-height: 1.9;
        }

        .visual-bottom {
          position: relative;
          z-index: 1;
          color: #73757e;
          font-size: 10px;
          letter-spacing: 1.5px;
        }

        .form-panel {
          display: grid;
          place-items: center;
          min-height: 100vh;
          padding: 35px 25px;
          box-sizing: border-box;
        }

        .form-container {
          width: 100%;
          max-width: 430px;
        }

        .mobile-brand {
          display: none;
          margin-bottom: 35px;
          font-size: 25px;
          font-weight: 950;
          letter-spacing: 2px;
        }

        .mobile-brand span {
          color: #ed2638;
        }

        .form-heading {
          margin-bottom: 29px;
        }

        .form-heading h2 {
          margin: 10px 0;
          font-size: 31px;
          letter-spacing: -1px;
        }

        .form-heading p {
          margin: 0;
          color: #92939b;
          font-size: 13px;
          line-height: 1.7;
        }

        .field {
          margin-bottom: 17px;
        }

        .field label {
          display: block;
          margin-bottom: 9px;
          color: #c9cad0;
          font-size: 11px;
          font-weight: 750;
          letter-spacing: 0.6px;
        }

        .input-wrap {
          position: relative;
        }

        .field input {
          width: 100%;
          height: 49px;
          padding: 0 14px;
          box-sizing: border-box;
          border: 1px solid #34363e;
          border-radius: 9px;
          outline: none;
          background: #14151a;
          color: #fff;
          font-size: 13px;
          transition: border-color 0.2s, box-shadow 0.2s;
        }

        .field input::placeholder {
          color: #666871;
        }

        .field input:focus {
          border-color: #ed2638;
          box-shadow: 0 0 0 3px rgba(237, 38, 56, 0.1);
        }

        .field input.has-toggle {
          padding-right: 70px;
        }

        .toggle-button {
          position: absolute;
          top: 50%;
          right: 12px;
          transform: translateY(-50%);
          border: 0;
          background: transparent;
          color: #ff7884;
          font-size: 10px;
          font-weight: 800;
          cursor: pointer;
        }

        .password-note {
          margin-top: 8px;
          color: #777982;
          font-size: 10px;
        }

        .error-message,
        .success-message {
          margin-bottom: 17px;
          padding: 12px 13px;
          border-radius: 8px;
          font-size: 12px;
          line-height: 1.7;
        }

        .error-message {
          border: 1px solid #71313a;
          background: #291317;
          color: #ff9ca6;
        }

        .success-message {
          border: 1px solid #245c42;
          background: #10251b;
          color: #91e0b6;
        }

        .submit-button {
          display: flex;
          width: 100%;
          height: 49px;
          align-items: center;
          justify-content: center;
          margin-top: 22px;
          border: 1px solid #ed2638;
          border-radius: 9px;
          background: #ed2638;
          color: #fff;
          font-size: 12px;
          font-weight: 850;
          letter-spacing: 0.5px;
          cursor: pointer;
          transition: background 0.2s, transform 0.2s;
        }

        .submit-button:hover:not(:disabled) {
          transform: translateY(-1px);
          background: #d91e30;
        }

        .submit-button:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .login-link {
          margin-top: 25px;
          color: #92939b;
          font-size: 12px;
          text-align: center;
        }

        .login-link a {
          color: #ff7884;
          font-weight: 800;
          text-decoration: none;
        }

        .login-link a:hover {
          text-decoration: underline;
        }

        .back-link {
          display: block;
          margin-top: 28px;
          color: #777982;
          font-size: 11px;
          text-align: center;
          text-decoration: none;
        }

        .back-link:hover {
          color: #fff;
        }

        @media (max-width: 850px) {
          .register-page {
            grid-template-columns: 1fr;
          }

          .visual-panel {
            display: none;
          }

          .form-panel {
            padding: 35px 22px;
          }

          .mobile-brand {
            display: block;
          }
        }

        @media (max-width: 480px) {
          .form-panel {
            padding: 28px 20px;
          }

          .form-heading h2 {
            font-size: 27px;
          }
        }
      `}</style>

      <section className="visual-panel">
        <div className="brand">
          PALMYRA<span>.</span>
        </div>

        <div className="visual-content">
          <div className="eyebrow">Welcome to Palmyra</div>
          <h1>
            Be part of
            <br />
            something
            <br />
            <span>different.</span>
          </h1>
          <p>
            Discover entertainment, sports, digital culture and
            the Palmyra collection. Create your account and
            become part of the community.
          </p>
        </div>

        <div className="visual-bottom">
          PALMYRA · ENTERTAINMENT · CULTURE · LIFESTYLE
        </div>
      </section>

      <section className="form-panel">
        <div className="form-container">
          <div className="mobile-brand">
            PALMYRA<span>.</span>
          </div>

          <div className="form-heading">
            <div className="eyebrow">Create your account</div>
            <h2>Join Palmyra.</h2>
            <p>
              Enter your details below to create your Palmyra account.
            </p>
          </div>

          <form onSubmit={handleRegister}>
            <div className="field">
              <label htmlFor="fullName">FULL NAME</label>
              <input
                id="fullName"
                type="text"
                placeholder="Enter your full name"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                maxLength={100}
                autoComplete="name"
                required
                disabled={loading}
              />
            </div>

            <div className="field">
              <label htmlFor="email">EMAIL ADDRESS</label>
              <input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                maxLength={254}
                autoComplete="email"
                required
                disabled={loading}
              />
            </div>

            <div className="field">
              <label htmlFor="password">PASSWORD</label>
              <div className="input-wrap">
                <input
                  className="has-toggle"
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Create a password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  required
                  disabled={loading}
                />
                <button
                  className="toggle-button"
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? "HIDE" : "SHOW"}
                </button>
              </div>
              <div className="password-note">
                Use at least 8 characters.
              </div>
            </div>

            <div className="field">
              <label htmlFor="confirmPassword">CONFIRM PASSWORD</label>
              <div className="input-wrap">
                <input
                  className="has-toggle"
                  id="confirmPassword"
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder="Enter your password again"
                  value={confirmPassword}
                  onChange={(event) =>
                    setConfirmPassword(event.target.value)
                  }
                  autoComplete="new-password"
                  required
                  disabled={loading}
                />
                <button
                  className="toggle-button"
                  type="button"
                  onClick={() =>
                    setShowConfirmPassword(!showConfirmPassword)
                  }
                >
                  {showConfirmPassword ? "HIDE" : "SHOW"}
                </button>
              </div>
            </div>

            {error && (
              <div className="error-message" role="alert">
                {error}
              </div>
            )}

            {success && (
              <div className="success-message" role="status">
                {success}
                <div style={{ marginTop: 10 }}>
                  <Link
                    href="/login"
                    style={{
                      color: "#a5edc5",
                      fontWeight: 800,
                      textDecoration: "underline",
                    }}
                  >
                    Go to Login →
                  </Link>
                </div>
              </div>
            )}

            <button
              className="submit-button"
              type="submit"
              disabled={loading || Boolean(success)}
            >
              {loading ? "CREATING YOUR ACCOUNT..." : "CREATE ACCOUNT →"}
            </button>
          </form>

          <div className="login-link">
            Already have an account?{" "}
            <Link href="/login">Sign in</Link>
          </div>

          <Link href="/" className="back-link">
            ← Back to Palmyra
          </Link>
        </div>
      </section>
    </main>
  );
}
