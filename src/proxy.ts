import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  ADMIN_ACTIVITY_COOKIE,
  getAdminPortalPath,
  signActivityToken,
  verifyActivityToken,
} from "@/lib/sessionCrypto";

const SECURE_COOKIE_DEFAULTS: CookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

const isDev = process.env.NODE_ENV !== "production";

const STRICT_GATE_CSP = isDev
  ? "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
  : "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";

function applyPrivateSecurityHeaders(response: NextResponse) {
  response.headers.set("Cache-Control", "no-store, private, max-age=0");
  response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Content-Security-Policy", STRICT_GATE_CSP);
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const gateSlug = getAdminPortalPath();
  const isGateRoute = Boolean(
    gateSlug && (pathname === `/${gateSlug}` || pathname === `/${gateSlug}/console`)
  );
  const isProtectedApi =
    pathname.startsWith("/api/admin/") || pathname.startsWith("/api/auth/");

  // Fast path: public portal root and bill APIs bypass auth entirely
  if (pathname === "/" || pathname.startsWith("/api/bills")) {
    return NextResponse.next();
  }

  // Uniform HTTP 404 for every unknown/probed path (including /admin, /login, /signin)
  // so scanners cannot distinguish common admin routes from random URLs.
  if (!isGateRoute && !isProtectedApi) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  let response = NextResponse.next({ request });

  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY;

  if (!url || !key) {
    applyPrivateSecurityHeaders(response);
    return response;
  }

  const supabase = createServerClient(url, key, {
    cookieOptions: SECURE_COOKIE_DEFAULTS,
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, {
            ...options,
            ...SECURE_COOKIE_DEFAULTS,
          })
        );
        Object.entries(headers).forEach(([k, v]) =>
          response.headers.set(k, v)
        );
      },
    },
  });

  // Verify JWT signature and refresh session cookies
  const { data } = await supabase.auth.getClaims();
  const hasClaims = Boolean(data?.claims?.sub);

  // Slide activity cookie if valid on console or admin API traffic
  if (
    hasClaims &&
    gateSlug &&
    (pathname.startsWith(`/${gateSlug}/console`) ||
      pathname.startsWith("/api/admin/"))
  ) {
    const rawActivity = request.cookies.get(ADMIN_ACTIVITY_COOKIE)?.value;
    const activityCheck = verifyActivityToken(rawActivity);
    if (!activityCheck.valid) {
      if (pathname.startsWith(`/${gateSlug}/console`)) {
        const loginUrl = request.nextUrl.clone();
        loginUrl.pathname = `/${gateSlug}`;
        loginUrl.search = "?reason=expired";
        const redirectRes = NextResponse.redirect(loginUrl);
        redirectRes.cookies.delete(ADMIN_ACTIVITY_COOKIE);
        applyPrivateSecurityHeaders(redirectRes);
        return redirectRes;
      }
      const unauth = NextResponse.json(
        { error: "Session expired." },
        { status: 401 }
      );
      unauth.cookies.delete(ADMIN_ACTIVITY_COOKIE);
      applyPrivateSecurityHeaders(unauth);
      return unauth;
    }

    // Refresh sliding last-seen timestamp at most once per minute
    const now = Date.now();
    if (now - activityCheck.lastSeen > 60 * 1000) {
      response.cookies.set(
        ADMIN_ACTIVITY_COOKIE,
        signActivityToken(activityCheck.loginAt, now),
        {
          ...SECURE_COOKIE_DEFAULTS,
          maxAge: 8 * 60 * 60,
        }
      );
    }
  }

  if (gateSlug && pathname.startsWith(`/${gateSlug}/console`) && !hasClaims) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = `/${gateSlug}`;
    loginUrl.search = "";
    const redirectRes = NextResponse.redirect(loginUrl);
    response.cookies.getAll().forEach((c) => redirectRes.cookies.set(c));
    applyPrivateSecurityHeaders(redirectRes);
    return redirectRes;
  }

  applyPrivateSecurityHeaders(response);
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
