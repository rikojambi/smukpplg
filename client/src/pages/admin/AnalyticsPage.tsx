import { useQuery } from '@tanstack/react-query';
import { get } from '../../lib/api';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { TrendingUp, Users, CalendarDays, CheckCircle2, AlertTriangle, Download } from 'lucide-react';

const COLORS = ['#ef4444', '#f59e0b', '#14b8a6', '#0b2545'];

export default function AnalyticsPage() {
  const { data, isLoading } = useQuery({ queryKey: ['analytics'], queryFn: () => get<any>('/api/analytics/dashboard') });
  const { data: matrix = [] } = useQuery({ queryKey: ['competency-matrix'], queryFn: () => get<any[]>('/api/analytics/competency-matrix') });
  const years = useQuery({ queryKey: ['academic-years'], queryFn: () => get<any[]>('/api/academic/years') });
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: () => get<any[]>('/api/exams/sessions') });

  if (isLoading || !data) return <div className="text-slate-500">Memuat analitik...</div>;
  const s = data.stats;
  const cards = [
    { label: 'Total Siswa', value: s.students, icon: Users, color: 'text-blue-600 bg-blue-50' },
    { label: 'Rata-rata Nilai', value: s.avgScore, icon: TrendingUp, color: 'text-teal-600 bg-teal-50' },
    { label: 'Sesi Selesai', value: s.completed, icon: CalendarDays, color: 'text-amber-600 bg-amber-50' },
    { label: 'Kompeten', value: `${s.competentPercent}%`, icon: CheckCircle2, color: 'text-green-600 bg-green-50' },
    { label: 'Belum Kompeten', value: `${s.notCompetentPercent}%`, icon: AlertTriangle, color: 'text-red-600 bg-red-50' },
    { label: 'Belum Submit', value: s.pendingSubmissions, icon: CalendarDays, color: 'text-slate-600 bg-slate-100' },
  ];

  const uniqueStudents = Array.from(new Map((matrix as any[]).map((r) => [r.student_id, { id: r.student_id, name: r.full_name, className: r.class_name }])).values()) as any[];
  const uniqueCompetencies = Array.from(new Map((matrix as any[]).map((r) => [r.competency_code, r.competency_code])).values()) as string[];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div><h1 className="text-2xl font-bold text-navy-800">Analitik Kompetensi</h1><p className="text-sm text-slate-500">Dashboard, heatmap, dan rekomendasi remedial lintas sesi.</p></div>
        <a className="btn-primary" href="/api/reports/analytics/excel"><Download className="w-4 h-4" /> Ekspor Analitik</a>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        {cards.map((c) => (
          <div key={c.label} className="card p-4 flex items-center gap-3">
            <div className={`p-2 rounded-lg ${c.color}`}><c.icon className="w-5 h-5" /></div>
            <div><div className="text-xs text-slate-500">{c.label}</div><div className="text-xl font-bold text-navy-800">{c.value}</div></div>
          </div>
        ))}
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="card p-5">
          <h2 className="font-semibold text-navy-800 mb-4">Distribusi Nilai</h2>
          <ResponsiveContainer width="100%" height={260}>
            <PieChart><Pie data={data.distribution} dataKey="count" nameKey="label" cx="50%" cy="50%" outerRadius={90} label>
              {data.distribution.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
            </Pie><Tooltip /><Legend /></PieChart>
          </ResponsiveContainer>
        </div>
        <div className="card p-5">
          <h2 className="font-semibold text-navy-800 mb-4">Rata-rata per Kelas</h2>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={data.byClass}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis domain={[0, 100]} /><Tooltip /><Bar dataKey="avg" fill="#0d9488" /></BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="card p-5">
        <h2 className="font-semibold text-navy-800 mb-4">Penguasaan Kompetensi</h2>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={data.competency.slice(0, 10)} layout="vertical"><CartesianGrid strokeDasharray="3 3" /><XAxis type="number" domain={[0, 100]} /><YAxis type="category" dataKey="name" width={180} /><Tooltip /><Bar dataKey="mastery" fill="#0b2545" /></BarChart>
        </ResponsiveContainer>
      </div>
      <div className="card p-5 overflow-x-auto">
        <h2 className="font-semibold text-navy-800 mb-4">Heatmap Kompetensi Siswa</h2>
        {matrix.length === 0 ? <p className="text-sm text-slate-400">Belum ada nilai yang dinilai.</p> : (
          <table className="w-full text-xs border-collapse">
            <thead><tr><th className="text-left px-2 py-2 sticky left-0 bg-white">Siswa</th>{uniqueCompetencies.map((c) => <th key={c} className="px-2 py-2 text-center min-w-[80px]">{c}</th>)}</tr></thead>
            <tbody>
              {uniqueStudents.map((st: any) => (
                <tr key={st.id} className="border-t border-slate-100">
                  <td className="px-2 py-1.5 sticky left-0 bg-white font-medium whitespace-nowrap">{st.name}<span className="block text-slate-400">{st.className}</span></td>
                  {uniqueCompetencies.map((code) => {
                    const cell = (matrix as any[]).find((r) => r.student_id === st.id && r.competency_code === code);
                    const v = cell?.percent;
                    const color = v == null ? 'bg-slate-50 text-slate-300' : v >= 90 ? 'bg-emerald-500 text-white' : v >= 75 ? 'bg-teal-400 text-white' : v >= 60 ? 'bg-amber-300 text-amber-900' : 'bg-red-400 text-white';
                    return <td key={code} className={`px-2 py-1.5 text-center rounded ${color}`}>{v == null ? '—' : `${v}%`}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="card p-5">
        <h2 className="font-semibold text-navy-800 mb-3">Rekomendasi Remedial Otomatis</h2>
        {data.recommendations.length === 0 ? <p className="text-sm text-slate-400">Semua kompetensi sudah mencapai KKM.</p> : (
          <div className="space-y-2">
            {data.recommendations.map((r: any) => (
              <div key={r.code} className="flex gap-3 items-start border border-amber-200 bg-amber-50 rounded-lg p-3">
                <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                <div><div className="font-medium text-sm text-amber-900">{r.code} — {r.name} ({r.mastery}%)</div><div className="text-sm text-amber-800">{r.recommendation}</div></div>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="card p-5">
        <h2 className="font-semibold text-navy-800 mb-3">Filter & Ringkasan</h2>
        <div className="grid sm:grid-cols-3 gap-3 text-sm">
          <div><span className="label">Tahun Ajaran</span><select className="input"><option>Semua</option>{years.data?.map((y: any) => <option key={y.id}>{y.name}</option>)}</select></div>
          <div><span className="label">Sesi</span><select className="input"><option>Semua</option>{sessions.data?.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
          <div className="flex items-end"><a className="btn-ghost border border-slate-300 w-full justify-center" href="/api/reports/students">Ekspor Data Siswa</a></div>
        </div>
      </div>
    </div>
  );
}
