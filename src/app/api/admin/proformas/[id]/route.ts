import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { logAdminAudit, requireAdminApi } from "@/lib/adminAuth";
import {
  deleteProforma,
  isValidUuid,
  updateProforma,
  validateProformaInput,
} from "@/lib/catalogQueries";

type RouteContext = { params: Promise<{ id: string }> };

export async function PUT(request: Request, context: RouteContext) {
  const { admin, response } = await requireAdminApi(request);
  if (response) return response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid proforma ID." }, { status: 400 });
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const { data, error } = validateProformaInput(body, true);
    if (!data || error) {
      return NextResponse.json({ error }, { status: 400 });
    }

    const proforma = await updateProforma(id, data, admin.id);
    if (!proforma) {
      return NextResponse.json(
        { error: "Proforma not found." },
        { status: 404 }
      );
    }

    revalidateTag("catalog", { expire: 0 });
    await logAdminAudit({
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: "proforma_updated",
      entityType: "proforma",
      entityId: proforma.id,
      metadata: { slug: proforma.slug, name: proforma.name, status: proforma.status },
    });

    return NextResponse.json({ proforma });
  } catch (err) {
    console.error("Failed to update proforma:", err);
    return NextResponse.json(
      { error: "Failed to update proforma." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const { admin, response } = await requireAdminApi(request);
  if (response) return response;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "Invalid proforma ID." }, { status: 400 });
  }

  try {
    const result = await deleteProforma(id);
    if (!result.deleted) {
      const status = result.reason === "not_found" ? 404 : 409;
      return NextResponse.json(
        {
          error:
            result.reason === "not_found"
              ? "Proforma not found."
              : result.reason,
        },
        { status }
      );
    }

    revalidateTag("catalog", { expire: 0 });
    await logAdminAudit({
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: "proforma_deleted",
      entityType: "proforma",
      entityId: id,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Failed to delete proforma:", err);
    return NextResponse.json(
      { error: "Failed to delete proforma." },
      { status: 500 }
    );
  }
}
