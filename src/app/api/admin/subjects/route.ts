import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { logAdminAudit, requireAdminApi } from "@/lib/adminAuth";
import {
  bulkCreateSubjects,
  bulkUpsertSubjectRows,
  createSubject,
  deleteSubjectsBulk,
  isValidUuid,
  listAllSubjects,
  validateSubjectInput,
  type SubjectInput,
} from "@/lib/catalogQueries";

export async function GET(request: Request) {
  const { response } = await requireAdminApi(request);
  if (response) return response;

  try {
    const { searchParams } = new URL(request.url);
    const proformaId = searchParams.get("proformaId");
    const subjects = await listAllSubjects(proformaId);
    return NextResponse.json({ subjects });
  } catch (err) {
    console.error("Failed to list subjects:", err);
    return NextResponse.json(
      { error: "Failed to load subjects." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const { admin, response } = await requireAdminApi(request);
  if (response) return response;

  try {
    const body = (await request.json()) as Record<string, unknown>;

    if (Array.isArray(body.bulk_rows)) {
      if (body.bulk_rows.length === 0) {
        return NextResponse.json(
          { error: "No subject rows provided to import." },
          { status: 400 }
        );
      }
      if (body.bulk_rows.length > 500) {
        return NextResponse.json(
          { error: "Maximum 500 rows allowed per Excel upload." },
          { status: 400 }
        );
      }

      const duplicateMode =
        body.duplicate_mode === "update" ? "update" : "skip";
      const validRows: SubjectInput[] = [];
      let invalidCount = 0;

      for (const raw of body.bulk_rows) {
        if (!raw || typeof raw !== "object") {
          invalidCount += 1;
          continue;
        }
        const { data, error } = validateSubjectInput(
          raw as Record<string, unknown>
        );
        if (!data || error) {
          invalidCount += 1;
          continue;
        }
        validRows.push(data);
      }

      if (validRows.length === 0) {
        return NextResponse.json(
          { error: "No valid subject rows found in the uploaded file." },
          { status: 400 }
        );
      }

      const result = await bulkUpsertSubjectRows(
        validRows,
        duplicateMode,
        admin.id
      );
      revalidateTag("catalog", { expire: 0 });
      await logAdminAudit({
        actorUserId: admin.id,
        actorEmail: admin.email,
        action: "subjects_excel_imported",
        entityType: "subject",
        entityId: duplicateMode,
        metadata: { ...result, invalidCount },
      });

      return NextResponse.json(
        { ...result, invalid: invalidCount },
        { status: 201 }
      );
    }

    if (body.bulk === true) {
      const rawLines = String(body.lines ?? "");
      if (!rawLines.trim()) {
        return NextResponse.json(
          { error: "Paste at least one subject line." },
          { status: 400 }
        );
      }

      let proformaId: string | null = null;
      if (body.proforma_id && String(body.proforma_id).trim() !== "") {
        const rawId = String(body.proforma_id).trim();
        if (!isValidUuid(rawId)) {
          return NextResponse.json(
            { error: "Invalid proforma selection." },
            { status: 400 }
          );
        }
        proformaId = rawId;
      }

      const result = await bulkCreateSubjects(proformaId, rawLines, admin.id);
      revalidateTag("catalog", { expire: 0 });
      await logAdminAudit({
        actorUserId: admin.id,
        actorEmail: admin.email,
        action: "subjects_bulk_imported",
        entityType: "subject",
        entityId: proformaId ?? "shared",
        metadata: result,
      });

      return NextResponse.json(result, { status: 201 });
    }

    const { data, error } = validateSubjectInput(body, {
      requireClassMapping: true,
    });
    if (!data || error) {
      return NextResponse.json({ error }, { status: 400 });
    }

    const subject = await createSubject(data, admin.id);
    revalidateTag("catalog", { expire: 0 });
    await logAdminAudit({
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: "subject_created",
      entityType: "subject",
      entityId: subject.id,
      metadata: {
        subject_name: subject.subject_name,
        subject_code: subject.subject_code,
        proforma_id: subject.proforma_id,
      },
    });

    return NextResponse.json({ subject }, { status: 201 });
  } catch (err) {
    const pgErr = err as { code?: string; message?: string };
    if (pgErr?.code === "23505") {
      const msg = pgErr.message?.includes("already used by")
        ? pgErr.message
        : "This subject and code already exist for the selected proforma.";
      return NextResponse.json({ error: msg }, { status: 409 });
    }
    if (pgErr?.code === "23503") {
      return NextResponse.json(
        { error: "Selected proforma or class no longer exists." },
        { status: 400 }
      );
    }
    console.error("Failed to create subject:", err);
    return NextResponse.json(
      { error: "Failed to save subject." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const { admin, response } = await requireAdminApi(request);
  if (response) return response;

  try {
    const body = (await request.json()) as { ids?: unknown };
    if (!Array.isArray(body.ids) || body.ids.length === 0) {
      return NextResponse.json(
        { error: "Select at least one subject to delete." },
        { status: 400 }
      );
    }
    if (body.ids.length > 500) {
      return NextResponse.json(
        { error: "Maximum 500 subjects can be deleted at once." },
        { status: 400 }
      );
    }

    const uniqueIds: string[] = [];
    const seen = new Set<string>();
    for (const raw of body.ids) {
      const id = String(raw ?? "").trim();
      if (!isValidUuid(id)) {
        return NextResponse.json(
          { error: "Invalid subject ID in selection." },
          { status: 400 }
        );
      }
      if (!seen.has(id)) {
        seen.add(id);
        uniqueIds.push(id);
      }
    }

    const deleted = await deleteSubjectsBulk(uniqueIds);
    revalidateTag("catalog", { expire: 0 });
    await logAdminAudit({
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: "subjects_bulk_deleted",
      entityType: "subject",
      entityId: "bulk",
      metadata: { requested: uniqueIds.length, deleted },
    });

    return NextResponse.json({ deleted });
  } catch (err) {
    console.error("Failed to bulk delete subjects:", err);
    return NextResponse.json(
      { error: "Failed to delete selected subjects." },
      { status: 500 }
    );
  }
}
