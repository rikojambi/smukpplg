import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, AlertCircle } from 'lucide-react';
import { useAuth } from '../../stores/auth';

export default function SetupPage() {
  const [form, setForm] = useState({ fullName: '', username: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const setup = useAuth((s) => s.setup);
  const navigate = useNavigate();

  function set(k: string, v: string) { setForm((f) => ({ ...f, [k]: v })); }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (form.password.length < 8) return setError('Password minimal 8 karakter');
    if (form.password !== form.confirm) return setError('Konfirmasi password tidak sama');
    setLoading(true);
    try {
      await setup({ fullName: form.fullName, username: form.username, email: form.email || undefined, password: form.password });
      navigate('/login', { replace: true });
    } catch (err: any) { setError(err.message || 'Gagal membuat admin'); }
    finally { setLoading(false); }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-navy-900 via-navy-800 to-navy-700 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-xl p-8">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-navy-800 text-teal-400 mb-4"><Shield className="w-7 h-7" /></div>
          <h1 className="text-2xl font-bold text-navy-800">Setup Awal SIMUK-PPLG</h1>
          <p className="text-sm text-slate-500 mt-1">Buat akun Administrator pertama. Password tidak disimpan hardcoded.</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          {error && <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"><AlertCircle className="w-4 h-4" />{error}</div>}
          <div><label className="label">Nama Lengkap</label><input className="input" value={form.fullName} onChange={(e) => set('fullName', e.target.value)} required /></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className="label">Username</label><input className="input" value={form.username} onChange={(e) => set('username', e.target.value)} required /></div>
            <div><label className="label">Email (opsional)</label><input className="input" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className="label">Password</label><input className="input" type="password" value={form.password} onChange={(e) => set('password', e.target.value)} required minLength={8} /></div>
            <div><label className="label">Konfirmasi Password</label><input className="input" type="password" value={form.confirm} onChange={(e) => set('confirm', e.target.value)} required /></div>
          </div>
          <button className="btn-primary w-full py-2.5" disabled={loading}>{loading ? 'Membuat...' : 'Buat Admin & Lanjut Login'}</button>
        </form>
      </div>
    </div>
  );
}
