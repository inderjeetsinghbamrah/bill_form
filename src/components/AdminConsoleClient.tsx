"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Loader2,
  LogOut,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type {
  AuditLogEntry,
  BillType,
  ClassRecord,
  ProformaStatus,
  ProformaType,
  SubjectRecord,
} from "@/lib/types";
import {
  type FieldErrors,
  validateMfaCode,
  validatePasswordChange,
  validateProformaFields,
} from "@/lib/formValidation";
import { BrandStripe, CenteredLoader } from "./LedgerLoader";
import { SubjectsManager } from "./SubjectsManager";
import { ClassesManager } from "./ClassesManager";
import { ThemeToggle } from "./ThemeToggle";
import { useToast } from "./ToastProvider";

interface AdminInfo {
  id: string;
  email: string;
  aal: "aal1" | "aal2";
  mfaEnrolled: boolean;
  verifiedFactors: { id: string; friendlyName: string }[];
}

interface AdminConsoleClientProps {
  admin: AdminInfo;
  loginPath: string;
  initialTab?: AdminTab;
  initialProformas: ProformaType[];
  initialSubjects: SubjectRecord[];
  initialClasses: ClassRecord[];
  initialAuditLogs: AuditLogEntry[];
}

type AdminTab = "proformas" | "subjects" | "classes" | "security";

interface ProformaFormState {
  id: string | null;
  slug: string;
  name: string;
  description: string;
  form_heading: string;
  badge_label: string;
  default_bill_type: BillType;
  default_rows: string;
  default_rate: string;
  status: ProformaStatus;
  sort_order: string;
}

const EMPTY_PROFORMA_FORM: ProformaFormState = {
  id: null,
  slug: "",
  name: "",
  description: "",
  form_heading: "",
  badge_label: "BILL FORM",
  default_bill_type: "practical",
  default_rows: "10",
  default_rate: "",
  status: "active",
  sort_order: "30",
};

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 62);
}

export function AdminConsoleClient({
  admin,
  loginPath,
  initialTab = "proformas",
  initialProformas,
  initialSubjects,
  initialClasses,
  initialAuditLogs,
}: AdminConsoleClientProps) {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [proformas, setProformas] = useState<ProformaType[]>(initialProformas);
  const [subjects, setSubjects] = useState<SubjectRecord[]>(initialSubjects);
  const [classes, setClasses] = useState<ClassRecord[]>(initialClasses);
  const [auditLogs] = useState<AuditLogEntry[]>(initialAuditLogs);

  // Proforma editor state
  const [proformaForm, setProformaForm] =
    useState<ProformaFormState>(EMPTY_PROFORMA_FORM);
  const [proformaErrors, setProformaErrors] = useState<
    FieldErrors<
      | "name"
      | "slug"
      | "description"
      | "form_heading"
      | "badge_label"
      | "default_rows"
      | "default_rate"
      | "sort_order"
    >
  >({});
  const [savingProforma, setSavingProforma] = useState(false);
  const [subjectsBusy, setSubjectsBusy] = useState(false);
  const [classesBusy, setClassesBusy] = useState(false);

  // Password setup state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordErrors, setPasswordErrors] = useState<
    FieldErrors<"password" | "confirmPassword">
  >({});
  const [savingPassword, setSavingPassword] = useState(false);

  // MFA enrollment state
  const [mfaEnrollData, setMfaEnrollData] = useState<{
    factorId: string;
    qrCode: string;
    secret: string;
  } | null>(null);
  const [mfaVerifyCode, setMfaVerifyCode] = useState("");
  const [mfaError, setMfaError] = useState<string | null>(null);
  const [mfaBusy, setMfaBusy] = useState(false);

  const reloadSubjects = async () => {
    const res = await fetch("/api/admin/subjects", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.subjects)) setSubjects(data.subjects);
    }
  };

  const reloadClasses = async () => {
    const res = await fetch("/api/admin/classes", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.classes)) setClasses(data.classes);
    }
  };

  const reloadProformas = async () => {
    const res = await fetch("/api/admin/proformas", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.proformas)) setProformas(data.proformas);
    }
  };

  const handleSaveProforma = async (e: React.FormEvent) => {
    e.preventDefault();
    const { errors, parsedRows, parsedRate, parsedSortOrder } =
      validateProformaFields(proformaForm);
    setProformaErrors(errors);
    if (Object.keys(errors).length > 0) {
      toast.warning("Please correct the highlighted proforma fields.", {
        title: "Validation",
      });
      return;
    }

    setSavingProforma(true);
    try {
      const isEdit = proformaForm.id !== null;
      const url = isEdit
        ? `/api/admin/proformas/${proformaForm.id}`
        : "/api/admin/proformas";
      const method = isEdit ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: proformaForm.slug || slugify(proformaForm.name),
          name: proformaForm.name.trim(),
          description: proformaForm.description.trim(),
          form_heading: (
            proformaForm.form_heading || proformaForm.name.toUpperCase()
          ).trim(),
          badge_label: proformaForm.badge_label.trim(),
          default_bill_type: proformaForm.default_bill_type,
          default_rows: parsedRows,
          default_rate: parsedRate,
          status: proformaForm.status,
          sort_order: parsedSortOrder,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not save proforma.", {
          title: "Save failed",
        });
        return;
      }

      await reloadProformas();
      setProformaForm(EMPTY_PROFORMA_FORM);
      setProformaErrors({});
      toast.success(
        isEdit
          ? `Updated "${data.proforma.name}". Portal updated immediately.`
          : `Added "${data.proforma.name}". Portal updated immediately.`,
        { title: isEdit ? "Proforma updated" : "Proforma added" }
      );
    } catch {
      toast.error("Network error while saving.", { title: "Network error" });
    } finally {
      setSavingProforma(false);
    }
  };

  const handleEditProforma = (p: ProformaType) => {
    setProformaForm({
      id: p.id,
      slug: p.slug,
      name: p.name,
      description: p.description,
      form_heading: p.form_heading,
      badge_label: p.badge_label,
      default_bill_type: p.default_bill_type,
      default_rows: String(p.default_rows),
      default_rate: p.default_rate !== null ? String(p.default_rate) : "",
      status: p.status,
      sort_order: String(p.sort_order),
    });
    setProformaErrors({});
  };

  const handleDeleteProforma = async (p: ProformaType) => {
    if (!window.confirm(`Delete "${p.name}"? Subjects linked to it will also be removed.`)) {
      return;
    }
    try {
      const res = await fetch(`/api/admin/proformas/${p.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not delete proforma.", {
          title: "Delete failed",
        });
        return;
      }
      await Promise.all([reloadProformas(), reloadSubjects()]);
      toast.warning(`Deleted "${p.name}".`, { title: "Proforma deleted" });
    } catch {
      toast.error("Network error deleting proforma.", { title: "Network error" });
    }
  };

  const handleStartMfaEnroll = async () => {
    setMfaBusy(true);
    setMfaError(null);
    try {
      const res = await fetch("/api/auth/mfa/enroll", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not start 2FA setup.", {
          title: "2FA setup failed",
        });
        return;
      }
      setMfaEnrollData({
        factorId: data.factorId,
        qrCode: data.qrCode,
        secret: data.secret,
      });
      toast.info("Scan the QR code and enter your 6-digit code.", {
        title: "2FA setup started",
      });
    } catch {
      toast.error("Network error starting 2FA setup.", {
        title: "Network error",
      });
    } finally {
      setMfaBusy(false);
    }
  };

  const handleConfirmMfaEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaEnrollData) return;
    const err = validateMfaCode(mfaVerifyCode);
    setMfaError(err);
    if (err) {
      toast.warning(err, { title: "Validation" });
      return;
    }
    setMfaBusy(true);
    try {
      const res = await fetch("/api/auth/mfa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          factorId: mfaEnrollData.factorId,
          code: mfaVerifyCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Verification code rejected.", {
          title: "2FA failed",
        });
        return;
      }
      setMfaEnrollData(null);
      setMfaVerifyCode("");
      setMfaError(null);
      toast.success(
        "Authenticator app enabled. Future sign-ins require a 6-digit code.",
        { title: "2FA enabled" }
      );
      router.refresh();
    } catch {
      toast.error("Network error verifying code.", { title: "Network error" });
    } finally {
      setMfaBusy(false);
    }
  };

  const handleRemoveMfa = async (factorId: string) => {
    if (!window.confirm("Remove authenticator 2FA from your admin account?")) {
      return;
    }
    setMfaBusy(true);
    try {
      const res = await fetch("/api/auth/mfa/unenroll", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ factorId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not remove 2FA factor.", {
          title: "Removal failed",
        });
        return;
      }
      toast.warning("Authenticator factor removed.", { title: "2FA removed" });
      router.refresh();
    } catch {
      toast.error("Network error removing 2FA factor.", {
        title: "Network error",
      });
    } finally {
      setMfaBusy(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validatePasswordChange(newPassword, confirmPassword);
    setPasswordErrors(errs);
    if (Object.keys(errs).length > 0) {
      toast.warning("Please correct the password fields.", {
        title: "Validation",
      });
      return;
    }
    setSavingPassword(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not update password.", {
          title: "Update failed",
        });
        return;
      }
      setNewPassword("");
      setConfirmPassword("");
      setPasswordErrors({});
      toast.success(
        "Admin password updated. Use it on your next sign-in.",
        { title: "Password updated" }
      );
    } catch {
      toast.error("Network error updating password.", {
        title: "Network error",
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSignOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace(loginPath);
    router.refresh();
  };

  const isBusy =
    savingProforma ||
    subjectsBusy ||
    classesBusy ||
    mfaBusy ||
    savingPassword;

  const busyLabel = savingProforma
    ? "Saving proforma..."
    : subjectsBusy
      ? "Updating subjects..."
      : classesBusy
        ? "Updating classes..."
        : mfaBusy
          ? "Updating security..."
          : "Updating password...";

  return (
    <div className="min-h-screen flex flex-col bg-[var(--surface-canvas)] text-[var(--ink)]">
      <BrandStripe />
      <CenteredLoader active={isBusy} label={busyLabel} />

      <header className="sticky top-0 z-30 bg-[var(--surface-paper)] border-b border-[var(--rule)] px-3 sm:px-6 min-h-14 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div className="flex flex-wrap items-center gap-3 sm:gap-6 min-w-0 max-w-full">
          <Link href="/" className="flex items-center gap-2.5 py-2 shrink-0">
            <Image
              src="/punjab-teched-logo.png"
              alt="Punjab TechEd"
              width={28}
              height={28}
              preload
              className="w-7 h-7 object-contain"
            />
            <span className="text-sm font-semibold tracking-tight text-[var(--ink)]">
              PSBTE &amp; IT
              <span className="font-normal text-[var(--ink-muted)] ml-1.5">
                Admin
              </span>
            </span>
          </Link>

          <nav
            aria-label="Admin sections"
            className="flex items-center gap-3 sm:gap-5 overflow-x-auto max-w-full pb-px"
          >
            {(
              [
                ["proformas", "Proformas"],
                ["subjects", "Subjects & codes"],
                ["classes", "Classes / Sem / Course"],
                ["security", "Security"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                }}
                className={`h-11 sm:h-14 -mb-px px-1 text-xs sm:text-sm font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === id
                    ? "border-[var(--accent)] text-[var(--accent)]"
                    : "border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]"
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-2 py-2 sm:py-0">
          <span className="hidden md:inline text-xs text-[var(--ink-muted)]">
            {admin.email}
          </span>
          <Link
            href="/"
            className="h-8 px-3 text-xs font-medium text-[var(--ink)] bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md hover:bg-[var(--surface-subtle)] flex items-center"
          >
            Open portal
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="h-8 px-3 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--danger)] border border-[var(--rule)] rounded-md flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
          <ThemeToggle size="sm" />
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {tab === "proformas" && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSaveProforma}
              noValidate
              className="xl:col-span-4 bg-[var(--surface-paper)] border border-[var(--rule)] rounded-lg overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-[var(--rule)] bg-[var(--surface-subtle)] flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--ink)]">
                  {proformaForm.id ? "Edit proforma" : "Add proforma"}
                </h2>
                {proformaForm.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setProformaForm(EMPTY_PROFORMA_FORM);
                      setProformaErrors({});
                    }}
                    className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>

              <div className="p-5 space-y-3 text-sm">
                <div>
                  <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                    Proforma name
                  </label>
                  <input
                    type="text"
                    aria-invalid={Boolean(proformaErrors.name)}
                    value={proformaForm.name}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setProformaForm((prev) => ({
                        ...prev,
                        name: nextName,
                        slug: prev.id ? prev.slug : slugify(nextName),
                        form_heading: prev.form_heading
                          ? prev.form_heading
                          : nextName.toUpperCase(),
                      }));
                      if (proformaErrors.name) {
                        setProformaErrors((prev) => ({ ...prev, name: undefined }));
                      }
                    }}
                    placeholder="Paper Setting Bill"
                    className={`w-full h-9 px-3 bg-[var(--surface-paper)] border rounded-md ${
                      proformaErrors.name
                        ? "border-[var(--danger)]"
                        : "border-[var(--rule)]"
                    }`}
                  />
                  {proformaErrors.name && (
                    <p className="mt-1 text-[11px] text-[var(--danger)]">
                      {proformaErrors.name}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                    Slug (identifier)
                  </label>
                  <input
                    type="text"
                    disabled={Boolean(proformaForm.id)}
                    aria-invalid={Boolean(proformaErrors.slug)}
                    value={proformaForm.slug}
                    onChange={(e) => {
                      setProformaForm((prev) => ({
                        ...prev,
                        slug: slugify(e.target.value),
                      }));
                      if (proformaErrors.slug) {
                        setProformaErrors((prev) => ({ ...prev, slug: undefined }));
                      }
                    }}
                    placeholder="paper-setting-bill"
                    className={`w-full h-9 px-3 bg-[var(--surface-paper)] border rounded-md font-mono text-xs disabled:opacity-60 ${
                      proformaErrors.slug
                        ? "border-[var(--danger)]"
                        : "border-[var(--rule)]"
                    }`}
                  />
                  {proformaErrors.slug && (
                    <p className="mt-1 text-[11px] text-[var(--danger)]">
                      {proformaErrors.slug}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                    Description
                  </label>
                  <input
                    type="text"
                    aria-invalid={Boolean(proformaErrors.description)}
                    value={proformaForm.description}
                    onChange={(e) => {
                      setProformaForm((prev) => ({
                        ...prev,
                        description: e.target.value,
                      }));
                      if (proformaErrors.description) {
                        setProformaErrors((prev) => ({
                          ...prev,
                          description: undefined,
                        }));
                      }
                    }}
                    placeholder="Shown in the register and dropdown"
                    className={`w-full h-9 px-3 bg-[var(--surface-paper)] border rounded-md ${
                      proformaErrors.description
                        ? "border-[var(--danger)]"
                        : "border-[var(--rule)]"
                    }`}
                  />
                  {proformaErrors.description && (
                    <p className="mt-1 text-[11px] text-[var(--danger)]">
                      {proformaErrors.description}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                      Print heading
                    </label>
                    <input
                      type="text"
                      aria-invalid={Boolean(proformaErrors.form_heading)}
                      value={proformaForm.form_heading}
                      onChange={(e) => {
                        setProformaForm((prev) => ({
                          ...prev,
                          form_heading: e.target.value,
                        }));
                        if (proformaErrors.form_heading) {
                          setProformaErrors((prev) => ({
                            ...prev,
                            form_heading: undefined,
                          }));
                        }
                      }}
                      placeholder="THEORY EXAMINATION"
                      className={`w-full h-9 px-2.5 bg-[var(--surface-paper)] border rounded-md text-xs ${
                        proformaErrors.form_heading
                          ? "border-[var(--danger)]"
                          : "border-[var(--rule)]"
                      }`}
                    />
                    {proformaErrors.form_heading && (
                      <p className="mt-1 text-[11px] text-[var(--danger)]">
                        {proformaErrors.form_heading}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                      Corner badge
                    </label>
                    <input
                      type="text"
                      aria-invalid={Boolean(proformaErrors.badge_label)}
                      value={proformaForm.badge_label}
                      onChange={(e) => {
                        setProformaForm((prev) => ({
                          ...prev,
                          badge_label: e.target.value,
                        }));
                        if (proformaErrors.badge_label) {
                          setProformaErrors((prev) => ({
                            ...prev,
                            badge_label: undefined,
                          }));
                        }
                      }}
                      placeholder="BILL FORM"
                      className={`w-full h-9 px-2.5 bg-[var(--surface-paper)] border rounded-md text-xs ${
                        proformaErrors.badge_label
                          ? "border-[var(--danger)]"
                          : "border-[var(--rule)]"
                      }`}
                    />
                    {proformaErrors.badge_label && (
                      <p className="mt-1 text-[11px] text-[var(--danger)]">
                        {proformaErrors.badge_label}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                      Default bill type
                    </label>
                    <select
                      value={proformaForm.default_bill_type}
                      onChange={(e) =>
                        setProformaForm((prev) => ({
                          ...prev,
                          default_bill_type: e.target.value as BillType,
                        }))
                      }
                      className="w-full h-9 px-2.5 bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md text-xs"
                    >
                      <option value="practical">Practical</option>
                      <option value="theory">Theory</option>
                      <option value="both">Practical &amp; theory</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                      Status
                    </label>
                    <select
                      value={proformaForm.status}
                      onChange={(e) =>
                        setProformaForm((prev) => ({
                          ...prev,
                          status: e.target.value as ProformaStatus,
                        }))
                      }
                      className="w-full h-9 px-2.5 bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md text-xs"
                    >
                      <option value="active">Active (visible in form)</option>
                      <option value="planned">Planned (register only)</option>
                      <option value="archived">Archived (hidden)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                      Rows
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      aria-invalid={Boolean(proformaErrors.default_rows)}
                      value={proformaForm.default_rows}
                      onChange={(e) => {
                        setProformaForm((prev) => ({
                          ...prev,
                          default_rows: e.target.value,
                        }));
                        if (proformaErrors.default_rows) {
                          setProformaErrors((prev) => ({
                            ...prev,
                            default_rows: undefined,
                          }));
                        }
                      }}
                      className={`w-full h-9 px-2.5 bg-[var(--surface-paper)] border rounded-md tabular-nums ${
                        proformaErrors.default_rows
                          ? "border-[var(--danger)]"
                          : "border-[var(--rule)]"
                      }`}
                    />
                    {proformaErrors.default_rows && (
                      <p className="mt-1 text-[10px] text-[var(--danger)]">
                        {proformaErrors.default_rows}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                      Default rate
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      aria-invalid={Boolean(proformaErrors.default_rate)}
                      value={proformaForm.default_rate}
                      onChange={(e) => {
                        setProformaForm((prev) => ({
                          ...prev,
                          default_rate: e.target.value,
                        }));
                        if (proformaErrors.default_rate) {
                          setProformaErrors((prev) => ({
                            ...prev,
                            default_rate: undefined,
                          }));
                        }
                      }}
                      placeholder="Optional"
                      className={`w-full h-9 px-2.5 bg-[var(--surface-paper)] border rounded-md tabular-nums ${
                        proformaErrors.default_rate
                          ? "border-[var(--danger)]"
                          : "border-[var(--rule)]"
                      }`}
                    />
                    {proformaErrors.default_rate && (
                      <p className="mt-1 text-[10px] text-[var(--danger)]">
                        {proformaErrors.default_rate}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                      Order
                    </label>
                    <input
                      type="number"
                      aria-invalid={Boolean(proformaErrors.sort_order)}
                      value={proformaForm.sort_order}
                      onChange={(e) => {
                        setProformaForm((prev) => ({
                          ...prev,
                          sort_order: e.target.value,
                        }));
                        if (proformaErrors.sort_order) {
                          setProformaErrors((prev) => ({
                            ...prev,
                            sort_order: undefined,
                          }));
                        }
                      }}
                      className={`w-full h-9 px-2.5 bg-[var(--surface-paper)] border rounded-md tabular-nums ${
                        proformaErrors.sort_order
                          ? "border-[var(--danger)]"
                          : "border-[var(--rule)]"
                      }`}
                    />
                    {proformaErrors.sort_order && (
                      <p className="mt-1 text-[10px] text-[var(--danger)]">
                        {proformaErrors.sort_order}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingProforma}
                  className="w-full h-9 text-sm font-medium text-[var(--accent-ink)] bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] rounded-md disabled:opacity-60 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {savingProforma ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  {proformaForm.id ? "Save changes" : "Add proforma"}
                </button>
              </div>
            </form>

            <section className="xl:col-span-8 bg-[var(--surface-paper)] border border-[var(--rule)] rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[var(--rule)] bg-[var(--surface-subtle)] flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--ink)]">
                  Configured proformas
                </h2>
                <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                  {proformas.length} total
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[var(--rule)] text-xs font-medium text-[var(--ink-muted)]">
                      <th className="px-5 py-2.5">Proforma</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5 text-right">Subjects</th>
                      <th className="px-4 py-2.5 text-right">Bills</th>
                      <th className="px-5 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--rule)]">
                    {proformas.map((p) => (
                      <tr key={p.id} className="hover:bg-[var(--surface-subtle)]">
                        <td className="px-5 py-3">
                          <div className="font-medium text-[var(--ink)]">
                            {p.name}
                          </div>
                          <div className="text-xs text-[var(--ink-muted)] font-mono">
                            {p.slug}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs capitalize text-[var(--ink-muted)]">
                          {p.status}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-xs text-[var(--ink-muted)]">
                          {p.subject_count ?? 0}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-xs text-[var(--ink-muted)]">
                          {p.bill_count ?? 0}
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleEditProforma(p)}
                            aria-label={`Edit ${p.name}`}
                            className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--accent)] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProforma(p)}
                            aria-label={`Delete ${p.name}`}
                            className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {tab === "subjects" && (
          <SubjectsManager
            proformas={proformas}
            subjects={subjects}
            classes={classes}
            onReload={async () => {
              await Promise.all([reloadSubjects(), reloadProformas()]);
            }}
            onBusyChange={setSubjectsBusy}
          />
        )}

        {tab === "classes" && (
          <ClassesManager
            proformas={proformas}
            classes={classes}
            onReload={async () => {
              await Promise.all([
                reloadClasses(),
                reloadSubjects(),
                reloadProformas(),
              ]);
            }}
            onBusyChange={setClassesBusy}
          />
        )}

        {tab === "security" && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <section className="xl:col-span-5 bg-[var(--surface-paper)] border border-[var(--rule)] rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[var(--rule)] bg-[var(--surface-subtle)] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[var(--accent)]" />
                <h2 className="text-sm font-semibold text-[var(--ink)]">
                  Account &amp; two-factor auth
                </h2>
              </div>

              <div className="p-5 space-y-4 text-sm">
                <dl className="space-y-2 text-xs">
                  <div className="flex justify-between py-1 border-b border-[var(--rule)]">
                    <dt className="text-[var(--ink-muted)]">Authorized email</dt>
                    <dd className="font-medium text-[var(--ink)]">{admin.email}</dd>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[var(--rule)]">
                    <dt className="text-[var(--ink-muted)]">Session assurance</dt>
                    <dd className="font-mono font-medium uppercase text-[var(--ink)]">
                      {admin.aal}
                    </dd>
                  </div>
                  <div className="flex justify-between py-1">
                    <dt className="text-[var(--ink-muted)]">Authenticator 2FA</dt>
                    <dd className="font-medium text-[var(--ink)]">
                      {admin.mfaEnrolled ? "Enabled" : "Not enrolled"}
                    </dd>
                  </div>
                </dl>

                {admin.verifiedFactors.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-[var(--rule)]">
                    {admin.verifiedFactors.map((f) => (
                      <div
                        key={f.id}
                        className="flex items-center justify-between text-xs bg-[var(--surface-subtle)] border border-[var(--rule)] rounded px-3 py-2"
                      >
                        <span className="font-medium text-[var(--ink)]">
                          {f.friendlyName || "Authenticator app"}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveMfa(f.id)}
                          disabled={mfaBusy}
                          className="text-[var(--danger)] hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {!mfaEnrollData ? (
                  <button
                    type="button"
                    onClick={handleStartMfaEnroll}
                    disabled={mfaBusy}
                    className="w-full h-9 text-xs font-medium text-[var(--accent-ink)] bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] rounded-md disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {mfaBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {admin.mfaEnrolled
                      ? "Add another authenticator app"
                      : "Enable authenticator app (2FA)"}
                  </button>
                ) : (
                  <form
                    onSubmit={handleConfirmMfaEnroll}
                    noValidate
                    className="space-y-3 pt-3 border-t border-[var(--rule)]"
                  >
                    <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                      Scan this QR code in Google Authenticator, 1Password, or
                      Authy, then enter the 6-digit code below.
                    </p>
                    <div className="flex justify-center bg-white p-3 rounded border border-[var(--rule)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={mfaEnrollData.qrCode}
                        alt="Authenticator QR code"
                        width={180}
                        height={180}
                      />
                    </div>
                    <div className="text-[11px] font-mono break-all bg-[var(--surface-subtle)] border border-[var(--rule)] rounded px-2.5 py-2 text-[var(--ink-muted)]">
                      {mfaEnrollData.secret}
                    </div>
                    <div>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        aria-invalid={Boolean(mfaError)}
                        value={mfaVerifyCode}
                        onChange={(e) => {
                          setMfaVerifyCode(
                            e.target.value.replace(/\D/g, "").slice(0, 6)
                          );
                          if (mfaError) setMfaError(null);
                        }}
                        placeholder="6-digit code"
                        className={`w-full h-9 px-3 text-center font-mono tracking-widest bg-[var(--surface-paper)] border rounded-md ${
                          mfaError ? "border-[var(--danger)]" : "border-[var(--rule)]"
                        }`}
                      />
                      {mfaError && (
                        <p className="mt-1 text-[11px] text-[var(--danger)]">
                          {mfaError}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={mfaBusy}
                        className="flex-1 h-9 text-xs font-medium text-[var(--accent-ink)] bg-[var(--accent-btn)] rounded-md disabled:opacity-60 cursor-pointer"
                      >
                        Confirm &amp; enable
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMfaEnrollData(null);
                          setMfaVerifyCode("");
                          setMfaError(null);
                        }}
                        className="h-9 px-3 text-xs border border-[var(--rule)] rounded-md cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                <form
                  onSubmit={handleUpdatePassword}
                  noValidate
                  className="pt-4 border-t border-[var(--rule)] space-y-2.5"
                >
                  <h3 className="text-xs font-semibold text-[var(--ink)]">
                    Set or update password
                  </h3>
                  <div>
                    <input
                      type="password"
                      autoComplete="new-password"
                      aria-invalid={Boolean(passwordErrors.password)}
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (passwordErrors.password) {
                          setPasswordErrors((prev) => ({
                            ...prev,
                            password: undefined,
                          }));
                        }
                      }}
                      placeholder="New password (min. 12 characters)"
                      className={`w-full h-9 px-3 text-xs bg-[var(--surface-paper)] border rounded-md ${
                        passwordErrors.password
                          ? "border-[var(--danger)]"
                          : "border-[var(--rule)]"
                      }`}
                    />
                    {passwordErrors.password && (
                      <p className="mt-1 text-[11px] text-[var(--danger)]">
                        {passwordErrors.password}
                      </p>
                    )}
                  </div>
                  <div>
                    <input
                      type="password"
                      autoComplete="new-password"
                      aria-invalid={Boolean(passwordErrors.confirmPassword)}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (passwordErrors.confirmPassword) {
                          setPasswordErrors((prev) => ({
                            ...prev,
                            confirmPassword: undefined,
                          }));
                        }
                      }}
                      placeholder="Confirm new password"
                      className={`w-full h-9 px-3 text-xs bg-[var(--surface-paper)] border rounded-md ${
                        passwordErrors.confirmPassword
                          ? "border-[var(--danger)]"
                          : "border-[var(--rule)]"
                      }`}
                    />
                    {passwordErrors.confirmPassword && (
                      <p className="mt-1 text-[11px] text-[var(--danger)]">
                        {passwordErrors.confirmPassword}
                      </p>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="w-full h-9 text-xs font-medium text-[var(--ink)] bg-[var(--surface-subtle)] border border-[var(--rule)] hover:bg-[var(--surface-hover)] rounded-md disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {savingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Save password
                  </button>
                </form>
              </div>
            </section>

            <section className="xl:col-span-7 bg-[var(--surface-paper)] border border-[var(--rule)] rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[var(--rule)] bg-[var(--surface-subtle)] flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--ink)]">
                  Recent audit events
                </h2>
                <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                  Last {auditLogs.length}
                </span>
              </div>
              <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="border-b border-[var(--rule)] text-[var(--ink-muted)] font-medium">
                    <tr>
                      <th className="px-5 py-2.5">Action</th>
                      <th className="px-3 py-2.5">Actor</th>
                      <th className="px-3 py-2.5">Entity</th>
                      <th className="px-5 py-2.5 text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--rule)]">
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-5 py-8 text-center text-[var(--ink-muted)]"
                        >
                          No audit events recorded yet.
                        </td>
                      </tr>
                    ) : (
                      auditLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="px-5 py-2.5 font-mono text-[var(--ink)]">
                            {log.action}
                          </td>
                          <td className="px-3 py-2.5 text-[var(--ink-muted)]">
                            {log.actor_email}
                          </td>
                          <td className="px-3 py-2.5 text-[var(--ink-muted)] capitalize">
                            {log.entity_type}
                          </td>
                          <td className="px-5 py-2.5 text-right tabular-nums text-[var(--ink-muted)] whitespace-nowrap">
                            {new Date(log.created_at).toLocaleString("en-IN", {
                              dateStyle: "short",
                              timeStyle: "short",
                            })}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
