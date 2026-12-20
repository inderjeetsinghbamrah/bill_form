import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { logAdminAudit, requireAdminApi } from "@/lib/adminAuth";
import {
  deleteClass,
  isValidUuid,
  toggleClassActive,
  updateClass,
  validateClassInput,
} from "@/lib/catalogQueries";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const { admin, response } = await requireAdminApi(request);
  if (response) return response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid class ID." }, { status: 400 });
  }

  try {
    const body = (await request.json()) as { is_active?: unknown };
    if (typeof body.is_active !== "boolean") {
      return NextResponse.json(
        { error: "is_active boolean is required." },
        { status: 400 }
      );
    }

    const item = await toggleClassActive(id, body.is_active, admin.id);
    if (!item) {
      return NextResponse.json({ error: "Class not found." }, { status: 404 });
    }

    revalidateTag("catalog", { expire: 0 });
    await logAdminAudit({
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: body.is_active ? "class_activated" : "class_deactivated",
      entityType: "class",
      entityId: item.id,
      metadata: { class_name: item.class_name, is_active: body.is_active },
    });

    return NextResponse.json({ item });
  } catch (err) {
    console.error("Failed to toggle class status:", err);
    return NextResponse.json(
      { error: "Failed to update class status." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request, context: RouteContext) {
  const { admin, response } = await requireAdminApi(request);
  if (response) return response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid class ID." }, { status: 400 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const { data, error } = validateClassInput(body);
    if (!data || error) {
      return NextResponse.json({ error }, { status: 400 });
    }

    const item = await updateClass(id, data, admin.id);
    if (!item) {
      return NextResponse.json({ error: "Class not found." }, { status: 404 });
    }

    revalidateTag("catalog", { expire: 0 });
    await logAdminAudit({
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: "class_updated",
      entityType: "class",
      entityId: item.id,
      metadata: {
        class_name: item.class_name,
        course_name: item.course_name,
        semester: item.semester,
        is_active: item.is_active,
      },
    });

    return NextResponse.json({ item });
  } catch (err) {
    const pgErr = err as { code?: string; message?: string };
    if (pgErr?.code === "23505") {
      const msg =
        pgErr.message?.includes("already used by") ||
        pgErr.message?.includes("already exists")
          ? pgErr.message
          : "Duplicate class, course, and semester for the selected proforma.";
      return NextResponse.json({ error: msg }, { status: 409 });
    }
    if (pgErr?.code === "23503") {
      return NextResponse.json(
        { error: "Selected proforma no longer exists." },
        { status: 400 }
      );
    }
    console.error("Failed to update class:", err);
    return NextResponse.json(
      { error: "Failed to update class." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const { admin, response } = await requireAdminApi(request);
  if (response) return response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid class ID." }, { status: 400 });
  }

  try {
    const deleted = await deleteClass(id);
    if (!deleted) {
      return NextResponse.json({ error: "Class not found." }, { status: 404 });
    }

    revalidateTag("catalog", { expire: 0 });
    await logAdminAudit({
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: "class_deleted",
      entityType: "class",
      entityId: id,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Failed to delete class:", err);
    return NextResponse.json(
      { error: "Failed to delete class." },
      { status: 500 }
    );
  }
}
