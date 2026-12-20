import { Suspense } from "react";
import { io } from "next/cache";
import { getCachedDashboardStats } from "@/lib/billQueries";
import { getCachedPublicCatalog } from "@/lib/catalogQueries";
import { getExamHeldInOptions, getTodayDDMMYYYY } from "@/lib/examSessions";
import { BillWorkspace } from "@/components/BillWorkspace";
import { DashboardSkeleton } from "@/components/LedgerLoader";
import type { DashboardStats, PublicCatalog } from "@/lib/types";

async function InitialWorkspace() {
  const [statsResult, catalogResult] = await Promise.allSettled([
    getCachedDashboardStats(),
    getCachedPublicCatalog(),
  ]);
  await io();
  const initialExamSessions = getExamHeldInOptions();
  const initialBillDate = getTodayDDMMYYYY();

  const initialStats: DashboardStats | null =
    statsResult.status === "fulfilled" ? statsResult.value : null;
  const initialStatsError = statsResult.status === "rejected";
  const initialCatalog: PublicCatalog | null =
    catalogResult.status === "fulfilled" ? catalogResult.value : null;

  return (
    <BillWorkspace
      initialStats={initialStats}
      initialStatsError={initialStatsError}
      initialCatalog={initialCatalog}
      initialExamSessions={initialExamSessions}
      initialBillDate={initialBillDate}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <InitialWorkspace />
    </Suspense>
  );
}
