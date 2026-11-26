PRAGMA foreign_keys = ON;

-- Roles & users
CREATE TABLE IF NOT EXISTS roles (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE CHECK (name IN ('admin','examiner','student'))
);
INSERT OR IGNORE INTO roles (id,name) VALUES (1,'admin'),(2,'examiner'),(3,'student');

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  role_id INTEGER NOT NULL REFERENCES roles(id),
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  must_change_password INTEGER NOT NULL DEFAULT 0,
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role_id);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  ip TEXT,
  user_agent TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT,
  before_json TEXT,
  after_json TEXT,
  ip TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);

-- Settings
CREATE TABLE IF NOT EXISTS system_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Academic master
CREATE TABLE IF NOT EXISTS academic_years (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  is_active INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS semesters (
  id TEXT PRIMARY KEY,
  academic_year_id TEXT NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(academic_year_id, name)
);

-- People
CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY,
  nis TEXT NOT NULL UNIQUE,
  nisn TEXT,
  full_name TEXT NOT NULL,
  class_name TEXT NOT NULL,
  concentration TEXT NOT NULL DEFAULT 'PPLG',
  academic_year_id TEXT REFERENCES academic_years(id) ON DELETE SET NULL,
  phone TEXT,
  photo_path TEXT,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_students_name ON students(full_name);
CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_name);

CREATE TABLE IF NOT EXISTS examiners (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  examiner_code TEXT UNIQUE,
  institution TEXT,
  position TEXT,
  competency TEXT,
  examiner_type TEXT NOT NULL DEFAULT 'internal' CHECK (examiner_type IN ('internal','external','industry','pkl_mentor','competency')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS mentors (
  id TEXT PRIMARY KEY,
  school_mentor_name TEXT,
  industry_mentor_name TEXT,
  industry_name TEXT,
  pkl_period TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS student_users (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL UNIQUE REFERENCES students(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Examination structure
CREATE TABLE IF NOT EXISTS examination_types (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  is_active INTEGER NOT NULL DEFAULT 1
);
INSERT OR IGNORE INTO examination_types (id,code,name,description) VALUES
  ('ext-aas','AAS','Asesmen Akhir Semester','Asesmen kompetensi keahlian akhir semester'),
  ('ext-pkl','PKL','Seminar Hasil PKL','Seminar dan pengujian hasil praktik kerja lapangan'),
  ('ext-ukk','UKK','Latihan Uji Kompetensi Keahlian','Simulasi uji kompetensi keahlian');

CREATE TABLE IF NOT EXISTS examination_sessions (
  id TEXT PRIMARY KEY,
  examination_type_id TEXT NOT NULL REFERENCES examination_types(id),
  academic_year_id TEXT REFERENCES academic_years(id) ON DELETE SET NULL,
  semester_id TEXT REFERENCES semesters(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT,
  exam_date TEXT,
  start_time TEXT,
  end_time TEXT,
  duration_minutes INTEGER,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','ongoing','completed','cancelled')),
  aggregation_method TEXT NOT NULL DEFAULT 'average' CHECK (aggregation_method IN ('average','weighted','per_competency')),
  pass_score REAL NOT NULL DEFAULT 75,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_exam_sessions_type ON examination_sessions(examination_type_id);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  examination_session_id TEXT REFERENCES examination_sessions(id) ON DELETE CASCADE,
  student_id TEXT REFERENCES students(id) ON DELETE SET NULL,
  mentor_id TEXT REFERENCES mentors(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  report_title TEXT,
  application_title TEXT,
  problem_description TEXT,
  solution_description TEXT,
  technologies TEXT,
  repo_url TEXT,
  demo_url TEXT,
  documentation_path TEXT,
  level TEXT CHECK (level IN ('basic','intermediate','advanced') OR level IS NULL),
  functional_spec TEXT,
  nonfunctional_spec TEXT,
  erd_path TEXT,
  wireframe_path TEXT,
  time_limit_minutes INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS examination_assignments (
  id TEXT PRIMARY KEY,
  examination_session_id TEXT NOT NULL REFERENCES examination_sessions(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  examiner_id TEXT NOT NULL REFERENCES examiners(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  examiner_weight REAL NOT NULL DEFAULT 1,
  scheduled_at TEXT,
  room TEXT,
  status TEXT NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned','in_progress','submitted','reviewed','approved','published')),
  started_at TEXT,
  finished_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(examination_session_id, student_id, examiner_id)
);
CREATE INDEX IF NOT EXISTS idx_assignments_examiner ON examination_assignments(examiner_id);
CREATE INDEX IF NOT EXISTS idx_assignments_student ON examination_assignments(student_id);
CREATE INDEX IF NOT EXISTS idx_assignments_session ON examination_assignments(examination_session_id);

-- Rubrics
CREATE TABLE IF NOT EXISTS assessment_rubrics (
  id TEXT PRIMARY KEY,
  examination_type_id TEXT REFERENCES examination_types(id) ON DELETE SET NULL,
  examination_session_id TEXT REFERENCES examination_sessions(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  total_weight REAL NOT NULL DEFAULT 100,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS rubric_criteria (
  id TEXT PRIMARY KEY,
  rubric_id TEXT NOT NULL REFERENCES assessment_rubrics(id) ON DELETE CASCADE,
  code TEXT,
  name TEXT NOT NULL,
  description TEXT,
  weight REAL NOT NULL,
  order_index INTEGER NOT NULL DEFAULT 0,
  is_critical INTEGER NOT NULL DEFAULT 0,
  min_score INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_criteria_rubric ON rubric_criteria(rubric_id);

CREATE TABLE IF NOT EXISTS rubric_indicators (
  id TEXT PRIMARY KEY,
  criteria_id TEXT NOT NULL REFERENCES rubric_criteria(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  weight REAL NOT NULL,
  order_index INTEGER NOT NULL DEFAULT 0,
  score1_desc TEXT,
  score2_desc TEXT,
  score3_desc TEXT,
  score4_desc TEXT
);
CREATE INDEX IF NOT EXISTS idx_indicators_criteria ON rubric_indicators(criteria_id);

-- Assessment records & scores
CREATE TABLE IF NOT EXISTS assessment_records (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL UNIQUE REFERENCES examination_assignments(id) ON DELETE CASCADE,
  rubric_id TEXT NOT NULL REFERENCES assessment_rubrics(id),
  examiner_user_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','SUBMITTED','REVIEWED','APPROVED','PUBLISHED')),
  total_score REAL,
  predikat TEXT,
  competency_status TEXT,
  general_notes TEXT,
  recommendation TEXT,
  submitted_at TEXT,
  reviewed_at TEXT,
  approved_at TEXT,
  approved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  published_at TEXT,
  published_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  locked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_records_status ON assessment_records(status);

CREATE TABLE IF NOT EXISTS assessment_scores (
  id TEXT PRIMARY KEY,
  assessment_record_id TEXT NOT NULL REFERENCES assessment_records(id) ON DELETE CASCADE,
  indicator_id TEXT NOT NULL REFERENCES rubric_indicators(id),
  score INTEGER CHECK (score BETWEEN 1 AND 4 OR score IS NULL),
  weighted_score REAL,
  notes TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(assessment_record_id, indicator_id)
);
CREATE INDEX IF NOT EXISTS idx_scores_record ON assessment_scores(assessment_record_id);

CREATE TABLE IF NOT EXISTS examiner_comments (
  id TEXT PRIMARY KEY,
  assessment_record_id TEXT NOT NULL REFERENCES assessment_records(id) ON DELETE CASCADE,
  examiner_user_id TEXT NOT NULL REFERENCES users(id),
  comment TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Technical interview / questions
CREATE TABLE IF NOT EXISTS technical_questions (
  id TEXT PRIMARY KEY,
  examination_type_id TEXT REFERENCES examination_types(id) ON DELETE SET NULL,
  competency_area TEXT,
  level INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 4),
  question TEXT NOT NULL,
  expected_answer TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS student_answers (
  id TEXT PRIMARY KEY,
  assessment_record_id TEXT NOT NULL REFERENCES assessment_records(id) ON DELETE CASCADE,
  question_id TEXT REFERENCES technical_questions(id) ON DELETE SET NULL,
  question_text TEXT NOT NULL,
  answer_text TEXT,
  score INTEGER CHECK (score BETWEEN 1 AND 4 OR score IS NULL),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Competency & remediation
CREATE TABLE IF NOT EXISTS competency_standards (
  id TEXT PRIMARY KEY,
  track TEXT NOT NULL CHECK (track IN ('junior_web','junior_programmer','general')),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT
);

CREATE TABLE IF NOT EXISTS competency_indicators (
  id TEXT PRIMARY KEY,
  standard_id TEXT NOT NULL REFERENCES competency_standards(id) ON DELETE CASCADE,
  code TEXT,
  name TEXT NOT NULL,
  description TEXT
);

CREATE TABLE IF NOT EXISTS remediation_records (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  examination_session_id TEXT REFERENCES examination_sessions(id) ON DELETE SET NULL,
  competency_target TEXT NOT NULL,
  task TEXT NOT NULL,
  due_date TEXT,
  examiner_id TEXT REFERENCES examiners(id) ON DELETE SET NULL,
  score_before REAL,
  score_after REAL,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','in_progress','completed','reassessed')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Attachments / backup / settings logs
CREATE TABLE IF NOT EXISTS attachments (
  id TEXT PRIMARY KEY,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  mime_type TEXT,
  size_bytes INTEGER,
  uploaded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_attachments_entity ON attachments(entity, entity_id);

CREATE TABLE IF NOT EXISTS backup_logs (
  id TEXT PRIMARY KEY,
  file_path TEXT NOT NULL,
  file_size INTEGER,
  status TEXT NOT NULL CHECK (status IN ('success','failed')),
  message TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
