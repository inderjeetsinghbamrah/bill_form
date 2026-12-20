"use client";

import React from "react";
import Image from "next/image";
import { Plus, Trash2 } from "lucide-react";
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
import { stripSchemeFromClassName } from "@/lib/classCode";
import { SubjectCombobox } from "./SubjectCombobox";
import { ClassCombobox } from "./ClassCombobox";
import { DatePickerPopover } from "./DatePickerPopover";

interface BillProformaSheetProps {
  data: BillFormInput;
  mode: "edit" | "preview";
  formHeading?: string;
  badgeLabel?: string;
  defaultRate?: number | null;
  lockedBillType?: "practical" | "theory" | null;
  examSessionOptions?: string[];
  subjectOptions: SubjectOption[];
  classOptions?: ClassOption[];
  onToggleBillType?: (target: "practical" | "theory") => void;
  onUpdateField?: <K extends keyof BillFormInput>(
    key: K,
    value: BillFormInput[K]
  ) => void;
  onUpdateItem?: (
    index: number,
    patch: Partial<BillItemInput>,
    recalculateAmount?: boolean
  ) => void;
  onAddRow?: () => void;
  onRemoveRow?: (index: number) => void;
  onSetRowCount?: (count: number) => void;
}

function formatMoney(value: number | null | undefined): string {
  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(value) ||
    value === 0
  ) {
    return "";
  }
  return Number.isInteger(value) ? `${value}.00` : value.toFixed(2);
}

function formatTotalClose(value: number | null | undefined): string {
  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(value) ||
    value <= 0
  ) {
    return "";
  }
  const numStr = Number.isInteger(value) ? String(value) : value.toFixed(2);
  return `${numStr} /-`;
}

function isBillRowEmpty(row: BillItemInput | null | undefined): boolean {
  if (!row) return true;
  return (
    !row.exam_date.trim() &&
    !row.shift_m &&
    !row.shift_e &&
    !row.subject.trim() &&
    !row.subject_code.trim() &&
    !row.class_name.trim() &&
    (row.no_of_students === null || row.no_of_students === 0)
  );
}

const MIN_PRINT_ROWS = 10;
const EMPTY_CLASS_OPTIONS: ClassOption[] = [];
const EMPTY_EXAM_SESSIONS: string[] = [];
const DESIGNATION_OPTIONS = ["Lecturer", "Sr. Lecturer", "HOD"];
const FIXED_INSTITUTION = "Govt. Polytechnic College, Bathinda";
const INLINE_INPUT_CLASS =
  "w-full bg-[#f4f7fc] focus:bg-[#e9effb] outline-none px-1 text-black placeholder:text-[#7a869a]";

interface ProformaTableRowProps {
  row: BillItemInput | null;
  index: number;
  printSerial: number | null;
  isEdit: boolean;
  canRemove: boolean;
  defaultRate: number | null;
  subjectOptions: SubjectOption[];
  classOptions: ClassOption[];
  onUpdateItem?: (
    index: number,
    patch: Partial<BillItemInput>,
    recalculateAmount?: boolean
  ) => void;
  onRemoveRow?: (index: number) => void;
}

const ProformaTableRow = React.memo(function ProformaTableRow({
  row,
  index,
  printSerial,
  isEdit,
  canRemove,
  defaultRate,
  subjectOptions,
  classOptions,
  onUpdateItem,
  onRemoveRow,
}: ProformaTableRowProps) {
  const isEmpty = isBillRowEmpty(row);

  const rowDateError =
    isEdit && row ? validateDateExpression(row.exam_date, `Row ${index + 1}`) : null;

  return (
    <tr style={{ height: "29px" }} className="group print:break-inside-avoid">
      <td
        className="text-center align-middle"
        style={{ border: "1px solid #000", padding: "2px 3px" }}
      >
        {isEdit ? index + 1 : printSerial ?? ""}
      </td>
      <td
        className={`text-center align-middle whitespace-normal break-words ${
          rowDateError ? "bg-red-50 ring-1 ring-inset ring-red-500" : ""
        }`}
        style={{ border: "1px solid #000", padding: "1px 2px" }}
        title={
          rowDateError ?? "Pick or enter one exam date (DD-MM-YYYY)"
        }
      >
        {isEdit && row ? (
          <DatePickerPopover
            value={row.exam_date}
            onChange={(val) => onUpdateItem?.(index, { exam_date: val })}
            allowRanges={false}
            placeholder="Date"
            className="text-[10.5px]"
          />
        ) : (
          <span className="text-[10.5px] leading-tight">
            {row?.exam_date ?? ""}
          </span>
        )}
      </td>
      <td
        className="text-center align-middle font-bold"
        style={{ border: "1px solid #000", padding: "1px 2px" }}
      >
        {isEdit && row ? (
          <button
            type="button"
            onClick={() =>
              onUpdateItem?.(
                index,
                row.shift_m
                  ? { shift_m: false }
                  : { shift_m: true, shift_e: false }
              )
            }
            className="w-full h-5 flex items-center justify-center bg-[#f4f7fc] hover:bg-[#e3eaf8] cursor-pointer font-bold"
            title="Toggle Morning Shift (at most one shift per row)"
          >
            {row.shift_m ? "✓" : ""}
          </button>
        ) : row?.shift_m ? (
          "✓"
        ) : (
          ""
        )}
      </td>
      <td
        className="text-center align-middle font-bold"
        style={{ border: "1px solid #000", padding: "1px 2px" }}
      >
        {isEdit && row ? (
          <button
            type="button"
            onClick={() =>
              onUpdateItem?.(
                index,
                row.shift_e
                  ? { shift_e: false }
                  : { shift_e: true, shift_m: false }
              )
            }
            className="w-full h-5 flex items-center justify-center bg-[#f4f7fc] hover:bg-[#e3eaf8] cursor-pointer font-bold"
            title="Toggle Evening Shift (at most one shift per row)"
          >
            {row.shift_e ? "✓" : ""}
          </button>
        ) : row?.shift_e ? (
          "✓"
        ) : (
          ""
        )}
      </td>
      <td
        className="text-left align-middle"
        style={{ border: "1px solid #000", padding: "1px 2px" }}
      >
        {isEdit && row ? (
          <div className="flex items-center gap-1">
            <div className="flex-1 min-w-0">
              <SubjectCombobox
                value={row.subject}
                onChange={(val) => onUpdateItem?.(index, { subject: val })}
                onSelectOption={(opt) => {
                  const patch: Partial<BillItemInput> = { subject: opt.label };
                  if (opt.code) patch.subject_code = opt.code;
                  const canAutoFillClass =
                    !opt.applyAllClasses &&
                    (opt.classCount ?? 0) <= 1 &&
                    opt.defaultClass &&
                    opt.defaultClass.trim().toLowerCase() !== "all classes" &&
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
                  onUpdateItem?.(index, patch, applyRate);
                }}
                options={subjectOptions}
              />
            </div>
            <input
              type="text"
              value={row.subject_code}
              onChange={(e) =>
                onUpdateItem?.(index, {
                  subject_code: e.target.value,
                })
              }
              placeholder="Code"
              title="Subject Code (printed in brackets)"
              className="w-12 shrink-0 bg-[#f4f7fc] focus:bg-[#e9effb] outline-none border-l border-[#d3d9e2] px-1 py-0.5 text-[10.5px] text-center text-black placeholder:text-[#7a869a]"
            />
          </div>
        ) : (
          <span className="px-1">
            {row?.subject
              ? row.subject_code
                ? `${row.subject} (${row.subject_code})`
                : row.subject
              : row?.subject_code
                ? `(${row.subject_code})`
                : ""}
          </span>
        )}
      </td>
      <td
        className="text-center align-middle"
        style={{ border: "1px solid #000", padding: "1px 2px" }}
      >
        {isEdit && row ? (
          <ClassCombobox
            value={row.class_name}
            onChange={(val) => onUpdateItem?.(index, { class_name: val })}
            options={classOptions}
            placeholder="Class"
          />
        ) : (
          stripSchemeFromClassName(row?.class_name ?? "")
        )}
      </td>
      <td
        className="text-center align-middle"
        style={{ border: "1px solid #000", padding: "1px 2px" }}
      >
        {isEdit && row ? (
          <input
            type="number"
            min="0"
            value={row.no_of_students ?? ""}
            onChange={(e) =>
              onUpdateItem?.(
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
            title="Enter number of students; Rate and Amount auto-calculate"
            className={`${INLINE_INPUT_CLASS} text-center text-[11px]`}
          />
        ) : isEmpty ? (
          ""
        ) : (
          row?.no_of_students ?? ""
        )}
      </td>
      <td
        className="text-right align-middle"
        style={{ border: "1px solid #000", padding: "1px 2px" }}
      >
        {isEdit && row ? (
          <span
            title="Auto-set rate (non-editable)"
            className={`block px-1 py-0.5 text-right text-[11px] tabular-nums select-none ${
              row.rate === null || row.rate === 0
                ? "text-[#7a869a]"
                : "text-black"
            }`}
          >
            {formatMoney(row.rate) || "0.00"}
          </span>
        ) : isEmpty ? (
          ""
        ) : (
          <span className="px-1">{formatMoney(row?.rate)}</span>
        )}
      </td>
      <td
        className="text-right align-middle font-medium relative"
        style={{ border: "1px solid #000", padding: "1px 2px" }}
      >
        {isEdit && row ? (
          <div className="flex items-center">
            <span
              title="Auto-calculated: No. of Students × Rate"
              className={`flex-1 px-1 py-0.5 text-right font-medium text-[11px] tabular-nums select-none ${
                row.amount === null || row.amount === 0
                  ? "text-[#7a869a]"
                  : "text-black"
              }`}
            >
              {formatMoney(row.amount) || "0.00"}
            </span>
            {canRemove && (
              <button
                type="button"
                onClick={() => onRemoveRow?.(index)}
                title="Remove row"
                aria-label={`Remove row ${index + 1}`}
                className="no-print ml-0.5 text-[#9aa8bd] hover:text-[#9f1239] cursor-pointer shrink-0"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
        ) : isEmpty ? (
          ""
        ) : (
          <span className="px-1">{formatMoney(row?.amount)}</span>
        )}
      </td>
    </tr>
  );
});

export const BillProformaSheet = React.memo(function BillProformaSheet({
  data,
  mode,
  formHeading = "PRACTICAL EXAMINATION",
  badgeLabel = "BILL FORM",
  defaultRate = null,
  lockedBillType = null,
  examSessionOptions = EMPTY_EXAM_SESSIONS,
  subjectOptions,
  classOptions = EMPTY_CLASS_OPTIONS,
  onToggleBillType,
  onUpdateField,
  onUpdateItem,
  onAddRow,
  onRemoveRow,
  onSetRowCount,
}: BillProformaSheetProps) {
  const isEdit = mode === "edit";
  const effectiveBillType = lockedBillType ?? data.bill_type;
  const isPractical =
    effectiveBillType === "practical" || effectiveBillType === "both";
  const isTheory =
    effectiveBillType === "theory" || effectiveBillType === "both";
  const isBillTypeLocked = lockedBillType !== null;

  const examHeldInOptions = React.useMemo(() => {
    const current = data.exam_held_in.trim();
    if (current && !examSessionOptions.includes(current)) {
      return [current, ...examSessionOptions];
    }
    return examSessionOptions;
  }, [examSessionOptions, data.exam_held_in]);

  const designationOptions = React.useMemo(() => {
    const current = data.designation.trim();
    if (current && !DESIGNATION_OPTIONS.includes(current)) {
      return [current, ...DESIGNATION_OPTIONS];
    }
    return DESIGNATION_OPTIONS;
  }, [data.designation]);

  const workDateError = isEdit
    ? validateWorkFromTo(data.work_from, data.work_to)
    : null;
  const footerDateError =
    isEdit && data.bill_date.trim() && !parseCalendarDate(data.bill_date)
      ? "Invalid date (use DD/MM/YYYY)"
      : null;

  const displayRows: (BillItemInput | null)[] = [...data.items];
  while (displayRows.length < MIN_PRINT_ROWS) {
    displayRows.push(null);
  }

  let runningSerial = 0;
  const printSerials = displayRows.map((row) =>
    isBillRowEmpty(row) ? null : ++runningSerial
  );

  const itemsSubTotal =
    Math.round(
      data.items.reduce(
        (sum, item) =>
          sum + (item.amount && Number.isFinite(item.amount) ? item.amount : 0),
        0
      ) * 100
    ) / 100;

  const inlineInputClass = INLINE_INPUT_CLASS;

  return (
    <div
      id="proforma-print-sheet"
      className="bg-white text-black mx-auto shadow-sm border border-[#b8c2d0] print:border-0 print:shadow-none flex flex-col"
      style={{
        width: "210mm",
        minHeight: "297mm",
        padding: "10mm 12mm",
        fontFamily: "Arial, Helvetica, sans-serif",
        fontSize: "11.5px",
        lineHeight: 1.3,
        boxSizing: "border-box",
      }}
    >
      {/* Centered Top Examiner / Basic Pay / PAN Strip */}
      <div
        className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 mb-2 pb-1.5"
        style={{
          fontSize: "10px",
          borderBottom: "1px dashed #94a3b8",
        }}
      >
        <div className="flex items-center gap-1.5">
          <span className="font-medium whitespace-nowrap">
            Internal / External Examiner :
          </span>
          {isEdit ? (
            <select
              value={data.examiner_type ?? ""}
              onChange={(e) =>
                onUpdateField?.(
                  "examiner_type",
                  e.target.value as "" | "internal" | "external"
                )
              }
              aria-label="Internal or External Examiner"
              title="Select whether you are an Internal or External Examiner"
              className="bg-[#f4f7fc] focus:bg-[#e9effb] outline-none border-b border-black px-1 py-0.5 text-[10px] font-semibold text-black cursor-pointer"
            >
              <option value="">Select</option>
              <option value="internal">Internal Examiner</option>
              <option value="external">External Examiner</option>
            </select>
          ) : (
            <span
              className="font-semibold text-center px-1.5"
              style={{ borderBottom: "1px solid #000", minWidth: "96px" }}
            >
              {data.examiner_type === "internal"
                ? "Internal Examiner"
                : data.examiner_type === "external"
                  ? "External Examiner"
                  : ""}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="font-medium whitespace-nowrap">Basic Pay :</span>
          {isEdit ? (
            <input
              type="text"
              value={data.basic_pay ?? ""}
              onChange={(e) => onUpdateField?.("basic_pay", e.target.value)}
              placeholder="Rs."
              maxLength={40}
              aria-label="Basic Pay"
              title="Enter your Basic Pay (e.g. 57700 or Pay Level)"
              className={`${inlineInputClass} font-semibold text-center`}
              style={{ width: "92px", borderBottom: "1px solid #000", fontSize: "10px" }}
            />
          ) : (
            <span
              className="font-semibold text-center px-1.5"
              style={{ borderBottom: "1px solid #000", minWidth: "74px" }}
            >
              {data.basic_pay || ""}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="font-medium whitespace-nowrap">PAN No. :</span>
          {isEdit ? (
            <input
              type="text"
              value={data.pan_no ?? ""}
              onChange={(e) =>
                onUpdateField?.("pan_no", e.target.value.toUpperCase())
              }
              placeholder="ABCDE1234F"
              maxLength={10}
              aria-label="PAN Number"
              title="Enter 10-character PAN in uppercase (e.g. ABCDE1234F)"
              className={`${inlineInputClass} font-semibold text-center uppercase tracking-wider`}
              style={{ width: "96px", borderBottom: "1px solid #000", fontSize: "10px" }}
            />
          ) : (
            <span
              className="font-semibold text-center uppercase tracking-wider px-1.5"
              style={{ borderBottom: "1px solid #000", minWidth: "86px" }}
            >
              {data.pan_no || ""}
            </span>
          )}
        </div>
      </div>

      {/* Header */}
      <div className="flex items-start gap-3 mb-2">
        <div className="shrink-0">
          <Image
            src="/punjab-teched-logo.png"
            alt="Punjab TechEd Logo"
            width={52}
            height={52}
            unoptimized
            style={{ width: "52px", height: "52px", objectFit: "contain" }}
          />
        </div>
        <div className="flex-1 pt-0.5">
          <div
            className="font-bold uppercase tracking-tight text-center"
            style={{ fontSize: "13.5px", letterSpacing: "0.01em" }}
          >
            THE PUNJAB STATE BOARD OF TECHNICAL EDUCATION &amp; INDUSTRIAL
            TRAINING
          </div>
          <div className="relative flex items-center justify-center mt-2">
            <div
              className="font-bold uppercase tracking-wider text-center"
              style={{ fontSize: "13px", letterSpacing: "0.08em" }}
            >
              {formHeading}
            </div>
            <div
              className="absolute right-0 font-bold uppercase"
              style={{
                backgroundColor: "#000000",
                color: "#ffffff",
                padding: "2px 10px",
                borderRadius: "4px",
                fontSize: "12.5px",
                letterSpacing: "0.04em",
              }}
            >
              {badgeLabel}
            </div>
          </div>
        </div>
      </div>

      {/* Tick instruction */}
      <div className="mb-1" style={{ fontSize: "10.5px" }}>
        Tick ( &#10003; ) which ever is relevant
      </div>

      {/* Practical / Theory / Examination held in Box */}
      <table
        className="w-full border-collapse mb-3"
        style={{ border: "1.5px solid #000" }}
      >
        <tbody>
          <tr>
            <td
              style={{
                borderRight: "1.5px solid #000",
                padding: "6px 10px",
                width: "24%",
              }}
            >
              <button
                type="button"
                disabled={!isEdit || isBillTypeLocked}
                onClick={() => onToggleBillType?.("practical")}
                title={
                  isBillTypeLocked
                    ? `Fixed to ${lockedBillType} for this proforma`
                    : undefined
                }
                className={`flex items-center gap-3 ${
                  isEdit && !isBillTypeLocked ? "cursor-pointer" : "cursor-default"
                } ${isEdit && isBillTypeLocked && !isPractical ? "opacity-45" : ""}`}
              >
                <span
                  className="inline-flex items-center justify-center font-bold"
                  style={{
                    width: "18px",
                    height: "18px",
                    border: "1.5px solid #000",
                    fontSize: "13px",
                  }}
                >
                  {isPractical ? "✓" : ""}
                </span>
                <span className="font-medium">Practical</span>
              </button>
            </td>
            <td
              style={{
                borderRight: "1.5px solid #000",
                padding: "6px 10px",
                width: "21%",
              }}
            >
              <button
                type="button"
                disabled={!isEdit || isBillTypeLocked}
                onClick={() => onToggleBillType?.("theory")}
                title={
                  isBillTypeLocked
                    ? `Fixed to ${lockedBillType} for this proforma`
                    : undefined
                }
                className={`flex items-center gap-3 ${
                  isEdit && !isBillTypeLocked ? "cursor-pointer" : "cursor-default"
                } ${isEdit && isBillTypeLocked && !isTheory ? "opacity-45" : ""}`}
              >
                <span
                  className="inline-flex items-center justify-center font-bold"
                  style={{
                    width: "18px",
                    height: "18px",
                    border: "1.5px solid #000",
                    fontSize: "13px",
                  }}
                >
                  {isTheory ? "✓" : ""}
                </span>
                <span className="font-medium">Theory</span>
              </button>
            </td>
            <td style={{ padding: "6px 10px", width: "55%" }}>
              <div className="flex items-baseline gap-2">
                <span className="whitespace-nowrap">Examination held in</span>
                <span
                  className="flex-1 font-semibold"
                  style={{
                    borderBottom: "1px solid #000",
                    minHeight: "16px",
                  }}
                >
                  {isEdit ? (
                    <select
                      value={data.exam_held_in}
                      onChange={(e) =>
                        onUpdateField?.("exam_held_in", e.target.value)
                      }
                      aria-label="Examination held in"
                      className={`${inlineInputClass} font-semibold cursor-pointer`}
                    >
                      <option value="">Select exam session</option>
                      {examHeldInOptions.map((session) => (
                        <option key={session} value={session}>
                          {session}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="px-1">{data.exam_held_in}</span>
                  )}
                </span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      {/* 1. Name & 2. Designation */}
      <div className="flex items-center gap-3 mb-2">
        <div className="flex items-center gap-2" style={{ width: "52%" }}>
          <span className="whitespace-nowrap">1. &nbsp; Name</span>
          <div
            className="flex-1 font-semibold flex items-center"
            style={{
              border: "1.2px solid #000",
              minHeight: "24px",
            }}
          >
            {isEdit ? (
              <input
                type="text"
                value={data.claimant_name}
                onChange={(e) =>
                  onUpdateField?.("claimant_name", e.target.value)
                }
                placeholder="Claimant Full Name *"
                title="Enter your full name as per bank / PAN records"
                className={`${inlineInputClass} font-semibold py-0.5 px-2`}
              />
            ) : (
              <span className="px-2">{data.claimant_name}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2" style={{ width: "48%" }}>
          <span className="whitespace-nowrap">2. &nbsp; Designation</span>
          <div
            className="flex-1 font-semibold flex items-center"
            style={{
              border: "1.2px solid #000",
              minHeight: "24px",
            }}
          >
            {isEdit ? (
              <select
                value={data.designation}
                onChange={(e) => onUpdateField?.("designation", e.target.value)}
                aria-label="Designation"
                title="Select your designation (Lecturer, Sr. Lecturer, or HOD)"
                className={`${inlineInputClass} font-semibold py-0.5 px-2 cursor-pointer`}
              >
                <option value="">Select designation</option>
                {designationOptions.map((desig) => (
                  <option key={desig} value={desig}>
                    {desig}
                  </option>
                ))}
              </select>
            ) : (
              <span className="px-2">{data.designation}</span>
            )}
          </div>
        </div>
      </div>

      {/* 3. Address */}
      <div className="flex items-start gap-2 mb-2">
        <div style={{ width: "33%", paddingTop: "2px" }}>
          <div>3. &nbsp; Address on which the payment</div>
          <div className="pl-5">
            to be sent <span className="italic">(one self addressed</span>
          </div>
          <div className="pl-5 italic">envelope to be attached)</div>
        </div>
        <div
          className="flex-1 font-medium whitespace-pre-wrap flex items-center"
          style={{
            border: "1.2px solid #000",
            minHeight: "46px",
          }}
        >
          <div className="px-2 py-1">
            {data.payment_address || FIXED_INSTITUTION}
          </div>
        </div>
      </div>

      {/* 4. Institution / Department / Retiree */}
      <div className="flex items-center gap-2 mb-2.5">
        <div className="whitespace-nowrap" style={{ width: "33%" }}>
          4. &nbsp; Institution / Department / Retiree
        </div>
        <div
          className="flex-1 font-medium flex items-center"
          style={{
            border: "1.2px solid #000",
            minHeight: "24px",
          }}
        >
          <span className="px-2">{data.institution || FIXED_INSTITUTION}</span>
        </div>
      </div>

      {/* 5. Particulars of work done */}
      <div className="mb-2">
        <div className="flex items-baseline gap-2">
          <span className="whitespace-nowrap">
            5. &nbsp; Particulars of work done :
          </span>
          <span className="whitespace-nowrap ml-1">From</span>
          <span
            className={`text-center font-medium flex-[1.4] min-w-[115px] ${
              workDateError ? "bg-red-50 ring-1 ring-red-500 rounded-xs" : ""
            }`}
            style={{
              borderBottom: "1px solid #000",
              minHeight: "16px",
            }}
            title={
              workDateError ??
              "Enter single date (15-12-2026), comma-separated dates, or ranges (15-12-2026, 21-12-2026 to 23-12-2026)"
            }
          >
            {isEdit ? (
              <DatePickerPopover
                value={data.work_from}
                onChange={(val) => onUpdateField?.("work_from", val)}
                allowRanges={true}
                placeholder="Date / Range"
                className="text-[10.5px]"
              />
            ) : (
              <span className="text-[10.5px] leading-tight">{data.work_from}</span>
            )}
          </span>
          <span className="whitespace-nowrap">To</span>
          <span
            className={`text-center font-medium flex-[1.4] min-w-[115px] ${
              workDateError ? "bg-red-50 ring-1 ring-red-500 rounded-xs" : ""
            }`}
            style={{
              borderBottom: "1px solid #000",
              minHeight: "16px",
            }}
            title={workDateError ?? "Optional end date or range (DD-MM-YYYY)"}
          >
            {isEdit ? (
              <DatePickerPopover
                value={data.work_to}
                onChange={(val) => onUpdateField?.("work_to", val)}
                allowRanges={true}
                placeholder="Date / Range"
                className="text-[10.5px]"
              />
            ) : (
              <span className="text-[10.5px] leading-tight">{data.work_to}</span>
            )}
          </span>
          <span className="whitespace-nowrap">No of days</span>
          <span
            className="text-center font-medium"
            style={{
              borderBottom: "1px solid #000",
              width: "70px",
              minHeight: "16px",
            }}
          >
            {isEdit ? (
              <input
                type="text"
                value={data.no_of_days}
                onChange={(e) => onUpdateField?.("no_of_days", e.target.value)}
                placeholder="e.g. 3"
                title="Auto-calculated from From/To dates; you can adjust if needed"
                className={`${inlineInputClass} text-center`}
              />
            ) : (
              data.no_of_days
            )}
          </span>
        </div>
        {workDateError && (
          <div className="no-print text-[10.5px] text-red-600 font-medium mt-0.5 pl-4">
            {workDateError}
          </div>
        )}
      </div>

      {/* Inline Row Count Controls (Edit Mode Only, Hidden in Print) */}
      {isEdit && (
        <div className="no-print flex flex-wrap items-center justify-between gap-2 bg-[#f4f6f9] border border-[#d3d9e2] rounded px-2.5 py-1 mb-1.5 text-xs text-[#152033]">
          <div className="flex items-center gap-2">
            <span className="font-medium">Number of rows:</span>
            <input
              type="number"
              min={10}
              max={50}
              value={data.items.length}
              onChange={(e) => {
                const count = Number.parseInt(e.target.value, 10);
                if (Number.isFinite(count) && count >= 10 && count <= 50) {
                  onSetRowCount?.(count);
                }
              }}
              className="w-14 px-1.5 py-0.5 bg-white border border-[#b8c2d0] rounded text-center font-semibold tabular-nums"
            />
            <span className="text-[10.5px] text-[#475569] hidden sm:inline">
              Min 10 rows · Select at most 1 shift (M/E) per row · Rate &amp;
              Amount auto-calculate
            </span>
          </div>
          <button
            type="button"
            onClick={onAddRow}
            className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-[#0a1a78] text-white rounded hover:bg-[#07135c] font-medium cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            Add row
          </button>
        </div>
      )}

      {/* Main Examination Work Table with Left Vertical Verification Text */}
      <div className="flex items-stretch gap-1.5 mb-4">
        <div className="w-4 shrink-0 flex items-center justify-center">
          <div
            className="font-semibold whitespace-nowrap select-none"
            style={{
              writingMode: "vertical-rl",
              transform: "rotate(180deg)",
              fontSize: "11px",
              letterSpacing: "0.02em",
            }}
          >
            Verified for Rs. ................................................
          </div>
        </div>
        <table
          className="flex-1 w-full border-collapse"
          style={{ border: "1.5px solid #000", fontSize: "11px" }}
        >
        <thead>
          <tr>
            <th
              rowSpan={2}
              className="font-semibold text-center align-middle"
              style={{ border: "1px solid #000", padding: "3px 4px", width: "5%" }}
            >
              S N.
            </th>
            <th
              rowSpan={2}
              className="font-semibold text-center align-middle"
              style={{ border: "1px solid #000", padding: "3px 4px", width: "12%" }}
            >
              Date
            </th>
            <th
              colSpan={2}
              className="font-semibold text-center align-middle"
              style={{ border: "1px solid #000", padding: "2px 4px", width: "8%" }}
            >
              Shift
            </th>
            <th
              rowSpan={2}
              className="font-semibold text-center align-middle"
              style={{ border: "1px solid #000", padding: "3px 4px", width: "31%" }}
            >
              Subject
            </th>
            <th
              rowSpan={2}
              className="font-semibold text-center align-middle"
              style={{ border: "1px solid #000", padding: "3px 4px", width: "13%" }}
            >
              Class
            </th>
            <th
              rowSpan={2}
              className="font-semibold text-center align-middle leading-tight"
              style={{ border: "1px solid #000", padding: "3px 4px", width: "10%" }}
            >
              No.of
              <br />
              Students
            </th>
            <th
              rowSpan={2}
              className="font-semibold text-center align-middle"
              style={{ border: "1px solid #000", padding: "3px 4px", width: "10%" }}
            >
              Rate
            </th>
            <th
              rowSpan={2}
              className="font-semibold text-center align-middle"
              style={{ border: "1px solid #000", padding: "3px 4px", width: "11%" }}
            >
              Amount
            </th>
          </tr>
          <tr>
            <th
              className="font-semibold text-center"
              style={{ border: "1px solid #000", padding: "1px 3px", width: "4%" }}
            >
              M
            </th>
            <th
              className="font-semibold text-center"
              style={{ border: "1px solid #000", padding: "1px 3px", width: "4%" }}
            >
              E
            </th>
          </tr>
        </thead>
        <tbody>
          {displayRows.map((row, index) => (
            <ProformaTableRow
              key={index}
              row={row}
              index={index}
              printSerial={printSerials[index] ?? null}
              isEdit={isEdit}
              canRemove={data.items.length > 10}
              defaultRate={defaultRate}
              subjectOptions={subjectOptions}
              classOptions={classOptions}
              onUpdateItem={onUpdateItem}
              onRemoveRow={onRemoveRow}
            />
          ))}
        </tbody>
        <tfoot>
          <tr style={{ height: "26px" }} className="print:break-inside-avoid">
            <td
              colSpan={7}
              style={{ border: "1px solid #000", padding: "2px 4px" }}
            />
            <td
              className="text-right align-middle font-bold whitespace-nowrap"
              style={{ border: "1px solid #000", padding: "2px 4px" }}
            >
              Sub Total
            </td>
            <td
              className="text-right align-middle font-bold tabular-nums"
              style={{ border: "1px solid #000", padding: "2px 4px" }}
            >
              <span className="px-1">
                {isEdit
                  ? formatMoney(itemsSubTotal) || "0.00"
                  : formatMoney(itemsSubTotal)}
              </span>
            </td>
          </tr>
        </tfoot>
        </table>
      </div>

      {/* 6. Bus fare */}
      <div className="mb-3">
        <div className="flex items-baseline gap-2 mb-2">
          <span className="whitespace-nowrap" style={{ width: "92px" }}>
            6. &nbsp; Bus fare
          </span>
          <span className="whitespace-nowrap">i) from</span>
          <span
            className="flex-1 text-center"
            style={{ borderBottom: "1px solid #000", minHeight: "16px" }}
          >
            {isEdit ? (
              <input
                type="text"
                value={data.bus_fare_1_from}
                onChange={(e) =>
                  onUpdateField?.("bus_fare_1_from", e.target.value)
                }
                placeholder="Origin"
                className={`${inlineInputClass} text-center`}
              />
            ) : (
              data.bus_fare_1_from
            )}
          </span>
          <span className="whitespace-nowrap">to</span>
          <span
            className="flex-1 text-center"
            style={{ borderBottom: "1px solid #000", minHeight: "16px" }}
          >
            {isEdit ? (
              <input
                type="text"
                value={data.bus_fare_1_to}
                onChange={(e) =>
                  onUpdateField?.("bus_fare_1_to", e.target.value)
                }
                placeholder="Destination"
                className={`${inlineInputClass} text-center`}
              />
            ) : (
              data.bus_fare_1_to
            )}
          </span>
          <span className="whitespace-nowrap ml-2">Rs.</span>
          <span
            className="text-right font-medium"
            style={{
              borderBottom: "1px solid #000",
              width: "110px",
              minHeight: "16px",
            }}
          >
            {isEdit ? (
              <input
                type="number"
                min="0"
                step="0.01"
                value={data.bus_fare_1_amount || ""}
                onChange={(e) =>
                  onUpdateField?.(
                    "bus_fare_1_amount",
                    Number.parseFloat(e.target.value) || 0
                  )
                }
                placeholder="0.00"
                className={`${inlineInputClass} text-right font-medium`}
              />
            ) : (
              <span className="px-1">{formatMoney(data.bus_fare_1_amount)}</span>
            )}
          </span>
        </div>

        <div className="flex items-baseline gap-2">
          <span style={{ width: "92px" }} />
          <span className="whitespace-nowrap">ii) from</span>
          <span
            className="flex-1 text-center"
            style={{ borderBottom: "1px solid #000", minHeight: "16px" }}
          >
            {isEdit ? (
              <input
                type="text"
                value={data.bus_fare_2_from}
                onChange={(e) =>
                  onUpdateField?.("bus_fare_2_from", e.target.value)
                }
                placeholder="Origin"
                className={`${inlineInputClass} text-center`}
              />
            ) : (
              data.bus_fare_2_from
            )}
          </span>
          <span className="whitespace-nowrap">to</span>
          <span
            className="flex-1 text-center"
            style={{ borderBottom: "1px solid #000", minHeight: "16px" }}
          >
            {isEdit ? (
              <input
                type="text"
                value={data.bus_fare_2_to}
                onChange={(e) =>
                  onUpdateField?.("bus_fare_2_to", e.target.value)
                }
                placeholder="Destination"
                className={`${inlineInputClass} text-center`}
              />
            ) : (
              data.bus_fare_2_to
            )}
          </span>
          <span className="whitespace-nowrap ml-2">Rs.</span>
          <span
            className="text-right font-medium"
            style={{
              borderBottom: "1px solid #000",
              width: "110px",
              minHeight: "16px",
            }}
          >
            {isEdit ? (
              <input
                type="number"
                min="0"
                step="0.01"
                value={data.bus_fare_2_amount || ""}
                onChange={(e) =>
                  onUpdateField?.(
                    "bus_fare_2_amount",
                    Number.parseFloat(e.target.value) || 0
                  )
                }
                placeholder="0.00"
                className={`${inlineInputClass} text-right font-medium`}
              />
            ) : (
              <span className="px-1">{formatMoney(data.bus_fare_2_amount)}</span>
            )}
          </span>
        </div>
      </div>

      {/* 7. Any other expenses */}
      <div className="mb-3">
        <div className="flex items-baseline justify-between mb-1.5">
          <span>7. &nbsp; Any other expenses (Detail to be given)</span>
          <div className="flex items-baseline gap-2">
            <span>Rs.</span>
            <span
              className="text-right font-medium"
              style={{
                borderBottom: "1px solid #000",
                width: "110px",
                minHeight: "16px",
              }}
            >
              {isEdit ? (
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={data.other_expenses_amount || ""}
                  onChange={(e) =>
                    onUpdateField?.(
                      "other_expenses_amount",
                      Number.parseFloat(e.target.value) || 0
                    )
                  }
                  placeholder="0.00"
                  className={`${inlineInputClass} text-right font-medium`}
                />
              ) : (
                <span className="px-1">
                  {formatMoney(data.other_expenses_amount)}
                </span>
              )}
            </span>
          </div>
        </div>
        <div className="pl-7 space-y-1.5">
          <div className="flex items-baseline gap-2">
            <span className="w-5">i)</span>
            <span
              className="flex-1"
              style={{
                borderBottom:
                  isEdit || data.other_expense_1_detail
                    ? "1px solid #000"
                    : "none",
                minHeight: "15px",
              }}
            >
              {isEdit ? (
                <input
                  type="text"
                  value={data.other_expense_1_detail}
                  onChange={(e) =>
                    onUpdateField?.("other_expense_1_detail", e.target.value)
                  }
                  placeholder="Expense detail (optional)"
                  className={inlineInputClass}
                />
              ) : (
                <span className="px-1">{data.other_expense_1_detail}</span>
              )}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="w-5">ii)</span>
            <span
              className="flex-1"
              style={{
                borderBottom:
                  isEdit || data.other_expense_2_detail
                    ? "1px solid #000"
                    : "none",
                minHeight: "15px",
              }}
            >
              {isEdit ? (
                <input
                  type="text"
                  value={data.other_expense_2_detail}
                  onChange={(e) =>
                    onUpdateField?.("other_expense_2_detail", e.target.value)
                  }
                  placeholder="Expense detail (optional)"
                  className={inlineInputClass}
                />
              ) : (
                <span className="px-1">{data.other_expense_2_detail}</span>
              )}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="w-5">iii)</span>
            <span
              className="flex-1"
              style={{
                borderBottom:
                  isEdit || data.other_expense_3_detail
                    ? "1px solid #000"
                    : "none",
                minHeight: "15px",
              }}
            >
              {isEdit ? (
                <input
                  type="text"
                  value={data.other_expense_3_detail}
                  onChange={(e) =>
                    onUpdateField?.("other_expense_3_detail", e.target.value)
                  }
                  placeholder="Expense detail (optional)"
                  className={inlineInputClass}
                />
              ) : (
                <span className="px-1">{data.other_expense_3_detail}</span>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* 8. Totals (in figure also) */}
      <div className="mb-6 print:break-inside-avoid">
        <div className="flex items-baseline justify-between">
          <span className="font-medium">8. &nbsp; Totals (in figure also)</span>
          <div className="flex items-baseline gap-1">
            <span className="font-semibold">Rs.</span>
            <span
              title="Auto-calculated total (non-editable)"
              className="text-left font-bold pl-1 pr-2 tabular-nums select-none"
              style={{
                borderBottom: "1.5px solid #000",
                minWidth: "100px",
                minHeight: "17px",
              }}
            >
              {formatTotalClose(data.total_amount) || (isEdit ? "0 /-" : "")}
            </span>
          </div>
        </div>
        {(isEdit || data.total_in_words) && (
          <div className="pl-7 mt-1.5 flex items-baseline gap-2 text-[11px] font-medium">
            <span className="whitespace-nowrap">In words:</span>
            <span className="underline">
              {data.total_in_words || (isEdit ? "Rupees Zero Only" : "")}
            </span>
          </div>
        )}
      </div>

      {/* Footer Signatures */}
      <div className="mt-10 print:break-inside-avoid">
        <div className="flex items-baseline justify-between mb-5">
        <div className="flex items-baseline gap-1.5" style={{ width: "30%" }}>
          <span>Date :</span>
          <span
            className={`flex-1 ${
              footerDateError ? "bg-red-50 ring-1 ring-red-500 rounded-xs" : ""
            }`}
            style={{
              borderBottom: isEdit || data.bill_date ? "1px solid #000" : "none",
              minHeight: "16px",
            }}
            title={footerDateError ?? undefined}
          >
            {isEdit ? (
              <DatePickerPopover
                value={data.bill_date}
                onChange={(val) => onUpdateField?.("bill_date", val)}
                placeholder="DD/MM/YYYY"
                align="left"
                className="text-[11px]"
              />
            ) : (
              <span className="px-1">{data.bill_date}</span>
            )}
          </span>
        </div>
        <div className="font-bold text-center" style={{ width: "35%" }}>
          Verified by the Principal
        </div>
        <div className="font-bold text-right" style={{ width: "35%" }}>
          Signature of Claimant
        </div>
      </div>

      {/* Bill passed for Rs. */}
      <div className="pl-5 flex items-baseline gap-2 font-bold">
        <span>Bill passed for Rs.</span>
        <span
          style={{
            borderBottom: "1.5px solid #000",
            minWidth: "130px",
            minHeight: "16px",
          }}
        >
          {isEdit ? (
            <input
              type="text"
              value={data.bill_passed_for}
              onChange={(e) =>
                onUpdateField?.("bill_passed_for", e.target.value)
              }
              placeholder="(Office use)"
              className={`${inlineInputClass} font-bold`}
            />
          ) : (
            <span className="px-2">{data.bill_passed_for}</span>
          )}
        </span>
      </div>
      </div>
    </div>
  );
});
