import { NextResponse } from "next/server";
import {
  AUTHORIZED_ADMIN_EMAIL,
  isEmailActiveInAdminTable,
  logAdminAudit,
} from "@/lib/adminAuth";
import {
  ADMIN_ACTIVITY_COOKIE,
  assertSameOrigin,
  authFailureDelay,
  checkRateLimit,
  countRecentAuthFailures,
  getClientIp,
  safeStringEqual,
  signActivityToken,
} from "@/lib/security";
import { SECURE_COOKIE_DEFAULTS, createSupabaseServerClient } from "@/lib/supabase/server";

const FAILURE_ACTIONS = ["login_failed", "login_denied_email", "login_honeypot"];

export async function POST(request: Request) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  const ip = getClientIp(request);
  if (!checkRateLimit(`login:${ip}`, 6, 15 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Too many failed attempts. Try again later." },
      { status: 429 }
    );
  }

  // Persistent DB-backed lockout (survives restarts and multi-instance deployments)
  const recentFailures = await countRecentAuthFailures(ip, FAILURE_ACTIONS, 15);
  if (recentFailures >= 5) {
    return NextResponse.json(
      { error: "Too many failed attempts. Try again in 15 minutes." },
      { status: 429 }
    );
  }

  let email = "";
  let password = "";
  let honeypot = "";
  try {
    const body = (await request.json()) as {
      email?: unknown;
      password?: unknown;
      website?: unknown;
    };
    email = String(body.email ?? "").trim().toLowerCase();
    password = String(body.password ?? "");
    honeypot = String(body.website ?? "").trim();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  // Automated bot trap
  if (honeypot.length > 0) {
    await logAdminAudit({
      actorEmail: email || "bot",
      action: "login_honeypot",
      entityType: "auth",
      metadata: { ip },
    });
    await authFailureDelay();
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
  }

  if (!email || !password || email.length > 200 || password.length > 200) {
    return NextResponse.json(
      { error: "Enter both email and password." },
      { status: 400 }
    );
  }

  // Constant-time email allowlist check + randomized delay on failure
  if (!safeStringEqual(email, AUTHORIZED_ADMIN_EMAIL)) {
    await logAdminAudit({
      actorEmail: email,
      action: "login_denied_email",
      entityType: "auth",
      metadata: { ip },
    });
    await authFailureDelay();
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    await logAdminAudit({
      actorEmail: email,
      action: "login_failed",
      entityType: "auth",
      metadata: { ip },
    });
    await authFailureDelay();
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
  }

  const hasAdminClaim = data.user.app_metadata?.psbte_admin === true;
  const confirmed = Boolean(data.user.email_confirmed_at);
  const inAllowlist =
    hasAdminClaim && confirmed
      ? await isEmailActiveInAdminTable(data.user.id, email)
      : false;

  if (!hasAdminClaim || !confirmed || !inAllowlist) {
    await supabase.auth.signOut({ scope: "local" });
    await logAdminAudit({
      actorUserId: data.user.id,
      actorEmail: email,
      action: "login_denied_missing_role",
      entityType: "auth",
      metadata: { ip, hasAdminClaim, confirmed, inAllowlist },
    });
    await authFailureDelay();
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
  }

  const [aalResult, factorsResult] = await Promise.all([
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.auth.mfa.listFactors(),
  ]);
  const verifiedTotp =
    factorsResult.data?.totp?.filter((f) => f.status === "verified") ?? [];
  const mfaRequired =
    verifiedTotp.length > 0 && aalResult.data?.currentLevel !== "aal2";

  await logAdminAudit({
    actorUserId: data.user.id,
    actorEmail: email,
    action: mfaRequired ? "login_password_ok_mfa_pending" : "login_success",
    entityType: "auth",
    metadata: { ip, mfaRequired },
  });

  const now = Date.now();
  const res = NextResponse.json({
    ok: true,
    mfaRequired,
    factorId: mfaRequired ? verifiedTotp[0].id : null,
  });
  res.cookies.set(ADMIN_ACTIVITY_COOKIE, signActivityToken(now, now), {
    ...SECURE_COOKIE_DEFAULTS,
    maxAge: 8 * 60 * 60,
  });
  return res;
}
