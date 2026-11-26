import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { get, post, patch, put } from '../../lib/api';
import { KeyRound, ShieldCheck, ShieldOff } from 'lucide-react';

export default function UsersPage() {
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ['users'], queryFn: () => get<any[]>('/api/users') });
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const toggle = useMutation({
    mutationFn: ({ id, isActive }: any) => patch(`/api/users/${id}/status`, { isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  });
  const reset = useMutation({
    mutationFn: () => post(`/api/users/${resetFor}/reset-password`, { password: newPassword }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['users'] }); setResetFor(null); setNewPassword(''); setErr(''); setMsg('Password berhasil direset. Pengguna harus mengganti password saat login berikutnya.'); },
    onError: (e: any) => setErr(e.message),
  });
  const edit = useMutation({
    mutationFn: ({ id, ...body }: any) => put(`/api/users/${id}`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  });

  return (
    <div className="space-y-4">
      <div><h1 className="text-2xl font-bold text-navy-800">Pengguna & Hak Akses</h1><p className="text-sm text-slate-500">Kelola akun admin, penguji, dan siswa. Perubahan dicatat di audit log.</p></div>
      {msg && <div className="text-sm text-green-700 bg-green-50 border border-green-200 px-3 py-2 rounded-lg">{msg}</div>}
      {err && <div className="text-sm text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-lg">{err}</div>}
      {resetFor && <div className="card p-5 flex flex-wrap gap-3 items-end">
        <div className="flex-1 min-w-[220px]"><label className="label">Password Baru (minimal 8 karakter)</label><input className="input" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></div>
        <button className="btn-primary" disabled={reset.isPending} onClick={() => reset.mutate()}><KeyRound className="w-4 h-4" /> Simpan Password</button>
        <button className="btn-ghost border border-slate-300" onClick={() => setResetFor(null)}>Batal</button>
      </div>}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm"><thead className="bg-slate-50 text-slate-600"><tr><th className="text-left px-4 py-3">Username</th><th className="text-left px-4 py-3">Nama</th><th className="text-left px-4 py-3">Peran</th><th className="text-left px-4 py-3">Status</th><th className="text-left px-4 py-3">Login Terakhir</th><th className="px-4 py-3 text-right">Aksi</th></tr></thead>
          <tbody>
            {isLoading && <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Memuat...</td></tr>}
            {data.map((u: any) => (
              <tr key={u.id} className="border-t border-slate-100">
                <td className="px-4 py-3 font-medium">@{u.username}</td>
                <td className="px-4 py-3">{u.full_name}<span className="block text-xs text-slate-400">{u.email || '-'}</span></td>
                <td className="px-4 py-3 capitalize">{u.role}</td>
                <td className="px-4 py-3"><span className={`badge ${u.is_active ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>{u.is_active ? 'Aktif' : 'Nonaktif'}</span></td>
                <td className="px-4 py-3 text-xs text-slate-500">{u.last_login_at || '-'}</td>
                <td className="px-4 py-3 text-right space-x-1">
                  <button className="btn-ghost p-1.5" title={u.is_active ? 'Nonaktifkan' : 'Aktifkan'} onClick={() => toggle.mutate({ id: u.id, isActive: !u.is_active })}>{u.is_active ? <ShieldOff className="w-4 h-4 text-amber-600" /> : <ShieldCheck className="w-4 h-4 text-green-600" />}</button>
                  <button className="btn-ghost p-1.5" title="Reset password" onClick={() => { setResetFor(u.id); setNewPassword(''); }}><KeyRound className="w-4 h-4 text-blue-600" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-400">Catatan: menonaktifkan akun langsung mencabut semua sesi aktif pengguna tersebut.</p>
    </div>
  );
}
