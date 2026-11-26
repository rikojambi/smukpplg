import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { get, post, del } from '../../lib/api';
import { Plus, Trash2, Pencil, Layers } from 'lucide-react';

type Indicator = { name: string; weight: number; score1Desc?: string; score2Desc?: string; score3Desc?: string; score4Desc?: string };
type Criterion = { name: string; code?: string; weight: number; isCritical?: boolean; minScore?: number; indicators: Indicator[] };

const blankCriterion = (): Criterion => ({ name: '', weight: 0, indicators: [{ name: '', weight: 0 }] });

export default function RubricsPage() {
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ['rubrics'], queryFn: () => get<any[]>('/api/rubrics') });
  const types = useQuery({ queryKey: ['exam-types'], queryFn: () => get<any[]>('/api/exams/types') });
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<any>({ name: '', examinationTypeId: '', criteria: [blankCriterion()] });
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!selected) return;
    get<any>(`/api/rubrics/${selected}`).then((r) => {
      setDetail(r);
      setForm({
        name: r.name, description: r.description || '', examinationTypeId: r.examination_type_id || '',
        criteria: (r.criteria || []).map((c: any) => ({
          name: c.name, code: c.code || '', weight: Number(c.weight), isCritical: !!c.is_critical, minScore: c.min_score || 1,
          indicators: (c.indicators || []).map((i: any) => ({ name: i.name, weight: Number(i.weight), score1Desc: i.score1_desc || '', score2Desc: i.score2_desc || '', score3Desc: i.score3_desc || '', score4Desc: i.score4_desc || '' })),
        })),
      });
    }).catch((e) => setErr(e.message));
  }, [selected]);

  const totalWeight = (form.criteria || []).reduce((s: number, c: Criterion) => s + Number(c.weight || 0), 0);
  const save = useMutation({
    mutationFn: () => post('/api/rubrics', {
      name: form.name, description: form.description || null,
      examinationTypeId: form.examinationTypeId || null,
      criteria: form.criteria.map((c: Criterion) => ({
        name: c.name, code: c.code || null, weight: Number(c.weight), isCritical: !!c.isCritical, minScore: Number(c.minScore || 1),
        indicators: c.indicators.map((i) => ({ name: i.name, weight: Number(i.weight), score1Desc: i.score1Desc || null, score2Desc: i.score2Desc || null, score3Desc: i.score3Desc || null, score4Desc: i.score4Desc || null })),
      })),
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['rubrics'] }); setEditing(false); setSelected(null); setDetail(null); setErr(''); setMsg('Rubrik berhasil disimpan.'); },
    onError: (e: any) => setErr(e.message),
  });
  const remove = useMutation({ mutationFn: (id: string) => del(`/api/rubrics/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ['rubrics'] }) });

  const patchCriterion = (i: number, patch: Partial<Criterion>) => setForm((f: any) => ({ ...f, criteria: f.criteria.map((c: Criterion, idx: number) => idx === i ? { ...c, ...patch } : c) }));
  const patchIndicator = (ci: number, ii: number, patch: Partial<Indicator>) => setForm((f: any) => ({
    ...f, criteria: f.criteria.map((c: Criterion, idx: number) => idx === ci ? { ...c, indicators: c.indicators.map((ind, j) => j === ii ? { ...ind, ...patch } : ind) } : c),
  }));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div><h1 className="text-2xl font-bold text-navy-800">Rubrik Penilaian</h1><p className="text-sm text-slate-500">Kriteria dan indikator berbasis skala 1–4. Total bobot kriteria wajib 100%.</p></div>
        <button className="btn-teal" onClick={() => { setEditing(true); setSelected(null); setDetail(null); setErr(''); setForm({ name: '', description: '', examinationTypeId: '', criteria: [blankCriterion()] }); }}><Plus className="w-4 h-4" /> Rubrik Baru</button>
      </div>
      {err && <div className="text-sm text-red-600 bg-red-50 border border-red-200 px-3 py-2 rounded-lg">{err}</div>}
      {msg && <div className="text-sm text-green-700 bg-green-50 border border-green-200 px-3 py-2 rounded-lg">{msg}</div>}

      {editing ? (
        <div className="space-y-4">
          <div className="card p-5 grid sm:grid-cols-3 gap-3">
            <div><label className="label">Nama Rubrik</label><input className="input" value={form.name} onChange={(e) => setForm((f: any) => ({ ...f, name: e.target.value }))} /></div>
            <div><label className="label">Jenis Ujian</label><select className="input" value={form.examinationTypeId} onChange={(e) => setForm((f: any) => ({ ...f, examinationTypeId: e.target.value }))}><option value="">-- Umum --</option>{types.data?.map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
            <div><label className="label">Deskripsi</label><input className="input" value={form.description || ''} onChange={(e) => setForm((f: any) => ({ ...f, description: e.target.value }))} /></div>
          </div>
          <div className="flex items-center justify-between px-1">
            <div className="text-sm font-medium">Total Bobot Kriteria: <span className={Math.abs(totalWeight - 100) < 0.01 ? 'text-green-600' : 'text-red-600'}>{totalWeight}%</span></div>
            <button className="btn-ghost border border-slate-300" onClick={() => setForm((f: any) => ({ ...f, criteria: [...f.criteria, blankCriterion()] }))}><Plus className="w-4 h-4" /> Tambah Kriteria</button>
          </div>
          {form.criteria.map((c: Criterion, ci: number) => {
            const indTotal = c.indicators.reduce((s, i) => s + Number(i.weight || 0), 0);
            return (
              <div key={ci} className="card p-5 space-y-3">
                <div className="grid sm:grid-cols-5 gap-3">
                  <div className="sm:col-span-2"><label className="label">Nama Kriteria</label><input className="input" value={c.name} onChange={(e) => patchCriterion(ci, { name: e.target.value })} /></div>
                  <div><label className="label">Kode Kompetensi</label><input className="input" value={c.code || ''} onChange={(e) => patchCriterion(ci, { code: e.target.value })} placeholder="JW-D" /></div>
                  <div><label className="label">Bobot (%)</label><input className="input" type="number" step="0.01" value={c.weight} onChange={(e) => patchCriterion(ci, { weight: Number(e.target.value) })} /></div>
                  <div className="flex items-end gap-2"><label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={!!c.isCritical} onChange={(e) => patchCriterion(ci, { isCritical: e.target.checked })} /> Kritis</label><button className="btn-ghost text-red-600 p-1.5" onClick={() => setForm((f: any) => ({ ...f, criteria: f.criteria.filter((_: any, i: number) => i !== ci) }))}><Trash2 className="w-4 h-4" /></button></div>
                </div>
                {c.isCritical && <div className="text-xs text-amber-700">Nilai minimum kriteria kritis: <input className="input inline-block w-16 py-0.5" type="number" min={1} max={4} value={c.minScore || 1} onChange={(e) => patchCriterion(ci, { minScore: Number(e.target.value) })} /></div>}
                <div className="flex items-center justify-between"><div className={`text-xs ${Math.abs(indTotal - c.weight) < 0.01 ? 'text-green-600' : 'text-red-600'}`}>Total bobot indikator: {indTotal}% (harus {c.weight}%)</div>
                  <button className="text-xs text-teal-700 hover:underline" onClick={() => setForm((f: any) => ({ ...f, criteria: f.criteria.map((x: Criterion, i: number) => i === ci ? { ...x, indicators: [...x.indicators, { name: '', weight: 0 }] } : x) }))}>+ Indikator</button>
                </div>
                {c.indicators.map((ind, ii) => (
                  <div key={ii} className="grid sm:grid-cols-6 gap-2 border-t border-slate-100 pt-2 items-start">
                    <div className="sm:col-span-2"><input className="input text-xs" placeholder="Nama indikator" value={ind.name} onChange={(e) => patchIndicator(ci, ii, { name: e.target.value })} /></div>
                    <div><input className="input text-xs" type="number" step="0.01" placeholder="Bobot" value={ind.weight} onChange={(e) => patchIndicator(ci, ii, { weight: Number(e.target.value) })} /></div>
                    {[1, 2, 3, 4].map((n) => <div key={n}><input className="input text-xs" placeholder={`Deskripsi skor ${n}`} value={(ind as any)[`score${n}Desc`] || ''} onChange={(e) => patchIndicator(ci, ii, { [`score${n}Desc`]: e.target.value } as any)} /></div>)}
                    <button className="btn-ghost text-red-600 p-1" onClick={() => setForm((f: any) => ({ ...f, criteria: f.criteria.map((x: Criterion, i: number) => i === ci ? { ...x, indicators: x.indicators.filter((_, j) => j !== ii) } : x) }))}><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                ))}
              </div>
            );
          })}
          <div className="flex justify-end gap-2"><button className="btn-ghost border border-slate-300" onClick={() => setEditing(false)}>Batal</button><button className="btn-primary" disabled={save.isPending || Math.abs(totalWeight - 100) > 0.01} onClick={() => save.mutate()}><Layers className="w-4 h-4" /> Simpan Rubrik</button></div>
        </div>
      ) : (
        <div className="grid lg:grid-cols-3 gap-4">
          <div className="card overflow-x-auto lg:col-span-2">
            <table className="w-full text-sm"><thead className="bg-slate-50 text-slate-600"><tr><th className="text-left px-4 py-3">Nama</th><th className="text-left px-4 py-3">Jenis Ujian</th><th className="text-left px-4 py-3">Total Bobot</th><th className="px-4 py-3 text-right">Aksi</th></tr></thead>
              <tbody>
                {isLoading && <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">Memuat...</td></tr>}
                {data.map((r: any) => (
                  <tr key={r.id} className={`border-t border-slate-100 ${selected === r.id ? 'bg-teal-50/50' : ''}`}>
                    <td className="px-4 py-3 font-medium">{r.name}</td><td className="px-4 py-3">{r.examination_type_id || 'Umum'}</td><td className="px-4 py-3">{r.total_weight}%</td>
                    <td className="px-4 py-3 text-right space-x-1">
                      <button className="btn-ghost p-1.5" title="Lihat detail" onClick={() => setSelected(r.id)}><Pencil className="w-4 h-4" /></button>
                      <button className="btn-ghost text-red-600 p-1.5" title="Hapus" onClick={() => { if (confirm('Hapus rubrik ini?')) remove.mutate(r.id); }}><Trash2 className="w-4 h-4" /></button>
                    </td>
                  </tr>
                ))}
                {!isLoading && !data.length && <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">Belum ada rubrik. Jalankan <code>npm run seed</code>.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="card p-5">
            <h2 className="font-semibold text-navy-800 mb-3">Struktur Rubrik</h2>
            {!detail ? <p className="text-sm text-slate-400">Pilih rubrik untuk melihat kriteria dan indikatornya.</p> : (
              <div className="space-y-3 text-sm">
                <div className="font-medium">{detail.name}</div>
                {(detail.criteria || []).map((c: any) => (
                  <div key={c.id} className="border-l-2 border-teal-500 pl-3">
                    <div className="font-medium">{c.name} <span className="text-xs text-slate-400">({c.weight}%)</span>{c.is_critical ? <span className="badge bg-red-100 text-red-700 ml-2">Kritis</span> : null}</div>
                    <ul className="text-xs text-slate-500 mt-1 space-y-0.5">{(c.indicators || []).map((i: any) => <li key={i.id}>• {i.name} ({Number(i.weight).toFixed(2)}%)</li>)}</ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
