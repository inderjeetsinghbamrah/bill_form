import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { logAdminAudit, requireAdminApi } from "@/lib/adminAuth";
import {
  createProforma,
  listAllProformas,
  validateProformaInput,
} from "@/lib/catalogQueries";

export async function GET(request: Request) {
  const { response } = await requireAdminApi(request);
  if (response) return response;

  try {
    const proformas = await listAllProformas();
    return NextResponse.json({ proformas });
  } catch (err) {
    console.error("Failed to list proformas:", err);
    return NextResponse.json(
      { error: "Failed to load proformas." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const { admin, response } = await requireAdminApi(request);
  if (response) return response;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const { data, error } = validateProformaInput(body, false);
    if (!data || error) {
      return NextResponse.json({ error }, { status: 400 });
    }

    const proforma = await createProforma(data, admin.id);
    revalidateTag("catalog", { expire: 0 });
    await logAdminAudit({
      actorUserId: admin.id,
      actorEmail: admin.email,
      action: "proforma_created",
      entityType: "proforma",
      entityId: proforma.id,
      metadata: { slug: proforma.slug, name: proforma.name, status: proforma.status },
    });

    return NextResponse.json({ proforma }, { status: 201 });
  } catch (err) {
    const pgCode = (err as { code?: string })?.code;
    if (pgCode === "23505") {
      return NextResponse.json(
        { error: "A proforma with this slug already exists." },
        { status: 409 }
      );
    }
    console.error("Failed to create proforma:", err);
    return NextResponse.json(
      { error: "Failed to create proforma." },
      { status: 500 }
    );
  }
}
