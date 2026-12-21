import type { BillItemInput } from "./types";

export const DESIGNATION_OPTIONS: readonly string[] = [
  "Lecturer",
  "Sr. Lecturer",
  "HOD",
];
export const FIXED_INSTITUTION = "Govt. Polytechnic College, Bathinda";

export const INR_FORMATTER = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

export function formatINR(amount: number): string {
  return INR_FORMATTER.format(amount || 0);
}

export function formatMoney(value: number | null | undefined): string {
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

export function formatTotalClose(value: number | null | undefined): string {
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

export function isBillRowEmpty(row: BillItemInput | null | undefined): boolean {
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
