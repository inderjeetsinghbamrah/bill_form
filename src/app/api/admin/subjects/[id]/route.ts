import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { logAdminAudit, requireAdminApi } from "@/lib/adminAuth";
import {
  deleteSubject,
  isValidUuid,
  toggleSubjectActive,
  updateSubject,
  validateSubjectInput,
} from "@/lib/catalogQueries";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const { admin, response } = await requireAdminApi(request);
  if (response) return response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid subject ID." }, { status: 400 });
  }

  try {
    const body = (await request.json()) as { is_active?: unknown };
    if (typeof body.is_active !== "boolean") {
      return NextResponse.json(
        { error: "is_active boolean is required." },
        { status: 400 }
      );
    }

    const subject = await toggleSubjectActive(id, body.is_active, admin.id);
    if (!subject) {
      return NextResponse.json(
        { error: "Subject not found." },
        { status: 404 }
      );
    }

    revalidateTag("catalog", { expire: 0 });
    await logAdminAudit({
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: body.is_active ? "subject_activated" : "subject_deactivated",
      entityType: "subject",
      entityId: subject.id,
      metadata: { subject_name: subject.subject_name, is_active: body.is_active },
    });

    return NextResponse.json({ subject });
  } catch (err) {
    console.error("Failed to toggle subject status:", err);
    return NextResponse.json(
      { error: "Failed to update subject status." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request, context: RouteContext) {
  const { admin, response } = await requireAdminApi(request);
  if (response) return response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid subject ID." }, { status: 400 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const { data, error } = validateSubjectInput(body, {
      requireClassMapping: true,
    });
    if (!data || error) {
      return NextResponse.json({ error }, { status: 400 });
    }

    const subject = await updateSubject(id, data, admin.id);
    if (!subject) {
      return NextResponse.json(
        { error: "Subject not found." },
        { status: 404 }
      );
    }

    revalidateTag("catalog", { expire: 0 });
    await logAdminAudit({
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: "subject_updated",
      entityType: "subject",
      entityId: subject.id,
      metadata: {
        subject_name: subject.subject_name,
        subject_code: subject.subject_code,
        is_active: subject.is_active,
      },
    });

    return NextResponse.json({ subject });
  } catch (err) {
    const pgErr = err as { code?: string; message?: string };
    if (pgErr?.code === "23505") {
      const msg = pgErr.message?.includes("already used by")
        ? pgErr.message
        : "Duplicate subject and code for the selected proforma.";
      return NextResponse.json({ error: msg }, { status: 409 });
    }
    if (pgErr?.code === "23503") {
      return NextResponse.json(
        { error: "Selected proforma or class no longer exists." },
        { status: 400 }
      );
    }
    console.error("Failed to update subject:", err);
    return NextResponse.json(
      { error: "Failed to update subject." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const { admin, response } = await requireAdminApi(request);
  if (response) return response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid subject ID." }, { status: 400 });
  }

  try {
    const deleted = await deleteSubject(id);
    if (!deleted) {
      return NextResponse.json(
        { error: "Subject not found." },
        { status: 404 }
      );
    }

    revalidateTag("catalog", { expire: 0 });
    await logAdminAudit({
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: "subject_deleted",
      entityType: "subject",
      entityId: id,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Failed to delete subject:", err);
    return NextResponse.json(
      { error: "Failed to delete subject." },
      { status: 500 }
    );
  }
}
