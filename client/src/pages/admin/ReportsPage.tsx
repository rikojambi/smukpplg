import { useQuery } from '@tanstack/react-query';
import { get } from '../../lib/api';
import { FileSpreadsheet, FileText, Printer, Download } from 'lucide-react';

export default function ReportsPage() {
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: () => get<any[]>('/api/exams/sessions') });
  const students = useQuery({ queryKey: ['students'], queryFn: () => get<any[]>('/api/students') });

  return (
    <div className="space-y-5">
      <div><h1 className="text-2xl font-bold text-navy-800">Laporan & Ekspor</h1><p className="text-sm text-slate-500">Unduh hasil penilaian, analitik, dan log audit dalamformat Excel/PDF.</p></div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="card p-5 space-y-3">
          <h2 className="font-semibold text-navy-800">Laporan per Sesi</h2>
          <p className="text-sm text-slate-500">Pilih sesi untuk mengunduh rekapitulasi nilai, detail indikator, dan rekomendasi remedial.</p>
          <select id="report-session" className="input">
            <option value="">-- Pilih Sesi --</option>
            {sessions.data?.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.type_name})</option>)}
          </select>
          <div className="flex gap-2 flex-wrap">
            <button className="btn-primary" onClick={() => { const v = (document.getElementById('report-session') as HTMLSelectElement).value; if (v) window.open(`/api/reports/session/${v}/excel`, '_blank'); }}><FileSpreadsheet className="w-4 h-4" /> Excel</button>
            <button className="btn-teal" onClick={() => { const v = (document.getElementById('report-session') as HTMLSelectElement).value; if (v) window.open(`/api/reports/session/${v}/pdf`, '_blank'); }}><FileText className="w-4 h-4" /> PDF</button>
            <button className="btn-ghost border border-slate-300" onClick={() => window.print()}><Printer className="w-4 h-4" /> Cetak Halaman</button>
          </div>
        </div>
        <div className="card p-5 space-y-3">
          <h2 className="font-semibold text-navy-800">Laporan per Siswa</h2>
          <p className="text-sm text-slate-500">Laporan kompetensi individual lengkap dengan peta kompetensi dan rekomendasi.</p>
          <select id="report-student" className="input">
            <option value="">-- Pilih Siswa --</option>
            {students.data?.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.nis}) — {s.class_name}</option>)}
          </select>
          <div className="flex gap-2 flex-wrap">
            <button className="btn-teal" onClick={() => { const v = (document.getElementById('report-student') as HTMLSelectElement).value; if (v) window.open(`/api/reports/student/${v}/pdf`, '_blank'); }}><FileText className="w-4 h-4" /> PDF Siswa</button>
            <a className="btn-primary" href="/api/reports/students"><Download className="w-4 h-4" /> Data Siswa (Excel)</a>
          </div>
        </div>
        <div className="card p-5 space-y-3">
          <h2 className="font-semibold text-navy-800">Analitik & Audit</h2>
          <p className="text-sm text-slate-500">Ekspor peta kompetensi seluruh siswa dan jejak audit perubahan data.</p>
          <div className="flex gap-2 flex-wrap">
            <a className="btn-primary" href="/api/reports/analytics/excel"><FileSpreadsheet className="w-4 h-4" /> Analitik Excel</a>
            <a className="btn-ghost border border-slate-300" href="/api/reports/audit/excel"><FileSpreadsheet className="w-4 h-4" /> Log Audit</a>
          </div>
        </div>
        <div className="card p-5 space-y-3">
          <h2 className="font-semibold text-navy-800">QR Check-in</h2>
          <p className="text-sm text-slate-500">Lihat kartu peserta dan token QR untuk pencocokan identitas saat ujian.</p>
          <select id="report-assignment" className="input">
            <option value="">-- Pilih Penugasan --</option>
            {sessions.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <p className="text-xs text-slate-400">Buka menu Sesi Ujian → detail sesi → QR pada setiap penugasan.</p>
        </div>
      </div>
    </div>
  );
}
