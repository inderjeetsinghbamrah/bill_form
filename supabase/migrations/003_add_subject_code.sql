ALTER TABLE public.psbte_proforma_bill_items
  ADD COLUMN IF NOT EXISTS subject_code text NOT NULL DEFAULT '';
