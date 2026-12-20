"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { ClassRecord, ProformaType, SubjectRecord } from "@/lib/types";
import {
  type FieldErrors,
  HAS_LETTER_REGEX,
  MAX_RATE,
  MAX_TWO_DECIMALS_REGEX,
  SUBJECT_CODE_REGEX,
  validateSubjectFields,
} from "@/lib/formValidation";
import { ClassMultiSelect } from "./ClassMultiSelect";
import { useToast } from "./ToastProvider";

type SortColumn =
  | "subject_name"
  | "subject_code"
  | "default_class"
  | "proforma_name"
  | "default_rate"
  | "is_active";

type SortDirection = "asc" | "desc";

const NATURAL_COLLATOR = new Intl.Collator("en", {
  numeric: true,
  sensitivity: "base",
});

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

interface SubjectsManagerProps {
  proformas: ProformaType[];
  subjects: SubjectRecord[];
  classes: ClassRecord[];
  onReload: () => Promise<void>;
  onBusyChange: (busy: boolean) => void;
}

interface SubjectFormState {
  id: string | null;
  proforma_id: string;
  subject_name: string;
  subject_code: string;
  default_class: string;
  apply_all_classes: boolean;
  class_ids: string[];
  default_rate: string;
  is_active: boolean;
  sort_order: string;
}

interface ParsedExcelRow {
  rowNum: number;
  proforma_id: string | null;
  proforma_label: string;
  subject_name: string;
  subject_code: string;
  default_class: string;
  default_rate: number | null;
  is_active: boolean;
  sort_order: number;
  error: string | null;
  isDuplicateInFile: boolean;
}

const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_IMPORT_ROWS = 500;

function emptySubjectForm(defaultProformaId: string): SubjectFormState {
  return {
    id: null,
    proforma_id: defaultProformaId,
    subject_name: "",
    subject_code: "",
    default_class: "",
    apply_all_classes: false,
    class_ids: [],
    default_rate: "",
    is_active: true,
    sort_order: "100",
  };
}

/** Parses RFC-4180 style CSV text safely without external libraries. */
function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

function normalizeHeader(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function detectColumnMap(headerRow: unknown[]): {
  isHeader: boolean;
  nameIdx: number;
  codeIdx: number;
  classIdx: number;
  rateIdx: number;
  proformaIdx: number;
  statusIdx: number;
  orderIdx: number;
} {
  const norm = headerRow.map(normalizeHeader);
  const findCol = (aliases: string[]) =>
    norm.findIndex((h) => aliases.includes(h));

  const nameIdx = findCol([
    "subject",
    "subject name",
    "name",
    "title",
    "paper",
    "paper name",
  ]);
  const codeIdx = findCol(["code", "subject code", "sub code", "paper code"]);
  const classIdx = findCol([
    "class",
    "default class",
    "semester",
    "sem",
    "branch",
    "course",
  ]);
  const rateIdx = findCol([
    "rate",
    "default rate",
    "rate rs",
    "fees",
    "fee",
    "amount",
  ]);
  const proformaIdx = findCol([
    "proforma",
    "proforma slug",
    "proforma name",
    "form",
  ]);
  const statusIdx = findCol(["status", "active", "is active", "state"]);
  const orderIdx = findCol(["order", "sort", "sort order", "sr", "sn"]);

  const matchedCount = [nameIdx, codeIdx, classIdx, rateIdx, proformaIdx].filter(
    (idx) => idx >= 0
  ).length;

  if (matchedCount >= 1 && nameIdx >= 0) {
    return {
      isHeader: true,
      nameIdx,
      codeIdx,
      classIdx,
      rateIdx,
      proformaIdx,
      statusIdx,
      orderIdx,
    };
  }

  // Fallback positional mapping: A=Name, B=Code, C=Class, D=Rate
  return {
    isHeader: false,
    nameIdx: 0,
    codeIdx: 1,
    classIdx: 2,
    rateIdx: 3,
    proformaIdx: -1,
    statusIdx: -1,
    orderIdx: -1,
  };
}

function parseActiveCell(raw: unknown): boolean {
  if (typeof raw === "boolean") return raw;
  const text = String(raw ?? "").trim().toLowerCase();
  if (!text) return true;
  if (["inactive", "no", "false", "0", "disabled", "off"].includes(text)) {
    return false;
  }
  return true;
}

export function SubjectsManager({
  proformas,
  subjects,
  classes,
  onReload,
  onBusyChange,
}: SubjectsManagerProps) {
  const toast = useToast();
  const [proformaFilter, setProformaFilter] = useState<string>("all");
  const [classFilter, setClassFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [codeFilter, setCodeFilter] = useState<"all" | "with" | "missing">("all");
  const [rateFilter, setRateFilter] = useState<"all" | "with" | "missing">("all");
  const [search, setSearch] = useState("");
  const [sortCol, setSortCol] = useState<SortColumn>("subject_name");
  const [sortDir, setSortDir] = useState<SortDirection>("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const selectAllRef = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);

  // Add / Edit Subject Modal state
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [subjectForm, setSubjectForm] = useState<SubjectFormState>(() =>
    emptySubjectForm(proformas[0]?.id ?? "")
  );
  const [formErrors, setFormErrors] = useState<
    FieldErrors<
      "subject_name" | "subject_code" | "default_rate" | "sort_order" | "class_ids"
    >
  >({});
  const [savingForm, setSavingForm] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Upload Excel Modal state
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadDefaultProforma, setUploadDefaultProforma] = useState<string>(
    proformas[0]?.id ?? ""
  );
  const [duplicateMode, setDuplicateMode] = useState<"skip" | "update">("skip");
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsingFile, setParsingFile] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedExcelRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const proformaBySlug = useMemo(() => {
    const map = new Map<string, ProformaType>();
    for (const p of proformas) {
      map.set(p.slug.toLowerCase(), p);
      map.set(p.name.toLowerCase(), p);
    }
    return map;
  }, [proformas]);

  const proformaById = useMemo(() => {
    const map = new Map<string, ProformaType>();
    for (const p of proformas) {
      map.set(p.id, p);
    }
    return map;
  }, [proformas]);

  const classById = useMemo(() => {
    const map = new Map<string, ClassRecord>();
    for (const c of classes) {
      map.set(c.id, c);
    }
    return map;
  }, [classes]);

  const classDisplayBySubjectId = useMemo(() => {
    const map = new Map<
      string,
      { label: string; title: string; sortKey: string; exportValue: string; searchText: string; isAll: boolean; extraCount: number }
    >();
    for (const s of subjects) {
      if (s.apply_all_classes) {
        map.set(s.id, {
          label: "All classes",
          title: "Applies to all current and future classes",
          sortKey: "0 All classes",
          exportValue: "All classes",
          searchText: "all classes",
          isAll: true,
          extraCount: 0,
        });
        continue;
      }
      const mapped = (s.class_ids ?? [])
        .map((cid) => classById.get(cid))
        .filter((c): c is ClassRecord => Boolean(c));
      if (mapped.length > 0) {
        const names = mapped.map((c) => c.class_name);
        const searchText = mapped
          .map((c) => `${c.class_name} ${c.code} ${c.course_name} ${c.semester}`)
          .join(" ")
          .toLowerCase();
        map.set(s.id, {
          label: names[0],
          title: names.join(", "),
          sortKey: names.join(", "),
          exportValue: names.join(", "),
          searchText,
          isAll: false,
          extraCount: Math.max(0, names.length - 1),
        });
        continue;
      }
      const fallback = s.default_class.trim();
      map.set(s.id, {
        label: fallback || "--",
        title: fallback || "",
        sortKey: fallback,
        exportValue: fallback,
        searchText: fallback.toLowerCase(),
        isAll: false,
        extraCount: 0,
      });
    }
    return map;
  }, [subjects, classById]);

  const filteredSubjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = subjects.filter((s) => {
      if (proformaFilter === "shared" && s.proforma_id !== null) return false;
      if (
        proformaFilter !== "all" &&
        proformaFilter !== "shared" &&
        s.proforma_id !== proformaFilter
      ) {
        return false;
      }
      if (classFilter === "mapped-all" && !s.apply_all_classes) return false;
      if (
        classFilter !== "all" &&
        classFilter !== "mapped-all" &&
        !s.apply_all_classes &&
        !(s.class_ids ?? []).includes(classFilter)
      ) {
        return false;
      }
      if (statusFilter === "active" && !s.is_active) return false;
      if (statusFilter === "inactive" && s.is_active) return false;
      if (codeFilter === "with" && !s.subject_code.trim()) return false;
      if (codeFilter === "missing" && s.subject_code.trim()) return false;
      if (rateFilter === "with" && s.default_rate === null) return false;
      if (rateFilter === "missing" && s.default_rate !== null) return false;
      if (!q) return true;
      const clsSearch = classDisplayBySubjectId.get(s.id)?.searchText ?? "";
      return (
        s.subject_name.toLowerCase().includes(q) ||
        s.subject_code.toLowerCase().includes(q) ||
        s.default_class.toLowerCase().includes(q) ||
        clsSearch.includes(q) ||
        (s.proforma_name ?? "shared all").toLowerCase().includes(q)
      );
    });

    const mult = sortDir === "asc" ? 1 : -1;
    return filtered.toSorted((a, b) => {
      if (sortCol === "default_rate") {
        // Keep null/unset rates cleanly at the end in both directions
        if (a.default_rate === null && b.default_rate === null) return 0;
        if (a.default_rate === null) return 1;
        if (b.default_rate === null) return -1;
        return (a.default_rate - b.default_rate) * mult;
      }
      if (sortCol === "is_active") {
        return (Number(b.is_active) - Number(a.is_active)) * mult;
      }
      const valA =
        sortCol === "proforma_name"
          ? a.proforma_name ?? "Shared (all)"
          : sortCol === "default_class"
            ? classDisplayBySubjectId.get(a.id)?.sortKey ?? a.default_class
            : a[sortCol];
      const valB =
        sortCol === "proforma_name"
          ? b.proforma_name ?? "Shared (all)"
          : sortCol === "default_class"
            ? classDisplayBySubjectId.get(b.id)?.sortKey ?? b.default_class
            : b[sortCol];
      if (!valA && valB) return 1;
      if (valA && !valB) return -1;
      return NATURAL_COLLATOR.compare(valA, valB) * mult;
    });
  }, [
    subjects,
    classDisplayBySubjectId,
    proformaFilter,
    classFilter,
    statusFilter,
    codeFilter,
    rateFilter,
    search,
    sortCol,
    sortDir,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredSubjects.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const pagedSubjects = useMemo(
    () => filteredSubjects.slice(startIndex, startIndex + pageSize),
    [filteredSubjects, startIndex, pageSize]
  );

  const hasActiveFilters =
    search.trim() !== "" ||
    proformaFilter !== "all" ||
    classFilter !== "all" ||
    statusFilter !== "all" ||
    codeFilter !== "all" ||
    rateFilter !== "all";

  const clearAllFilters = () => {
    setSearch("");
    setProformaFilter("all");
    setClassFilter("all");
    setStatusFilter("all");
    setCodeFilter("all");
    setRateFilter("all");
    setPage(1);
  };

  const handleSort = (col: SortColumn) => {
    if (sortCol === col) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortCol(col);
      setSortDir("asc");
    }
    setPage(1);
  };

  const pageNumbers = useMemo(() => {
    const pages: (number | "ellipsis")[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
      return pages;
    }
    pages.push(1);
    if (safePage > 3) pages.push("ellipsis");
    const from = Math.max(2, safePage - 1);
    const to = Math.min(totalPages - 1, safePage + 1);
    for (let i = from; i <= to; i++) pages.push(i);
    if (safePage < totalPages - 2) pages.push("ellipsis");
    pages.push(totalPages);
    return pages;
  }, [totalPages, safePage]);

  const activeCount = useMemo(
    () => subjects.reduce((n, s) => n + (s.is_active ? 1 : 0), 0),
    [subjects]
  );

  const validSelectedIds = useMemo(() => {
    const existing = new Set(subjects.map((s) => s.id));
    const next = new Set<string>();
    for (const id of selectedIds) {
      if (existing.has(id)) next.add(id);
    }
    return next;
  }, [selectedIds, subjects]);

  const allPageSelected =
    pagedSubjects.length > 0 &&
    pagedSubjects.every((s) => validSelectedIds.has(s.id));
  const somePageSelected =
    pagedSubjects.some((s) => validSelectedIds.has(s.id)) && !allPageSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = somePageSelected;
    }
  }, [somePageSelected]);

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        for (const s of pagedSubjects) next.delete(s.id);
      } else {
        for (const s of pagedSubjects) next.add(s.id);
      }
      return next;
    });
  };

  const selectAllMatching = () => {
    setSelectedIds(new Set(filteredSubjects.slice(0, 500).map((s) => s.id)));
  };

  const handleBulkDelete = async () => {
    const ids = [...validSelectedIds];
    if (ids.length === 0) return;
    if (
      !window.confirm(
        `Permanently delete ${ids.length} selected ${ids.length === 1 ? "subject" : "subjects"}?`
      )
    ) {
      return;
    }

    setBulkDeleting(true);
    onBusyChange(true);
    try {
      const res = await fetch("/api/admin/subjects", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not delete selected subjects.", {
          title: "Bulk delete failed",
        });
        return;
      }
      setSelectedIds(new Set());
      await onReload();
      setPage(1);
      const count = data.deleted ?? ids.length;
      toast.warning(
        `Deleted ${count} ${count === 1 ? "subject" : "subjects"}.`,
        { title: "Subjects deleted" }
      );
    } catch {
      toast.error("Network error deleting selected subjects.", {
        title: "Network error",
      });
    } finally {
      setBulkDeleting(false);
      onBusyChange(false);
    }
  };

  // Close modals on Escape
  useEffect(() => {
    if (!formModalOpen && !uploadModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (!savingForm && !importing) {
          setFormModalOpen(false);
          setUploadModalOpen(false);
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [formModalOpen, uploadModalOpen, savingForm, importing]);

  useEffect(() => {
    if (formModalOpen) {
      nameInputRef.current?.focus();
    }
  }, [formModalOpen]);

  const openAddModal = () => {
    const fallbackProforma =
      proformaFilter !== "all" && proformaFilter !== "shared"
        ? proformaFilter
        : proformaFilter === "shared"
          ? ""
          : proformas[0]?.id ?? "";
    setSubjectForm(emptySubjectForm(fallbackProforma));
    setFormErrors({});
    setFormModalOpen(true);
  };

  const openEditModal = (s: SubjectRecord) => {
    setSubjectForm({
      id: s.id,
      proforma_id: s.proforma_id ?? "",
      subject_name: s.subject_name,
      subject_code: s.subject_code,
      default_class: s.default_class,
      apply_all_classes: Boolean(s.apply_all_classes),
      class_ids: s.class_ids ?? [],
      default_rate: s.default_rate !== null ? String(s.default_rate) : "",
      is_active: s.is_active,
      sort_order: String(s.sort_order),
    });
    setFormErrors({});
    setFormModalOpen(true);
  };

  const runSubjectValidation = (candidate: SubjectFormState) =>
    validateSubjectFields(
      {
        id: candidate.id,
        proforma_id: candidate.proforma_id || null,
        subject_name: candidate.subject_name,
        subject_code: candidate.subject_code,
        default_rate: candidate.default_rate,
        sort_order: candidate.sort_order,
        apply_all_classes: candidate.apply_all_classes,
        class_ids: candidate.class_ids,
      },
      subjects
    );

  const validateSingleSubjectField = (
    field: "subject_name" | "subject_code" | "default_rate" | "sort_order" | "class_ids"
  ) => {
    const { errors } = runSubjectValidation(subjectForm);
    setFormErrors((prev) => ({ ...prev, [field]: errors[field] }));
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    const { errors, parsedRate, parsedSortOrder } =
      runSubjectValidation(subjectForm);
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      const firstErr = Object.values(errors).find(Boolean);
      toast.warning(firstErr || "Please correct the highlighted subject fields.", {
        title: "Check required fields",
      });
      return;
    }

    setSavingForm(true);
    onBusyChange(true);
    try {
      const isEdit = subjectForm.id !== null;
      const url = isEdit
        ? `/api/admin/subjects/${subjectForm.id}`
        : "/api/admin/subjects";
      const method = isEdit ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          proforma_id: subjectForm.proforma_id || null,
          subject_name: subjectForm.subject_name.trim(),
          subject_code: subjectForm.subject_code.trim(),
          default_class: subjectForm.apply_all_classes
            ? "All classes"
            : subjectForm.default_class.trim(),
          apply_all_classes: subjectForm.apply_all_classes,
          class_ids: subjectForm.apply_all_classes ? [] : subjectForm.class_ids,
          default_rate: parsedRate,
          is_active: subjectForm.is_active,
          sort_order: parsedSortOrder,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not save subject.", {
          title: "Save failed",
        });
        return;
      }
      await onReload();
      setFormModalOpen(false);
      setFormErrors({});
      toast.success(
        isEdit
          ? `Updated "${data.subject.subject_name}".`
          : `Added "${data.subject.subject_name}".`,
        { title: isEdit ? "Subject updated" : "Subject added" }
      );
    } catch {
      toast.error("Network error while saving.", { title: "Network error" });
    } finally {
      setSavingForm(false);
      onBusyChange(false);
    }
  };

  const handleToggleActive = async (s: SubjectRecord) => {
    setTogglingId(s.id);
    onBusyChange(true);
    try {
      const nextActive = !s.is_active;
      const res = await fetch(`/api/admin/subjects/${s.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: nextActive }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not update status.", {
          title: "Update failed",
        });
        return;
      }
      await onReload();
      if (nextActive) {
        toast.success(`"${s.subject_name}" is now active.`, {
          title: "Activated",
        });
      } else {
        toast.warning(
          `"${s.subject_name}" marked inactive (hidden from bill forms).`,
          { title: "Marked inactive" }
        );
      }
    } catch {
      toast.error("Network error updating status.", { title: "Network error" });
    } finally {
      setTogglingId(null);
      onBusyChange(false);
    }
  };

  const handleDelete = async (s: SubjectRecord) => {
    if (!window.confirm(`Permanently delete "${s.subject_name}"?`)) return;
    setDeletingId(s.id);
    onBusyChange(true);
    try {
      const res = await fetch(`/api/admin/subjects/${s.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not delete subject.", {
          title: "Delete failed",
        });
        return;
      }
      await onReload();
      toast.warning(`Deleted "${s.subject_name}".`, {
        title: "Subject deleted",
      });
    } catch {
      toast.error("Network error deleting subject.", { title: "Network error" });
    } finally {
      setDeletingId(null);
      onBusyChange(false);
    }
  };

  const mapRawRowsToPreview = (
    rawRows: unknown[][],
    defaultProformaId: string
  ): ParsedExcelRow[] => {
    if (rawRows.length === 0) return [];

    const colMap = detectColumnMap(rawRows[0]);
    const startIdx = colMap.isHeader ? 1 : 0;
    const dataRows = rawRows.slice(startIdx).filter((r) =>
      r.some((cell) => String(cell ?? "").trim() !== "")
    );

    if (dataRows.length > MAX_IMPORT_ROWS) {
      throw new Error(
        `File contains ${dataRows.length} rows. Maximum allowed per upload is ${MAX_IMPORT_ROWS}.`
      );
    }

    const seenKeys = new Set<string>();
    const seenCodes = new Set<string>();
    const defaultProforma = defaultProformaId
      ? proformaById.get(defaultProformaId) ?? null
      : null;

    return dataRows.map((row, idx) => {
      const rowNum = startIdx + idx + 1;
      const subjectName = String(
        colMap.nameIdx >= 0 ? row[colMap.nameIdx] ?? "" : ""
      ).trim();
      const subjectCode = String(
        colMap.codeIdx >= 0 ? row[colMap.codeIdx] ?? "" : ""
      ).trim();
      const defaultClass = String(
        colMap.classIdx >= 0 ? row[colMap.classIdx] ?? "" : ""
      ).trim();

      let defaultRate: number | null = null;
      let rateError: string | null = null;
      if (colMap.rateIdx >= 0) {
        const rawRate = row[colMap.rateIdx];
        if (rawRate !== null && rawRate !== undefined && String(rawRate).trim() !== "") {
          const normalized = String(rawRate).replace(/,/g, "").trim();
          const parsed = Number(normalized);
          if (!MAX_TWO_DECIMALS_REGEX.test(normalized) || !Number.isFinite(parsed) || parsed < 0 || parsed > MAX_RATE) {
            rateError = "Invalid rate";
          } else {
            defaultRate = Math.round(parsed * 100) / 100;
          }
        }
      }

      let proformaId: string | null = defaultProforma?.id ?? null;
      let proformaLabel = defaultProforma?.name ?? "Shared (all)";
      if (colMap.proformaIdx >= 0) {
        const rawProforma = String(row[colMap.proformaIdx] ?? "").trim();
        if (rawProforma) {
          const lowered = rawProforma.toLowerCase();
          if (lowered === "shared" || lowered === "all") {
            proformaId = null;
            proformaLabel = "Shared (all)";
          } else {
            const matched = proformaBySlug.get(lowered);
            if (matched) {
              proformaId = matched.id;
              proformaLabel = matched.name;
            }
          }
        }
      }

      const isActive =
        colMap.statusIdx >= 0 ? parseActiveCell(row[colMap.statusIdx]) : true;

      const parsedOrder =
        colMap.orderIdx >= 0
          ? Number.parseInt(String(row[colMap.orderIdx] ?? "100"), 10)
          : 100;
      const sortOrder = Number.isFinite(parsedOrder) ? parsedOrder : 100;

      let error: string | null = null;
      if (!subjectName) error = "Missing subject name";
      else if (subjectName.length < 2) error = "Name too short";
      else if (subjectName.length > 180) error = "Name too long (>180)";
      else if (!HAS_LETTER_REGEX.test(subjectName)) error = "Invalid subject name";
      else if (!subjectCode) error = "Missing subject code";
      else if (!SUBJECT_CODE_REGEX.test(subjectCode)) error = "Invalid code format";
      else if (defaultClass.length > 240) error = "Class too long (>240)";
      else if (rateError) error = rateError;

      const dedupeKey = `${proformaId ?? "shared"}::${subjectName.toLowerCase()}::${subjectCode.toLowerCase()}`;
      const codeKey = `${proformaId ?? "shared"}::${subjectCode.toLowerCase()}`;
      const isDuplicateInFile =
        !error && (seenKeys.has(dedupeKey) || seenCodes.has(codeKey));
      if (!error) {
        seenKeys.add(dedupeKey);
        seenCodes.add(codeKey);
      }

      return {
        rowNum,
        proforma_id: proformaId,
        proforma_label: proformaLabel,
        subject_name: subjectName,
        subject_code: subjectCode,
        default_class: defaultClass,
        default_rate: defaultRate,
        is_active: isActive,
        sort_order: sortOrder,
        error,
        isDuplicateInFile,
      };
    });
  };

  const handleFileSelected = async (file: File | null) => {
    if (!file) return;
    setParseError(null);
    setParsedRows([]);

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith(".xlsx") && !lowerName.endsWith(".csv")) {
      setParseError("Upload a valid .xlsx or .csv spreadsheet file.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setParseError("File exceeds 2 MB limit. Split into smaller sheets.");
      return;
    }

    setFileName(file.name);
    setParsingFile(true);
    try {
      let rawRows: unknown[][];
      if (lowerName.endsWith(".csv")) {
        const text = await file.text();
        rawRows = parseCsvRows(text);
      } else {
        const { readSheet } = await import("read-excel-file/browser");
        rawRows = await readSheet(file);
      }

      const mapped = mapRawRowsToPreview(rawRows, uploadDefaultProforma);
      if (mapped.length === 0) {
        setParseError("Spreadsheet has no data rows.");
        return;
      }
      setParsedRows(mapped);
    } catch (err) {
      setParseError(
        err instanceof Error
          ? err.message
          : "Could not read spreadsheet. Ensure it is a valid .xlsx or .csv file."
      );
    } finally {
      setParsingFile(false);
    }
  };

  const handleDownloadTemplate = async () => {
    const { default: writeXlsxFile } = await import("write-excel-file/browser");
    const defaultSlug = proformas[0]?.slug ?? "practical-bill";
    await writeXlsxFile(
      [
        [
          { value: "Subject Name", fontWeight: "bold" },
          { value: "Subject Code", fontWeight: "bold" },
          { value: "Default Class", fontWeight: "bold" },
          { value: "Default Rate", fontWeight: "bold" },
          { value: "Proforma Slug", fontWeight: "bold" },
          { value: "Status", fontWeight: "bold" },
        ],
        [
          { type: String, value: "Database Management System" },
          { type: String, value: "212553" },
          { type: String, value: "4th Sem CSE" },
          { type: Number, value: 45 },
          { type: String, value: defaultSlug },
          { type: String, value: "Active" },
        ],
        [
          { type: String, value: "Computer Networks" },
          { type: String, value: "212554" },
          { type: String, value: "5th Sem CSE" },
          { type: Number, value: 45 },
          { type: String, value: "shared" },
          { type: String, value: "Active" },
        ],
      ],
      {
        sheet: "Subjects",
        columns: [
          { width: 34 },
          { width: 16 },
          { width: 18 },
          { width: 14 },
          { width: 18 },
          { width: 12 },
        ],
      }
    ).toFile("psbte-subjects-template.xlsx");
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const { default: writeXlsxFile } = await import("write-excel-file/browser");
      const header = [
        { value: "Subject Name", fontWeight: "bold" as const },
        { value: "Subject Code", fontWeight: "bold" as const },
        { value: "Default Class", fontWeight: "bold" as const },
        { value: "Default Rate", fontWeight: "bold" as const },
        { value: "Proforma Slug", fontWeight: "bold" as const },
        { value: "Status", fontWeight: "bold" as const },
      ];
      const dataRows = filteredSubjects.map((s) => [
        { type: String, value: s.subject_name },
        { type: String, value: s.subject_code },
        {
          type: String,
          value:
            classDisplayBySubjectId.get(s.id)?.exportValue ?? s.default_class,
        },
        { type: Number, value: s.default_rate ?? 0 },
        { type: String, value: s.proforma_slug ?? "shared" },
        { type: String, value: s.is_active ? "Active" : "Inactive" },
      ]);
      await writeXlsxFile([header, ...dataRows], {
        sheet: "Subjects",
        columns: [
          { width: 36 },
          { width: 16 },
          { width: 18 },
          { width: 14 },
          { width: 18 },
          { width: 12 },
        ],
      }).toFile("psbte-subjects-export.xlsx");
    } finally {
      setExporting(false);
    }
  };

  const previewSummary = useMemo(() => {
    let valid = 0;
    let duplicates = 0;
    let invalid = 0;
    for (const r of parsedRows) {
      if (r.error) invalid += 1;
      else if (r.isDuplicateInFile) duplicates += 1;
      else valid += 1;
    }
    return { valid, duplicates, invalid };
  }, [parsedRows]);

  const handleConfirmImport = async () => {
    const payloadRows = parsedRows
      .filter((r) => !r.error && !r.isDuplicateInFile)
      .map((r) => ({
        proforma_id: r.proforma_id,
        subject_name: r.subject_name,
        subject_code: r.subject_code,
        default_class: r.default_class,
        default_rate: r.default_rate,
        is_active: r.is_active,
        sort_order: r.sort_order,
      }));

    if (payloadRows.length === 0) {
      setParseError("No valid unique rows to import.");
      return;
    }

    setImporting(true);
    onBusyChange(true);
    try {
      const res = await fetch("/api/admin/subjects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bulk_rows: payloadRows,
          duplicate_mode: duplicateMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setParseError(data.error || "Import failed.");
        toast.error(data.error || "Import failed.", { title: "Import failed" });
        return;
      }

      await onReload();
      setUploadModalOpen(false);
      setParsedRows([]);
      setFileName(null);
      setParseError(null);
      toast.success(
        `${data.inserted} added, ${data.updated ?? 0} updated, ${data.skipped} skipped.`,
        { title: "Excel import complete" }
      );
    } catch {
      setParseError("Network error while importing.");
      toast.error("Network error while importing.", { title: "Network error" });
    } finally {
      setImporting(false);
      onBusyChange(false);
    }
  };

  const resetUploadModal = () => {
    setUploadModalOpen(false);
    setParsedRows([]);
    setFileName(null);
    setParseError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const renderSortIcon = (col: SortColumn) => {
    if (sortCol !== col) {
      return <ArrowUpDown className="w-3 h-3 opacity-45 shrink-0" />;
    }
    return sortDir === "asc" ? (
      <ArrowUp className="w-3 h-3 text-[var(--accent)] shrink-0" />
    ) : (
      <ArrowDown className="w-3 h-3 text-[var(--accent)] shrink-0" />
    );
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-lg px-3.5 py-2.5 flex flex-wrap xl:flex-nowrap items-center gap-2">
        <div className="flex flex-1 flex-wrap xl:flex-nowrap items-center gap-1.5 min-w-0">
          <div className="relative flex-1 min-w-[180px] w-full sm:w-auto sm:max-w-[300px]">
            <Search className="w-3.5 h-3.5 text-[var(--ink-subtle)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search subject, code, class"
              aria-label="Search subjects"
              className="h-9 w-full pl-8 pr-2.5 text-xs bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md text-[var(--ink)] placeholder:text-[var(--ink-subtle)]"
            />
          </div>

          <select
            value={proformaFilter}
            onChange={(e) => {
              setProformaFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by proforma"
            className="h-9 w-auto max-w-[136px] px-2 text-xs bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md text-[var(--ink)] shrink-0"
          >
            <option value="all">All proformas</option>
            <option value="shared">Shared (all)</option>
            {proformas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={classFilter}
            onChange={(e) => {
              setClassFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by class mapping"
            className="h-9 w-auto max-w-[128px] px-2 text-xs bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md text-[var(--ink)] shrink-0"
          >
            <option value="all">All classes</option>
            <option value="mapped-all">Mapped to all</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.class_name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as "all" | "active" | "inactive");
              setPage(1);
            }}
            aria-label="Filter by status"
            className="h-9 w-auto max-w-[118px] px-2 text-xs bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md text-[var(--ink)] shrink-0"
          >
            <option value="all">All statuses</option>
            <option value="active">Active only</option>
            <option value="inactive">Inactive only</option>
          </select>

          <select
            value={codeFilter}
            onChange={(e) => {
              setCodeFilter(e.target.value as "all" | "with" | "missing");
              setPage(1);
            }}
            aria-label="Filter by code presence"
            className="h-9 w-auto max-w-[104px] px-2 text-xs bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md text-[var(--ink)] shrink-0"
          >
            <option value="all">All codes</option>
            <option value="with">Has code</option>
            <option value="missing">Missing code</option>
          </select>

          <select
            value={rateFilter}
            onChange={(e) => {
              setRateFilter(e.target.value as "all" | "with" | "missing");
              setPage(1);
            }}
            aria-label="Filter by rate"
            className="h-9 w-auto max-w-[102px] px-2 text-xs bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md text-[var(--ink)] shrink-0"
          >
            <option value="all">All rates</option>
            <option value="with">Rate set</option>
            <option value="missing">No rate</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              title="Clear all filters"
              className="h-9 px-2 text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0 ml-auto xl:pl-2 xl:border-l xl:border-[var(--rule)]">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={exporting || filteredSubjects.length === 0}
            title="Export all matching rows (.xlsx)"
            className="h-9 px-2.5 text-xs font-medium text-[var(--ink)] bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md hover:bg-[var(--surface-subtle)] disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
            Export
          </button>

          <button
            type="button"
            onClick={() => {
              setUploadDefaultProforma(
                proformaFilter !== "all" && proformaFilter !== "shared"
                  ? proformaFilter
                  : proformaFilter === "shared"
                    ? ""
                    : proformas[0]?.id ?? ""
              );
              setParseError(null);
              setParsedRows([]);
              setFileName(null);
              setUploadModalOpen(true);
            }}
            className="h-9 px-2.5 text-xs font-medium text-[var(--ink)] bg-[var(--surface-subtle)] border border-[var(--rule-strong)] rounded-md hover:bg-[var(--surface-hover)] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" />
            Upload Excel
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="h-9 px-3 text-xs font-medium text-[var(--accent-ink)] bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] rounded-md inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            Add subject
          </button>
        </div>
      </div>

      {/* Full-Width Entries Table */}
      <section className="bg-[var(--surface-paper)] border border-[var(--rule)] rounded-lg overflow-hidden">
        <div
          className={`px-5 py-2.5 border-b border-[var(--rule)] flex flex-wrap items-center justify-between gap-2 text-xs transition-colors ${
            validSelectedIds.size > 0
              ? "bg-[var(--accent-soft)]"
              : "bg-[var(--surface-subtle)]"
          }`}
        >
          {validSelectedIds.size > 0 ? (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-semibold text-[var(--accent)] tabular-nums">
                  {validSelectedIds.size} selected
                </span>
                {filteredSubjects.length > validSelectedIds.size && (
                  <button
                    type="button"
                    onClick={selectAllMatching}
                    className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Select all matching ({Math.min(filteredSubjects.length, 500)})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  Clear
                </button>
              </div>
              <button
                type="button"
                onClick={handleBulkDelete}
                disabled={bulkDeleting}
                className="h-7 px-2.5 text-xs font-medium text-[var(--danger)] bg-[var(--surface-paper)] border border-[var(--danger-border)] hover:bg-[var(--danger-soft)] rounded inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {bulkDeleting ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Trash2 className="w-3 h-3" />
                )}
                Delete selected ({validSelectedIds.size})
              </button>
            </>
          ) : (
            <>
              <span className="font-semibold text-[var(--ink)]">
                Subject entries
              </span>
              <span className="text-[var(--ink-muted)] tabular-nums">
                Showing {filteredSubjects.length} of {subjects.length} ({activeCount} active)
              </span>
            </>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--rule)] text-xs font-medium text-[var(--ink-muted)]">
                <th className="pl-5 pr-2 py-2.5 w-10">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    checked={allPageSelected}
                    disabled={pagedSubjects.length === 0}
                    onChange={toggleSelectPage}
                    aria-label="Select all subjects on this page"
                    className="w-3.5 h-3.5 rounded accent-[var(--accent-btn)] cursor-pointer disabled:opacity-40"
                  />
                </th>
                <th
                  className="px-3 py-2.5"
                  aria-sort={
                    sortCol === "subject_name"
                      ? sortDir === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                >
                  <button
                    type="button"
                    onClick={() => handleSort("subject_name")}
                    className="inline-flex items-center gap-1.5 hover:text-[var(--ink)] cursor-pointer"
                  >
                    Subject
                    {renderSortIcon("subject_name")}
                  </button>
                </th>
                <th
                  className="px-4 py-2.5"
                  aria-sort={
                    sortCol === "subject_code"
                      ? sortDir === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                >
                  <button
                    type="button"
                    onClick={() => handleSort("subject_code")}
                    className="inline-flex items-center gap-1.5 hover:text-[var(--ink)] cursor-pointer"
                  >
                    Code
                    {renderSortIcon("subject_code")}
                  </button>
                </th>
                <th
                  className="px-4 py-2.5 hidden md:table-cell"
                  aria-sort={
                    sortCol === "default_class"
                      ? sortDir === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                >
                  <button
                    type="button"
                    onClick={() => handleSort("default_class")}
                    className="inline-flex items-center gap-1.5 hover:text-[var(--ink)] cursor-pointer"
                  >
                    Class
                    {renderSortIcon("default_class")}
                  </button>
                </th>
                <th
                  className="px-4 py-2.5 hidden lg:table-cell"
                  aria-sort={
                    sortCol === "proforma_name"
                      ? sortDir === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                >
                  <button
                    type="button"
                    onClick={() => handleSort("proforma_name")}
                    className="inline-flex items-center gap-1.5 hover:text-[var(--ink)] cursor-pointer"
                  >
                    Proforma
                    {renderSortIcon("proforma_name")}
                  </button>
                </th>
                <th
                  className="px-4 py-2.5 text-right"
                  aria-sort={
                    sortCol === "default_rate"
                      ? sortDir === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                >
                  <button
                    type="button"
                    onClick={() => handleSort("default_rate")}
                    className="inline-flex items-center gap-1.5 hover:text-[var(--ink)] cursor-pointer ml-auto"
                  >
                    Rate (Rs.)
                    {renderSortIcon("default_rate")}
                  </button>
                </th>
                <th
                  className="px-4 py-2.5"
                  aria-sort={
                    sortCol === "is_active"
                      ? sortDir === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                >
                  <button
                    type="button"
                    onClick={() => handleSort("is_active")}
                    className="inline-flex items-center gap-1.5 hover:text-[var(--ink)] cursor-pointer"
                  >
                    Status
                    {renderSortIcon("is_active")}
                  </button>
                </th>
                <th className="px-5 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rule)]">
              {pagedSubjects.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-5 py-12 text-center space-y-2"
                  >
                    <p className="text-sm font-medium text-[var(--ink)]">
                      No subject entries found
                    </p>
                    <p className="text-xs text-[var(--ink-muted)]">
                      {hasActiveFilters
                        ? "Try adjusting or clearing the active filters."
                        : "Add a subject manually or upload an Excel (.xlsx / .csv) file."}
                    </p>
                  </td>
                </tr>
              ) : (
                pagedSubjects.map((s) => {
                  const isSelected = validSelectedIds.has(s.id);
                  return (
                  <tr
                    key={s.id}
                    className={`hover:bg-[var(--surface-subtle)] transition-colors ${
                      isSelected ? "bg-[var(--accent-soft)]" : ""
                    } ${s.is_active ? "" : "opacity-65"}`}
                  >
                    <td className="pl-5 pr-2 py-3 w-10">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectRow(s.id)}
                        aria-label={`Select ${s.subject_name}`}
                        className="w-3.5 h-3.5 rounded accent-[var(--accent-btn)] cursor-pointer"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <span className="font-medium text-[var(--ink)]">
                        {s.subject_name}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[var(--accent)] whitespace-nowrap">
                      {s.subject_code || "--"}
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell text-xs text-[var(--ink-muted)]">
                      {(() => {
                        const display = classDisplayBySubjectId.get(s.id);
                        if (!display) return s.default_class || "--";
                        if (display.isAll) {
                          return (
                            <span
                              title={display.title}
                              className="inline-flex items-center px-2 py-0.5 rounded bg-[var(--accent-soft)] border border-[var(--accent-soft-border)] text-[var(--accent)] text-[11px] font-medium"
                            >
                              All classes
                            </span>
                          );
                        }
                        if (display.extraCount > 0) {
                          return (
                            <span
                              title={display.title}
                              className="inline-flex items-center gap-1 text-[var(--ink)]"
                            >
                              <span>{display.label}</span>
                              <span className="px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] border border-[var(--rule)] text-[10px] font-medium text-[var(--ink-muted)] tabular-nums">
                                +{display.extraCount}
                              </span>
                            </span>
                          );
                        }
                        return <span title={display.title || undefined}>{display.label}</span>;
                      })()}
                    </td>
                    <td className="px-4 py-3 hidden lg:table-cell text-xs text-[var(--ink-muted)]">
                      {s.proforma_name ?? "Shared (all)"}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-xs text-[var(--ink)] whitespace-nowrap">
                      {s.default_rate !== null
                        ? s.default_rate.toFixed(2)
                        : "--"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium border ${
                          s.is_active
                            ? "bg-[var(--verified-soft)] text-[var(--verified)] border-[var(--verified-border)]"
                            : "bg-[var(--surface-subtle)] text-[var(--ink-muted)] border-[var(--rule)]"
                        }`}
                      >
                        {s.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(s)}
                          className="h-7 px-2 text-xs font-medium text-[var(--ink)] bg-[var(--surface-paper)] border border-[var(--rule)] rounded hover:bg-[var(--surface-hover)] inline-flex items-center gap-1 cursor-pointer"
                          title="Edit entry"
                        >
                          <Pencil className="w-3 h-3" />
                          <span className="hidden sm:inline">Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(s)}
                          disabled={togglingId === s.id}
                          className="h-7 px-2 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] bg-[var(--surface-paper)] border border-[var(--rule)] rounded hover:bg-[var(--surface-hover)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          title={
                            s.is_active
                              ? "Set entry inactive"
                              : "Activate entry"
                          }
                        >
                          {togglingId === s.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : s.is_active ? (
                            <EyeOff className="w-3 h-3" />
                          ) : (
                            <Eye className="w-3 h-3" />
                          )}
                          <span className="hidden sm:inline">
                            {s.is_active ? "Inactive" : "Activate"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(s)}
                          disabled={deletingId === s.id}
                          className="h-7 w-7 inline-flex items-center justify-center text-[var(--ink-subtle)] hover:text-[var(--danger)] border border-transparent hover:border-[var(--danger-border)] hover:bg-[var(--danger-soft)] rounded cursor-pointer disabled:opacity-50"
                          title="Delete entry"
                          aria-label={`Delete ${s.subject_name}`}
                        >
                          {deletingId === s.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-5 py-3 border-t border-[var(--rule)] bg-[var(--surface-subtle)] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-[var(--ink-muted)]">
            <span className="tabular-nums">
              {filteredSubjects.length === 0
                ? "0 entries"
                : `Showing ${startIndex + 1}–${Math.min(
                    startIndex + pageSize,
                    filteredSubjects.length
                  )} of ${filteredSubjects.length}`}
            </span>
            <label className="inline-flex items-center gap-1.5">
              <span>Rows</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Rows per page"
                className="h-7 px-1.5 bg-[var(--surface-paper)] border border-[var(--rule)] rounded text-[var(--ink)] tabular-nums"
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <nav
            aria-label="Table pagination"
            className="inline-flex items-center gap-1"
          >
            <button
              type="button"
              onClick={() => setPage(1)}
              disabled={safePage <= 1}
              aria-label="First page"
              className="h-7 w-7 inline-flex items-center justify-center rounded border border-[var(--rule)] bg-[var(--surface-paper)] text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronsLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              aria-label="Previous page"
              className="h-7 w-7 inline-flex items-center justify-center rounded border border-[var(--rule)] bg-[var(--surface-paper)] text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            {pageNumbers.map((num, idx) =>
              num === "ellipsis" ? (
                <span
                  key={`ellipsis-${idx}`}
                  className="px-1.5 text-[var(--ink-subtle)] select-none"
                >
                  ...
                </span>
              ) : (
                <button
                  key={num}
                  type="button"
                  onClick={() => setPage(num)}
                  aria-current={num === safePage ? "page" : undefined}
                  className={`h-7 min-w-7 px-2 rounded border text-xs font-medium tabular-nums cursor-pointer transition-colors ${
                    num === safePage
                      ? "bg-[var(--accent-btn)] border-[var(--accent-btn)] text-[var(--accent-ink)]"
                      : "bg-[var(--surface-paper)] border-[var(--rule)] text-[var(--ink)] hover:bg-[var(--surface-hover)]"
                  }`}
                >
                  {num}
                </button>
              )
            )}

            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              aria-label="Next page"
              className="h-7 w-7 inline-flex items-center justify-center rounded border border-[var(--rule)] bg-[var(--surface-paper)] text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPage(totalPages)}
              disabled={safePage >= totalPages}
              aria-label="Last page"
              className="h-7 w-7 inline-flex items-center justify-center rounded border border-[var(--rule)] bg-[var(--surface-paper)] text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronsRight className="w-3.5 h-3.5" />
            </button>
          </nav>
        </div>
      </section>

      {/* Add / Edit Subject Modal */}
      {formModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="subject-modal-title"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !savingForm) {
              setFormModalOpen(false);
            }
          }}
        >
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-[var(--surface-paper)] border border-[var(--rule)] rounded-lg shadow-xl">
            <div className="px-5 py-3.5 border-b border-[var(--rule)] bg-[var(--surface-subtle)] rounded-t-lg flex items-center justify-between">
              <h3
                id="subject-modal-title"
                className="text-sm font-semibold text-[var(--ink)]"
              >
                {subjectForm.id ? "Edit subject details" : "Add new subject"}
              </h3>
              <button
                type="button"
                onClick={() => setFormModalOpen(false)}
                aria-label="Close modal"
                className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSubject} noValidate className="p-5 space-y-3.5 text-sm">
              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                  Proforma
                </label>
                <select
                  value={subjectForm.proforma_id}
                  onChange={(e) =>
                    setSubjectForm((prev) => ({
                      ...prev,
                      proforma_id: e.target.value,
                    }))
                  }
                  className="w-full h-9 px-2.5 bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md text-xs"
                >
                  <option value="">Shared across all proformas</option>
                  {proformas.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                  Subject name{" "}
                  <span className="text-[var(--danger)]" aria-hidden="true">*</span>
                </label>
                <input
                  ref={nameInputRef}
                  type="text"
                  required
                  aria-invalid={Boolean(formErrors.subject_name)}
                  value={subjectForm.subject_name}
                  onBlur={() => validateSingleSubjectField("subject_name")}
                  onChange={(e) => {
                    setSubjectForm((prev) => ({
                      ...prev,
                      subject_name: e.target.value,
                    }));
                    if (formErrors.subject_name) {
                      setFormErrors((prev) => ({
                        ...prev,
                        subject_name: undefined,
                      }));
                    }
                  }}
                  placeholder="Database Management System"
                  className={`w-full h-9 px-3 bg-[var(--surface-paper)] border rounded-md ${
                    formErrors.subject_name
                      ? "border-[var(--danger)]"
                      : "border-[var(--rule)]"
                  }`}
                />
                {formErrors.subject_name && (
                  <p className="mt-1 text-[11px] text-[var(--danger)]">
                    {formErrors.subject_name}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                    Subject code{" "}
                    <span className="text-[var(--danger)]" aria-hidden="true">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    aria-invalid={Boolean(formErrors.subject_code)}
                    value={subjectForm.subject_code}
                    onBlur={() => validateSingleSubjectField("subject_code")}
                    onChange={(e) => {
                      setSubjectForm((prev) => ({
                        ...prev,
                        subject_code: e.target.value,
                      }));
                      if (formErrors.subject_code) {
                        setFormErrors((prev) => ({
                          ...prev,
                          subject_code: undefined,
                        }));
                      }
                    }}
                    placeholder="212553"
                    className={`w-full h-9 px-3 bg-[var(--surface-paper)] border rounded-md font-mono text-xs ${
                      formErrors.subject_code
                        ? "border-[var(--danger)]"
                        : "border-[var(--rule)]"
                    }`}
                  />
                  {formErrors.subject_code && (
                    <p className="mt-1 text-[11px] text-[var(--danger)]">
                      {formErrors.subject_code}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                    Default rate (Rs.)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    aria-invalid={Boolean(formErrors.default_rate)}
                    value={subjectForm.default_rate}
                    onBlur={() => validateSingleSubjectField("default_rate")}
                    onChange={(e) => {
                      setSubjectForm((prev) => ({
                        ...prev,
                        default_rate: e.target.value,
                      }));
                      if (formErrors.default_rate) {
                        setFormErrors((prev) => ({
                          ...prev,
                          default_rate: undefined,
                        }));
                      }
                    }}
                    placeholder="Optional"
                    className={`w-full h-9 px-3 bg-[var(--surface-paper)] border rounded-md tabular-nums ${
                      formErrors.default_rate
                        ? "border-[var(--danger)]"
                        : "border-[var(--rule)]"
                    }`}
                  />
                  {formErrors.default_rate && (
                    <p className="mt-1 text-[11px] text-[var(--danger)]">
                      {formErrors.default_rate}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                    Mapped classes{" "}
                    <span className="text-[var(--danger)]" aria-hidden="true">*</span>
                  </label>
                  <ClassMultiSelect
                    classes={classes}
                    selectedIds={subjectForm.class_ids}
                    applyAll={subjectForm.apply_all_classes}
                    onChange={({ classIds, applyAll }) => {
                      setSubjectForm((prev) => ({
                        ...prev,
                        apply_all_classes: applyAll,
                        class_ids: classIds,
                        default_class: applyAll ? "All classes" : "",
                      }));
                      if (formErrors.class_ids) {
                        setFormErrors((prev) => ({
                          ...prev,
                          class_ids: undefined,
                        }));
                      }
                    }}
                  />
                  {formErrors.class_ids && (
                    <p className="mt-1 text-[11px] text-[var(--danger)]">
                      {formErrors.class_ids}
                    </p>
                  )}
                  {!subjectForm.apply_all_classes &&
                    subjectForm.class_ids.length === 0 &&
                    subjectForm.default_class.trim() !== "" && (
                      <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
                        Current text value: {subjectForm.default_class}
                      </p>
                    )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                    Sort order
                  </label>
                  <input
                    type="number"
                    aria-invalid={Boolean(formErrors.sort_order)}
                    value={subjectForm.sort_order}
                    onBlur={() => validateSingleSubjectField("sort_order")}
                    onChange={(e) => {
                      setSubjectForm((prev) => ({
                        ...prev,
                        sort_order: e.target.value,
                      }));
                      if (formErrors.sort_order) {
                        setFormErrors((prev) => ({
                          ...prev,
                          sort_order: undefined,
                        }));
                      }
                    }}
                    className={`w-full h-9 px-3 bg-[var(--surface-paper)] border rounded-md tabular-nums ${
                      formErrors.sort_order
                        ? "border-[var(--danger)]"
                        : "border-[var(--rule)]"
                    }`}
                  />
                  {formErrors.sort_order && (
                    <p className="mt-1 text-[10px] text-[var(--danger)]">
                      {formErrors.sort_order}
                    </p>
                  )}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--ink-muted)] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={subjectForm.is_active}
                  onChange={(e) =>
                    setSubjectForm((prev) => ({
                      ...prev,
                      is_active: e.target.checked,
                    }))
                  }
                  className="accent-[var(--accent-btn)]"
                />
                Active (visible in bill form subject dropdown)
              </label>

              <div className="pt-3 border-t border-[var(--rule)] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFormModalOpen(false)}
                  disabled={savingForm}
                  className="h-9 px-3.5 text-xs font-medium text-[var(--ink)] bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="h-9 px-4 text-xs font-medium text-[var(--accent-ink)] bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] rounded-md disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {savingForm && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {subjectForm.id ? "Save changes" : "Add subject"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Upload Excel Modal */}
      {uploadModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-modal-title"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !importing) {
              resetUploadModal();
            }
          }}
        >
          <div className="w-full max-w-3xl max-h-[90vh] bg-[var(--surface-paper)] border border-[var(--rule)] rounded-lg shadow-xl flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--rule)] bg-[var(--surface-subtle)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-[var(--accent)]" />
                <h3
                  id="upload-modal-title"
                  className="text-sm font-semibold text-[var(--ink)]"
                >
                  Upload subjects from Excel
                </h3>
              </div>
              <button
                type="button"
                onClick={resetUploadModal}
                aria-label="Close upload modal"
                className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                    Default proforma (if not specified in sheet)
                  </label>
                  <select
                    value={uploadDefaultProforma}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setUploadDefaultProforma(nextId);
                      if (parsedRows.length > 0 && fileInputRef.current?.files?.[0]) {
                        void handleFileSelected(fileInputRef.current.files[0]);
                      }
                    }}
                    className="w-full h-9 px-2.5 bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md text-xs"
                  >
                    <option value="">Shared across all proformas</option>
                    {proformas.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                    Duplicate handling
                  </label>
                  <select
                    value={duplicateMode}
                    onChange={(e) =>
                      setDuplicateMode(e.target.value as "skip" | "update")
                    }
                    className="w-full h-9 px-2.5 bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md text-xs"
                  >
                    <option value="skip">Skip existing duplicates</option>
                    <option value="update">
                      Update existing class, rate &amp; status
                    </option>
                  </select>
                </div>
              </div>

              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const dropped = e.dataTransfer.files?.[0] ?? null;
                  void handleFileSelected(dropped);
                }}
                className={`border border-dashed rounded-lg p-6 text-center transition-colors ${
                  isDragging
                    ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                    : "border-[var(--rule-strong)] bg-[var(--surface-subtle)]"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.csv"
                  onChange={(e) =>
                    void handleFileSelected(e.target.files?.[0] ?? null)
                  }
                  className="sr-only"
                  id="excel-file-input"
                />
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[var(--ink)]">
                    {parsingFile
                      ? "Reading spreadsheet..."
                      : fileName
                        ? `Selected: ${fileName}`
                        : "Drag and drop an .xlsx or .csv file here"}
                  </p>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    Columns auto-detected: Subject Name, Subject Code, Default
                    Class (use &ldquo;All&rdquo; or &ldquo;All classes&rdquo; to map to all), Default Rate, Proforma Slug, Status (max 500 rows, 2 MB).
                  </p>
                  <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                    <label
                      htmlFor="excel-file-input"
                      className="h-8 px-3 text-xs font-medium text-[var(--accent-ink)] bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] rounded-md inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Choose file
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleDownloadTemplate()}
                      className="h-8 px-3 text-xs font-medium text-[var(--ink)] bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md hover:bg-[var(--surface-hover)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download template (.xlsx)
                    </button>
                  </div>
                </div>
              </div>

              {parseError && (
                <div
                  role="alert"
                  className="px-3 py-2 rounded-md border border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger)] text-xs"
                >
                  {parseError}
                </div>
              )}

              {parsedRows.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[var(--ink)]">
                      Preview ({parsedRows.length} rows)
                    </span>
                    <span className="text-[var(--ink-muted)] tabular-nums">
                      {previewSummary.valid} valid, {previewSummary.duplicates}{" "}
                      duplicate in file, {previewSummary.invalid} invalid
                    </span>
                  </div>

                  <div className="border border-[var(--rule)] rounded-md overflow-hidden max-h-64 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-[var(--surface-subtle)] border-b border-[var(--rule)] text-[var(--ink-muted)] font-medium">
                        <tr>
                          <th className="px-3 py-2">#</th>
                          <th className="px-3 py-2">Subject</th>
                          <th className="px-3 py-2">Code</th>
                          <th className="px-3 py-2">Class</th>
                          <th className="px-3 py-2 text-right">Rate</th>
                          <th className="px-3 py-2">Proforma</th>
                          <th className="px-3 py-2">Check</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--rule)]">
                        {parsedRows.map((r) => (
                          <tr
                            key={r.rowNum}
                            className={r.error ? "bg-[var(--danger-soft)]" : ""}
                          >
                            <td className="px-3 py-1.5 tabular-nums text-[var(--ink-muted)]">
                              {r.rowNum}
                            </td>
                            <td className="px-3 py-1.5 font-medium text-[var(--ink)]">
                              {r.subject_name || "--"}
                            </td>
                            <td className="px-3 py-1.5 font-mono text-[var(--accent)]">
                              {r.subject_code || "--"}
                            </td>
                            <td className="px-3 py-1.5 text-[var(--ink-muted)]">
                              {r.default_class || "--"}
                            </td>
                            <td className="px-3 py-1.5 text-right tabular-nums">
                              {r.default_rate !== null
                                ? r.default_rate.toFixed(2)
                                : "--"}
                            </td>
                            <td className="px-3 py-1.5 text-[var(--ink-muted)]">
                              {r.proforma_label}
                            </td>
                            <td className="px-3 py-1.5 whitespace-nowrap">
                              {r.error ? (
                                <span className="text-[var(--danger)] font-medium">
                                  {r.error}
                                </span>
                              ) : r.isDuplicateInFile ? (
                                <span className="text-[var(--ink-muted)]">
                                  Duplicate (skip)
                                </span>
                              ) : (
                                <span className="text-[var(--verified)] font-medium">
                                  Ready
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-[var(--rule)] bg-[var(--surface-subtle)] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={resetUploadModal}
                disabled={importing}
                className="h-9 px-3.5 text-xs font-medium text-[var(--ink)] bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={importing || previewSummary.valid === 0}
                className="h-9 px-4 text-xs font-medium text-[var(--accent-ink)] bg-[var(--accent-btn)] hover:bg-[var(--accent-hover)] rounded-md disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {importing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Import {previewSummary.valid} subjects
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
