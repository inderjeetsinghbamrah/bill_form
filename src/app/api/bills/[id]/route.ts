import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/adminAuth";
import {
  deleteBill,
  getBillById,
  updateBill,
  validateBillPayload,
} from "@/lib/billQueries";
import { validateBillDates } from "@/lib/dateValidation";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: "Invalid bill ID" }, { status: 400 });
  }

  try {
    const bill = await getBillById(id);
    if (!bill) {
      return NextResponse.json({ error: "Bill not found" }, { status: 404 });
    }
    return NextResponse.json({ bill });
  } catch (err) {
    console.error("Failed to fetch bill:", err);
    return NextResponse.json(
      { error: "Failed to fetch bill" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: "Invalid bill ID" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const { admin } = await requireAdminApi(request);

    if (!admin) {
      const providedRef = String(body?.reference_no ?? "").trim().toLowerCase();
      if (!providedRef) {
        return NextResponse.json(
          { error: "Reference number or admin session is required to edit a bill." },
          { status: 401 }
        );
      }
      const existing = await getBillById(id);
      if (!existing) {
        return NextResponse.json({ error: "Bill not found" }, { status: 404 });
      }
      if (existing.reference_no.trim().toLowerCase() !== providedRef) {
        return NextResponse.json(
          { error: "Reference number does not match this bill." },
          { status: 401 }
        );
      }
    }

    const { data: input, error } = validateBillPayload(body);

    if (!input || error) {
      return NextResponse.json(
        { error: error || "Invalid bill payload." },
        { status: 400 }
      );
    }

    const dateErrors = validateBillDates(input);
    if (dateErrors.length > 0) {
      return NextResponse.json({ error: dateErrors[0] }, { status: 400 });
    }

    const bill = await updateBill(id, input);
    if (!bill) {
      return NextResponse.json({ error: "Bill not found" }, { status: 404 });
    }
    revalidateTag("bills", { expire: 0 });
    return NextResponse.json({ bill });
  } catch (err) {
    console.error("Failed to update bill:", err);
    return NextResponse.json(
      { error: "Failed to update bill" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const { response } = await requireAdminApi(request);
  if (response) return response;

  const { id } = await context.params;
  if (!UUID_REGEX.test(id)) {
    return NextResponse.json({ error: "Invalid bill ID" }, { status: 400 });
  }

  try {
    const deleted = await deleteBill(id);
    if (!deleted) {
      return NextResponse.json({ error: "Bill not found" }, { status: 404 });
    }
    revalidateTag("bills", { expire: 0 });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Failed to delete bill:", err);
    return NextResponse.json(
      { error: "Failed to delete bill" },
      { status: 500 }
    );
  }
}
