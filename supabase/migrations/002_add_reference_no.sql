-- Add unique reference_no to psbte_proforma_bills for private retrieval
ALTER TABLE public.psbte_proforma_bills
  ADD COLUMN IF NOT EXISTS reference_no text;

UPDATE public.psbte_proforma_bills
SET reference_no = 'PSBTE-' || to_char(created_at, 'YYYY') || '-' || upper(substring(id::text from 1 for 6))
WHERE reference_no IS NULL;

ALTER TABLE public.psbte_proforma_bills
  ALTER COLUMN reference_no SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_psbte_proforma_bills_reference_no
  ON public.psbte_proforma_bills (reference_no);
