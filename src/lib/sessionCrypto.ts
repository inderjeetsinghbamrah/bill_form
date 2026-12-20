import crypto from "crypto";

export const ADMIN_ACTIVITY_COOKIE = "psbte_admin_act";
export const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes idle timeout
export const ABSOLUTE_TIMEOUT_MS = 8 * 60 * 60 * 1000; // 8 hours max session

export function getAdminPortalPath(): string | null {
  const raw = (process.env.ADMIN_PORTAL_PATH || "").trim();
  if (!raw || !/^[a-zA-Z0-9_-]{12,80}$/.test(raw)) {
    return null;
  }
  return raw;
}

function getSessionSecret(): string {
  const secret = (process.env.ADMIN_SESSION_SECRET || "").trim();
  if (secret.length < 32) {
    throw new Error("ADMIN_SESSION_SECRET must be set (min 32 characters).");
  }
  return secret;
}

/** Constant-time string comparison using SHA-256 digests so lengths never leak. */
export function safeStringEqual(a: string, b: string): boolean {
  const digestA = crypto.createHash("sha256").update(a, "utf8").digest();
  const digestB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

/** Creates an HMAC-signed activity token: `<loginAt>.<lastSeen>.<sig>`. */
export function signActivityToken(
  loginAtMs: number,
  lastSeenMs: number
): string {
  const payload = `${loginAtMs}.${lastSeenMs}`;
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

/** Verifies signature and checks idle (30m) + absolute (8h) session expiry. */
export function verifyActivityToken(
  token: string | undefined,
  nowMs?: number
): { valid: true; loginAt: number; lastSeen: number } | { valid: false; reason: string } {
  if (!token) return { valid: false, reason: "missing" };
  const parts = token.split(".");
  if (parts.length !== 3) return { valid: false, reason: "malformed" };
  const [loginStr, seenStr, sig] = parts;
  const loginAt = Number(loginStr);
  const lastSeen = Number(seenStr);
  if (!Number.isFinite(loginAt) || !Number.isFinite(lastSeen)) {
    return { valid: false, reason: "invalid_timestamps" };
  }
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(`${loginStr}.${seenStr}`)
    .digest("base64url");

  if (!safeStringEqual(sig, expectedSig)) {
    return { valid: false, reason: "invalid_signature" };
  }
  const currentMs = nowMs ?? Date.now();
  if (currentMs - loginAt > ABSOLUTE_TIMEOUT_MS) {
    return { valid: false, reason: "absolute_timeout" };
  }
  if (currentMs - lastSeen > IDLE_TIMEOUT_MS) {
    return { valid: false, reason: "idle_timeout" };
  }
  return { valid: true, loginAt, lastSeen };
}
