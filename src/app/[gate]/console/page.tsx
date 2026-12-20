import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { getAdminAuthState } from "@/lib/adminAuth";
import {
  listAllClasses,
  listAllProformas,
  listAllSubjects,
  listRecentAuditLogs,
} from "@/lib/catalogQueries";
import { getAdminPortalPath, safeStringEqual } from "@/lib/security";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { AdminConsoleClient } from "@/components/AdminConsoleClient";
import { AdminMfaGate } from "@/components/AdminMfaGate";
import { AdminSkeleton } from "@/components/LedgerLoader";

async function GateConsoleContent({
  params,
  searchParams,
}: {
  params: Promise<{ gate: string }>;
  searchParams: Promise<{ setup?: string }>;
}) {
  const [{ gate }, query] = await Promise.all([params, searchParams]);
  const expectedSlug = getAdminPortalPath();

  if (!expectedSlug || !safeStringEqual(gate, expectedSlug)) {
    notFound();
  }

  const loginPath = `/${expectedSlug}`;
  const state = await getAdminAuthState();

  if (state.status === "unauthenticated" || state.status === "forbidden") {
    redirect(loginPath);
  }
  if (state.status === "mfa_required") {
    return (
      <AdminMfaGate
        email={state.user.email}
        factorId={state.factorId}
        loginPath={loginPath}
      />
    );
  }

  const supabase = await createSupabaseServerClient();
  const [proformas, subjects, classes, auditLogs, factorsRes] = await Promise.all([
    listAllProformas(),
    listAllSubjects("all"),
    listAllClasses("all"),
    listRecentAuditLogs(25),
    supabase.auth.mfa.listFactors(),
  ]);

  const verifiedFactors =
    factorsRes.data?.totp
      ?.filter((f) => f.status === "verified")
      .map((f) => ({
        id: f.id,
        friendlyName: f.friendly_name || "Authenticator app",
      })) ?? [];

  return (
    <AdminConsoleClient
      admin={{
        ...state.admin,
        verifiedFactors,
      }}
      loginPath={loginPath}
      initialTab={query.setup === "password" ? "security" : "proformas"}
      initialProformas={proformas}
      initialSubjects={subjects}
      initialClasses={classes}
      initialAuditLogs={auditLogs}
    />
  );
}

export default function SecretGateConsolePage({
  params,
  searchParams,
}: {
  params: Promise<{ gate: string }>;
  searchParams: Promise<{ setup?: string }>;
}) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <GateConsoleContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
