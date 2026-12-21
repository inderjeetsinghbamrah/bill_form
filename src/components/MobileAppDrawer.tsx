"use client";

import React, { useCallback, useEffect, useSyncExternalStore } from "react";
import Image from "next/image";
import {
  BookmarkPlus,
  Check,
  ChevronRight,
  Clock,
  Copy,
  CopyPlus,
  Eye,
  FileCheck2,
  FilePlus2,
  FileSpreadsheet,
  FolderSearch,
  LayoutGrid,
  Loader2,
  Moon,
  PenLine,
  Printer,
  Send,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import type { ProformaType } from "@/lib/types";
import {
  getLocalRefsCountSnapshot,
  getServerLocalRefsCountSnapshot,
  subscribeLocalRefs,
} from "@/lib/localBillRefs";

interface MobileAppDrawerProps {
  open: boolean;
  onClose: () => void;
  isDashboard: boolean;
  proformas: ProformaType[];
  activeProformaSlug: string;
  mode: "edit" | "preview";
  editingId: string | null;
  referenceNo: string | null;
  savedLocally: boolean;
  copiedRef: boolean;
  saving: boolean;
  onGoDashboard: () => void;
  onOpenProforma: (slug: string) => void;
  onOpenRetrieve: () => void;
  onNewForm: () => void;
  onDuplicateCurrent: () => void;
  onToggleMode: () => void;
  onSubmit: () => void;
  onPrintPdf: () => void;
  onCopyRef: () => void;
  onSaveRefLocally: () => void;
}

function subscribeTheme(callback: () => void) {
  window.addEventListener("psbte-theme-change", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("psbte-theme-change", callback);
    window.removeEventListener("storage", callback);
  };
}

function getThemeSnapshot(): "light" | "dark" {
  return document.documentElement.classList.contains("dark")
    ? "dark"
    : "light";
}

function getServerThemeSnapshot(): "light" | "dark" {
  return "light";
}

export function MobileAppDrawer({
  open,
  onClose,
  isDashboard,
  proformas,
  activeProformaSlug,
  mode,
  editingId,
  referenceNo,
  savedLocally,
  copiedRef,
  saving,
  onGoDashboard,
  onOpenProforma,
  onOpenRetrieve,
  onNewForm,
  onDuplicateCurrent,
  onToggleMode,
  onSubmit,
  onPrintPdf,
  onCopyRef,
  onSaveRefLocally,
}: MobileAppDrawerProps) {
  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot
  );
  const localRefsCount = useSyncExternalStore(
    subscribeLocalRefs,
    getLocalRefsCountSnapshot,
    getServerLocalRefsCountSnapshot
  );

  const setTheme = useCallback((nextTheme: "light" | "dark") => {
    const isDark = nextTheme === "dark";
    document.documentElement.classList.toggle("dark", isDark);
    try {
      localStorage.setItem("psbte-theme", nextTheme);
    } catch {
      // Ignore storage errors
    }
    window.dispatchEvent(new Event("psbte-theme-change"));
  }, []);

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const activeProformas = proformas.filter((p) => p.status === "active");
  const plannedProformas = proformas.filter((p) => p.status === "planned");

  return (
    <div
      className="no-print md:hidden fixed inset-0 z-50 flex"
      role="dialog"
      aria-modal="true"
      aria-label="App navigation menu"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-in Drawer */}
      <aside className="relative z-10 w-[85vw] max-w-[330px] h-full bg-[var(--surface-paper)] border-r border-[var(--rule)] shadow-2xl flex flex-col">
        {/* Top Brand Banner */}
        <div className="px-4 py-4 bg-gradient-to-br from-[#0a1a78] via-[#13299e] to-[#1e3bb8] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 shadow-xs">
              <Image
                src="/punjab-teched-logo.png"
                alt="Punjab TechEd"
                width={32}
                height={32}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight truncate">
                PSBTE &amp; IT
              </div>
              <div className="text-[11px] text-blue-100/90 truncate">
                Bill Proforma Mobile App
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="w-9 h-9 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Menu Body */}
        <div className="flex-1 overflow-y-auto px-3 py-3.5 space-y-5">
          {/* Active Reference Pill when editing/viewing saved bill */}
          {!isDashboard && referenceNo && (
            <div className="rounded-xl border border-[var(--accent-soft-border)] bg-[var(--accent-soft)] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent)]">
                  <FileCheck2 className="w-3.5 h-3.5" />
                  Active Bill Ref
                </span>
                <span className="font-mono text-xs font-bold text-[var(--ink)]">
                  {referenceNo}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onCopyRef}
                  className="flex-1 h-8 px-2.5 text-xs font-medium bg-[var(--surface-paper)] border border-[var(--rule)] rounded-lg text-[var(--ink)] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedRef ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[var(--verified)]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                      Copy Ref
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onSaveRefLocally}
                  disabled={savedLocally}
                  className={`flex-1 h-8 px-2.5 text-xs font-medium rounded-lg flex items-center justify-center gap-1.5 ${
                    savedLocally
                      ? "bg-[var(--verified-soft)] text-[var(--verified)] border border-[var(--verified-border)] cursor-default"
                      : "bg-[var(--accent-btn)] text-white cursor-pointer"
                  }`}
                >
                  {savedLocally ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Saved
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      Save Ref
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Workspace Navigation */}
          <div className="space-y-1.5">
            <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-subtle)]">
              Workspace
            </p>
            <button
              type="button"
              onClick={() => {
                onGoDashboard();
                onClose();
              }}
              className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                isDashboard
                  ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                  : "text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <span
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    isDashboard
                      ? "bg-[var(--accent-btn)] text-white"
                      : "bg-[var(--surface-subtle)] text-[var(--ink-muted)]"
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" />
                </span>
                <span className="text-sm truncate">Dashboard Overview</span>
              </span>
              <ChevronRight className="w-4 h-4 opacity-50 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenRetrieve();
              }}
              className="w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left text-[var(--ink)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-[var(--surface-subtle)] text-[var(--accent)] flex items-center justify-center shrink-0">
                  <FolderSearch className="w-4 h-4" />
                </span>
                <span className="text-sm truncate">Retrieve Saved Bill</span>
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                {localRefsCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-[var(--accent-soft)] text-[var(--accent)] tabular-nums">
                    {localRefsCount}
                  </span>
                )}
                <ChevronRight className="w-4 h-4 opacity-50" />
              </span>
            </button>
          </div>

          {/* Proformas Section */}
          <div className="space-y-1.5">
            <div className="px-2 flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-subtle)]">
                Bill Proformas
              </p>
              <span className="text-[11px] text-[var(--ink-subtle)] tabular-nums">
                {activeProformas.length} active
              </span>
            </div>

            {activeProformas.map((proforma) => {
              const isSelected =
                !isDashboard && activeProformaSlug === proforma.slug;
              return (
                <button
                  key={proforma.id}
                  type="button"
                  onClick={() => {
                    onOpenProforma(proforma.slug);
                    onClose();
                  }}
                  className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold border border-[var(--accent-soft-border)]"
                      : "text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isSelected
                          ? "bg-[var(--accent-btn)] text-white"
                          : "bg-[var(--surface-subtle)] text-[var(--accent)]"
                      }`}
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm truncate">
                        {proforma.name}
                      </span>
                      {proforma.description && (
                        <span className="block text-[11px] font-normal text-[var(--ink-muted)] truncate">
                          {proforma.description}
                        </span>
                      )}
                    </span>
                  </span>
                  {isSelected ? (
                    <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 opacity-50 shrink-0" />
                  )}
                </button>
              );
            })}

            {plannedProformas.map((item) => (
              <div
                key={item.id}
                className="w-full px-3 py-2 rounded-xl flex items-center justify-between gap-3 opacity-65"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-[var(--surface-subtle)] text-[var(--ink-subtle)] flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-medium text-[var(--ink)] truncate">
                      {item.name}
                    </span>
                    <span className="block text-[10px] text-[var(--ink-subtle)]">
                      Upcoming release
                    </span>
                  </span>
                </span>
                <span className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-[var(--surface-subtle)] text-[var(--ink-muted)] border border-[var(--rule)] shrink-0">
                  Soon
                </span>
              </div>
            ))}
          </div>

          {/* Active Proforma Actions */}
          {!isDashboard && (
            <div className="space-y-1.5">
              <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-subtle)]">
                Proforma Actions
              </p>

              <button
                type="button"
                onClick={() => {
                  onNewForm();
                  onClose();
                }}
                className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-sm text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <span className="w-8 h-8 rounded-lg bg-[var(--surface-subtle)] text-[var(--ink-muted)] flex items-center justify-center shrink-0">
                  <FilePlus2 className="w-4 h-4" />
                </span>
                <span>Start New Blank Bill</span>
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    onDuplicateCurrent();
                    onClose();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-sm text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  <span className="w-8 h-8 rounded-lg bg-[var(--surface-subtle)] text-[var(--ink-muted)] flex items-center justify-center shrink-0">
                    <CopyPlus className="w-4 h-4" />
                  </span>
                  <span>Duplicate as New Draft</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onToggleMode();
                  onClose();
                }}
                className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-sm text-[var(--ink)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <span className="w-8 h-8 rounded-lg bg-[var(--surface-subtle)] text-[var(--accent)] flex items-center justify-center shrink-0">
                  {mode === "edit" ? (
                    <Eye className="w-4 h-4" />
                  ) : (
                    <PenLine className="w-4 h-4" />
                  )}
                </span>
                <span>
                  {mode === "edit" ? "Preview A4 Sheet" : "Back to Mobile Form"}
                </span>
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  onClose();
                  onSubmit();
                }}
                className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-sm font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer disabled:opacity-60"
              >
                <span className="w-8 h-8 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </span>
                <span>{editingId ? "Update Saved Bill" : "Save Bill"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPrintPdf();
                }}
                className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-sm font-medium text-[var(--verified)] hover:bg-[var(--verified-soft)] cursor-pointer"
              >
                <span className="w-8 h-8 rounded-lg bg-[var(--verified-soft)] text-[var(--verified)] flex items-center justify-center shrink-0">
                  <Printer className="w-4 h-4" />
                </span>
                <span>Print / Export A4 PDF</span>
              </button>
            </div>
          )}

          {/* Theme Switcher */}
          <div className="space-y-1.5">
            <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-subtle)]">
              Appearance
            </p>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--surface-subtle)] border border-[var(--rule)]">
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  theme === "light"
                    ? "bg-[var(--surface-paper)] text-[var(--ink)] shadow-xs border border-[var(--rule)]"
                    : "text-[var(--ink-muted)]"
                }`}
              >
                <Sun className="w-3.5 h-3.5 text-amber-500" />
                Light
              </button>
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  theme === "dark"
                    ? "bg-[var(--surface-paper)] text-[var(--ink)] shadow-xs border border-[var(--rule)]"
                    : "text-[var(--ink-muted)]"
                }`}
              >
                <Moon className="w-3.5 h-3.5 text-blue-400" />
                Dark
              </button>
            </div>
          </div>
        </div>

        {/* Drawer Footer */}
        <div className="px-4 py-3 border-t border-[var(--rule)] bg-[var(--surface-subtle)] pb-[max(0.75rem,env(safe-area-inset-bottom))] shrink-0">
          <div className="flex items-start gap-2 text-[11px] text-[var(--ink-muted)] leading-snug">
            <ShieldCheck className="w-4 h-4 text-[var(--verified)] shrink-0 mt-0.5" />
            <span>
              Submitted bills are private and accessible only via your unique
              Reference Number.
            </span>
          </div>
        </div>
      </aside>
    </div>
  );
}
