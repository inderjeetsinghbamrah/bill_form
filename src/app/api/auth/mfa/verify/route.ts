import { NextResponse } from "next/server";
import { getAdminAuthState, logAdminAudit } from "@/lib/adminAuth";
import {
  assertSameOrigin,
  authFailureDelay,
  checkRateLimit,
  countRecentAuthFailures,
  getClientIp,
} from "@/lib/security";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  const ip = getClientIp(request);
  if (!checkRateLimit(`mfa:${ip}`, 8, 10 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Too many verification attempts. Try again later." },
      { status: 429 }
    );
  }
  const recentMfaFails = await countRecentAuthFailures(ip, ["mfa_verify_failed"], 10);
  if (recentMfaFails >= 6) {
    return NextResponse.json(
      { error: "Too many verification attempts. Try again in 10 minutes." },
      { status: 429 }
    );
  }

  const state = await getAdminAuthState();
  if (state.status !== "authorized" && state.status !== "mfa_required") {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  let factorId = "";
  let code = "";
  try {
    const body = (await request.json()) as {
      factorId?: unknown;
      code?: unknown;
    };
    factorId = String(body.factorId ?? "").trim();
    code = String(body.code ?? "").replace(/\s+/g, "");
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (!factorId || !/^\d{6}$/.test(code)) {
    return NextResponse.json(
      { error: "Enter the 6-digit authenticator code." },
      { status: 400 }
    );
  }

  const supabase = await createSupabaseServerClient();
  const { data: challenge, error: challengeErr } =
    await supabase.auth.mfa.challenge({ factorId });

  if (challengeErr || !challenge) {
    return NextResponse.json(
      { error: "Could not create verification challenge." },
      { status: 400 }
    );
  }

  const { error: verifyErr } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challenge.id,
    code,
  });

  const actor = state.status === "authorized" ? state.admin : state.user;

  if (verifyErr) {
    await logAdminAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: "mfa_verify_failed",
      entityType: "auth",
      entityId: factorId,
      metadata: { ip },
    });
    await authFailureDelay();
    return NextResponse.json(
      { error: "Invalid or expired code. Try again." },
      { status: 401 }
    );
  }

  await logAdminAudit({
    actorUserId: actor.id,
    actorEmail: actor.email,
    action: "mfa_verified",
    entityType: "auth",
    entityId: factorId,
    metadata: { ip },
  });

  return NextResponse.json({ ok: true });
}
