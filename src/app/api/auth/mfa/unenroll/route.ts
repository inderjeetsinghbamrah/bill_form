import { NextResponse } from "next/server";
import { logAdminAudit, requireAdminApi } from "@/lib/adminAuth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function DELETE(request: Request) {
  const { admin, response } = await requireAdminApi(request);
  if (response) return response;

  if (admin.mfaEnrolled && admin.aal !== "aal2") {
    return NextResponse.json(
      { error: "Two-factor verification required." },
      { status: 403 }
    );
  }

  let factorId = "";
  try {
    const body = (await request.json()) as { factorId?: unknown };
    factorId = String(body.factorId ?? "").trim();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (!factorId) {
    return NextResponse.json({ error: "Missing factorId." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.mfa.unenroll({ factorId });

  if (error) {
    return NextResponse.json(
      { error: "Could not remove authenticator factor." },
      { status: 400 }
    );
  }

  await logAdminAudit({
    actorUserId: admin.id,
    actorEmail: admin.email,
    action: "mfa_removed",
    entityType: "auth",
    entityId: factorId,
  });

  return NextResponse.json({ ok: true });
}
