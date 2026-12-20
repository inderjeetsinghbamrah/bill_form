import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { logAdminAudit, requireAdminApi } from "@/lib/adminAuth";
import {
  bulkUpsertClassRows,
  createClass,
  deleteClassesBulk,
  isValidUuid,
  listAllClasses,
  validateClassInput,
  type ClassInput,
} from "@/lib/catalogQueries";

export async function GET(request: Request) {
  const { response } = await requireAdminApi(request);
  if (response) return response;

  try {
    const { searchParams } = new URL(request.url);
    const proformaId = searchParams.get("proformaId");
    const classes = await listAllClasses(proformaId);
    return NextResponse.json({ classes });
  } catch (err) {
    console.error("Failed to list classes:", err);
    return NextResponse.json(
      { error: "Failed to load classes." },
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
          { error: "No rows provided to import." },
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
      const validRows: ClassInput[] = [];
      let invalidCount = 0;

      for (const raw of body.bulk_rows) {
        if (!raw || typeof raw !== "object") {
          invalidCount += 1;
          continue;
        }
        const { data, error } = validateClassInput(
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
          { error: "No valid class rows found in the uploaded file." },
          { status: 400 }
        );
      }

      const result = await bulkUpsertClassRows(
        validRows,
        duplicateMode,
        admin.id
      );
      revalidateTag("catalog", { expire: 0 });
      await logAdminAudit({
        actorUserId: admin.id,
        actorEmail: admin.email,
        action: "classes_excel_imported",
        entityType: "class",
        entityId: duplicateMode,
        metadata: { ...result, invalidCount },
      });

      return NextResponse.json(
        { ...result, invalid: invalidCount },
        { status: 201 }
      );
    }

    const { data, error } = validateClassInput(body);
    if (!data || error) {
      return NextResponse.json({ error }, { status: 400 });
    }

    const item = await createClass(data, admin.id);
    revalidateTag("catalog", { expire: 0 });
    await logAdminAudit({
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: "class_created",
      entityType: "class",
      entityId: item.id,
      metadata: {
        class_name: item.class_name,
        course_name: item.course_name,
        semester: item.semester,
        proforma_id: item.proforma_id,
      },
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    const pgErr = err as { code?: string; message?: string };
    if (pgErr?.code === "23505") {
      const msg =
        pgErr.message?.includes("already used by") ||
        pgErr.message?.includes("already exists")
          ? pgErr.message
          : "This class, course, and semester combination already exists for the selected proforma.";
      return NextResponse.json({ error: msg }, { status: 409 });
    }
    if (pgErr?.code === "23503") {
      return NextResponse.json(
        { error: "Selected proforma no longer exists." },
        { status: 400 }
      );
    }
    console.error("Failed to create class:", err);
    return NextResponse.json(
      { error: "Failed to save class." },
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
        { error: "Select at least one class to delete." },
        { status: 400 }
      );
    }
    if (body.ids.length > 500) {
      return NextResponse.json(
        { error: "Maximum 500 classes can be deleted at once." },
        { status: 400 }
      );
    }

    const uniqueIds: string[] = [];
    const seen = new Set<string>();
    for (const raw of body.ids) {
      const id = String(raw ?? "").trim();
      if (!isValidUuid(id)) {
        return NextResponse.json(
          { error: "Invalid class ID in selection." },
          { status: 400 }
        );
      }
      if (!seen.has(id)) {
        seen.add(id);
        uniqueIds.push(id);
      }
    }

    const deleted = await deleteClassesBulk(uniqueIds);
    revalidateTag("catalog", { expire: 0 });
    await logAdminAudit({
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: "classes_bulk_deleted",
      entityType: "class",
      entityId: "bulk",
      metadata: { requested: uniqueIds.length, deleted },
    });

    return NextResponse.json({ deleted });
  } catch (err) {
    console.error("Failed to bulk delete classes:", err);
    return NextResponse.json(
      { error: "Failed to delete selected classes." },
      { status: 500 }
    );
  }
}
