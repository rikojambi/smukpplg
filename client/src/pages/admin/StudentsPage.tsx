import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { get, post, del } from '../../lib/api';
import { Plus, Trash2, Upload, Download, KeyRound, QrCode, Search } from 'lucide-react';
import QrImage, { checkInUrl } from '../../components/QrImage';

export default function StudentsPage() {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const { data = [], isLoading } = useQuery({ queryKey: ['students', q], queryFn: () => get<any[]>(`/api/students?q=${encodeURIComponent(q)}`) });
  const [form, setForm] = useState({ nis: '', nisn: '', fullName: '', className: '', concentration: 'PPLG', phone: '' });
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [resetFor, setResetFor] = useState<any>(null);
  const [password, setPassword] = useState('');
  const [qrFor, setQrFor] = useState<any>(null);
  const [file, setFile] = useState<File | null>(null);
  const [createUsers, setCreateUsers] = useState(false);

  const create = useMutation({
    mutationFn: () => post('/api/students', form),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['students'] }); setShow(false); setForm({ nis: '', nisn: '', fullName: '', className: '', concentration: 'PPLG', phone: '' }); setErr(''); },
    onError: (e: any) => setErr(e.message),
  });
  const remove = useMutation({ mutationFn: (id: string) => del(`/api/students/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ['students'] }) });
  const createUser = useMutation({
    mutationFn: () => post(`/api/students/${resetFor.id}/create-user`, { password }),
    onSuccess: () => { setResetFor(null); setPassword(''); setMsg('Akun siswa dibuat. Username = NIS.'); qc.invalidateQueries({ queryKey: ['users'] }); },
    onError: (e: any) => setErr(e.message),
  });
  const importMut = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Pilih file Excel terlebih dahulu');
      const fd = new FormData(); fd.append('file', file); fd.append('createUsers', createUsers ? '1' : '0');
      const res = await fetch('/api/students/import', { method: 'POST', body: fd, credentials: 'include' });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Gagal mengimpor');
      return j.data;
    },
    onSuccess: (r: any) => { qc.invalidateQueries({ queryKey: ['students'] }); setMsg(`Import selesai: ${r.inserted} siswa ditambahkan${r.errors?.length ? `, ${r.errors.length} baris dilewati` : ''}.`); setFile(null); },
    onError: (e: any) => setErr(e.message),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div><h1 className="text-2xl font-bold text-navy-800">Data Siswa</h1><p className="text-sm text-slate-500">Kelola siswa, akun login, kartu QR, dan impor Excel.</p></div>
        <div className="flex gap-2 flex-wrap">
          <a className="btn-ghost border border-slate-300" href="/api/students/template"><Download className="w-4 h-4" /> Template</a>
          <a className="btn-ghost border border-slate-300" href="/api/reports/students"><Download className="w-4 h-4" /> Ekspor</a>
          <button className="btn-teal" onClick={() => setShow(!show)}><Plus className="w-4 h-4" /> Tambah Siswa</button>
        </div>
      </div>
      {err && <div className="text-sm text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-lg">{err}</div>}
      {msg && <div className="text-sm text-green-700 bg-green-50 border border-green-200 px-3 py-2 rounded-lg">{msg}</div>}

      <div className="card p-4 grid sm:grid-cols-4 gap-3 items-end">
        <div className="sm:col-span-2"><label className="label">Cari siswa</label><div className="relative"><Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" /><input className="input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nama / NIS / NISN" /></div></div>
        <div className="sm:col-span-2 flex gap-2 items-end">
          <div className="flex-1"><label className="label">Impor Excel (.xlsx)</label><input className="input" type="file" accept=".xlsx" onChange={(e) => setFile(e.target.files?.[0] || null)} /></div>
          <label className="flex items-center gap-1 text-xs pb-2"><input type="checkbox" checked={createUsers} onChange={(e) => setCreateUsers(e.target.checked)} /> Buat akun</label>
          <button className="btn-primary" disabled={importMut.isPending || !file} onClick={() => importMut.mutate()}><Upload className="w-4 h-4" /> Impor</button>
        </div>
      </div>

      {show && <div className="card p-5 grid sm:grid-cols-3 gap-3">
        {Object.keys(form).map((k) => (
          <div key={k}><label className="label">{({ nis: 'NIS', nisn: 'NISN', fullName: 'Nama Lengkap', className: 'Kelas', concentration: 'Konsentrasi', phone: 'Telepon' } as any)[k]}</label>
            <input className="input" value={(form as any)[k]} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} /></div>
        ))}
        <div className="sm:col-span-3 flex justify-end gap-2"><button className="btn-ghost border border-slate-300" onClick={() => setShow(false)}>Batal</button><button className="btn-primary" disabled={create.isPending} onClick={() => create.mutate()}>Simpan</button></div>
      </div>}

      {resetFor && <div className="card p-5 flex flex-wrap gap-3 items-end">
        <div className="flex-1 min-w-[220px]"><label className="label">Password untuk {resetFor.full_name} (username: {resetFor.nis})</label><input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <button className="btn-primary" onClick={() => createUser.mutate()}><KeyRound className="w-4 h-4" /> Buat Akun</button>
        <button className="btn-ghost border border-slate-300" onClick={() => setResetFor(null)}>Batal</button>
      </div>}

      {qrFor && <div className="card p-5">
        <h2 className="font-semibold text-navy-800 mb-3">Kartu Peserta — {qrFor.student.full_name}</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="border border-slate-200 rounded-lg p-4 text-sm space-y-1">
            <div className="font-bold text-lg">{qrFor.student.full_name}</div>
            <div>NIS: {qrFor.student.nis} · Kelas: {qrFor.student.class_name}</div>
            <div className="text-xs text-slate-500 mt-3">Tunjukkan kartu ini ke penguji saat check-in.</div>
          </div>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {qrFor.assignments.length === 0 ? <p className="text-sm text-slate-400">Belum ada penugasan.</p> : qrFor.assignments.map((a: any) => (
              <div key={a.assignment_id} className="border border-slate-200 rounded p-2 text-xs flex justify-between gap-2">
                <div><div className="font-medium">{a.session_name}</div><div className="text-slate-500">{a.type_name} · {a.exam_date || '-'}</div><code className="text-[10px] break-all">{a.qr_token || 'belum ada token'}</code></div>
                {a.qr_token ? <QrImage value={checkInUrl(a.qr_token)} size={72} /> : <button className="btn-ghost border border-slate-300 text-xs py-1" onClick={() => window.open(`/checkin/${a.assignment_id}`, '_blank')}><QrCode className="w-3.5 h-3.5" /> QR</button>}
              </div>
            ))}
          </div>
        </div>
        <div className="mt-3"><button className="btn-ghost border border-slate-300" onClick={() => window.print()}><Download className="w-4 h-4" /> Cetak Kartu</button></div>
      </div>}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm"><thead className="bg-slate-50 text-slate-600"><tr><th className="text-left px-4 py-3">NIS</th><th className="text-left px-4 py-3">Nama</th><th className="text-left px-4 py-3">Kelas</th><th className="text-left px-4 py-3">Telepon</th><th className="px-4 py-3 text-right">Aksi</th></tr></thead>
          <tbody>
            {isLoading && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Memuat...</td></tr>}
            {data.map((s: any) => (
              <tr key={s.id} className="border-t border-slate-100">
                <td className="px-4 py-3 font-medium">{s.nis}</td><td className="px-4 py-3">{s.full_name}</td><td className="px-4 py-3">{s.class_name}</td><td className="px-4 py-3 text-slate-500">{s.phone || '-'}</td>
                <td className="px-4 py-3 text-right space-x-1">
                  <button className="btn-ghost p-1.5" title="Buat akun" onClick={() => { setResetFor(s); setPassword(''); }}><KeyRound className="w-4 h-4" /></button>
                  <button className="btn-ghost p-1.5" title="Kartu QR" onClick={async () => setQrFor(await get(`/api/students/${s.id}/qr`))}><QrCode className="w-4 h-4" /></button>
                  <button className="btn-ghost text-red-600 p-1.5" title="Arsipkan" onClick={() => { if (confirm('Arsipkan siswa ini?')) remove.mutate(s.id); }}><Trash2 className="w-4 h-4" /></button>
                </td>
              </tr>
            ))}
            {!isLoading && !data.length && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Belum ada siswa.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
