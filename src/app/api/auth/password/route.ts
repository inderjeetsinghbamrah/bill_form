import { NextResponse } from "next/server";
import { logAdminAudit, requireAdminApi } from "@/lib/adminAuth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const { admin, response } = await requireAdminApi(request);
  if (response) return response;

  let password = "";
  try {
    const body = (await request.json()) as { password?: unknown };
    password = String(body.password ?? "");
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (password.length < 12 || password.length > 128) {
    return NextResponse.json(
      { error: "Password must be between 12 and 128 characters." },
      { status: 400 }
    );
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return NextResponse.json(
      { error: error.message || "Could not update password." },
      { status: 400 }
    );
  }

  await logAdminAudit({
    actorUserId: admin.id,
    actorEmail: admin.email,
    action: "password_updated",
    entityType: "auth",
  });

  return NextResponse.json({ ok: true });
}
