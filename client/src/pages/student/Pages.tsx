import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { get, post } from '../../lib/api';
import QrImage, { checkInUrl } from '../../components/QrImage';
import { CalendarDays, QrCode, CheckCircle2, Clock, MapPin, AlertTriangle } from 'lucide-react';

const statusLabel: Record<string, string> = {
  assigned: 'Terjadwal', in_progress: 'Berlangsung', submitted: 'Dikumpulkan',
  reviewed: 'Ditinjau', approved: 'Disetujui', published: 'Dipublikasikan',
};

export function SchedulePage() {
  const { data = [], isLoading } = useQuery({ queryKey: ['student-schedule'], queryFn: () => get<any[]>('/api/student/schedule') });
  return (
    <div className="space-y-4">
      <div><h1 className="text-2xl font-bold text-navy-800">Jadwal Ujian Saya</h1><p className="text-sm text-slate-500">Sesi AAS, seminar PKL, dan latihan UKK yang ditugaskan kepada Anda.</p></div>
      {isLoading && <div className="text-slate-500">Memuat jadwal...</div>}
      {!isLoading && !data.length && <div className="card p-8 text-center text-slate-400">Belum ada jadwal ujian.</div>}
      <div className="grid gap-3">
        {data.map((a: any) => (
          <div key={a.assignment_id} className="card p-5 flex flex-col sm:flex-row gap-4 justify-between">
            <div className="space-y-2">
              <div className="font-semibold text-lg text-navy-800">{a.session_name}</div>
              <div className="text-sm text-slate-500">{a.type_name} · {a.examiner_name}</div>
              <div className="flex flex-wrap gap-3 text-sm text-slate-600">
                <span className="inline-flex items-center gap-1"><CalendarDays className="w-4 h-4 text-teal-600" />{a.exam_date || 'Tanggal belum ditentukan'}</span>
                {a.start_time && <span className="inline-flex items-center gap-1"><Clock className="w-4 h-4 text-teal-600" />{a.start_time}{a.end_time ? ` – ${a.end_time}` : ''}</span>}
                {a.room && <span className="inline-flex items-center gap-1"><MapPin className="w-4 h-4 text-teal-600" />{a.room}</span>}
                {a.duration_minutes && <span className="inline-flex items-center gap-1"><Clock className="w-4 h-4 text-teal-600" />{a.duration_minutes} menit</span>}
              </div>
              {a.instructions && <p className="text-sm bg-slate-50 border border-slate-200 rounded-lg p-2 whitespace-pre-wrap">{a.instructions}</p>}
            </div>
            <div className="flex flex-col items-start sm:items-end gap-2">
              <span className="badge bg-blue-50 text-blue-700">{statusLabel[a.status] || a.status}</span>
              {a.qr_token && <a className="btn-ghost border border-slate-300 text-xs" href={`/checkin/${a.qr_token}`} target="_blank" rel="noreferrer"><QrCode className="w-4 h-4" /> Kartu Peserta</a>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ResultsPage() {
  const { data = [], isLoading } = useQuery({ queryKey: ['student-results'], queryFn: () => get<any[]>('/api/student/results') });
  return (
    <div className="space-y-4">
      <div><h1 className="text-2xl font-bold text-navy-800">Hasil Penilaian</h1><p className="text-sm text-slate-500">Nilai ditampilkan setelah admin menyetujui/mempublikasikan.</p></div>
      {isLoading && <div className="text-slate-500">Memuat hasil...</div>}
      {!isLoading && !data.length && <div className="card p-8 text-center text-slate-400">Belum ada hasil yang dipublikasikan.</div>}
      {data.map((r: any) => (
        <div key={r.sessionId} className="card p-5">
          <div className="flex flex-col sm:flex-row justify-between gap-3 sm:items-center">
            <div>
              <div className="font-semibold text-lg text-navy-800">{r.sessionName}</div>
              <div className="text-sm text-slate-500">{r.typeName} · {r.examDate || '-'}</div>
            </div>
            <div className="text-right">
              <div className="text-3xl font-bold text-navy-800">{r.score}</div>
              <div className={`badge ${r.status === 'competent' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{r.predikat}</div>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-4 mt-4 text-sm">
            <div>
              <div className="label">Penilai</div>
              <ul className="text-slate-600 space-y-0.5">{r.examiners.map((e: any, i: number) => <li key={i}>• {e.name}: <strong>{e.score}</strong></li>)}</ul>
            </div>
            <div>
              <div className="label">Catatan & Rekomendasi</div>
              {[...r.generalNotes, ...r.recommendations].length === 0 ? <span className="text-slate-400">Tidak ada catatan.</span> : (
                <ul className="text-slate-600 space-y-0.5">{[ ...r.generalNotes, ...r.recommendations ].map((n: string, i: number) => <li key={i}>• {n}</li>)}</ul>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function CompetenciesPage() {
  const { data, isLoading } = useQuery({ queryKey: ['student-competencies'], queryFn: () => get<any>('/api/student/competencies') });
  const matrix: any[] = data?.matrix || [];
  const recommendations: any[] = data?.recommendations || [];
  return (
    <div className="space-y-4">
      <div><h1 className="text-2xl font-bold text-navy-800">Peta Kompetensi</h1><p className="text-sm text-slate-500">Penguasaan kompetensi program Junior Web Programmer / Junior Programmer.</p></div>
      {isLoading && <div className="text-slate-500">Memuat peta kompetensi...</div>}
      {!isLoading && !matrix.length && <div className="card p-8 text-center text-slate-400">Peta kompetensi tersedia setelah nilai dipublikasikan.</div>}
      <div className="grid md:grid-cols-2 gap-3">
        {matrix.map((r: any) => (
          <div key={r.competency_code} className="card p-4">
            <div className="flex justify-between items-center gap-2">
              <div className="font-medium text-sm">{r.competency_code} — {r.competency_name}</div>
              <div className="font-bold text-navy-800">{r.percent}%</div>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-2 mt-2">
              <div className={`h-2 rounded-full ${r.percent >= 90 ? 'bg-emerald-500' : r.percent >= 75 ? 'bg-teal-500' : r.percent >= 60 ? 'bg-amber-400' : 'bg-red-500'}`} style={{ width: `${Math.min(100, r.percent)}%` }} />
            </div>
            <div className="text-xs text-slate-500 mt-1">{r.indicators?.length || 0} indikator · status: {r.status || (r.percent >= 75 ? 'Kompeten' : 'Belum Kompeten')}</div>
          </div>
        ))}
      </div>
      {!!recommendations.length && (
        <div className="card p-5">
          <h2 className="font-semibold text-navy-800 flex items-center gap-2 mb-3"><AlertTriangle className="w-4 h-4 text-amber-600" /> Rekomendasi Remedial</h2>
          <div className="space-y-2">
            {recommendations.map((r: any) => (
              <div key={r.competency_code} className="border border-amber-200 bg-amber-50 rounded-lg p-3 text-sm">
                <strong>{r.competency_code} — {r.competency_name}</strong> ({r.percent}%)<div className="text-amber-800">{r.recommendation}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function RemedialsPage() {
  const { data = [], isLoading } = useQuery({ queryKey: ['student-remedials'], queryFn: () => get<any[]>('/api/student/remedials') });
  const label: Record<string, string> = { planned: 'Direncanakan', in_progress: 'Berjalan', completed: 'Selesai', reassessed: 'Dinilai ulang' };
  return (
    <div className="space-y-4">
      <div><h1 className="text-2xl font-bold text-navy-800">Tugas Remedial</h1><p className="text-sm text-slate-500">Tindak lanjut penguasaan kompetensi yang belum memenuhi KKM.</p></div>
      {isLoading && <div className="text-slate-500">Memuat remedial...</div>}
      {!isLoading && !data.length && <div className="card p-8 text-center text-slate-400">Tidak ada tugas remedial.</div>}
      <div className="grid gap-3">
        {data.map((r: any) => (
          <div key={r.id} className="card p-5">
            <div className="flex justify-between gap-3 flex-wrap">
              <div className="font-semibold text-navy-800">{r.competency_target}</div>
              <span className="badge bg-blue-50 text-blue-700">{label[r.status] || r.status}</span>
            </div>
            <p className="text-sm text-slate-600 mt-2 whitespace-pre-wrap">{r.task}</p>
            <div className="text-xs text-slate-500 mt-2 flex flex-wrap gap-3">
              {r.session_name && <span>Sesi: {r.session_name}</span>}
              {r.due_date && <span>Batas waktu: {r.due_date}</span>}
              {r.score_before != null && <span>Nilai sebelum: {r.score_before}</span>}
              {r.score_after != null && <span>Nilai sesudah: {r.score_after}</span>}
            </div>
            {r.notes && <p className="text-xs text-slate-500 mt-1">Catatan: {r.notes}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CheckInPage() {
  const { token } = useParams();
  const [verified, setVerified] = useState<any>(null);
  const [error, setError] = useState('');
  const [code, setCode] = useState(token || '');
  const query = useQuery({
    queryKey: ['checkin', token],
    queryFn: () => get<any>(`/api/auth/checkin/${token}`),
    enabled: !!token,
    retry: false,
  });

  async function verify() {
    setError('');
    try {
      setVerified(await post(`/api/exams/checkin/${code}`));
    } catch (e: any) { setError(e.message); }
  }

  return (
    <div className="min-h-screen bg-navy-800 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-8 text-center">
        <QrCode className="w-10 h-10 text-teal-600 mx-auto" />
        <h1 className="text-xl font-bold text-navy-800 mt-3">Kartu Peserta Ujian</h1>
        {query.isLoading && <p className="text-slate-500 mt-4">Memuat data peserta...</p>}
        {query.error && <p className="text-red-600 mt-4">Token tidak dikenal. Hubungi administrator.</p>}
        {query.data && (
          <>
            <div className="mt-5 p-4 border border-slate-200 rounded-xl text-left space-y-1">
              <div className="text-2xl font-bold text-navy-800">{query.data.student_name}</div>
              <div className="text-sm text-slate-600">NIS {query.data.nis} · {query.data.class_name}</div>
              <div className="text-sm text-slate-600">{query.data.session_name} ({query.data.type_name})</div>
              <div className="text-sm text-slate-600">Penguji: {query.data.examiner_name}</div>
              {(query.data.exam_date || query.data.room) && <div className="text-sm text-slate-500">{query.data.exam_date || ''} {query.data.room || ''}</div>}
            </div>
            <div className="mt-4 flex flex-col items-center gap-2 bg-slate-50 border border-dashed border-slate-300 rounded-lg p-4">
              <QrImage value={checkInUrl(token || '')} size={180} />
              <div className="text-xs text-slate-500">Pindai untuk membuka kartu peserta · Token check-in</div>
              <code className="text-xs text-navy-800 break-all">{token}</code>
            </div>
          </>
        )}
        <div className="mt-5 border-t border-slate-200 pt-4 text-left">
          <p className="text-xs text-slate-500 mb-2">Verifikasi oleh penguji (akan mencatat waktu mulai):</p>
          <div className="flex gap-2">
            <input className="input text-xs" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Tempel token QR" />
            <button className="btn-primary text-xs" onClick={verify}>Verifikasi</button>
          </div>
          {error && <p className="text-red-600 text-xs mt-2">{error}</p>}
          {verified && <p className="text-green-700 text-xs mt-2 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Check-in berhasil: {verified.studentName}</p>}
        </div>
        <Link className="btn-ghost mt-4 text-xs" to="/login">Kembali ke login</Link>
      </div>
    </div>
  );
}
