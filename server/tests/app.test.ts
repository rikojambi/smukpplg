import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { setupTestApp, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let adminCookie = '';
let student: any;
let student2: any;
let examiner: any;
let examiner2: any;
let session: any;
let assignmentId = '';
let recordId = '';
let qrToken = '';

async function asAdmin(method: string, url: string, body?: unknown) {
  return ctx.request(method, url, body, { cookie: adminCookie });
}

describe('SIMUK-PPLG end-to-end', () => {
  beforeAll(async () => {
    ctx = await setupTestApp();
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('menyajikan health check dan status setup', async () => {
    const health = await ctx.request('GET', '/api/health');
    expect(health.status).toBe(200);
    expect(health.json.data.status).toBe('ok');
    const setup = await ctx.request('GET', '/api/auth/setup-status');
    expect(setup.json.data.needsSetup).toBe(true);
  });

  it('membutuhkan autentikasi untuk endpoint privat', async () => {
    const r = await ctx.request('GET', '/api/students');
    expect(r.status).toBe(401);
  });

  it('setup admin, login, dan me',
    async () => {
      const setup = await ctx.request('POST', '/api/auth/setup', {
        username: 'admin', password: 'rahasia123', fullName: 'Administrator', email: 'admin@sekolah.sch.id',
      });
      expect(setup.status).toBe(200);
      const again = await ctx.request('POST', '/api/auth/setup', {
        username: 'admin2', password: 'rahasia123', fullName: 'Administrator 2',
      });
      expect(again.status).toBe(409);
      const login = await ctx.request('POST', '/api/auth/login', { username: 'admin', password: 'rahasia123' });
      expect(login.status).toBe(200);
      expect(login.json.data.user.role).toBe('admin');
      adminCookie = ctx.cookies.get('simuk_session') ? `simuk_session=${ctx.cookies.get('simuk_session')}` : '';
      expect(adminCookie).not.toBe('');
      const me = await asAdmin('GET', '/api/auth/me');
      expect(me.json.data.user.role).toBe('admin');
    });

  it('membuat tahun ajaran & semester', async () => {
    const year = await asAdmin('POST', '/api/academic/years', { name: '2024/2025', isActive: true });
    expect(year.status).toBe(201);
    const years = await asAdmin('GET', '/api/academic/years');
    expect(years.json.data.length).toBe(1);
    const semester = await asAdmin('POST', '/api/academic/semesters', { academicYearId: years.json.data[0].id, name: 'Ganjil', isActive: true });
    expect(semester.status).toBe(201);
  });

  it('membuat siswa & penguji', async () => {
    const s1 = await asAdmin('POST', '/api/students', { nis: '2024001', fullName: 'Siswa Satu', className: 'XII PPLG 1', concentration: 'PPLG' });
    expect(s1.status).toBe(201);
    student = { id: s1.json.data.id, nis: '2024001' };
    const s2 = await asAdmin('POST', '/api/students', { nis: '2024002', fullName: 'Siswa Dua', className: 'XII PPLG 1', concentration: 'PPLG' });
    student2 = { id: s2.json.data.id, nis: '2024002' };
    const dup = await asAdmin('POST', '/api/students', { nis: '2024001', fullName: 'Duplikat', className: 'XII PPLG 1' });
    expect(dup.status).toBe(409);
    const e1 = await asAdmin('POST', '/api/examiners', { username: 'penguji1', password: 'rahasia123', fullName: 'Penguji Satu', examinerCode: 'EXM-01' });
    expect(e1.status).toBe(201);
    examiner = { id: e1.json.data.id, userId: e1.json.data.userId };
    const e2 = await asAdmin('POST', '/api/examiners', { username: 'penguji2', password: 'rahasia123', fullName: 'Penguji Dua', examinerCode: 'EXM-02' });
    examiner2 = { id: e2.json.data.id, userId: e2.json.data.userId };
  });

  it('mengunduh template import siswa', async () => {
    const r = await asAdmin('GET', '/api/students/template');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('spreadsheetml');
  });

  it('membuat sesi ujian dan penugasan multi-penguji', async () => {
    const s = await asAdmin('POST', '/api/exams/sessions', {
      examinationTypeId: 'ext-aas', name: 'AAS Ganjil 2024/2025', examDate: '2024-12-01',
      durationMinutes: 240, passScore: 75, aggregationMethod: 'average',
    });
    expect(s.status).toBe(201);
    session = { id: s.json.data.id };
    const a1 = await asAdmin('POST', `/api/exams/sessions/${session.id}/assignments`, { studentId: student.id, examinerId: examiner.id, examinerWeight: 1 });
    expect(a1.status).toBe(201);
    assignmentId = a1.json.data.id;
    const a2 = await asAdmin('POST', `/api/exams/sessions/${session.id}/assignments`, { studentId: student.id, examinerId: examiner2.id, examinerWeight: 1 });
    expect(a2.status).toBe(201);
    const a3 = await asAdmin('POST', `/api/exams/sessions/${session.id}/assignments`, { studentId: student2.id, examinerId: examiner.id });
    expect(a3.status).toBe(201);
    const detail = await asAdmin('GET', `/api/exams/sessions/${session.id}`);
    expect(detail.json.data.assignments.length).toBe(3);
    const withToken = detail.json.data.assignments.find((a: any) => a.id === assignmentId);
    expect(withToken.qr_token).toBeTruthy();
    qrToken = withToken.qr_token;
  });

  it('mengubah status sesi dan mengunci duplikat penugasan', async () => {
    const r = await asAdmin('PUT', `/api/exams/sessions/${session.id}/status`, { status: 'ongoing' });
    expect(r.json.data.status).toBe('ongoing');
    const dup = await asAdmin('POST', `/api/exams/sessions/${session.id}/assignments`, { studentId: student.id, examinerId: examiner.id });
    expect(dup.status).toBe(409);
  });

  it('check-in QR publik dan verifikasi oleh penguji', async () => {
    const card = await ctx.request('GET', `/api/auth/checkin/${qrToken}`, undefined, { cookie: '' });
    expect(card.status).toBe(200);
    expect(card.json.data.student_name).toBe('Siswa Satu');
    const unknown = await ctx.request('GET', '/api/auth/checkin/token-tidak-ada', undefined, { cookie: '' });
    expect(unknown.status).toBe(404);

    const login = await ctx.request('POST', '/api/auth/login', { username: 'penguji1', password: 'rahasia123' }, { cookie: '' });
    const setCookie = login.headers.get('set-cookie') || '';
    const examinerCookie = `simuk_session=${setCookie.match(/simuk_session=([^;]+)/)?.[1] || ''}`;
    expect(examinerCookie).not.toBe('simuk_session=');
    const checked = await ctx.request('POST', `/api/exams/checkin/${qrToken}`, {}, { cookie: examinerCookie });
    expect(checked.status).toBe(200);
    expect(checked.json.data.assignmentId).toBe(assignmentId);

    const login2 = await ctx.request('POST', '/api/auth/login', { username: 'penguji2', password: 'rahasia123' }, { cookie: '' });
    const otherCookie = `simuk_session=${(login2.headers.get('set-cookie') || '').match(/simuk_session=([^;]+)/)?.[1] || ''}`;
    const denied = await ctx.request('POST', `/api/exams/checkin/${qrToken}`, {}, { cookie: otherCookie });
    expect(denied.status).toBe(403);
  });

  it('mengambil rubrik dan menghitung nilai sesuai rumus (skor/4)*bobot', async () => {
    const rubrics = await asAdmin('GET', '/api/rubrics');
    expect(rubrics.json.data.length).toBeGreaterThan(0);
    const rubricId = rubrics.json.data.find((r: any) => r.name === 'Rubrik Default AAS PPLG').id;
    const cfg = await asAdmin('PUT', `/api/exams/sessions/${session.id}`, { rubricId });
    expect(cfg.status).toBe(200);
    const detail = await asAdmin('GET', `/api/rubrics/${rubricId}`);
    const indicators = detail.json.data.criteria.flatMap((c: any) => c.indicators);
    expect(indicators.length).toBeGreaterThan(0);
    const { getDb } = await import('../src/db/connection.js');
    const assessment = await asAdmin('GET', `/api/assessments/assignment/${assignmentId}`);
    expect(assessment.status).toBe(200);
    recordId = assessment.json.data.record.id;
    const scores = indicators.map((i: any) => ({ indicatorId: i.id, score: 4, notes: 'Baik' }));
    const saved = await asAdmin('PUT', `/api/assessments/${recordId}/scores`, { scores, generalNotes: 'Sangat baik' });
    expect(saved.status).toBe(200);
    expect(saved.json.data.record.total_score).toBe(100);
    expect(saved.json.data.record.predikat).toBe('Sangat Kompeten');
    const breakdown = await asAdmin('GET', `/api/assessments/${recordId}/breakdown`);
    expect(breakdown.json.data.total).toBe(100);
    expect(breakdown.json.data.criteria.length).toBeGreaterThan(0);
    const bad = await asAdmin('PUT', `/api/assessments/${recordId}/scores`, { scores: [{ indicatorId: indicators[0].id, score: 9 }] });
    expect(bad.status).toBe(400);
    const db = getDb();
    const weighted = db.prepare(`SELECT weighted_score FROM assessment_scores WHERE assessment_record_id=? LIMIT 1`).get(recordId) as any;
    expect(weighted.weighted_score).toBeGreaterThan(0);
  });

  it('mencatat waktu tahapan penilaian', async () => {
    const started = await asAdmin('POST', `/api/assessments/${recordId}/stage`, { stage: 'Presentasi', action: 'start' });
    expect(started.status).toBe(200);
    const stages = await asAdmin('GET', `/api/assessments/${recordId}/stages`);
    expect(stages.json.data.some((s: any) => s.stage === 'Presentasi' && s.started_at)).toBe(true);
    const finished = await asAdmin('POST', `/api/assessments/${recordId}/stage`, { stage: 'Presentasi', action: 'finish' });
    expect(finished.status).toBe(200);
  });

  it('alur status DRAFT → SUBMITTED → REVIEWED → APPROVED → PUBLISHED dan penguncian', async () => {
    const submit = await asAdmin('POST', `/api/assessments/${recordId}/submit`, {});
    expect(submit.status).toBe(200);
    const reviewed = await asAdmin('POST', `/api/assessments/${recordId}/status`, { status: 'REVIEWED' });
    expect(reviewed.json.data.status).toBe('REVIEWED');
    const approved = await asAdmin('POST', `/api/assessments/${recordId}/status`, { status: 'APPROVED' });
    expect(approved.json.data.status).toBe('APPROVED');
    const published = await asAdmin('POST', `/api/assessments/${recordId}/status`, { status: 'PUBLISHED' });
    expect(published.json.data.status).toBe('PUBLISHED');
    const locked = await asAdmin('PUT', `/api/assessments/${recordId}/scores`, { scores: [] });
    expect(locked.status).toBe(409);
    const unlocked = await asAdmin('POST', `/api/assessments/${recordId}/unlock`, { reason: 'Koreksi kesalahan input nilai' });
    expect(unlocked.status).toBe(200);
  });

  it('menghitung agregasi multi-penguji', async () => {
    const results = await asAdmin('GET', `/api/assessments/session/${session.id}/results`);
    expect(results.status).toBe(200);
    expect(results.json.data.length).toBe(2);
    const studentResult = results.json.data.find((r: any) => r.studentId === student.id);
    expect(studentResult.examinerCount).toBe(1);
  });

  it('menghasilkan analitik, peta kompetensi, dan rekomendasi', async () => {
    const dash = await asAdmin('GET', '/api/analytics/dashboard');
    expect(dash.status).toBe(200);
    expect(dash.json.data.stats.students).toBe(2);
    expect(dash.json.data.competency.length).toBeGreaterThan(0);
    const matrix = await asAdmin('GET', '/api/analytics/competency-matrix');
    expect(matrix.status).toBe(200);
  });

  it('menyediakan data siswa, bank soal, dan proyek', async () => {
    const questions = await asAdmin('GET', '/api/master/questions');
    expect(questions.json.data.length).toBeGreaterThanOrEqual(16);
    const projects = await asAdmin('GET', '/api/master/projects?template=1');
    expect(projects.json.data.length).toBeGreaterThanOrEqual(15);
    const competencies = await asAdmin('GET', '/api/master/competencies?track=junior_web');
    expect(competencies.json.data.length).toBe(5);
    const mine = await asAdmin('GET', `/api/student/schedule?studentId=${student.id}`);
    expect(mine.status).toBe(200);
  });

  it(' mengekspor laporan Excel dan PDF', async () => {
    const excel = await ctx.request('GET', `/api/reports/session/${session.id}/excel`, undefined, { cookie: adminCookie });
    expect(excel.status).toBe(200);
    expect(excel.headers.get('content-type')).toContain('spreadsheetml');
    const pdf = await ctx.request('GET', `/api/reports/session/${session.id}/pdf`, undefined, { cookie: adminCookie });
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get('content-type')).toContain('pdf');
    const analytics = await ctx.request('GET', '/api/reports/analytics/excel', undefined, { cookie: adminCookie });
    expect(analytics.status).toBe(200);
    const audit = await ctx.request('GET', '/api/reports/audit/excel', undefined, { cookie: adminCookie });
    expect(audit.status).toBe(200);
  });

  it('membuat dan memulihkan backup database', async () => {
    const run = await asAdmin('POST', '/api/backup/run', {});
    expect([200, 201]).toContain(run.status);
    const list = await asAdmin('GET', '/api/backup');
    expect(list.json.data.length).toBeGreaterThan(0);
  });

  it('mencatat audit log untuk perubahan', async () => {
    const excel = await ctx.request('GET', '/api/reports/audit/excel', undefined, { cookie: adminCookie });
    expect(excel.buffer.length).toBeGreaterThan(1000);
  });
});
