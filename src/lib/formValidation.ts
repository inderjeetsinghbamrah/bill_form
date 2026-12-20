import type { BillFormInput } from "./types";

export const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,62}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const CLASS_CODE_REGEX = /^[A-Z0-9][A-Z0-9-]{1,39}$/;
export const SUBJECT_CODE_REGEX = /^[A-Za-z0-9][A-Za-z0-9\-/.]{1,39}$/;
export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const HAS_LETTER_REGEX = /[A-Za-z]/;
export const MAX_TWO_DECIMALS_REGEX = /^\d+(?:\.\d{1,2})?$/;
export const SORT_ORDER_MIN = -9999;
export const SORT_ORDER_MAX = 99999;
export const MAX_RATE = 1_000_000;
export const MAX_BILL_AMOUNT = 10_000_000;
export const MAX_BILL_ROWS = 50;

export type FieldErrors<K extends string = string> = Partial<Record<K, string>>;

export function parseStrictInteger(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^-?\d+$/.test(trimmed)) return null;
  const num = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(num) ? num : null;
}

export function validateSortOrder(raw: string): {
  value: number | null;
  error: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { value: 100, error: null };
  const parsed = parseStrictInteger(trimmed);
  if (parsed === null || parsed < SORT_ORDER_MIN || parsed > SORT_ORDER_MAX) {
    return {
      value: null,
      error: `Enter a whole number (${SORT_ORDER_MIN} to ${SORT_ORDER_MAX}).`,
    };
  }
  return { value: parsed, error: null };
}

export function validateOptionalRate(raw: string): {
  value: number | null;
  error: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { value: null, error: null };
  if (!MAX_TWO_DECIMALS_REGEX.test(trimmed)) {
    const numCheck = Number(trimmed);
    if (!Number.isFinite(numCheck) || numCheck < 0) {
      return { value: null, error: "Enter a non-negative rate." };
    }
    return { value: null, error: "Rate can have at most 2 decimal places." };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0 || num > MAX_RATE) {
    return {
      value: null,
      error: `Enter a rate between 0 and ${MAX_RATE.toLocaleString("en-IN")}.`,
    };
  }
  return { value: Math.round(num * 100) / 100, error: null };
}

export function validateLoginFields(email: string, password: string): FieldErrors<"email" | "password"> {
  const errors: FieldErrors<"email" | "password"> = {};
  const trimmedEmail = email.trim();
  if (!trimmedEmail) {
    errors.email = "Enter your email address.";
  } else if (!EMAIL_REGEX.test(trimmedEmail)) {
    errors.email = "Enter a valid email address.";
  }
  if (!password) {
    errors.password = "Enter your password.";
  }
  return errors;
}

export function validateMfaCode(code: string): string | null {
  const digits = code.trim();
  if (!digits) return "Enter the 6-digit code from your authenticator app.";
  if (!/^\d{6}$/.test(digits)) return "Code must be exactly 6 digits.";
  return null;
}

export function validatePasswordChange(
  password: string,
  confirmPassword: string
): FieldErrors<"password" | "confirmPassword"> {
  const errors: FieldErrors<"password" | "confirmPassword"> = {};
  if (!password) {
    errors.password = "Enter a new password.";
  } else if (password.length < 12) {
    errors.password = "Password must be at least 12 characters.";
  }
  if (!confirmPassword) {
    errors.confirmPassword = "Confirm the new password.";
  } else if (password !== confirmPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }
  return errors;
}

export function validateProformaFields(input: {
  id: string | null;
  name: string;
  slug: string;
  description: string;
  form_heading: string;
  badge_label: string;
  default_rows: string;
  default_rate: string;
  sort_order: string;
}): {
  errors: FieldErrors<
    | "name"
    | "slug"
    | "description"
    | "form_heading"
    | "badge_label"
    | "default_rows"
    | "default_rate"
    | "sort_order"
  >;
  parsedRows: number;
  parsedRate: number | null;
  parsedSortOrder: number;
} {
  const errors: FieldErrors<
    | "name"
    | "slug"
    | "description"
    | "form_heading"
    | "badge_label"
    | "default_rows"
    | "default_rate"
    | "sort_order"
  > = {};

  const name = input.name.trim();
  if (name.length < 2) errors.name = "Name must be at least 2 characters.";
  else if (name.length > 120) errors.name = "Name must be 120 characters or fewer.";

  const slug = input.slug.trim().toLowerCase();
  if (!input.id) {
    if (!slug) errors.slug = "Enter a lowercase identifier slug.";
    else if (!SLUG_REGEX.test(slug)) {
      errors.slug = "Use 2-63 lowercase letters, numbers, and hyphens.";
    }
  } else if (!SLUG_REGEX.test(slug)) {
    errors.slug = "Invalid slug format.";
  }

  if (input.description.trim().length > 400) {
    errors.description = "Description must be 400 characters or fewer.";
  }

  const heading = (input.form_heading || input.name.toUpperCase()).trim();
  if (heading.length < 2) errors.form_heading = "Heading must be at least 2 characters.";
  else if (heading.length > 120) errors.form_heading = "Heading must be 120 characters or fewer.";

  const badge = input.badge_label.trim();
  if (badge.length < 2) errors.badge_label = "Badge must be at least 2 characters.";
  else if (badge.length > 40) errors.badge_label = "Badge must be 40 characters or fewer.";

  const rowsParsed = parseStrictInteger(input.default_rows);
  let parsedRows = 10;
  if (rowsParsed === null || rowsParsed < 1 || rowsParsed > 50) {
    errors.default_rows = "Rows must be between 1 and 50.";
  } else {
    parsedRows = rowsParsed;
  }

  const rateRes = validateOptionalRate(input.default_rate);
  if (rateRes.error) errors.default_rate = rateRes.error;

  const sortRes = validateSortOrder(input.sort_order);
  if (sortRes.error) errors.sort_order = sortRes.error;

  return {
    errors,
    parsedRows,
    parsedRate: rateRes.value,
    parsedSortOrder: sortRes.value ?? 100,
  };
}

export function validateSubjectFields(
  input: {
    id?: string | null;
    proforma_id?: string | null;
    subject_name: string;
    subject_code: string;
    default_rate: string;
    sort_order: string;
    apply_all_classes: boolean;
    class_ids: string[];
  },
  existingSubjects?: Array<{
    id: string;
    proforma_id: string | null;
    subject_name: string;
    subject_code: string;
  }>
): {
  errors: FieldErrors<
    "subject_name" | "subject_code" | "default_rate" | "sort_order" | "class_ids"
  >;
  parsedRate: number | null;
  parsedSortOrder: number;
} {
  const errors: FieldErrors<
    "subject_name" | "subject_code" | "default_rate" | "sort_order" | "class_ids"
  > = {};

  const name = input.subject_name.trim();
  if (!name) errors.subject_name = "Subject name is required.";
  else if (name.length < 2) errors.subject_name = "Enter at least 2 characters.";
  else if (name.length > 180) errors.subject_name = "Name must be 180 characters or fewer.";
  else if (!HAS_LETTER_REGEX.test(name)) {
    errors.subject_name = "Subject name must contain letters.";
  }

  const code = input.subject_code.trim();
  if (!code) {
    errors.subject_code = "Subject code is required.";
  } else if (!SUBJECT_CODE_REGEX.test(code)) {
    errors.subject_code = "Use 2-40 letters, digits, hyphens, slashes, or dots (no spaces).";
  }

  const rateRes = validateOptionalRate(input.default_rate);
  if (rateRes.error) errors.default_rate = rateRes.error;

  const sortRes = validateSortOrder(input.sort_order);
  if (sortRes.error) errors.sort_order = sortRes.error;

  if (!input.apply_all_classes && input.class_ids.length === 0) {
    errors.class_ids = "Select at least one class or choose \"Map to all classes\".";
  } else if (!input.apply_all_classes && input.class_ids.length > 200) {
    errors.class_ids = "Maximum 200 classes can be mapped per subject.";
  }

  if (existingSubjects && (!errors.subject_code || !errors.subject_name)) {
    const scopeProforma = input.proforma_id || null;
    const loweredCode = code.toLowerCase();
    const loweredName = name.toLowerCase();
    for (const row of existingSubjects) {
      if (input.id && row.id === input.id) continue;
      if ((row.proforma_id || null) !== scopeProforma) continue;
      if (
        !errors.subject_code &&
        loweredCode &&
        row.subject_code.trim().toLowerCase() === loweredCode
      ) {
        errors.subject_code = `Code "${code}" is already used by "${row.subject_name}".`;
      } else if (
        !errors.subject_name &&
        loweredName &&
        row.subject_name.trim().toLowerCase() === loweredName &&
        row.subject_code.trim().toLowerCase() === loweredCode
      ) {
        errors.subject_name = "This subject and code already exist for the selected proforma.";
      }
    }
  }

  return {
    errors,
    parsedRate: rateRes.value,
    parsedSortOrder: sortRes.value ?? 100,
  };
}

export function validateClassFields(
  input: {
    id?: string | null;
    proforma_id?: string | null;
    class_name: string;
    course_name: string;
    semester: string;
    code: string;
    sort_order: string;
  },
  existingClasses?: Array<{
    id: string;
    proforma_id: string | null;
    class_name: string;
    code: string;
  }>
): {
  errors: FieldErrors<
    "class_name" | "course_name" | "semester" | "code" | "sort_order"
  >;
  parsedSortOrder: number;
} {
  const errors: FieldErrors<
    "class_name" | "course_name" | "semester" | "code" | "sort_order"
  > = {};

  const className = input.class_name.trim();
  if (!className) errors.class_name = "Class label is required.";
  else if (className.length < 2) errors.class_name = "Enter at least 2 characters.";
  else if (className.length > 120) errors.class_name = "Class label must be 120 characters or fewer.";
  else if (!HAS_LETTER_REGEX.test(className)) {
    errors.class_name = "Class label must contain letters.";
  }

  const courseName = input.course_name.trim();
  if (!courseName) errors.course_name = "Course / branch name is required.";
  else if (courseName.length < 2) errors.course_name = "Enter at least 2 characters.";
  else if (courseName.length > 120) errors.course_name = "Course name must be 120 characters or fewer.";
  else if (!HAS_LETTER_REGEX.test(courseName)) {
    errors.course_name = "Course name must contain letters.";
  }

  const semester = input.semester.trim();
  if (!semester) errors.semester = "Semester / Year is required (e.g. 1st Sem).";
  else if (semester.length < 2) errors.semester = "Enter at least 2 characters.";
  else if (semester.length > 40) errors.semester = "Semester / Year must be 40 characters or fewer.";

  const code = input.code.trim().toUpperCase();
  if (!code) {
    errors.code = "Code is required (click Auto to generate).";
  } else if (!CLASS_CODE_REGEX.test(code)) {
    errors.code = "Use 2-40 uppercase letters, digits, or hyphens.";
  }

  const sortRes = validateSortOrder(input.sort_order);
  if (sortRes.error) errors.sort_order = sortRes.error;

  if (existingClasses && (!errors.class_name || !errors.code)) {
    const scopeProforma = input.proforma_id || null;
    const loweredName = className.toLowerCase();
    const loweredCode = code.toLowerCase();
    for (const row of existingClasses) {
      if (input.id && row.id === input.id) continue;
      if ((row.proforma_id || null) !== scopeProforma) continue;
      if (
        !errors.class_name &&
        loweredName &&
        row.class_name.trim().toLowerCase() === loweredName
      ) {
        errors.class_name = `"${className}" already exists for the selected proforma.`;
      }
      if (
        !errors.code &&
        loweredCode &&
        row.code.trim().toLowerCase() === loweredCode
      ) {
        errors.code = `Code "${code}" is already used by "${row.class_name}".`;
      }
    }
  }

  return {
    errors,
    parsedSortOrder: sortRes.value ?? 100,
  };
}

export function validateBillAmountsAndMeta(
  form: BillFormInput,
  options?: { requireClaimant?: boolean }
): string[] {
  const errors: string[] = [];
  const requireClaimant = options?.requireClaimant ?? true;

  const claimant = form.claimant_name.trim();
  if (requireClaimant && !claimant) {
    errors.push("Enter Claimant Name (field 1) before saving.");
  } else if (claimant.length > 180) {
    errors.push("Claimant Name must be 180 characters or fewer.");
  }

  if (form.designation.length > 120) {
    errors.push("Designation must be 120 characters or fewer.");
  }
  if (form.payment_address.length > 500) {
    errors.push("Payment address must be 500 characters or fewer.");
  }
  if (form.institution.length > 200) {
    errors.push("Institution name must be 200 characters or fewer.");
  }
  const basicPay = (form.basic_pay ?? "").trim();
  if (basicPay.length > 40) {
    errors.push("Basic Pay must be 40 characters or fewer.");
  } else if (basicPay && /^-?\d+(\.\d+)?$/.test(basicPay)) {
    const payNum = Number(basicPay);
    if (!Number.isFinite(payNum) || payNum < 0) {
      errors.push("Basic Pay must be a non-negative amount.");
    }
  }
  const panNo = (form.pan_no ?? "").trim().toUpperCase();
  if (panNo && !PAN_REGEX.test(panNo)) {
    errors.push("PAN No. must be 10 characters (e.g. ABCDE1234F).");
  }
  if (form.items.length > MAX_BILL_ROWS) {
    errors.push(`Maximum ${MAX_BILL_ROWS} table rows allowed.`);
  }

  form.items.forEach((item, idx) => {
    const rowLabel = `Row ${idx + 1}`;
    if (item.shift_m && item.shift_e) {
      errors.push(`${rowLabel}: Select at most one shift (Morning or Evening).`);
    }
    if (item.no_of_students !== null) {
      if (
        !Number.isInteger(item.no_of_students) ||
        item.no_of_students < 0 ||
        item.no_of_students > 100_000
      ) {
        errors.push(`${rowLabel}: Number of students must be a whole number (0 or more).`);
      }
    }
    if (item.rate !== null) {
      if (!Number.isFinite(item.rate) || item.rate < 0 || item.rate > MAX_RATE) {
        errors.push(`${rowLabel}: Rate must be 0 or greater.`);
      }
    }
    if (item.amount !== null) {
      if (
        !Number.isFinite(item.amount) ||
        item.amount < 0 ||
        item.amount > MAX_BILL_AMOUNT
      ) {
        errors.push(`${rowLabel}: Amount must be 0 or greater.`);
      }
    }
  });

  const nonNegativeFields: [string, number][] = [
    ["Bus fare 1 amount", form.bus_fare_1_amount],
    ["Bus fare 2 amount", form.bus_fare_2_amount],
    ["Other expenses amount", form.other_expenses_amount],
    ["Total amount", form.total_amount],
  ];
  for (const [label, value] of nonNegativeFields) {
    if (!Number.isFinite(value) || value < 0 || value > MAX_BILL_AMOUNT) {
      errors.push(`${label} must be a valid non-negative amount.`);
    }
  }

  return errors;
}
