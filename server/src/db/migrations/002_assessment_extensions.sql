-- Fase 2-4: dukungan pembimbing, proyek, bank soal, unlocking nilai, timer tahapan, dan pemetaan kompetensi.

ALTER TABLE rubric_criteria ADD COLUMN competency_standard_id TEXT REFERENCES competency_standards(id) ON DELETE SET NULL;

ALTER TABLE assessment_records ADD COLUMN unlocked_at TEXT;
ALTER TABLE assessment_records ADD COLUMN unlocked_by TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE assessment_records ADD COLUMN unlock_reason TEXT;

ALTER TABLE examination_assignments ADD COLUMN qr_token TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_assignments_qr_token ON examination_assignments(qr_token);
ALTER TABLE examination_assignments ADD COLUMN time_limit_minutes INTEGER;

ALTER TABLE examination_sessions ADD COLUMN instructions TEXT;
ALTER TABLE examination_sessions ADD COLUMN presentation_mode INTEGER NOT NULL DEFAULT 0;

ALTER TABLE technical_questions ADD COLUMN track TEXT NOT NULL DEFAULT 'general';
ALTER TABLE technical_questions ADD COLUMN options_json TEXT;
ALTER TABLE technical_questions ADD COLUMN tags TEXT;

ALTER TABLE projects ADD COLUMN is_template INTEGER NOT NULL DEFAULT 0;
ALTER TABLE projects ADD COLUMN category TEXT;

CREATE TABLE IF NOT EXISTS project_requirements (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('functional','nonfunctional','user')),
  description TEXT NOT NULL,
  order_index INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_project_requirements_project ON project_requirements(project_id);

CREATE TABLE IF NOT EXISTS assessment_stage_timings (
  id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL REFERENCES assessment_records(id) ON DELETE CASCADE,
  stage TEXT NOT NULL,
  started_at TEXT,
  finished_at TEXT,
  UNIQUE(record_id, stage)
);

CREATE TABLE IF NOT EXISTS assignment_questions (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL REFERENCES examination_assignments(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES technical_questions(id) ON DELETE CASCADE,
  order_index INTEGER NOT NULL DEFAULT 0,
  UNIQUE(assignment_id, question_id)
);
CREATE INDEX IF NOT EXISTS idx_assignment_questions_assignment ON assignment_questions(assignment_id);
