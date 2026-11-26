import { getDb } from '../db/connection.js';

export const SCORE_LABELS = ['Belum Kompeten', 'Mulai Berkembang', 'Kompeten', 'Sangat Kompeten'];

export function predikatFor(score: number): string {
  if (score >= 90) return 'Sangat Kompeten';
  if (score >= 75) return 'Kompeten';
  if (score >= 60) return 'Mulai Berkembang';
  return 'Belum Kompeten';
}

export type CriteriaResult = {
  id: string;
  name: string;
  weight: number;
  earned: number;
  percent: number;
  isCritical: boolean;
  minScore: number;
  scores: number[];
  competencyCode: string | null;
};

export function computeScores(recordId: string) {
  const db = getDb();
  const rows = db.prepare(`
    SELECT s.score, i.weight AS indicator_weight, c.id AS criteria_id, c.name AS criteria_name,
           c.weight AS criteria_weight, c.is_critical, c.min_score, cs.code AS competency_code
    FROM assessment_scores s
    JOIN rubric_indicators i ON i.id = s.indicator_id
    JOIN rubric_criteria c ON c.id = i.criteria_id
    LEFT JOIN competency_standards cs ON cs.id = c.competency_standard_id
    WHERE s.assessment_record_id = ?
  `).all(recordId) as any[];

  let total = 0;
  let hasUnscored = false;
  let criticalFail = false;
  const map = new Map<string, CriteriaResult>();
  for (const r of rows) {
    if (r.score == null || r.score === undefined) { hasUnscored = true; continue; }
    const weighted = (Number(r.score) / 4) * Number(r.indicator_weight);
    total += weighted;
    const c = map.get(r.criteria_id) || {
      id: r.criteria_id, name: r.criteria_name, weight: Number(r.criteria_weight), earned: 0,
      percent: 0, isCritical: !!r.is_critical, minScore: Number(r.min_score || 1),
      scores: [] as number[], competencyCode: r.competency_code || null,
    };
    c.earned += weighted;
    c.scores.push(Number(r.score));
    map.set(r.criteria_id, c);
  }
  const criteria = Array.from(map.values());
  for (const c of criteria) {
    c.earned = Math.round(c.earned * 100) / 100;
    c.percent = c.weight > 0 ? Math.round((c.earned / c.weight) * 10000) / 100 : 0;
    if (c.isCritical && c.scores.some((s) => s < c.minScore)) criticalFail = true;
  }
  const finalScore = Math.round(total * 100) / 100;
  return {
    total: finalScore,
    predikat: hasUnscored ? null : predikatFor(finalScore),
    hasUnscored,
    criticalFail,
    criteria,
  };
}

export function competencyStatus(score: number, passScore: number, criticalFail: boolean): 'competent' | 'not_competent' {
  return score >= passScore && !criticalFail ? 'competent' : 'not_competent';
}

export type AggregatedResult = {
  studentId: string;
  studentName: string;
  className: string;
  sessionId: string;
  sessionName: string;
  score: number;
  predikat: string;
  status: 'competent' | 'not_competent';
  examinerCount: number;
  examiners: { examinerId: string; examinerName: string; score: number; weight: number; status: string }[];
  competency: { code: string | null; name: string; percent: number }[];
};

export function aggregateSessionResults(sessionId: string): AggregatedResult[] {
  const db = getDb();
  const session = db.prepare(`SELECT * FROM examination_sessions WHERE id=?`).get(sessionId) as any;
  if (!session) return [];
  const rows = db.prepare(`
    SELECT ea.id AS assignment_id, ea.student_id, ea.examiner_id, ea.examiner_weight,
           s.full_name AS student_name, s.class_name, u.full_name AS examiner_name,
           ar.id AS record_id, ar.total_score, ar.competency_status, ar.status AS record_status
    FROM examination_assignments ea
    JOIN students s ON s.id=ea.student_id
    JOIN examiners e ON e.id=ea.examiner_id
    JOIN users u ON u.id=e.user_id
    LEFT JOIN assessment_records ar ON ar.assignment_id=ea.id
    WHERE ea.examination_session_id=?
    ORDER BY s.class_name, s.full_name
  `).all(sessionId) as any[];
  const byStudent = new Map<string, AggregatedResult>();
  for (const r of rows) {
    let item = byStudent.get(r.student_id);
    if (!item) {
      item = {
        studentId: r.student_id, studentName: r.student_name, className: r.class_name,
        sessionId, sessionName: session.name, score: 0, predikat: '', status: 'not_competent',
        examinerCount: 0, examiners: [], competency: [],
      };
      byStudent.set(r.student_id, item);
    }
    if (!r.record_id || r.total_score == null) continue;
    const score = Number(r.total_score);
    const weight = Number(r.examiner_weight || 1);
    item.examiners.push({
      examinerId: r.examiner_id, examinerName: r.examiner_name,
      score: Math.round(score * 100) / 100, weight, status: r.record_status,
    });
  }
  const result = Array.from(byStudent.values());
  for (const item of result) {
    if (session.aggregation_method === 'weighted') {
      const sumW = item.examiners.reduce((a, e) => a + e.weight, 0);
      item.score = sumW > 0 ? Math.round(item.examiners.reduce((a, e) => a + e.score * e.weight, 0) / sumW * 100) / 100 : 0;
    } else {
      item.score = item.examiners.length
        ? Math.round(item.examiners.reduce((a, e) => a + e.score, 0) / item.examiners.length * 100) / 100
        : 0;
    }
    item.examinerCount = item.examiners.length;
    item.predikat = predikatFor(item.score);
    item.status = competencyStatus(item.score, Number(session.pass_score), false);
    const comps = db.prepare(`
      SELECT cs.code, cs.name, ROUND(AVG((CAST(s.score AS REAL)/4)*100),2) AS percent
      FROM assessment_records ar
      JOIN examination_assignments ea ON ea.id=ar.assignment_id
      JOIN assessment_scores s ON s.assessment_record_id=ar.id
      JOIN rubric_indicators i ON i.id=s.indicator_id
      JOIN rubric_criteria c ON c.id=i.criteria_id
      LEFT JOIN competency_standards cs ON cs.id=c.competency_standard_id
      WHERE ea.examination_session_id=? AND ea.student_id=? AND s.score IS NOT NULL AND cs.id IS NOT NULL
      GROUP BY cs.id ORDER BY percent ASC
    `).all(sessionId, item.studentId) as any[];
    item.competency = comps.map((c) => ({ code: c.code, name: c.name, percent: Number(c.percent) }));
    if (item.competency.some((c) => c.percent < Number(session.pass_score))) item.status = 'not_competent';
  }
  return result;
}

export function competencyMatrix(sessionId?: string) {
  const db = getDb();
  const params: any[] = [];
  let where = `s.score IS NOT NULL AND cs.id IS NOT NULL`;
  if (sessionId) { where += ` AND ea.examination_session_id=?`; params.push(sessionId); }
  const rows = db.prepare(`
    SELECT st.id AS student_id, st.full_name, st.class_name, cs.code AS competency_code, cs.name AS competency_name,
           ROUND(AVG((CAST(s.score AS REAL)/4)*100),2) AS percent
    FROM assessment_scores s
    JOIN assessment_records ar ON ar.id=s.assessment_record_id
    JOIN examination_assignments ea ON ea.id=ar.assignment_id
    JOIN students st ON st.id=ea.student_id
    JOIN rubric_indicators i ON i.id=s.indicator_id
    JOIN rubric_criteria c ON c.id=i.criteria_id
    JOIN competency_standards cs ON cs.id=c.competency_standard_id
    WHERE ${where}
    GROUP BY st.id, cs.id ORDER BY st.class_name, st.full_name, cs.code
  `).all(...params) as any[];
  return rows.map((r) => ({ ...r, percent: Number(r.percent) }));
}

const RECOMMENDATIONS: Record<string, string> = {
  'JW-A': 'Latih variabel, operator, percabangan, perulangan, fungsi, array/objek, dan debugging dasar.',
  'JW-B': 'Latihan HTML semantik, CSS responsive, DOM/event, validasi form, dan Fetch API.',
  'JW-C': 'Latih routing REST, CRUD, request/response, autentikasi, otorisasi, dan error handling.',
  'JW-D': 'Latihan SQL, primary/foreign key, JOIN, normalisasi, dan transaksi database.',
  'JW-E': 'Latih Git/GitHub, struktur folder, clean code, dokumentasi, testing, dan keamanan dasar.',
  'JP-10': 'Latihan membaca error, isolasi bug, dan perbaikan bertahap dengan unit test.',
  'JP-15': 'Latihan live coding: terima perubahan kecil, jelaskan kode, dan uji solusi.',
};

export function recommendationFor(code: string | null, name: string): string {
  if (code && RECOMMENDATIONS[code]) return RECOMMENDATIONS[code];
  if (/database|sql/i.test(name)) return RECOMMENDATIONS['JW-D'];
  if (/debug/i.test(name)) return RECOMMENDATIONS['JP-10'];
  if (/frontend|implementasi|aplikasi/i.test(name)) return RECOMMENDATIONS['JW-B'];
  if (/backend|logika/i.test(name)) return RECOMMENDATIONS['JW-C'];
  if (/live technical|pemecahan/i.test(name)) return RECOMMENDATIONS['JP-15'];
  return `Latih kembali indikator "${name}" dengan tugas praktik dan pendampingan penguji.`;
}
