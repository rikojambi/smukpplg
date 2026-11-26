import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../stores/auth';
import { get } from '../../lib/api';
import { CalendarDays, ClipboardList, BarChart3, Wrench, ArrowRight } from 'lucide-react';

export default function StudentHome() {
  const { user } = useAuth();
  const schedule = useQuery({ queryKey: ['student-schedule'], queryFn: () => get<any[]>('/api/student/schedule') });
  const results = useQuery({ queryKey: ['student-results'], queryFn: () => get<any[]>('/api/student/results') });
  const remedials = useQuery({ queryKey: ['student-remedials'], queryFn: () => get<any[]>('/api/student/remedials') });
  const links = [
    { to: '/student/schedule', label: 'Jadwal Ujian', icon: CalendarDays, value: `${schedule.data?.length ?? 0} penugasan`, color: 'bg-blue-50 text-blue-700' },
    { to: '/student/results', label: 'Hasil Penilaian', icon: ClipboardList, value: `${results.data?.length ?? 0} hasil dipublikasikan`, color: 'bg-teal-50 text-teal-700' },
    { to: '/student/competencies', label: 'Peta Kompetensi', icon: BarChart3, value: 'Junior Web / Programmer', color: 'bg-amber-50 text-amber-700' },
    { to: '/student/remedials', label: 'Tugas Remedial', icon: Wrench, value: `${remedials.data?.length ?? 0} tugas`, color: 'bg-rose-50 text-rose-700' },
  ];

  return (
    <div className="space-y-5">
      <div className="card p-6 bg-gradient-to-r from-navy-800 to-navy-700 text-white">
        <h1 className="text-2xl font-bold">Halo, {user?.full_name}</h1>
        <p className="text-slate-200 mt-1 text-sm">Pantau jadwal, hasil penilaian, dan penguasaan kompetensi keahlian PPLG Anda.</p>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        {links.map((l) => (
          <Link key={l.to} to={l.to} className="card p-5 flex items-center gap-4 hover:border-teal-400 transition">
            <div className={`p-3 rounded-lg ${l.color}`}><l.icon className="w-5 h-5" /></div>
            <div className="flex-1"><div className="font-semibold text-navy-800">{l.label}</div><div className="text-sm text-slate-500">{l.value}</div></div>
            <ArrowRight className="w-4 h-4 text-slate-400" />
          </Link>
        ))}
      </div>
      <div className="card p-5">
        <h2 className="font-semibold text-navy-800 mb-3">Jadwal Terdekat</h2>
        {schedule.data?.length ? (
          <div className="space-y-2">
            {schedule.data.slice(0, 3).map((a: any) => (
              <div key={a.assignment_id} className="flex justify-between gap-3 text-sm border-b border-slate-100 py-2 last:border-0">
                <span>{a.session_name} <span className="text-slate-400">· {a.type_name}</span></span>
                <span className="text-slate-500">{a.exam_date || '-'}</span>
              </div>
            ))}
          </div>
        ) : <p className="text-sm text-slate-400">Belum ada jadwal dipublikasikan.</p>}
      </div>
    </div>
  );
}
