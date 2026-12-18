"use client";

import React, { useMemo, useState } from "react";
import {
  FilePlus2,
  Search,
  Printer,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Eye,
  PenLine,
  Send,
  Trash2,
  X,
  Copy,
  Check,
} from "lucide-react";
import type {
  BillFormInput,
  BillItemInput,
  BillRecord,
  BillSummary,
  BillType,
} from "@/lib/types";
import { amountToIndianWords } from "@/lib/numberToWords";
import { validateBillDates } from "@/lib/dateValidation";
import { COMMON_PSBTE_SUBJECTS } from "@/lib/subjects";
import { BillProformaSheet } from "./BillProformaSheet";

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
    rate: null,
    amount: null,
  };
}

function createInitialForm(rowCount = 10): BillFormInput {
  return {
    bill_type: "practical",
    exam_held_in: "",
    claimant_name: "",
    designation: "",
    payment_address: "",
    institution: "",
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
    bill_date: "",
    bill_passed_for: "",
    items: Array.from({ length: rowCount }, (_, i) => createEmptyItem(i + 1)),
  };
}

export function BillWorkspace() {
  const [form, setForm] = useState<BillFormInput>(() => createInitialForm(10));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [referenceNo, setReferenceNo] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [autoTotal, setAutoTotal] = useState(true);
  const [mode, setMode] = useState<"edit" | "preview">("edit");

  // Retrieve / Search drawer state (never pre-loads all bills)
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchRef, setSearchRef] = useState("");
  const [searchName, setSearchName] = useState("");
  const [searchDepartment, setSearchDepartment] = useState("");
  const [searchSession, setSearchSession] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [searchResults, setSearchResults] = useState<BillSummary[]>([]);
  const [searching, setSearching] = useState(false);

  const [saving, setSaving] = useState(false);
  const [loadingBillId, setLoadingBillId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [status, setStatus] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const computedTotal = useMemo(() => {
    const itemsSum = form.items.reduce(
      (sum, item) =>
        sum + (item.amount && Number.isFinite(item.amount) ? item.amount : 0),
      0
    );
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

  const effectiveForm = useMemo<BillFormInput>(() => {
    if (!autoTotal) return form;
    return {
      ...form,
      total_amount: computedTotal,
      total_in_words: amountToIndianWords(computedTotal),
    };
  }, [form, autoTotal, computedTotal]);

  const subjectOptions = useMemo(() => {
    const customSubjects = form.items
      .map((item) => item.subject.trim())
      .filter((s) => s.length > 0 && !COMMON_PSBTE_SUBJECTS.includes(s));
    return [...new Set([...customSubjects, ...COMMON_PSBTE_SUBJECTS])];
  }, [form.items]);

  const updateField = <K extends keyof BillFormInput>(
    key: K,
    value: BillFormInput[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const toggleBillType = (target: "practical" | "theory") => {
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
  };

  const updateItem = (
    index: number,
    patch: Partial<BillItemInput>,
    recalculateAmount = false
  ) => {
    setForm((prev) => {
      const nextItems = prev.items.map((item, idx) => {
        if (idx !== index) return item;
        const updated = { ...item, ...patch };
        if (recalculateAmount) {
          if (
            updated.no_of_students !== null &&
            updated.rate !== null &&
            Number.isFinite(updated.no_of_students) &&
            Number.isFinite(updated.rate)
          ) {
            updated.amount =
              Math.round(updated.no_of_students * updated.rate * 100) / 100;
          }
        }
        return updated;
      });
      return { ...prev, items: nextItems };
    });
  };

  const addRow = () => {
    setForm((prev) => ({
      ...prev,
      items: [...prev.items, createEmptyItem(prev.items.length + 1)],
    }));
  };

  const removeRow = (index: number) => {
    setForm((prev) => {
      const filtered = prev.items
        .filter((_, idx) => idx !== index)
        .map((item, idx) => ({ ...item, serial_no: idx + 1 }));
      return {
        ...prev,
        items: filtered.length > 0 ? filtered : [createEmptyItem(1)],
      };
    });
  };

  const setRowCount = (count: number) => {
    setForm((prev) => {
      if (count === prev.items.length) return prev;
      if (count > prev.items.length) {
        const extra = Array.from(
          { length: count - prev.items.length },
          (_, i) => createEmptyItem(prev.items.length + i + 1)
        );
        return { ...prev, items: [...prev.items, ...extra] };
      }
      return {
        ...prev,
        items: prev.items
          .slice(0, count)
          .map((item, idx) => ({ ...item, serial_no: idx + 1 })),
      };
    });
  };

  const handleNewForm = () => {
    setForm(createInitialForm(10));
    setEditingId(null);
    setReferenceNo(null);
    setCopiedRef(false);
    setAutoTotal(true);
    setMode("edit");
    setStatus(null);
  };

  const handleCopyRef = async () => {
    if (!referenceNo) return;
    try {
      await navigator.clipboard.writeText(referenceNo);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const validateBeforeProceed = (): boolean => {
    const dateErrors = validateBillDates(effectiveForm);
    if (dateErrors.length > 0) {
      setStatus({
        type: "error",
        message: dateErrors[0],
      });
      setMode("edit");
      return false;
    }
    return true;
  };

  const handleSubmit = async () => {
    if (!effectiveForm.claimant_name.trim()) {
      setStatus({
        type: "error",
        message: "Please enter Claimant Name (Field 1) before submitting.",
      });
      setMode("edit");
      return;
    }

    if (!validateBeforeProceed()) return;

    setSaving(true);
    setStatus(null);
    try {
      const url = editingId ? `/api/bills/${editingId}` : "/api/bills";
      const method = editingId ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(effectiveForm),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to submit bill");
      }
      const saved: BillRecord = data.bill;
      setEditingId(saved.id);
      setReferenceNo(saved.reference_no);
      setMode("preview");
      setStatus({
        type: "success",
        message: editingId
          ? `Bill updated. Save your Reference No: ${saved.reference_no}`
          : `Bill submitted! Save your Reference No: ${saved.reference_no} to retrieve it later.`,
      });
    } catch (err) {
      setStatus({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to submit bill.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSearchBills = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const params = new URLSearchParams();
    if (searchRef.trim()) params.set("ref", searchRef.trim());
    if (searchName.trim()) params.set("name", searchName.trim());
    if (searchDepartment.trim())
      params.set("department", searchDepartment.trim());
    if (searchSession.trim()) params.set("session", searchSession.trim());

    if (params.toString() === "") {
      setSearchResults([]);
      setHasSearched(true);
      return;
    }

    setSearching(true);
    setHasSearched(true);
    try {
      const res = await fetch(`/api/bills?${params.toString()}`);
      const data = await res.json();
      if (res.ok && Array.isArray(data.bills)) {
        setSearchResults(data.bills);
      } else {
        setSearchResults([]);
      }
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleLoadBill = async (id: string) => {
    setLoadingBillId(id);
    setStatus(null);
    try {
      const res = await fetch(`/api/bills/${id}`);
      const data = await res.json();
      if (!res.ok || !data.bill) {
        throw new Error(data.error || "Failed to load bill");
      }
      const bill: BillRecord = data.bill;
      setAutoTotal(false);
      setEditingId(bill.id);
      setReferenceNo(bill.reference_no);
      setForm({
        bill_type: bill.bill_type,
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
        bill_date: bill.bill_date,
        bill_passed_for: bill.bill_passed_for,
        items:
          bill.items.length > 0
            ? bill.items
            : Array.from({ length: 10 }, (_, i) => createEmptyItem(i + 1)),
      });
      setDrawerOpen(false);
      setMode("edit");
      setStatus({
        type: "success",
        message: `Retrieved bill ${bill.reference_no} (${bill.claimant_name}).`,
      });
    } catch (err) {
      setStatus({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to load bill.",
      });
    } finally {
      setLoadingBillId(null);
    }
  };

  const handleDeleteBill = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/bills/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete bill");
      setSearchResults((prev) => prev.filter((b) => b.id !== id));
      if (editingId === id) {
        setEditingId(null);
        setReferenceNo(null);
      }
    } catch {
      setStatus({
        type: "error",
        message: "Failed to delete bill from database.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handlePrintPdf = () => {
    if (!validateBeforeProceed()) return;
    if (mode !== "preview") {
      setMode("preview");
      setTimeout(() => window.print(), 80);
    } else {
      window.print();
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-100">
      {/* Top Action Bar (Hidden when Printing) */}
      <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/punjab-teched-logo.png"
            alt="Punjab TechEd"
            className="w-8 h-8 object-contain"
          />
          <div>
            <h1 className="text-sm sm:text-base font-bold text-slate-900 leading-tight">
              PSBTE &amp; IT — Practical Examination Bill Proforma
            </h1>
            <p className="text-xs text-slate-500">
              {mode === "edit"
                ? "Fill directly on the proforma below"
                : "Preview, Submit to Database, and Print / Save PDF"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {referenceNo && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 border border-slate-300 rounded-md text-xs">
              <span className="text-slate-500">Ref:</span>
              <span className="font-mono font-bold text-slate-900">
                {referenceNo}
              </span>
              <button
                type="button"
                onClick={handleCopyRef}
                title="Copy Reference Number"
                className="text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                {copiedRef ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleNewForm}
            className="px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" />
            New
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <Search className="w-4 h-4" />
            Retrieve Bill
          </button>

          {mode === "edit" ? (
            <button
              type="button"
              onClick={() => {
                if (validateBeforeProceed()) {
                  setStatus(null);
                  setMode("preview");
                }
              }}
              className="px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-slate-800 bg-amber-100 border border-amber-300 rounded-md hover:bg-amber-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-4 h-4" />
              Preview
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setMode("edit")}
              className="px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-slate-800 bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <PenLine className="w-4 h-4" />
              Back to Edit
            </button>
          )}

          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving}
            className="px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-white bg-[#0A1F68] rounded-md hover:bg-[#08174f] disabled:opacity-60 flex items-center gap-1.5 cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            {editingId ? "Update & Submit" : "Submit"}
          </button>

          <button
            type="button"
            onClick={handlePrintPdf}
            className="px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            PDF / Print
          </button>
        </div>
      </header>

      {/* Status Banner */}
      {status && (
        <div
          className={`no-print px-4 py-2 text-xs sm:text-sm flex items-center justify-between border-b ${
            status.type === "success"
              ? "bg-emerald-50 text-emerald-900 border-emerald-200"
              : "bg-red-50 text-red-900 border-red-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {status.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
            )}
            <span>{status.message}</span>
            {status.type === "success" && referenceNo && (
              <button
                type="button"
                onClick={handleCopyRef}
                className="ml-1 px-2 py-0.5 text-xs font-medium bg-white border border-emerald-300 rounded hover:bg-emerald-100 cursor-pointer inline-flex items-center gap-1"
              >
                {copiedRef ? (
                  <>
                    <Check className="w-3 h-3" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" /> Copy Ref
                  </>
                )}
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setStatus(null)}
            className="p-1 hover:opacity-70 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Single Proforma Sheet Area */}
      <main className="flex-1 py-6 px-3 sm:px-6 overflow-x-auto print:p-0">
        <div className="print-only-container">
          <BillProformaSheet
            data={effectiveForm}
            mode={mode}
            subjectOptions={subjectOptions}
            autoTotal={autoTotal}
            onToggleAutoTotal={setAutoTotal}
            onToggleBillType={toggleBillType}
            onUpdateField={updateField}
            onUpdateItem={updateItem}
            onAddRow={addRow}
            onRemoveRow={removeRow}
            onSetRowCount={setRowCount}
          />
        </div>
      </main>

      {/* Retrieve Bill Search Drawer */}
      {drawerOpen && (
        <div className="no-print fixed inset-0 z-50 flex justify-end bg-black/40">
          <div className="w-full max-w-md bg-white h-full shadow-xl flex flex-col">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Retrieve Submitted Bill
                </h2>
                <p className="text-xs text-slate-500">
                  Search by Reference No. or partial Name / Department / Session
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSearchBills}
              className="p-4 border-b border-slate-200 space-y-2.5 bg-slate-50"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Reference Number
                </label>
                <input
                  type="text"
                  value={searchRef}
                  onChange={(e) => setSearchRef(e.target.value)}
                  placeholder="e.g. PSBTE-2026-A3F9B2 or A3F9"
                  className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-md font-mono focus:outline-none focus:ring-2 focus:ring-[#0A1F68]/25"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Name
                  </label>
                  <input
                    type="text"
                    value={searchName}
                    onChange={(e) => setSearchName(e.target.value)}
                    placeholder="Partial name..."
                    className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A1F68]/25"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Institution / Dept
                  </label>
                  <input
                    type="text"
                    value={searchDepartment}
                    onChange={(e) => setSearchDepartment(e.target.value)}
                    placeholder="Partial dept..."
                    className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A1F68]/25"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Examination Session
                </label>
                <input
                  type="text"
                  value={searchSession}
                  onChange={(e) => setSearchSession(e.target.value)}
                  placeholder="e.g. May 2026 or Dec"
                  className="w-full px-2.5 py-1.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A1F68]/25"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="w-full py-2 text-sm font-semibold text-white bg-[#0A1F68] rounded-md hover:bg-[#08174f] disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
              >
                {searching ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                Search Bills
              </button>
            </form>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {!hasSearched ? (
                <div className="py-10 text-center text-xs text-slate-500 px-4">
                  Enter a Reference Number or any search field (Name,
                  Institution/Department, or Session) above to retrieve your
                  bill.
                </div>
              ) : searching ? (
                <div className="py-10 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Searching...
                </div>
              ) : searchResults.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  No matching bills found.
                </div>
              ) : (
                searchResults.map((bill) => (
                  <div
                    key={bill.id}
                    className={`p-3 rounded-lg border transition-colors ${
                      editingId === bill.id
                        ? "border-[#0A1F68] bg-blue-50/40"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-mono font-bold text-[#0A1F68]">
                          {bill.reference_no}
                        </div>
                        <div className="text-sm font-semibold text-slate-900 truncate">
                          {bill.claimant_name}
                        </div>
                        <div className="text-xs text-slate-600 truncate">
                          {bill.designation || "—"} • {bill.institution || "—"}
                        </div>
                        <div className="text-xs text-slate-500 mt-1">
                          {bill.exam_held_in || "No session"} •{" "}
                          <span className="font-semibold text-slate-800">
                            Rs. {Number(bill.total_amount).toFixed(2)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleLoadBill(bill.id)}
                          disabled={loadingBillId === bill.id}
                          className="px-2.5 py-1 text-xs font-medium text-white bg-[#0A1F68] rounded hover:bg-[#08174f] cursor-pointer"
                        >
                          {loadingBillId === bill.id ? "..." : "Load"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteBill(bill.id)}
                          disabled={deletingId === bill.id}
                          className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                          title="Delete bill"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
