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
import type { ClassRecord, ProformaType } from "@/lib/types";
import { generateClassCode } from "@/lib/classCode";
import {
  CLASS_CODE_REGEX,
  type FieldErrors,
  HAS_LETTER_REGEX,
  validateClassFields,
} from "@/lib/formValidation";
import { useToast } from "./ToastProvider";

interface ClassesManagerProps {
  proformas: ProformaType[];
  classes: ClassRecord[];
  onReload: () => Promise<void>;
  onBusyChange: (busy: boolean) => void;
}

type SortColumn =
  | "class_name"
  | "course_name"
  | "semester"
  | "code"
  | "proforma_name"
  | "is_active";

type SortDirection = "asc" | "desc";

const NATURAL_COLLATOR = new Intl.Collator("en", {
  numeric: true,
  sensitivity: "base",
});

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_IMPORT_ROWS = 500;

interface ClassFormState {
  id: string | null;
  proforma_id: string;
  class_name: string;
  course_name: string;
  semester: string;
  code: string;
  is_active: boolean;
  sort_order: string;
}

interface ParsedClassRow {
  rowNum: number;
  proforma_id: string | null;
  proforma_label: string;
  class_name: string;
  course_name: string;
  semester: string;
  code: string;
  is_active: boolean;
  sort_order: number;
  error: string | null;
  isDuplicateInFile: boolean;
}

function emptyClassForm(defaultProformaId: string): ClassFormState {
  return {
    id: null,
    proforma_id: defaultProformaId,
    class_name: "",
    course_name: "",
    semester: "",
    code: "",
    is_active: true,
    sort_order: "100",
  };
}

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

function detectColumnMap(headerRow: unknown[]) {
  const norm = headerRow.map(normalizeHeader);
  const findCol = (aliases: string[]) => norm.findIndex((h) => aliases.includes(h));

  const nameIdx = findCol([
    "class",
    "class name",
    "display name",
    "class sem",
    "label",
    "name",
  ]);
  const courseIdx = findCol([
    "course",
    "course name",
    "branch",
    "trade",
    "department",
    "program",
    "programme",
  ]);
  const semIdx = findCol(["semester", "sem", "year", "term"]);
  const codeIdx = findCol(["code", "course code", "class code", "branch code"]);
  const proformaIdx = findCol(["proforma", "proforma slug", "proforma name", "form"]);
  const statusIdx = findCol(["status", "active", "is active", "state"]);
  const orderIdx = findCol(["order", "sort", "sort order", "sr", "sn"]);

  const matchedCount = [nameIdx, courseIdx, semIdx, codeIdx, proformaIdx].filter(
    (idx) => idx >= 0
  ).length;

  if (matchedCount >= 1 && nameIdx >= 0) {
    return {
      isHeader: true,
      nameIdx,
      courseIdx,
      semIdx,
      codeIdx,
      proformaIdx,
      statusIdx,
      orderIdx,
    };
  }

  // Fallback positional: A=Class, B=Course, C=Semester, D=Code
  return {
    isHeader: false,
    nameIdx: 0,
    courseIdx: 1,
    semIdx: 2,
    codeIdx: 3,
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

export function ClassesManager({
  proformas,
  classes,
  onReload,
  onBusyChange,
}: ClassesManagerProps) {
  const toast = useToast();
  const [proformaFilter, setProformaFilter] = useState<string>("all");
  const [courseFilter, setCourseFilter] = useState<string>("all");
  const [semesterFilter, setSemesterFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [search, setSearch] = useState("");
  const [sortCol, setSortCol] = useState<SortColumn>("class_name");
  const [sortDir, setSortDir] = useState<SortDirection>("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const selectAllRef = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);

  // Add / Edit Modal state
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [classForm, setClassForm] = useState<ClassFormState>(() =>
    emptyClassForm("")
  );
  const [codeManuallyEdited, setCodeManuallyEdited] = useState(false);
  const [formErrors, setFormErrors] = useState<
    FieldErrors<"class_name" | "course_name" | "semester" | "code" | "sort_order">
  >({});
  const [savingForm, setSavingForm] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  // Upload Excel Modal state
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadDefaultProforma, setUploadDefaultProforma] = useState<string>("");
  const [duplicateMode, setDuplicateMode] = useState<"skip" | "update">("skip");
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsingFile, setParsingFile] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedClassRow[]>([]);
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

  const courseOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of classes) {
      if (c.course_name.trim()) set.add(c.course_name.trim());
    }
    return [...set].toSorted((a, b) => NATURAL_COLLATOR.compare(a, b));
  }, [classes]);

  const semesterOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of classes) {
      if (c.semester.trim()) set.add(c.semester.trim());
    }
    return [...set].toSorted((a, b) => NATURAL_COLLATOR.compare(a, b));
  }, [classes]);

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = classes.filter((c) => {
      if (proformaFilter === "shared" && c.proforma_id !== null) return false;
      if (
        proformaFilter !== "all" &&
        proformaFilter !== "shared" &&
        c.proforma_id !== proformaFilter
      ) {
        return false;
      }
      if (courseFilter !== "all" && c.course_name.trim() !== courseFilter) {
        return false;
      }
      if (semesterFilter !== "all" && c.semester.trim() !== semesterFilter) {
        return false;
      }
      if (statusFilter === "active" && !c.is_active) return false;
      if (statusFilter === "inactive" && c.is_active) return false;
      if (!q) return true;
      return (
        c.class_name.toLowerCase().includes(q) ||
        c.course_name.toLowerCase().includes(q) ||
        c.semester.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        (c.proforma_name ?? "shared all").toLowerCase().includes(q)
      );
    });

    const mult = sortDir === "asc" ? 1 : -1;
    return filtered.toSorted((a, b) => {
      if (sortCol === "is_active") {
        return (Number(b.is_active) - Number(a.is_active)) * mult;
      }
      const valA =
        sortCol === "proforma_name"
          ? a.proforma_name ?? "Shared (all)"
          : a[sortCol];
      const valB =
        sortCol === "proforma_name"
          ? b.proforma_name ?? "Shared (all)"
          : b[sortCol];
      if (!valA && valB) return 1;
      if (valA && !valB) return -1;
      return NATURAL_COLLATOR.compare(valA, valB) * mult;
    });
  }, [
    classes,
    proformaFilter,
    courseFilter,
    semesterFilter,
    statusFilter,
    search,
    sortCol,
    sortDir,
  ]);

  const activeCount = useMemo(
    () => classes.reduce((n, c) => n + (c.is_active ? 1 : 0), 0),
    [classes]
  );

  const totalPages = Math.max(1, Math.ceil(filteredClasses.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const pagedClasses = useMemo(
    () => filteredClasses.slice(startIndex, startIndex + pageSize),
    [filteredClasses, startIndex, pageSize]
  );

  const validSelectedIds = useMemo(() => {
    const existing = new Set(classes.map((c) => c.id));
    const next = new Set<string>();
    for (const id of selectedIds) {
      if (existing.has(id)) next.add(id);
    }
    return next;
  }, [selectedIds, classes]);

  const allPageSelected =
    pagedClasses.length > 0 &&
    pagedClasses.every((c) => validSelectedIds.has(c.id));
  const somePageSelected =
    pagedClasses.some((c) => validSelectedIds.has(c.id)) && !allPageSelected;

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
        for (const c of pagedClasses) next.delete(c.id);
      } else {
        for (const c of pagedClasses) next.add(c.id);
      }
      return next;
    });
  };

  const selectAllMatching = () => {
    setSelectedIds(new Set(filteredClasses.slice(0, 500).map((c) => c.id)));
  };

  const handleBulkDelete = async () => {
    const ids = [...validSelectedIds];
    if (ids.length === 0) return;
    if (
      !window.confirm(
        `Permanently delete ${ids.length} selected ${ids.length === 1 ? "class" : "classes"}?`
      )
    ) {
      return;
    }

    setBulkDeleting(true);
    onBusyChange(true);
    try {
      const res = await fetch("/api/admin/classes", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not delete selected classes.", {
          title: "Bulk delete failed",
        });
        return;
      }
      setSelectedIds(new Set());
      await onReload();
      setPage(1);
      const count = data.deleted ?? ids.length;
      toast.warning(
        `Deleted ${count} ${count === 1 ? "class" : "classes"}.`,
        { title: "Classes deleted" }
      );
    } catch {
      toast.error("Network error deleting selected classes.", {
        title: "Network error",
      });
    } finally {
      setBulkDeleting(false);
      onBusyChange(false);
    }
  };

  const hasActiveFilters =
    search.trim() !== "" ||
    proformaFilter !== "all" ||
    courseFilter !== "all" ||
    semesterFilter !== "all" ||
    statusFilter !== "all";

  const clearAllFilters = () => {
    setSearch("");
    setProformaFilter("all");
    setCourseFilter("all");
    setSemesterFilter("all");
    setStatusFilter("all");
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

  useEffect(() => {
    if (!formModalOpen && !uploadModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !savingForm && !importing) {
        setFormModalOpen(false);
        setUploadModalOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [formModalOpen, uploadModalOpen, savingForm, importing]);

  useEffect(() => {
    if (formModalOpen) nameInputRef.current?.focus();
  }, [formModalOpen]);

  const openAddModal = () => {
    const fallbackProforma =
      proformaFilter !== "all" && proformaFilter !== "shared"
        ? proformaFilter
        : "";
    setClassForm(emptyClassForm(fallbackProforma));
    setCodeManuallyEdited(false);
    setFormErrors({});
    setFormModalOpen(true);
  };

  const openEditModal = (c: ClassRecord) => {
    setClassForm({
      id: c.id,
      proforma_id: c.proforma_id ?? "",
      class_name: c.class_name,
      course_name: c.course_name,
      semester: c.semester,
      code: c.code,
      is_active: c.is_active,
      sort_order: String(c.sort_order),
    });
    setCodeManuallyEdited(Boolean(c.code.trim()));
    setFormErrors({});
    setFormModalOpen(true);
  };

  const runClassValidation = (candidate: ClassFormState) =>
    validateClassFields(
      {
        id: candidate.id,
        proforma_id: candidate.proforma_id || null,
        class_name: candidate.class_name,
        course_name: candidate.course_name,
        semester: candidate.semester,
        code: candidate.code,
        sort_order: candidate.sort_order,
      },
      classes
    );

  const validateSingleClassField = (
    field: "class_name" | "course_name" | "semester" | "code" | "sort_order"
  ) => {
    const { errors } = runClassValidation(classForm);
    setFormErrors((prev) => ({ ...prev, [field]: errors[field] }));
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const { errors, parsedSortOrder } = runClassValidation(classForm);
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      const firstErr = Object.values(errors).find(Boolean);
      toast.warning(firstErr || "Please correct the highlighted class fields.", {
        title: "Check required fields",
      });
      return;
    }

    setSavingForm(true);
    onBusyChange(true);
    try {
      const isEdit = classForm.id !== null;
      const url = isEdit
        ? `/api/admin/classes/${classForm.id}`
        : "/api/admin/classes";
      const method = isEdit ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          proforma_id: classForm.proforma_id || null,
          class_name: classForm.class_name.trim(),
          course_name: classForm.course_name.trim(),
          semester: classForm.semester.trim(),
          code: classForm.code.trim().toUpperCase(),
          is_active: classForm.is_active,
          sort_order: parsedSortOrder,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not save class entry.", {
          title: "Save failed",
        });
        return;
      }
      await onReload();
      setFormModalOpen(false);
      setFormErrors({});
      toast.success(
        isEdit
          ? `Updated "${data.item.class_name}".`
          : `Added "${data.item.class_name}".`,
        { title: isEdit ? "Class updated" : "Class added" }
      );
    } catch {
      toast.error("Network error while saving.", { title: "Network error" });
    } finally {
      setSavingForm(false);
      onBusyChange(false);
    }
  };

  const handleToggleActive = async (c: ClassRecord) => {
    setTogglingId(c.id);
    onBusyChange(true);
    try {
      const nextActive = !c.is_active;
      const res = await fetch(`/api/admin/classes/${c.id}`, {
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
        toast.success(`"${c.class_name}" is now active.`, {
          title: "Activated",
        });
      } else {
        toast.warning(
          `"${c.class_name}" marked inactive (hidden from bill forms).`,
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

  const handleDelete = async (c: ClassRecord) => {
    if (!window.confirm(`Permanently delete "${c.class_name}"?`)) return;
    setDeletingId(c.id);
    onBusyChange(true);
    try {
      const res = await fetch(`/api/admin/classes/${c.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not delete class entry.", {
          title: "Delete failed",
        });
        return;
      }
      await onReload();
      toast.warning(`Deleted "${c.class_name}".`, { title: "Class deleted" });
    } catch {
      toast.error("Network error deleting entry.", { title: "Network error" });
    } finally {
      setDeletingId(null);
      onBusyChange(false);
    }
  };

  const mapRawRowsToPreview = (
    rawRows: unknown[][],
    defaultProformaId: string
  ): ParsedClassRow[] => {
    if (rawRows.length === 0) return [];
    const colMap = detectColumnMap(rawRows[0]);
    const startIdx = colMap.isHeader ? 1 : 0;
    const dataRows = rawRows
      .slice(startIdx)
      .filter((r) => r.some((cell) => String(cell ?? "").trim() !== ""));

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
      const className = String(
        colMap.nameIdx >= 0 ? row[colMap.nameIdx] ?? "" : ""
      ).trim();
      const courseName = String(
        colMap.courseIdx >= 0 ? row[colMap.courseIdx] ?? "" : ""
      ).trim();
      const semester = String(
        colMap.semIdx >= 0 ? row[colMap.semIdx] ?? "" : ""
      ).trim();
      const rawCode = String(
        colMap.codeIdx >= 0 ? row[colMap.codeIdx] ?? "" : ""
      )
        .trim()
        .toUpperCase();
      const code = (
        rawCode ||
        generateClassCode({
          className,
          courseName,
          semester,
        })
      ).toUpperCase();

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
      if (!className) error = "Missing class name";
      else if (className.length < 2) error = "Class name too short";
      else if (className.length > 120) error = "Name too long (>120)";
      else if (!HAS_LETTER_REGEX.test(className)) error = "Invalid class name";
      else if (!courseName) error = "Missing course name";
      else if (courseName.length < 2 || !HAS_LETTER_REGEX.test(courseName))
        error = "Invalid course name";
      else if (courseName.length > 120) error = "Course too long (>120)";
      else if (!semester) error = "Missing semester";
      else if (semester.length < 2 || semester.length > 40)
        error = "Invalid semester";
      else if (!code || !CLASS_CODE_REGEX.test(code)) error = "Invalid code";

      const dedupeKey = `${proformaId ?? "shared"}::${className.toLowerCase()}::${courseName.toLowerCase()}::${semester.toLowerCase()}`;
      const codeKey = `${proformaId ?? "shared"}::${code.toLowerCase()}`;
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
        class_name: className,
        course_name: courseName,
        semester,
        code,
        is_active: isActive,
        sort_order: sortOrder,
        error,
        isDuplicateInFile,
      };
    });
  };

  const handleFileSelected = async (
    file: File | null,
    overrideProformaId?: string
  ) => {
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
        rawRows = parseCsvRows(await file.text());
      } else {
        const { readSheet } = await import("read-excel-file/browser");
        rawRows = await readSheet(file);
      }

      const mapped = mapRawRowsToPreview(
        rawRows,
        overrideProformaId ?? uploadDefaultProforma
      );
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
    await writeXlsxFile(
      [
        [
          { value: "Class Name", fontWeight: "bold" },
          { value: "Course", fontWeight: "bold" },
          { value: "Semester", fontWeight: "bold" },
          { value: "Code", fontWeight: "bold" },
          { value: "Proforma Slug", fontWeight: "bold" },
          { value: "Status", fontWeight: "bold" },
        ],
        [
          { type: String, value: "4th Sem CSE" },
          { type: String, value: "Computer Science & Engineering" },
          { type: String, value: "4th Sem" },
          { type: String, value: "CSE-4" },
          { type: String, value: "shared" },
          { type: String, value: "Active" },
        ],
        [
          { type: String, value: "2nd Year D.Pharmacy" },
          { type: String, value: "Diploma in Pharmacy" },
          { type: String, value: "2nd Year" },
          { type: String, value: "DPH-2" },
          { type: String, value: "shared" },
          { type: String, value: "Active" },
        ],
      ],
      {
        sheet: "Classes",
        columns: [
          { width: 24 },
          { width: 32 },
          { width: 14 },
          { width: 12 },
          { width: 18 },
          { width: 12 },
        ],
      }
    ).toFile("psbte-classes-template.xlsx");
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const { default: writeXlsxFile } = await import("write-excel-file/browser");
      const header = [
        { value: "Class Name", fontWeight: "bold" as const },
        { value: "Course", fontWeight: "bold" as const },
        { value: "Semester", fontWeight: "bold" as const },
        { value: "Code", fontWeight: "bold" as const },
        { value: "Proforma Slug", fontWeight: "bold" as const },
        { value: "Status", fontWeight: "bold" as const },
      ];
      const dataRows = filteredClasses.map((c) => [
        { type: String, value: c.class_name },
        { type: String, value: c.course_name },
        { type: String, value: c.semester },
        { type: String, value: c.code },
        { type: String, value: c.proforma_slug ?? "shared" },
        { type: String, value: c.is_active ? "Active" : "Inactive" },
      ]);
      await writeXlsxFile([header, ...dataRows], {
        sheet: "Classes",
        columns: [
          { width: 24 },
          { width: 32 },
          { width: 14 },
          { width: 12 },
          { width: 18 },
          { width: 12 },
        ],
      }).toFile("psbte-classes-export.xlsx");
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
        class_name: r.class_name,
        course_name: r.course_name,
        semester: r.semester,
        code: r.code,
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
      const res = await fetch("/api/admin/classes", {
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
      resetUploadModal();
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
              placeholder="Search class, course, sem, code"
              aria-label="Search classes"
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
            value={courseFilter}
            onChange={(e) => {
              setCourseFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by course"
            className="h-9 w-auto max-w-[148px] px-2 text-xs bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md text-[var(--ink)] shrink-0"
          >
            <option value="all">All courses</option>
            {courseOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={semesterFilter}
            onChange={(e) => {
              setSemesterFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by semester"
            className="h-9 w-auto max-w-[128px] px-2 text-xs bg-[var(--surface-paper)] border border-[var(--rule)] rounded-md text-[var(--ink)] shrink-0"
          >
            <option value="all">All semesters</option>
            {semesterOptions.map((sem) => (
              <option key={sem} value={sem}>
                {sem}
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
            disabled={exporting || filteredClasses.length === 0}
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
                  : ""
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
            Add class
          </button>
        </div>
      </div>

      {/* Paginated Sortable Table */}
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
                {filteredClasses.length > validSelectedIds.size && (
                  <button
                    type="button"
                    onClick={selectAllMatching}
                    className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Select all matching ({Math.min(filteredClasses.length, 500)})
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
                Classes, semesters &amp; courses
              </span>
              <span className="text-[var(--ink-muted)] tabular-nums">
                Showing {filteredClasses.length} of {classes.length} ({activeCount} active)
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
                    disabled={pagedClasses.length === 0}
                    onChange={toggleSelectPage}
                    aria-label="Select all classes on this page"
                    className="w-3.5 h-3.5 rounded accent-[var(--accent-btn)] cursor-pointer disabled:opacity-40"
                  />
                </th>
                <th
                  className="px-3 py-2.5"
                  aria-sort={
                    sortCol === "class_name"
                      ? sortDir === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                >
                  <button
                    type="button"
                    onClick={() => handleSort("class_name")}
                    className="inline-flex items-center gap-1.5 hover:text-[var(--ink)] cursor-pointer"
                  >
                    Class
                    {renderSortIcon("class_name")}
                  </button>
                </th>
                <th
                  className="px-4 py-2.5 hidden md:table-cell"
                  aria-sort={
                    sortCol === "course_name"
                      ? sortDir === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                >
                  <button
                    type="button"
                    onClick={() => handleSort("course_name")}
                    className="inline-flex items-center gap-1.5 hover:text-[var(--ink)] cursor-pointer"
                  >
                    Course
                    {renderSortIcon("course_name")}
                  </button>
                </th>
                <th
                  className="px-4 py-2.5"
                  aria-sort={
                    sortCol === "semester"
                      ? sortDir === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                >
                  <button
                    type="button"
                    onClick={() => handleSort("semester")}
                    className="inline-flex items-center gap-1.5 hover:text-[var(--ink)] cursor-pointer"
                  >
                    Semester / Year
                    {renderSortIcon("semester")}
                  </button>
                </th>
                <th
                  className="px-4 py-2.5"
                  aria-sort={
                    sortCol === "code"
                      ? sortDir === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                >
                  <button
                    type="button"
                    onClick={() => handleSort("code")}
                    className="inline-flex items-center gap-1.5 hover:text-[var(--ink)] cursor-pointer"
                  >
                    Code
                    {renderSortIcon("code")}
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
              {pagedClasses.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-5 py-12 text-center space-y-2"
                  >
                    <p className="text-sm font-medium text-[var(--ink)]">
                      No class entries yet
                    </p>
                    <p className="text-xs text-[var(--ink-muted)]">
                      {hasActiveFilters
                        ? "Try adjusting or clearing the active filters."
                        : "Add a class / semester / course manually or upload an Excel (.xlsx / .csv) file."}
                    </p>
                  </td>
                </tr>
              ) : (
                pagedClasses.map((c) => {
                  const isSelected = validSelectedIds.has(c.id);
                  return (
                  <tr
                    key={c.id}
                    className={`hover:bg-[var(--surface-subtle)] transition-colors ${
                      isSelected ? "bg-[var(--accent-soft)]" : ""
                    } ${c.is_active ? "" : "opacity-65"}`}
                  >
                    <td className="pl-5 pr-2 py-3 w-10">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectRow(c.id)}
                        aria-label={`Select ${c.class_name}`}
                        className="w-3.5 h-3.5 rounded accent-[var(--accent-btn)] cursor-pointer"
                      />
                    </td>
                    <td className="px-3 py-3 font-medium text-[var(--ink)]">
                      {c.class_name}
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell text-xs text-[var(--ink-muted)]">
                      {c.course_name || "--"}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--ink)] whitespace-nowrap">
                      {c.semester || "--"}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[var(--accent)] whitespace-nowrap">
                      {c.code || "--"}
                    </td>
                    <td className="px-4 py-3 hidden lg:table-cell text-xs text-[var(--ink-muted)]">
                      {c.proforma_name ?? "Shared (all)"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium border ${
                          c.is_active
                            ? "bg-[var(--verified-soft)] text-[var(--verified)] border-[var(--verified-border)]"
                            : "bg-[var(--surface-subtle)] text-[var(--ink-muted)] border-[var(--rule)]"
                        }`}
                      >
                        {c.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(c)}
                          className="h-7 px-2 text-xs font-medium text-[var(--ink)] bg-[var(--surface-paper)] border border-[var(--rule)] rounded hover:bg-[var(--surface-hover)] inline-flex items-center gap-1 cursor-pointer"
                          title="Edit entry"
                        >
                          <Pencil className="w-3 h-3" />
                          <span className="hidden sm:inline">Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(c)}
                          disabled={togglingId === c.id}
                          className="h-7 px-2 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] bg-[var(--surface-paper)] border border-[var(--rule)] rounded hover:bg-[var(--surface-hover)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          title={
                            c.is_active ? "Set entry inactive" : "Activate entry"
                          }
                        >
                          {togglingId === c.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : c.is_active ? (
                            <EyeOff className="w-3 h-3" />
                          ) : (
                            <Eye className="w-3 h-3" />
                          )}
                          <span className="hidden sm:inline">
                            {c.is_active ? "Inactive" : "Activate"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(c)}
                          disabled={deletingId === c.id}
                          className="h-7 w-7 inline-flex items-center justify-center text-[var(--ink-subtle)] hover:text-[var(--danger)] border border-transparent hover:border-[var(--danger-border)] hover:bg-[var(--danger-soft)] rounded cursor-pointer disabled:opacity-50"
                          title="Delete entry"
                          aria-label={`Delete ${c.class_name}`}
                        >
                          {deletingId === c.id ? (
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
              {filteredClasses.length === 0
                ? "0 entries"
                : `Showing ${startIndex + 1}–${Math.min(
                    startIndex + pageSize,
                    filteredClasses.length
                  )} of ${filteredClasses.length}`}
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

      {/* Add / Edit Class Modal */}
      {formModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="class-modal-title"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !savingForm) {
              setFormModalOpen(false);
            }
          }}
        >
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-[var(--surface-paper)] border border-[var(--rule)] rounded-lg shadow-xl">
            <div className="px-5 py-3.5 border-b border-[var(--rule)] bg-[var(--surface-subtle)] flex items-center justify-between">
              <h3
                id="class-modal-title"
                className="text-sm font-semibold text-[var(--ink)]"
              >
                {classForm.id
                  ? "Edit class / semester / course"
                  : "Add class / semester / course"}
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

            <form onSubmit={handleSaveClass} noValidate className="p-5 space-y-3.5 text-sm">
              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                  Proforma
                </label>
                <select
                  value={classForm.proforma_id}
                  onChange={(e) =>
                    setClassForm((prev) => ({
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
                  Class label (shown on bill form){" "}
                  <span className="text-[var(--danger)]" aria-hidden="true">*</span>
                </label>
                <input
                  ref={nameInputRef}
                  type="text"
                  required
                  aria-invalid={Boolean(formErrors.class_name)}
                  value={classForm.class_name}
                  onBlur={() => validateSingleClassField("class_name")}
                  onChange={(e) => {
                    const nextClass = e.target.value;
                    setClassForm((prev) => ({
                      ...prev,
                      class_name: nextClass,
                      code: codeManuallyEdited
                        ? prev.code
                        : generateClassCode({
                            className: nextClass,
                            courseName: prev.course_name,
                            semester: prev.semester,
                          }),
                    }));
                    if (formErrors.class_name) {
                      setFormErrors((prev) => ({
                        ...prev,
                        class_name: undefined,
                      }));
                    }
                  }}
                  placeholder="4th Sem CSE (2026 Onwards)"
                  className={`w-full h-9 px-3 bg-[var(--surface-paper)] border rounded-md ${
                    formErrors.class_name
                      ? "border-[var(--danger)]"
                      : "border-[var(--rule)]"
                  }`}
                />
                {formErrors.class_name && (
                  <p className="mt-1 text-[11px] text-[var(--danger)]">
                    {formErrors.class_name}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                  Course / branch name{" "}
                  <span className="text-[var(--danger)]" aria-hidden="true">*</span>
                </label>
                <input
                  type="text"
                  required
                  aria-invalid={Boolean(formErrors.course_name)}
                  value={classForm.course_name}
                  onBlur={() => validateSingleClassField("course_name")}
                  onChange={(e) => {
                    const nextCourse = e.target.value;
                    setClassForm((prev) => ({
                      ...prev,
                      course_name: nextCourse,
                      code: codeManuallyEdited
                        ? prev.code
                        : generateClassCode({
                            className: prev.class_name,
                            courseName: nextCourse,
                            semester: prev.semester,
                          }),
                    }));
                    if (formErrors.course_name) {
                      setFormErrors((prev) => ({
                        ...prev,
                        course_name: undefined,
                      }));
                    }
                  }}
                  placeholder="Computer Science & Engineering"
                  className={`w-full h-9 px-3 bg-[var(--surface-paper)] border rounded-md ${
                    formErrors.course_name
                      ? "border-[var(--danger)]"
                      : "border-[var(--rule)]"
                  }`}
                />
                {formErrors.course_name && (
                  <p className="mt-1 text-[11px] text-[var(--danger)]">
                    {formErrors.course_name}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                <div>
                  <label className="block text-xs font-medium text-[var(--ink)] mb-1">
                    Semester / Year{" "}
                    <span className="text-[var(--danger)]" aria-hidden="true">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    aria-invalid={Boolean(formErrors.semester)}
                    value={classForm.semester}
                    onBlur={() => validateSingleClassField("semester")}
                    onChange={(e) => {
                      const nextSem = e.target.value;
                      setClassForm((prev) => ({
                        ...prev,
                        semester: nextSem,
                        code: codeManuallyEdited
                          ? prev.code
                          : generateClassCode({
                              className: prev.class_name,
                              courseName: prev.course_name,
                              semester: nextSem,
                            }),
                      }));
                      if (formErrors.semester) {
                        setFormErrors((prev) => ({
                          ...prev,
                          semester: undefined,
                        }));
                      }
                    }}
                    placeholder="4th Sem"
                    className={`w-full h-9 px-3 bg-[var(--surface-paper)] border rounded-md text-xs ${
                      formErrors.semester
                        ? "border-[var(--danger)]"
                        : "border-[var(--rule)]"
                    }`}
                  />
                  {formErrors.semester && (
                    <p className="mt-1 text-[10px] text-[var(--danger)]">
                      {formErrors.semester}
                    </p>
                  )}
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-[var(--ink)]">
                      Code (auto){" "}
                      <span className="text-[var(--danger)]" aria-hidden="true">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setCodeManuallyEdited(false);
                        setClassForm((prev) => ({
                          ...prev,
                          code: generateClassCode({
                            className: prev.class_name,
                            courseName: prev.course_name,
                            semester: prev.semester,
                          }),
                        }));
                        if (formErrors.code) {
                          setFormErrors((prev) => ({
                            ...prev,
                            code: undefined,
                          }));
                        }
                      }}
                      className="text-[10px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      Auto
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    aria-invalid={Boolean(formErrors.code)}
                    value={classForm.code}
                    onBlur={() => validateSingleClassField("code")}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      setCodeManuallyEdited(val.trim().length > 0);
                      setClassForm((prev) => ({
                        ...prev,
                        code: val,
                      }));
                      if (formErrors.code) {
                        setFormErrors((prev) => ({ ...prev, code: undefined }));
                      }
                    }}
                    placeholder="CSE-4-2026"
                    className={`w-full h-9 px-3 bg-[var(--surface-paper)] border rounded-md font-mono text-xs ${
                      formErrors.code
                        ? "border-[var(--danger)]"
                        : "border-[var(--rule)]"
                    }`}
                  />
                  {formErrors.code && (
                    <p className="mt-1 text-[10px] text-[var(--danger)]">
                      {formErrors.code}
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
                    value={classForm.sort_order}
                    onBlur={() => validateSingleClassField("sort_order")}
                    onChange={(e) => {
                      setClassForm((prev) => ({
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
                  checked={classForm.is_active}
                  onChange={(e) =>
                    setClassForm((prev) => ({
                      ...prev,
                      is_active: e.target.checked,
                    }))
                  }
                  className="accent-[var(--accent-btn)]"
                />
                Active (visible in bill form class dropdown)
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
                  {classForm.id ? "Save changes" : "Add class"}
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
          aria-labelledby="class-upload-modal-title"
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
                  id="class-upload-modal-title"
                  className="text-sm font-semibold text-[var(--ink)]"
                >
                  Upload classes / semesters / courses from Excel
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
                        void handleFileSelected(
                          fileInputRef.current.files[0],
                          nextId
                        );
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
                    <option value="update">Update existing code &amp; status</option>
                  </select>
                </div>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  void handleFileSelected(e.dataTransfer.files?.[0] ?? null);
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
                  id="class-excel-file-input"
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
                    Columns auto-detected: Class Name, Course, Semester, Code
                    (auto-generated if blank), Proforma Slug, Status (max 500 rows, 2 MB).
                  </p>
                  <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                    <label
                      htmlFor="class-excel-file-input"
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
                          <th className="px-3 py-2">Class</th>
                          <th className="px-3 py-2">Course</th>
                          <th className="px-3 py-2">Semester</th>
                          <th className="px-3 py-2">Code</th>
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
                              {r.class_name || "--"}
                            </td>
                            <td className="px-3 py-1.5 text-[var(--ink-muted)]">
                              {r.course_name || "--"}
                            </td>
                            <td className="px-3 py-1.5 text-[var(--ink-muted)]">
                              {r.semester || "--"}
                            </td>
                            <td className="px-3 py-1.5 font-mono text-[var(--accent)]">
                              {r.code || "--"}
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
                Import {previewSummary.valid} entries
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
