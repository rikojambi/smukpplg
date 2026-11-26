import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { get, post, put, del } from '../../lib/api';
import { Plus, Pencil, Trash2, Database, BookOpen, FolderKanban, Users } from 'lucide-react';

type Tab = 'competencies' | 'questions' | 'projects' | 'mentors';

export default function MasterDataPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('competencies');
  const [track, setTrack] = useState('junior_web');
  const [showForm, setShowForm] = useState(false);
  const [err, setErr] = useState('');
  const [form, setForm] = useState<any>({});

  const competencies = useQuery({ queryKey: ['competencies', track], queryFn: () => get<any[]>(`/api/master/competencies?track=${track}`), enabled: tab === 'competencies' });
  const questions = useQuery({ queryKey: ['questions'], queryFn: () => get<any[]>('/api/master/questions'), enabled: tab === 'questions' });
  const projects = useQuery({ queryKey: ['projects'], queryFn: () => get<any[]>('/api/master/projects'), enabled: tab === 'projects' });
  const mentors = useQuery({ queryKey: ['mentors'], queryFn: () => get<any[]>('/api/master/mentors'), enabled: tab === 'mentors' });
  const current = { competencies, questions, projects, mentors }[tab];

  const create = useMutation({
    mutationFn: () => {
      if (tab === 'questions') return post('/api/master/questions', { ...form, level: Number(form.level) });
      if (tab === 'projects') return post('/api/master/projects', { ...form, requirements: (form.requirements || '').split('\n').filter(Boolean).map((description: string) => ({ kind: 'functional', description })) });
      if (tab === 'mentors') return post('/api/master/mentors', form);
      return post('/api/master/competencies', form);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: [tab] }); setShowForm(false); setForm({}); setErr(''); },
    onError: (e: any) => setErr(e.message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => del(`/api/master/${tab}/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: [tab] }),
    onError: (e: any) => setErr(e.message),
  });
  const set = (k: string, v: string) => setForm((f: any) => ({ ...f, [k]: v }));

  const tabs: { key: Tab; label: string; icon: any }[] = [
    { key: 'competencies', label: 'Standar Kompetensi', icon: Database },
    { key: 'questions', label: 'Bank Soal Wawancara', icon: BookOpen },
    { key: 'projects', label: 'Bank Proyek UKK', icon: FolderKanban },
    { key: 'mentors', label: 'Pembimbing PKL', icon: Users },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div><h1 className="text-2xl font-bold text-navy-800">Master Data</h1><p className="text-sm text-slate-500">Standar kompetensi, bank soal, proyek, dan pembimbing.</p></div>
        <button className="btn-teal" onClick={() => { setForm({}); setErr(''); setShowForm(!showForm); }}><Plus className="w-4 h-4" /> Tambah</button>
      </div>
      <div className="flex gap-2 flex-wrap border-b border-slate-200 pb-2">
        {tabs.map((t) => <button key={t.key} className={`btn ${tab === t.key ? 'btn-primary' : 'btn-ghost'}`} onClick={() => { setTab(t.key); setShowForm(false); }}><t.icon className="w-4 h-4" />{t.label}</button>)}
      </div>
      {err && <div className="text-sm text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-lg">{err}</div>}
      {showForm && (
        <div className="card p-5 grid sm:grid-cols-2 gap-3">
          {tab === 'questions' && <>
            <div><label className="label">Area Kompetensi</label><input className="input" value={form.competencyArea || ''} onChange={(e) => set('competencyArea', e.target.value)} /></div>
            <div><label className="label">Level (1-4)</label><input className="input" type="number" min={1} max={4} value={form.level || 1} onChange={(e) => set('level', e.target.value)} /></div>
            <div className="sm:col-span-2"><label className="label">Pertanyaan</label><textarea className="input" value={form.question || ''} onChange={(e) => set('question', e.target.value)} /></div>
            <div className="sm:col-span-2"><label className="label">Jawaban yang Diharapkan</label><textarea className="input" value={form.expectedAnswer || ''} onChange={(e) => set('expectedAnswer', e.target.value)} /></div>
            <div><label className="label">Jalur</label><select className="input" value={form.track || 'general'} onChange={(e) => set('track', e.target.value)}><option value="junior_web">Junior Web Programmer</option><option value="junior_programmer">Junior Programmer</option><option value="general">Umum</option></select></div>
          </>}
          {tab === 'projects' && <>
            <div><label className="label">Judul Proyek</label><input className="input" value={form.title || ''} onChange={(e) => set('title', e.target.value)} /></div>
            <div><label className="label">Level</label><select className="input" value={form.level || 'basic'} onChange={(e) => set('level', e.target.value)}><option value="basic">Dasar</option><option value="intermediate">Menengah</option><option value="advanced">Lanjutan</option></select></div>
            <div className="sm:col-span-2"><label className="label">Deskripsi Masalah</label><textarea className="input" value={form.problemDescription || ''} onChange={(e) => set('problemDescription', e.target.value)} /></div>
            <div className="sm:col-span-2"><label className="label">Spesifikasi Fungsional (satu per baris)</label><textarea className="input" value={form.requirements || ''} onChange={(e) => set('requirements', e.target.value)} /></div>
          </>}
          {tab === 'mentors' && <>
            <div><label className="label">Guru Pembimbing</label><input className="input" value={form.schoolMentorName || ''} onChange={(e) => set('schoolMentorName', e.target.value)} /></div>
            <div><label className="label">Pembimbing Industri</label><input className="input" value={form.industryMentorName || ''} onChange={(e) => set('industryMentorName', e.target.value)} /></div>
            <div><label className="label">Perusahaan / Industri</label><input className="input" value={form.industryName || ''} onChange={(e) => set('industryName', e.target.value)} /></div>
            <div><label className="label">Periode PKL</label><input className="input" value={form.pklPeriod || ''} onChange={(e) => set('pklPeriod', e.target.value)} /></div>
          </>}
          {tab === 'competencies' && <>
            <div><label className="label">Kode</label><input className="input" value={form.code || ''} onChange={(e) => set('code', e.target.value)} placeholder="JW-F" /></div>
            <div><label className="label">Nama</label><input className="input" value={form.name || ''} onChange={(e) => set('name', e.target.value)} /></div>
            <div><label className="label">Jalur</label><select className="input" value={form.track || track} onChange={(e) => set('track', e.target.value)}><option value="junior_web">Junior Web Programmer</option><option value="junior_programmer">Junior Programmer</option></select></div>
            <div><label className="label">Deskripsi</label><input className="input" value={form.description || ''} onChange={(e) => set('description', e.target.value)} /></div>
          </>}
          <div className="sm:col-span-2 flex justify-end gap-2"><button className="btn-ghost border border-slate-300" onClick={() => setShowForm(false)}>Batal</button><button className="btn-primary" disabled={create.isPending} onClick={() => create.mutate()}>Simpan</button></div>
        </div>
      )}
      {tab === 'competencies' && <div className="flex gap-2"><button className={`btn ${track === 'junior_web' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTrack('junior_web')}>Junior Web Programmer</button><button className={`btn ${track === 'junior_programmer' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTrack('junior_programmer')}>Junior Programmer</button></div>}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600"><tr>
            <th className="text-left px-4 py-3">{tab === 'questions' ? 'Pertanyaan' : tab === 'projects' ? 'Proyek' : tab === 'mentors' ? 'Pembimbing' : 'Kompetensi'}</th>
            <th className="text-left px-4 py-3">Detail</th><th className="px-4 py-3 text-right">Aksi</th>
          </tr></thead>
          <tbody>
            {current.isLoading && <tr><td colSpan={3} className="px-4 py-8 text-center text-slate-400">Memuat...</td></tr>}
            {!current.isLoading && !current.data?.length && <tr><td colSpan={3} className="px-4 py-8 text-center text-slate-400">Belum ada data.</td></tr>}
            {current.data?.map((row: any) => (
              <tr key={row.id} className="border-t border-slate-100">
                <td className="px-4 py-3 font-medium">{row.name || row.question || row.title || row.school_mentor_name || '-'}</td>
                <td className="px-4 py-3 text-slate-500 text-xs">{row.code || row.competency_area || row.level || row.industry_name || row.description || ''}</td>
                <td className="px-4 py-3 text-right"><button className="btn-ghost text-red-600 p-1.5" title="Hapus" onClick={() => { if (confirm('Hapus data ini?')) remove.mutate(row.id); }}><Trash2 className="w-4 h-4" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
