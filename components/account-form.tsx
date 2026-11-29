"use client";
import { useState } from "react";
import { notify, notifyAfterNavigation } from "./feedback";
import { ArrowRight, Eye, EyeOff, Loader2 } from "lucide-react";
import { createAuthClient } from "@neon/auth/next";
import { GuestEntry } from "./entry";
import { message, request } from "@/lib/client";

const client = createAuthClient();
type Mode = "signin" | "signup" | "verify" | "recover";
export function AccountForm({
  signup,
  nextPath,
}: {
  signup: boolean;
  nextPath: string;
}) {
  const [mode, setMode] = useState<Mode>(signup ? "signup" : "signin");
  const [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [otp, setOtp] = useState("");
  const [visible, setVisible] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const title =
    mode === "signup"
      ? "Start your notebook."
      : mode === "verify"
        ? "Check your inbox."
        : "Welcome back.";
  function switchMode(m: Mode) {
    setMode(m);
    setError("");
    setNotice("");
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const address = email.trim();
      if (mode === "verify") {
        const result = await client.emailOtp.verifyEmail({
          email: address,
          otp,
        });
        if (result.error)
          throw new Error(
            result.error.message || "Check the verification code.",
          );
      }
      if (mode === "signup") {
        const result = await client.signUp.email({
          name: name.trim(),
          email: address,
          password,
        });
        if (result.error)
          throw new Error(
            result.error.message || "Could not create your account.",
          );
        if (!result.data?.token) {
          setMode("verify");
          notify("Check your inbox for a verification code.", "info");
          return;
        }
      } else {
        const result = await client.signIn.email({ email: address, password });
        if (result.error?.code === "EMAIL_NOT_VERIFIED") {
          setMode("verify");
          notify("Check your inbox for a verification code.", "info");
          return;
        }
        if (result.error)
          throw new Error(
            result.error.message || "Check your email and password.",
          );
      }
      await request("/api/access", "POST", { action: "claim" });
      notifyAfterNavigation(
        mode === "signin"
          ? "Signed in. Welcome back."
          : "Your account is ready.",
      );
      window.location.assign(nextPath);
    } catch (e) {
      setError(message(e));
      notify(message(e), "error");
    } finally {
      setBusy(false);
    }
  }
  if (mode === "recover") {
    return (
      <PasswordRecovery
        initialEmail={email}
        onBack={(address, changed) => {
          setEmail(address);
          switchMode("signin");
          if (changed) {
            setPassword("");
            setNotice("Password updated. Sign in with your new password.");
          }
        }}
      />
    );
  }
  return (
    <div className="access-form">
      <h1>{title}</h1>
      <p>
        {mode === "signup"
          ? "An account keeps your projects with you across devices."
          : mode === "verify"
            ? "Enter the verification code sent to " + email + "."
            : "Sign in to pick up your research where you left it."}
      </p>
      <form onSubmit={submit}>
        {mode === "signup" && (
          <label>
            Your name
            <input
              required
              aria-label="Your name"
              autoComplete="name"
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        )}
        {mode !== "verify" ? (
          <>
            <label>
              Email address
              <input
                type="email"
                required
                value={email}
                autoComplete="email"
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label>
              Password
              <span className="input-with-button">
                <input
                  aria-label="Password"
                  required
                  type={visible ? "text" : "password"}
                  minLength={mode === "signup" ? 8 : 1}
                  maxLength={128}
                  autoComplete={
                    mode === "signup" ? "new-password" : "current-password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  aria-label={visible ? "Hide password" : "Show password"}
                  aria-pressed={visible}
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </span>
            </label>
            {mode === "signin" && (
              <button
                className="link recover-link"
                type="button"
                disabled={busy}
                onClick={() => switchMode("recover")}
              >
                Forgot password?
              </button>
            )}
          </>
        ) : (
          <label>
            Verification code
            <input
              required
              autoComplete="one-time-code"
              inputMode="numeric"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
            />
          </label>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
        <button className="action primary" disabled={busy}>
          {mode === "signup"
            ? "Create account"
            : mode === "verify"
              ? "Verify and sign in"
              : "Sign in"}
          {busy ? (
            <Loader2 className="spin" size={16} />
          ) : (
            <ArrowRight size={16} />
          )}
        </button>
      </form>
      {mode === "verify" ? (
        <button
          className="link"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const r = await client.emailOtp.sendVerificationOtp({
                email: email.trim(),
                type: "email-verification",
              });
              if (r.error) throw Error(r.error.message);
              setNotice("A new code is on its way.");
              notify("Verification code requested.");
            } catch (e) {
              setError(message(e));
              notify(message(e), "error");
            } finally {
              setBusy(false);
            }
          }}
        >
          Send another code
        </button>
      ) : (
        <p className="switch-mode">
          {mode === "signup"
            ? "Already have an account? "
            : "New to Moxie Learn? "}
          <button
            className="link"
            onClick={() => switchMode(mode === "signup" ? "signin" : "signup")}
          >
            {mode === "signup" ? "Sign in" : "Create an account"}
          </button>
        </p>
      )}
      <div className="guest-line">
        <GuestEntry href={nextPath} />
        <small>Guest projects stay accessible in this browser.</small>
      </div>
    </div>
  );
}

function PasswordRecovery({
  initialEmail,
  onBack,
}: {
  initialEmail: string;
  onBack: (address: string, changed?: boolean) => void;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [sent, setSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const address = email.trim();
    setBusy(true);
    setError("");
    try {
      if (sent) {
        const result = await client.emailOtp.resetPassword({
          email: address,
          otp: otp.trim(),
          password,
        });
        if (result.error)
          throw Error(result.error.message || "Check the code and try again.");
        notify("Password updated.");
        onBack(address, true);
      } else {
        const result = await client.emailOtp.requestPasswordReset({
          email: address,
        });
        if (result.error)
          throw Error(
            result.error.message || "Could not request a code. Try again.",
          );
        setSent(true);
        notify("Recovery code requested.");
      }
    } catch (e) {
      setError(message(e));
      notify(message(e), "error");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="access-form">
      <h1>{sent ? "Choose a new password." : "Reset your password."}</h1>
      <p>
        {sent
          ? "Enter the recovery code from your account inbox and choose a new password."
          : "Enter the email you use for your notebook to request a recovery code."}
      </p>
      <form onSubmit={submit}>
        <label>
          Email address
          <input
            type="email"
            autoComplete="email"
            required
            readOnly={sent}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        {sent && (
          <>
            <label>
              Recovery code
              <input
                required
                autoComplete="one-time-code"
                inputMode="numeric"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
              />
            </label>
            <label>
              New password
              <input
                type="password"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          </>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="action primary" disabled={busy}>
          {sent ? "Update password" : "Request recovery code"}
          {busy ? (
            <Loader2 className="spin" size={16} />
          ) : (
            <ArrowRight size={16} />
          )}
        </button>
        {sent && (
          <button
            type="button"
            className="link"
            disabled={busy}
            onClick={() => {
              setSent(false);
              setOtp("");
              setError("");
            }}
          >
            Request another code
          </button>
        )}
        <button
          type="button"
          className="link"
          disabled={busy}
          onClick={() => onBack(email)}
        >
          Back to sign in
        </button>
      </form>
    </div>
  );
}
