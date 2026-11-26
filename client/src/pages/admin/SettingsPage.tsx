import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { get, put } from '../../lib/api';
import { Save, Settings as SettingsIcon } from 'lucide-react';

export default function SettingsPage() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['settings'], queryFn: () => get<any>('/api/settings') });
  const [school, setSchool] = useState<any>({ name: '', address: '', principal: '', signature_name: '' });
  const [assessment, setAssessment] = useState<any>({ passScore: 75, scale: 4 });
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!data) return;
    setSchool({ name: '', address: '', principal: '', signature_name: '', ...(data.school || {}) });
    setAssessment({ passScore: 75, scale: 4, ...(data.assessment || {}) });
  }, [data]);

  const save = useMutation({
    mutationFn: async () => {
      await put('/api/settings/school', { value: school });
      await put('/api/settings/assessment', { value: assessment });
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['settings'] }); setMsg('Pengaturan tersimpan.'); },
    onError: (e: any) => setMsg(`Gagal: ${e.message}`),
  });

  return (
    <div className="space-y-4 max-w-3xl">
      <div><h1 className="text-2xl font-bold text-navy-800">Pengaturan Sistem</h1><p className="text-sm text-slate-500">Identitas sekolah, KKM, skala penilaian, dan tahapan ujian.</p></div>
      {msg && <div className="text-sm px-3 py-2 rounded-lg bg-blue-50 text-blue-700 border border-blue-200">{msg}</div>}
      <div className="card p-5 space-y-3">
        <h2 className="font-semibold text-navy-800 flex items-center gap-2"><SettingsIcon className="w-4 h-4" /> Identitas Sekolah</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <div><label className="label">Nama Sekolah</label><input className="input" value={school.name || ''} onChange={(e) => setSchool((s: any) => ({ ...s, name: e.target.value }))} /></div>
          <div><label className="label">Alamat</label><input className="input" value={school.address || ''} onChange={(e) => setSchool((s: any) => ({ ...s, address: e.target.value }))} /></div>
          <div><label className="label">Kepala Sekolah</label><input className="input" value={school.principal || ''} onChange={(e) => setSchool((s: any) => ({ ...s, principal: e.target.value }))} /></div>
          <div><label className="label">Nama Penandatangan</label><input className="input" value={school.signature_name || ''} onChange={(e) => setSchool((s: any) => ({ ...s, signature_name: e.target.value }))} /></div>
        </div>
      </div>
      <div className="card p-5 space-y-3">
        <h2 className="font-semibold text-navy-800">Penilaian</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <div><label className="label">KKM / Nilai Lulus</label><input className="input" type="number" min={0} max={100} value={assessment.passScore} onChange={(e) => setAssessment((a: any) => ({ ...a, passScore: Number(e.target.value) }))} /></div>
          <div><label className="label">Skala Penilaian</label><input className="input" type="number" min={1} max={4} value={assessment.scale} disabled /></div>
        </div>
        <div><label className="label">Label Nilai (pisahkan dengan koma)</label><input className="input" value={(assessment.scoreLabels || []).join(', ')} onChange={(e) => setAssessment((a: any) => ({ ...a, scoreLabels: e.target.value.split(',').map((x) => x.trim()) }))} /></div>
      </div>
      <div className="card p-5">
        <h2 className="font-semibold text-navy-800 mb-2">Tahapan Ujian (dari seed)</h2>
        <pre className="text-xs bg-slate-50 p-3 rounded-lg overflow-x-auto">{JSON.stringify(data?.examStages || [], null, 2)}</pre>
      </div>
      <button className="btn-primary" disabled={save.isPending} onClick={() => save.mutate()}><Save className="w-4 h-4" /> Simpan Pengaturan</button>
    </div>
  );
}
