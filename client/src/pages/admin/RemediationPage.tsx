import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { get, post, put, del } from '../../lib/api';
import { Plus, Trash2, ClipboardCheck } from 'lucide-react';

export default function RemediationPage() {
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ['remediation'], queryFn: () => get<any[]>('/api/remediation') });
  const students = useQuery({ queryKey: ['students'], queryFn: () => get<any[]>('/api/students') });
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [form, setForm] = useState<any>({ status: 'planned' });

  const create = useMutation({
    mutationFn: () => post('/api/remediation', { ...form, scoreBefore: form.scoreBefore ? Number(form.scoreBefore) : null }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['remediation'] }); setShow(false); setForm({ status: 'planned' }); setErr(''); },
    onError: (e: any) => setErr(e.message),
  });
  const update = useMutation({
    mutationFn: ({ id, status }: any) => put(`/api/remediation/${id}`, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['remediation'] }),
  });
  const remove = useMutation({ mutationFn: (id: string) => del(`/api/remediation/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ['remediation'] }) });
  const set = (k: string, v: string) => setForm((f: any) => ({ ...f, [k]: v }));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div><h1 className="text-2xl font-bold text-navy-800">Remedial & Tindak Lanjut</h1><p className="text-sm text-slate-500">Tugas perbaikan berdasarkan rekomendasi analitik kompetensi.</p></div>
        <button className="btn-teal" onClick={() => setShow(!show)}><Plus className="w-4 h-4" /> Tambah Remedial</button>
      </div>
      {err && <div className="text-sm text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-lg">{err}</div>}
      {show && <div className="card p-5 grid sm:grid-cols-2 gap-3">
        <div><label className="label">Siswa</label><select className="input" value={form.studentId || ''} onChange={(e) => set('studentId', e.target.value)}><option value="">-- Pilih --</option>{students.data?.map((s: any) => <option key={s.id} value={s.id}>{s.full_name} ({s.class_name})</option>)}</select></div>
        <div><label className="label">Kompetensi yang Ditargetkan</label><input className="input" value={form.competencyTarget || ''} onChange={(e) => set('competencyTarget', e.target.value)} placeholder="Contoh: JW-D Database" /></div>
        <div className="sm:col-span-2"><label className="label">Tugas Remedial</label><textarea className="input" value={form.task || ''} onChange={(e) => set('task', e.target.value)} /></div>
        <div><label className="label">Batas Waktu</label><input className="input" type="date" value={form.dueDate || ''} onChange={(e) => set('dueDate', e.target.value)} /></div>
        <div><label className="label">Nilai Sebelum</label><input className="input" type="number" value={form.scoreBefore || ''} onChange={(e) => set('scoreBefore', e.target.value)} /></div>
        <div className="sm:col-span-2"><label className="label">Catatan</label><input className="input" value={form.notes || ''} onChange={(e) => set('notes', e.target.value)} /></div>
        <div className="sm:col-span-2 flex justify-end gap-2"><button className="btn-ghost border border-slate-300" onClick={() => setShow(false)}>Batal</button><button className="btn-primary" disabled={create.isPending} onClick={() => create.mutate()}>Simpan</button></div>
      </div>}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm"><thead className="bg-slate-50 text-slate-600"><tr><th className="text-left px-4 py-3">Siswa</th><th className="text-left px-4 py-3">Target</th><th className="text-left px-4 py-3">Tugas</th><th className="text-left px-4 py-3">Status</th><th className="px-4 py-3 text-right">Aksi</th></tr></thead>
          <tbody>
            {isLoading && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Memuat...</td></tr>}
            {data.map((r: any) => (
              <tr key={r.id} className="border-t border-slate-100">
                <td className="px-4 py-3 font-medium">{r.student_name}<span className="block text-xs text-slate-400">{r.class_name}</span></td>
                <td className="px-4 py-3">{r.competency_target}</td>
                <td className="px-4 py-3 text-slate-600 max-w-md truncate">{r.task}</td>
                <td className="px-4 py-3"><select className="input py-1 text-xs w-auto" value={r.status} onChange={(e) => update.mutate({ id: r.id, status: e.target.value })}><option value="planned">Direncanakan</option><option value="in_progress">Berjalan</option><option value="completed">Selesai</option><option value="reassessed">Dinilai ulang</option></select></td>
                <td className="px-4 py-3 text-right"><button className="btn-ghost text-red-600 p-1.5" onClick={() => { if (confirm('Hapus remedial ini?')) remove.mutate(r.id); }}><Trash2 className="w-4 h-4" /></button></td>
              </tr>
            ))}
            {!isLoading && !data.length && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400"><ClipboardCheck className="w-6 h-6 mx-auto mb-2" />Belum ada data remedial.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
