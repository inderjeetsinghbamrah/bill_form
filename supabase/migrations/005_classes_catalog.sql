-- 005_classes_catalog.sql
-- Adds proforma-scoped Class / Semester / Course catalog table and updates audit log entity_type check.
-- Strictly prefixed with psbte_proforma_ to stay isolated in the shared database.

-- 1. Allow 'class' entries in immutable admin audit log
ALTER TABLE public.psbte_proforma_admin_audit_logs
  DROP CONSTRAINT IF EXISTS psbte_proforma_admin_audit_logs_entity_type_check;

ALTER TABLE public.psbte_proforma_admin_audit_logs
  ADD CONSTRAINT psbte_proforma_admin_audit_logs_entity_type_check
  CHECK (entity_type IN ('auth', 'proforma', 'subject', 'class'));

-- 2. Class / Semester / Course catalog (NULL proforma_id = shared across all proformas)
CREATE TABLE IF NOT EXISTS public.psbte_proforma_classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proforma_id uuid REFERENCES public.psbte_proforma_types(id) ON DELETE CASCADE,
  class_name text NOT NULL CHECK (length(trim(class_name)) BETWEEN 1 AND 120),
  course_name text NOT NULL DEFAULT '' CHECK (length(course_name) <= 120),
  semester text NOT NULL DEFAULT '' CHECK (length(semester) <= 40),
  code text NOT NULL DEFAULT '' CHECK (length(code) <= 40),
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 100,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_psbte_proforma_classes_unique_entry
  ON public.psbte_proforma_classes (
    COALESCE(proforma_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(trim(class_name)),
    lower(trim(course_name)),
    lower(trim(semester))
  );

CREATE INDEX IF NOT EXISTS idx_psbte_proforma_classes_lookup
  ON public.psbte_proforma_classes (proforma_id, is_active, sort_order, class_name);

ALTER TABLE public.psbte_proforma_classes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.psbte_proforma_classes FROM PUBLIC;
GRANT SELECT ON public.psbte_proforma_classes TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.psbte_proforma_classes TO authenticated;

DROP POLICY IF EXISTS "psbte_classes_public_read" ON public.psbte_proforma_classes;
CREATE POLICY "psbte_classes_public_read"
  ON public.psbte_proforma_classes
  FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    AND (
      proforma_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.psbte_proforma_types t
        WHERE t.id = psbte_proforma_classes.proforma_id
          AND t.status = 'active'
      )
    )
  );

DROP POLICY IF EXISTS "psbte_classes_admin_select" ON public.psbte_proforma_classes;
CREATE POLICY "psbte_classes_admin_select"
  ON public.psbte_proforma_classes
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

DROP POLICY IF EXISTS "psbte_classes_admin_insert" ON public.psbte_proforma_classes;
CREATE POLICY "psbte_classes_admin_insert"
  ON public.psbte_proforma_classes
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

DROP POLICY IF EXISTS "psbte_classes_admin_update" ON public.psbte_proforma_classes;
CREATE POLICY "psbte_classes_admin_update"
  ON public.psbte_proforma_classes
  FOR UPDATE
  TO authenticated
  USING (
    coalesce((select auth.jwt()) -> 'app_metadata' ->> 'psbte_admin', 'false') = 'true'
    AND EXISTS (
      SELECT 1 FROM public.psbte_proforma_admins a
      WHERE a.user_id = (select auth.uid())
        AND a.is_active = true
        AND a.role = 'super_admin'
    )
  )
  WITH CHECK (
    coalesce((select auth.jwt()) -> 'app_metadata' ->> 'psbte_admin', 'false') = 'true'
    AND EXISTS (
      SELECT 1 FROM public.psbte_proforma_admins a
      WHERE a.user_id = (select auth.uid())
        AND a.is_active = true
        AND a.role = 'super_admin'
    )
  );

DROP POLICY IF EXISTS "psbte_classes_admin_delete" ON public.psbte_proforma_classes;
CREATE POLICY "psbte_classes_admin_delete"
  ON public.psbte_proforma_classes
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
