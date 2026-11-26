import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { get, post } from '../../lib/api';
import { Plus } from 'lucide-react';

export default function ExaminersPage() {
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ['examiners'], queryFn: () => get<any[]>('/api/examiners') });
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [form, setForm] = useState({ username: '', password: '', fullName: '', email: '', phone: '', examinerCode: '', institution: '', position: '', competency: '', examinerType: 'internal' });

  const create = useMutation({
    mutationFn: () => post('/api/examiners', form),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['examiners'] }); setShow(false); setErr(''); },
    onError: (e: any) => setErr(e.message),
  });

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div><h1 className="text-2xl font-bold text-navy-800">Data Penguji</h1><p className="text-sm text-slate-500">Kelola akun penguji internal/eksternal.</p></div>
        <button className="btn-primary" onClick={() => setShow(true)}><Plus className="w-4 h-4" />Tambah Penguji</button>
      </div>
      {show && <div className="card p-5">
        <h2 className="font-semibold mb-3">Tambah Penguji</h2>
        {err && <div className="text-sm text-red-600 mb-2">{err}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            ['fullName','Nama Lengkap'],['username','Username'],['password','Password'],['email','Email'],['phone','No HP'],
            ['examinerCode','Kode Penguji'],['institution','Instansi'],['position','Jabatan'],['competency','Kompetensi'],
          ].map(([k,l]) => <div key={k}><label className="label">{l}</label><input className="input" type={k==='password'?'password':'text'} value={(form as any)[k]} onChange={e=>set(k,e.target.value)} /></div>)}
          <div><label className="label">Jenis Penguji</label>
            <select className="input" value={form.examinerType} onChange={e=>set('examinerType',e.target.value)}>
              <option value="internal">Guru Internal</option><option value="external">Eksternal</option><option value="industry">Praktisi Industri</option><option value="pkl_mentor">Pembimbing PKL</option><option value="competency">Penguji Kompetensi</option>
            </select>
          </div>
        </div>
        <div className="mt-4 flex gap-2"><button className="btn-primary" onClick={()=>create.mutate()} disabled={create.isPending}>Simpan</button><button className="btn-ghost" onClick={()=>setShow(false)}>Batal</button></div>
      </div>}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm"><thead className="bg-slate-50 text-slate-600"><tr>
          <th className="text-left px-4 py-3">Nama</th><th className="text-left px-4 py-3">Username</th><th className="text-left px-4 py-3">Jenis</th><th className="text-left px-4 py-3">Instansi</th><th className="text-left px-4 py-3">Status</th>
        </tr></thead><tbody>
          {isLoading && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Memuat...</td></tr>}
          {!isLoading && !data.length && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Belum ada penguji.</td></tr>}
          {data.map((e: any) => <tr key={e.id} className="border-t"><td className="px-4 py-3 font-medium">{e.full_name}</td><td className="px-4 py-3">{e.username}</td><td className="px-4 py-3">{e.examiner_type}</td><td className="px-4 py-3">{e.institution || '-'}</td><td className="px-4 py-3"><span className={`badge ${e.is_active ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'}`}>{e.is_active ? 'Aktif' : 'Nonaktif'}</span></td></tr>)}
        </tbody></table>
      </div>
    </div>
  );
}
