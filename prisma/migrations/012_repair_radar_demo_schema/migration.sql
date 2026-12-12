-- Restore additive objects from 011 when the Prisma ledger survived schema loss.
-- Every operation is safe on a database where 011 already created the objects.
CREATE TABLE IF NOT EXISTS surveys (
  id uuid PRIMARY KEY,
  district_id text NOT NULL REFERENCES districts(id),
  crop crop NOT NULL,
  finding finding NOT NULL CHECK (finding NOT IN ('healthy', 'unknown')),
  target_plots integer NOT NULL CHECK (target_plots BETWEEN 1 AND 1000),
  due_at timestamptz NOT NULL,
  author_id text NOT NULL REFERENCES "user"(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  closed_by text REFERENCES "user"(id),
  close_note text,
  closure jsonb,
  CHECK (due_at > created_at),
  CHECK ((closed_at IS NULL AND closed_by IS NULL AND close_note IS NULL AND closure IS NULL)
    OR (closed_at IS NOT NULL AND closed_by IS NOT NULL AND close_note IS NOT NULL AND closure IS NOT NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS surveys_open_cluster_idx ON surveys (district_id, crop, finding) WHERE closed_at IS NULL;
CREATE INDEX IF NOT EXISTS surveys_recent_idx ON surveys (created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS survey_reports (
  report_id uuid PRIMARY KEY REFERENCES reports(id) ON DELETE CASCADE,
  survey_id uuid NOT NULL REFERENCES surveys(id),
  plot_id uuid NOT NULL,
  plot_name text NOT NULL
);

CREATE INDEX IF NOT EXISTS survey_reports_plot_idx ON survey_reports (survey_id, plot_id);

CREATE TABLE IF NOT EXISTS report_clarifications (
  id uuid PRIMARY KEY,
  report_id uuid NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  officer_id text NOT NULL REFERENCES "user"(id),
  message text NOT NULL,
  requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  responded_at timestamptz,
  response_note text,
  response_photo bytea,
  response_digest text,
  CHECK ((responded_at IS NULL AND response_digest IS NULL AND response_note IS NULL AND response_photo IS NULL)
    OR (responded_at IS NOT NULL AND response_digest IS NOT NULL AND (response_note IS NOT NULL OR response_photo IS NOT NULL)))
);

CREATE UNIQUE INDEX IF NOT EXISTS report_clarifications_open_idx ON report_clarifications (report_id) WHERE responded_at IS NULL;
CREATE INDEX IF NOT EXISTS report_clarifications_recent_idx ON report_clarifications (report_id, requested_at DESC, id DESC);

ALTER TABLE reports ADD COLUMN IF NOT EXISTS evidence_revision integer NOT NULL DEFAULT 0;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS resubmitted_at timestamptz;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS demo_zone jsonb;
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS survey_id uuid;
ALTER TABLE alerts ADD COLUMN IF NOT EXISTS clarification_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.reports'::regclass AND conname = 'reports_evidence_revision_check'
  ) THEN
    ALTER TABLE reports ADD CONSTRAINT reports_evidence_revision_check CHECK (evidence_revision >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.reports'::regclass AND conname = 'reports_demo_zone_check'
  ) THEN
    ALTER TABLE reports ADD CONSTRAINT reports_demo_zone_check
      CHECK (demo_zone IS NULL OR (is_demo AND jsonb_typeof(demo_zone) = 'object'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.alerts'::regclass AND conname = 'alerts_survey_id_fkey'
  ) THEN
    ALTER TABLE alerts ADD CONSTRAINT alerts_survey_id_fkey
      FOREIGN KEY (survey_id) REFERENCES surveys(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.alerts'::regclass AND conname = 'alerts_clarification_id_fkey'
  ) THEN
    ALTER TABLE alerts ADD CONSTRAINT alerts_clarification_id_fkey
      FOREIGN KEY (clarification_id) REFERENCES report_clarifications(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.alerts'::regclass
      AND conname IN ('alerts_check', 'alerts_survey_or_clarification_check')
  ) THEN
    ALTER TABLE alerts ADD CONSTRAINT alerts_survey_or_clarification_check
      CHECK (survey_id IS NULL OR clarification_id IS NULL);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS alerts_survey_id_key ON alerts (survey_id);
CREATE UNIQUE INDEX IF NOT EXISTS alerts_clarification_id_key ON alerts (clarification_id);

-- Preserve the existing demo-zone presentation while leaving any edited values intact.
UPDATE reports AS r
SET demo_zone = jsonb_strip_nulls(jsonb_build_object('shape', v.shape, 'towardDegrees', v.bearing))
FROM (VALUES
  (505, '32-15-20', 'corn', 'disease_common_rust', 'circle', NULL),
  (506, '32-15-20', 'corn', 'disease_common_rust', 'wide', 300),
  (507, '32-15-20', 'corn', 'disease_common_rust', 'fan', 165),
  (508, '32-15-20', 'corn', 'disease_common_rust', 'narrow', 65),
  (509, '32-15-20', 'corn', 'disease_common_rust', 'oval', 130),
  (529, '32-15-06', 'chili', 'disease_powdery_mildew', 'wide', 310),
  (530, '32-15-06', 'chili', 'disease_powdery_mildew', 'fan', 220),
  (531, '32-15-06', 'chili', 'disease_powdery_mildew', 'narrow', 25),
  (532, '32-15-06', 'chili', 'disease_powdery_mildew', 'circle', NULL)
) AS v(fixture_key, district_id, crop, finding, shape, bearing)
WHERE r.demo_zone IS NULL
  AND r.id = ('f2dd2def-2336-4c5c-ae1e-' || lpad(to_hex(v.fixture_key), 12, '0'))::uuid
  AND r.is_demo
  AND r.district_id = v.district_id
  AND r.crop = v.crop::crop
  AND r.finding = v.finding::finding;
