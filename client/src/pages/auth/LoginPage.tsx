import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, AlertCircle } from 'lucide-react';
import { useAuth } from '../../stores/auth';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const login = useAuth((s) => s.login);
  const navigate = useNavigate();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      await login(username, password);
      const user = useAuth.getState().user;
      navigate(`/${user?.role || 'login'}`, { replace: true });
    } catch (err: any) {
      setError(err.message || 'Login gagal');
    } finally { setLoading(false); }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-navy-900 via-navy-800 to-navy-700 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-8">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-navy-800 text-teal-400 mb-4"><Shield className="w-7 h-7" /></div>
          <h1 className="text-2xl font-bold text-navy-800">SIMUK-PPLG</h1>
          <p className="text-sm text-slate-500 mt-1">Sistem Manajemen Uji Kompetensi PPLG</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          {error && <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2"><AlertCircle className="w-4 h-4" />{error}</div>}
          <div><label className="label">Username</label><input className="input" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required /></div>
          <div><label className="label">Password</label><input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></div>
          <button className="btn-primary w-full py-2.5" disabled={loading}>{loading ? 'Masuk...' : 'Masuk'}</button>
        </form>
        <p className="text-xs text-slate-400 text-center mt-6">Akses lokal jaringan sekolah. Hubungi admin jika lupa akun.</p>
      </div>
    </div>
  );
}
