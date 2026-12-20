import "server-only";

import { io } from "next/cache";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDbPool } from "./db";
import {
  ADMIN_ACTIVITY_COOKIE,
  assertSameOrigin,
  safeStringEqual,
  verifyActivityToken,
} from "./security";
import { createSupabaseServerClient } from "./supabase/server";

export const AUTHORIZED_ADMIN_EMAIL = "inderjeet.s.bamrah@gmail.com";

export interface VerifiedAdmin {
  id: string;
  email: string;
  aal: "aal1" | "aal2";
  mfaEnrolled: boolean;
}

export type AdminAuthState =
  | { status: "authorized"; admin: VerifiedAdmin }
  | { status: "mfa_required"; user: { id: string; email: string }; factorId: string }
  | { status: "unauthenticated" }
  | { status: "forbidden"; reason: string };

export async function isEmailActiveInAdminTable(
  userId: string,
  email: string
): Promise<boolean> {
  const pool = getDbPool();
  const res = await pool.query<{ id: string }>(
    `SELECT id
     FROM public.psbte_proforma_admins
     WHERE user_id = $1
       AND lower(email) = lower($2)
       AND is_active = true
       AND role = 'super_admin'
     LIMIT 1`,
    [userId, email]
  );
  return res.rows.length > 0;
}

export async function getAdminAuthState(options?: {
  allowMissingActivity?: boolean;
}): Promise<AdminAuthState> {
  const cookieStore = await cookies();
  const activityToken = cookieStore.get(ADMIN_ACTIVITY_COOKIE)?.value;
  if (!options?.allowMissingActivity) {
    if (!activityToken) {
      return { status: "unauthenticated" };
    }
    // Defer synchronous Date.now() inside verifyActivityToken past Partial Prefetching runtime prerender
    await io();
    const check = verifyActivityToken(activityToken);
    if (!check.valid) {
      return { status: "unauthenticated" };
    }
  }

  const supabase = await createSupabaseServerClient();

  // Always call getUser() (server-verified against Supabase Auth) — never getSession()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user || !user.email) {
    return { status: "unauthenticated" };
  }

  const normalizedEmail = user.email.trim().toLowerCase();

  if (!user.email_confirmed_at) {
    return { status: "forbidden", reason: "Email address is not verified." };
  }

  if (!safeStringEqual(normalizedEmail, AUTHORIZED_ADMIN_EMAIL)) {
    return { status: "forbidden", reason: "Account is not authorized." };
  }

  // Only trust server-controlled app_metadata — never user_metadata
  if (user.app_metadata?.psbte_admin !== true) {
    return { status: "forbidden", reason: "Admin claim is not provisioned." };
  }

  const inAllowlist = await isEmailActiveInAdminTable(user.id, normalizedEmail);
  if (!inAllowlist) {
    return { status: "forbidden", reason: "Account is not active in admin registry." };
  }

  const [aalResult, factorsResult] = await Promise.all([
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.auth.mfa.listFactors(),
  ]);

  const verifiedTotp =
    factorsResult.data?.totp?.filter((f) => f.status === "verified") ?? [];
  const mfaEnrolled = verifiedTotp.length > 0;
  const currentLevel =
    aalResult.data?.currentLevel === "aal2" ? "aal2" : "aal1";

  if (mfaEnrolled && currentLevel !== "aal2") {
    return {
      status: "mfa_required",
      user: { id: user.id, email: normalizedEmail },
      factorId: verifiedTotp[0].id,
    };
  }

  return {
    status: "authorized",
    admin: {
      id: user.id,
      email: normalizedEmail,
      aal: currentLevel,
      mfaEnrolled,
    },
  };
}

export async function requireAdminApi(
  request: Request
): Promise<
  { admin: VerifiedAdmin; response: null } | { admin: null; response: NextResponse }
> {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return { admin: null, response: csrfError };

  const state = await getAdminAuthState();
  if (state.status === "authorized") {
    return { admin: state.admin, response: null };
  }

  if (state.status === "mfa_required") {
    return {
      admin: null,
      response: NextResponse.json(
        { error: "Two-factor verification required.", code: "MFA_REQUIRED" },
        { status: 403 }
      ),
    };
  }

  if (state.status === "forbidden") {
    return {
      admin: null,
      response: NextResponse.json({ error: "Forbidden." }, { status: 403 }),
    };
  }

  return {
    admin: null,
    response: NextResponse.json({ error: "Authentication required." }, { status: 401 }),
  };
}

export async function logAdminAudit(entry: {
  actorUserId?: string | null;
  actorEmail: string;
  action: string;
  entityType: "auth" | "proforma" | "subject" | "class";
  entityId?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const pool = getDbPool();
    await pool.query(
      `INSERT INTO public.psbte_proforma_admin_audit_logs (
        actor_user_id, actor_email, action, entity_type, entity_id, metadata
      ) VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [
        entry.actorUserId ?? null,
        entry.actorEmail.slice(0, 200),
        entry.action.slice(0, 80),
        entry.entityType,
        (entry.entityId ?? "").slice(0, 120),
        JSON.stringify(entry.metadata ?? {}),
      ]
    );
  } catch (err) {
    console.error("Failed to record admin audit log:", err);
  }
}
