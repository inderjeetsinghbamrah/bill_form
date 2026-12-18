import crypto from "crypto";
import type { PoolClient } from "pg";
import { getDbPool } from "./db";
import type { BillFormInput, BillItemInput, BillRecord, BillSummary } from "./types";

function generateReferenceNo(): string {
  const year = new Date().getFullYear();
  const token = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `PSBTE-${year}-${token}`;
}

function escapeLike(val: string): string {
  return val.replace(/[\\%_]/g, "\\$&");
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

export function normalizeBillInput(body: Partial<BillFormInput>): BillFormInput {
  const billType =
    body.bill_type === "theory" || body.bill_type === "both" ? body.bill_type : "practical";

  const rawItems = Array.isArray(body.items) ? body.items : [];
  const items: BillItemInput[] = rawItems.map((item, idx) => ({
    serial_no: idx + 1,
    exam_date: String(item.exam_date ?? "").trim(),
    shift_m: Boolean(item.shift_m),
    shift_e: Boolean(item.shift_e),
    subject: String(item.subject ?? "").trim(),
    subject_code: String(item.subject_code ?? "").trim(),
    class_name: String(item.class_name ?? "").trim(),
    no_of_students: toIntOrNull(item.no_of_students),
    rate: toNumericOrNull(item.rate),
    amount: toNumericOrNull(item.amount),
  }));

  return {
    bill_type: billType,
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
    bus_fare_1_amount: toNonNegativeNumber(body.bus_fare_1_amount),
    bus_fare_2_from: String(body.bus_fare_2_from ?? "").trim(),
    bus_fare_2_to: String(body.bus_fare_2_to ?? "").trim(),
    bus_fare_2_amount: toNonNegativeNumber(body.bus_fare_2_amount),
    other_expense_1_detail: String(body.other_expense_1_detail ?? "").trim(),
    other_expense_2_detail: String(body.other_expense_2_detail ?? "").trim(),
    other_expense_3_detail: String(body.other_expense_3_detail ?? "").trim(),
    other_expenses_amount: toNonNegativeNumber(body.other_expenses_amount),
    total_amount: toNonNegativeNumber(body.total_amount),
    total_in_words: String(body.total_in_words ?? "").trim(),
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
  const inserted: BillItemInput[] = [];
  for (const item of items) {
    const hasContent =
      item.exam_date ||
      item.shift_m ||
      item.shift_e ||
      item.subject ||
      item.subject_code ||
      item.class_name ||
      item.no_of_students !== null ||
      item.rate !== null ||
      item.amount !== null;

    if (!hasContent) continue;

    const res = await client.query<BillItemInput>(
      `INSERT INTO public.psbte_proforma_bill_items (
        bill_id, serial_no, exam_date, shift_m, shift_e,
        subject, subject_code, class_name, no_of_students, rate, amount
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING serial_no, exam_date, shift_m, shift_e, subject, subject_code, class_name,
        no_of_students, rate::float8 AS rate, amount::float8 AS amount`,
      [
        billId,
        inserted.length + 1,
        item.exam_date,
        item.shift_m,
        item.shift_e,
        item.subject,
        item.subject_code,
        item.class_name,
        item.no_of_students,
        item.rate,
        item.amount,
      ]
    );
    inserted.push(res.rows[0]);
  }
  return inserted;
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
  const conditions: string[] = [];
  const values: string[] = [];

  const ref = (filters.referenceNo ?? "").trim();
  const name = (filters.name ?? "").trim();
  const institution = (filters.institution ?? "").trim();
  const examHeldIn = (filters.examHeldIn ?? "").trim();

  if (!ref && !name && !institution && !examHeldIn) {
    return [];
  }

  if (ref) {
    values.push(`%${escapeLike(ref)}%`);
    conditions.push(`reference_no ILIKE $${values.length} ESCAPE '\\'`);
  }
  if (name) {
    values.push(`%${escapeLike(name)}%`);
    conditions.push(`claimant_name ILIKE $${values.length} ESCAPE '\\'`);
  }
  if (institution) {
    values.push(`%${escapeLike(institution)}%`);
    conditions.push(`institution ILIKE $${values.length} ESCAPE '\\'`);
  }
  if (examHeldIn) {
    values.push(`%${escapeLike(examHeldIn)}%`);
    conditions.push(`exam_held_in ILIKE $${values.length} ESCAPE '\\'`);
  }

  const pool = getDbPool();
  const res = await pool.query<BillSummary>(
    `SELECT
      id,
      reference_no,
      bill_type,
      exam_held_in,
      claimant_name,
      designation,
      institution,
      total_amount::float8 AS total_amount,
      bill_date,
      created_at
    FROM public.psbte_proforma_bills
    WHERE ${conditions.join(" AND ")}
    ORDER BY created_at DESC
    LIMIT 25`,
    values
  );
  return res.rows;
}

export async function getBillById(id: string): Promise<BillRecord | null> {
  const pool = getDbPool();
  const billRes = await pool.query<Omit<BillRecord, "items">>(
    `SELECT
      id,
      reference_no,
      bill_type,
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
  );

  if (billRes.rows.length === 0) return null;

  const itemsRes = await pool.query<BillItemInput>(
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
  );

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
        other_expenses_amount, total_amount, total_in_words, bill_date, bill_passed_for
      ) VALUES (
        $1,
        $2, $3, $4, $5, $6,
        $7, $8, $9, $10,
        $11, $12, $13,
        $14, $15, $16,
        $17, $18, $19,
        $20, $21, $22, $23, $24
      )
      RETURNING
        id, reference_no, bill_type, exam_held_in, claimant_name, designation, payment_address,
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
        updated_at = now()
      WHERE id = $1
      RETURNING
        id, reference_no, bill_type, exam_held_in, claimant_name, designation, payment_address,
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
