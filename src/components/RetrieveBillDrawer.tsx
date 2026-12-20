"use client";

import React, { useEffect, useRef, useState } from "react";
import { HardDrive, Loader2, Search, Trash2, X } from "lucide-react";
import type { BillSummary } from "@/lib/types";
import {
  getLocalSavedRefs,
  removeLocalRef,
  type LocalSavedRef,
} from "@/lib/localBillRefs";
import { SearchResultsSkeleton } from "./LedgerLoader";

interface RetrieveBillDrawerProps {
  initialRefQuery?: string;
  loadingBillId: string | null;
  onClose: () => void;
  onLoadBill: (id: string) => void;
  onDuplicateBill: (id: string) => void;
}

const INR_FORMATTER = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

export function RetrieveBillDrawer({
  initialRefQuery = "",
  loadingBillId,
  onClose,
  onLoadBill,
  onDuplicateBill,
}: RetrieveBillDrawerProps) {
  const initialTrimmed = initialRefQuery.trim();
  const [searchRef, setSearchRef] = useState(initialTrimmed);
  const [localRefs, setLocalRefs] = useState<LocalSavedRef[]>(() =>
    getLocalSavedRefs()
  );
  const [hasSearched, setHasSearched] = useState(initialTrimmed.length > 0);
  const [searchResults, setSearchResults] = useState<BillSummary[]>([]);
  const [searching, setSearching] = useState(initialTrimmed.length > 0);
  const [searchError, setSearchError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const runSearch = async (refQuery: string) => {
    const trimmed = refQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setSearchError("Enter your exact reference number (e.g. PSBTE-2026-A3F9B2).");
      setHasSearched(false);
      return;
    }

    const params = new URLSearchParams({ ref: trimmed });

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setSearching(true);
    setSearchError(null);
    setHasSearched(true);
    try {
      const res = await fetch(`/api/bills?${params.toString()}`, {
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not search bills.");
      }
      setSearchResults(Array.isArray(data.bills) ? data.bills : []);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setSearchResults([]);
      setSearchError("Could not search bills. Try again.");
    } finally {
      if (abortRef.current === controller) {
        setSearching(false);
      }
    }
  };

  useEffect(() => {
    inputRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);

    let initialController: AbortController | null = null;
    if (initialTrimmed.length > 0) {
      initialController = new AbortController();
      abortRef.current = initialController;
      const params = new URLSearchParams({ ref: initialTrimmed });

      fetch(`/api/bills?${params.toString()}`, {
        signal: initialController.signal,
      })
        .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
        .then(({ ok, data }) => {
          if (!ok) throw new Error(data.error || "Could not search bills.");
          setSearchResults(Array.isArray(data.bills) ? data.bills : []);
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setSearchResults([]);
          setSearchError("Could not search bills. Try again.");
        })
        .finally(() => {
          if (abortRef.current === initialController) {
            setSearching(false);
          }
        });
    }

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      abortRef.current?.abort();
      initialController?.abort();
    };
  }, [initialTrimmed, onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(searchRef);
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-black/40"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="retrieve-drawer-title"
    >
      <div className="w-full max-w-md bg-[var(--surface-paper)] h-full shadow-xl flex flex-col border-l border-[var(--rule)]">
        <div className="px-4 py-3.5 border-b border-[var(--rule)] flex items-start justify-between gap-3">
          <div>
            <h2
              id="retrieve-drawer-title"
              className="text-sm font-semibold text-[var(--ink)]"
            >
              Retrieve saved bill
            </h2>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Enter your exact reference number to open, edit, or print a saved
              bill.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close retrieve drawer"
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-4 border-b border-[var(--rule)] space-y-3 bg-[var(--surface-subtle)]"
        >
          {localRefs.length > 0 && (
            <div className="rounded-md border border-[var(--rule)] bg-[var(--surface-paper)] p-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="saved-local-refs"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]"
                >
                  <HardDrive className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Saved on this system ({localRefs.length})
                </label>
                {localRefs.some(
                  (item) =>
                    item.reference_no.toLowerCase() ===
                    searchRef.trim().toLowerCase()
                ) && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = removeLocalRef(searchRef);
                      setLocalRefs(next);
                    }}
                    title="Remove from this browser only (does not delete bill)"
                    className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-muted)] hover:text-[var(--danger)] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Forget
                  </button>
                )}
              </div>
              <select
                id="saved-local-refs"
                value={
                  localRefs.some(
                    (item) =>
                      item.reference_no.toLowerCase() ===
                      searchRef.trim().toLowerCase()
                  )
                    ? localRefs.find(
                        (item) =>
                          item.reference_no.toLowerCase() ===
                          searchRef.trim().toLowerCase()
                      )?.reference_no ?? ""
                    : ""
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) return;
                  setSearchRef(val);
                  void runSearch(val);
                }}
                className="w-full h-9 px-2.5 text-xs bg-[var(--surface-subtle)] text-[var(--ink)] border border-[var(--rule)] rounded-md cursor-pointer"
              >
                <option value="">
                  Select a saved reference from this browser...
                </option>
                {localRefs.map((item) => (
                  <option key={item.reference_no} value={item.reference_no}>
                    {item.reference_no}
                    {item.claimant_name ? ` — ${item.claimant_name}` : ""}
                    {item.exam_held_in ? ` (${item.exam_held_in})` : ""}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-[var(--ink-muted)] leading-snug">
                Fetched securely from your browser&apos;s local storage on this
                system only — not visible to other users publicly or on any
                other system unless saved there.
              </p>
            </div>
          )}

          <div>
            <label
              htmlFor="search-ref"
              className="block text-xs font-medium text-[var(--ink)] mb-1"
            >
              Exact reference number
            </label>
            <input
              id="search-ref"
              ref={inputRef}
              type="text"
              value={searchRef}
              onChange={(e) => setSearchRef(e.target.value)}
              placeholder="PSBTE-2026-A3F9B2"
              className="w-full h-9 px-3 text-sm bg-[var(--surface-paper)] text-[var(--ink)] border border-[var(--rule)] rounded-md font-mono placeholder:text-[var(--ink-subtle)]"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="w-full h-9 text-sm font-medium text-[var(--accent-ink)] bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] rounded-md disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            {searching ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            Find bill
          </button>
        </form>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {!hasSearched ? (
            <div className="py-10 text-center text-xs text-[var(--ink-muted)] px-4 leading-relaxed">
              Enter your exact reference number above to open, edit, or print
              your saved bill.
            </div>
          ) : searching ? (
            <SearchResultsSkeleton />
          ) : searchError ? (
            <div className="py-8 text-center text-sm text-[var(--danger)] px-4">
              {searchError}
            </div>
          ) : searchResults.length === 0 ? (
            <div className="py-10 text-center text-sm text-[var(--ink-muted)]">
              No matching bills found.
            </div>
          ) : (
            searchResults.map((bill) => (
              <div
                key={bill.id}
                className="content-visibility-auto p-3 rounded-md border border-[var(--rule)] hover:border-[var(--rule-strong)] bg-[var(--surface-paper)] transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-mono font-medium text-[var(--accent)]">
                      {bill.reference_no}
                    </div>
                    <div className="text-sm font-semibold text-[var(--ink)] truncate">
                      {bill.claimant_name}
                    </div>
                    <div className="text-xs text-[var(--ink-muted)] truncate">
                      {[bill.designation, bill.institution]
                        .filter(Boolean)
                        .join(", ") || "Institution not specified"}
                    </div>
                    <div className="text-xs text-[var(--ink-muted)] pt-0.5 tabular-nums flex items-center gap-3">
                      <span>{bill.exam_held_in || "No session"}</span>
                      <span className="font-semibold text-[var(--ink)]">
                        {INR_FORMATTER.format(Number(bill.total_amount) || 0)}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onLoadBill(bill.id)}
                      disabled={loadingBillId === bill.id}
                      className="h-7 px-2.5 text-xs font-medium text-[var(--accent-ink)] bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] rounded cursor-pointer disabled:opacity-60"
                    >
                      {loadingBillId === bill.id ? "Loading" : "Open & Edit"}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateBill(bill.id)}
                      disabled={loadingBillId === bill.id}
                      title="Keep common details as a new unsaved bill"
                      className="h-7 px-2.5 text-xs font-medium text-[var(--ink)] bg-[var(--surface-subtle)] border border-[var(--rule)] hover:bg-[var(--surface-hover)] rounded cursor-pointer disabled:opacity-60"
                    >
                      Duplicate
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
