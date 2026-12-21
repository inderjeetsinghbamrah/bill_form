"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Briefcase,
  Building2,
  Bus,
  Calculator,
  Calendar,
  CalendarCheck,
  CalendarRange,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  Eye,
  FileCheck2,
  GraduationCap,
  Hash,
  IndianRupee,
  Layers,
  Loader2,
  MapPin,
  Minus,
  Moon,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Send,
  ShieldCheck,
  Stamp,
  Sun,
  Trash2,
  User,
  UserCheck,
  UserCog,
  Users,
  Wallet,
} from "lucide-react";
import type {
  BillFormInput,
  BillItemInput,
  ClassOption,
  SubjectOption,
} from "@/lib/types";
import {
  parseCalendarDate,
  validateDateExpression,
  validateWorkFromTo,
} from "@/lib/dateValidation";
import { PAN_REGEX } from "@/lib/formValidation";
import {
  DESIGNATION_OPTIONS,
  FIXED_INSTITUTION,
  formatINR,
  formatMoney,
  formatTotalClose,
  isBillRowEmpty,
} from "@/lib/billFormat";
import { SubjectCombobox } from "./SubjectCombobox";
import { ClassCombobox } from "./ClassCombobox";
import { DatePickerPopover } from "./DatePickerPopover";

type FormSectionTab = "details" | "dates" | "work" | "totals";

interface MobileBillFormProps {
  data: BillFormInput;
  formHeading: string;
  badgeLabel: string;
  defaultRate: number | null;
  lockedBillType: "practical" | "theory" | null;
  examSessionOptions: string[];
  subjectOptions: SubjectOption[];
  classOptions: ClassOption[];
  saving: boolean;
  editingId: string | null;
  onToggleBillType: (target: "practical" | "theory") => void;
  onUpdateField: <K extends keyof BillFormInput>(
    key: K,
    value: BillFormInput[K]
  ) => void;
  onUpdateItem: (
    index: number,
    patch: Partial<BillItemInput>,
    recalculateAmount?: boolean
  ) => void;
  onAddRow: () => void;
  onRemoveRow: (index: number) => void;
  onSetRowCount: (count: number) => void;
  onPreviewA4: () => void;
  onSubmit: () => void;
  onPrintPdf: () => void;
}

const SECTION_TABS: {
  id: FormSectionTab;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "details", label: "Details", Icon: UserCheck },
  { id: "dates", label: "Dates", Icon: CalendarRange },
  { id: "work", label: "Work", Icon: ClipboardList },
  { id: "totals", label: "Summary", Icon: Wallet },
];

export const MobileBillForm = React.memo(function MobileBillForm({
  data,
  formHeading,
  badgeLabel,
  defaultRate,
  lockedBillType,
  examSessionOptions,
  subjectOptions,
  classOptions,
  saving,
  editingId,
  onToggleBillType,
  onUpdateField,
  onUpdateItem,
  onAddRow,
  onRemoveRow,
  onSetRowCount,
  onPreviewA4,
  onSubmit,
  onPrintPdf,
}: MobileBillFormProps) {
  const [activeTab, setActiveTab] = useState<FormSectionTab>("details");
  const [showAllRows, setShowAllRows] = useState(false);

  const effectiveBillType = lockedBillType ?? data.bill_type;
  const isPractical =
    effectiveBillType === "practical" || effectiveBillType === "both";
  const isTheory =
    effectiveBillType === "theory" || effectiveBillType === "both";
  const isBillTypeLocked = lockedBillType !== null;

  const examHeldInOptions = useMemo(() => {
    const current = data.exam_held_in.trim();
    if (current && !examSessionOptions.includes(current)) {
      return [current, ...examSessionOptions];
    }
    return examSessionOptions;
  }, [examSessionOptions, data.exam_held_in]);

  const designationOptions = useMemo(() => {
    const current = data.designation.trim();
    if (current && !DESIGNATION_OPTIONS.includes(current)) {
      return [current, ...DESIGNATION_OPTIONS];
    }
    return DESIGNATION_OPTIONS;
  }, [data.designation]);

  const workDateError = validateWorkFromTo(data.work_from, data.work_to);
  const footerDateError =
    data.bill_date.trim() && !parseCalendarDate(data.bill_date)
      ? "Invalid date (use DD/MM/YYYY)"
      : null;

  const panTrimmed = (data.pan_no ?? "").trim().toUpperCase();
  const panError =
    panTrimmed.length > 0 && !PAN_REGEX.test(panTrimmed)
      ? "Format: 5 letters, 4 digits, 1 letter (e.g. ABCDE1234F)"
      : null;

  const filledRowCount = useMemo(
    () => data.items.filter((item) => !isBillRowEmpty(item)).length,
    [data.items]
  );

  const visibleRowIndices = useMemo(() => {
    if (showAllRows) {
      return data.items.map((_, idx) => idx);
    }
    let lastFilled = -1;
    data.items.forEach((item, idx) => {
      if (!isBillRowEmpty(item)) lastFilled = idx;
    });
    const limit = Math.min(data.items.length, Math.max(2, lastFilled + 2));
    return Array.from({ length: limit }, (_, idx) => idx);
  }, [data.items, showAllRows]);

  const itemsSubTotal = useMemo(
    () =>
      Math.round(
        data.items.reduce(
          (sum, item) =>
            sum + (item.amount && Number.isFinite(item.amount) ? item.amount : 0),
          0
        ) * 100
      ) / 100,
    [data.items]
  );

  const busFareTotal =
    Math.round(
      ((data.bus_fare_1_amount || 0) + (data.bus_fare_2_amount || 0)) * 100
    ) / 100;

  const switchTab = (next: FormSectionTab) => {
    setActiveTab(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="no-print md:hidden pb-32">
      {/* Proforma Title Strip */}
      <div className="px-3.5 pt-3 pb-2">
        <div className="rounded-xl bg-[var(--surface-paper)] border border-[var(--rule)] px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--ink)] truncate">
                {formHeading}
              </p>
              <p className="text-[11px] text-[var(--ink-muted)] truncate">
                Mobile App Entry Mode
              </p>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded bg-[var(--ink)] text-[var(--surface-paper)] text-[10px] font-bold uppercase tracking-wider shrink-0">
            {badgeLabel}
          </span>
        </div>
      </div>

      {/* Sticky Section Icon Bar (In Bar Form) */}
      <div className="sticky top-14 z-20 bg-[var(--surface-paper)]/95 backdrop-blur-md border-y border-[var(--rule)] px-2.5 py-2 shadow-xs">
        <div className="grid grid-cols-4 gap-1.5">
          {SECTION_TABS.map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            const hasAlert =
              (id === "dates" && Boolean(workDateError || footerDateError)) ||
              (id === "details" && Boolean(panError));

            return (
              <button
                key={id}
                type="button"
                onClick={() => switchTab(id)}
                className={`relative h-11 rounded-xl px-1.5 flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all ${
                  isActive
                    ? "bg-[var(--accent-btn)] text-white shadow-xs"
                    : "bg-[var(--surface-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                }`}
              >
                <div className="relative flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                  {id === "work" && filledRowCount > 0 && (
                    <span
                      className={`ml-1 px-1 rounded-full text-[9px] font-bold tabular-nums ${
                        isActive
                          ? "bg-white/25 text-white"
                          : "bg-[var(--accent-soft)] text-[var(--accent)]"
                      }`}
                    >
                      {filledRowCount}
                    </span>
                  )}
                  {hasAlert && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-1 -right-1.5 w-2 h-2 rounded-full bg-rose-500"
                    />
                  )}
                </div>
                <span className="text-[10px] font-semibold leading-none">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section Content */}
      <div className="px-3.5 pt-3.5 space-y-3.5">
        {activeTab === "details" && (
          <>
            {/* Bill Category & Session Card */}
            <section className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-2xl p-4 space-y-3.5 shadow-xs">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[var(--ink)]">
                    Examination &amp; Bill Type
                  </h3>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    {isBillTypeLocked
                      ? `Bill type locked to ${lockedBillType}`
                      : "Select Practical, Theory, or Both"}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={isBillTypeLocked}
                  onClick={() => onToggleBillType("practical")}
                  className={`h-11 px-3 rounded-xl border text-sm font-semibold flex items-center justify-between transition-colors ${
                    isPractical
                      ? "bg-[var(--accent-soft)] border-[var(--accent-soft-border)] text-[var(--accent)]"
                      : "bg-[var(--surface-subtle)] border-[var(--rule)] text-[var(--ink-muted)]"
                  } ${isBillTypeLocked ? "opacity-75 cursor-default" : "cursor-pointer"}`}
                >
                  <span>Practical</span>
                  <span
                    className={`w-5 h-5 rounded-md border flex items-center justify-center ${
                      isPractical
                        ? "bg-[var(--accent-btn)] border-[var(--accent-btn)] text-white"
                        : "border-[var(--rule-strong)]"
                    }`}
                  >
                    {isPractical && <Check className="w-3.5 h-3.5" />}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isBillTypeLocked}
                  onClick={() => onToggleBillType("theory")}
                  className={`h-11 px-3 rounded-xl border text-sm font-semibold flex items-center justify-between transition-colors ${
                    isTheory
                      ? "bg-[var(--accent-soft)] border-[var(--accent-soft-border)] text-[var(--accent)]"
                      : "bg-[var(--surface-subtle)] border-[var(--rule)] text-[var(--ink-muted)]"
                  } ${isBillTypeLocked ? "opacity-75 cursor-default" : "cursor-pointer"}`}
                >
                  <span>Theory</span>
                  <span
                    className={`w-5 h-5 rounded-md border flex items-center justify-center ${
                      isTheory
                        ? "bg-[var(--accent-btn)] border-[var(--accent-btn)] text-white"
                        : "border-[var(--rule-strong)]"
                    }`}
                  >
                    {isTheory && <Check className="w-3.5 h-3.5" />}
                  </span>
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                  <Calendar className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                  Examination Held In
                </label>
                <select
                  value={data.exam_held_in}
                  onChange={(e) => onUpdateField("exam_held_in", e.target.value)}
                  className="w-full h-11 px-3 text-base sm:text-sm bg-[var(--surface-subtle)] text-[var(--ink)] border border-[var(--rule)] rounded-lg focus:outline-none focus:border-[var(--focus-ring)] cursor-pointer"
                >
                  <option value="">Select exam session</option>
                  {examHeldInOptions.map((session) => (
                    <option key={session} value={session}>
                      {session}
                    </option>
                  ))}
                </select>
              </div>
            </section>

            {/* Examiner & Pay Info Card */}
            <section className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-2xl p-4 space-y-3.5 shadow-xs">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                  <BadgeCheck className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[var(--ink)]">
                    Examiner &amp; Tax Details
                  </h3>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    Top strip details printed on the bill header
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                  <UserCog className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                  Examiner Role
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { val: "internal", label: "Internal Examiner" },
                      { val: "external", label: "External Examiner" },
                    ] as const
                  ).map((opt) => {
                    const active = data.examiner_type === opt.val;
                    return (
                      <button
                        key={opt.val}
                        type="button"
                        onClick={() =>
                          onUpdateField(
                            "examiner_type",
                            active ? "" : opt.val
                          )
                        }
                        className={`h-11 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          active
                            ? "bg-[var(--accent-btn)] border-[var(--accent-btn)] text-white"
                            : "bg-[var(--surface-subtle)] border-[var(--rule)] text-[var(--ink)]"
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5" />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                    <IndianRupee className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                    Basic Pay
                  </label>
                  <input
                    type="text"
                    value={data.basic_pay ?? ""}
                    onChange={(e) => onUpdateField("basic_pay", e.target.value)}
                    placeholder="e.g. 57700 or Level-10"
                    maxLength={40}
                    className="w-full h-11 px-3 text-base sm:text-sm bg-[var(--surface-subtle)] text-[var(--ink)] border border-[var(--rule)] rounded-lg placeholder:text-[var(--ink-subtle)] focus:outline-none focus:border-[var(--focus-ring)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="flex items-center justify-between text-xs font-semibold text-[var(--ink)]">
                    <span className="flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                      PAN No.
                    </span>
                    {panTrimmed.length > 0 && !panError && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--verified)]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Valid
                      </span>
                    )}
                  </label>
                  <input
                    type="text"
                    value={data.pan_no ?? ""}
                    onChange={(e) =>
                      onUpdateField("pan_no", e.target.value.toUpperCase())
                    }
                    placeholder="ABCDE1234F"
                    maxLength={10}
                    className={`w-full h-11 px-3 text-base sm:text-sm font-mono uppercase tracking-wider bg-[var(--surface-subtle)] text-[var(--ink)] border rounded-lg placeholder:text-[var(--ink-subtle)] focus:outline-none ${
                      panError
                        ? "border-rose-500"
                        : "border-[var(--rule)] focus:border-[var(--focus-ring)]"
                    }`}
                  />
                  {panError && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3 shrink-0" />
                      {panError}
                    </p>
                  )}
                </div>
              </div>
            </section>

            {/* Claimant & Institution Card */}
            <section className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-2xl p-4 space-y-3.5 shadow-xs">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[var(--ink)]">
                    1–4. Claimant &amp; Institution
                  </h3>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    Official claimant particulars
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center justify-between text-xs font-semibold text-[var(--ink)]">
                  <span className="flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                    1. Claimant Full Name *
                  </span>
                  {!data.claimant_name.trim() && (
                    <span className="text-[10px] font-medium text-[var(--warning)]">
                      Required to save
                    </span>
                  )}
                </label>
                <input
                  type="text"
                  value={data.claimant_name}
                  onChange={(e) =>
                    onUpdateField("claimant_name", e.target.value)
                  }
                  placeholder="Full name as per bank / PAN records"
                  className="w-full h-11 px-3 text-base sm:text-sm bg-[var(--surface-subtle)] text-[var(--ink)] border border-[var(--rule)] rounded-lg placeholder:text-[var(--ink-subtle)] focus:outline-none focus:border-[var(--focus-ring)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                  <Briefcase className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                  2. Designation
                </label>
                <select
                  value={data.designation}
                  onChange={(e) => onUpdateField("designation", e.target.value)}
                  className="w-full h-11 px-3 text-base sm:text-sm bg-[var(--surface-subtle)] text-[var(--ink)] border border-[var(--rule)] rounded-lg focus:outline-none focus:border-[var(--focus-ring)] cursor-pointer"
                >
                  <option value="">Select designation</option>
                  {designationOptions.map((desig) => (
                    <option key={desig} value={desig}>
                      {desig}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-xl bg-[var(--surface-subtle)] border border-[var(--rule)] p-3 space-y-2 text-xs">
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[var(--ink)]">
                      3. Payment Address
                    </p>
                    <p className="text-[var(--ink-muted)] mt-0.5">
                      {data.payment_address || FIXED_INSTITUTION}
                    </p>
                  </div>
                </div>
                <div className="pt-2 border-t border-[var(--rule)] flex items-start gap-2">
                  <Building2 className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[var(--ink)]">
                      4. Institution / Department
                    </p>
                    <p className="text-[var(--ink-muted)] mt-0.5">
                      {data.institution || FIXED_INSTITUTION}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Stepper Bar */}
            <button
              type="button"
              onClick={() => switchTab("dates")}
              className="w-full h-11 rounded-xl bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-xs"
            >
              <span>Next: Dates &amp; Schedule</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </>
        )}

        {activeTab === "dates" && (
          <>
            {/* 5. Work Period Card */}
            <section className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-2xl p-4 space-y-3.5 shadow-xs">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                  <CalendarRange className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[var(--ink)]">
                    5. Particulars of Work Done
                  </h3>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    Tap calendar icon to pick single dates or ranges
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                    <Calendar className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                    Work From (Date / Range)
                  </label>
                  <DatePickerPopover
                    variant="field"
                    value={data.work_from}
                    onChange={(val) => onUpdateField("work_from", val)}
                    allowRanges={true}
                    placeholder="DD/MM/YYYY or range"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                    <Calendar className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                    Work To (Optional)
                  </label>
                  <DatePickerPopover
                    variant="field"
                    value={data.work_to}
                    onChange={(val) => onUpdateField("work_to", val)}
                    allowRanges={true}
                    placeholder="DD/MM/YYYY or range"
                  />
                </div>

                {workDateError && (
                  <div className="rounded-xl bg-[var(--danger-soft)] border border-[var(--danger-border)] px-3 py-2 text-xs text-[var(--danger)] flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{workDateError}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                    <Clock className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                    No. of Days (Auto-computed)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={data.no_of_days}
                    onChange={(e) => onUpdateField("no_of_days", e.target.value)}
                    placeholder="e.g. 3"
                    className="w-full h-11 px-3 text-base sm:text-sm bg-[var(--surface-subtle)] text-[var(--ink)] border border-[var(--rule)] rounded-lg placeholder:text-[var(--ink-subtle)] focus:outline-none focus:border-[var(--focus-ring)]"
                  />
                </div>
              </div>
            </section>

            {/* Bill Date & Office Stamp Card */}
            <section className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-2xl p-4 space-y-3.5 shadow-xs">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-[var(--verified-soft)] text-[var(--verified)] flex items-center justify-center shrink-0">
                  <CalendarCheck className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[var(--ink)]">
                    Bill Date &amp; Office Endorsement
                  </h3>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    Footer date and official passing field
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                  <CalendarCheck className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                  Bill Date (DD/MM/YYYY)
                </label>
                <DatePickerPopover
                  variant="field"
                  value={data.bill_date}
                  onChange={(val) => onUpdateField("bill_date", val)}
                  allowRanges={false}
                  placeholder="DD/MM/YYYY"
                />
                {footerDateError && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    {footerDateError}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink)]">
                  <Stamp className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                  Bill Passed For Rs. (Office Use)
                </label>
                <input
                  type="text"
                  value={data.bill_passed_for}
                  onChange={(e) =>
                    onUpdateField("bill_passed_for", e.target.value)
                  }
                  placeholder="Optional (Office use)"
                  className="w-full h-11 px-3 text-base sm:text-sm bg-[var(--surface-subtle)] text-[var(--ink)] border border-[var(--rule)] rounded-lg placeholder:text-[var(--ink-subtle)] focus:outline-none focus:border-[var(--focus-ring)]"
                />
              </div>
            </section>

            {/* Stepper Bar */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => switchTab("details")}
                className="h-11 rounded-xl bg-[var(--surface-paper)] border border-[var(--rule)] text-[var(--ink)] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Details</span>
              </button>
              <button
                type="button"
                onClick={() => switchTab("work")}
                className="h-11 rounded-xl bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                <span>Work Entries</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </>
        )}

        {activeTab === "work" && (
          <>
            {/* Row Control Bar */}
            <section className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-2xl p-3.5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                    <ClipboardList className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-[var(--ink)]">
                      Examination Entries
                    </h3>
                    <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                      {filledRowCount} filled · {data.items.length} total rows
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onAddRow();
                    setShowAllRows(true);
                  }}
                  className="h-9 px-3 rounded-xl bg-[var(--accent-btn)] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Row
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--rule)]">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-[var(--ink-muted)]">
                    A4 Rows:
                  </span>
                  <button
                    type="button"
                    disabled={data.items.length <= 10}
                    onClick={() => onSetRowCount(data.items.length - 1)}
                    aria-label="Decrease row count"
                    className="w-8 h-8 rounded-lg bg-[var(--surface-subtle)] border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] disabled:opacity-40 cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-8 text-center text-xs font-bold tabular-nums text-[var(--ink)]">
                    {data.items.length}
                  </span>
                  <button
                    type="button"
                    disabled={data.items.length >= 50}
                    onClick={() => onSetRowCount(data.items.length + 1)}
                    aria-label="Increase row count"
                    className="w-8 h-8 rounded-lg bg-[var(--surface-subtle)] border border-[var(--rule)] flex items-center justify-center text-[var(--ink)] disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAllRows((prev) => !prev)}
                  className="h-8 px-2.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--rule)] text-[11px] font-semibold text-[var(--accent)] cursor-pointer"
                >
                  {showAllRows
                    ? "Focused View"
                    : `Show All (${data.items.length})`}
                </button>
              </div>
            </section>

            {/* Stacked Entry Cards */}
            <div className="space-y-3">
              {visibleRowIndices.map((index) => {
                const row = data.items[index];
                if (!row) return null;
                const rowEmpty = isBillRowEmpty(row);
                const rowDateError = validateDateExpression(
                  row.exam_date,
                  `Row ${index + 1}`
                );
                const canRemove = data.items.length > 10;

                return (
                  <article
                    key={index}
                    className={`bg-[var(--surface-paper)] border rounded-2xl p-3.5 space-y-3 shadow-xs ${
                      rowDateError
                        ? "border-rose-500"
                        : !rowEmpty
                          ? "border-[var(--accent-soft-border)]"
                          : "border-[var(--rule)]"
                    }`}
                  >
                    {/* Card Header: Row # + Shift M/E + Clear/Delete */}
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--rule)]">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-lg text-xs font-bold tabular-nums ${
                            !rowEmpty
                              ? "bg-[var(--accent-btn)] text-white"
                              : "bg-[var(--surface-subtle)] text-[var(--ink-muted)]"
                          }`}
                        >
                          #{index + 1}
                        </span>

                        <div className="flex items-center gap-1 bg-[var(--surface-subtle)] p-0.5 rounded-xl border border-[var(--rule)]">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateItem(
                                index,
                                row.shift_m
                                  ? { shift_m: false }
                                  : { shift_m: true, shift_e: false }
                              )
                            }
                            className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                              row.shift_m
                                ? "bg-[var(--accent-btn)] text-white shadow-xs"
                                : "text-[var(--ink-muted)]"
                            }`}
                          >
                            <Sun className="w-3.5 h-3.5" />
                            <span>M</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateItem(
                                index,
                                row.shift_e
                                  ? { shift_e: false }
                                  : { shift_e: true, shift_m: false }
                              )
                            }
                            className={`h-8 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                              row.shift_e
                                ? "bg-[var(--accent-btn)] text-white shadow-xs"
                                : "text-[var(--ink-muted)]"
                            }`}
                          >
                            <Moon className="w-3.5 h-3.5" />
                            <span>E</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        {!rowEmpty && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateItem(index, {
                                exam_date: "",
                                shift_m: false,
                                shift_e: false,
                                subject: "",
                                subject_code: "",
                                class_name: "",
                                no_of_students: null,
                                rate: 0,
                                amount: null,
                              })
                            }
                            title="Clear row"
                            aria-label={`Clear entry ${index + 1}`}
                            className="w-8 h-8 rounded-lg bg-[var(--surface-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)] flex items-center justify-center cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canRemove && (
                          <button
                            type="button"
                            onClick={() => onRemoveRow(index)}
                            title="Remove row"
                            aria-label={`Remove entry ${index + 1}`}
                            className="w-8 h-8 rounded-lg bg-[var(--danger-soft)] text-[var(--danger)] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Exam Date */}
                    <div className="space-y-1">
                      <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ink-muted)]">
                        <Calendar className="w-3.5 h-3.5" />
                        Exam Date
                      </label>
                      <DatePickerPopover
                        variant="field"
                        value={row.exam_date}
                        onChange={(val) =>
                          onUpdateItem(index, { exam_date: val })
                        }
                        allowRanges={false}
                        placeholder="DD/MM/YYYY"
                      />
                      {rowDateError && (
                        <p className="text-[11px] text-rose-600 dark:text-rose-400 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          {rowDateError}
                        </p>
                      )}
                    </div>

                    {/* Subject & Code */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2 space-y-1">
                        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ink-muted)]">
                          <BookOpen className="w-3.5 h-3.5" />
                          Subject
                        </label>
                        <SubjectCombobox
                          variant="field"
                          value={row.subject}
                          onChange={(val) =>
                            onUpdateItem(index, { subject: val })
                          }
                          onSelectOption={(opt) => {
                            const patch: Partial<BillItemInput> = {
                              subject: opt.label,
                            };
                            if (opt.code) patch.subject_code = opt.code;
                            const canAutoFillClass =
                              !opt.applyAllClasses &&
                              (opt.classCount ?? 0) <= 1 &&
                              opt.defaultClass &&
                              opt.defaultClass.trim().toLowerCase() !==
                                "all classes" &&
                              !opt.defaultClass.includes(",");
                            if (canAutoFillClass && !row.class_name.trim()) {
                              patch.class_name = opt.defaultClass;
                            }
                            const nextRate = opt.defaultRate ?? defaultRate;
                            const applyRate =
                              nextRate !== null &&
                              (row.rate === null ||
                                row.rate === 0 ||
                                row.rate === defaultRate);
                            if (applyRate) {
                              patch.rate = nextRate;
                            }
                            onUpdateItem(index, patch, applyRate);
                          }}
                          options={subjectOptions}
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="flex items-center gap-1 text-[11px] font-semibold text-[var(--ink-muted)]">
                          <Hash className="w-3 h-3" />
                          Code
                        </label>
                        <input
                          type="text"
                          value={row.subject_code}
                          onChange={(e) =>
                            onUpdateItem(index, {
                              subject_code: e.target.value,
                            })
                          }
                          placeholder="e.g. 2201"
                          className="w-full h-11 px-3 text-base sm:text-sm font-mono bg-[var(--surface-subtle)] text-[var(--ink)] border border-[var(--rule)] rounded-lg placeholder:text-[var(--ink-subtle)] focus:outline-none focus:border-[var(--focus-ring)]"
                        />
                      </div>
                    </div>

                    {/* Class */}
                    <div className="space-y-1">
                      <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ink-muted)]">
                        <GraduationCap className="w-3.5 h-3.5" />
                        Class / Semester
                      </label>
                      <ClassCombobox
                        variant="field"
                        value={row.class_name}
                        onChange={(val) =>
                          onUpdateItem(index, { class_name: val })
                        }
                        options={classOptions}
                        placeholder="Select or type class"
                      />
                    </div>

                    {/* Students + Rate + Amount 3-Tile Strip */}
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <div className="space-y-1">
                        <label className="flex items-center gap-1 text-[11px] font-semibold text-[var(--ink-muted)]">
                          <Users className="w-3 h-3" />
                          Students
                        </label>
                        <input
                          type="number"
                          inputMode="numeric"
                          min="0"
                          value={row.no_of_students ?? ""}
                          onChange={(e) =>
                            onUpdateItem(
                              index,
                              {
                                no_of_students:
                                  e.target.value === ""
                                    ? null
                                    : Number.parseInt(e.target.value, 10),
                              },
                              true
                            )
                          }
                          placeholder="0"
                          className="w-full h-11 px-2.5 text-center text-base sm:text-sm font-semibold tabular-nums bg-[var(--surface-subtle)] text-[var(--ink)] border border-[var(--rule)] rounded-lg focus:outline-none focus:border-[var(--focus-ring)]"
                        />
                      </div>

                      <div className="space-y-1">
                        <span className="block text-[11px] font-semibold text-[var(--ink-muted)]">
                          Rate (₹)
                        </span>
                        <div className="h-11 px-2 rounded-lg bg-[var(--surface-subtle)] border border-[var(--rule)] flex items-center justify-center text-sm font-medium tabular-nums text-[var(--ink-muted)]">
                          {formatMoney(row.rate) || "0.00"}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <span className="block text-[11px] font-semibold text-[var(--ink-muted)]">
                          Amount (₹)
                        </span>
                        <div
                          className={`h-11 px-2 rounded-lg border flex items-center justify-center text-sm font-bold tabular-nums ${
                            row.amount && row.amount > 0
                              ? "bg-[var(--verified-soft)] border-[var(--verified-border)] text-[var(--verified)]"
                              : "bg-[var(--surface-subtle)] border-[var(--rule)] text-[var(--ink-muted)]"
                          }`}
                        >
                          {formatMoney(row.amount) || "0.00"}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {!showAllRows && visibleRowIndices.length < data.items.length && (
              <button
                type="button"
                onClick={() => setShowAllRows(true)}
                className="w-full h-10 rounded-xl border border-dashed border-[var(--rule-strong)] bg-[var(--surface-paper)] text-xs font-semibold text-[var(--accent)] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  Expand remaining {data.items.length - visibleRowIndices.length}{" "}
                  blank rows
                </span>
              </button>
            )}

            {/* Work Subtotal Card */}
            <div className="rounded-2xl bg-[var(--surface-paper)] border border-[var(--rule)] px-4 py-3 flex items-center justify-between shadow-xs">
              <span className="text-xs font-semibold text-[var(--ink-muted)]">
                Examination Work Subtotal
              </span>
              <span className="text-base font-bold text-[var(--ink)] tabular-nums">
                {formatINR(itemsSubTotal)}
              </span>
            </div>

            {/* Stepper Bar */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => switchTab("dates")}
                className="h-11 rounded-xl bg-[var(--surface-paper)] border border-[var(--rule)] text-[var(--ink)] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Dates</span>
              </button>
              <button
                type="button"
                onClick={() => switchTab("totals")}
                className="h-11 rounded-xl bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                <span>Expenses &amp; Total</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </>
        )}

        {activeTab === "totals" && (
          <>
            {/* 6. Bus Fare Card */}
            <section className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-2xl p-4 space-y-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                    <Bus className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-[var(--ink)]">
                      6. Bus Fare Claim
                    </h3>
                    <p className="text-[11px] text-[var(--ink-muted)]">
                      Onward &amp; return journey fares
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold text-[var(--ink)] tabular-nums">
                  {formatINR(busFareTotal)}
                </span>
              </div>

              {/* Journey 1 */}
              <div className="rounded-xl bg-[var(--surface-subtle)] border border-[var(--rule)] p-3 space-y-2.5">
                <p className="text-xs font-bold text-[var(--ink)] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Journey i)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={data.bus_fare_1_from}
                    onChange={(e) =>
                      onUpdateField("bus_fare_1_from", e.target.value)
                    }
                    placeholder="From (Origin)"
                    className="h-11 px-3 text-base sm:text-sm bg-[var(--surface-paper)] text-[var(--ink)] border border-[var(--rule)] rounded-lg placeholder:text-[var(--ink-subtle)] focus:outline-none focus:border-[var(--focus-ring)]"
                  />
                  <input
                    type="text"
                    value={data.bus_fare_1_to}
                    onChange={(e) =>
                      onUpdateField("bus_fare_1_to", e.target.value)
                    }
                    placeholder="To (Destination)"
                    className="h-11 px-3 text-base sm:text-sm bg-[var(--surface-paper)] text-[var(--ink)] border border-[var(--rule)] rounded-lg placeholder:text-[var(--ink-subtle)] focus:outline-none focus:border-[var(--focus-ring)]"
                  />
                </div>
                <div className="relative">
                  <IndianRupee className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    value={data.bus_fare_1_amount || ""}
                    onChange={(e) =>
                      onUpdateField(
                        "bus_fare_1_amount",
                        Number.parseFloat(e.target.value) || 0
                      )
                    }
                    placeholder="Fare amount (Rs.)"
                    className="w-full h-11 pl-9 pr-3 text-base sm:text-sm font-semibold tabular-nums bg-[var(--surface-paper)] text-[var(--ink)] border border-[var(--rule)] rounded-lg placeholder:text-[var(--ink-subtle)] focus:outline-none focus:border-[var(--focus-ring)]"
                  />
                </div>
              </div>

              {/* Journey 2 */}
              <div className="rounded-xl bg-[var(--surface-subtle)] border border-[var(--rule)] p-3 space-y-2.5">
                <p className="text-xs font-bold text-[var(--ink)] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Journey ii)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={data.bus_fare_2_from}
                    onChange={(e) =>
                      onUpdateField("bus_fare_2_from", e.target.value)
                    }
                    placeholder="From (Origin)"
                    className="h-11 px-3 text-base sm:text-sm bg-[var(--surface-paper)] text-[var(--ink)] border border-[var(--rule)] rounded-lg placeholder:text-[var(--ink-subtle)] focus:outline-none focus:border-[var(--focus-ring)]"
                  />
                  <input
                    type="text"
                    value={data.bus_fare_2_to}
                    onChange={(e) =>
                      onUpdateField("bus_fare_2_to", e.target.value)
                    }
                    placeholder="To (Destination)"
                    className="h-11 px-3 text-base sm:text-sm bg-[var(--surface-paper)] text-[var(--ink)] border border-[var(--rule)] rounded-lg placeholder:text-[var(--ink-subtle)] focus:outline-none focus:border-[var(--focus-ring)]"
                  />
                </div>
                <div className="relative">
                  <IndianRupee className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    value={data.bus_fare_2_amount || ""}
                    onChange={(e) =>
                      onUpdateField(
                        "bus_fare_2_amount",
                        Number.parseFloat(e.target.value) || 0
                      )
                    }
                    placeholder="Fare amount (Rs.)"
                    className="w-full h-11 pl-9 pr-3 text-base sm:text-sm font-semibold tabular-nums bg-[var(--surface-paper)] text-[var(--ink)] border border-[var(--rule)] rounded-lg placeholder:text-[var(--ink-subtle)] focus:outline-none focus:border-[var(--focus-ring)]"
                  />
                </div>
              </div>
            </section>

            {/* 7. Other Expenses Card */}
            <section className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-2xl p-4 space-y-3 shadow-xs">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-[var(--warning-soft)] text-[var(--warning)] flex items-center justify-center shrink-0">
                  <Receipt className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[var(--ink)]">
                    7. Any Other Expenses
                  </h3>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    Incidental amount and optional details
                  </p>
                </div>
              </div>

              <div className="relative">
                <IndianRupee className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={data.other_expenses_amount || ""}
                  onChange={(e) =>
                    onUpdateField(
                      "other_expenses_amount",
                      Number.parseFloat(e.target.value) || 0
                    )
                  }
                  placeholder="Total other expenses (Rs.)"
                  className="w-full h-11 pl-9 pr-3 text-base sm:text-sm font-semibold tabular-nums bg-[var(--surface-subtle)] text-[var(--ink)] border border-[var(--rule)] rounded-lg placeholder:text-[var(--ink-subtle)] focus:outline-none focus:border-[var(--focus-ring)]"
                />
              </div>

              <div className="space-y-2">
                <input
                  type="text"
                  value={data.other_expense_1_detail}
                  onChange={(e) =>
                    onUpdateField("other_expense_1_detail", e.target.value)
                  }
                  placeholder="i) Expense detail (optional)"
                  className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--surface-subtle)] text-[var(--ink)] border border-[var(--rule)] rounded-lg placeholder:text-[var(--ink-subtle)] focus:outline-none focus:border-[var(--focus-ring)]"
                />
                <input
                  type="text"
                  value={data.other_expense_2_detail}
                  onChange={(e) =>
                    onUpdateField("other_expense_2_detail", e.target.value)
                  }
                  placeholder="ii) Expense detail (optional)"
                  className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--surface-subtle)] text-[var(--ink)] border border-[var(--rule)] rounded-lg placeholder:text-[var(--ink-subtle)] focus:outline-none focus:border-[var(--focus-ring)]"
                />
                <input
                  type="text"
                  value={data.other_expense_3_detail}
                  onChange={(e) =>
                    onUpdateField("other_expense_3_detail", e.target.value)
                  }
                  placeholder="iii) Expense detail (optional)"
                  className="w-full h-10 px-3 text-base sm:text-sm bg-[var(--surface-subtle)] text-[var(--ink)] border border-[var(--rule)] rounded-lg placeholder:text-[var(--ink-subtle)] focus:outline-none focus:border-[var(--focus-ring)]"
                />
              </div>
            </section>

            {/* 8. Grand Total Breakdown Card */}
            <section className="rounded-2xl bg-gradient-to-br from-[#0a1a78] via-[#13299e] to-[#1d39b8] text-white p-4 space-y-3 shadow-md">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-blue-200" />
                  <h3 className="text-sm font-bold">8. Grand Total</h3>
                </div>
                <span className="text-xl font-bold tabular-nums">
                  {formatTotalClose(data.total_amount)
                    ? `₹ ${formatTotalClose(data.total_amount)}`
                    : "₹ 0 /-"}
                </span>
              </div>

              <div className="space-y-1.5 text-xs text-blue-100 border-t border-white/15 pt-2.5">
                <div className="flex items-center justify-between">
                  <span>Work Remuneration ({filledRowCount} rows)</span>
                  <span className="font-semibold tabular-nums">
                    {formatINR(itemsSubTotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Bus Fare (i + ii)</span>
                  <span className="font-semibold tabular-nums">
                    {formatINR(busFareTotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Other Expenses</span>
                  <span className="font-semibold tabular-nums">
                    {formatINR(data.other_expenses_amount || 0)}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-white/15 border border-white/20 px-3 py-2 text-xs">
                <span className="text-blue-100 block text-[10px] uppercase tracking-wider">
                  Amount in words
                </span>
                <span className="font-semibold text-white">
                  {data.total_in_words || "Rupees Zero Only"}
                </span>
              </div>
            </section>

            {/* Readiness Check & Quick Actions */}
            <section className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-2xl p-4 space-y-3 shadow-xs">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[var(--verified)]" />
                <h3 className="text-sm font-bold text-[var(--ink)]">
                  Pre-Submit Check
                </h3>
              </div>

              <div className="space-y-2 text-xs">
                {[
                  {
                    ok: data.claimant_name.trim().length > 0,
                    label: "Claimant full name entered",
                  },
                  {
                    ok: !workDateError && !footerDateError,
                    label: "Work and bill dates are valid",
                  },
                  {
                    ok: !panError,
                    label: panTrimmed
                      ? "PAN number format is valid"
                      : "PAN optional or ready",
                  },
                  {
                    ok: filledRowCount > 0 || data.total_amount > 0,
                    label: "At least one work entry or expense added",
                  },
                ].map((chk) => (
                  <div
                    key={chk.label}
                    className={`flex items-center gap-2 ${
                      chk.ok
                        ? "text-[var(--verified)]"
                        : "text-[var(--warning)]"
                    }`}
                  >
                    {chk.ok ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span className="font-medium">{chk.label}</span>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2">
                <button
                  type="button"
                  onClick={onPreviewA4}
                  className="h-10 rounded-xl bg-[var(--surface-subtle)] border border-[var(--rule)] text-[var(--ink)] text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>A4 View</span>
                </button>
                <button
                  type="button"
                  onClick={onSubmit}
                  disabled={saving}
                  className="h-10 rounded-xl bg-[var(--accent-btn)] text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>{editingId ? "Update" : "Save"}</span>
                </button>
                <button
                  type="button"
                  onClick={onPrintPdf}
                  className="h-10 rounded-xl bg-[#166534] text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
              </div>
            </section>

            {/* Stepper Back */}
            <button
              type="button"
              onClick={() => switchTab("work")}
              className="w-full h-11 rounded-xl bg-[var(--surface-paper)] border border-[var(--rule)] text-[var(--ink)] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Work Entries</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
});
