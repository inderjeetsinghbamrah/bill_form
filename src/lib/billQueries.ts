import crypto from "crypto";
import { cacheLife, cacheTag } from "next/cache";
import type { PoolClient } from "pg";
import { getDbPool } from "./db";
import { amountToIndianWords } from "./numberToWords";
import {
  MAX_BILL_AMOUNT,
  MAX_BILL_ROWS,
  MAX_RATE,
  validateBillAmountsAndMeta,
} from "./formValidation";
import type {
  BillFormInput,
  BillItemInput,
  BillRecord,
  BillSummary,
  DashboardStats,
  InstitutionStat,
} from "./types";

function generateReferenceNo(): string {
  const year = new Date().getFullYear();
  const token = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `PSBTE-${year}-${token}`;
}

function toNumericOrNull(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

function toIntOrNull(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  const num = Number.parseInt(String(val), 10);
  return Number.isFinite(num) ? num : null;
}

function toNonNegativeNumber(val: unknown): number {
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

export function validateBillPayload(
  rawBody: Partial<BillFormInput>
): { data: BillFormInput | null; error: string | null } {
  const rawItems = Array.isArray(rawBody.items) ? rawBody.items : [];
  if (rawItems.length > MAX_BILL_ROWS) {
    return {
      data: null,
      error: `Maximum ${MAX_BILL_ROWS} table rows allowed.`,
    };
  }

  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i];
    if (!item || typeof item !== "object") continue;
    if (item.shift_m && item.shift_e) {
      return {
        data: null,
        error: `Row ${i + 1}: Select at most one shift (Morning or Evening).`,
      };
    }
    if (
      item.no_of_students !== null &&
      item.no_of_students !== undefined &&
      String(item.no_of_students) !== ""
    ) {
      const n = Number(item.no_of_students);
      if (!Number.isInteger(n) || n < 0 || n > 100_000) {
        return {
          data: null,
          error: `Row ${i + 1}: Number of students must be a whole number (0 or more).`,
        };
      }
    }
    if (item.rate !== null && item.rate !== undefined && String(item.rate) !== "") {
      const r = Number(item.rate);
      if (!Number.isFinite(r) || r < 0 || r > MAX_RATE) {
        return {
          data: null,
          error: `Row ${i + 1}: Rate must be 0 or greater.`,
        };
      }
    }
    if (item.amount !== null && item.amount !== undefined && String(item.amount) !== "") {
      const a = Number(item.amount);
      if (!Number.isFinite(a) || a < 0 || a > MAX_BILL_AMOUNT) {
        return {
          data: null,
          error: `Row ${i + 1}: Amount must be 0 or greater.`,
        };
      }
    }
  }

  const rawAmounts: [string, unknown][] = [
    ["Bus fare 1 amount", rawBody.bus_fare_1_amount],
    ["Bus fare 2 amount", rawBody.bus_fare_2_amount],
    ["Other expenses amount", rawBody.other_expenses_amount],
    ["Total amount", rawBody.total_amount],
  ];
  for (const [label, val] of rawAmounts) {
    if (val === null || val === undefined || val === "") continue;
    const num = Number(val);
    if (!Number.isFinite(num) || num < 0 || num > MAX_BILL_AMOUNT) {
      return {
        data: null,
        error: `${label} must be a valid non-negative amount.`,
      };
    }
  }

  const normalized = normalizeBillInput(rawBody);
  const errors = validateBillAmountsAndMeta(normalized, {
    requireClaimant: true,
  });
  if (errors.length > 0) {
    return { data: null, error: errors[0] };
  }
  return { data: normalized, error: null };
}

export function normalizeBillInput(body: Partial<BillFormInput>): BillFormInput {
  const billType =
    body.bill_type === "theory" || body.bill_type === "both" ? body.bill_type : "practical";

  const rawItems = Array.isArray(body.items) ? body.items : [];
  const items: BillItemInput[] = rawItems.map((item, idx) => {
    const noOfStudents = toIntOrNull(item.no_of_students);
    const rate = toNumericOrNull(item.rate);
    const amount =
      noOfStudents !== null &&
      rate !== null &&
      Number.isFinite(noOfStudents) &&
      Number.isFinite(rate)
        ? Math.round(noOfStudents * rate * 100) / 100
        : null;
    return {
      serial_no: idx + 1,
      exam_date: String(item.exam_date ?? "").trim(),
      shift_m: Boolean(item.shift_m),
      shift_e: Boolean(item.shift_e),
      subject: String(item.subject ?? "").trim(),
      subject_code: String(item.subject_code ?? "").trim(),
      class_name: String(item.class_name ?? "").trim(),
      no_of_students: noOfStudents,
      rate,
      amount,
    };
  });

  const proformaSlugRaw = String(body.proforma_slug ?? "practical-bill")
    .trim()
    .toLowerCase();
  const proformaSlug = /^[a-z0-9][a-z0-9-]{1,62}$/.test(proformaSlugRaw)
    ? proformaSlugRaw
    : "practical-bill";

  const rawExaminer = String(body.examiner_type ?? "").trim().toLowerCase();
  const examinerType =
    rawExaminer === "internal" || rawExaminer === "external" ? rawExaminer : "";

  const busFare1Amount = toNonNegativeNumber(body.bus_fare_1_amount);
  const busFare2Amount = toNonNegativeNumber(body.bus_fare_2_amount);
  const otherExpensesAmount = toNonNegativeNumber(body.other_expenses_amount);
  const itemsSum = items.reduce(
    (sum, item) => sum + (item.amount && Number.isFinite(item.amount) ? item.amount : 0),
    0
  );
  const totalAmount =
    Math.round((itemsSum + busFare1Amount + busFare2Amount + otherExpensesAmount) * 100) / 100;

  return {
    proforma_slug: proformaSlug,
    bill_type: billType,
    examiner_type: examinerType,
    basic_pay: String(body.basic_pay ?? "").trim().slice(0, 40),
    pan_no: String(body.pan_no ?? "").trim().toUpperCase().slice(0, 20),
    exam_held_in: String(body.exam_held_in ?? "").trim(),
    claimant_name: String(body.claimant_name ?? "").trim(),
    designation: String(body.designation ?? "").trim(),
    payment_address: String(body.payment_address ?? "").trim(),
    institution: String(body.institution ?? "").trim(),
    work_from: String(body.work_from ?? "").trim(),
    work_to: String(body.work_to ?? "").trim(),
    no_of_days: String(body.no_of_days ?? "").trim(),
    bus_fare_1_from: String(body.bus_fare_1_from ?? "").trim(),
    bus_fare_1_to: String(body.bus_fare_1_to ?? "").trim(),
    bus_fare_1_amount: busFare1Amount,
    bus_fare_2_from: String(body.bus_fare_2_from ?? "").trim(),
    bus_fare_2_to: String(body.bus_fare_2_to ?? "").trim(),
    bus_fare_2_amount: busFare2Amount,
    other_expense_1_detail: String(body.other_expense_1_detail ?? "").trim(),
    other_expense_2_detail: String(body.other_expense_2_detail ?? "").trim(),
    other_expense_3_detail: String(body.other_expense_3_detail ?? "").trim(),
    other_expenses_amount: otherExpensesAmount,
    total_amount: totalAmount,
    total_in_words: amountToIndianWords(totalAmount),
    bill_date: String(body.bill_date ?? "").trim(),
    bill_passed_for: String(body.bill_passed_for ?? "").trim(),
    items,
  };
}

async function insertBillItems(
  client: PoolClient,
  billId: string,
  items: BillItemInput[]
): Promise<BillItemInput[]> {
  const MIN_DB_ROWS = 10;
  const rowsToInsert: BillItemInput[] = items.map((item, idx) => {
    const isEmpty =
      !item.exam_date &&
      !item.shift_m &&
      !item.shift_e &&
      !item.subject &&
      !item.subject_code &&
      !item.class_name &&
      (item.no_of_students === null || item.no_of_students === 0);
    return {
      ...item,
      serial_no: idx + 1,
      rate: isEmpty ? 0 : item.rate ?? 0,
      amount: isEmpty ? null : item.amount,
    };
  });

  while (rowsToInsert.length < MIN_DB_ROWS) {
    rowsToInsert.push({
      serial_no: rowsToInsert.length + 1,
      exam_date: "",
      shift_m: false,
      shift_e: false,
      subject: "",
      subject_code: "",
      class_name: "",
      no_of_students: null,
      rate: 0,
      amount: null,
    });
  }

  const values: unknown[] = [];
  const rowPlaceholders: string[] = [];

  for (let i = 0; i < rowsToInsert.length; i++) {
    const item = rowsToInsert[i];
    const base = i * 11;
    rowPlaceholders.push(
      `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10}, $${base + 11})`
    );
    values.push(
      billId,
      i + 1,
      item.exam_date,
      item.shift_m,
      item.shift_e,
      item.subject,
      item.subject_code,
      item.class_name,
      item.no_of_students,
      item.rate,
      item.amount
    );
  }

  const res = await client.query<BillItemInput>(
    `INSERT INTO public.psbte_proforma_bill_items (
      bill_id, serial_no, exam_date, shift_m, shift_e,
      subject, subject_code, class_name, no_of_students, rate, amount
    ) VALUES ${rowPlaceholders.join(", ")}
    RETURNING serial_no, exam_date, shift_m, shift_e, subject, subject_code, class_name,
      no_of_students, rate::float8 AS rate, amount::float8 AS amount`,
    values
  );

  return res.rows;
}

export interface BillSearchFilters {
  referenceNo?: string;
  name?: string;
  institution?: string;
  examHeldIn?: string;
}

export async function searchBills(
  filters: BillSearchFilters
): Promise<BillSummary[]> {
  const ref = (filters.referenceNo ?? "").trim();
  if (!ref) {
    return [];
  }

  const pool = getDbPool();
  const res = await pool.query<BillSummary>(
    `SELECT
      id,
      reference_no,
      proforma_slug,
      bill_type,
      exam_held_in,
      claimant_name,
      designation,
      institution,
      total_amount::float8 AS total_amount,
      bill_date,
      created_at
    FROM public.psbte_proforma_bills
    WHERE lower(trim(reference_no)) = lower(trim($1))
    ORDER BY created_at DESC
    LIMIT 1`,
    [ref]
  );
  return res.rows;
}

export async function getBillById(id: string): Promise<BillRecord | null> {
  const pool = getDbPool();
  const [billRes, itemsRes] = await Promise.all([
    pool.query<Omit<BillRecord, "items">>(
      `SELECT
        id,
        reference_no,
        proforma_slug,
        bill_type,
        examiner_type,
        basic_pay,
        pan_no,
        exam_held_in,
        claimant_name,
        designation,
        payment_address,
        institution,
        work_from,
        work_to,
        no_of_days,
        bus_fare_1_from,
        bus_fare_1_to,
        bus_fare_1_amount::float8 AS bus_fare_1_amount,
        bus_fare_2_from,
        bus_fare_2_to,
        bus_fare_2_amount::float8 AS bus_fare_2_amount,
        other_expense_1_detail,
        other_expense_2_detail,
        other_expense_3_detail,
        other_expenses_amount::float8 AS other_expenses_amount,
        total_amount::float8 AS total_amount,
        total_in_words,
        bill_date,
        bill_passed_for,
        created_at,
        updated_at
      FROM public.psbte_proforma_bills
      WHERE id = $1`,
      [id]
    ),
    pool.query<BillItemInput>(
      `SELECT
        serial_no,
        exam_date,
        shift_m,
        shift_e,
        subject,
        subject_code,
        class_name,
        no_of_students,
        rate::float8 AS rate,
        amount::float8 AS amount
      FROM public.psbte_proforma_bill_items
      WHERE bill_id = $1
      ORDER BY serial_no ASC`,
      [id]
    ),
  ]);

  if (billRes.rows.length === 0) return null;

  return {
    ...billRes.rows[0],
    items: itemsRes.rows,
  };
}

export async function createBill(input: BillFormInput): Promise<BillRecord> {
  const pool = getDbPool();
  const client = await pool.connect();
  const referenceNo = generateReferenceNo();
  try {
    await client.query("BEGIN");
    const billRes = await client.query<Omit<BillRecord, "items">>(
      `INSERT INTO public.psbte_proforma_bills (
        reference_no,
        bill_type, exam_held_in, claimant_name, designation, payment_address,
        institution, work_from, work_to, no_of_days,
        bus_fare_1_from, bus_fare_1_to, bus_fare_1_amount,
        bus_fare_2_from, bus_fare_2_to, bus_fare_2_amount,
        other_expense_1_detail, other_expense_2_detail, other_expense_3_detail,
        other_expenses_amount, total_amount, total_in_words, bill_date, bill_passed_for,
        proforma_slug, examiner_type, basic_pay, pan_no
      ) VALUES (
        $1,
        $2, $3, $4, $5, $6,
        $7, $8, $9, $10,
        $11, $12, $13,
        $14, $15, $16,
        $17, $18, $19,
        $20, $21, $22, $23, $24,
        $25, $26, $27, $28
      )
      RETURNING
        id, reference_no, proforma_slug, bill_type, examiner_type, basic_pay, pan_no,
        exam_held_in, claimant_name, designation, payment_address,
        institution, work_from, work_to, no_of_days,
        bus_fare_1_from, bus_fare_1_to, bus_fare_1_amount::float8 AS bus_fare_1_amount,
        bus_fare_2_from, bus_fare_2_to, bus_fare_2_amount::float8 AS bus_fare_2_amount,
        other_expense_1_detail, other_expense_2_detail, other_expense_3_detail,
        other_expenses_amount::float8 AS other_expenses_amount,
        total_amount::float8 AS total_amount,
        total_in_words, bill_date, bill_passed_for, created_at, updated_at`,
      [
        referenceNo,
        input.bill_type,
        input.exam_held_in,
        input.claimant_name,
        input.designation,
        input.payment_address,
        input.institution,
        input.work_from,
        input.work_to,
        input.no_of_days,
        input.bus_fare_1_from,
        input.bus_fare_1_to,
        input.bus_fare_1_amount,
        input.bus_fare_2_from,
        input.bus_fare_2_to,
        input.bus_fare_2_amount,
        input.other_expense_1_detail,
        input.other_expense_2_detail,
        input.other_expense_3_detail,
        input.other_expenses_amount,
        input.total_amount,
        input.total_in_words,
        input.bill_date,
        input.bill_passed_for,
        input.proforma_slug ?? "practical-bill",
        input.examiner_type ?? "",
        input.basic_pay ?? "",
        input.pan_no ?? "",
      ]
    );

    const bill = billRes.rows[0];
    const items = await insertBillItems(client, bill.id, input.items);
    await client.query("COMMIT");
    return { ...bill, items };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function updateBill(
  id: string,
  input: BillFormInput
): Promise<BillRecord | null> {
  const pool = getDbPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const billRes = await client.query<Omit<BillRecord, "items">>(
      `UPDATE public.psbte_proforma_bills SET
        bill_type = $2,
        exam_held_in = $3,
        claimant_name = $4,
        designation = $5,
        payment_address = $6,
        institution = $7,
        work_from = $8,
        work_to = $9,
        no_of_days = $10,
        bus_fare_1_from = $11,
        bus_fare_1_to = $12,
        bus_fare_1_amount = $13,
        bus_fare_2_from = $14,
        bus_fare_2_to = $15,
        bus_fare_2_amount = $16,
        other_expense_1_detail = $17,
        other_expense_2_detail = $18,
        other_expense_3_detail = $19,
        other_expenses_amount = $20,
        total_amount = $21,
        total_in_words = $22,
        bill_date = $23,
        bill_passed_for = $24,
        proforma_slug = $25,
        examiner_type = $26,
        basic_pay = $27,
        pan_no = $28,
        updated_at = now()
      WHERE id = $1
      RETURNING
        id, reference_no, proforma_slug, bill_type, examiner_type, basic_pay, pan_no,
        exam_held_in, claimant_name, designation, payment_address,
        institution, work_from, work_to, no_of_days,
        bus_fare_1_from, bus_fare_1_to, bus_fare_1_amount::float8 AS bus_fare_1_amount,
        bus_fare_2_from, bus_fare_2_to, bus_fare_2_amount::float8 AS bus_fare_2_amount,
        other_expense_1_detail, other_expense_2_detail, other_expense_3_detail,
        other_expenses_amount::float8 AS other_expenses_amount,
        total_amount::float8 AS total_amount,
        total_in_words, bill_date, bill_passed_for, created_at, updated_at`,
      [
        id,
        input.bill_type,
        input.exam_held_in,
        input.claimant_name,
        input.designation,
        input.payment_address,
        input.institution,
        input.work_from,
        input.work_to,
        input.no_of_days,
        input.bus_fare_1_from,
        input.bus_fare_1_to,
        input.bus_fare_1_amount,
        input.bus_fare_2_from,
        input.bus_fare_2_to,
        input.bus_fare_2_amount,
        input.other_expense_1_detail,
        input.other_expense_2_detail,
        input.other_expense_3_detail,
        input.other_expenses_amount,
        input.total_amount,
        input.total_in_words,
        input.bill_date,
        input.bill_passed_for,
        input.proforma_slug ?? "practical-bill",
        input.examiner_type ?? "",
        input.basic_pay ?? "",
        input.pan_no ?? "",
      ]
    );

    if (billRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return null;
    }

    await client.query(
      "DELETE FROM public.psbte_proforma_bill_items WHERE bill_id = $1",
      [id]
    );
    const items = await insertBillItems(client, id, input.items);
    await client.query("COMMIT");
    return { ...billRes.rows[0], items };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteBill(id: string): Promise<boolean> {
  const pool = getDbPool();
  const res = await pool.query(
    "DELETE FROM public.psbte_proforma_bills WHERE id = $1 RETURNING id",
    [id]
  );
  return res.rows.length > 0;
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const pool = getDbPool();
  const res = await pool.query<{
    total_bills: number;
    total_amount: number;
    avg_amount: number;
    this_month_bills: number;
    practical_count: number;
    theory_count: number;
    both_count: number;
    top_institutions: InstitutionStat[];
  }>(
    `WITH agg AS (
      SELECT
        COUNT(*)::int AS total_bills,
        COALESCE(SUM(total_amount), 0)::float8 AS total_amount,
        COALESCE(AVG(total_amount), 0)::float8 AS avg_amount,
        COUNT(*) FILTER (
          WHERE date_trunc('month', created_at) = date_trunc('month', NOW())
        )::int AS this_month_bills,
        COUNT(*) FILTER (WHERE bill_type = 'practical')::int AS practical_count,
        COUNT(*) FILTER (WHERE bill_type = 'theory')::int AS theory_count,
        COUNT(*) FILTER (WHERE bill_type = 'both')::int AS both_count
      FROM public.psbte_proforma_bills
    ),
    top_inst AS (
      SELECT
        COALESCE(NULLIF(TRIM(institution), ''), 'Unspecified Institution') AS institution,
        COUNT(*)::int AS count,
        COALESCE(SUM(total_amount), 0)::float8 AS "totalAmount"
      FROM public.psbte_proforma_bills
      GROUP BY 1
      ORDER BY COUNT(*) DESC, SUM(total_amount) DESC
      LIMIT 4
    )
    SELECT
      agg.total_bills,
      agg.total_amount,
      agg.avg_amount,
      agg.this_month_bills,
      agg.practical_count,
      agg.theory_count,
      agg.both_count,
      COALESCE(
        (SELECT json_agg(t ORDER BY t.count DESC, t."totalAmount" DESC) FROM top_inst t),
        '[]'::json
      ) AS top_institutions
    FROM agg`
  );

  const row = res.rows[0];
  return {
    totalBills: row?.total_bills ?? 0,
    totalAmount: row?.total_amount ?? 0,
    averageAmount: row?.avg_amount ?? 0,
    thisMonthBills: row?.this_month_bills ?? 0,
    byType: {
      practical: row?.practical_count ?? 0,
      theory: row?.theory_count ?? 0,
      both: row?.both_count ?? 0,
    },
    topInstitutions: Array.isArray(row?.top_institutions)
      ? row.top_institutions
      : [],
    recentBills: [],
  };
}

export async function getCachedDashboardStats(): Promise<DashboardStats> {
  "use cache";
  cacheLife("minutes");
  cacheTag("bills");
  return getDashboardStats();
}
