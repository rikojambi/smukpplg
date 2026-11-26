import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { get, put, post } from '../../lib/api';
import { Save, Send, AlertCircle, CheckCircle2, Clock, Maximize2, Minimize2, QrCode, MessageSquare, ListChecks, Timer } from 'lucide-react';
import { getSocket } from '../../components/ConnectionStatus';

type ScoreState = Record<string, { score: number | null; notes: string }>;
type AnswerState = { id?: string; questionId?: string | null; questionText: string; answerText: string; score: number | null; notes: string };

function parseDbTime(value?: string | null): Date | null {
  if (!value) return null;
  const d = new Date(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(value) ? `${value.replace(' ', 'T')}Z` : value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDuration(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const scoreDraftKey = (id?: string) => `simuk:draft:scores:${id || 'unknown'}`;
const answerDraftKey = (id?: string) => `simuk:draft:answers:${id || 'unknown'}`;

function readDraft<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : null;
  } catch { return null; }
}

function writeDraft(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage penuh/private mode */ }
}

function dropDraft(key: string) {
  try { localStorage.removeItem(key); } catch { /* abaikan */ }
}

export default function AssessmentPage() {
  const { assignmentId } = useParams();
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ['assessment', assignmentId], queryFn: () => get<any>(`/api/assessments/assignment/${assignmentId}`), enabled: !!assignmentId });
  const questions = useQuery({ queryKey: ['assessment-questions', assignmentId], queryFn: () => get<any[]>(`/api/assessments/assignment/${assignmentId}/questions`), enabled: !!assignmentId });
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => get<any>('/api/settings') });
  const stages = useQuery({ queryKey: ['assessment-stages', data?.record?.id], queryFn: () => get<any[]>(`/api/assessments/${data!.record.id}/stages`), enabled: !!data?.record?.id });

  const [scores, setScores] = useState<ScoreState>({});
  const [generalNotes, setGeneralNotes] = useState('');
  const [recommendation, setRecommendation] = useState('');
  const [answers, setAnswers] = useState<AnswerState[]>([]);
  const [comment, setComment] = useState('');
  const [qr, setQr] = useState('');
  const [checkin, setCheckin] = useState<any>(null);
  const [checkinErr, setCheckinErr] = useState('');
  const [dirty, setDirty] = useState(false);
  const [answersDirty, setAnswersDirty] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [answersRetry, setAnswersRetry] = useState(0);
  const revision = useRef(0);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isFull, setIsFull] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    const onFull = () => setIsFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFull);
    return () => { window.clearInterval(timer); document.removeEventListener('fullscreenchange', onFull); };
  }, []);

  useEffect(() => {
    if (!data) return;
    const next: ScoreState = {};
    for (const c of data.criteria || []) for (const i of c.indicators || []) next[i.id] = { score: i.score ?? null, notes: i.notes ?? '' };
    const draft = data.record?.status === 'DRAFT' && assignmentId ? readDraft<any>(scoreDraftKey(assignmentId)) : null;
    if (draft?.scores) {
      for (const [id, value] of Object.entries(draft.scores)) {
        if (!next[id]) continue;
        next[id] = { score: (value as any).score ?? null, notes: (value as any).notes || '' };
      }
      setGeneralNotes(draft.generalNotes ?? data.record?.general_notes ?? '');
      setRecommendation(draft.recommendation ?? data.record?.recommendation ?? '');
      setDirty(true);
    } else {
      setGeneralNotes(data.record?.general_notes || '');
      setRecommendation(data.record?.recommendation || '');
      setDirty(false);
    }
    setScores(next);
  }, [data, assignmentId]);

  useEffect(() => {
    if (!data) return;
    let base: AnswerState[];
    if (data.answers?.length) {
      base = data.answers.map((a: any) => ({ id: a.id, questionId: a.question_id, questionText: a.question_text, answerText: a.answer_text || '', score: a.score ?? null, notes: a.notes || '' }));
    } else {
      base = (questions.data || []).map((q: any) => ({ questionId: q.id, questionText: q.question, answerText: '', score: null, notes: '' }));
    }
    const draft = data.record?.status === 'DRAFT' && assignmentId ? readDraft<any>(answerDraftKey(assignmentId)) : null;
    if (draft?.answers?.length) {
      const byId = new Map(base.map((a) => [a.questionId, a]));
      for (const saved of draft.answers) {
        const item: AnswerState = {
          id: saved.id, questionId: saved.questionId, questionText: saved.questionText || '',
          answerText: saved.answerText || '', score: saved.score ?? null, notes: saved.notes || '',
        };
        if (byId.has(item.questionId)) base = base.map((a) => a.questionId === item.questionId ? { ...a, ...item } : a);
        else base.push(item);
      }
      setAnswersDirty(true);
    } else {
      setAnswersDirty(false);
    }
    setAnswers(base);
  }, [data, questions.data, assignmentId]);

  // Draft lokal melindungi pekerjaan penguji jika koneksi LAN sempat terputus.
  useEffect(() => {
    if (!assignmentId || !data || data.record?.status !== 'DRAFT' || (!dirty && !answersDirty)) return;
    writeDraft(scoreDraftKey(assignmentId), { scores, generalNotes, recommendation });
    writeDraft(answerDraftKey(assignmentId), { answers });
  }, [assignmentId, data?.record?.status, dirty, answersDirty, scores, generalNotes, recommendation, answers]);

  const locked = ['APPROVED', 'PUBLISHED'].includes(data?.record?.status || '');

  const save = useMutation<{ silent: boolean; version: number }, Error, boolean>({
    mutationFn: async (silent) => {
      if (!data?.record) throw new Error('Data penilaian belum siap');
      const version = revision.current;
      await put(`/api/assessments/${data.record.id}/scores`, {
        scores: Object.entries(scores).map(([indicatorId, v]) => ({ indicatorId, score: v.score, notes: v.notes || null })),
        generalNotes, recommendation,
      });
      return { silent, version };
    },
    onSuccess: ({ silent, version }) => {
      if (version === revision.current) {
        setDirty(false);
        if (assignmentId) dropDraft(scoreDraftKey(assignmentId));
      }
      if (!silent) {
        setMsg({ type: 'ok', text: 'Draft tersimpan di server.' });
        qc.invalidateQueries({ queryKey: ['assessment', assignmentId] });
      }
    },
    onError: (e: any) => {
      setMsg({ type: 'err', text: `Gagal menyimpan: ${e.message}. Draft tetap tersimpan di perangkat dan akan dicoba lagi.` });
      setRetryNonce((n) => n + 1);
    },
  });

  // Autosave: setelah 2 detik tidak ada perubahan, kirim ke server dan tunggu konfirmasi.
  useEffect(() => {
    const sessionId = data?.assignment?.examination_session_id;
    if (!sessionId) return;
    const socket = getSocket();
    const join = () => socket.emit('auth:join', { sessionIds: [sessionId] });
    join();
    socket.on('connect', join);
    return () => { socket.off('connect', join); };
  }, [data?.assignment?.examination_session_id]);

  useEffect(() => {
    if (!dirty || locked || !data?.record?.id || save.isPending) return;
    const timer = window.setTimeout(() => save.mutate(true), 2000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, locked, data?.record?.id, save.isPending, retryNonce, scores, generalNotes, recommendation]);

  const submit = useMutation({
    mutationFn: async () => {
      await save.mutateAsync(false);
      return post(`/api/assessments/${data.record.id}/submit`);
    },
    onSuccess: () => {
      if (assignmentId) { dropDraft(scoreDraftKey(assignmentId)); dropDraft(answerDraftKey(assignmentId)); }
      setMsg({ type: 'ok', text: 'Nilai berhasil disubmit ke admin.' });
      qc.invalidateQueries({ queryKey: ['assessment', assignmentId] });
    },
    onError: (e: any) => setMsg({ type: 'err', text: e.message }),
  });

  const answersMut = useMutation<{ silent: boolean; version: number }, Error, boolean>({
    mutationFn: async (silent) => {
      if (!data?.record) throw new Error('Data penilaian belum siap');
      const version = revision.current;
      await put(`/api/assessments/${data.record.id}/answers`, {
        answers: answers.map((a) => ({ id: a.id, questionId: a.questionId, questionText: a.questionText, answerText: a.answerText || null, score: a.score ?? null, notes: a.notes || null })),
      });
      return { silent, version };
    },
    onSuccess: ({ silent, version }) => {
      if (version === revision.current) {
        setAnswersDirty(false);
        if (assignmentId) dropDraft(answerDraftKey(assignmentId));
      }
      if (!silent) {
        setMsg({ type: 'ok', text: 'Jawaban wawancara tersimpan.' });
        qc.invalidateQueries({ queryKey: ['assessment', assignmentId] });
      }
    },
    onError: (e: any) => {
      setMsg({ type: 'err', text: `Gagal menyimpan jawaban: ${e.message}. Akan dicoba lagi.` });
      setAnswersRetry((n) => n + 1);
    },
  });

  useEffect(() => {
    if (!answersDirty || locked || !data?.record?.id || answersMut.isPending) return;
    const timer = window.setTimeout(() => answersMut.mutate(true), 2000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answersDirty, locked, data?.record?.id, answersMut.isPending, answersRetry, answers]);

  const commentMut = useMutation({
    mutationFn: () => post(`/api/assessments/${data.record.id}/comments`, { comment }),
    onSuccess: () => { setComment(''); qc.invalidateQueries({ queryKey: ['assessment', assignmentId] }); },
    onError: (e: any) => setMsg({ type: 'err', text: e.message }),
  });

  const stageMut = useMutation({
    mutationFn: (payload: { stage: string; action: 'start' | 'finish' }) => post(`/api/assessments/${data.record.id}/stage`, payload),
    onSuccess: () => stages.refetch(),
    onError: (e: any) => setMsg({ type: 'err', text: e.message }),
  });

  const total = useMemo(() => {
    let t = 0; let complete = true;
    for (const c of data?.criteria || []) for (const i of c.indicators || []) {
      const s = scores[i.id]?.score;
      if (s == null) { complete = false; continue; }
      t += (s / 4) * Number(i.weight);
    }
    return { value: Math.round(t * 100) / 100, complete };
  }, [data, scores]);

  const started = parseDbTime(data?.assignment?.started_at);
  const limitMinutes = Number(data?.assignment?.time_limit_minutes || data?.assignment?.duration_minutes || 0);
  const remaining = started && limitMinutes ? Math.max(0, limitMinutes * 60 - Math.floor((now - started.getTime()) / 1000)) : null;
  const elapsed = started ? Math.max(0, Math.floor((now - started.getTime()) / 1000)) : null;

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { setMsg({ type: 'err', text: 'Browser menolak mode layar penuh.' }); }
  }

  async function verifyQr() {
    setCheckinErr('');
    try { setCheckin(await post(`/api/exams/checkin/${qr.trim()}`)); }
    catch (e: any) { setCheckinErr(e.message); }
  }

  if (isLoading) return <div className="text-slate-500">Memuat penilaian...</div>;
  if (error || !data) return <div className="text-red-600">Gagal memuat: {(error as any)?.message || 'data tidak ada'}</div>;

  return (
    <div className={`space-y-4 pb-24 ${isFull ? 'text-lg' : ''}`}>
      <div className="card p-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-navy-800">{data.assignment?.student_name || 'Penilaian'}</h1>
            <p className="text-sm text-slate-500">{data.assignment?.session_name} · {data.rubric?.name} · Status: <span className="font-medium">{data.record.status}</span></p>
            {data.assignment?.instructions && <p className="text-sm mt-2 bg-slate-50 border border-slate-200 rounded p-2 whitespace-pre-wrap">{data.assignment.instructions}</p>}
          </div>
          <div className="text-right space-y-1">
            <div className="text-sm text-slate-500">Estimasi Nilai</div>
            <div className="text-2xl font-bold text-navy-800">{total.complete ? total.value : 'Belum lengkap'}</div>
            {remaining != null && <div className={`text-sm font-semibold ${remaining === 0 ? 'text-red-600' : 'text-teal-700'} flex items-center justify-end gap-1`}><Timer className="w-4 h-4" />{formatDuration(remaining)}</div>}
            {elapsed != null && remaining == null && <div className="text-xs text-slate-500 flex items-center justify-end gap-1"><Clock className="w-3.5 h-3.5" />Berjalan {formatDuration(elapsed)}</div>}
            <button className="btn-ghost border border-slate-300 text-xs py-1" onClick={toggleFullscreen}>{isFull ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}{isFull ? 'Keluar Layar Penuh' : 'Layar Penuh (IFP)'}</button>
          </div>
        </div>
        {msg && <div className={`mt-3 text-sm px-3 py-2 rounded-lg flex items-center gap-2 ${msg.type==='ok' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>{msg.type==='ok'?<CheckCircle2 className="w-4 h-4"/>:<AlertCircle className="w-4 h-4"/>}{msg.text}</div>}
        {locked && <div className="mt-3 text-sm bg-amber-50 text-amber-800 border border-amber-200 px-3 py-2 rounded-lg">Nilai sudah dikunci ({data.record.status}). Perubahan harus melalui prosedur admin.</div>}
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="card p-5 lg:col-span-2 space-y-3">
          <h2 className="font-semibold flex items-center gap-2"><QrCode className="w-4 h-4" /> Check-in Peserta</h2>
          <div className="flex gap-2">
            <input className="input text-xs" placeholder="Token QR peserta" value={qr} onChange={(e) => setQr(e.target.value)} />
            <button className="btn-primary text-xs" onClick={verifyQr} disabled={!qr.trim()}>Verifikasi</button>
          </div>
          {checkin && <p className="text-xs text-green-700 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" />{checkin.studentName} — {checkin.sessionName} check-in berhasil.</p>}
          {checkinErr && <p className="text-xs text-red-600">{checkinErr}</p>}
        </div>
        <div className="card p-5 space-y-3">
          <h2 className="font-semibold flex items-center gap-2"><Timer className="w-4 h-4" /> Tahapan Ujian</h2>
          {(settings.data?.examStages || []).map((st: any) => {
            const t = (stages.data || []).find((x: any) => x.stage === st.name);
            return (
              <div key={st.name} className="flex items-center justify-between gap-2 text-xs">
                <span className="flex-1">{st.name} <span className="text-slate-400">({st.minutes}m)</span></span>
                <div className="flex gap-1">
                  <button className="btn-ghost border border-slate-300 py-0.5 px-1.5 text-[11px]" disabled={locked} onClick={() => stageMut.mutate({ stage: st.name, action: 'start' })}>Mulai{t?.started_at ? ' ulang' : ''}</button>
                  <button className="btn-ghost border border-slate-300 py-0.5 px-1.5 text-[11px]" disabled={locked || !t?.started_at} onClick={() => stageMut.mutate({ stage: st.name, action: 'finish' })}>Selesai</button>
                </div>
              </div>
            );
          })}
          {!settings.data?.examStages?.length && <p className="text-xs text-slate-400">Tahapan belum dikonfigurasi.</p>}
        </div>
      </div>

      <div className="card p-5">
        <h2 className="font-semibold flex items-center gap-2 mb-3"><ListChecks className="w-4 h-4" /> Wawancara Teknis / Bank Soal</h2>
        {questions.data?.length ? (
          <div className="space-y-3">
            {questions.data.map((q: any, idx: number) => {
              const updateAnswer = (patch: Partial<AnswerState>) => {
                revision.current += 1;
                setAnswersDirty(true);
                setAnswers((prev) => {
                  const found = prev.find((x) => x.questionId === q.id);
                  if (!found) return [...prev, { questionId: q.id, questionText: q.question, answerText: '', score: null, notes: '', ...patch }];
                  return prev.map((x) => x.questionId === q.id ? { ...x, ...patch } : x);
                });
              };
              const a = answers.find((x) => x.questionId === q.id) || { questionText: q.question, answerText: '', score: null, notes: '' };
              return (
                <div key={q.id} className="border border-slate-200 rounded-lg p-3 space-y-2">
                  <div className="text-sm font-medium">{idx + 1}. {q.question} <span className="text-xs text-slate-400">(level {q.level}{q.competency_area ? ` · ${q.competency_area}` : ''})</span></div>
                  {q.expected_answer && <div className="text-xs text-slate-500 bg-slate-50 rounded p-2">Jawaban diharapkan: {q.expected_answer}</div>}
                  <textarea className="input text-sm" placeholder="Catat jawaban siswa..." disabled={locked} value={a.answerText} onChange={(e) => updateAnswer({ answerText: e.target.value })} />
                  <div className="flex items-center gap-1">
                    <span className="text-xs text-slate-500 mr-1">Skor:</span>
                    {[1, 2, 3, 4].map((n) => <button key={n} type="button" disabled={locked} onClick={() => updateAnswer({ score: n })}
                      className={`w-8 h-8 rounded border text-xs font-semibold ${a.score === n ? 'bg-navy-800 text-white' : 'bg-white border-slate-300'}`}>{n}</button>)}
                  </div>
                </div>
              );
            })}
            {!locked && <button className="btn-ghost border border-slate-300" disabled={answersMut.isPending} onClick={() => answersMut.mutate(false)}><Save className="w-4 h-4" /> Simpan Jawaban</button>}
          </div>
        ) : <p className="text-sm text-slate-400">Belum ada soal yang ditugaskan untuk peserta ini.</p>}
      </div>

      {data.criteria.map((c: any) => (
        <div key={c.id} className="card p-5">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div><h2 className="font-semibold text-navy-800">{c.name}</h2>{c.description && <p className="text-sm text-slate-500">{c.description}</p>}</div>
            <div className="text-sm text-slate-500">Bobot {c.weight}%</div>
          </div>
          <div className="space-y-4">
            {c.indicators.map((ind: any) => {
              const v = scores[ind.id] || { score: null, notes: '' };
              return (
                <div key={ind.id} className="border border-slate-200 rounded-lg p-3">
                  <div className="flex flex-col lg:flex-row lg:items-start gap-3 justify-between">
                    <div className="flex-1">
                      <div className="font-medium text-sm">{ind.name}</div>
                      <div className="text-xs text-slate-500">Bobot indikator: {Number(ind.weight).toFixed(2)}%</div>
                    </div>
                    <div className="flex gap-2">
                      {[1, 2, 3, 4].map((n) => (
                        <button key={n} type="button" disabled={locked} title={(ind as any)[`score${n}Desc`] || `Skor ${n}`} onClick={() => { revision.current += 1; setDirty(true); setScores((s) => ({ ...s, [ind.id]: { ...s[ind.id], score: n } })); }}
                          className={`w-10 h-10 rounded-lg border text-sm font-semibold ${v.score===n ? 'bg-navy-800 text-white border-navy-800' : 'bg-white text-slate-700 border-slate-300 hover:border-teal-500'} disabled:opacity-50`}>
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-2"><input className="input text-sm" placeholder="Catatan indikator (opsional)" disabled={locked} value={v.notes} onChange={(e) => { revision.current += 1; setDirty(true); setScores((s) => ({ ...s, [ind.id]: { ...s[ind.id], notes: e.target.value } })); }} /></div>
                </div>
              );
            })}
          </div>
        </div>
      ))}

      <div className="card p-5 space-y-3">
        <div><label className="label">Catatan Umum Penguji</label><textarea className="input min-h-[90px]" disabled={locked} value={generalNotes} onChange={e => { revision.current += 1; setDirty(true); setGeneralNotes(e.target.value); }} /></div>
        <div><label className="label">Rekomendasi Pengembangan</label><textarea className="input min-h-[90px]" disabled={locked} value={recommendation} onChange={e => { revision.current += 1; setDirty(true); setRecommendation(e.target.value); }} /></div>
        <div className="text-xs text-slate-400">{(dirty || answersDirty) ? (save.isPending || answersMut.isPending ? 'Menyimpan perubahan ke server...' : 'Menunggu autosave...') : 'Semua perubahan tersimpan di server.'} Draft lokal tersedia jika koneksi terputus.</div>
      </div>

      <div className="card p-5 space-y-3">
        <h2 className="font-semibold flex items-center gap-2"><MessageSquare className="w-4 h-4" /> Catatan Penguji Lain</h2>
        {data.comments?.map((cm: any) => <div key={cm.id} className="text-sm border-b border-slate-100 py-1.5 last:border-0"><strong>{cm.author_name}</strong>: {cm.comment} <span className="text-xs text-slate-400">{cm.created_at}</span></div>)}
        {!data.comments?.length && <p className="text-sm text-slate-400">Belum ada catatan tambahan.</p>}
        <div className="flex gap-2">
          <input className="input text-sm" placeholder="Tambah catatan untuk penguji lain..." value={comment} onChange={(e) => setComment(e.target.value)} />
          <button className="btn-ghost border border-slate-300" disabled={!comment.trim() || commentMut.isPending} onClick={() => commentMut.mutate()}>Tambah</button>
        </div>
      </div>

      {!locked && <div className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur border-t border-slate-200 p-3 z-10">
        <div className="max-w-6xl mx-auto flex gap-2 justify-end">
          <button className="btn-ghost border border-slate-300" disabled={save.isPending || submit.isPending} onClick={() => save.mutate(false)}><Save className="w-4 h-4" />{save.isPending ? 'Menyimpan...' : 'Simpan Draft'}</button>
          <button className="btn-teal" disabled={save.isPending || submit.isPending || !total.complete} onClick={() => { if (confirm('Submit nilai ke admin? Setelah submit, status menjadi SUBMITTED.')) submit.mutate(); }}><Send className="w-4 h-4" />{submit.isPending ? 'Mengirim...' : 'Submit ke Admin'}</button>
        </div>
      </div>}
    </div>
  );
}
