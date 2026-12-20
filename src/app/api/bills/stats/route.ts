import { NextResponse } from "next/server";
import { getDashboardStats } from "@/lib/billQueries";

export async function GET() {
  try {
    const stats = await getDashboardStats();
    return NextResponse.json(stats, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Failed to load dashboard stats:", err);
    return NextResponse.json(
      { error: "Failed to load dashboard stats" },
      { status: 500 }
    );
  }
}
