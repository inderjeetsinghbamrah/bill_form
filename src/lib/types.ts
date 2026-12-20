export type BillType = "practical" | "theory" | "both";
export type ExaminerType = "" | "internal" | "external";
export type ProformaStatus = "active" | "planned" | "archived";

export interface ProformaType {
  id: string;
  slug: string;
  name: string;
  description: string;
  form_heading: string;
  badge_label: string;
  default_bill_type: BillType;
  default_rows: number;
  default_rate: number | null;
  status: ProformaStatus;
  sort_order: number;
  subject_count?: number;
  bill_count?: number;
}

export interface SubjectRecord {
  id: string;
  proforma_id: string | null;
  proforma_slug?: string | null;
  proforma_name?: string | null;
  subject_name: string;
  subject_code: string;
  default_class: string;
  default_rate: number | null;
  is_active: boolean;
  sort_order: number;
  apply_all_classes?: boolean;
  class_ids?: string[];
}

export interface SubjectOption {
  label: string;
  code: string;
  defaultClass: string;
  defaultRate: number | null;
  applyAllClasses?: boolean;
  classCount?: number;
}

export interface ClassRecord {
  id: string;
  proforma_id: string | null;
  proforma_slug?: string | null;
  proforma_name?: string | null;
  class_name: string;
  course_name: string;
  semester: string;
  code: string;
  is_active: boolean;
  sort_order: number;
}

export interface ClassOption {
  label: string;
  courseName: string;
  semester: string;
  code: string;
}

export interface PublicCatalog {
  proformas: ProformaType[];
  subjects: SubjectRecord[];
  classes: ClassRecord[];
}

export interface AuditLogEntry {
  id: string;
  actor_email: string;
  action: string;
  entity_type: "auth" | "proforma" | "subject" | "class";
  entity_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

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
  proforma_slug?: string;
  bill_type: BillType;
  examiner_type?: ExaminerType;
  basic_pay?: string;
  pan_no?: string;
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
  proforma_slug: string;
  created_at: string;
  updated_at: string;
}

export interface BillSummary {
  id: string;
  reference_no: string;
  proforma_slug?: string;
  bill_type: BillType;
  exam_held_in: string;
  claimant_name: string;
  designation: string;
  institution: string;
  total_amount: number;
  bill_date: string;
  created_at: string;
}

export interface InstitutionStat {
  institution: string;
  count: number;
  totalAmount: number;
}

export interface DashboardStats {
  totalBills: number;
  totalAmount: number;
  averageAmount: number;
  thisMonthBills: number;
  byType: {
    practical: number;
    theory: number;
    both: number;
  };
  topInstitutions: InstitutionStat[];
  recentBills: BillSummary[];
}
