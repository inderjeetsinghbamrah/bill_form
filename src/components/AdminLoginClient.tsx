"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
} from "lucide-react";
import {
  type FieldErrors,
  validateLoginFields,
  validateMfaCode,
} from "@/lib/formValidation";
import { BrandStripe, CenteredLoader } from "./LedgerLoader";
import { ThemeToggle } from "./ThemeToggle";
import { useToast } from "./ToastProvider";

interface AdminLoginClientProps {
  consolePath: string;
  expired?: boolean;
}

export function AdminLoginClient({
  consolePath,
  expired = false,
}: AdminLoginClientProps) {
  const router = useRouter();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [website, setWebsite] = useState(""); // invisible honeypot trap
  const [showPassword, setShowPassword] = useState(false);
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<
    FieldErrors<"email" | "password" | "mfaCode">
  >({});

  useEffect(() => {
    if (expired) {
      toast.warning("Session expired due to inactivity. Sign in again.", {
        title: "Session expired",
        id: "session-expired",
      });
    }
  }, [expired, toast]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateLoginFields(email, password);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      toast.warning("Please correct the highlighted fields.", {
        title: "Validation",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password, website }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPassword("");
        toast.error(data.error || "Invalid credentials.", {
          title: "Sign-in failed",
        });
        return;
      }
      if (data.mfaRequired && data.factorId) {
        setPassword("");
        setFieldErrors({});
        setMfaFactorId(data.factorId);
        toast.info("Enter the 6-digit code from your authenticator app.", {
          title: "Verification required",
        });
        return;
      }
      toast.success("Signed in successfully.", { title: "Welcome" });
      router.replace(consolePath);
      router.refresh();
    } catch {
      toast.error("Connection failed. Try again.", { title: "Network error" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaFactorId) return;
    const codeErr = validateMfaCode(mfaCode);
    setFieldErrors(codeErr ? { mfaCode: codeErr } : {});
    if (codeErr) {
      toast.warning(codeErr, { title: "Validation" });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/mfa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ factorId: mfaFactorId, code: mfaCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMfaCode("");
        toast.error(data.error || "Invalid verification code.", {
          title: "Verification failed",
        });
        return;
      }
      toast.success("Two-factor verification complete.", { title: "Verified" });
      router.replace(consolePath);
      router.refresh();
    } catch {
      toast.error("Connection failed. Try again.", { title: "Network error" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--surface-canvas)] text-[var(--ink)]">
      <BrandStripe />
      <CenteredLoader
        active={submitting}
        label={mfaFactorId ? "Verifying code..." : "Signing in..."}
      />

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-sm bg-[var(--surface-paper)] border border-[var(--rule)] rounded-lg overflow-hidden">
          <div className="px-6 py-5 border-b border-[var(--rule)] bg-[var(--surface-subtle)] space-y-1">
            <div className="flex items-center justify-between gap-2 text-[var(--ink)]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[var(--accent)]" />
                <h1 className="text-base font-semibold">
                  {mfaFactorId ? "Two-factor verification" : "Sign in"}
                </h1>
              </div>
              <ThemeToggle size="sm" />
            </div>
            <p className="text-xs text-[var(--ink-muted)]">
              {mfaFactorId
                ? "Enter the 6-digit code from your authenticator app."
                : "Authorized personnel only."}
            </p>
          </div>

          <div className="p-6 space-y-4">
            {mfaFactorId ? (
              <form onSubmit={handleMfaSubmit} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="mfa-code"
                    className="block text-xs font-medium text-[var(--ink)] mb-1"
                  >
                    Authenticator code
                  </label>
                  <input
                    id="mfa-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    autoFocus
                    aria-invalid={Boolean(fieldErrors.mfaCode)}
                    aria-describedby={fieldErrors.mfaCode ? "mfa-code-error" : undefined}
                    value={mfaCode}
                    onChange={(e) => {
                      setMfaCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                      if (fieldErrors.mfaCode) setFieldErrors({});
                    }}
                    placeholder="000000"
                    className={`w-full h-10 px-3 text-center text-lg font-mono tracking-widest bg-[var(--surface-paper)] border rounded-md text-[var(--ink)] ${
                      fieldErrors.mfaCode
                        ? "border-[var(--danger)]"
                        : "border-[var(--rule)]"
                    }`}
                  />
                  {fieldErrors.mfaCode && (
                    <p
                      id="mfa-code-error"
                      className="mt-1 text-[11px] text-[var(--danger)]"
                    >
                      {fieldErrors.mfaCode}
                    </p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-9 text-sm font-medium text-[var(--accent-ink)] bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] rounded-md disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Verify
                </button>
              </form>
            ) : (
              <form onSubmit={handlePasswordSubmit} noValidate className="space-y-3.5">
                {/* Invisible honeypot field against credential-stuffing bots */}
                <div
                  aria-hidden="true"
                  className="absolute -left-[9999px] h-0 w-0 overflow-hidden"
                >
                  <label htmlFor="website-field">Website</label>
                  <input
                    id="website-field"
                    name="website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                  />
                </div>

                <div>
                  <label
                    htmlFor="gate-email"
                    className="block text-xs font-medium text-[var(--ink)] mb-1"
                  >
                    Email
                  </label>
                  <input
                    id="gate-email"
                    type="email"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    autoFocus
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? "gate-email-error" : undefined}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldErrors.email) {
                        setFieldErrors((prev) => ({ ...prev, email: undefined }));
                      }
                    }}
                    className={`w-full h-9 px-3 text-sm bg-[var(--surface-paper)] border rounded-md text-[var(--ink)] ${
                      fieldErrors.email
                        ? "border-[var(--danger)]"
                        : "border-[var(--rule)]"
                    }`}
                  />
                  {fieldErrors.email && (
                    <p
                      id="gate-email-error"
                      className="mt-1 text-[11px] text-[var(--danger)]"
                    >
                      {fieldErrors.email}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="gate-password"
                    className="block text-xs font-medium text-[var(--ink)] mb-1"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="gate-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      autoCapitalize="none"
                      spellCheck={false}
                      aria-invalid={Boolean(fieldErrors.password)}
                      aria-describedby={fieldErrors.password ? "gate-password-error" : undefined}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (fieldErrors.password) {
                          setFieldErrors((prev) => ({ ...prev, password: undefined }));
                        }
                      }}
                      className={`w-full h-9 pl-3 pr-9 text-sm bg-[var(--surface-paper)] border rounded-md text-[var(--ink)] ${
                        fieldErrors.password
                          ? "border-[var(--danger)]"
                          : "border-[var(--rule)]"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-0 top-0 h-9 w-9 flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p
                      id="gate-password-error"
                      className="mt-1 text-[11px] text-[var(--danger)]"
                    >
                      {fieldErrors.password}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-9 text-sm font-medium text-[var(--accent-ink)] bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] rounded-md disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Lock className="w-4 h-4" />
                  )}
                  Sign in
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
