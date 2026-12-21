"use client";

import React from "react";
import Image from "next/image";
import {
  BookmarkPlus,
  Check,
  Copy,
  Eye,
  FilePlus2,
  FolderSearch,
  Home,
  IndianRupee,
  Loader2,
  Menu,
  PenLine,
  Printer,
  Search,
  Send,
} from "lucide-react";
import { formatINR } from "@/lib/billFormat";
import { ThemeToggle } from "./ThemeToggle";

interface MobileTopBarProps {
  isDashboard: boolean;
  proformaTitle: string;
  mode: "edit" | "preview";
  referenceNo: string | null;
  copiedRef: boolean;
  onOpenMenu: () => void;
  onGoDashboard: () => void;
  onOpenRetrieve: () => void;
  onCopyRef: () => void;
}

export function MobileTopBar({
  isDashboard,
  proformaTitle,
  mode,
  referenceNo,
  copiedRef,
  onOpenMenu,
  onGoDashboard,
  onOpenRetrieve,
  onCopyRef,
}: MobileTopBarProps) {
  return (
    <header className="no-print md:hidden sticky top-0 z-30 bg-[var(--surface-paper)]/95 backdrop-blur-md border-b border-[var(--rule)] px-2.5 h-14 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open navigation menu"
          className="w-10 h-10 rounded-xl bg-[var(--surface-subtle)] border border-[var(--rule)] text-[var(--ink)] hover:bg-[var(--surface-hover)] flex items-center justify-center cursor-pointer shrink-0 active:scale-95 transition-transform"
        >
          <Menu className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={isDashboard ? onOpenMenu : onGoDashboard}
          className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
        >
          <Image
            src="/punjab-teched-logo.png"
            alt="Punjab TechEd"
            width={28}
            height={28}
            preload
            className="w-7 h-7 object-contain shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-sm font-bold tracking-tight text-[var(--ink)] truncate">
                {isDashboard ? "PSBTE & IT" : proformaTitle}
              </span>
              {!isDashboard && (
                <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-[var(--accent-soft)] text-[var(--accent)] shrink-0">
                  {mode === "edit" ? "Form" : "A4"}
                </span>
              )}
            </div>
            <p className="text-[11px] text-[var(--ink-muted)] truncate leading-tight">
              {isDashboard
                ? "Bill Proforma App"
                : referenceNo
                  ? `Ref: ${referenceNo}`
                  : "Fill & generate A4 bill"}
            </p>
          </div>
        </button>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {!isDashboard && referenceNo && (
          <button
            type="button"
            onClick={onCopyRef}
            aria-label="Copy reference number"
            title="Copy reference number"
            className="w-9 h-9 rounded-lg bg-[var(--surface-subtle)] border border-[var(--rule)] text-[var(--ink-muted)] hover:text-[var(--ink)] flex items-center justify-center cursor-pointer"
          >
            {copiedRef ? (
              <Check className="w-4 h-4 text-[var(--verified)]" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onOpenRetrieve}
          aria-label="Retrieve saved bill"
          title="Retrieve saved bill"
          className="w-9 h-9 rounded-lg bg-[var(--surface-subtle)] border border-[var(--rule)] text-[var(--ink-muted)] hover:text-[var(--ink)] flex items-center justify-center cursor-pointer"
        >
          <Search className="w-4 h-4" />
        </button>

        <ThemeToggle size="md" />
      </div>
    </header>
  );
}

interface MobileBottomBarProps {
  isDashboard: boolean;
  mode: "edit" | "preview";
  editingId: string | null;
  referenceNo: string | null;
  savedLocally: boolean;
  copiedRef: boolean;
  saving: boolean;
  totalAmount: number;
  filledRowsCount: number;
  onGoDashboard: () => void;
  onOpenNewBill: () => void;
  onOpenRetrieve: () => void;
  onOpenMenu: () => void;
  onNewForm: () => void;
  onToggleMode: () => void;
  onSubmit: () => void;
  onPrintPdf: () => void;
  onCopyRef: () => void;
  onSaveRefLocally: () => void;
}

export function MobileBottomBar({
  isDashboard,
  mode,
  editingId,
  referenceNo,
  savedLocally,
  copiedRef,
  saving,
  totalAmount,
  filledRowsCount,
  onGoDashboard,
  onOpenNewBill,
  onOpenRetrieve,
  onOpenMenu,
  onNewForm,
  onToggleMode,
  onSubmit,
  onPrintPdf,
  onCopyRef,
  onSaveRefLocally,
}: MobileBottomBarProps) {
  return (
    <nav
      aria-label="Mobile navigation bar"
      className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--surface-paper)]/95 backdrop-blur-md border-t border-[var(--rule)] shadow-[0_-4px_20px_rgba(15,23,42,0.08)] dark:shadow-[0_-4px_20px_rgba(0,0,0,0.45)] pb-[env(safe-area-inset-bottom)]"
    >
      {isDashboard ? (
        <div className="grid grid-cols-4 h-16 px-1.5">
          <button
            type="button"
            onClick={onGoDashboard}
            className="relative flex flex-col items-center justify-center gap-1 text-[var(--accent)] font-semibold cursor-pointer"
          >
            <span
              aria-hidden="true"
              className="absolute top-0 w-10 h-0.5 rounded-full bg-[var(--accent)]"
            />
            <span className="w-9 h-7 rounded-full bg-[var(--accent-soft)] flex items-center justify-center">
              <Home className="w-4 h-4" />
            </span>
            <span className="text-[11px] leading-none">Home</span>
          </button>

          <button
            type="button"
            onClick={onOpenNewBill}
            className="flex flex-col items-center justify-center gap-1 text-[var(--ink-muted)] hover:text-[var(--ink)] font-medium cursor-pointer"
          >
            <span className="w-9 h-7 rounded-full flex items-center justify-center">
              <FilePlus2 className="w-4 h-4" />
            </span>
            <span className="text-[11px] leading-none">Proforma</span>
          </button>

          <button
            type="button"
            onClick={onOpenRetrieve}
            className="flex flex-col items-center justify-center gap-1 text-[var(--ink-muted)] hover:text-[var(--ink)] font-medium cursor-pointer"
          >
            <span className="w-9 h-7 rounded-full flex items-center justify-center">
              <FolderSearch className="w-4 h-4" />
            </span>
            <span className="text-[11px] leading-none">Retrieve</span>
          </button>

          <button
            type="button"
            onClick={onOpenMenu}
            className="flex flex-col items-center justify-center gap-1 text-[var(--ink-muted)] hover:text-[var(--ink)] font-medium cursor-pointer"
          >
            <span className="w-9 h-7 rounded-full flex items-center justify-center">
              <Menu className="w-4 h-4" />
            </span>
            <span className="text-[11px] leading-none">Menu</span>
          </button>
        </div>
      ) : (
        <div>
          {/* Live Summary Bar above bottom icons */}
          <div className="px-3 py-1.5 bg-[var(--surface-subtle)] border-b border-[var(--rule)] flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-5 h-5 rounded-md bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                <IndianRupee className="w-3 h-3" />
              </span>
              <span className="text-[var(--ink-muted)] font-medium">Total</span>
              <span className="font-bold text-[var(--ink)] tabular-nums truncate">
                {formatINR(totalAmount)}
              </span>
            </div>

            {referenceNo ? (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onCopyRef}
                  className="h-6 px-2 rounded-md bg-[var(--surface-paper)] border border-[var(--rule)] font-mono text-[11px] font-semibold text-[var(--ink)] flex items-center gap-1 cursor-pointer"
                >
                  <span>{referenceNo}</span>
                  {copiedRef ? (
                    <Check className="w-3 h-3 text-[var(--verified)]" />
                  ) : (
                    <Copy className="w-3 h-3 text-[var(--ink-muted)]" />
                  )}
                </button>
                {!savedLocally && (
                  <button
                    type="button"
                    onClick={onSaveRefLocally}
                    title="Save ref in this browser"
                    className="h-6 px-2 rounded-md bg-[var(--accent-btn)] text-white text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <BookmarkPlus className="w-3 h-3" />
                    Save
                  </button>
                )}
              </div>
            ) : (
              <span className="text-[11px] font-medium text-[var(--ink-muted)] tabular-nums shrink-0">
                {filledRowsCount} {filledRowsCount === 1 ? "entry" : "entries"}
              </span>
            )}
          </div>

          {/* 5-Icon Bottom Action Bar */}
          <div className="grid grid-cols-5 gap-1 px-2 py-1.5">
            <button
              type="button"
              onClick={onGoDashboard}
              className="h-12 rounded-xl flex flex-col items-center justify-center gap-1 text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] cursor-pointer transition-colors"
            >
              <Home className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-none">Home</span>
            </button>

            <button
              type="button"
              onClick={onNewForm}
              className="h-12 rounded-xl flex flex-col items-center justify-center gap-1 text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] cursor-pointer transition-colors"
            >
              <FilePlus2 className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-none">New</span>
            </button>

            <button
              type="button"
              onClick={onToggleMode}
              className={`h-12 rounded-xl flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                mode === "preview"
                  ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                  : "text-[var(--ink)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)]"
              }`}
            >
              {mode === "edit" ? (
                <>
                  <Eye className="w-4 h-4" />
                  <span className="text-[10px] font-medium leading-none">
                    A4 View
                  </span>
                </>
              ) : (
                <>
                  <PenLine className="w-4 h-4" />
                  <span className="text-[10px] font-semibold leading-none">
                    Edit
                  </span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onSubmit}
              disabled={saving}
              className="h-12 rounded-xl flex flex-col items-center justify-center gap-1 bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] disabled:opacity-60 cursor-pointer transition-colors shadow-xs"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span className="text-[10px] font-semibold leading-none">
                {editingId ? "Update" : "Save"}
              </span>
            </button>

            <button
              type="button"
              onClick={onPrintPdf}
              className="h-12 rounded-xl flex flex-col items-center justify-center gap-1 bg-[#166534] hover:bg-[#14532d] text-white cursor-pointer transition-colors shadow-xs"
            >
              <Printer className="w-4 h-4" />
              <span className="text-[10px] font-semibold leading-none">
                PDF
              </span>
            </button>
          </div>
        </div>
      )}
    </nav>
  );
}
