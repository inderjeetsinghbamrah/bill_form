import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { getAdminAuthState } from "@/lib/adminAuth";
import { getAdminPortalPath, safeStringEqual } from "@/lib/security";
import { AdminLoginClient } from "@/components/AdminLoginClient";

async function GateLoginContent({
  params,
  searchParams,
}: {
  params: Promise<{ gate: string }>;
  searchParams: Promise<{ reason?: string }>;
}) {
  const [{ gate }, query] = await Promise.all([params, searchParams]);
  const expectedSlug = getAdminPortalPath();

  if (!expectedSlug || !safeStringEqual(gate, expectedSlug)) {
    notFound();
  }

  const consolePath = `/${expectedSlug}/console`;
  const auth = await getAdminAuthState();
  if (auth.status === "authorized") {
    redirect(consolePath);
  }

  return (
    <AdminLoginClient
      consolePath={consolePath}
      expired={query.reason === "expired"}
    />
  );
}

export default function SecretGateLoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ gate: string }>;
  searchParams: Promise<{ reason?: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--surface-canvas)]" />}>
      <GateLoginContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
