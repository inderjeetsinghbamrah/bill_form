"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { flushSync } from "react-dom";
import {
  BookmarkPlus,
  Check,
  Copy,
  CopyPlus,
  Eye,
  FilePlus2,
  Loader2,
  PenLine,
  Printer,
  Search,
  Send,
} from "lucide-react";
import type {
  BillFormInput,
  BillItemInput,
  BillRecord,
  BillType,
  ClassOption,
  DashboardStats,
  ProformaType,
  PublicCatalog,
  SubjectOption,
} from "@/lib/types";
import { amountToIndianWords } from "@/lib/numberToWords";
import { hasLocalSavedRef, saveLocalRef } from "@/lib/localBillRefs";
import { calculateWorkDays, validateBillDates } from "@/lib/dateValidation";
import { validateBillAmountsAndMeta } from "@/lib/formValidation";
import { isBillRowEmpty } from "@/lib/billFormat";
import { ProformaSelector } from "./ProformaSelector";
import { DashboardView } from "./DashboardView";
import { MobileTopBar, MobileBottomBar } from "./MobileAppBars";
import { MobileAppDrawer } from "./MobileAppDrawer";
import { MobilePreviewWrapper } from "./MobilePreviewWrapper";
import {
  BrandStripe,
  CenteredLoader,
  ProformaSheetSkeleton,
} from "./LedgerLoader";
import { ThemeToggle } from "./ThemeToggle";
import { useToast } from "./ToastProvider";

const loadProformaSheet = () =>
  import("./BillProformaSheet").then((m) => m.BillProformaSheet);

const loadMobileBillForm = () =>
  import("./MobileBillForm").then((m) => m.MobileBillForm);

const loadRetrieveDrawer = () =>
  import("./RetrieveBillDrawer").then((m) => m.RetrieveBillDrawer);

const BillProformaSheet = dynamic(loadProformaSheet, {
  loading: () => <ProformaSheetSkeleton />,
});

const MobileBillForm = dynamic(loadMobileBillForm, {
  loading: () => (
    <div className="md:hidden p-4 space-y-3">
      <div className="h-14 rounded-2xl ledger-shimmer" />
      <div className="h-44 rounded-2xl ledger-shimmer" />
      <div className="h-44 rounded-2xl ledger-shimmer" />
    </div>
  ),
});

const RetrieveBillDrawer = dynamic(loadRetrieveDrawer, {
  ssr: false,
});

const EMPTY_STATS: DashboardStats = {
  totalBills: 0,
  totalAmount: 0,
  averageAmount: 0,
  thisMonthBills: 0,
  byType: { practical: 0, theory: 0, both: 0 },
  topInstitutions: [],
  recentBills: [],
};

const FALLBACK_PROFORMAS: ProformaType[] = [
  {
    id: "fallback-practical",
    slug: "practical-bill",
    name: "Practical Examination Bill",
    description: "Remuneration, bus fare, and incidental claims on A4",
    form_heading: "PRACTICAL EXAMINATION",
    badge_label: "BILL FORM",
    default_bill_type: "practical",
    default_rows: 10,
    default_rate: 8,
    status: "active",
    sort_order: 10,
  },
];

function createEmptyItem(serialNo: number): BillItemInput {
  return {
    serial_no: serialNo,
    exam_date: "",
    shift_m: false,
    shift_e: false,
    subject: "",
    subject_code: "",
    class_name: "",
    no_of_students: null,
    rate: 0,
    amount: null,
  };
}

const DEFAULT_COLLEGE_NAME = "Govt. Polytechnic College, Bathinda";

function resolveProformaDefaultRate(proforma: ProformaType): number | null {
  if (proforma.default_rate !== null) return proforma.default_rate;
  return proforma.slug === "practical-bill" ? 8 : null;
}

function createInitialForm(
  rowCount = 10,
  billType: BillType = "practical",
  proformaSlug = "practical-bill",
  billDate = ""
): BillFormInput {
  const safeCount = Math.max(10, rowCount);
  return {
    proforma_slug: proformaSlug,
    bill_type: billType,
    examiner_type: "",
    basic_pay: "",
    pan_no: "",
    exam_held_in: "",
    claimant_name: "",
    designation: "",
    payment_address: DEFAULT_COLLEGE_NAME,
    institution: DEFAULT_COLLEGE_NAME,
    work_from: "",
    work_to: "",
    no_of_days: "",
    bus_fare_1_from: "",
    bus_fare_1_to: "",
    bus_fare_1_amount: 0,
    bus_fare_2_from: "",
    bus_fare_2_to: "",
    bus_fare_2_amount: 0,
    other_expense_1_detail: "",
    other_expense_2_detail: "",
    other_expense_3_detail: "",
    other_expenses_amount: 0,
    total_amount: 0,
    total_in_words: "",
    bill_date: billDate,
    bill_passed_for: "",
    items: Array.from({ length: safeCount }, (_, i) => createEmptyItem(i + 1)),
  };
}

interface BillWorkspaceProps {
  initialStats: DashboardStats | null;
  initialStatsError?: boolean;
  initialCatalog: PublicCatalog | null;
  initialExamSessions?: string[];
  initialBillDate?: string;
}

export function BillWorkspace({
  initialStats,
  initialStatsError = false,
  initialCatalog,
  initialExamSessions = [],
  initialBillDate = "",
}: BillWorkspaceProps) {
  const catalogProformas = useMemo(
    () =>
      initialCatalog && initialCatalog.proformas.length > 0
        ? initialCatalog.proformas
        : FALLBACK_PROFORMAS,
    [initialCatalog]
  );

  const activeProformas = useMemo(
    () => catalogProformas.filter((p) => p.status === "active"),
    [catalogProformas]
  );

  const catalogSubjects = useMemo(
    () => initialCatalog?.subjects ?? [],
    [initialCatalog]
  );

  const catalogClasses = useMemo(
    () => initialCatalog?.classes ?? [],
    [initialCatalog]
  );

  const [activeView, setActiveView] = useState<string>("dashboard");
  const activeProforma = useMemo(
    () =>
      activeProformas.find((p) => p.slug === activeView) ??
      catalogProformas.find((p) => p.slug === activeView) ??
      activeProformas[0] ??
      FALLBACK_PROFORMAS[0],
    [activeView, activeProformas, catalogProformas]
  );

  const [stats, setStats] = useState<DashboardStats>(
    initialStats ?? EMPTY_STATS
  );
  const [statsLoading, setStatsLoading] = useState(
    initialStats === null && !initialStatsError
  );
  const [statsError, setStatsError] = useState(initialStatsError);
  const statsDirtyRef = useRef(false);

  const activeDefaultRate = resolveProformaDefaultRate(activeProforma);

  const [form, setForm] = useState<BillFormInput>(() =>
    createInitialForm(
      activeProforma.default_rows,
      activeProforma.default_bill_type,
      activeProforma.slug,
      initialBillDate
    )
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [referenceNo, setReferenceNo] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [mode, setMode] = useState<"edit" | "preview">("edit");

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [drawerQuery, setDrawerQuery] = useState("");
  const [drawerSession, setDrawerSession] = useState(0);

  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [justSavedRef, setJustSavedRef] = useState<string | null>(null);
  const [savedLocally, setSavedLocally] = useState(false);
  const [loadingBillId, setLoadingBillId] = useState<string | null>(null);

  const refreshStats = useCallback(async () => {
    setStatsLoading(true);
    setStatsError(false);
    try {
      const res = await fetch("/api/bills/stats", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to fetch stats");
      const data: DashboardStats = await res.json();
      setStats(data);
      statsDirtyRef.current = false;
    } catch {
      setStatsError(true);
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialStats !== null || initialStatsError) return;
    let active = true;
    fetch("/api/bills/stats", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error("Failed to fetch stats");
        return res.json();
      })
      .then((data: DashboardStats) => {
        if (active) setStats(data);
      })
      .catch(() => {
        if (active) setStatsError(true);
      })
      .finally(() => {
        if (active) setStatsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialStats, initialStatsError]);

  const preloadProforma = useCallback(() => {
    void loadProformaSheet();
    void loadMobileBillForm();
  }, []);

  const preloadRetrieve = useCallback(() => {
    void loadRetrieveDrawer();
  }, []);

  const handleGoDashboard = useCallback(() => {
    setActiveView("dashboard");
    if (statsDirtyRef.current) {
      void refreshStats();
    }
  }, [refreshStats]);

  const handleOpenProforma = useCallback(
    (slug: string) => {
      const target =
        activeProformas.find((p) => p.slug === slug) ?? activeProformas[0];
      if (target && !editingId && activeView !== target.slug) {
        setForm((prev) => ({
          ...prev,
          proforma_slug: target.slug,
          bill_type: target.default_bill_type,
          items:
            prev.items.length === 10 &&
            prev.items.every((i) => !i.subject && !i.exam_date && !i.amount)
              ? Array.from(
                  { length: Math.max(10, target.default_rows) },
                  (_, idx) => createEmptyItem(idx + 1)
                )
              : prev.items,
        }));
      } else if (target) {
        setForm((prev) => ({ ...prev, proforma_slug: target.slug }));
      }
      setActiveView(target?.slug ?? slug);
    },
    [activeProformas, activeView, editingId]
  );

  const handleOpenRetrieve = useCallback((refQuery?: string) => {
    setDrawerQuery(refQuery ?? "");
    setDrawerSession((prev) => prev + 1);
    setDrawerOpen(true);
  }, []);

  const handleCloseRetrieve = useCallback(() => {
    setDrawerOpen(false);
  }, []);

  const computedTotal = useMemo(() => {
    let itemsSum = 0;
    for (const item of form.items) {
      if (item.amount && Number.isFinite(item.amount)) {
        itemsSum += item.amount;
      }
    }
    const total =
      itemsSum +
      (form.bus_fare_1_amount || 0) +
      (form.bus_fare_2_amount || 0) +
      (form.other_expenses_amount || 0);
    return Math.round(total * 100) / 100;
  }, [
    form.items,
    form.bus_fare_1_amount,
    form.bus_fare_2_amount,
    form.other_expenses_amount,
  ]);

  const effectiveForm = useMemo<BillFormInput>(
    () => ({
      ...form,
      total_amount: computedTotal,
      total_in_words: amountToIndianWords(computedTotal),
    }),
    [form, computedTotal]
  );

  // Scoped DB subjects configured in admin for the active proforma + shared subjects
  const baseSubjectOptions = useMemo<SubjectOption[]>(() => {
    if (catalogSubjects.length === 0) return [];
    const scoped = catalogSubjects.filter(
      (s) =>
        s.proforma_id === null ||
        s.proforma_id === activeProforma.id ||
        s.proforma_slug === activeProforma.slug
    );
    if (scoped.length === 0) return [];
    return scoped.map((s) => ({
      label: s.subject_name,
      code: s.subject_code,
      defaultClass: s.default_class,
      defaultRate: s.default_rate,
      applyAllClasses: s.apply_all_classes,
      classCount: s.class_ids?.length ?? 0,
    }));
  }, [catalogSubjects, activeProforma.id, activeProforma.slug]);

  const baseSubjectNames = useMemo(
    () => new Set(baseSubjectOptions.map((o) => o.label)),
    [baseSubjectOptions]
  );

  // Primitive key keeps subjectOptions referentially stable when non-subject fields change
  const customSubjectsKey = useMemo(() => {
    const seen = new Set<string>();
    const custom: string[] = [];
    for (const item of form.items) {
      const s = item.subject.trim();
      if (s.length > 0 && !baseSubjectNames.has(s) && !seen.has(s)) {
        seen.add(s);
        custom.push(s);
      }
    }
    return custom.join("\0");
  }, [form.items, baseSubjectNames]);

  const subjectOptions = useMemo<SubjectOption[]>(() => {
    if (!customSubjectsKey) return baseSubjectOptions;
    const extras: SubjectOption[] = customSubjectsKey
      .split("\0")
      .map((label) => ({
        label,
        code: "",
        defaultClass: "",
        defaultRate: null,
      }));
    return [...extras, ...baseSubjectOptions];
  }, [customSubjectsKey, baseSubjectOptions]);

  const classOptions = useMemo<ClassOption[]>(() => {
    if (catalogClasses.length === 0) return [];
    return catalogClasses
      .filter(
        (c) =>
          c.proforma_id === null ||
          c.proforma_id === activeProforma.id ||
          c.proforma_slug === activeProforma.slug
      )
      .map((c) => ({
        label: c.class_name,
        courseName: c.course_name,
        semester: c.semester,
        code: c.code,
      }));
  }, [catalogClasses, activeProforma.id, activeProforma.slug]);

  const updateField = useCallback(
    <K extends keyof BillFormInput>(key: K, value: BillFormInput[K]) => {
      setForm((prev) => {
        const next = { ...prev, [key]: value };
        if (key === "work_from" || key === "work_to") {
          const fromVal = key === "work_from" ? String(value ?? "") : prev.work_from;
          const toVal = key === "work_to" ? String(value ?? "") : prev.work_to;
          if (!fromVal.trim() && !toVal.trim()) {
            next.no_of_days = "";
          } else {
            const days = calculateWorkDays(fromVal, toVal);
            if (days !== null) {
              next.no_of_days = String(days);
            }
          }
        }
        return next;
      });
    },
    []
  );

  const lockedBillType: "practical" | "theory" | null =
    activeProforma.default_bill_type === "practical" ||
    activeProforma.default_bill_type === "theory"
      ? activeProforma.default_bill_type
      : null;

  const toggleBillType = useCallback(
    (target: "practical" | "theory") => {
      if (lockedBillType) {
        setForm((prev) => ({ ...prev, bill_type: lockedBillType }));
        return;
      }
      setForm((prev) => {
        const hasPractical =
          prev.bill_type === "practical" || prev.bill_type === "both";
        const hasTheory =
          prev.bill_type === "theory" || prev.bill_type === "both";

        const nextPractical = target === "practical" ? !hasPractical : hasPractical;
        const nextTheory = target === "theory" ? !hasTheory : hasTheory;

        let nextType: BillType = prev.bill_type;
        if (nextPractical && nextTheory) nextType = "both";
        else if (nextPractical) nextType = "practical";
        else if (nextTheory) nextType = "theory";
        return { ...prev, bill_type: nextType };
      });
    },
    [lockedBillType]
  );

  const updateItem = useCallback(
    (
      index: number,
      patch: Partial<BillItemInput>,
      recalculateAmount = false
    ) => {
      setForm((prev) => {
        const nextItems = prev.items.map((item, idx) => {
          if (idx !== index) return item;
          const updated = { ...item, ...patch };
          if (isBillRowEmpty(updated)) {
            updated.rate = 0;
            updated.amount = null;
          } else {
            if (
              patch.rate === undefined &&
              (updated.rate === null || updated.rate === 0)
            ) {
              updated.rate = activeDefaultRate ?? 0;
            }
            if (
              recalculateAmount ||
              patch.no_of_students !== undefined ||
              patch.rate !== undefined ||
              updated.rate !== item.rate
            ) {
              if (
                updated.no_of_students !== null &&
                updated.rate !== null &&
                Number.isFinite(updated.no_of_students) &&
                Number.isFinite(updated.rate)
              ) {
                updated.amount =
                  Math.round(updated.no_of_students * updated.rate * 100) / 100;
              } else {
                updated.amount = null;
              }
            }
          }
          return updated;
        });
        return { ...prev, items: nextItems };
      });
    },
    [activeDefaultRate]
  );

  const addRow = useCallback(() => {
    setForm((prev) => ({
      ...prev,
      items: [...prev.items, createEmptyItem(prev.items.length + 1)],
    }));
  }, []);

  const removeRow = useCallback((index: number) => {
    setForm((prev) => {
      if (prev.items.length <= 10) return prev;
      const filtered = prev.items
        .filter((_, idx) => idx !== index)
        .map((item, idx) => ({ ...item, serial_no: idx + 1 }));
      return {
        ...prev,
        items: filtered,
      };
    });
  }, []);

  const setRowCount = useCallback((count: number) => {
    const safeCount = Math.max(10, Math.min(50, count));
    setForm((prev) => {
      if (safeCount === prev.items.length) return prev;
      if (safeCount > prev.items.length) {
        const extra = Array.from(
          { length: safeCount - prev.items.length },
          (_, i) => createEmptyItem(prev.items.length + i + 1)
        );
        return { ...prev, items: [...prev.items, ...extra] };
      }
      return {
        ...prev,
        items: prev.items
          .slice(0, safeCount)
          .map((item, idx) => ({ ...item, serial_no: idx + 1 })),
      };
    });
  }, []);

  const handleNewForm = useCallback(() => {
    setForm(
      createInitialForm(
        activeProforma.default_rows,
        activeProforma.default_bill_type,
        activeProforma.slug,
        initialBillDate
      )
    );
    setEditingId(null);
    setReferenceNo(null);
    setJustSavedRef(null);
    setSavedLocally(false);
    setCopiedRef(false);
    setMode("edit");
    toast.info("Cleared form for a new bill.", { title: "New bill" });
  }, [activeProforma, initialBillDate, toast]);

  const handleSaveRefLocally = useCallback(() => {
    const targetRef = referenceNo || justSavedRef;
    if (!targetRef) return;
    saveLocalRef({
      reference_no: targetRef,
      claimant_name: effectiveForm.claimant_name,
      exam_held_in: effectiveForm.exam_held_in,
      total_amount: effectiveForm.total_amount,
      saved_at: new Date().toISOString(),
    });
    setSavedLocally(true);
    toast.success(
      `${targetRef} saved in this browser only. It is not visible to other users or on other systems.`,
      { title: "Saved on this device" }
    );
  }, [
    referenceNo,
    justSavedRef,
    effectiveForm.claimant_name,
    effectiveForm.exam_held_in,
    effectiveForm.total_amount,
    toast,
  ]);

  const copyRefToClipboard = useCallback(
    async (value: string) => {
      try {
        await navigator.clipboard.writeText(value);
        setCopiedRef(true);
        toast.info(`Copied ${value} to clipboard.`, { title: "Copied" });
        setTimeout(() => setCopiedRef(false), 2000);
      } catch {
        toast.warning("Clipboard unavailable in this browser.");
      }
    },
    [toast]
  );

  const handleCopyRef = useCallback(async () => {
    if (!referenceNo) return;
    await copyRefToClipboard(referenceNo);
  }, [referenceNo, copyRefToClipboard]);

  const validateBeforeProceed = useCallback(
    (requireClaimant = false): boolean => {
      const metaErrors = validateBillAmountsAndMeta(effectiveForm, {
        requireClaimant,
      });
      if (metaErrors.length > 0) {
        toast.warning(metaErrors[0], { title: "Check bill details" });
        setMode("edit");
        return false;
      }
      const dateErrors = validateBillDates(effectiveForm);
      if (dateErrors.length > 0) {
        toast.warning(dateErrors[0], { title: "Invalid date" });
        setMode("edit");
        return false;
      }
      return true;
    },
    [effectiveForm, toast]
  );

  const handleSubmit = useCallback(async () => {
    if (!validateBeforeProceed(true)) return;

    setSaving(true);
    try {
      const url = editingId ? `/api/bills/${editingId}` : "/api/bills";
      const method = editingId ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...effectiveForm,
          proforma_slug: activeProforma.slug,
          ...(editingId && referenceNo ? { reference_no: referenceNo } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not save bill.");
      }
      const isFirstSave = !editingId;
      const saved: BillRecord = data.bill;
      statsDirtyRef.current = true;
      setEditingId(saved.id);
      setReferenceNo(saved.reference_no);
      if (isFirstSave) {
        setJustSavedRef(saved.reference_no);
        setSavedLocally(hasLocalSavedRef(saved.reference_no));
      } else if (hasLocalSavedRef(saved.reference_no)) {
        saveLocalRef({
          reference_no: saved.reference_no,
          claimant_name: saved.claimant_name,
          exam_held_in: saved.exam_held_in,
          total_amount: saved.total_amount,
          saved_at: new Date().toISOString(),
        });
      }
      setMode("preview");
      toast.success(
        isFirstSave
          ? `Reference No.: ${saved.reference_no} — Save this reference number! Without it, your bill details cannot be retrieved or edited later.`
          : `Reference no.: ${saved.reference_no}`,
        {
          title: isFirstSave
            ? "Bill saved — keep your Reference No."
            : "Bill updated",
          duration: isFirstSave ? 12000 : 6000,
          action: {
            label: "Copy ref",
            onClick: () => {
              void copyRefToClipboard(saved.reference_no);
            },
          },
        }
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save bill.", {
        title: "Save failed",
      });
    } finally {
      setSaving(false);
    }
  }, [
    activeProforma.slug,
    editingId,
    referenceNo,
    effectiveForm,
    validateBeforeProceed,
    toast,
    copyRefToClipboard,
  ]);

  const handleLoadBill = useCallback(
    async (id: string, duplicate = false) => {
      setLoadingBillId(id);
      try {
        const res = await fetch(`/api/bills/${id}`);
        const data = await res.json();
        if (!res.ok || !data.bill) {
          throw new Error(data.error || "Could not load bill.");
        }
        const bill: BillRecord = data.bill;
        const targetSlug =
          bill.proforma_slug || activeProformas[0]?.slug || "practical-bill";
        if (duplicate) {
          setEditingId(null);
          setReferenceNo(null);
          setJustSavedRef(null);
          setSavedLocally(false);
        } else {
          setEditingId(bill.id);
          setReferenceNo(bill.reference_no);
          setJustSavedRef(null);
          setSavedLocally(hasLocalSavedRef(bill.reference_no));
        }
        setForm({
          proforma_slug: targetSlug,
          bill_type: bill.bill_type,
          examiner_type: bill.examiner_type ?? "",
          basic_pay: bill.basic_pay ?? "",
          pan_no: bill.pan_no ?? "",
          exam_held_in: bill.exam_held_in,
          claimant_name: bill.claimant_name,
          designation: bill.designation,
          payment_address: bill.payment_address,
          institution: bill.institution,
          work_from: bill.work_from,
          work_to: bill.work_to,
          no_of_days: bill.no_of_days,
          bus_fare_1_from: bill.bus_fare_1_from,
          bus_fare_1_to: bill.bus_fare_1_to,
          bus_fare_1_amount: bill.bus_fare_1_amount,
          bus_fare_2_from: bill.bus_fare_2_from,
          bus_fare_2_to: bill.bus_fare_2_to,
          bus_fare_2_amount: bill.bus_fare_2_amount,
          other_expense_1_detail: bill.other_expense_1_detail,
          other_expense_2_detail: bill.other_expense_2_detail,
          other_expense_3_detail: bill.other_expense_3_detail,
          other_expenses_amount: bill.other_expenses_amount,
          total_amount: bill.total_amount,
          total_in_words: bill.total_in_words,
          bill_date: duplicate
            ? initialBillDate || bill.bill_date
            : bill.bill_date || initialBillDate,
          bill_passed_for: duplicate ? "" : bill.bill_passed_for,
          items: (() => {
            const normalized = bill.items.map((item, idx) =>
              isBillRowEmpty(item)
                ? createEmptyItem(idx + 1)
                : { ...item, serial_no: idx + 1 }
            );
            while (normalized.length < 10) {
              normalized.push(createEmptyItem(normalized.length + 1));
            }
            return normalized;
          })(),
        });
        setDrawerOpen(false);
        setActiveView(targetSlug);
        setMode("edit");
        toast.info(
          duplicate
            ? `Duplicated ${bill.reference_no} as a new draft. Update details and click Save bill for a new reference number.`
            : `Loaded ${bill.reference_no} (${bill.claimant_name}).`,
          {
            title: duplicate ? "Bill duplicated" : "Bill loaded",
          }
        );
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not load bill.", {
          title: "Load failed",
        });
      } finally {
        setLoadingBillId(null);
      }
    },
    [activeProformas, initialBillDate, toast]
  );

  const handleDuplicateCurrent = useCallback(() => {
    const sourceRef = referenceNo;
    setEditingId(null);
    setReferenceNo(null);
    setJustSavedRef(null);
    setSavedLocally(false);
    setCopiedRef(false);
    setForm((prev) => ({
      ...prev,
      bill_date: initialBillDate || prev.bill_date,
      bill_passed_for: "",
    }));
    setMode("edit");
    toast.info(
      sourceRef
        ? `Created a new draft copy from ${sourceRef}. Edit details and click Save bill for a new reference number.`
        : "Created a new draft copy with your current details.",
      { title: "Bill duplicated" }
    );
  }, [initialBillDate, referenceNo, toast]);

  const handlePrintPdf = useCallback(() => {
    if (!validateBeforeProceed()) return;
    if (mode !== "preview") {
      flushSync(() => {
        setMode("preview");
      });
    }
    window.print();
  }, [mode, validateBeforeProceed]);

  const isDashboard = activeView === "dashboard";
  const defaultProformaSlug = activeProformas[0]?.slug ?? "practical-bill";

  const filledRowsCount = useMemo(
    () => form.items.filter((item) => !isBillRowEmpty(item)).length,
    [form.items]
  );

  const handleToggleMode = useCallback(() => {
    if (mode === "edit") {
      if (validateBeforeProceed(false)) {
        setMode("preview");
      }
    } else {
      setMode("edit");
    }
  }, [mode, validateBeforeProceed]);

  const isBusy = saving || loadingBillId !== null || statsLoading;
  const busyLabel = saving
    ? editingId
      ? "Updating bill..."
      : "Saving bill..."
    : loadingBillId !== null
      ? "Loading bill..."
      : "Refreshing overview...";

  return (
    <div className="min-h-screen flex flex-col bg-[var(--surface-canvas)] text-[var(--ink)] print:min-h-0 print:bg-white">
      {/* Static Top Identity Rule + Centered Circular Loader */}
      <BrandStripe />
      <CenteredLoader active={isBusy} label={busyLabel} />

      {/* Mobile Top App Bar (Mobile Devices Only) */}
      <MobileTopBar
        isDashboard={isDashboard}
        proformaTitle={activeProforma.name}
        mode={mode}
        referenceNo={referenceNo}
        copiedRef={copiedRef}
        onOpenMenu={() => setMobileMenuOpen(true)}
        onGoDashboard={handleGoDashboard}
        onOpenRetrieve={() => handleOpenRetrieve()}
        onCopyRef={() => void handleCopyRef()}
      />

      {/* Desktop Top Navigation & Action Bar */}
      <header className="no-print hidden md:flex sticky top-0 z-30 bg-[var(--surface-paper)] border-b border-[var(--rule)] px-4 sm:px-6 min-h-14 flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div className="flex flex-wrap items-center gap-3 sm:gap-5">
          <button
            type="button"
            onClick={handleGoDashboard}
            className="flex items-center gap-2.5 text-left cursor-pointer py-2"
          >
            <Image
              src="/punjab-teched-logo.png"
              alt="Punjab TechEd"
              width={28}
              height={28}
              preload
              className="w-7 h-7 object-contain shrink-0"
            />
            <span className="text-sm font-semibold tracking-tight text-[var(--ink)] whitespace-nowrap">
              PSBTE &amp; IT
              <span className="hidden sm:inline font-normal text-[var(--ink-muted)] ml-1.5">
                Bill Proforma
              </span>
            </span>
          </button>

          <nav
            aria-label="Primary"
            className="flex items-center gap-3 sm:gap-4"
          >
            <button
              type="button"
              onClick={handleGoDashboard}
              className={`h-14 -mb-px px-1 text-sm font-medium border-b-2 transition-colors cursor-pointer flex items-center ${
                isDashboard
                  ? "border-[var(--accent)] text-[var(--accent)]"
                  : "border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              Overview
            </button>

            <ProformaSelector
              proformas={activeProformas}
              value={isDashboard ? null : activeProforma.slug}
              onChange={handleOpenProforma}
              onPreload={preloadProforma}
            />
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-2 py-2 sm:py-0">
          {!isDashboard && referenceNo && (
            <div className="h-9 flex items-center gap-1.5 px-2.5 bg-[var(--surface-subtle)] border border-[var(--rule)] rounded-md text-xs">
              <span className="text-[var(--ink-muted)]">Ref</span>
              <span className="font-mono font-medium text-[var(--ink)]">
                {referenceNo}
              </span>
              <button
                type="button"
                onClick={handleCopyRef}
                title="Copy reference number"
                aria-label="Copy reference number"
                className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer p-0.5"
              >
                {copiedRef ? (
                  <Check className="w-3.5 h-3.5 text-[var(--verified)]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
              {savedLocally ? (
                <span
                  title="This reference number is saved in your browser on this system"
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium whitespace-nowrap"
                >
                  <Check className="w-3 h-3" />
                  Saved ref
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleSaveRefLocally}
                  title="Save reference number in this browser for quick lookup later"
                  className="h-6 px-2 text-[11px] font-medium bg-[#0a1a78] text-white hover:bg-[#07135c] rounded inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <BookmarkPlus className="w-3 h-3" />
                  Save Ref
                </button>
              )}
            </div>
          )}

          {!isDashboard && (
            <button
              type="button"
              onClick={handleNewForm}
              className="h-9 px-3 text-sm font-medium text-[var(--ink)] bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md hover:bg-[var(--surface-subtle)] flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <FilePlus2 className="w-4 h-4 text-[var(--ink-muted)]" />
              New
            </button>
          )}

          {!isDashboard && editingId && (
            <button
              type="button"
              onClick={handleDuplicateCurrent}
              title="Duplicate this bill's common details as a new unsaved draft"
              className="h-9 px-3 text-sm font-medium text-[var(--ink)] bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md hover:bg-[var(--surface-subtle)] flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <CopyPlus className="w-4 h-4 text-[var(--ink-muted)]" />
              Duplicate
            </button>
          )}

          <button
            type="button"
            onClick={() => handleOpenRetrieve()}
            onMouseEnter={preloadRetrieve}
            onFocus={preloadRetrieve}
            className="h-9 px-3 text-sm font-medium text-[var(--ink)] bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md hover:bg-[var(--surface-subtle)] flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Search className="w-4 h-4 text-[var(--ink-muted)]" />
            Retrieve
          </button>

          {!isDashboard && (
            <>
              {mode === "edit" ? (
                <button
                  type="button"
                  onClick={() => {
                    if (validateBeforeProceed(false)) {
                      setMode("preview");
                    }
                  }}
                  className="h-9 px-3 text-sm font-medium text-[var(--ink)] bg-[var(--surface-subtle)] border border-[var(--rule-strong)] rounded-md hover:bg-[var(--surface-hover)] flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Eye className="w-4 h-4" />
                  Preview
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setMode("edit")}
                  className="h-9 px-3 text-sm font-medium text-[var(--ink)] bg-[var(--surface-subtle)] border border-[var(--rule-strong)] rounded-md hover:bg-[var(--surface-hover)] flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <PenLine className="w-4 h-4" />
                  Edit
                </button>
              )}

              <button
                type="button"
                onClick={handleSubmit}
                disabled={saving}
                className="h-9 px-3.5 text-sm font-medium text-[var(--accent-ink)] bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] rounded-md disabled:opacity-60 flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                {editingId ? "Update bill" : "Save bill"}
              </button>

              <button
                type="button"
                onClick={handlePrintPdf}
                className="h-9 px-3.5 text-sm font-medium text-white bg-[#166534] hover:bg-[#14532d] rounded-md flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Printer className="w-4 h-4" />
                Print PDF
              </button>
            </>
          )}

          <ThemeToggle size="md" />
        </div>
      </header>

      {/* Main Content */}
      {isDashboard ? (
        <main className="flex-1">
          <DashboardView
            stats={stats}
            proformas={catalogProformas}
            loading={statsLoading}
            statsError={statsError}
            onOpenProforma={handleOpenProforma}
            onOpenRetrieve={handleOpenRetrieve}
            onPreloadProforma={preloadProforma}
            onPreloadRetrieve={preloadRetrieve}
          />
        </main>
      ) : (
        <main className="flex-1 md:py-6 md:px-6 overflow-x-visible md:overflow-x-auto print:p-0 print:overflow-visible print:flex-none">
          {justSavedRef && (
            <div className="no-print px-3.5 pt-3 md:px-0 md:pt-0">
              <div
                role="status"
                className="mx-auto mb-3 md:mb-4 flex flex-col gap-3 rounded-xl md:rounded-lg border border-amber-400/70 bg-amber-50 px-4 py-3 text-amber-950 shadow-sm"
                style={{ width: "210mm", maxWidth: "100%" }}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 text-xs leading-relaxed">
                    <div className="font-semibold text-sm">
                      Bill saved — Save your Reference Number:{" "}
                      <span className="font-mono underline decoration-amber-600/60">
                        {justSavedRef}
                      </span>
                    </div>
                    <p>
                      <strong>
                        Without this reference number, your bill details cannot be
                        retrieved or edited later
                      </strong>{" "}
                      because submitted bills are not published on the portal.
                    </p>
                    <p className="text-amber-900/90">
                      Would you like to save this reference number in{" "}
                      <strong>this browser</strong> for easy selection next time?
                      Details saved locally stay on your system only and are not
                      visible to other users publicly or on any other device.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleSaveRefLocally}
                      disabled={savedLocally}
                      className={`h-8 px-3 text-xs font-medium rounded-md inline-flex items-center gap-1.5 transition-colors ${
                        savedLocally
                          ? "bg-emerald-700 text-white cursor-default"
                          : "bg-[#0a1a78] text-white hover:bg-[#07135c] cursor-pointer"
                      }`}
                    >
                      {savedLocally ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Saved on this device
                        </>
                      ) : (
                        <>
                          <BookmarkPlus className="w-3.5 h-3.5" />
                          Save on this device
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyRefToClipboard(justSavedRef)}
                      className="h-8 px-3 text-xs font-medium bg-amber-900 text-white hover:bg-amber-950 rounded-md inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy Ref No.
                    </button>
                    <button
                      type="button"
                      onClick={() => setJustSavedRef(null)}
                      className="h-8 px-2.5 text-xs font-medium text-amber-900 hover:bg-amber-200/60 rounded-md cursor-pointer transition-colors"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {mode === "edit" && (
            <MobileBillForm
              data={effectiveForm}
              formHeading={activeProforma.form_heading}
              badgeLabel={activeProforma.badge_label}
              defaultRate={activeDefaultRate}
              lockedBillType={lockedBillType}
              examSessionOptions={initialExamSessions}
              subjectOptions={subjectOptions}
              classOptions={classOptions}
              saving={saving}
              editingId={editingId}
              onToggleBillType={toggleBillType}
              onUpdateField={updateField}
              onUpdateItem={updateItem}
              onAddRow={addRow}
              onRemoveRow={removeRow}
              onSetRowCount={setRowCount}
              onPreviewA4={handleToggleMode}
              onSubmit={() => void handleSubmit()}
              onPrintPdf={handlePrintPdf}
            />
          )}

          <div
            className={`print-only-container ${
              mode === "edit"
                ? "max-md:hidden print:block"
                : "px-2.5 pt-3 md:p-0 print:p-0"
            }`}
          >
            <MobilePreviewWrapper
              isMobilePreviewActive={mode === "preview"}
              onBackToEdit={() => setMode("edit")}
            >
              <BillProformaSheet
                data={effectiveForm}
                mode={mode}
                formHeading={activeProforma.form_heading}
                badgeLabel={activeProforma.badge_label}
                defaultRate={activeDefaultRate}
                lockedBillType={lockedBillType}
                examSessionOptions={initialExamSessions}
                subjectOptions={subjectOptions}
                classOptions={classOptions}
                onToggleBillType={toggleBillType}
                onUpdateField={updateField}
                onUpdateItem={updateItem}
                onAddRow={addRow}
                onRemoveRow={removeRow}
                onSetRowCount={setRowCount}
              />
            </MobilePreviewWrapper>
          </div>
        </main>
      )}

      {/* Mobile Bottom Navigation / Action Bar */}
      <MobileBottomBar
        isDashboard={isDashboard}
        mode={mode}
        editingId={editingId}
        referenceNo={referenceNo}
        savedLocally={savedLocally}
        copiedRef={copiedRef}
        saving={saving}
        totalAmount={effectiveForm.total_amount}
        filledRowsCount={filledRowsCount}
        onGoDashboard={handleGoDashboard}
        onOpenNewBill={() => handleOpenProforma(defaultProformaSlug)}
        onOpenRetrieve={() => handleOpenRetrieve()}
        onOpenMenu={() => setMobileMenuOpen(true)}
        onNewForm={handleNewForm}
        onToggleMode={handleToggleMode}
        onSubmit={() => void handleSubmit()}
        onPrintPdf={handlePrintPdf}
        onCopyRef={() => void handleCopyRef()}
        onSaveRefLocally={handleSaveRefLocally}
      />

      {/* Mobile Hamburger Slide-Over App Drawer */}
      <MobileAppDrawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        isDashboard={isDashboard}
        proformas={catalogProformas}
        activeProformaSlug={activeProforma.slug}
        mode={mode}
        editingId={editingId}
        referenceNo={referenceNo}
        savedLocally={savedLocally}
        copiedRef={copiedRef}
        saving={saving}
        onGoDashboard={handleGoDashboard}
        onOpenProforma={handleOpenProforma}
        onOpenRetrieve={() => handleOpenRetrieve()}
        onNewForm={handleNewForm}
        onDuplicateCurrent={handleDuplicateCurrent}
        onToggleMode={handleToggleMode}
        onSubmit={() => void handleSubmit()}
        onPrintPdf={handlePrintPdf}
        onCopyRef={() => void handleCopyRef()}
        onSaveRefLocally={handleSaveRefLocally}
      />

      {drawerOpen && (
        <RetrieveBillDrawer
          key={drawerSession}
          initialRefQuery={drawerQuery}
          loadingBillId={loadingBillId}
          onClose={handleCloseRetrieve}
          onLoadBill={(id) => void handleLoadBill(id, false)}
          onDuplicateBill={(id) => void handleLoadBill(id, true)}
        />
      )}
    </div>
  );
}
