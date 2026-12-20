-- 004_admin_catalog_and_rbac.sql
-- Adds strict admin allowlist, dynamic proforma catalog, proforma-scoped subjects/codes,
-- immutable admin audit logs, and links bills to proforma_slug.
-- All objects are isolated with the psbte_proforma_ prefix.

-- 1. Admin allowlist (server-controlled; no client write policies)
CREATE TABLE IF NOT EXISTS public.psbte_proforma_admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  email text NOT NULL UNIQUE CHECK (email = lower(email) AND length(trim(email)) > 3),
  role text NOT NULL DEFAULT 'super_admin' CHECK (role IN ('super_admin')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_psbte_proforma_admins_active_email
  ON public.psbte_proforma_admins (lower(email))
  WHERE is_active = true;

ALTER TABLE public.psbte_proforma_admins ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.psbte_proforma_admins FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.psbte_proforma_admins TO authenticated;

DROP POLICY IF EXISTS "psbte_admins_select_self" ON public.psbte_proforma_admins;
CREATE POLICY "psbte_admins_select_self"
  ON public.psbte_proforma_admins
  FOR SELECT
  TO authenticated
  USING (
    (select auth.uid()) = user_id
    AND is_active = true
  );

INSERT INTO public.psbte_proforma_admins (email, role, is_active)
VALUES ('inderjeet.s.bamrah@gmail.com', 'super_admin', true)
ON CONFLICT (email) DO UPDATE
SET is_active = true, role = 'super_admin', updated_at = now();

-- 2. Dynamic proforma catalog
CREATE TABLE IF NOT EXISTS public.psbte_proforma_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 120),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 400),
  form_heading text NOT NULL DEFAULT 'PRACTICAL EXAMINATION' CHECK (length(trim(form_heading)) BETWEEN 2 AND 120),
  badge_label text NOT NULL DEFAULT 'BILL FORM' CHECK (length(trim(badge_label)) BETWEEN 2 AND 40),
  default_bill_type text NOT NULL DEFAULT 'practical' CHECK (default_bill_type IN ('practical', 'theory', 'both')),
  default_rows integer NOT NULL DEFAULT 10 CHECK (default_rows BETWEEN 1 AND 50),
  default_rate numeric(10, 2) CHECK (default_rate IS NULL OR default_rate >= 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'planned', 'archived')),
  sort_order integer NOT NULL DEFAULT 100,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_psbte_proforma_types_status_sort
  ON public.psbte_proforma_types (status, sort_order, name);

ALTER TABLE public.psbte_proforma_types ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.psbte_proforma_types FROM PUBLIC;
GRANT SELECT ON public.psbte_proforma_types TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.psbte_proforma_types TO authenticated;

DROP POLICY IF EXISTS "psbte_types_public_read" ON public.psbte_proforma_types;
CREATE POLICY "psbte_types_public_read"
  ON public.psbte_proforma_types
  FOR SELECT
  TO anon, authenticated
  USING (status IN ('active', 'planned'));

DROP POLICY IF EXISTS "psbte_types_admin_select" ON public.psbte_proforma_types;
CREATE POLICY "psbte_types_admin_select"
  ON public.psbte_proforma_types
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

DROP POLICY IF EXISTS "psbte_types_admin_insert" ON public.psbte_proforma_types;
CREATE POLICY "psbte_types_admin_insert"
  ON public.psbte_proforma_types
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

DROP POLICY IF EXISTS "psbte_types_admin_update" ON public.psbte_proforma_types;
CREATE POLICY "psbte_types_admin_update"
  ON public.psbte_proforma_types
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

DROP POLICY IF EXISTS "psbte_types_admin_delete" ON public.psbte_proforma_types;
CREATE POLICY "psbte_types_admin_delete"
  ON public.psbte_proforma_types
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

-- 3. Subjects & codes linked to proformas (NULL proforma_id = shared across all proformas)
CREATE TABLE IF NOT EXISTS public.psbte_proforma_subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proforma_id uuid REFERENCES public.psbte_proforma_types(id) ON DELETE CASCADE,
  subject_name text NOT NULL CHECK (length(trim(subject_name)) BETWEEN 1 AND 180),
  subject_code text NOT NULL DEFAULT '' CHECK (length(subject_code) <= 40),
  default_class text NOT NULL DEFAULT '' CHECK (length(default_class) <= 80),
  default_rate numeric(10, 2) CHECK (default_rate IS NULL OR default_rate >= 0),
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 100,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_psbte_proforma_subjects_unique_entry
  ON public.psbte_proforma_subjects (
    COALESCE(proforma_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(trim(subject_name)),
    lower(trim(subject_code))
  );

CREATE INDEX IF NOT EXISTS idx_psbte_proforma_subjects_lookup
  ON public.psbte_proforma_subjects (proforma_id, is_active, sort_order, subject_name);

ALTER TABLE public.psbte_proforma_subjects ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.psbte_proforma_subjects FROM PUBLIC;
GRANT SELECT ON public.psbte_proforma_subjects TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.psbte_proforma_subjects TO authenticated;

DROP POLICY IF EXISTS "psbte_subjects_public_read" ON public.psbte_proforma_subjects;
CREATE POLICY "psbte_subjects_public_read"
  ON public.psbte_proforma_subjects
  FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    AND (
      proforma_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.psbte_proforma_types t
        WHERE t.id = psbte_proforma_subjects.proforma_id
          AND t.status = 'active'
      )
    )
  );

DROP POLICY IF EXISTS "psbte_subjects_admin_select" ON public.psbte_proforma_subjects;
CREATE POLICY "psbte_subjects_admin_select"
  ON public.psbte_proforma_subjects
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

DROP POLICY IF EXISTS "psbte_subjects_admin_insert" ON public.psbte_proforma_subjects;
CREATE POLICY "psbte_subjects_admin_insert"
  ON public.psbte_proforma_subjects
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

DROP POLICY IF EXISTS "psbte_subjects_admin_update" ON public.psbte_proforma_subjects;
CREATE POLICY "psbte_subjects_admin_update"
  ON public.psbte_proforma_subjects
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

DROP POLICY IF EXISTS "psbte_subjects_admin_delete" ON public.psbte_proforma_subjects;
CREATE POLICY "psbte_subjects_admin_delete"
  ON public.psbte_proforma_subjects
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

-- 4. Immutable admin audit log
CREATE TABLE IF NOT EXISTS public.psbte_proforma_admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_email text NOT NULL DEFAULT '',
  action text NOT NULL CHECK (length(trim(action)) BETWEEN 1 AND 80),
  entity_type text NOT NULL CHECK (entity_type IN ('auth', 'proforma', 'subject')),
  entity_id text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_psbte_proforma_audit_created_at
  ON public.psbte_proforma_admin_audit_logs (created_at DESC);

ALTER TABLE public.psbte_proforma_admin_audit_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.psbte_proforma_admin_audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.psbte_proforma_admin_audit_logs TO authenticated;

DROP POLICY IF EXISTS "psbte_audit_admin_select" ON public.psbte_proforma_admin_audit_logs;
CREATE POLICY "psbte_audit_admin_select"
  ON public.psbte_proforma_admin_audit_logs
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

-- 5. Link bills to proforma catalog slug
ALTER TABLE public.psbte_proforma_bills
  ADD COLUMN IF NOT EXISTS proforma_slug text NOT NULL DEFAULT 'practical-bill';

CREATE INDEX IF NOT EXISTS idx_psbte_proforma_bills_proforma_slug
  ON public.psbte_proforma_bills (proforma_slug);

-- Defense in depth: revoke direct PostgREST access to bills (server uses DATABASE_URL)
REVOKE ALL ON public.psbte_proforma_bills FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.psbte_proforma_bill_items FROM PUBLIC, anon, authenticated;

-- 6. Seed default proformas
INSERT INTO public.psbte_proforma_types (
  slug, name, description, form_heading, badge_label,
  default_bill_type, default_rows, status, sort_order
)
VALUES
  (
    'practical-bill',
    'Practical Examination Bill',
    'Remuneration, bus fare, and incidental claims on A4',
    'PRACTICAL EXAMINATION',
    'BILL FORM',
    'practical',
    10,
    'active',
    10
  ),
  (
    'theory-bill',
    'Theory Examination Bill',
    'Paper setting, evaluation, and invigilation claims.',
    'THEORY EXAMINATION',
    'BILL FORM',
    'theory',
    10,
    'planned',
    20
  ),
  (
    'ta-da-bill',
    'TA / DA & Inspection Claim',
    'Travelling and daily allowance sheet for external examiners.',
    'TA / DA & INSPECTION',
    'CLAIM FORM',
    'both',
    10,
    'planned',
    30
  )
ON CONFLICT (slug) DO NOTHING;

-- 7. Seed existing common subjects onto Practical Examination Bill
WITH practical AS (
  SELECT id FROM public.psbte_proforma_types WHERE slug = 'practical-bill' LIMIT 1
),
defaults(subject_name, sort_order) AS (
  VALUES
    ('Applied Physics-I', 1),
    ('Applied Physics-II', 2),
    ('Applied Chemistry', 3),
    ('Applied Mathematics-I', 4),
    ('Applied Mathematics-II', 5),
    ('Engineering Drawing', 6),
    ('Workshop Practice', 7),
    ('Basics of Information Technology', 8),
    ('Programming in C', 9),
    ('Data Structures', 10),
    ('Database Management System (DBMS)', 11),
    ('Operating Systems', 12),
    ('Computer Networks', 13),
    ('Web Designing / Web Technologies', 14),
    ('Object Oriented Programming (C++ / Java)', 15),
    ('Python Programming', 16),
    ('Software Engineering', 17),
    ('Digital Electronics', 18),
    ('Microprocessors & Microcontrollers', 19),
    ('Computer Architecture', 20),
    ('Cloud Computing', 21),
    ('Cyber Security', 22),
    ('Industrial Training / Major Project', 23),
    ('Minor Project', 24),
    ('Basic Electrical Engineering', 25),
    ('Electrical Machines-I', 26),
    ('Electrical Machines-II', 27),
    ('Power Electronics', 28),
    ('Analog Electronics', 29),
    ('Communication Systems', 30),
    ('Strength of Materials', 31),
    ('Fluid Mechanics', 32),
    ('Thermodynamics', 33),
    ('Theory of Machines', 34),
    ('CAD / CAM', 35),
    ('Surveying-I', 36),
    ('Surveying-II', 37),
    ('Concrete Technology', 38),
    ('AutoCAD', 39)
)
INSERT INTO public.psbte_proforma_subjects (proforma_id, subject_name, subject_code, sort_order)
SELECT practical.id, defaults.subject_name, '', defaults.sort_order
FROM practical CROSS JOIN defaults
ON CONFLICT DO NOTHING;
