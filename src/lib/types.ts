export type BillType = "practical" | "theory" | "both";

export interface BillItemInput {
  serial_no: number;
  exam_date: string;
  shift_m: boolean;
  shift_e: boolean;
  subject: string;
  subject_code: string;
  class_name: string;
  no_of_students: number | null;
  rate: number | null;
  amount: number | null;
}

export interface BillFormInput {
  bill_type: BillType;
  exam_held_in: string;
  claimant_name: string;
  designation: string;
  payment_address: string;
  institution: string;
  work_from: string;
  work_to: string;
  no_of_days: string;
  bus_fare_1_from: string;
  bus_fare_1_to: string;
  bus_fare_1_amount: number;
  bus_fare_2_from: string;
  bus_fare_2_to: string;
  bus_fare_2_amount: number;
  other_expense_1_detail: string;
  other_expense_2_detail: string;
  other_expense_3_detail: string;
  other_expenses_amount: number;
  total_amount: number;
  total_in_words: string;
  bill_date: string;
  bill_passed_for: string;
  items: BillItemInput[];
}

export interface BillRecord extends BillFormInput {
  id: string;
  reference_no: string;
  created_at: string;
  updated_at: string;
}

export interface BillSummary {
  id: string;
  reference_no: string;
  bill_type: BillType;
  exam_held_in: string;
  claimant_name: string;
  designation: string;
  institution: string;
  total_amount: number;
  bill_date: string;
  created_at: string;
}
