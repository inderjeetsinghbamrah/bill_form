"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LogOut, ShieldCheck } from "lucide-react";
import { validateMfaCode } from "@/lib/formValidation";
import { CenteredLoader } from "./LedgerLoader";
import { ThemeToggle } from "./ThemeToggle";
import { useToast } from "./ToastProvider";

interface AdminMfaGateProps {
  email: string;
  factorId: string;
  loginPath: string;
}

export function AdminMfaGate({ email, factorId, loginPath }: AdminMfaGateProps) {
  const router = useRouter();
  const toast = useToast();
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateMfaCode(code);
    setCodeError(err);
    if (err) {
      toast.warning(err, { title: "Validation" });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/mfa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ factorId, code }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCode("");
        toast.error(data.error || "Invalid code.", {
          title: "Verification failed",
        });
        return;
      }
      toast.success("Admin console unlocked.", { title: "Verified" });
      router.refresh();
    } catch {
      toast.error("Network error. Try again.", { title: "Network error" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace(loginPath);
    router.refresh();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--surface-canvas)] p-4">
      <CenteredLoader active={submitting} label="Verifying code..." />
      <div className="w-full max-w-md bg-[var(--surface-paper)] border border-[var(--rule)] rounded-lg overflow-hidden">
        <div className="px-6 py-5 border-b border-[var(--rule)] bg-[var(--surface-subtle)] space-y-1">
          <div className="flex items-center justify-between gap-2 text-[var(--ink)]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--accent)]" />
              <h1 className="text-base font-semibold">Two-factor verification</h1>
            </div>
            <ThemeToggle size="sm" />
          </div>
          <p className="text-xs text-[var(--ink-muted)]">
            Signed in as {email}. Enter the 6-digit code from your authenticator app to unlock the admin console.
          </p>
        </div>

        <form onSubmit={handleVerify} noValidate className="p-6 space-y-4">
          <div>
            <label
              htmlFor="gate-mfa-code"
              className="block text-xs font-medium text-[var(--ink)] mb-1"
            >
              6-digit code
            </label>
            <input
              id="gate-mfa-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              autoFocus
              aria-invalid={Boolean(codeError)}
              aria-describedby={codeError ? "gate-mfa-error" : undefined}
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                if (codeError) setCodeError(null);
              }}
              placeholder="000000"
              className={`w-full h-10 px-3 text-center text-lg font-mono tracking-widest bg-[var(--surface-paper)] border rounded-md text-[var(--ink)] ${
                codeError ? "border-[var(--danger)]" : "border-[var(--rule)]"
              }`}
            />
            {codeError && (
              <p
                id="gate-mfa-error"
                className="mt-1 text-[11px] text-[var(--danger)]"
              >
                {codeError}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-9 text-sm font-medium text-[var(--accent-ink)] bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] rounded-md disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            Unlock admin console
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="w-full h-9 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}
