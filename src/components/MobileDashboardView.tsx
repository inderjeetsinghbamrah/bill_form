"use client";

import React, { useState, useSyncExternalStore } from "react";
import {
  Award,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FilePlus2,
  FileSpreadsheet,
  FolderSearch,
  HardDrive,
  IndianRupee,
  Layers,
  Lock,
  PieChart,
  Search,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import type { DashboardStats, ProformaType } from "@/lib/types";
import { formatINR } from "@/lib/billFormat";
import {
  getLocalRefsCountSnapshot,
  getServerLocalRefsCountSnapshot,
  subscribeLocalRefs,
} from "@/lib/localBillRefs";

interface MobileDashboardViewProps {
  stats: DashboardStats;
  proformas: ProformaType[];
  loading: boolean;
  statsError?: boolean;
  onOpenProforma: (proformaSlug: string) => void;
  onOpenRetrieve: (refQuery?: string) => void;
  onPreloadProforma?: () => void;
  onPreloadRetrieve?: () => void;
}

export const MobileDashboardView = React.memo(function MobileDashboardView({
  stats,
  proformas,
  loading,
  statsError = false,
  onOpenProforma,
  onOpenRetrieve,
  onPreloadProforma,
  onPreloadRetrieve,
}: MobileDashboardViewProps) {
  const [quickRef, setQuickRef] = useState("");
  const localRefsCount = useSyncExternalStore(
    subscribeLocalRefs,
    getLocalRefsCountSnapshot,
    getServerLocalRefsCountSnapshot
  );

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
    <div className="md:hidden px-3.5 pt-3.5 pb-24 space-y-4">
      {/* App Hero Card */}
      <section className="rounded-2xl bg-gradient-to-br from-[#0a1a78] via-[#13299e] to-[#1d39b8] text-white p-4 shadow-md space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-medium text-blue-100">
              <Award className="w-3.5 h-3.5" />
              PSBTE &amp; IT Portal
            </span>
            <h2 className="text-lg font-bold tracking-tight leading-snug">
              Examination Bill Proformas
            </h2>
            <p className="text-xs text-blue-100/85 leading-relaxed">
              Fill mobile-ready cards, save with a Reference No., and print
              exact A4 claims.
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5 text-white" />
          </div>
        </div>

        {/* Embedded Quick Reference Search Bar */}
        <form
          onSubmit={handleQuickLookup}
          className="flex items-center gap-1.5 bg-white/15 backdrop-blur-sm border border-white/25 rounded-xl p-1"
        >
          <Search className="w-4 h-4 text-blue-100 ml-2 shrink-0" />
          <input
            type="text"
            value={quickRef}
            onChange={(e) => setQuickRef(e.target.value)}
            onFocus={onPreloadRetrieve}
            placeholder="Lookup Ref No. (PSBTE-...)"
            aria-label="Lookup bill by reference number"
            className="flex-1 min-w-0 h-9 px-1.5 text-sm bg-transparent text-white placeholder:text-blue-100/70 font-mono focus:outline-none"
          />
          <button
            type="submit"
            onTouchStart={onPreloadRetrieve}
            className="h-9 px-3.5 rounded-lg bg-white text-[#0a1a78] text-xs font-bold cursor-pointer shrink-0 active:scale-95 transition-transform"
          >
            Find
          </button>
        </form>
      </section>

      {/* Quick Actions Icon Bar */}
      <section
        aria-label="Quick actions"
        className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-2xl p-2 grid grid-cols-4 gap-1.5 shadow-xs"
      >
        <button
          type="button"
          onClick={() => onOpenProforma(defaultSlug)}
          onTouchStart={onPreloadProforma}
          className="py-2.5 px-1 rounded-xl hover:bg-[var(--surface-subtle)] flex flex-col items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
        >
          <span className="w-10 h-10 rounded-xl bg-[var(--accent-btn)] text-white flex items-center justify-center shadow-xs">
            <FilePlus2 className="w-5 h-5" />
          </span>
          <span className="text-[11px] font-semibold text-[var(--ink)] leading-tight text-center">
            New Bill
          </span>
        </button>

        <button
          type="button"
          onClick={() => onOpenRetrieve()}
          onTouchStart={onPreloadRetrieve}
          className="py-2.5 px-1 rounded-xl hover:bg-[var(--surface-subtle)] flex flex-col items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
        >
          <span className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
            <FolderSearch className="w-5 h-5" />
          </span>
          <span className="text-[11px] font-medium text-[var(--ink)] leading-tight text-center">
            Find Ref
          </span>
        </button>

        <button
          type="button"
          onClick={() => onOpenRetrieve()}
          onTouchStart={onPreloadRetrieve}
          className="relative py-2.5 px-1 rounded-xl hover:bg-[var(--surface-subtle)] flex flex-col items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
        >
          <span className="relative w-10 h-10 rounded-xl bg-[var(--verified-soft)] text-[var(--verified)] flex items-center justify-center">
            <HardDrive className="w-5 h-5" />
            {localRefsCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--verified)] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {localRefsCount}
              </span>
            )}
          </span>
          <span className="text-[11px] font-medium text-[var(--ink)] leading-tight text-center">
            Saved Refs
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            document
              .getElementById("mobile-checklist-card")
              ?.scrollIntoView({ behavior: "smooth", block: "center" });
          }}
          className="py-2.5 px-1 rounded-xl hover:bg-[var(--surface-subtle)] flex flex-col items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
        >
          <span className="w-10 h-10 rounded-xl bg-[var(--warning-soft)] text-[var(--warning)] flex items-center justify-center">
            <ClipboardCheck className="w-5 h-5" />
          </span>
          <span className="text-[11px] font-medium text-[var(--ink)] leading-tight text-center">
            Checklist
          </span>
        </button>
      </section>

      {/* 2x2 Icon KPI Cards */}
      <section aria-label="Archive metrics" className="grid grid-cols-2 gap-3">
        <div className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-2xl p-3.5 space-y-2 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[var(--ink-muted)]">
              Bills Filed
            </span>
            <span className="w-8 h-8 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4" />
            </span>
          </div>
          {loading ? (
            <div className="h-6 w-14 rounded ledger-shimmer" />
          ) : (
            <p className="text-xl font-bold text-[var(--ink)] tabular-nums">
              {statsError ? "N/A" : stats.totalBills}
            </p>
          )}
        </div>

        <div className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-2xl p-3.5 space-y-2 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[var(--ink-muted)]">
              Total Claimed
            </span>
            <span className="w-8 h-8 rounded-lg bg-[var(--verified-soft)] text-[var(--verified)] flex items-center justify-center">
              <IndianRupee className="w-4 h-4" />
            </span>
          </div>
          {loading ? (
            <div className="h-6 w-24 rounded ledger-shimmer" />
          ) : (
            <p className="text-xl font-bold text-[var(--ink)] tabular-nums truncate">
              {statsError ? "N/A" : formatINR(stats.totalAmount)}
            </p>
          )}
        </div>

        <div className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-2xl p-3.5 space-y-2 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[var(--ink-muted)]">
              Average Bill
            </span>
            <span className="w-8 h-8 rounded-lg bg-violet-500/15 text-violet-600 dark:text-violet-300 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          {loading ? (
            <div className="h-6 w-20 rounded ledger-shimmer" />
          ) : (
            <p className="text-xl font-bold text-[var(--ink)] tabular-nums truncate">
              {statsError ? "N/A" : formatINR(stats.averageAmount)}
            </p>
          )}
        </div>

        <div className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-2xl p-3.5 space-y-2 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[var(--ink-muted)]">
              This Month
            </span>
            <span className="w-8 h-8 rounded-lg bg-[var(--warning-soft)] text-[var(--warning)] flex items-center justify-center">
              <CalendarDays className="w-4 h-4" />
            </span>
          </div>
          {loading ? (
            <div className="h-6 w-12 rounded ledger-shimmer" />
          ) : (
            <p className="text-xl font-bold text-[var(--ink)] tabular-nums">
              {statsError ? "N/A" : stats.thisMonthBills}
            </p>
          )}
        </div>
      </section>

      {/* Proforma Register Cards */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-muted)] flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[var(--accent)]" />
            Available Proformas
          </h3>
          <span className="text-[11px] font-semibold text-[var(--accent)] bg-[var(--accent-soft)] px-2 py-0.5 rounded-full tabular-nums">
            {activeProformas.length} active
          </span>
        </div>

        <div className="space-y-2.5">
          {activeProformas.map((proforma) => (
            <button
              key={proforma.id}
              type="button"
              onClick={() => onOpenProforma(proforma.slug)}
              onTouchStart={onPreloadProforma}
              className="w-full text-left bg-[var(--surface-paper)] border border-[var(--rule)] hover:border-[var(--accent)] rounded-2xl p-4 shadow-xs flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition-all"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-[var(--ink)] leading-snug">
                      {proforma.name}
                    </span>
                  </div>
                  {proforma.description && (
                    <p className="text-xs text-[var(--ink-muted)] leading-relaxed line-clamp-2">
                      {proforma.description}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--verified-soft)] text-[var(--verified)]">
                      <CheckCircle2 className="w-3 h-3" />
                      Active
                    </span>
                    {typeof proforma.subject_count === "number" &&
                      proforma.subject_count > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-[var(--surface-subtle)] text-[var(--ink-muted)] tabular-nums">
                          <BookOpen className="w-3 h-3" />
                          {proforma.subject_count} subjects
                        </span>
                      )}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-[var(--ink-subtle)] shrink-0" />
            </button>
          ))}

          {plannedProformas.map((item) => (
            <div
              key={item.id}
              className="bg-[var(--surface-paper)]/70 border border-dashed border-[var(--rule-strong)] rounded-2xl p-3.5 flex items-center justify-between gap-3 opacity-75"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[var(--surface-subtle)] text-[var(--ink-subtle)] flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--ink)] truncate">
                    {item.name}
                  </p>
                  {item.description && (
                    <p className="text-[11px] text-[var(--ink-muted)] truncate">
                      {item.description}
                    </p>
                  )}
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[var(--surface-subtle)] text-[var(--ink-muted)] shrink-0">
                Planned
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Breakdown & Top Institutions Card */}
      <section className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-2xl p-4 space-y-4 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
              <PieChart className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[var(--ink)]">
                Claim Breakdown
              </h3>
              <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                {totalTyped} categorized claims
              </p>
            </div>
          </div>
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
              label: "Practical & Theory",
              count: stats.byType.both,
              color: "bg-[var(--bar-both)]",
            },
          ].map((item) => (
            <div key={item.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--ink)]">
                  {item.label}
                </span>
                <span className="text-[var(--ink-muted)] tabular-nums">
                  {item.count} ({pct(item.count)}%)
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                <div
                  className={`h-full rounded-full ${item.color} transition-all`}
                  style={{ width: `${pct(item.count)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="pt-3 border-t border-[var(--rule)] space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
            <Building2 className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
            Top Institutions
          </div>
          {stats.topInstitutions.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)]">
              Institution totals appear once bills are saved.
            </p>
          ) : (
            <div className="space-y-1.5">
              {stats.topInstitutions.map((inst) => (
                <div
                  key={inst.institution}
                  className="flex items-center justify-between gap-2 text-xs bg-[var(--surface-subtle)] rounded-xl px-3 py-2"
                >
                  <span className="font-medium text-[var(--ink)] truncate">
                    {inst.institution}
                  </span>
                  <span className="text-[var(--ink-muted)] tabular-nums shrink-0">
                    {inst.count} •{" "}
                    <strong className="text-[var(--ink)]">
                      {formatINR(inst.totalAmount)}
                    </strong>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Privacy & Verification Checklist Card */}
      <section
        id="mobile-checklist-card"
        className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-2xl p-4 space-y-3 shadow-xs"
      >
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-[var(--verified-soft)] text-[var(--verified)] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-[var(--ink)]">
              Private &amp; Ready to Print
            </h3>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Before saving or exporting A4 PDF
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-[var(--surface-subtle)] border border-[var(--rule)] p-3 flex items-start gap-2.5 text-xs text-[var(--ink-muted)] leading-relaxed">
          <Lock className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
          <span>
            Submitted bills are never listed publicly. Keep your generated{" "}
            <strong className="text-[var(--ink)] font-mono">
              PSBTE-YYYY-XXXXXX
            </strong>{" "}
            reference number to reopen or edit later.
          </span>
        </div>

        <ul className="space-y-2 text-xs text-[var(--ink-muted)]">
          {[
            "Confirm claimant name, designation, and PAN format",
            "Verify exam dates and work period days",
            "Check subject codes, class, and student counts",
            "Ensure total in figure matches rupees in words",
          ].map((point) => (
            <li key={point} className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[var(--verified)] mt-0.5 shrink-0" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
});
