import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { get, post, put } from '../../lib/api';
import { Plus, Users, QrCode, BarChart3, FileSpreadsheet, FileText, ListChecks } from 'lucide-react';
import QrImage, { checkInUrl } from '../../components/QrImage';

export default function SessionDetailPage() {
  const { id } = useParams();
  const qc = useQueryClient();
  const session = useQuery({ queryKey: ['session', id], queryFn: () => get<any>(`/api/exams/sessions/${id}`), enabled: !!id });
  const students = useQuery({ queryKey: ['students'], queryFn: () => get<any[]>('/api/students') });
  const examiners = useQuery({ queryKey: ['examiners'], queryFn: () => get<any[]>('/api/examiners') });
  const results = useQuery({ queryKey: ['session-results', id], queryFn: () => get<any[]>(`/api/assessments/session/${id}/results`), enabled: !!id });
  const records = useQuery({ queryKey: ['session-records', id], queryFn: () => get<any[]>(`/api/assessments/session/${id}/records`), enabled: !!id });
  const questions = useQuery({ queryKey: ['question-bank'], queryFn: () => get<any[]>('/api/master/questions') });
  const [form, setForm] = useState({ studentId: '', examinerId: '', examinerWeight: 1 });
  const [bulkStudents, setBulkStudents] = useState<string[]>([]);
  const [bulkExaminers, setBulkExaminers] = useState<string[]>([]);
  const [qrFor, setQrFor] = useState<any>(null);
  const [questionsFor, setQuestionsFor] = useState<any>(null);
  const [selectedQuestions, setSelectedQuestions] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const refresh = () => { qc.invalidateQueries({ queryKey: ['session', id] }); qc.invalidateQueries({ queryKey: ['session-results', id] }); qc.invalidateQueries({ queryKey: ['session-records', id] }); };
  const assign = useMutation({
    mutationFn: () => post(`/api/exams/sessions/${id}/assignments`, { ...form, examinerWeight: Number(form.examinerWeight) }),
    onSuccess: () => { refresh(); setErr(''); }, onError: (e: any) => setErr(e.message),
  });
  const bulk = useMutation({
    mutationFn: () => post(`/api/exams/sessions/${id}/assignments/bulk`, { studentIds: bulkStudents, examinerIds: bulkExaminers, examinerWeight: 1 }),
    onSuccess: (r: any) => { refresh(); setMsg(`Penugasan dibuat: ${r.created}, dilewati: ${r.skipped}`); setErr(''); }, onError: (e: any) => setErr(e.message),
  });
  const status = useMutation({ mutationFn: (s: string) => put(`/api/exams/sessions/${id}/status`, { status: s }), onSuccess: refresh });
  const saveQuestions = useMutation({
    mutationFn: () => post(`/api/exams/assignments/${questionsFor.id}/questions`, { questionIds: selectedQuestions }),
    onSuccess: () => { setMsg('Soal untuk penugasan tersimpan.'); setQuestionsFor(null); }, onError: (e: any) => setErr(e.message),
  });

  const s = session.data;
  if (session.isLoading) return <div className="text-slate-500">Memuat...</div>;
  if (!s) return <div className="text-red-600">Sesi tidak ditemukan.</div>;

  const toggleIn = (arr: string[], set: (v: string[]) => void, value: string) => set(arr.includes(value) ? arr.filter((x) => x !== value) : [...arr, value]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div><h1 className="text-2xl font-bold text-navy-800">{s.name}</h1><p className="text-sm text-slate-500">{s.type_name} · {s.exam_date || 'Tanggal belum ditentukan'} · KKM {s.pass_score} · Agregasi: {s.aggregation_method}</p></div>
        <div className="flex gap-2 flex-wrap">
          {['planned', 'ongoing', 'completed'].map((st) => <button key={st} className={`btn ${s.status === st ? 'btn-primary' : 'btn-ghost border border-slate-300'}`} onClick={() => status.mutate(st)}>{st}</button>)}
          <a className="btn-teal" href={`/api/reports/session/${id}/excel`}><FileSpreadsheet className="w-4 h-4" /> Excel</a>
          <a className="btn-ghost border border-slate-300" href={`/api/reports/session/${id}/pdf`}><FileText className="w-4 h-4" /> PDF</a>
        </div>
      </div>
      {err && <div className="text-sm text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-lg">{err}</div>}
      {msg && <div className="text-sm text-green-700 bg-green-50 border border-green-200 px-3 py-2 rounded-lg">{msg}</div>}
      {s.instructions && <div className="card p-4 text-sm whitespace-pre-wrap"><strong className="font-semibold">Instruksi:</strong> {s.instructions}</div>}

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="card p-5 space-y-3">
          <h2 className="font-semibold flex items-center gap-2"><Plus className="w-4 h-4" /> Penugasan Tunggal</h2>
          <div className="grid sm:grid-cols-3 gap-3">
            <div><label className="label">Siswa</label><select className="input" value={form.studentId} onChange={(e) => setForm((f) => ({ ...f, studentId: e.target.value }))}><option value="">Pilih siswa...</option>{students.data?.map((st: any) => <option key={st.id} value={st.id}>{st.class_name} — {st.full_name}</option>)}</select></div>
            <div><label className="label">Penguji</label><select className="input" value={form.examinerId} onChange={(e) => setForm((f) => ({ ...f, examinerId: e.target.value }))}><option value="">Pilih penguji...</option>{examiners.data?.map((ex: any) => <option key={ex.id} value={ex.id}>{ex.full_name}</option>)}</select></div>
            <div><label className="label">Bobot</label><input className="input" type="number" step="0.1" value={form.examinerWeight} onChange={(e) => setForm((f) => ({ ...f, examinerWeight: Number(e.target.value) }))} /></div>
          </div>
          <button className="btn-primary" disabled={assign.isPending || !form.studentId || !form.examinerId} onClick={() => assign.mutate()}>Tugaskan</button>
        </div>
        <div className="card p-5 space-y-3">
          <h2 className="font-semibold flex items-center gap-2"><Users className="w-4 h-4" /> Penugasan Massal</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <div><label className="label">Pilih Siswa (ctrls)</label><select className="input h-28" multiple value={bulkStudents} onChange={(e) => setBulkStudents(Array.from(e.target.selectedOptions).map((o) => o.value))}>{students.data?.map((st: any) => <option key={st.id} value={st.id}>{st.class_name} — {st.full_name}</option>)}</select></div>
            <div><label className="label">Pilih Penguji (ctrls)</label><select className="input h-28" multiple value={bulkExaminers} onChange={(e) => setBulkExaminers(Array.from(e.target.selectedOptions).map((o) => o.value))}>{examiners.data?.map((ex: any) => <option key={ex.id} value={ex.id}>{ex.full_name}</option>)}</select></div>
          </div>
          <button className="btn-teal" disabled={bulk.isPending || !bulkStudents.length || !bulkExaminers.length} onClick={() => bulk.mutate()}>Buat {bulkStudents.length * bulkExaminers.length} Penugasan</button>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm"><thead className="bg-slate-50 text-slate-600"><tr><th className="text-left px-4 py-3">Siswa</th><th className="text-left px-4 py-3">Kelas</th><th className="text-left px-4 py-3">Penguji</th><th className="text-left px-4 py-3">Bobot</th><th className="text-left px-4 py-3">Status</th><th className="px-4 py-3 text-right">Aksi</th></tr></thead>
          <tbody>
            {!s.assignments?.length && <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Belum ada penugasan.</td></tr>}
            {s.assignments?.map((a: any) => (
              <tr key={a.id} className="border-t border-slate-100">
                <td className="px-4 py-3 font-medium">{a.student_name}</td><td className="px-4 py-3">{a.class_name}</td><td className="px-4 py-3">{a.examiner_name}</td><td className="px-4 py-3">{a.examiner_weight}</td>
                <td className="px-4 py-3"><span className="badge bg-slate-100 text-slate-700">{a.status}</span></td>
                <td className="px-4 py-3 text-right space-x-1">
                  <button className="btn-ghost p-1.5" title="QR peserta" onClick={async () => setQrFor(await get(`/api/reports/qr/${a.id}`))}><QrCode className="w-4 h-4" /></button>
                  <button className="btn-ghost p-1.5" title="Atur soal" onClick={() => { setQuestionsFor(a); setSelectedQuestions([]); }}><ListChecks className="w-4 h-4" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {qrFor && <div className="card p-5">
        <div className="flex items-center justify-between"><h2 className="font-semibold">Kartu Peserta — {qrFor.student_name}</h2><button className="btn-ghost border border-slate-300" onClick={() => setQrFor(null)}>Tutup</button></div>
        <div className="mt-3 grid sm:grid-cols-2 gap-3 text-sm">
          <div className="space-y-1"><div>NIS: {qrFor.nis} · Kelas: {qrFor.class_name}</div><div>Sesi: {qrFor.session_name} ({qrFor.type_name})</div><div>Penguji: {qrFor.examiner_name}</div><div>Durasi: {qrFor.duration_minutes || '-'} menit</div><div className="text-xs text-slate-500 mt-2">Token QR: <code className="break-all">{qrFor.qrToken}</code></div></div>
          <div className="flex flex-col items-center justify-center border border-slate-200 rounded-lg p-4"><QrImage value={checkInUrl(qrFor.qrToken)} size={176} /><div className="text-xs text-slate-500 mt-1">Pindai/Tunjukkan kartu ini ke penguji</div></div>
        </div>
      </div>}

      {questionsFor && <div className="card p-5">
        <div className="flex items-center justify-between"><h2 className="font-semibold">Atur Soal — {questionsFor.student_name} / {questionsFor.examiner_name}</h2><button className="btn-ghost border border-slate-300" onClick={() => setQuestionsFor(null)}>Tutup</button></div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 mt-3 max-h-64 overflow-y-auto">
          {questions.data?.map((q: any) => <label key={q.id} className="flex gap-2 text-xs border border-slate-200 rounded p-2 cursor-pointer"><input type="checkbox" checked={selectedQuestions.includes(q.id)} onChange={() => toggleIn(selectedQuestions, setSelectedQuestions, q.id)} /><span>{q.question} <em className="text-slate-400">(level {q.level})</em></span></label>)}
        </div>
        <button className="btn-primary mt-3" disabled={saveQuestions.isPending || !selectedQuestions.length} onClick={() => saveQuestions.mutate()}>Simpan {selectedQuestions.length} Soal</button>
      </div>}

      <div className="card p-5">
        <h2 className="font-semibold flex items-center gap-2 mb-3"><BarChart3 className="w-4 h-4" /> Rekap Hasil</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm"><thead className="bg-slate-50 text-slate-600"><tr><th className="text-left px-3 py-2">Siswa</th><th className="text-left px-3 py-2">Nilai Akhir</th><th className="text-left px-3 py-2">Predikat</th><th className="text-left px-3 py-2">Status</th><th className="text-left px-3 py-2">Penguji</th></tr></thead>
            <tbody>{results.data?.map((r: any) => <tr key={r.studentId} className="border-t"><td className="px-3 py-2 font-medium">{r.className} — {r.studentName}</td><td className="px-3 py-2">{r.score}</td><td className="px-3 py-2">{r.predikat}</td><td className="px-3 py-2"><span className={`badge ${r.status === 'competent' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{r.status === 'competent' ? 'Kompeten' : 'Belum Kompeten'}</span></td><td className="px-3 py-2 text-xs">{r.examiners.map((e: any) => `${e.examinerName}: ${e.score}`).join(', ') || '-'}</td></tr>)}
              {!results.data?.length && <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-400">Belum ada hasil penilaian.</td></tr>}
            </tbody></table>
        </div>
      </div>
      {!!records.data?.length && <div className="card p-5 text-xs text-slate-500">Total rekam penilaian: {records.data.length}. Gunakan halaman penilaian penguji untuk melihat detail indikator.</div>}
    </div>
  );
}
