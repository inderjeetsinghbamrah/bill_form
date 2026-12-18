import { NextResponse } from "next/server";
import {
  createBill,
  normalizeBillInput,
  searchBills,
} from "@/lib/billQueries";
import { validateBillDates } from "@/lib/dateValidation";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const referenceNo = searchParams.get("ref") ?? "";
    const name = searchParams.get("name") ?? "";
    const institution = searchParams.get("department") ?? "";
    const examHeldIn = searchParams.get("session") ?? "";

    const bills = await searchBills({
      referenceNo,
      name,
      institution,
      examHeldIn,
    });
    return NextResponse.json({ bills });
  } catch (err) {
    console.error("Failed to search bills:", err);
    return NextResponse.json(
      { error: "Failed to search bills" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const input = normalizeBillInput(body);

    if (!input.claimant_name) {
      return NextResponse.json(
        { error: "Claimant Name is required" },
        { status: 400 }
      );
    }

    const dateErrors = validateBillDates(input);
    if (dateErrors.length > 0) {
      return NextResponse.json({ error: dateErrors[0] }, { status: 400 });
    }

    const bill = await createBill(input);
    return NextResponse.json({ bill }, { status: 201 });
  } catch (err) {
    console.error("Failed to create bill:", err);
    return NextResponse.json(
      { error: "Failed to save bill" },
      { status: 500 }
    );
  }
}
