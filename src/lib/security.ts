import "server-only";

import crypto from "crypto";
import { NextResponse } from "next/server";
import { getDbPool } from "./db";
export {
  ADMIN_ACTIVITY_COOKIE,
  ABSOLUTE_TIMEOUT_MS,
  IDLE_TIMEOUT_MS,
  getAdminPortalPath,
  safeStringEqual,
  signActivityToken,
  verifyActivityToken,
} from "./sessionCrypto";

const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

/**
 * Validates that mutating browser requests originate from the same host (CSRF protection).
 */
export function assertSameOrigin(request: Request): NextResponse | null {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return null;
  }

  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return NextResponse.json(
      { error: "Cross-origin request rejected." },
      { status: 403 }
    );
  }

  const origin = request.headers.get("origin");
  if (origin) {
    const host =
      request.headers.get("x-forwarded-host") || request.headers.get("host");
    try {
      const originHost = new URL(origin).host;
      if (!host || originHost.toLowerCase() !== host.toLowerCase()) {
        return NextResponse.json(
          { error: "Origin mismatch." },
          { status: 403 }
        );
      }
    } catch {
      return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
    }
  }

  return null;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "local";
}

/** Fast in-memory sliding-window throttle. */
export function checkRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number
): boolean {
  const now = Date.now();
  if (rateLimitStore.size > 500) {
    for (const [k, v] of rateLimitStore) {
      if (v.resetAt <= now) rateLimitStore.delete(k);
    }
  }

  const entry = rateLimitStore.get(key);
  if (!entry || entry.resetAt <= now) {
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxAttempts) {
    return false;
  }
  entry.count += 1;
  return true;
}

/**
 * Persistent Postgres-backed brute-force lockout across restarts and instances.
 */
export async function countRecentAuthFailures(
  ip: string,
  actions: string[],
  windowMinutes = 15
): Promise<number> {
  try {
    const pool = getDbPool();
    const res = await pool.query<{ c: number }>(
      `SELECT COUNT(*)::int AS c
       FROM public.psbte_proforma_admin_audit_logs
       WHERE action = ANY($1::text[])
         AND metadata->>'ip' = $2
         AND created_at > now() - ($3::text || ' minutes')::interval`,
      [actions, ip, String(windowMinutes)]
    );
    return res.rows[0]?.c ?? 0;
  } catch {
    return 0;
  }
}

/** Small randomized delay to blunt timing analysis on failed auth attempts. */
export async function authFailureDelay(): Promise<void> {
  const ms = 350 + crypto.randomInt(0, 250);
  await new Promise((resolve) => setTimeout(resolve, ms));
}
