import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { get, post } from '../../lib/api';
import { DatabaseBackup, RefreshCw } from 'lucide-react';

export default function BackupsPage() {
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ['backups'], queryFn: () => get<any[]>('/api/backup') });
  const [msg, setMsg] = useState('');
  const run = useMutation({
    mutationFn: () => post('/api/backup/run'),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['backups'] }); setMsg('Backup berhasil dibuat.'); },
    onError: (e: any) => setMsg(`Gagal: ${e.message}`),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div><h1 className="text-2xl font-bold text-navy-800">Backup & Pemulihan</h1><p className="text-sm text-slate-500">Cadangkan database SQLite tanpa menghentikan server (WAL online backup).</p></div>
        <button className="btn-teal" disabled={run.isPending} onClick={() => run.mutate()}><DatabaseBackup className="w-4 h-4" />{run.isPending ? 'Membuat...' : 'Buat Backup Sekarang'}</button>
      </div>
      {msg && <div className="text-sm px-3 py-2 rounded-lg bg-blue-50 text-blue-700 border border-blue-200">{msg}</div>}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm"><thead className="bg-slate-50 text-slate-600"><tr><th className="text-left px-4 py-3">Waktu</th><th className="text-left px-4 py-3">File</th><th className="text-left px-4 py-3">Ukuran</th><th className="text-left px-4 py-3">Status</th><th className="text-left px-4 py-3">Oleh</th></tr></thead>
          <tbody>
            {isLoading && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Memuat...</td></tr>}
            {data.map((b: any) => (
              <tr key={b.id} className="border-t border-slate-100">
                <td className="px-4 py-3">{b.created_at}</td>
                <td className="px-4 py-3 text-xs break-all">{b.file_path.split(/[\\/]/).pop()}</td>
                <td className="px-4 py-3">{b.file_size ? `${(b.file_size / 1024).toFixed(1)} KB` : '-'}</td>
                <td className="px-4 py-3"><span className={`badge ${b.status === 'success' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{b.status}</span></td>
                <td className="px-4 py-3">{b.created_by_name || 'Sistem'}</td>
              </tr>
            ))}
            {!isLoading && !data.length && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Belum ada backup.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="card p-5 text-sm text-slate-600 space-y-2">
        <div className="flex items-center gap-2 font-semibold text-navy-800"><RefreshCw className="w-4 h-4" /> Cara memulihkan</div>
        <p>Hentikan server dengan <code className="bg-slate-100 px-1 rounded">STOP_SERVER.bat</code>, salin file backup yang diinginkan ke <code className="bg-slate-100 px-1 rounded">server/data/simuk.db</code>, lalu jalankan <code className="bg-slate-100 px-1 rounded">START_SERVER.bat</code>. Lihat <strong>BACKUP_RESTORE.md</strong> untuk prosedur lengkap.</p>
      </div>
    </div>
  );
}
