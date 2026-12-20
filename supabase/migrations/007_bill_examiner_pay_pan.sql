-- 007_bill_examiner_pay_pan.sql
-- Adds optional examiner_type, basic_pay, and pan_no columns to public.psbte_proforma_bills.

ALTER TABLE public.psbte_proforma_bills
  ADD COLUMN IF NOT EXISTS examiner_type text NOT NULL DEFAULT ''
    CHECK (examiner_type IN ('', 'internal', 'external')),
  ADD COLUMN IF NOT EXISTS basic_pay text NOT NULL DEFAULT ''
    CHECK (length(basic_pay) <= 40),
  ADD COLUMN IF NOT EXISTS pan_no text NOT NULL DEFAULT ''
    CHECK (length(pan_no) <= 20);
