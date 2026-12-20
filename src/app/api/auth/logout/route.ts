import { NextResponse } from "next/server";
import { logAdminAudit } from "@/lib/adminAuth";
import { ADMIN_ACTIVITY_COOKIE, assertSameOrigin } from "@/lib/security";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  await supabase.auth.signOut({ scope: "local" });

  if (user?.email) {
    await logAdminAudit({
      actorUserId: user.id,
      actorEmail: user.email,
      action: "logout",
      entityType: "auth",
    });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.delete(ADMIN_ACTIVITY_COOKIE);
  return res;
}
