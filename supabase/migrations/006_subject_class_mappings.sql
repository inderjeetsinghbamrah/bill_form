-- 006_subject_class_mappings.sql
-- Adds relational many-to-many mapping between subjects and classes/semesters/courses,
-- plus apply_all_classes flag so "All classes" stays accurate even as new classes are added.

ALTER TABLE public.psbte_proforma_subjects
  ADD COLUMN IF NOT EXISTS apply_all_classes boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.psbte_proforma_subject_classes (
  subject_id uuid NOT NULL REFERENCES public.psbte_proforma_subjects(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.psbte_proforma_classes(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (subject_id, class_id)
);

CREATE INDEX IF NOT EXISTS idx_psbte_proforma_subject_classes_class_id
  ON public.psbte_proforma_subject_classes (class_id);

ALTER TABLE public.psbte_proforma_subject_classes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.psbte_proforma_subject_classes FROM PUBLIC;
GRANT SELECT ON public.psbte_proforma_subject_classes TO anon, authenticated;
GRANT INSERT, DELETE ON public.psbte_proforma_subject_classes TO authenticated;

DROP POLICY IF EXISTS "psbte_subject_classes_public_read" ON public.psbte_proforma_subject_classes;
CREATE POLICY "psbte_subject_classes_public_read"
  ON public.psbte_proforma_subject_classes
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.psbte_proforma_subjects s
      WHERE s.id = psbte_proforma_subject_classes.subject_id
        AND s.is_active = true
    )
    AND EXISTS (
      SELECT 1 FROM public.psbte_proforma_classes c
      WHERE c.id = psbte_proforma_subject_classes.class_id
        AND c.is_active = true
    )
  );

DROP POLICY IF EXISTS "psbte_subject_classes_admin_select" ON public.psbte_proforma_subject_classes;
CREATE POLICY "psbte_subject_classes_admin_select"
  ON public.psbte_proforma_subject_classes
  FOR SELECT
  TO authenticated
  USING (
    coalesce((select auth.jwt()) -> 'app_metadata' ->> 'psbte_admin', 'false') = 'true'
    AND EXISTS (
      SELECT 1 FROM public.psbte_proforma_admins a
      WHERE a.user_id = (select auth.uid())
        AND a.is_active = true
        AND a.role = 'super_admin'
    )
  );

DROP POLICY IF EXISTS "psbte_subject_classes_admin_insert" ON public.psbte_proforma_subject_classes;
CREATE POLICY "psbte_subject_classes_admin_insert"
  ON public.psbte_proforma_subject_classes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    coalesce((select auth.jwt()) -> 'app_metadata' ->> 'psbte_admin', 'false') = 'true'
    AND EXISTS (
      SELECT 1 FROM public.psbte_proforma_admins a
      WHERE a.user_id = (select auth.uid())
        AND a.is_active = true
        AND a.role = 'super_admin'
    )
  );

DROP POLICY IF EXISTS "psbte_subject_classes_admin_delete" ON public.psbte_proforma_subject_classes;
CREATE POLICY "psbte_subject_classes_admin_delete"
  ON public.psbte_proforma_subject_classes
  FOR DELETE
  TO authenticated
  USING (
    coalesce((select auth.jwt()) -> 'app_metadata' ->> 'psbte_admin', 'false') = 'true'
    AND EXISTS (
      SELECT 1 FROM public.psbte_proforma_admins a
      WHERE a.user_id = (select auth.uid())
        AND a.is_active = true
        AND a.role = 'super_admin'
    )
  );
