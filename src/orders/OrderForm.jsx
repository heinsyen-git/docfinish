import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, CheckCircle2, Circle, CalendarDays, FileText, Loader2, ChevronDown, ChevronUp } from 'lucide-react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import Combobox from '../Combobox';
import { DateOrText, todayISO, fmt } from '../ui/shared';
import { FIELD, STATUS, TAHAP, TIM, TIDAK_PERLU, PENANGGUNG, DIVISI, progres, tahapSelesai, terisi, bolehIsi } from './schema';

// Tanggal ATAU teks (untuk "Tgl INV / Kode Billing")
function CodeOrDate({ value, onChange, quick }) {
  const pick = useRef(null);
  return (
    <div>
      <div className="relative">
        <input value={value || ''} onChange={(e) => onChange(e.target.value)} placeholder="Kode billing atau pilih tanggal"
          className="inp h-[38px] pr-10" />
        <button type="button" title="Pilih tanggal" aria-label="Pilih tanggal"
          onClick={() => { try { pick.current?.showPicker(); } catch { pick.current?.click(); } }}
          className="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-blue-600"><CalendarDays className="h-4 w-4" /></button>
        <input ref={pick} type="date" tabIndex={-1} aria-hidden="true" className="absolute right-0 bottom-0 w-0 h-0 opacity-0"
          onChange={(e) => e.target.value && onChange(e.target.value)} />
      </div>
      {/^\d{4}-\d{2}-\d{2}$/.test(value || '') && <p className="mt-1 text-xs text-slate-500">Tanggal: {fmt(value)}</p>}
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {quick.map((q) => (
          <button key={q.label} type="button" onClick={() => onChange(q.value)} aria-pressed={value === q.value}
            className={`px-2 py-0.5 rounded-full text-xs font-medium border ${value === q.value ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-300 text-slate-600 hover:border-blue-400 hover:text-blue-700'}`}>
            {q.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function DokumenTerkait({ noOrder }) {
  const base = String(noOrder || '').split(/\s+-\s*|\s+&\s+|\s+/)[0].trim();
  const [rows, setRows] = useState(null);
  useEffect(() => {
    if (!base || base.length < 3) { setRows([]); return; }
    let batal = false;
    getDocs(query(collection(db, 'documents'), where('noOrder', '>=', base), where('noOrder', '<', `${base}`), limit(30)))
      .then((s) => { if (!batal) setRows(s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || ''))); })
      .catch(() => { if (!batal) setRows([]); });
    return () => { batal = true; };
  }, [base]);
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-sm font-semibold text-slate-800 flex items-center gap-1.5"><FileText className="h-4 w-4" /> Dokumen jadi terkait (Doc. Finish)</p>
      {rows === null && <p className="mt-2 text-sm text-slate-500 flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Mencari No. Order {base}…</p>}
      {rows?.length === 0 && <p className="mt-2 text-sm text-slate-500">Belum ada dokumen jadi dengan No. Order berawalan “{base || '-'}”.</p>}
      {rows?.length > 0 && (
        <ul className="mt-2 divide-y divide-slate-100 text-sm">
          {rows.map((d) => (
            <li key={d.id} className="py-1.5 flex flex-wrap gap-x-3">
              <span className="text-slate-500 w-20 shrink-0">{fmt(d.tanggal)}</span>
              <span className="font-medium text-slate-800">{d.namaDokumen || '-'}</span>
              <span className="text-slate-500">{d.namaTKA || d.namaPerusahaan}</span>
              <span className="text-slate-400 ml-auto">{d.noOrder}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function OrderForm({ open, initial, editing, onClose, onSave, opsi, pasanganTKA, divisi = 'semua' }) {
  const [o, setO] = useState(initial);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setO(initial); setErr(''); } }, [open, initial]);
  const set = (f) => (v) => setO((p) => ({ ...p, [f]: v }));
  const pr = useMemo(() => progres(o || {}), [o]);
  const [lihatLain, setLihatLain] = useState(false);
  useEffect(() => { if (open) setLihatLain(false); }, [open]);
  const tim = divisi === 'semua' ? null : divisi; // itas | acc
  const milikSaya = (t) => !tim || PENANGGUNG[t.tim] === tim;
  const tahapSaya = TAHAP.filter(milikSaya);
  const selesaiSaya = tahapSaya.filter((t) => tahapSelesai(o || {}, t)).length;
  const warnaTim = tim === 'acc' ? '#C55A11' : tim === 'itas' ? '#1F4E79' : null;
  if (!open || !o) return null;

  const submit = async (e) => {
    e.preventDefault();
    const kurang = ['tglOrder', 'perusahaan', 'noOrder'].filter((f) => !terisi(o[f]));
    if (kurang.length) { setErr(`Wajib diisi: ${kurang.map((f) => FIELD[f].l).join(', ')}.`); return; }
    let data = o;
    if (pr.selesai === pr.total && o.status !== 'Finish'
      && window.confirm('Semua tahap sudah terisi. Ubah status menjadi "Finish"?')) data = { ...o, status: 'Finish' };
    setBusy(true); setErr('');
    try { await onSave(data); } catch (ex) { setErr(ex.message || String(ex)); } finally { setBusy(false); }
  };

  const tampil = (f) => {
    const v = o[f];
    if (!terisi(v)) return <span className="text-slate-400 italic">belum diisi</span>;
    if (v === TIDAK_PERLU) return <span className="text-slate-500">{TIDAK_PERLU}</span>;
    return <span className="text-slate-800">{FIELD[f].kind === 'text' ? v : fmt(v)}</span>;
  };
  const input = (f, tahap) => {
    const k = FIELD[f];
    if (!bolehIsi(divisi, f)) {
      return <div className="h-[38px] px-3 flex items-center rounded-lg border border-dashed border-slate-300 bg-white/60 text-sm">{tampil(f)}</div>;
    }
    const quick = [{ label: 'Hari ini', value: todayISO() }, ...(tahap.opsional ? [{ label: TIDAK_PERLU, value: TIDAK_PERLU }] : [])];
    if (k.kind === 'date') return <DateOrText value={o[f]} onChange={set(f)} quick={quick} />;
    if (k.kind === 'code') return <CodeOrDate value={o[f]} onChange={set(f)} quick={quick} />;
    if (f === 'noOrder') return <input className="inp" value={o.noOrder} onChange={(e) => set('noOrder')(e.target.value)} placeholder="Contoh: 85869" />;
    if (f === 'customer') {
      return <Combobox value={o.customer} onChange={set('customer')} options={opsi.customer} priority={pasanganTKA(o.perusahaan)} priorityLabel="perusahaan ini" placeholder="Nama TKA / customer" />;
    }
    return <Combobox value={o[f]} onChange={set(f)} options={opsi[f] || []} placeholder={f === 'perusahaan' ? 'Ketik untuk mencari, mis. HMMI' : ''} />;
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex items-start justify-center min-h-screen px-4 py-8">
        <div className="fixed inset-0 bg-slate-900/50" aria-hidden="true" />
        <form onSubmit={submit} className="relative bg-white rounded-xl shadow-xl w-full max-w-4xl">
          {warnaTim && <div className="h-1.5 rounded-t-xl" style={{ background: warnaTim }} />}
          <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-start gap-4">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">{editing ? `Order ${o.noOrder}` : 'Input order baru'}{tim && <span style={{ color: warnaTim }}> · Bagian {DIVISI[tim]}</span>}</h3>
              <p className="text-sm text-slate-500">Isi bertahap sesuai alur. Tahap boleh dilengkapi belakangan oleh tim yang bertugas.</p>
              {divisi !== 'semua' && (
                <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium px-2 py-1 rounded border bg-blue-50 border-blue-200 text-blue-800">
                  Bagian Anda: {selesaiSaya}/{tahapSaya.length} tahap terisi. Bagian tim lain disembunyikan.
                </p>
              )}
            </div>
            <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1" aria-label="Tutup"><X className="h-5 w-5" /></button>
          </div>

          {/* Alur tahapan */}
          <div className="px-6 pt-4">
            <div className="flex items-center justify-between text-sm mb-2">
              <span className="text-slate-700">Kemajuan <strong>{pr.selesai}/{pr.total}</strong> tahap
                {pr.next && <> · berikutnya: <strong>{pr.next.l}</strong> ({TIM[pr.next.tim].label})</>}</span>
              <span className="tabular-nums font-semibold text-slate-800">{pr.pct}%</span>
            </div>
            <ol className="grid grid-cols-11 gap-1" aria-label="Tahapan order">
              {TAHAP.map((t) => {
                const ok = tahapSelesai(o, t);
                return (
                  <li key={t.id} title={`${t.no}. ${t.l} — ${TIM[t.tim].label}`}
                    className={`h-2 rounded-full ${ok ? TIM[t.tim].bar : 'bg-slate-200'}`} />
                );
              })}
            </ol>
          </div>

          <div className="px-6 py-5 space-y-4">
            {tim === 'acc' && (
              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Data order (diisi ITAS Team)</p>
                <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 text-sm">
                  {['noOrder', 'tglOrder', 'perusahaan', 'customer', 'jenisProses', 'tempat', 'pic'].map((f) => (
                    <div key={f} className={f === 'perusahaan' ? 'col-span-2' : ''}>
                      <dt className="text-xs text-slate-500">{FIELD[f].l}</dt>
                      <dd className="font-medium">{tampil(f)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
            {TAHAP.filter((t) => milikSaya(t) || lihatLain).map((t) => {
              const ok = tahapSelesai(o, t);
              return (
                <section key={t.id} className={`rounded-lg border overflow-hidden ${bolehIsi(divisi, t.fields[0]) ? 'border-slate-200 bg-slate-50' : 'border-slate-200 bg-white opacity-80'}`}>
                  <div className="flex items-stretch">
                    <div className={`w-1.5 shrink-0 ${TIM[t.tim].bar}`} />
                    <div className="flex-1 p-4">
                      <div className="flex flex-wrap items-center gap-2 mb-3">
                        {ok ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : <Circle className="h-4 w-4 text-slate-300" />}
                        <h4 className="text-sm font-semibold text-slate-800">{t.no}. {t.l}</h4>
                        <span className={`text-[11px] px-2 py-0.5 rounded border ${TIM[t.tim].soft}`}>{TIM[t.tim].label}</span>
                        {t.opsional && bolehIsi(divisi, t.fields[0]) && <span className="text-[11px] text-slate-400">boleh “{TIDAK_PERLU}”</span>}
                        {!bolehIsi(divisi, t.fields[0]) && <span className="text-[11px] text-slate-500 ml-auto">Diisi oleh {DIVISI[PENANGGUNG[t.tim]]} · hanya lihat</span>}
                      </div>
                      <div className={`grid gap-3 ${t.fields.length >= 3 ? 'sm:grid-cols-3' : t.fields.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-2'}`}>
                        {t.fields.map((f) => (
                          <div key={f} className={f === 'perusahaan' && t.id === 'order' ? 'sm:col-span-1' : ''}>
                            <label className="block text-sm font-medium text-slate-700 mb-1">
                              {FIELD[f].l.replace(/^.*· /, '')}{['tglOrder', 'perusahaan', 'noOrder'].includes(f) && <span className="text-red-600"> *</span>}
                            </label>
                            {input(f, t)}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>
              );
            })}

            {tim && (
              <button type="button" onClick={() => setLihatLain((v) => !v)}
                className="w-full inline-flex justify-center items-center gap-1.5 py-2 text-sm text-slate-600 border border-dashed border-slate-300 rounded-lg hover:bg-slate-50">
                {lihatLain ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                {lihatLain ? 'Sembunyikan' : 'Lihat'} bagian {DIVISI[tim === 'acc' ? 'itas' : 'acc']} (hanya lihat)
              </button>
            )}

            <section className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
                <select className="inp" value={o.status} onChange={(e) => set('status')(e.target.value)}>
                  {STATUS.map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-1">Remark</label>
                <textarea className="inp min-h-[38px]" rows={2} value={o.remark} onChange={(e) => set('remark')(e.target.value)} placeholder="Catatan, kendala, atau dokumen yang ditunggu" />
              </div>
            </section>

            {editing && <DokumenTerkait noOrder={o.noOrder} />}
            {err && <p className="text-sm text-red-700">{err}</p>}
          </div>

          <div className="px-6 py-4 border-t border-slate-100 flex justify-end gap-3 sticky bottom-0 bg-white rounded-b-xl">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50">Batal</button>
            <button type="submit" disabled={busy} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50">
              {busy ? 'Menyimpan…' : editing ? 'Simpan perubahan' : 'Simpan order'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
