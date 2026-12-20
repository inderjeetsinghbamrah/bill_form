import { NextResponse } from "next/server";
import { logAdminAudit, requireAdminApi } from "@/lib/adminAuth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const { admin, response } = await requireAdminApi(request);
  if (response) return response;

  const supabase = await createSupabaseServerClient();

  // Remove stale unverified factors so re-enrollment works smoothly
  const { data: existing } = await supabase.auth.mfa.listFactors();
  for (const factor of existing?.all ?? []) {
    if (factor.factor_type === "totp" && factor.status === "unverified") {
      await supabase.auth.mfa.unenroll({ factorId: factor.id });
    }
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "PSBTE Admin Authenticator",
  });

  if (error || !data) {
    return NextResponse.json(
      { error: "Could not start authenticator enrollment." },
      { status: 500 }
    );
  }

  await logAdminAudit({
    actorUserId: admin.id,
    actorEmail: admin.email,
    action: "mfa_enroll_started",
    entityType: "auth",
    entityId: data.id,
  });

  return NextResponse.json({
    factorId: data.id,
    qrCode: data.totp.qr_code,
    secret: data.totp.secret,
    uri: data.totp.uri,
  });
}
