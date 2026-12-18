-- Isolated tables for PSBTE & IT Practical Examination Bill Proforma
-- Prefixed with psbte_proforma_ to avoid any interference with existing tables.

CREATE TABLE IF NOT EXISTS public.psbte_proforma_bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_type text NOT NULL DEFAULT 'practical' CHECK (bill_type IN ('practical', 'theory', 'both')),
  exam_held_in text NOT NULL DEFAULT '',
  claimant_name text NOT NULL,
  designation text NOT NULL DEFAULT '',
  payment_address text NOT NULL DEFAULT '',
  institution text NOT NULL DEFAULT '',
  work_from text NOT NULL DEFAULT '',
  work_to text NOT NULL DEFAULT '',
  no_of_days text NOT NULL DEFAULT '',
  bus_fare_1_from text NOT NULL DEFAULT '',
  bus_fare_1_to text NOT NULL DEFAULT '',
  bus_fare_1_amount numeric(12, 2) NOT NULL DEFAULT 0,
  bus_fare_2_from text NOT NULL DEFAULT '',
  bus_fare_2_to text NOT NULL DEFAULT '',
  bus_fare_2_amount numeric(12, 2) NOT NULL DEFAULT 0,
  other_expense_1_detail text NOT NULL DEFAULT '',
  other_expense_2_detail text NOT NULL DEFAULT '',
  other_expense_3_detail text NOT NULL DEFAULT '',
  other_expenses_amount numeric(12, 2) NOT NULL DEFAULT 0,
  total_amount numeric(12, 2) NOT NULL DEFAULT 0,
  total_in_words text NOT NULL DEFAULT '',
  bill_date text NOT NULL DEFAULT '',
  bill_passed_for text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.psbte_proforma_bill_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id uuid NOT NULL REFERENCES public.psbte_proforma_bills(id) ON DELETE CASCADE,
  serial_no integer NOT NULL,
  exam_date text NOT NULL DEFAULT '',
  shift_m boolean NOT NULL DEFAULT false,
  shift_e boolean NOT NULL DEFAULT false,
  subject text NOT NULL DEFAULT '',
  class_name text NOT NULL DEFAULT '',
  no_of_students integer,
  rate numeric(10, 2),
  amount numeric(12, 2)
);

CREATE INDEX IF NOT EXISTS idx_psbte_proforma_bills_created_at
  ON public.psbte_proforma_bills (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_psbte_proforma_bill_items_bill_id_sn
  ON public.psbte_proforma_bill_items (bill_id, serial_no);

ALTER TABLE public.psbte_proforma_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.psbte_proforma_bill_items ENABLE ROW LEVEL SECURITY;
