import { useQuery } from '@tanstack/react-query';
import { get } from '../../lib/api';
import { Users, UserCheck, CalendarDays, CheckCircle2 } from 'lucide-react';

export default function AdminDashboard() {
  const students = useQuery({ queryKey: ['students'], queryFn: () => get<any[]>('/api/students') });
  const examiners = useQuery({ queryKey: ['examiners'], queryFn: () => get<any[]>('/api/examiners') });
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: () => get<any[]>('/api/exams/sessions') });

  const cards = [
    { label: 'Total Siswa', value: students.data?.length ?? '…', icon: Users, color: 'text-blue-600 bg-blue-50' },
    { label: 'Total Penguji', value: examiners.data?.length ?? '…', icon: UserCheck, color: 'text-teal-600 bg-teal-50' },
    { label: 'Sesi Ujian', value: sessions.data?.length ?? '…', icon: CalendarDays, color: 'text-amber-600 bg-amber-50' },
    { label: 'Sesi Selesai', value: sessions.data?.filter((s: any) => s.status === 'completed').length ?? '…', icon: CheckCircle2, color: 'text-green-600 bg-green-50' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy-800">Dashboard Admin</h1>
        <p className="text-slate-500 text-sm">Ringkasan operasional SIMUK-PPLG.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map((c) => (
          <div key={c.label} className="card p-5 flex items-center gap-4">
            <div className={`w-11 h-11 rounded-lg flex items-center justify-center ${c.color}`}><c.icon className="w-5 h-5" /></div>
            <div><div className="text-2xl font-bold text-slate-800">{c.value}</div><div className="text-sm text-slate-500">{c.label}</div></div>
          </div>
        ))}
      </div>
      <div className="card p-5">
        <h2 className="font-semibold text-navy-800 mb-3">Sesi Ujian Terbaru</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500 border-b"><th className="py-2 pr-3">Nama</th><th className="py-2 pr-3">Jenis</th><th className="py-2 pr-3">Tanggal</th><th className="py-2">Status</th></tr></thead>
            <tbody>
              {(sessions.data || []).slice(0, 8).map((s: any) => (
                <tr key={s.id} className="border-b last:border-0">
                  <td className="py-2 pr-3 font-medium">{s.name}</td>
                  <td className="py-2 pr-3">{s.type_name}</td>
                  <td className="py-2 pr-3">{s.exam_date || '-'}</td>
                  <td className="py-2"><span className="badge bg-slate-100 text-slate-700">{s.status}</span></td>
                </tr>
              ))}
              {!sessions.data?.length && <tr><td colSpan={4} className="py-6 text-center text-slate-400">Belum ada sesi ujian. Buat di menu Sesi Ujian.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
