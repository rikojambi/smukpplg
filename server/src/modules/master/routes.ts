import { Router } from 'express';
import { z } from 'zod';
import { getDb, withTransaction } from '../../db/connection.js';
import { asyncHandler, HttpError, ok } from '../../utils/http.js';
import { requireRole } from '../../middleware/auth.js';
import { uid } from '../../utils/id.js';
import { auditLog } from '../../utils/audit.js';

export const masterRouter = Router();
masterRouter.use(requireRole('admin'));

/* ---------------- Pembimbing PKL ---------------- */

masterRouter.get('/mentors', asyncHandler(async (_req, res) => {
  ok(res, getDb().prepare(`SELECT * FROM mentors ORDER BY created_at DESC`).all());
}));

const mentorSchema = z.object({
  schoolMentorName: z.string().optional().nullable(),
  industryMentorName: z.string().optional().nullable(),
  industryName: z.string().optional().nullable(),
  pklPeriod: z.string().optional().nullable(),
});

masterRouter.post('/mentors', asyncHandler(async (req, res) => {
  const b = mentorSchema.parse(req.body);
  const id = uid('mnt');
  getDb().prepare(`INSERT INTO mentors (id,school_mentor_name,industry_mentor_name,industry_name,pkl_period) VALUES (?,?,?,?,?)`)
    .run(id, b.schoolMentorName || null, b.industryMentorName || null, b.industryName || null, b.pklPeriod || null);
  auditLog({ actorUserId: req.auth!.id, action: 'mentor.create', entity: 'mentors', entityId: id, after: b, req });
  ok(res, { id }, 201);
}));

masterRouter.put('/mentors/:id', asyncHandler(async (req, res) => {
  const b = mentorSchema.parse(req.body);
  const db = getDb();
  const before = db.prepare(`SELECT * FROM mentors WHERE id=?`).get(req.params.id);
  if (!before) throw new HttpError(404, 'Pembimbing tidak ditemukan');
  db.prepare(`UPDATE mentors SET school_mentor_name=?,industry_mentor_name=?,industry_name=?,pkl_period=?,updated_at=datetime('now') WHERE id=?`)
    .run(b.schoolMentorName ?? (before as any).school_mentor_name, b.industryMentorName ?? (before as any).industry_mentor_name,
      b.industryName ?? (before as any).industry_name, b.pklPeriod ?? (before as any).pkl_period, req.params.id);
  auditLog({ actorUserId: req.auth!.id, action: 'mentor.update', entity: 'mentors', entityId: String(req.params.id), before, after: b, req });
  ok(res, { updated: true });
}));

masterRouter.delete('/mentors/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const result = db.prepare(`DELETE FROM mentors WHERE id=?`).run(req.params.id);
  if (!result.changes) throw new HttpError(404, 'Pembimbing tidak ditemukan');
  auditLog({ actorUserId: req.auth!.id, action: 'mentor.delete', entity: 'mentors', entityId: String(req.params.id), req });
  ok(res, { deleted: true });
}));

/* ---------------- Proyek / Bank Soal ---------------- */

masterRouter.get('/projects', asyncHandler(async (req, res) => {
  const db = getDb();
  const { category, level, template } = req.query as any;
  let sql = `SELECT * FROM projects WHERE 1=1`;
  const params: any[] = [];
  if (category) { sql += ` AND category=?`; params.push(category); }
  if (level) { sql += ` AND level=?`; params.push(level); }
  if (template === '1') sql += ` AND is_template=1`;
  if (template === '0') sql += ` AND is_template=0`;
  sql += ` ORDER BY is_template DESC, level, title`;
  const rows = db.prepare(sql).all(...params) as any[];
  for (const p of rows) p.requirements = db.prepare(`SELECT * FROM project_requirements WHERE project_id=? ORDER BY order_index`).all(p.id);
  ok(res, rows);
}));

masterRouter.get('/projects/:id', asyncHandler(async (req, res) => {
  const db = getDb();
  const project = db.prepare(`SELECT * FROM projects WHERE id=?`).get(req.params.id) as any;
  if (!project) throw new HttpError(404, 'Proyek tidak ditemukan');
  project.requirements = db.prepare(`SELECT * FROM project_requirements WHERE project_id=? ORDER BY order_index`).all(project.id);
  ok(res, project);
}));

const projectSchema = z.object({
  title: z.string().min(1),
  reportTitle: z.string().optional().nullable(),
  applicationTitle: z.string().optional().nullable(),
  problemDescription: z.string().optional().nullable(),
  solutionDescription: z.string().optional().nullable(),
  technologies: z.string().optional().nullable(),
  repoUrl: z.string().optional().nullable(),
  demoUrl: z.string().optional().nullable(),
  documentationPath: z.string().optional().nullable(),
  level: z.enum(['basic','intermediate','advanced']).optional().nullable(),
  functionalSpec: z.string().optional().nullable(),
  nonfunctionalSpec: z.string().optional().nullable(),
  timeLimitMinutes: z.number().int().positive().optional().nullable(),
  isTemplate: z.boolean().optional(),
  category: z.string().optional().nullable(),
  studentId: z.string().optional().nullable(),
  mentorId: z.string().optional().nullable(),
  requirements: z.array(z.object({
    kind: z.enum(['functional','nonfunctional','user']), description: z.string().min(1), orderIndex: z.number().int().optional(),
  })).optional(),
});

masterRouter.post('/projects', asyncHandler(async (req, res) => {
  const b = projectSchema.parse(req.body);
  const db = getDb();
  const id = uid('prj');
  withTransaction(() => {
    db.prepare(`INSERT INTO projects
      (id,student_id,mentor_id,title,report_title,application_title,problem_description,solution_description,
       technologies,repo_url,demo_url,documentation_path,level,functional_spec,nonfunctional_spec,time_limit_minutes,is_template,category)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(id, b.studentId || null, b.mentorId || null, b.title, b.reportTitle || null, b.applicationTitle || null,
        b.problemDescription || null, b.solutionDescription || null, b.technologies || null, b.repoUrl || null,
        b.demoUrl || null, b.documentationPath || null, b.level || null, b.functionalSpec || null,
        b.nonfunctionalSpec || null, b.timeLimitMinutes ?? null, b.isTemplate ? 1 : 0, b.category || null);
    const ins = db.prepare(`INSERT INTO project_requirements (id,project_id,kind,description,order_index) VALUES (?,?,?,?,?)`);
    (b.requirements || []).forEach((r, i) => ins.run(uid('pre'), id, r.kind, r.description, r.orderIndex ?? i));
  });
  auditLog({ actorUserId: req.auth!.id, action: 'project.create', entity: 'projects', entityId: id, after: { title: b.title }, req });
  ok(res, { id }, 201);
}));

masterRouter.put('/projects/:id', asyncHandler(async (req, res) => {
  const b = projectSchema.parse(req.body);
  const db = getDb();
  const before = db.prepare(`SELECT * FROM projects WHERE id=?`).get(req.params.id) as any;
  if (!before) throw new HttpError(404, 'Proyek tidak ditemukan');
  const map: Record<string, string> = {
    title: 'title', reportTitle: 'report_title', applicationTitle: 'application_title',
    problemDescription: 'problem_description', solutionDescription: 'solution_description',
    technologies: 'technologies', repoUrl: 'repo_url', demoUrl: 'demo_url',
    documentationPath: 'documentation_path', level: 'level', functionalSpec: 'functional_spec',
    nonfunctionalSpec: 'nonfunctional_spec', timeLimitMinutes: 'time_limit_minutes',
    isTemplate: 'is_template', category: 'category', studentId: 'student_id', mentorId: 'mentor_id',
  };
  const fields: string[] = []; const params: any[] = [];
  for (const [k, col] of Object.entries(map)) {
    const value = (b as any)[k];
    if (value !== undefined) { fields.push(`${col}=?`); params.push(typeof value === 'boolean' ? (value ? 1 : 0) : value); }
  }
  if (fields.length) {
    fields.push(`updated_at=datetime('now')`);
    params.push(req.params.id);
    db.prepare(`UPDATE projects SET ${fields.join(', ')} WHERE id=?`).run(...params);
  }
  if (b.requirements) {
    db.prepare(`DELETE FROM project_requirements WHERE project_id=?`).run(req.params.id);
    const ins = db.prepare(`INSERT INTO project_requirements (id,project_id,kind,description,order_index) VALUES (?,?,?,?,?)`);
    b.requirements.forEach((r, i) => ins.run(uid('pre'), req.params.id, r.kind, r.description, r.orderIndex ?? i));
  }
  auditLog({ actorUserId: req.auth!.id, action: 'project.update', entity: 'projects', entityId: String(req.params.id), before, after: { title: b.title }, req });
  ok(res, { updated: true });
}));

masterRouter.delete('/projects/:id', asyncHandler(async (req, res) => {
  const result = getDb().prepare(`DELETE FROM projects WHERE id=?`).run(req.params.id);
  if (!result.changes) throw new HttpError(404, 'Proyek tidak ditemukan');
  auditLog({ actorUserId: req.auth!.id, action: 'project.delete', entity: 'projects', entityId: String(req.params.id), req });
  ok(res, { deleted: true });
}));

/* ---------------- Bank pertanyaan wawancara ---------------- */

masterRouter.get('/questions', asyncHandler(async (req, res) => {
  const { level, track, area, random } = req.query as any;
  let sql = `SELECT * FROM technical_questions WHERE 1=1`;
  const params: any[] = [];
  if (level) { sql += ` AND level=?`; params.push(Number(level)); }
  if (track) { sql += ` AND track=?`; params.push(track); }
  if (area) { sql += ` AND competency_area LIKE ?`; params.push(`%${area}%`); }
  sql += random === '1' ? ` ORDER BY RANDOM() LIMIT ?` : ` ORDER BY level, competency_area`;
  if (random === '1') params.push(Number(req.query.limit || 5));
  ok(res, getDb().prepare(sql).all(...params));
}));

const questionSchema = z.object({
  examinationTypeId: z.string().optional().nullable(),
  competencyArea: z.string().min(1),
  level: z.number().int().min(1).max(4),
  question: z.string().min(1),
  expectedAnswer: z.string().optional().nullable(),
  track: z.enum(['junior_web','junior_programmer','general']).default('general'),
  optionsJson: z.string().optional().nullable(),
  tags: z.string().optional().nullable(),
  isActive: z.boolean().optional(),
});

masterRouter.post('/questions', asyncHandler(async (req, res) => {
  const b = questionSchema.parse(req.body);
  const id = uid('qst');
  getDb().prepare(`INSERT INTO technical_questions
    (id,examination_type_id,competency_area,level,question,expected_answer,is_active,track,options_json,tags)
    VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(id, b.examinationTypeId || null, b.competencyArea, b.level, b.question, b.expectedAnswer || null,
      b.isActive === false ? 0 : 1, b.track, b.optionsJson || null, b.tags || null);
  auditLog({ actorUserId: req.auth!.id, action: 'question.create', entity: 'technical_questions', entityId: id, after: b, req });
  ok(res, { id }, 201);
}));

masterRouter.put('/questions/:id', asyncHandler(async (req, res) => {
  const b = questionSchema.partial().parse(req.body);
  const db = getDb();
  const before = db.prepare(`SELECT * FROM technical_questions WHERE id=?`).get(req.params.id);
  if (!before) throw new HttpError(404, 'Pertanyaan tidak ditemukan');
  const map: Record<string, string> = {
    examinationTypeId: 'examination_type_id', competencyArea: 'competency_area', level: 'level', question: 'question',
    expectedAnswer: 'expected_answer', track: 'track', optionsJson: 'options_json', tags: 'tags', isActive: 'is_active',
  };
  const fields: string[] = []; const params: any[] = [];
  for (const [k, col] of Object.entries(map)) {
    const v = (b as any)[k];
    if (v !== undefined) { fields.push(`${col}=?`); params.push(typeof v === 'boolean' ? (v ? 1 : 0) : v); }
  }
  if (fields.length) {
    params.push(req.params.id);
    db.prepare(`UPDATE technical_questions SET ${fields.join(', ')} WHERE id=?`).run(...params);
  }
  auditLog({ actorUserId: req.auth!.id, action: 'question.update', entity: 'technical_questions', entityId: String(req.params.id), before, after: b, req });
  ok(res, { updated: true });
}));

masterRouter.delete('/questions/:id', asyncHandler(async (req, res) => {
  const result = getDb().prepare(`DELETE FROM technical_questions WHERE id=?`).run(req.params.id);
  if (!result.changes) throw new HttpError(404, 'Pertanyaan tidak ditemukan');
  ok(res, { deleted: true });
}));

/* ---------------- Standar kompetensi ---------------- */

masterRouter.get('/competencies', asyncHandler(async (req, res) => {
  const { track } = req.query as any;
  const db = getDb();
  const rows = (track
    ? db.prepare(`SELECT * FROM competency_standards WHERE track=? ORDER BY code`).all(track)
    : db.prepare(`SELECT * FROM competency_standards ORDER BY track, code`).all()) as any[];
  for (const s of rows) s.indicators = db.prepare(`SELECT * FROM competency_indicators WHERE standard_id=? ORDER BY rowid`).all(s.id);
  ok(res, rows);
}));

masterRouter.post('/competencies', asyncHandler(async (req, res) => {
  const b = z.object({
    track: z.enum(['junior_web', 'junior_programmer', 'general']), code: z.string().min(1),
    name: z.string().min(1), description: z.string().optional().nullable(),
    indicators: z.array(z.string()).optional(),
  }).parse(req.body);
  const db = getDb();
  const id = uid('std');
  withTransaction(() => {
    db.prepare(`INSERT INTO competency_standards (id,track,code,name,description) VALUES (?,?,?,?,?)`)
      .run(id, b.track, b.code, b.name, b.description || null);
    const ins = db.prepare(`INSERT INTO competency_indicators (id,standard_id,name) VALUES (?,?,?)`);
    for (const name of b.indicators || []) ins.run(uid('cin'), id, name);
  });
  auditLog({ actorUserId: req.auth!.id, action: 'competency.create', entity: 'competency_standards', entityId: id, after: b, req });
  ok(res, { id }, 201);
}));

masterRouter.put('/competencies/:id', asyncHandler(async (req, res) => {
  const b = z.object({ name: z.string().min(1).optional(), description: z.string().optional().nullable() }).parse(req.body);
  const db = getDb();
  const before = db.prepare(`SELECT * FROM competency_standards WHERE id=?`).get(req.params.id);
  if (!before) throw new HttpError(404, 'Standar kompetensi tidak ditemukan');
  const fields: string[] = []; const params: any[] = [];
  if (b.name !== undefined) { fields.push(`name=?`); params.push(b.name); }
  if (b.description !== undefined) { fields.push(`description=?`); params.push(b.description || null); }
  if (fields.length) { params.push(req.params.id); db.prepare(`UPDATE competency_standards SET ${fields.join(', ')} WHERE id=?`).run(...params); }
  auditLog({ actorUserId: req.auth!.id, action: 'competency.update', entity: 'competency_standards', entityId: String(req.params.id), before, after: b, req });
  ok(res, { updated: true });
}));

masterRouter.delete('/competencies/:id', asyncHandler(async (req, res) => {
  const result = getDb().prepare(`DELETE FROM competency_standards WHERE id=?`).run(req.params.id);
  if (!result.changes) throw new HttpError(404, 'Standar kompetensi tidak ditemukan');
  ok(res, { deleted: true });
}));
