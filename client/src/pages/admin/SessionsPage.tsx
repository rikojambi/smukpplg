import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { get, post } from '../../lib/api';
import { Plus } from 'lucide-react';

export default function SessionsPage() {
  const qc = useQueryClient();
  const types = useQuery({ queryKey: ['exam-types'], queryFn: () => get<any[]>('/api/exams/types') });
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: () => get<any[]>('/api/exams/sessions') });
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [form, setForm] = useState({ examinationTypeId: '', name: '', description: '', examDate: '', startTime: '', endTime: '', instructions: '', presentationMode: false, durationMinutes: 240, passScore: 75, aggregationMethod: 'average' });

  const create = useMutation({
    mutationFn: () => post('/api/exams/sessions', { ...form, durationMinutes: Number(form.durationMinutes), passScore: Number(form.passScore) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sessions'] }); setShow(false); setErr(''); },
    onError: (e: any) => setErr(e.message),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div><h1 className="text-2xl font-bold text-navy-800">Sesi Ujian</h1><p className="text-sm text-slate-500">AAS, Seminar PKL, Latihan UKK.</p></div>
        <button className="btn-primary" onClick={() => setShow(true)}><Plus className="w-4 h-4" />Buat Sesi</button>
      </div>
      {show && <div className="card p-5 space-y-3">
        <h2 className="font-semibold">Buat Sesi Ujian</h2>
        {err && <div className="text-sm text-red-600">{err}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div><label className="label">Jenis Ujian</label><select className="input" value={form.examinationTypeId} onChange={e=>setForm(f=>({...f,examinationTypeId:e.target.value}))}><option value="">Pilih...</option>{(types.data||[]).map((t:any)=><option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
          <div className="lg:col-span-2"><label className="label">Nama Sesi</label><input className="input" value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} /></div>
          <div><label className="label">Tanggal</label><input className="input" type="date" value={form.examDate} onChange={e=>setForm(f=>({...f,examDate:e.target.value}))} /></div>
          <div><label className="label">Jam Mulai</label><input className="input" type="time" value={form.startTime} onChange={e=>setForm(f=>({...f,startTime:e.target.value}))} /></div>
          <div><label className="label">Jam Selesai</label><input className="input" type="time" value={form.endTime} onChange={e=>setForm(f=>({...f,endTime:e.target.value}))} /></div>
          <div><label className="label">Durasi (menit)</label><input className="input" type="number" value={form.durationMinutes} onChange={e=>setForm(f=>({...f,durationMinutes:Number(e.target.value)}))} /></div>
          <div><label className="label">Batas Kompeten (%)</label><input className="input" type="number" value={form.passScore} onChange={e=>setForm(f=>({...f,passScore:Number(e.target.value)}))} /></div>
          <div><label className="label">Agregasi Multi-penguji</label><select className="input" value={form.aggregationMethod} onChange={e=>setForm(f=>({...f,aggregationMethod:e.target.value}))}><option value="average">Rata-rata</option><option value="weighted">Bobot penguji</option><option value="per_competency">Per kompetensi</option></select></div>
          <div className="lg:col-span-3"><label className="label">Deskripsi</label><input className="input" value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))} /></div>
          <div className="lg:col-span-3"><label className="label">Instruksi untuk Peserta & Penguji</label><textarea className="input" value={form.instructions} onChange={e=>setForm(f=>({...f,instructions:e.target.value}))} /></div>
          <div className="lg:col-span-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.presentationMode} onChange={e=>setForm(f=>({...f,presentationMode:e.target.checked}))} /> Mode presentasi layar penuh (IFP)</label></div>
        </div>
        <div className="flex gap-2"><button className="btn-primary" disabled={create.isPending} onClick={()=>create.mutate()}>Simpan</button><button className="btn-ghost" onClick={()=>setShow(false)}>Batal</button></div>
      </div>}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm"><thead className="bg-slate-50 text-slate-600"><tr><th className="text-left px-4 py-3">Nama</th><th className="text-left px-4 py-3">Jenis</th><th className="text-left px-4 py-3">Tanggal</th><th className="text-left px-4 py-3">Status</th><th className="text-left px-4 py-3">Pass</th></tr></thead>
          <tbody>
            {!sessions.data?.length && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Belum ada sesi.</td></tr>}
            {(sessions.data||[]).map((s:any)=>(<tr key={s.id} className="border-t hover:bg-slate-50"><td className="px-4 py-3 font-medium"><Link className="text-navy-700 hover:underline" to={`/admin/sessions/${s.id}`}>{s.name}</Link></td><td className="px-4 py-3">{s.type_name}</td><td className="px-4 py-3">{s.exam_date||'-'}</td><td className="px-4 py-3"><span className="badge bg-slate-100 text-slate-700">{s.status}</span></td><td className="px-4 py-3">{s.pass_score}</td></tr>))}
          </tbody></table>
      </div>
    </div>
  );
}
