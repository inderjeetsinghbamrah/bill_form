"use client";

import React, { useState } from "react";
import { FilePlus2, FileText, Lock, Search } from "lucide-react";
import type { DashboardStats, ProformaType } from "@/lib/types";
import { formatINR } from "@/lib/billFormat";
import { MobileDashboardView } from "./MobileDashboardView";

interface DashboardViewProps {
  stats: DashboardStats;
  proformas: ProformaType[];
  loading: boolean;
  statsError?: boolean;
  onOpenProforma: (proformaSlug: string) => void;
  onOpenRetrieve: (refQuery?: string) => void;
  onPreloadProforma?: () => void;
  onPreloadRetrieve?: () => void;
}

export const DashboardView = React.memo(function DashboardView({
  stats,
  proformas,
  loading,
  statsError = false,
  onOpenProforma,
  onOpenRetrieve,
  onPreloadProforma,
  onPreloadRetrieve,
}: DashboardViewProps) {
  const [quickRef, setQuickRef] = useState("");

  const activeProformas = proformas.filter((p) => p.status === "active");
  const plannedProformas = proformas.filter((p) => p.status === "planned");
  const defaultSlug = activeProformas[0]?.slug ?? "practical-bill";

  const totalTyped =
    stats.byType.practical + stats.byType.theory + stats.byType.both;

  const pct = (count: number) =>
    totalTyped > 0 ? Math.round((count / totalTyped) * 100) : 0;

  const handleQuickLookup = (e: React.FormEvent) => {
    e.preventDefault();
    onOpenRetrieve(quickRef.trim());
  };

  return (
    <>
      <MobileDashboardView
        stats={stats}
        proformas={proformas}
        loading={loading}
        statsError={statsError}
        onOpenProforma={onOpenProforma}
        onOpenRetrieve={onOpenRetrieve}
        onPreloadProforma={onPreloadProforma}
        onPreloadRetrieve={onPreloadRetrieve}
      />
      <div className="hidden md:block w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Desk Heading & Primary Actions */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[var(--rule)]">
        <div className="space-y-1 max-w-2xl">
          <h2 className="text-2xl sm:text-[26px] font-semibold tracking-tight text-[var(--ink)] leading-tight">
            Examination bill proformas
          </h2>
          <p className="text-sm text-[var(--ink-muted)] leading-relaxed">
            Prepare, save, and print official A4 remuneration claims for PSBTE
            &amp; IT examinations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <form
            onSubmit={handleQuickLookup}
            className="flex items-center rounded-md border border-[var(--rule)] bg-[var(--surface-paper)] focus-within:border-[var(--focus-ring)]"
          >
            <input
              type="text"
              value={quickRef}
              onChange={(e) => setQuickRef(e.target.value)}
              onFocus={onPreloadRetrieve}
              placeholder="Reference no."
              aria-label="Lookup bill by reference number"
              className="h-9 w-40 sm:w-48 px-3 text-sm bg-transparent text-[var(--ink)] placeholder:text-[var(--ink-subtle)] font-mono focus:outline-none"
            />
            <button
              type="submit"
              onMouseEnter={onPreloadRetrieve}
              className="h-9 px-3 border-l border-[var(--rule)] text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)] rounded-r-md flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Search className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
              Find
            </button>
          </form>

          <button
            type="button"
            onClick={() => onOpenProforma(defaultSlug)}
            onMouseEnter={onPreloadProforma}
            onFocus={onPreloadProforma}
            className="h-9 px-4 text-sm font-medium text-[var(--accent-ink)] bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] rounded-md flex items-center gap-2 cursor-pointer transition-colors"
          >
            <FilePlus2 className="w-4 h-4" />
            New bill
          </button>
        </div>
      </section>

      {/* Unified Summary Ledger Strip */}
      <section
        aria-label="Archive summary"
        className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-lg grid grid-cols-2 lg:grid-cols-4 overflow-hidden"
      >
        <div className="px-5 py-4 border-r border-b lg:border-b-0 border-[var(--rule)]">
          <p className="text-xs font-medium text-[var(--ink-muted)]">
            Bills filed
          </p>
          {loading ? (
            <div className="h-7 w-16 mt-1.5 rounded ledger-shimmer" />
          ) : (
            <p className="text-2xl font-semibold text-[var(--ink)] mt-1 tabular-nums">
              {statsError ? "N/A" : stats.totalBills}
            </p>
          )}
        </div>

        <div className="px-5 py-4 border-b lg:border-b-0 lg:border-r border-[var(--rule)]">
          <p className="text-xs font-medium text-[var(--ink-muted)]">
            Total claimed
          </p>
          {loading ? (
            <div className="h-7 w-28 mt-1.5 rounded ledger-shimmer" />
          ) : (
            <p className="text-2xl font-semibold text-[var(--ink)] mt-1 tabular-nums">
              {statsError ? "N/A" : formatINR(stats.totalAmount)}
            </p>
          )}
        </div>

        <div className="px-5 py-4 border-r border-[var(--rule)]">
          <p className="text-xs font-medium text-[var(--ink-muted)]">
            Average bill
          </p>
          {loading ? (
            <div className="h-7 w-24 mt-1.5 rounded ledger-shimmer" />
          ) : (
            <p className="text-2xl font-semibold text-[var(--ink)] mt-1 tabular-nums">
              {statsError ? "N/A" : formatINR(stats.averageAmount)}
            </p>
          )}
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-[var(--ink-muted)]">
            Filed this month
          </p>
          {loading ? (
            <div className="h-7 w-14 mt-1.5 rounded ledger-shimmer" />
          ) : (
            <p className="text-2xl font-semibold text-[var(--ink)] mt-1 tabular-nums">
              {statsError ? "N/A" : stats.thisMonthBills}
            </p>
          )}
        </div>
      </section>

      {/* Main Two-Column Ledger Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Proforma Register & Breakdown */}
        <div className="xl:col-span-5 space-y-6">
          <section className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--rule)] bg-[var(--surface-subtle)] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--ink)]">
                Proforma register
              </h3>
              <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                {activeProformas.length} active
              </span>
            </div>

            <div className="divide-y divide-[var(--rule)]">
              {activeProformas.map((proforma) => (
                <button
                  key={proforma.id}
                  type="button"
                  onClick={() => onOpenProforma(proforma.slug)}
                  onMouseEnter={onPreloadProforma}
                  onFocus={onPreloadProforma}
                  className="w-full text-left px-5 py-4 border-l-4 border-l-[var(--accent)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer flex items-start justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[var(--accent)] shrink-0" />
                      <span className="text-sm font-semibold text-[var(--ink)]">
                        {proforma.name}
                      </span>
                    </div>
                    {proforma.description && (
                      <p className="text-xs text-[var(--ink-muted)] leading-relaxed pl-6">
                        {proforma.description}
                      </p>
                    )}
                    {typeof proforma.subject_count === "number" &&
                      proforma.subject_count > 0 && (
                        <p className="text-[11px] text-[var(--ink-subtle)] pl-6 tabular-nums">
                          {proforma.subject_count} subjects configured
                        </p>
                      )}
                  </div>
                  <span className="text-xs font-medium text-[var(--accent)] shrink-0 mt-0.5">
                    Open
                  </span>
                </button>
              ))}

              {plannedProformas.map((item) => (
                <div
                  key={item.id}
                  className="px-5 py-3.5 border-l-4 border-l-transparent flex items-start justify-between gap-4 opacity-75"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-sm font-medium text-[var(--ink)]">
                      {item.name}
                    </div>
                    {item.description && (
                      <p className="text-xs text-[var(--ink-muted)]">
                        {item.description}
                      </p>
                    )}
                  </div>
                  <span className="text-xs text-[var(--ink-subtle)] shrink-0 mt-0.5">
                    Planned
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-lg p-5 space-y-5">
            <div className="space-y-3">
              <div className="flex items-baseline justify-between">
                <h3 className="text-sm font-semibold text-[var(--ink)]">
                  Bill type breakdown
                </h3>
                <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                  {totalTyped} total
                </span>
              </div>

              <div className="space-y-2.5">
                {[
                  {
                    label: "Practical",
                    count: stats.byType.practical,
                    color: "bg-[var(--accent-btn)]",
                  },
                  {
                    label: "Theory",
                    count: stats.byType.theory,
                    color: "bg-[var(--bar-theory)]",
                  },
                  {
                    label: "Practical and theory",
                    count: stats.byType.both,
                    color: "bg-[var(--bar-both)]",
                  },
                ].map((item) => (
                  <div key={item.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[var(--ink)] font-medium">
                        {item.label}
                      </span>
                      <span className="text-[var(--ink-muted)] tabular-nums">
                        {item.count} ({pct(item.count)}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-sm bg-[var(--surface-subtle)] overflow-hidden">
                      <div
                        className={`h-full ${item.color}`}
                        style={{ width: `${pct(item.count)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-[var(--rule)] space-y-2.5">
              <h4 className="text-xs font-semibold text-[var(--ink)]">
                Top institutions
              </h4>
              {stats.topInstitutions.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)]">
                  Institution totals appear once bills are saved.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--rule)]">
                  {stats.topInstitutions.map((inst) => (
                    <li
                      key={inst.institution}
                      className="py-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="text-[var(--ink)] truncate">
                        {inst.institution}
                      </span>
                      <span className="text-[var(--ink-muted)] tabular-nums shrink-0">
                        {inst.count} {inst.count === 1 ? "bill" : "bills"},{" "}
                        <span className="font-medium text-[var(--ink)]">
                          {formatINR(inst.totalAmount)}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>

        {/* Right Column: Private Archive & Reference Lookup */}
        <div className="xl:col-span-7">
          <section className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--rule)] bg-[var(--surface-subtle)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[var(--accent)]" />
                <h3 className="text-sm font-semibold text-[var(--ink)]">
                  Saved bills are private
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onOpenRetrieve()}
                onMouseEnter={onPreloadRetrieve}
                onFocus={onPreloadRetrieve}
                className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                Lookup by reference
              </button>
            </div>

            <div className="px-5 py-8 space-y-5">
              {statsError ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-[var(--ink)]">
                    Could not load archive summary
                  </p>
                  <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                    The database connection did not respond. You can still open
                    a new proforma and print it directly.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-[var(--ink)]">
                    Claimant records are not published publicly
                  </p>
                  <p className="text-xs text-[var(--ink-muted)] leading-relaxed max-w-xl">
                    To prevent unauthorized viewing or tampering, submitted
                    bills are never listed on the portal. Only aggregate counts
                    are shown here.
                  </p>
                </div>
              )}

              <div className="rounded-md border border-[var(--rule)] bg-[var(--surface-subtle)] p-4 space-y-2.5">
                <div className="text-xs font-semibold text-[var(--ink)]">
                  Need a copy of a previously submitted bill?
                </div>
                <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                  Use your exact reference number (for example,{" "}
                  <span className="font-mono text-[var(--ink)]">
                    PSBTE-2026-XXXXXX
                  </span>
                  ) to open, edit, or print your saved bill. Submitted bills are
                  never listed or editable from the public overview.
                </p>
                <div className="pt-1 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenRetrieve()}
                    onMouseEnter={onPreloadRetrieve}
                    onFocus={onPreloadRetrieve}
                    className="inline-flex items-center gap-1.5 h-8 px-3.5 text-xs font-medium text-[var(--ink)] bg-[var(--surface-paper)] border border-[var(--rule)] hover:bg-[var(--surface-hover)] rounded-md cursor-pointer transition-colors"
                  >
                    <Search className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                    Lookup by reference
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenProforma(defaultSlug)}
                    onMouseEnter={onPreloadProforma}
                    className="inline-flex items-center gap-1.5 h-8 px-3.5 text-xs font-medium text-[var(--accent-ink)] bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] rounded-md cursor-pointer transition-colors"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    Open new bill form
                  </button>
                </div>
              </div>
            </div>
          </section>

          <p className="mt-3 text-xs text-[var(--ink-muted)] leading-relaxed">
            Before printing, confirm claimant address, examination date ranges,
            subject codes, and the rupee total in words match your claim.
          </p>
        </div>
      </div>
      </div>
    </>
  );
});
