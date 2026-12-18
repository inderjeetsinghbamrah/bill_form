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

/** Validates Field 5 (From / To) dates and ensures To >= From. */
export function validateWorkFromTo(fromStr: string, toStr: string): string | null {
  const fromTrim = fromStr.trim();
  const toTrim = toStr.trim();

  const fromDate = fromTrim ? parseCalendarDate(fromTrim) : null;
  if (fromTrim && !fromDate) {
    return `Particulars of work done: Invalid "From" date "${fromTrim}" (use DD/MM/YYYY).`;
  }

  const toDate = toTrim ? parseCalendarDate(toTrim) : null;
  if (toTrim && !toDate) {
    return `Particulars of work done: Invalid "To" date "${toTrim}" (use DD/MM/YYYY).`;
  }

  if (fromDate && toDate && toDate.getTime() < fromDate.getTime()) {
    return `Particulars of work done: "To" date (${toTrim}) cannot be earlier than "From" date (${fromTrim}).`;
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
