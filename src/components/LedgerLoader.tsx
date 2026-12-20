import React from "react";

/** Static 3px Board Blue identity stripe (no animated progress sweep). */
export function BrandStripe() {
  return (
    <div
      className="no-print h-[3px] w-full bg-[var(--accent-btn)] shrink-0"
      aria-hidden="true"
    />
  );
}

/** Dual-arc circular SVG spinner styled for Civic Ledger light & dark themes. */
export function CircularSpinner({ size = 44 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* Subtle outer track */}
      <circle
        cx="24"
        cy="24"
        r="20"
        stroke="var(--rule-strong)"
        strokeWidth="3.5"
        strokeOpacity="0.45"
      />
      {/* Primary sweeping arc */}
      <g className="ledger-spinner-spin">
        <circle
          cx="24"
          cy="24"
          r="20"
          stroke="var(--accent)"
          strokeWidth="3.5"
          strokeLinecap="round"
          className="ledger-spinner-arc"
        />
      </g>
      {/* Subtle counter-rotating inner ring */}
      <g className="ledger-spinner-inner">
        <circle
          cx="24"
          cy="24"
          r="12"
          stroke="var(--accent)"
          strokeWidth="2.5"
          strokeOpacity="0.35"
          strokeLinecap="round"
          strokeDasharray="24 52"
        />
      </g>
    </svg>
  );
}

/** Centered animated circular loader overlay shown during async operations and route loads. */
export function CenteredLoader({
  active = true,
  label = "Loading...",
}: {
  active?: boolean;
  label?: string;
}) {
  if (!active) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="no-print fixed inset-0 z-[90] flex items-center justify-center bg-[var(--surface-canvas)]/55 backdrop-blur-[2px] p-4"
    >
      <div className="ledger-loader-card bg-[var(--surface-paper)] border border-[var(--rule)] rounded-xl shadow-xl px-7 py-6 flex flex-col items-center gap-3 min-w-[168px]">
        <CircularSpinner size={44} />
        <span className="text-xs font-medium tracking-tight text-[var(--ink-muted)]">
          {label}
        </span>
      </div>
    </div>
  );
}

/** Inline circular loader matching the centered circular overlay aesthetic. */
export function LedgerLoader({
  label = "Loading...",
  size = "md",
}: {
  label?: string;
  size?: "sm" | "md";
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2 text-[var(--ink-muted)]"
    >
      <CircularSpinner size={size === "sm" ? 18 : 22} />
      <span className={size === "sm" ? "text-xs" : "text-sm font-medium"}>
        {label}
      </span>
    </div>
  );
}

/** Zero-CLS animated skeleton for the main Portal Overview with centered circular loader. */
export function DashboardSkeleton() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--surface-canvas)]">
      <BrandStripe />
      <CenteredLoader active label="Loading overview..." />
      <header className="h-14 bg-[var(--surface-paper)] border-b border-[var(--rule)] px-4 sm:px-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded ledger-shimmer" />
            <div className="h-4 w-36 rounded ledger-shimmer" />
          </div>
          <div className="hidden sm:block h-4 w-16 rounded ledger-shimmer" />
          <div className="h-9 w-28 rounded-md ledger-shimmer" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-24 rounded-md ledger-shimmer" />
          <div className="h-9 w-20 rounded-md ledger-shimmer hidden sm:block" />
          <div className="h-9 w-9 rounded-md ledger-shimmer" />
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[var(--rule)]">
          <div className="space-y-2.5">
            <div className="h-7 w-72 max-w-full rounded ledger-shimmer" />
            <div className="h-4 w-96 max-w-full rounded ledger-shimmer" />
          </div>
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-52 rounded-md ledger-shimmer" />
            <div className="h-9 w-28 rounded-md ledger-shimmer" />
          </div>
        </div>

        <div className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-lg grid grid-cols-2 lg:grid-cols-4 overflow-hidden">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`px-5 py-4 space-y-2 ${
                i === 0
                  ? "border-r border-b lg:border-b-0 border-[var(--rule)]"
                  : i === 1
                    ? "border-b lg:border-b-0 lg:border-r border-[var(--rule)]"
                    : i === 2
                      ? "border-r border-[var(--rule)]"
                      : ""
              }`}
            >
              <div className="h-3 w-20 rounded ledger-shimmer" />
              <div className="h-7 w-24 rounded ledger-shimmer" />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-5 space-y-6">
            <div className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[var(--rule)] bg-[var(--surface-subtle)] flex justify-between">
                <div className="h-4 w-28 rounded ledger-shimmer" />
                <div className="h-3.5 w-14 rounded ledger-shimmer" />
              </div>
              <div className="divide-y divide-[var(--rule)]">
                {[0, 1, 2].map((row) => (
                  <div key={row} className="px-5 py-4 space-y-2">
                    <div className="h-4 w-48 rounded ledger-shimmer" />
                    <div className="h-3 w-64 max-w-full rounded ledger-shimmer" />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="xl:col-span-7 bg-[var(--surface-paper)] border border-[var(--rule)] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--rule)] bg-[var(--surface-subtle)] flex justify-between">
              <div className="h-4 w-36 rounded ledger-shimmer" />
              <div className="h-3.5 w-24 rounded ledger-shimmer" />
            </div>
            <div className="divide-y divide-[var(--rule)]">
              {[0, 1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="px-5 py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="h-3.5 w-28 rounded ledger-shimmer" />
                  <div className="h-3.5 w-36 rounded ledger-shimmer" />
                  <div className="hidden sm:block h-3.5 w-20 rounded ledger-shimmer" />
                  <div className="h-3.5 w-20 rounded ledger-shimmer" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

/** Zero-CLS animated skeleton for the Admin Console with centered circular loader. */
export function AdminSkeleton() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--surface-canvas)]">
      <BrandStripe />
      <CenteredLoader active label="Loading admin console..." />
      <header className="h-14 bg-[var(--surface-paper)] border-b border-[var(--rule)] px-4 sm:px-6 flex items-center justify-between">
        <div className="flex items-center gap-5">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded ledger-shimmer" />
            <div className="h-4 w-28 rounded ledger-shimmer" />
          </div>
          <div className="h-4 w-20 rounded ledger-shimmer" />
          <div className="h-4 w-28 rounded ledger-shimmer hidden sm:block" />
          <div className="h-4 w-16 rounded ledger-shimmer hidden sm:block" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-8 w-20 rounded-md ledger-shimmer" />
          <div className="h-8 w-20 rounded-md ledger-shimmer" />
        </div>
      </header>
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-4 bg-[var(--surface-paper)] border border-[var(--rule)] rounded-lg p-5 space-y-4">
            <div className="h-4 w-28 rounded ledger-shimmer" />
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="space-y-1.5">
                <div className="h-3 w-24 rounded ledger-shimmer" />
                <div className="h-9 w-full rounded-md ledger-shimmer" />
              </div>
            ))}
            <div className="h-9 w-full rounded-md ledger-shimmer" />
          </div>
          <div className="xl:col-span-8 bg-[var(--surface-paper)] border border-[var(--rule)] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--rule)] bg-[var(--surface-subtle)] flex justify-between">
              <div className="h-4 w-36 rounded ledger-shimmer" />
              <div className="h-3.5 w-16 rounded ledger-shimmer" />
            </div>
            <div className="divide-y divide-[var(--rule)]">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="px-5 py-4 flex justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="h-4 w-48 rounded ledger-shimmer" />
                    <div className="h-3 w-28 rounded ledger-shimmer" />
                  </div>
                  <div className="h-4 w-16 rounded ledger-shimmer" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

/** Animated A4 paper sheet skeleton shown while the proforma form chunk loads. */
export function ProformaSheetSkeleton() {
  return (
    <div
      className="mx-auto w-full max-w-[210mm] min-h-[240mm] bg-white border border-[#b8c2d0] shadow-sm p-[10mm_12mm] space-y-5"
      role="status"
      aria-label="Loading proforma sheet"
    >
      <div className="flex items-start gap-4">
        <div className="w-[52px] h-[52px] rounded ledger-shimmer shrink-0" />
        <div className="flex-1 space-y-2.5 pt-1">
          <div className="h-4 w-3/4 mx-auto rounded ledger-shimmer" />
          <div className="h-4 w-1/2 mx-auto rounded ledger-shimmer" />
        </div>
      </div>

      <div className="h-10 w-full rounded border border-[#d3d9e2] ledger-shimmer" />

      <div className="grid grid-cols-2 gap-4">
        <div className="h-7 rounded ledger-shimmer" />
        <div className="h-7 rounded ledger-shimmer" />
      </div>
      <div className="h-12 w-full rounded ledger-shimmer" />
      <div className="h-7 w-full rounded ledger-shimmer" />

      <div className="border border-[#d3d9e2] rounded overflow-hidden">
        <div className="h-8 border-b border-[#d3d9e2] ledger-shimmer" />
        {[0, 1, 2, 3, 4, 5, 6].map((row) => (
          <div
            key={row}
            className="h-7 border-b last:border-b-0 border-[#e5e9f0] flex items-center px-3 gap-3"
          >
            <div className="h-3 w-6 rounded ledger-shimmer" />
            <div className="h-3 w-20 rounded ledger-shimmer" />
            <div className="h-3 flex-1 rounded ledger-shimmer" />
            <div className="h-3 w-14 rounded ledger-shimmer" />
            <div className="h-3 w-16 rounded ledger-shimmer" />
          </div>
        ))}
      </div>

      <div className="pt-2 flex justify-center">
        <LedgerLoader label="Preparing proforma sheet..." size="sm" />
      </div>
    </div>
  );
}

/** Stacked skeleton cards shown while searching bills in the Retrieve drawer. */
export function SearchResultsSkeleton() {
  return (
    <div className="space-y-2" role="status" aria-label="Searching bills">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="p-3 rounded-md border border-[var(--rule)] bg-[var(--surface-paper)] space-y-2"
        >
          <div className="flex justify-between gap-2">
            <div className="h-3 w-28 rounded ledger-shimmer" />
            <div className="h-6 w-14 rounded ledger-shimmer" />
          </div>
          <div className="h-4 w-44 rounded ledger-shimmer" />
          <div className="h-3 w-52 rounded ledger-shimmer" />
        </div>
      ))}
    </div>
  );
}
