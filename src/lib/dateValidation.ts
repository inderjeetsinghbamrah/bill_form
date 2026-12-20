/** Parses DD/MM/YYYY or DD-MM-YYYY into a UTC Date, or returns null if invalid. */
export function parseCalendarDate(input: string): Date | null {
  const trimmed = input.trim();
  const match = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (!match) return null;

  const day = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const year = Number.parseInt(match[3], 10);

  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

function extractDateBounds(
  value: string
): { min: Date; max: Date } | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  let min: Date | null = null;
  let max: Date | null = null;

  for (const seg of trimmed.split(",")) {
    const parts = seg.trim().split(/\s+to\s+/i);
    for (const part of parts) {
      const d = parseCalendarDate(part);
      if (!d) return null;
      if (!min || d.getTime() < min.getTime()) min = d;
      if (!max || d.getTime() > max.getTime()) max = d;
    }
  }

  return min && max ? { min, max } : null;
}

/** Validates Field 5 (From / To) single dates, comma-separated dates, and "to" ranges. */
export function validateWorkFromTo(fromStr: string, toStr: string): string | null {
  const fromTrim = fromStr.trim();
  const toTrim = toStr.trim();

  const fromErr = validateDateExpression(
    fromTrim,
    'Particulars of work done ("From")'
  );
  if (fromErr) return fromErr;

  const toErr = validateDateExpression(
    toTrim,
    'Particulars of work done ("To")'
  );
  if (toErr) return toErr;

  if (fromTrim && toTrim) {
    const fromBounds = extractDateBounds(fromTrim);
    const toBounds = extractDateBounds(toTrim);
    if (
      fromBounds &&
      toBounds &&
      (toBounds.min.getTime() < fromBounds.min.getTime() ||
        toBounds.max.getTime() < fromBounds.max.getTime())
    ) {
      return `Particulars of work done: "To" date (${toTrim}) cannot be earlier than "From" date (${fromTrim}).`;
    }
  }

  return null;
}

/**
 * Validates a comma-separated list of single dates or "DD/MM/YYYY to DD/MM/YYYY" ranges.
 * Returns an error message or null if valid.
 */
export function validateDateExpression(
  value: string,
  fieldLabel: string
): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const segments = trimmed.split(",").map((s) => s.trim());
  for (const seg of segments) {
    if (!seg) {
      return `${fieldLabel}: Empty date entry around comma.`;
    }
    const rangeParts = seg.split(/\s+to\s+/i);
    if (rangeParts.length === 1) {
      if (!parseCalendarDate(rangeParts[0])) {
        return `${fieldLabel}: Invalid date "${seg}" (use DD/MM/YYYY).`;
      }
    } else if (rangeParts.length === 2) {
      const start = parseCalendarDate(rangeParts[0]);
      const end = parseCalendarDate(rangeParts[1]);
      if (!start) {
        return `${fieldLabel}: Invalid start date "${rangeParts[0].trim()}" in range.`;
      }
      if (!end) {
        return `${fieldLabel}: Invalid end date "${rangeParts[1].trim()}" in range.`;
      }
      if (end.getTime() < start.getTime()) {
        return `${fieldLabel}: End date (${rangeParts[1].trim()}) cannot be earlier than start date (${rangeParts[0].trim()}).`;
      }
    } else {
      return `${fieldLabel}: Invalid range format "${seg}".`;
    }
  }

  return null;
}

/** Validates all date fields on a bill form; returns list of error messages. */
export function validateBillDates(input: {
  work_from: string;
  work_to: string;
  bill_date: string;
  items: { exam_date: string }[];
}): string[] {
  const errors: string[] = [];

  const workErr = validateWorkFromTo(input.work_from, input.work_to);
  if (workErr) errors.push(workErr);

  input.items.forEach((item, idx) => {
    const rowErr = validateDateExpression(
      item.exam_date,
      `Row ${idx + 1} Date`
    );
    if (rowErr) errors.push(rowErr);
  });

  if (input.bill_date.trim() && !parseCalendarDate(input.bill_date)) {
    errors.push(
      `Footer Date: Invalid date "${input.bill_date.trim()}" (use DD/MM/YYYY).`
    );
  }

  return errors;
}

const DAY_MS = 86_400_000;
const MAX_EXPAND_DAYS = 3660;

function parseSegments(value: string): { start: Date; end: Date }[] | null {
  const trimmed = value.trim();
  if (!trimmed) return [];

  const segments: { start: Date; end: Date }[] = [];
  for (const rawSeg of trimmed.split(",")) {
    const seg = rawSeg.trim();
    if (!seg) return null;
    const parts = seg.split(/\s+to\s+/i);
    if (parts.length === 1) {
      const d = parseCalendarDate(parts[0]);
      if (!d) return null;
      segments.push({ start: d, end: d });
    } else if (parts.length === 2) {
      const start = parseCalendarDate(parts[0]);
      const end = parseCalendarDate(parts[1]);
      if (!start || !end || end.getTime() < start.getTime()) return null;
      segments.push({ start, end });
    } else {
      return null;
    }
  }
  return segments;
}

/**
 * Calculates inclusive number of unique working days from Field 5 (From / To).
 * - Single From + Single To -> inclusive span (e.g. 15-12-2026 to 18-12-2026 = 4).
 * - Comma-separated dates and/or "to" ranges -> unique calendar days across all segments.
 * Returns null if dates are empty or invalid.
 */
export function calculateWorkDays(fromStr: string, toStr: string): number | null {
  const fromSegs = parseSegments(fromStr);
  const toSegs = parseSegments(toStr);
  if (!fromSegs || !toSegs) return null;
  if (fromSegs.length === 0 && toSegs.length === 0) return null;

  // Classic single "From" date + single "To" date -> inclusive range
  if (
    fromSegs.length === 1 &&
    toSegs.length === 1 &&
    fromSegs[0].start.getTime() === fromSegs[0].end.getTime() &&
    toSegs[0].start.getTime() === toSegs[0].end.getTime()
  ) {
    const startMs = fromSegs[0].start.getTime();
    const endMs = toSegs[0].start.getTime();
    if (endMs < startMs) return null;
    const diff = Math.round((endMs - startMs) / DAY_MS) + 1;
    return diff <= MAX_EXPAND_DAYS ? diff : null;
  }

  // Multi-date / range expression -> count unique calendar days
  const uniqueDays = new Set<number>();
  for (const seg of [...fromSegs, ...toSegs]) {
    const startDay = Math.round(seg.start.getTime() / DAY_MS);
    const endDay = Math.round(seg.end.getTime() / DAY_MS);
    if (endDay - startDay + 1 > MAX_EXPAND_DAYS) return null;
    for (let day = startDay; day <= endDay; day++) {
      uniqueDays.add(day);
      if (uniqueDays.size > MAX_EXPAND_DAYS) return null;
    }
  }

  return uniqueDays.size;
}
