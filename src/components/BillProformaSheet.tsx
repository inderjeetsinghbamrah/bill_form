"use client";

import React from "react";
import { Plus, Trash2 } from "lucide-react";
import type { BillFormInput, BillItemInput } from "@/lib/types";
import {
  parseCalendarDate,
  validateDateExpression,
  validateWorkFromTo,
} from "@/lib/dateValidation";
import { SubjectCombobox } from "./SubjectCombobox";
import { DatePickerPopover } from "./DatePickerPopover";

interface BillProformaSheetProps {
  data: BillFormInput;
  mode: "edit" | "preview";
  subjectOptions: string[];
  autoTotal: boolean;
  onToggleAutoTotal?: (val: boolean) => void;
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

const MIN_PRINT_ROWS = 10;

export function BillProformaSheet({
  data,
  mode,
  subjectOptions,
  autoTotal,
  onToggleAutoTotal,
  onToggleBillType,
  onUpdateField,
  onUpdateItem,
  onAddRow,
  onRemoveRow,
  onSetRowCount,
}: BillProformaSheetProps) {
  const isEdit = mode === "edit";
  const isPractical =
    data.bill_type === "practical" || data.bill_type === "both";
  const isTheory = data.bill_type === "theory" || data.bill_type === "both";

  const workDateError = isEdit
    ? validateWorkFromTo(data.work_from, data.work_to)
    : null;
  const footerDateError =
    isEdit && data.bill_date.trim() && !parseCalendarDate(data.bill_date)
      ? "Invalid date (use DD/MM/YYYY)"
      : null;

  const displayRows: (BillItemInput | null)[] = [...data.items];
  if (!isEdit) {
    while (displayRows.length < MIN_PRINT_ROWS) {
      displayRows.push(null);
    }
  }

  const inlineInputClass =
    "w-full bg-blue-50/40 focus:bg-blue-50 outline-none px-1 text-black placeholder:text-slate-400";

  return (
    <div
      id="proforma-print-sheet"
      className="bg-white text-black mx-auto shadow-md border border-slate-300 print:border-0 print:shadow-none"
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
      {/* Header */}
      <div className="flex items-start gap-3 mb-2">
        <div className="shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/punjab-teched-logo.png"
            alt="Punjab TechEd Logo"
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
              PRACTICAL EXAMINATION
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
              BILL FORM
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
                disabled={!isEdit}
                onClick={() => onToggleBillType?.("practical")}
                className={`flex items-center gap-3 ${
                  isEdit ? "cursor-pointer" : "cursor-default"
                }`}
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
                disabled={!isEdit}
                onClick={() => onToggleBillType?.("theory")}
                className={`flex items-center gap-3 ${
                  isEdit ? "cursor-pointer" : "cursor-default"
                }`}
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
                    <input
                      type="text"
                      value={data.exam_held_in}
                      onChange={(e) =>
                        onUpdateField?.("exam_held_in", e.target.value)
                      }
                      placeholder="e.g. May / June 2026"
                      className={`${inlineInputClass} font-semibold`}
                    />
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
              <input
                type="text"
                value={data.designation}
                onChange={(e) => onUpdateField?.("designation", e.target.value)}
                placeholder="e.g. Lecturer"
                className={`${inlineInputClass} font-semibold py-0.5 px-2`}
              />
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
          className="flex-1 font-medium whitespace-pre-wrap"
          style={{
            border: "1.2px solid #000",
            minHeight: "46px",
          }}
        >
          {isEdit ? (
            <textarea
              rows={2}
              value={data.payment_address}
              onChange={(e) =>
                onUpdateField?.("payment_address", e.target.value)
              }
              placeholder="Complete postal address for payment"
              className={`${inlineInputClass} py-1 px-2 resize-none`}
            />
          ) : (
            <div className="px-2 py-1">{data.payment_address}</div>
          )}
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
          {isEdit ? (
            <input
              type="text"
              value={data.institution}
              onChange={(e) => onUpdateField?.("institution", e.target.value)}
              placeholder="Institution / Department / Retiree"
              className={`${inlineInputClass} py-0.5 px-2`}
            />
          ) : (
            <span className="px-2">{data.institution}</span>
          )}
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
            className={`text-center font-medium ${
              workDateError ? "bg-red-50 ring-1 ring-red-500 rounded-xs" : ""
            }`}
            style={{
              borderBottom: "1px solid #000",
              width: isEdit ? "115px" : "95px",
              minHeight: "16px",
            }}
            title={workDateError ?? undefined}
          >
            {isEdit ? (
              <DatePickerPopover
                value={data.work_from}
                onChange={(val) => onUpdateField?.("work_from", val)}
                placeholder="DD/MM/YYYY"
                className="text-[11px]"
              />
            ) : (
              data.work_from
            )}
          </span>
          <span className="whitespace-nowrap">To</span>
          <span
            className={`text-center font-medium ${
              workDateError ? "bg-red-50 ring-1 ring-red-500 rounded-xs" : ""
            }`}
            style={{
              borderBottom: "1px solid #000",
              width: isEdit ? "115px" : "95px",
              minHeight: "16px",
            }}
            title={workDateError ?? undefined}
          >
            {isEdit ? (
              <DatePickerPopover
                value={data.work_to}
                onChange={(val) => onUpdateField?.("work_to", val)}
                placeholder="DD/MM/YYYY"
                className="text-[11px]"
              />
            ) : (
              data.work_to
            )}
          </span>
          <span className="whitespace-nowrap">No of days</span>
          <span
            className="flex-1 text-center font-medium"
            style={{
              borderBottom: "1px solid #000",
              minHeight: "16px",
            }}
          >
            {isEdit ? (
              <input
                type="text"
                value={data.no_of_days}
                onChange={(e) => onUpdateField?.("no_of_days", e.target.value)}
                placeholder="e.g. 3"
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
        <div className="no-print flex items-center justify-between bg-slate-50 border border-slate-200 rounded px-2.5 py-1 mb-1.5 text-xs text-slate-700">
          <div className="flex items-center gap-2">
            <span className="font-medium">Number of rows:</span>
            <input
              type="number"
              min={1}
              max={50}
              value={data.items.length}
              onChange={(e) => {
                const count = Number.parseInt(e.target.value, 10);
                if (Number.isFinite(count) && count >= 1 && count <= 50) {
                  onSetRowCount?.(count);
                }
              }}
              className="w-14 px-1.5 py-0.5 bg-white border border-slate-300 rounded text-center font-semibold"
            />
          </div>
          <button
            type="button"
            onClick={onAddRow}
            className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#0A1F68] text-white rounded hover:bg-[#08174f] font-medium cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            Add Row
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
          {displayRows.map((row, index) => {
            const hasAnyValue =
              row &&
              (row.exam_date ||
                row.shift_m ||
                row.shift_e ||
                row.subject ||
                row.subject_code ||
                row.class_name ||
                row.no_of_students !== null ||
                row.rate !== null ||
                row.amount !== null);

            return (
              <tr key={index} style={{ height: "25px" }} className="group">
                <td
                  className="text-center align-middle"
                  style={{ border: "1px solid #000", padding: "2px 3px" }}
                >
                  {isEdit ? index + 1 : hasAnyValue ? index + 1 : ""}
                </td>
                <td
                  className={`text-center align-middle whitespace-normal break-words ${
                    isEdit &&
                    row &&
                    validateDateExpression(row.exam_date, `Row ${index + 1}`)
                      ? "bg-red-50 ring-1 ring-inset ring-red-500"
                      : ""
                  }`}
                  style={{ border: "1px solid #000", padding: "1px 2px" }}
                  title={
                    isEdit && row
                      ? validateDateExpression(
                          row.exam_date,
                          `Row ${index + 1}`
                        ) ?? undefined
                      : undefined
                  }
                >
                  {isEdit && row ? (
                    <DatePickerPopover
                      value={row.exam_date}
                      onChange={(val) =>
                        onUpdateItem?.(index, { exam_date: val })
                      }
                      allowRanges={true}
                      placeholder="Date / Range"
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
                        onUpdateItem?.(index, { shift_m: !row.shift_m })
                      }
                      className="w-full h-5 flex items-center justify-center bg-blue-50/40 hover:bg-blue-100 cursor-pointer font-bold"
                      title="Toggle Morning Shift"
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
                        onUpdateItem?.(index, { shift_e: !row.shift_e })
                      }
                      className="w-full h-5 flex items-center justify-center bg-blue-50/40 hover:bg-blue-100 cursor-pointer font-bold"
                      title="Toggle Evening Shift"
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
                          onChange={(val) =>
                            onUpdateItem?.(index, { subject: val })
                          }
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
                        className="w-12 shrink-0 bg-blue-50/40 focus:bg-blue-50 outline-none border-l border-slate-300 px-1 py-0.5 text-[10.5px] text-center text-black placeholder:text-slate-400"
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
                    <input
                      type="text"
                      value={row.class_name}
                      onChange={(e) =>
                        onUpdateItem?.(index, { class_name: e.target.value })
                      }
                      placeholder="Class"
                      className={`${inlineInputClass} text-center text-[11px]`}
                    />
                  ) : (
                    row?.class_name ?? ""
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
                      className={`${inlineInputClass} text-center text-[11px]`}
                    />
                  ) : (
                    row?.no_of_students ?? ""
                  )}
                </td>
                <td
                  className="text-right align-middle"
                  style={{ border: "1px solid #000", padding: "1px 2px" }}
                >
                  {isEdit && row ? (
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={row.rate ?? ""}
                      onChange={(e) =>
                        onUpdateItem?.(
                          index,
                          {
                            rate:
                              e.target.value === ""
                                ? null
                                : Number.parseFloat(e.target.value),
                          },
                          true
                        )
                      }
                      placeholder="0.00"
                      className={`${inlineInputClass} text-right text-[11px]`}
                    />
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
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={row.amount ?? ""}
                        onChange={(e) =>
                          onUpdateItem?.(index, {
                            amount:
                              e.target.value === ""
                                ? null
                                : Number.parseFloat(e.target.value),
                          })
                        }
                        placeholder="0.00"
                        className={`${inlineInputClass} text-right font-medium text-[11px]`}
                      />
                      {data.items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onRemoveRow?.(index)}
                          title="Remove row"
                          className="no-print ml-0.5 text-slate-300 hover:text-red-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className="px-1">{formatMoney(row?.amount)}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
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
      <div className="mb-8">
        <div className="flex items-baseline justify-between">
          <div className="flex items-center gap-3">
            <span className="font-medium">
              8. &nbsp; Totals (in figure also)
            </span>
            {isEdit && (
              <label className="no-print inline-flex items-center gap-1 text-[10.5px] text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoTotal}
                  onChange={(e) => onToggleAutoTotal?.(e.target.checked)}
                  className="accent-[#0A1F68]"
                />
                Auto-sum
              </label>
            )}
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-semibold">Rs.</span>
            <span
              className="text-right font-bold"
              style={{
                borderBottom: "1.5px solid #000",
                width: "110px",
                minHeight: "17px",
              }}
            >
              {isEdit ? (
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={data.total_amount || ""}
                  onChange={(e) => {
                    onToggleAutoTotal?.(false);
                    onUpdateField?.(
                      "total_amount",
                      Number.parseFloat(e.target.value) || 0
                    );
                  }}
                  placeholder="0.00"
                  className={`${inlineInputClass} text-right font-bold`}
                />
              ) : (
                <span className="px-1">{formatMoney(data.total_amount)}</span>
              )}
            </span>
          </div>
        </div>
        {(isEdit || data.total_in_words) && (
          <div className="pl-7 mt-1.5 flex items-baseline gap-2 text-[11px] font-medium">
            <span className="whitespace-nowrap">In words:</span>
            {isEdit ? (
              <input
                type="text"
                value={data.total_in_words}
                onChange={(e) => {
                  onToggleAutoTotal?.(false);
                  onUpdateField?.("total_in_words", e.target.value);
                }}
                placeholder="Rupees ... Only"
                className={`${inlineInputClass} underline`}
              />
            ) : (
              <span className="underline">{data.total_in_words}</span>
            )}
          </div>
        )}
      </div>

      {/* Footer Signatures */}
      <div className="flex items-baseline justify-between mt-10 mb-5">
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
  );
}
