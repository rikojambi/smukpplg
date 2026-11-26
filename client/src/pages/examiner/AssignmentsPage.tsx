import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { get } from '../../lib/api';
import { ClipboardCheck, Clock } from 'lucide-react';

export default function ExaminerAssignments() {
  const { data = [], isLoading } = useQuery({ queryKey: ['my-assignments'], queryFn: () => get<any[]>('/api/exams/my-assignments') });

  return (
    <div className="space-y-4">
      <div><h1 className="text-2xl font-bold text-navy-800">Penugasan Saya</h1><p className="text-sm text-slate-500">Daftar siswa yang ditugaskan untuk dinilai.</p></div>
      {isLoading && <div className="text-slate-500">Memuat...</div>}
      <div className="grid gap-3">
        {!isLoading && !data.length && <div className="card p-8 text-center text-slate-400">Belum ada penugasan.</div>}
        {data.map((a: any) => (
          <div key={a.id} className="card p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
            <div>
              <div className="font-semibold text-slate-800">{a.student_name} <span className="text-slate-400 font-normal">({a.nis})</span></div>
              <div className="text-sm text-slate-500">{a.class_name} · {a.type_name} · {a.session_name}</div>
              <div className="flex gap-2 mt-2"><span className="badge bg-slate-100 text-slate-700">{a.status}</span>{a.project_title && <span className="badge bg-blue-50 text-blue-700">{a.project_title}</span>}</div>
            </div>
            <Link to={`/examiner/assess/${a.id}`} className="btn-teal"><ClipboardCheck className="w-4 h-4" />Buka Penilaian</Link>
          </div>
        ))}
      </div>
    </div>
  );
}
