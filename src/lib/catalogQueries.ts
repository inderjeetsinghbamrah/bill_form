import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import type { PoolClient } from "pg";
import { getDbPool } from "./db";
import { generateClassCode } from "./classCode";
import {
  CLASS_CODE_REGEX,
  HAS_LETTER_REGEX,
  MAX_RATE,
  MAX_TWO_DECIMALS_REGEX,
  SLUG_REGEX,
  SORT_ORDER_MAX,
  SORT_ORDER_MIN,
  SUBJECT_CODE_REGEX,
  parseStrictInteger,
} from "./formValidation";

function duplicateConflictError(message: string): Error & { code?: string } {
  const err = new Error(message) as Error & { code?: string };
  err.code = "23505";
  return err;
}
import type {
  AuditLogEntry,
  BillType,
  ClassRecord,
  ProformaStatus,
  ProformaType,
  PublicCatalog,
  SubjectRecord,
} from "./types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

export function slugifyProformaName(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 62);
}

export interface ProformaInput {
  slug: string;
  name: string;
  description: string;
  form_heading: string;
  badge_label: string;
  default_bill_type: BillType;
  default_rows: number;
  default_rate: number | null;
  status: ProformaStatus;
  sort_order: number;
}

export function validateProformaInput(
  body: Record<string, unknown>,
  isUpdate = false
): { data: ProformaInput | null; error: string | null } {
  const name = String(body.name ?? "").trim();
  if (name.length < 2 || name.length > 120) {
    return {
      data: null,
      error: "Proforma name must be between 2 and 120 characters.",
    };
  }

  const rawSlug = String(body.slug ?? "").trim().toLowerCase();
  const slug = isUpdate
    ? rawSlug
    : rawSlug || slugifyProformaName(name);
  if (!SLUG_REGEX.test(slug)) {
    return {
      data: null,
      error:
        "Slug must be lowercase letters, numbers, and hyphens only (2-63 characters).",
    };
  }

  const description = String(body.description ?? "").trim();
  if (description.length > 400) {
    return {
      data: null,
      error: "Description must be 400 characters or fewer.",
    };
  }
  const formHeading = String(
    body.form_heading ?? name.toUpperCase()
  ).trim();
  if (formHeading.length < 2 || formHeading.length > 120) {
    return {
      data: null,
      error: "Print heading must be between 2 and 120 characters.",
    };
  }

  const badgeLabel = String(body.badge_label ?? "BILL FORM").trim();
  if (badgeLabel.length < 2 || badgeLabel.length > 40) {
    return {
      data: null,
      error: "Corner badge label must be between 2 and 40 characters.",
    };
  }

  const rawBillType = body.default_bill_type;
  const defaultBillType: BillType =
    rawBillType === "theory" || rawBillType === "both"
      ? rawBillType
      : "practical";

  const rawRows = String(body.default_rows ?? "10").trim();
  const parsedRows = parseStrictInteger(rawRows);
  if (parsedRows === null || parsedRows < 1 || parsedRows > 50) {
    return { data: null, error: "Default rows must be a whole number between 1 and 50." };
  }

  let defaultRate: number | null = null;
  if (
    body.default_rate !== null &&
    body.default_rate !== undefined &&
    String(body.default_rate).trim() !== ""
  ) {
    const rate = Number(body.default_rate);
    if (!Number.isFinite(rate) || rate < 0 || rate > MAX_RATE) {
      return {
        data: null,
        error: `Default rate must be between 0 and ${MAX_RATE.toLocaleString("en-IN")}.`,
      };
    }
    defaultRate = Math.round(rate * 100) / 100;
  }

  const rawStatus = body.status;
  const status: ProformaStatus =
    rawStatus === "planned" || rawStatus === "archived" ? rawStatus : "active";

  const rawSort = String(body.sort_order ?? "100").trim();
  const parsedSort = rawSort ? parseStrictInteger(rawSort) : 100;
  if (parsedSort === null || parsedSort < SORT_ORDER_MIN || parsedSort > SORT_ORDER_MAX) {
    return {
      data: null,
      error: `Sort order must be a whole number (${SORT_ORDER_MIN} to ${SORT_ORDER_MAX}).`,
    };
  }
  const sortOrder = parsedSort;

  return {
    data: {
      slug,
      name,
      description,
      form_heading: formHeading,
      badge_label: badgeLabel,
      default_bill_type: defaultBillType,
      default_rows: parsedRows,
      default_rate: defaultRate,
      status,
      sort_order: sortOrder,
    },
    error: null,
  };
}

export interface SubjectInput {
  proforma_id: string | null;
  subject_name: string;
  subject_code: string;
  default_class: string;
  default_rate: number | null;
  is_active: boolean;
  sort_order: number;
  apply_all_classes?: boolean;
  class_ids?: string[];
}

export function validateSubjectInput(
  body: Record<string, unknown>,
  options?: { requireClassMapping?: boolean }
): { data: SubjectInput | null; error: string | null } {
  const subjectName = String(body.subject_name ?? "").trim();
  if (subjectName.length < 2 || subjectName.length > 180) {
    return {
      data: null,
      error: "Subject name must be between 2 and 180 characters.",
    };
  }
  if (!HAS_LETTER_REGEX.test(subjectName)) {
    return {
      data: null,
      error: "Subject name must contain letters.",
    };
  }

  const subjectCode = String(body.subject_code ?? "").trim();
  if (!subjectCode) {
    return {
      data: null,
      error: "Subject code is required.",
    };
  }
  if (!SUBJECT_CODE_REGEX.test(subjectCode)) {
    return {
      data: null,
      error:
        "Subject code must be 2-40 letters, digits, hyphens, slashes, or dots (no spaces).",
    };
  }

  const defaultClass = String(body.default_class ?? "").trim();
  if (defaultClass.length > 240) {
    return {
      data: null,
      error: "Default class must be 240 characters or fewer.",
    };
  }

  let proformaId: string | null = null;
  if (
    body.proforma_id !== null &&
    body.proforma_id !== undefined &&
    String(body.proforma_id).trim() !== ""
  ) {
    const rawId = String(body.proforma_id).trim();
    if (!isValidUuid(rawId)) {
      return { data: null, error: "Invalid proforma selection." };
    }
    proformaId = rawId;
  }

  let defaultRate: number | null = null;
  if (
    body.default_rate !== null &&
    body.default_rate !== undefined &&
    String(body.default_rate).trim() !== ""
  ) {
    const rateStr = String(body.default_rate).trim();
    if (!MAX_TWO_DECIMALS_REGEX.test(rateStr)) {
      return {
        data: null,
        error: "Default rate must be a non-negative number with at most 2 decimal places.",
      };
    }
    const rate = Number(rateStr);
    if (!Number.isFinite(rate) || rate < 0 || rate > MAX_RATE) {
      return {
        data: null,
        error: `Default rate must be between 0 and ${MAX_RATE.toLocaleString("en-IN")}.`,
      };
    }
    defaultRate = Math.round(rate * 100) / 100;
  }

  const isActive =
    body.is_active === undefined ? true : Boolean(body.is_active);
  const rawSort = String(body.sort_order ?? "100").trim();
  const parsedSort = rawSort ? parseStrictInteger(rawSort) : 100;
  if (parsedSort === null || parsedSort < SORT_ORDER_MIN || parsedSort > SORT_ORDER_MAX) {
    return {
      data: null,
      error: `Sort order must be a whole number (${SORT_ORDER_MIN} to ${SORT_ORDER_MAX}).`,
    };
  }
  const sortOrder = parsedSort;

  const applyAllClasses = Boolean(body.apply_all_classes);
  const classIds: string[] = [];
  if (!applyAllClasses && Array.isArray(body.class_ids)) {
    const seen = new Set<string>();
    for (const raw of body.class_ids) {
      const id = String(raw ?? "").trim();
      if (!isValidUuid(id)) {
        return { data: null, error: "Invalid class ID in mapping." };
      }
      if (!seen.has(id)) {
        seen.add(id);
        classIds.push(id);
      }
    }
    if (classIds.length > 200) {
      return {
        data: null,
        error: "Maximum 200 mapped classes per subject.",
      };
    }
  }

  if (options?.requireClassMapping && !applyAllClasses && classIds.length === 0) {
    return {
      data: null,
      error: "Select at least one class or choose \"Map to all classes\".",
    };
  }

  return {
    data: {
      proforma_id: proformaId,
      subject_name: subjectName,
      subject_code: subjectCode,
      default_class: applyAllClasses ? "All classes" : defaultClass,
      default_rate: defaultRate,
      is_active: isActive,
      sort_order: sortOrder,
      apply_all_classes: applyAllClasses,
      class_ids: classIds,
    },
    error: null,
  };
}

/** Single-roundtrip public catalog query (active/planned proformas + active subjects + active classes). */
export async function getPublicCatalog(): Promise<PublicCatalog> {
  const pool = getDbPool();
  const res = await pool.query<{
    proformas: ProformaType[];
    subjects: SubjectRecord[];
    classes: ClassRecord[];
  }>(
    `WITH p AS (
      SELECT
        t.id,
        t.slug,
        t.name,
        t.description,
        t.form_heading,
        t.badge_label,
        t.default_bill_type,
        t.default_rows,
        t.default_rate::float8 AS default_rate,
        t.status,
        t.sort_order,
        COUNT(s.id) FILTER (WHERE s.is_active = true)::int AS subject_count
      FROM public.psbte_proforma_types t
      LEFT JOIN public.psbte_proforma_subjects s ON s.proforma_id = t.id
      WHERE t.status IN ('active', 'planned')
      GROUP BY t.id
      ORDER BY
        CASE t.status WHEN 'active' THEN 0 ELSE 1 END ASC,
        t.sort_order ASC,
        t.name ASC
    ),
    subj AS (
      SELECT
        s.id,
        s.proforma_id,
        t.slug AS proforma_slug,
        s.subject_name,
        s.subject_code,
        s.default_class,
        s.default_rate::float8 AS default_rate,
        s.is_active,
        s.sort_order,
        s.apply_all_classes,
        COALESCE(
          (
            SELECT array_agg(sc.class_id)
            FROM public.psbte_proforma_subject_classes sc
            JOIN public.psbte_proforma_classes c ON c.id = sc.class_id
            WHERE sc.subject_id = s.id AND c.is_active = true
          ),
          '{}'::uuid[]
        ) AS class_ids
      FROM public.psbte_proforma_subjects s
      LEFT JOIN public.psbte_proforma_types t ON t.id = s.proforma_id
      WHERE s.is_active = true
        AND (s.proforma_id IS NULL OR t.status = 'active')
      ORDER BY s.sort_order ASC, s.subject_name ASC
    ),
    cls AS (
      SELECT
        c.id,
        c.proforma_id,
        t.slug AS proforma_slug,
        c.class_name,
        c.course_name,
        c.semester,
        c.code,
        c.is_active,
        c.sort_order
      FROM public.psbte_proforma_classes c
      LEFT JOIN public.psbte_proforma_types t ON t.id = c.proforma_id
      WHERE c.is_active = true
        AND (c.proforma_id IS NULL OR t.status = 'active')
      ORDER BY c.sort_order ASC, c.class_name ASC
    )
    SELECT
      COALESCE(
        (SELECT json_agg(p ORDER BY CASE p.status WHEN 'active' THEN 0 ELSE 1 END, p.sort_order, p.name) FROM p),
        '[]'::json
      ) AS proformas,
      COALESCE(
        (SELECT json_agg(subj ORDER BY subj.sort_order, subj.subject_name) FROM subj),
        '[]'::json
      ) AS subjects,
      COALESCE(
        (SELECT json_agg(cls ORDER BY cls.sort_order, cls.class_name) FROM cls),
        '[]'::json
      ) AS classes`
  );

  const row = res.rows[0];
  return {
    proformas: Array.isArray(row?.proformas) ? row.proformas : [],
    subjects: Array.isArray(row?.subjects) ? row.subjects : [],
    classes: Array.isArray(row?.classes) ? row.classes : [],
  };
}

export async function getCachedPublicCatalog(): Promise<PublicCatalog> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog");
  return getPublicCatalog();
}

export async function listAllProformas(): Promise<ProformaType[]> {
  const pool = getDbPool();
  const res = await pool.query<ProformaType>(
    `SELECT
      t.id,
      t.slug,
      t.name,
      t.description,
      t.form_heading,
      t.badge_label,
      t.default_bill_type,
      t.default_rows,
      t.default_rate::float8 AS default_rate,
      t.status,
      t.sort_order,
      (SELECT COUNT(*)::int FROM public.psbte_proforma_subjects s WHERE s.proforma_id = t.id) AS subject_count,
      (SELECT COUNT(*)::int FROM public.psbte_proforma_bills b WHERE b.proforma_slug = t.slug) AS bill_count
    FROM public.psbte_proforma_types t
    ORDER BY t.sort_order ASC, t.name ASC`
  );
  return res.rows;
}

export async function createProforma(
  input: ProformaInput,
  actorUserId: string
): Promise<ProformaType> {
  const pool = getDbPool();
  const res = await pool.query<ProformaType>(
    `INSERT INTO public.psbte_proforma_types (
      slug, name, description, form_heading, badge_label,
      default_bill_type, default_rows, default_rate, status, sort_order,
      created_by, updated_by
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11)
    RETURNING
      id, slug, name, description, form_heading, badge_label,
      default_bill_type, default_rows, default_rate::float8 AS default_rate,
      status, sort_order, 0::int AS subject_count, 0::int AS bill_count`,
    [
      input.slug,
      input.name,
      input.description,
      input.form_heading,
      input.badge_label,
      input.default_bill_type,
      input.default_rows,
      input.default_rate,
      input.status,
      input.sort_order,
      actorUserId,
    ]
  );
  return res.rows[0];
}

export async function updateProforma(
  id: string,
  input: ProformaInput,
  actorUserId: string
): Promise<ProformaType | null> {
  const pool = getDbPool();
  const res = await pool.query<ProformaType>(
    `UPDATE public.psbte_proforma_types SET
      name = $2,
      description = $3,
      form_heading = $4,
      badge_label = $5,
      default_bill_type = $6,
      default_rows = $7,
      default_rate = $8,
      status = $9,
      sort_order = $10,
      updated_by = $11,
      updated_at = now()
    WHERE id = $1
    RETURNING
      id, slug, name, description, form_heading, badge_label,
      default_bill_type, default_rows, default_rate::float8 AS default_rate,
      status, sort_order`,
    [
      id,
      input.name,
      input.description,
      input.form_heading,
      input.badge_label,
      input.default_bill_type,
      input.default_rows,
      input.default_rate,
      input.status,
      input.sort_order,
      actorUserId,
    ]
  );
  if (res.rows.length === 0) return null;
  const countRes = await pool.query<{ subject_count: number; bill_count: number }>(
    `SELECT
      (SELECT COUNT(*)::int FROM public.psbte_proforma_subjects WHERE proforma_id = $1) AS subject_count,
      (SELECT COUNT(*)::int FROM public.psbte_proforma_bills WHERE proforma_slug = $2) AS bill_count`,
    [id, res.rows[0].slug]
  );
  return {
    ...res.rows[0],
    subject_count: countRes.rows[0]?.subject_count ?? 0,
    bill_count: countRes.rows[0]?.bill_count ?? 0,
  };
}

export async function deleteProforma(
  id: string
): Promise<{ deleted: boolean; reason?: string }> {
  const pool = getDbPool();
  const checkRes = await pool.query<{ slug: string; bill_count: number }>(
    `SELECT
      t.slug,
      (SELECT COUNT(*)::int FROM public.psbte_proforma_bills b WHERE b.proforma_slug = t.slug) AS bill_count
     FROM public.psbte_proforma_types t
     WHERE t.id = $1`,
    [id]
  );
  if (checkRes.rows.length === 0) return { deleted: false, reason: "not_found" };
  if (checkRes.rows[0].bill_count > 0) {
    return {
      deleted: false,
      reason: "Cannot delete a proforma that already has filed bills. Archive it instead.",
    };
  }
  await pool.query("DELETE FROM public.psbte_proforma_types WHERE id = $1", [id]);
  return { deleted: true };
}

const ALL_CLASSES_TEXT_REGEX = /^(all|all\s+classes)$/i;

async function resolveClassSelection(
  client: PoolClient,
  input: SubjectInput
): Promise<{ defaultClass: string; applyAll: boolean; validIds: string[] }> {
  const applyAll =
    Boolean(input.apply_all_classes) ||
    ALL_CLASSES_TEXT_REGEX.test(input.default_class.trim());
  if (applyAll) {
    return { defaultClass: "All classes", applyAll: true, validIds: [] };
  }

  const requestedIds = input.class_ids ?? [];
  if (requestedIds.length === 0) {
    return {
      defaultClass: input.default_class,
      applyAll: false,
      validIds: [],
    };
  }

  const res = await client.query<{ id: string; class_name: string }>(
    `SELECT id, class_name
     FROM public.psbte_proforma_classes
     WHERE id = ANY($1::uuid[])
     ORDER BY sort_order ASC, class_name ASC`,
    [requestedIds]
  );

  if (res.rows.length !== requestedIds.length) {
    const err = new Error("One or more selected classes no longer exist.") as Error & {
      code?: string;
    };
    err.code = "23503";
    throw err;
  }

  return {
    defaultClass: res.rows
      .map((r) => r.class_name)
      .join(", ")
      .slice(0, 240),
    applyAll: false,
    validIds: res.rows.map((r) => r.id),
  };
}

async function replaceSubjectClasses(
  client: PoolClient,
  subjectId: string,
  applyAll: boolean,
  validIds: string[]
): Promise<void> {
  await client.query(
    "DELETE FROM public.psbte_proforma_subject_classes WHERE subject_id = $1",
    [subjectId]
  );
  if (!applyAll && validIds.length > 0) {
    await client.query(
      `INSERT INTO public.psbte_proforma_subject_classes (subject_id, class_id)
       SELECT $1, unnest($2::uuid[])
       ON CONFLICT DO NOTHING`,
      [subjectId, validIds]
    );
  }
}

export async function listAllSubjects(
  proformaFilter?: string | null
): Promise<SubjectRecord[]> {
  const pool = getDbPool();
  const params: string[] = [];
  let where = "";
  if (proformaFilter === "shared") {
    where = "WHERE s.proforma_id IS NULL";
  } else if (proformaFilter && isValidUuid(proformaFilter)) {
    params.push(proformaFilter);
    where = "WHERE s.proforma_id = $1";
  }

  const res = await pool.query<SubjectRecord>(
    `SELECT
      s.id,
      s.proforma_id,
      t.slug AS proforma_slug,
      t.name AS proforma_name,
      s.subject_name,
      s.subject_code,
      s.default_class,
      s.default_rate::float8 AS default_rate,
      s.is_active,
      s.sort_order,
      s.apply_all_classes,
      COALESCE(
        (SELECT array_agg(sc.class_id) FROM public.psbte_proforma_subject_classes sc WHERE sc.subject_id = s.id),
        '{}'::uuid[]
      ) AS class_ids
    FROM public.psbte_proforma_subjects s
    LEFT JOIN public.psbte_proforma_types t ON t.id = s.proforma_id
    ${where}
    ORDER BY COALESCE(t.sort_order, 0) ASC, s.sort_order ASC, s.subject_name ASC`,
    params
  );
  return res.rows;
}

export async function createSubject(
  input: SubjectInput,
  actorUserId: string
): Promise<SubjectRecord> {
  const pool = getDbPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (input.subject_code.trim()) {
      const dup = await client.query<{ subject_name: string }>(
        `SELECT subject_name
         FROM public.psbte_proforma_subjects
         WHERE COALESCE(proforma_id, '00000000-0000-0000-0000-000000000000'::uuid) =
               COALESCE($1::uuid, '00000000-0000-0000-0000-000000000000'::uuid)
           AND lower(trim(subject_code)) = lower(trim($2))
         LIMIT 1`,
        [input.proforma_id, input.subject_code]
      );
      if (dup.rows.length > 0) {
        throw duplicateConflictError(
          `Subject code "${input.subject_code}" is already used by "${dup.rows[0].subject_name}".`
        );
      }
    }
    const { defaultClass, applyAll, validIds } = await resolveClassSelection(
      client,
      input
    );

    const res = await client.query<SubjectRecord>(
      `WITH ins AS (
        INSERT INTO public.psbte_proforma_subjects (
          proforma_id, subject_name, subject_code, default_class,
          default_rate, is_active, sort_order, apply_all_classes,
          created_by, updated_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9)
        RETURNING *
      )
      SELECT
        ins.id, ins.proforma_id, t.slug AS proforma_slug, t.name AS proforma_name,
        ins.subject_name, ins.subject_code, ins.default_class,
        ins.default_rate::float8 AS default_rate, ins.is_active, ins.sort_order,
        ins.apply_all_classes
      FROM ins
      LEFT JOIN public.psbte_proforma_types t ON t.id = ins.proforma_id`,
      [
        input.proforma_id,
        input.subject_name,
        input.subject_code,
        defaultClass,
        input.default_rate,
        input.is_active,
        input.sort_order,
        applyAll,
        actorUserId,
      ]
    );

    const subject = res.rows[0];
    await replaceSubjectClasses(client, subject.id, applyAll, validIds);
    await client.query("COMMIT");

    return {
      ...subject,
      apply_all_classes: applyAll,
      class_ids: validIds,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function bulkUpsertSubjectRows(
  rows: SubjectInput[],
  duplicateMode: "skip" | "update",
  actorUserId: string
): Promise<{ inserted: number; updated: number; skipped: number }> {
  const limited = rows.slice(0, 500);
  if (limited.length === 0) return { inserted: 0, updated: 0, skipped: 0 };

  // Deduplicate inside batch so Postgres ON CONFLICT DO UPDATE never hits the same row twice
  const seen = new Set<string>();
  const uniqueRows: SubjectInput[] = [];
  let inBatchDuplicates = 0;

  for (const row of limited) {
    const key = `${row.proforma_id ?? "00000000-0000-0000-0000-000000000000"}::${row.subject_name
      .trim()
      .toLowerCase()}::${row.subject_code.trim().toLowerCase()}`;
    if (seen.has(key)) {
      inBatchDuplicates += 1;
      continue;
    }
    seen.add(key);
    uniqueRows.push(row);
  }

  if (uniqueRows.length === 0) {
    return { inserted: 0, updated: 0, skipped: inBatchDuplicates };
  }

  const values: unknown[] = [];
  const placeholders: string[] = [];
  for (let i = 0; i < uniqueRows.length; i++) {
    const row = uniqueRows[i];
    const applyAll =
      Boolean(row.apply_all_classes) ||
      ALL_CLASSES_TEXT_REGEX.test(row.default_class.trim());
    const defaultClass = applyAll ? "All classes" : row.default_class;
    const base = i * 9;
    placeholders.push(
      `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9})`
    );
    values.push(
      row.proforma_id,
      row.subject_name,
      row.subject_code,
      defaultClass,
      row.default_rate,
      row.is_active,
      row.sort_order,
      applyAll,
      actorUserId
    );
  }

  const pool = getDbPool();
  if (duplicateMode === "update") {
    const res = await pool.query<{ was_inserted: boolean }>(
      `WITH up AS (
        INSERT INTO public.psbte_proforma_subjects (
          proforma_id, subject_name, subject_code, default_class,
          default_rate, is_active, sort_order, apply_all_classes, created_by
        ) VALUES ${placeholders.join(", ")}
        ON CONFLICT (
          COALESCE(proforma_id, '00000000-0000-0000-0000-000000000000'::uuid),
          lower(trim(subject_name)),
          lower(trim(subject_code))
        )
        DO UPDATE SET
          default_class = EXCLUDED.default_class,
          default_rate = EXCLUDED.default_rate,
          is_active = EXCLUDED.is_active,
          sort_order = EXCLUDED.sort_order,
          apply_all_classes = EXCLUDED.apply_all_classes,
          updated_by = EXCLUDED.created_by,
          updated_at = now()
        RETURNING id, apply_all_classes, (xmax = 0) AS was_inserted
      ),
      clr AS (
        DELETE FROM public.psbte_proforma_subject_classes sc
        USING up
        WHERE sc.subject_id = up.id AND up.apply_all_classes = true
      )
      SELECT was_inserted FROM up`,
      values
    );
    let inserted = 0;
    let updated = 0;
    for (const r of res.rows) {
      if (r.was_inserted) inserted += 1;
      else updated += 1;
    }
    return { inserted, updated, skipped: inBatchDuplicates };
  }

  const res = await pool.query(
    `INSERT INTO public.psbte_proforma_subjects (
      proforma_id, subject_name, subject_code, default_class,
      default_rate, is_active, sort_order, apply_all_classes, created_by
    ) VALUES ${placeholders.join(", ")}
    ON CONFLICT DO NOTHING`,
    values
  );

  const inserted = res.rowCount ?? 0;
  return {
    inserted,
    updated: 0,
    skipped: uniqueRows.length - inserted + inBatchDuplicates,
  };
}

export async function toggleSubjectActive(
  id: string,
  isActive: boolean,
  actorUserId: string
): Promise<SubjectRecord | null> {
  const pool = getDbPool();
  const res = await pool.query<SubjectRecord>(
    `WITH upd AS (
      UPDATE public.psbte_proforma_subjects SET
        is_active = $2,
        updated_by = $3,
        updated_at = now()
      WHERE id = $1
      RETURNING *
    )
    SELECT
      upd.id, upd.proforma_id, t.slug AS proforma_slug, t.name AS proforma_name,
      upd.subject_name, upd.subject_code, upd.default_class,
      upd.default_rate::float8 AS default_rate, upd.is_active, upd.sort_order,
      upd.apply_all_classes,
      COALESCE(
        (SELECT array_agg(sc.class_id) FROM public.psbte_proforma_subject_classes sc WHERE sc.subject_id = upd.id),
        '{}'::uuid[]
      ) AS class_ids
    FROM upd
    LEFT JOIN public.psbte_proforma_types t ON t.id = upd.proforma_id`,
    [id, isActive, actorUserId]
  );
  return res.rows[0] ?? null;
}

export async function bulkCreateSubjects(
  proformaId: string | null,
  rawLines: string,
  actorUserId: string
): Promise<{ inserted: number; skipped: number }> {
  const lines = rawLines
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .slice(0, 200);

  const parsed: {
    name: string;
    code: string;
    cls: string;
    rate: number | null;
  }[] = [];

  for (const line of lines) {
    const parts = line.split(/[|\t]/).map((p) => p.trim());
    const name = parts[0]?.slice(0, 180) ?? "";
    if (!name) continue;
    const code = (parts[1] ?? "").slice(0, 40);
    const cls = (parts[2] ?? "").slice(0, 80);
    const rateRaw = parts[3] ?? "";
    const parsedRate = rateRaw ? Number(rateRaw) : Number.NaN;
    const rate =
      Number.isFinite(parsedRate) && parsedRate >= 0
        ? Math.round(parsedRate * 100) / 100
        : null;
    parsed.push({ name, code, cls, rate });
  }

  if (parsed.length === 0) return { inserted: 0, skipped: 0 };

  const values: unknown[] = [];
  const placeholders: string[] = [];
  for (let i = 0; i < parsed.length; i++) {
    const row = parsed[i];
    const base = i * 7;
    placeholders.push(
      `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7})`
    );
    values.push(proformaId, row.name, row.code, row.cls, row.rate, 100, actorUserId);
  }

  const pool = getDbPool();
  const res = await pool.query(
    `INSERT INTO public.psbte_proforma_subjects (
      proforma_id, subject_name, subject_code, default_class,
      default_rate, sort_order, created_by
    ) VALUES ${placeholders.join(", ")}
    ON CONFLICT DO NOTHING`,
    values
  );

  const inserted = res.rowCount ?? 0;
  return { inserted, skipped: parsed.length - inserted };
}

export async function updateSubject(
  id: string,
  input: SubjectInput,
  actorUserId: string
): Promise<SubjectRecord | null> {
  const pool = getDbPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (input.subject_code.trim()) {
      const dup = await client.query<{ subject_name: string }>(
        `SELECT subject_name
         FROM public.psbte_proforma_subjects
         WHERE id <> $1
           AND COALESCE(proforma_id, '00000000-0000-0000-0000-000000000000'::uuid) =
               COALESCE($2::uuid, '00000000-0000-0000-0000-000000000000'::uuid)
           AND lower(trim(subject_code)) = lower(trim($3))
         LIMIT 1`,
        [id, input.proforma_id, input.subject_code]
      );
      if (dup.rows.length > 0) {
        throw duplicateConflictError(
          `Subject code "${input.subject_code}" is already used by "${dup.rows[0].subject_name}".`
        );
      }
    }
    const { defaultClass, applyAll, validIds } = await resolveClassSelection(
      client,
      input
    );

    const res = await client.query<SubjectRecord>(
      `WITH upd AS (
        UPDATE public.psbte_proforma_subjects SET
          proforma_id = $2,
          subject_name = $3,
          subject_code = $4,
          default_class = $5,
          default_rate = $6,
          is_active = $7,
          sort_order = $8,
          apply_all_classes = $9,
          updated_by = $10,
          updated_at = now()
        WHERE id = $1
        RETURNING *
      )
      SELECT
        upd.id, upd.proforma_id, t.slug AS proforma_slug, t.name AS proforma_name,
        upd.subject_name, upd.subject_code, upd.default_class,
        upd.default_rate::float8 AS default_rate, upd.is_active, upd.sort_order,
        upd.apply_all_classes
      FROM upd
      LEFT JOIN public.psbte_proforma_types t ON t.id = upd.proforma_id`,
      [
        id,
        input.proforma_id,
        input.subject_name,
        input.subject_code,
        defaultClass,
        input.default_rate,
        input.is_active,
        input.sort_order,
        applyAll,
        actorUserId,
      ]
    );

    if (res.rows.length === 0) {
      await client.query("ROLLBACK");
      return null;
    }

    await replaceSubjectClasses(client, id, applyAll, validIds);
    await client.query("COMMIT");

    return {
      ...res.rows[0],
      apply_all_classes: applyAll,
      class_ids: validIds,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteSubject(id: string): Promise<boolean> {
  const pool = getDbPool();
  const res = await pool.query(
    "DELETE FROM public.psbte_proforma_subjects WHERE id = $1 RETURNING id",
    [id]
  );
  return res.rows.length > 0;
}

export async function deleteSubjectsBulk(ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const pool = getDbPool();
  const res = await pool.query(
    "DELETE FROM public.psbte_proforma_subjects WHERE id = ANY($1::uuid[])",
    [ids]
  );
  return res.rowCount ?? 0;
}

export async function listRecentAuditLogs(limit = 25): Promise<AuditLogEntry[]> {
  const pool = getDbPool();
  const res = await pool.query<AuditLogEntry>(
    `SELECT id, actor_email, action, entity_type, entity_id, metadata, created_at
     FROM public.psbte_proforma_admin_audit_logs
     ORDER BY created_at DESC
     LIMIT $1`,
    [Math.min(Math.max(limit, 1), 100)]
  );
  return res.rows;
}

export interface ClassInput {
  proforma_id: string | null;
  class_name: string;
  course_name: string;
  semester: string;
  code: string;
  is_active: boolean;
  sort_order: number;
}

export function validateClassInput(
  body: Record<string, unknown>
): { data: ClassInput | null; error: string | null } {
  const className = String(body.class_name ?? "").trim();
  if (className.length < 2 || className.length > 120) {
    return {
      data: null,
      error: "Class / display name must be between 2 and 120 characters.",
    };
  }
  if (!HAS_LETTER_REGEX.test(className)) {
    return {
      data: null,
      error: "Class / display name must contain letters.",
    };
  }

  const courseName = String(body.course_name ?? "").trim();
  if (courseName.length < 2 || courseName.length > 120) {
    return {
      data: null,
      error: "Course / branch name is required (2-120 characters).",
    };
  }
  if (!HAS_LETTER_REGEX.test(courseName)) {
    return {
      data: null,
      error: "Course / branch name must contain letters.",
    };
  }

  const semester = String(body.semester ?? "").trim();
  if (semester.length < 2 || semester.length > 40) {
    return {
      data: null,
      error: "Semester / Year is required (2-40 characters, e.g. 1st Sem).",
    };
  }

  const rawCode = String(body.code ?? "").trim().toUpperCase();
  const code = (
    rawCode ||
    generateClassCode({
      className,
      courseName,
      semester,
    })
  ).toUpperCase();
  if (!code || !CLASS_CODE_REGEX.test(code)) {
    return {
      data: null,
      error: "Code must be 2-40 uppercase letters, digits, or hyphens.",
    };
  }

  let proformaId: string | null = null;
  if (
    body.proforma_id !== null &&
    body.proforma_id !== undefined &&
    String(body.proforma_id).trim() !== ""
  ) {
    const rawId = String(body.proforma_id).trim();
    if (!isValidUuid(rawId)) {
      return { data: null, error: "Invalid proforma selection." };
    }
    proformaId = rawId;
  }

  const isActive =
    body.is_active === undefined ? true : Boolean(body.is_active);
  const rawSort = String(body.sort_order ?? "100").trim();
  const parsedSort = rawSort ? parseStrictInteger(rawSort) : 100;
  if (parsedSort === null || parsedSort < SORT_ORDER_MIN || parsedSort > SORT_ORDER_MAX) {
    return {
      data: null,
      error: `Sort order must be a whole number (${SORT_ORDER_MIN} to ${SORT_ORDER_MAX}).`,
    };
  }
  const sortOrder = parsedSort;

  return {
    data: {
      proforma_id: proformaId,
      class_name: className,
      course_name: courseName,
      semester,
      code,
      is_active: isActive,
      sort_order: sortOrder,
    },
    error: null,
  };
}

export async function listAllClasses(
  proformaFilter?: string | null
): Promise<ClassRecord[]> {
  const pool = getDbPool();
  const params: string[] = [];
  let where = "";
  if (proformaFilter === "shared") {
    where = "WHERE c.proforma_id IS NULL";
  } else if (proformaFilter && isValidUuid(proformaFilter)) {
    params.push(proformaFilter);
    where = "WHERE c.proforma_id = $1";
  }

  const res = await pool.query<ClassRecord>(
    `SELECT
      c.id,
      c.proforma_id,
      t.slug AS proforma_slug,
      t.name AS proforma_name,
      c.class_name,
      c.course_name,
      c.semester,
      c.code,
      c.is_active,
      c.sort_order
    FROM public.psbte_proforma_classes c
    LEFT JOIN public.psbte_proforma_types t ON t.id = c.proforma_id
    ${where}
    ORDER BY COALESCE(t.sort_order, 0) ASC, c.sort_order ASC, c.class_name ASC`,
    params
  );
  return res.rows;
}

export async function createClass(
  input: ClassInput,
  actorUserId: string
): Promise<ClassRecord> {
  const pool = getDbPool();
  const dup = await pool.query<{ class_name: string; code: string }>(
    `SELECT class_name, code
     FROM public.psbte_proforma_classes
     WHERE COALESCE(proforma_id, '00000000-0000-0000-0000-000000000000'::uuid) =
           COALESCE($1::uuid, '00000000-0000-0000-0000-000000000000'::uuid)
       AND (lower(trim(class_name)) = lower(trim($2)) OR lower(trim(code)) = lower(trim($3)))
     LIMIT 1`,
    [input.proforma_id, input.class_name, input.code]
  );
  if (dup.rows.length > 0) {
    const existing = dup.rows[0];
    if (existing.code.trim().toLowerCase() === input.code.trim().toLowerCase()) {
      throw duplicateConflictError(
        `Code "${input.code}" is already used by "${existing.class_name}".`
      );
    }
    throw duplicateConflictError(
      `Class "${input.class_name}" already exists for the selected proforma.`
    );
  }

  const res = await pool.query<ClassRecord>(
    `WITH ins AS (
      INSERT INTO public.psbte_proforma_classes (
        proforma_id, class_name, course_name, semester, code,
        is_active, sort_order, created_by, updated_by
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8)
      RETURNING *
    )
    SELECT
      ins.id, ins.proforma_id, t.slug AS proforma_slug, t.name AS proforma_name,
      ins.class_name, ins.course_name, ins.semester, ins.code,
      ins.is_active, ins.sort_order
    FROM ins
    LEFT JOIN public.psbte_proforma_types t ON t.id = ins.proforma_id`,
    [
      input.proforma_id,
      input.class_name,
      input.course_name,
      input.semester,
      input.code,
      input.is_active,
      input.sort_order,
      actorUserId,
    ]
  );
  return res.rows[0];
}

export async function updateClass(
  id: string,
  input: ClassInput,
  actorUserId: string
): Promise<ClassRecord | null> {
  const pool = getDbPool();
  const dup = await pool.query<{ class_name: string; code: string }>(
    `SELECT class_name, code
     FROM public.psbte_proforma_classes
     WHERE id <> $1
       AND COALESCE(proforma_id, '00000000-0000-0000-0000-000000000000'::uuid) =
           COALESCE($2::uuid, '00000000-0000-0000-0000-000000000000'::uuid)
       AND (lower(trim(class_name)) = lower(trim($3)) OR lower(trim(code)) = lower(trim($4)))
     LIMIT 1`,
    [id, input.proforma_id, input.class_name, input.code]
  );
  if (dup.rows.length > 0) {
    const existing = dup.rows[0];
    if (existing.code.trim().toLowerCase() === input.code.trim().toLowerCase()) {
      throw duplicateConflictError(
        `Code "${input.code}" is already used by "${existing.class_name}".`
      );
    }
    throw duplicateConflictError(
      `Class "${input.class_name}" already exists for the selected proforma.`
    );
  }

  const res = await pool.query<ClassRecord>(
    `WITH upd AS (
      UPDATE public.psbte_proforma_classes SET
        proforma_id = $2,
        class_name = $3,
        course_name = $4,
        semester = $5,
        code = $6,
        is_active = $7,
        sort_order = $8,
        updated_by = $9,
        updated_at = now()
      WHERE id = $1
      RETURNING *
    )
    SELECT
      upd.id, upd.proforma_id, t.slug AS proforma_slug, t.name AS proforma_name,
      upd.class_name, upd.course_name, upd.semester, upd.code,
      upd.is_active, upd.sort_order
    FROM upd
    LEFT JOIN public.psbte_proforma_types t ON t.id = upd.proforma_id`,
    [
      id,
      input.proforma_id,
      input.class_name,
      input.course_name,
      input.semester,
      input.code,
      input.is_active,
      input.sort_order,
      actorUserId,
    ]
  );
  return res.rows[0] ?? null;
}

export async function toggleClassActive(
  id: string,
  isActive: boolean,
  actorUserId: string
): Promise<ClassRecord | null> {
  const pool = getDbPool();
  const res = await pool.query<ClassRecord>(
    `WITH upd AS (
      UPDATE public.psbte_proforma_classes SET
        is_active = $2,
        updated_by = $3,
        updated_at = now()
      WHERE id = $1
      RETURNING *
    )
    SELECT
      upd.id, upd.proforma_id, t.slug AS proforma_slug, t.name AS proforma_name,
      upd.class_name, upd.course_name, upd.semester, upd.code,
      upd.is_active, upd.sort_order
    FROM upd
    LEFT JOIN public.psbte_proforma_types t ON t.id = upd.proforma_id`,
    [id, isActive, actorUserId]
  );
  return res.rows[0] ?? null;
}

export async function deleteClass(id: string): Promise<boolean> {
  const pool = getDbPool();
  const res = await pool.query(
    "DELETE FROM public.psbte_proforma_classes WHERE id = $1 RETURNING id",
    [id]
  );
  return res.rows.length > 0;
}

export async function deleteClassesBulk(ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const pool = getDbPool();
  const res = await pool.query(
    "DELETE FROM public.psbte_proforma_classes WHERE id = ANY($1::uuid[])",
    [ids]
  );
  return res.rowCount ?? 0;
}

export async function bulkUpsertClassRows(
  rows: ClassInput[],
  duplicateMode: "skip" | "update",
  actorUserId: string
): Promise<{ inserted: number; updated: number; skipped: number }> {
  const limited = rows.slice(0, 500);
  if (limited.length === 0) return { inserted: 0, updated: 0, skipped: 0 };

  const seen = new Set<string>();
  const uniqueRows: ClassInput[] = [];
  let inBatchDuplicates = 0;

  for (const row of limited) {
    const key = `${row.proforma_id ?? "00000000-0000-0000-0000-000000000000"}::${row.class_name
      .trim()
      .toLowerCase()}::${row.course_name.trim().toLowerCase()}::${row.semester
      .trim()
      .toLowerCase()}`;
    if (seen.has(key)) {
      inBatchDuplicates += 1;
      continue;
    }
    seen.add(key);
    uniqueRows.push(row);
  }

  if (uniqueRows.length === 0) {
    return { inserted: 0, updated: 0, skipped: inBatchDuplicates };
  }

  const values: unknown[] = [];
  const placeholders: string[] = [];
  for (let i = 0; i < uniqueRows.length; i++) {
    const row = uniqueRows[i];
    const base = i * 8;
    placeholders.push(
      `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8})`
    );
    values.push(
      row.proforma_id,
      row.class_name,
      row.course_name,
      row.semester,
      row.code,
      row.is_active,
      row.sort_order,
      actorUserId
    );
  }

  const pool = getDbPool();
  if (duplicateMode === "update") {
    const res = await pool.query<{ was_inserted: boolean }>(
      `INSERT INTO public.psbte_proforma_classes (
        proforma_id, class_name, course_name, semester, code,
        is_active, sort_order, created_by
      ) VALUES ${placeholders.join(", ")}
      ON CONFLICT (
        COALESCE(proforma_id, '00000000-0000-0000-0000-000000000000'::uuid),
        lower(trim(class_name)),
        lower(trim(course_name)),
        lower(trim(semester))
      )
      DO UPDATE SET
        code = EXCLUDED.code,
        is_active = EXCLUDED.is_active,
        sort_order = EXCLUDED.sort_order,
        updated_by = EXCLUDED.created_by,
        updated_at = now()
      RETURNING (xmax = 0) AS was_inserted`,
      values
    );
    let inserted = 0;
    let updated = 0;
    for (const r of res.rows) {
      if (r.was_inserted) inserted += 1;
      else updated += 1;
    }
    return { inserted, updated, skipped: inBatchDuplicates };
  }

  const res = await pool.query(
    `INSERT INTO public.psbte_proforma_classes (
      proforma_id, class_name, course_name, semester, code,
      is_active, sort_order, created_by
    ) VALUES ${placeholders.join(", ")}
    ON CONFLICT DO NOTHING`,
    values
  );

  const inserted = res.rowCount ?? 0;
  return {
    inserted,
    updated: 0,
    skipped: uniqueRows.length - inserted + inBatchDuplicates,
  };
}
