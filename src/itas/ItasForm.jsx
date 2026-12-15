import React, { useEffect, useMemo, useState } from 'react';
import { X, Plus, ArrowUp, ArrowDown, Trash2, Lock, Copy } from 'lucide-react';
import Combobox from '../Combobox';
import { DateOrText, fmt, todayISO } from '../ui/shared';
import {
  UNGU, KUNING, STATUS_PROSES, WARNA, TEMPLATE, barisKosong, barisBayar, keadaan, ringkas, terisi, bolehUngu, bolehKuning,
} from './schema';

const TIDAK_PERLU = 'Tidak perlu';
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const okTeks = (v) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
  return m ? `*OK Proses ${+m[3]} ${BULAN[+m[2] - 1]} ${m[1]}` : (v || '');
};

function Lihat({ v, kind = 'text' }) {
  if (!terisi(v)) return <span className="text-slate-400 italic">belum diisi</span>;
  return <span className="text-slate-800">{kind === 'date' ? fmt(v) : v}</span>;
}
const Kotak = ({ children }) => (
  <div className="min-h-[38px] px-3 py-2 flex items-center rounded-lg border border-dashed border-slate-300 bg-white/70 text-sm">{children}</div>
);
const Label = ({ children, wajib }) => (
  <label className="block text-xs font-semibold text-slate-600 mb-1">{children}{wajib && <span className="text-red-600"> *</span>}</label>
);

export default function ItasForm({ open, initial, editing, onClose, onSave, opsi, peran, riwayat = [], onDelete }) {
  const [o, setO] = useState(initial);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [salin, setSalin] = useState('');
  useEffect(() => { if (open) { setO(initial); setErr(''); setSalin(''); } }, [open, initial]);
  const ungu = bolehUngu(peran);
  const kuning = bolehKuning(peran);
  const rk = useMemo(() => ringkas(o || {}), [o]);
  if (!open || !o) return null;

  const set = (k) => (v) => setO((p) => ({ ...p, [k]: v }));
  const setRow = (i, k) => (v) => setO((p) => ({ ...p, proses: p.proses.map((r, j) => (j === i ? { ...r, [k]: v } : r)) }));
  const setCv = (id) => (v) => setO((p) => ({ ...p, cv: { ...(p.cv || {}), [id]: v } }));
  const pindah = (i, d) => setO((p) => {
    const a = [...p.proses]; const j = i + d;
    if (j < 0 || j >= a.length) return p;
    [a[i], a[j]] = [a[j], a[i]]; return { ...p, proses: a };
  });
  const hapusBaris = (i) => {
    const r = o.proses[i];
    if ((terisi(r.jenis) || terisi(r.tglMasuk)) && !window.confirm(`Hapus baris "${r.jenis || 'tanpa nama'}"?`)) return;
    setO((p) => ({ ...p, proses: p.proses.filter((_, j) => j !== i) }));
  };
  const tambah = (rows) => setO((p) => ({ ...p, proses: [...p.proses, ...rows.map((r) => barisKosong(r))] }));
  const pakai = (val) => {
    if (!val) return;
    let rows = [];
    if (val.startsWith('t:')) rows = TEMPLATE[+val.slice(2)].rows;
    else {
      const src = riwayat.find((x) => x.id === val.slice(2));
      rows = (src?.proses || []).map(({ jenis, tempat, pic, warna, hasil }) => ({ jenis, tempat, pic, warna, hasil }));
    }
    if (o.proses.length && !window.confirm(`Tambahkan ${rows.length} baris ke bawah rincian yang sudah ada?`)) { setSalin(''); return; }
    tambah(rows); setSalin('');
  };

  const submit = async (e) => {
    e.preventDefault();
    if (ungu) {
      const kurang = [['tglOrder', 'Tanggal order'], ['perusahaan', 'Company name'], ['noOrder', 'No order']].filter(([k]) => !terisi(o[k]));
      if (kurang.length) { setErr(`Wajib diisi: ${kurang.map(([, l]) => l).join(', ')}.`); return; }
    }
    setBusy(true); setErr('');
    try { await onSave(o); } catch (ex) { setErr(ex.message || String(ex)); } finally { setBusy(false); }
  };

  const qTgl = [{ label: 'Hari ini', value: todayISO() }];
  const qOpsi = [...qTgl, { label: TIDAK_PERLU, value: TIDAK_PERLU }];
  const tUngu = (k, l, kind, el) => (
    <div><Label wajib={['tglOrder', 'perusahaan', 'noOrder'].includes(k)}>{l}</Label>{ungu ? el : <Kotak><Lihat v={k === 'okProses' ? okTeks(o[k]) : o[k]} kind={k === 'okProses' ? 'text' : kind} /></Kotak>}</div>
  );
  const tKuning = (k, l, opsional) => (
    <div><Label>{l}</Label>{kuning ? <DateOrText value={o[k]} onChange={set(k)} quick={opsional ? qOpsi : qTgl} /> : <Kotak><Lihat v={o[k]} kind="date" /></Kotak>}</div>
  );
  const peranTeks = { info: 'Tim Info · isi data order dan rincian proses', acc: 'Accounting · isi Quotation, DP, Tanggal CV, Pelunasan', lihat: 'Hanya lihat', semua: 'Admin · semua kolom' }[peran];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex items-start justify-center min-h-screen px-2 sm:px-4 py-6">
        <div className="fixed inset-0 bg-slate-900/50" onClick={onClose} />
        <form onSubmit={submit} className="relative bg-white rounded-xl shadow-xl w-full max-w-6xl">
                    <div className="px-4 sm:px-6 py-4 border-b border-slate-100 flex justify-between items-start gap-4">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">{editing ? `Order ${o.noOrder} · ${o.perusahaan}` : 'Order baru · Daily Report ITAS'}</h3>
              <p className="text-sm text-slate-500">{peranTeks}. Kolom tim lain tampil terkunci <Lock className="inline h-3 w-3" />.</p>
            </div>
            <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1" aria-label="Tutup"><X className="h-5 w-5" /></button>
          </div>

          <div className="px-4 sm:px-6 py-5 space-y-5">
            {/* Data order · Tim Info */}
            <section className="rounded-lg border border-slate-200 overflow-hidden">
              <div className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2 border-b border-[#8ab0ed]" style={{ background: UNGU }}>
                Data order · diisi Tim Info {!ungu && <Lock className="h-3.5 w-3.5" />}
              </div>
              <div className="p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 bg-slate-50">
                {tUngu('tglOrder', 'Tanggal order', 'date', <DateOrText value={o.tglOrder} onChange={set('tglOrder')} quick={qTgl} />)}
                {tUngu('perusahaan', 'Company name', 'text', <Combobox value={o.perusahaan} onChange={set('perusahaan')} options={opsi.perusahaan} placeholder="Ketik untuk mencari, mis. HMID" />)}
                {tUngu('customer', 'Customer name', 'text', <Combobox value={o.customer} onChange={set('customer')} options={opsi.customer} placeholder="Mr. / Ms. …" />)}
                {tUngu('noOrder', 'No order', 'text', <input className="inp" value={o.noOrder} onChange={(e) => set('noOrder')(e.target.value)} placeholder="Contoh: 86261" disabled={editing} title={editing ? 'No order tidak bisa diubah setelah disimpan' : ''} />)}
                {tUngu('jenisUtama', 'Jenis proses (judul order)', 'text', <Combobox value={o.jenisUtama} onChange={set('jenisUtama')} options={opsi.jenisUtama} placeholder="Mis. ITAS Baru (12 bulan) - Dewi" />)}
                {tUngu('okProses', 'OK proses (tampil di kolom PIC)', 'date', <DateOrText value={o.okProses} onChange={set('okProses')} quick={qTgl} />)}
                <div className="sm:col-span-2 lg:col-span-3"><Label>Catatan order</Label>
                  {ungu ? <textarea className="inp" rows={2} value={o.catatan || ''} onChange={(e) => set('catatan')(e.target.value)} placeholder="Mis. PIC Woori : Ms. …, Request: …, Alamat : …, Jabatan : …" />
                    : <Kotak><span className="whitespace-pre-line">{o.catatan || <span className="text-slate-400 italic">tidak ada</span>}</span></Kotak>}
                </div>
              </div>
            </section>

            {/* Accounting */}
            <section className="rounded-lg border border-slate-200 overflow-hidden">
              <div className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2 border-b border-[#8ab0ed]" style={{ background: KUNING }}>
                Accounting · Quotation, DP, Pelunasan {!kuning && <Lock className="h-3.5 w-3.5" />}
              </div>
              <div className="p-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-5 bg-slate-50">
                {tKuning('quotTgl', 'Quotation · tanggal')}
                {tKuning('dpInv', 'DP · invoice', true)}
                {tKuning('dpPay', 'DP · tgl payment', true)}
                {tKuning('lunasInv', 'Pelunasan · invoice')}
                {tKuning('lunasPay', 'Pelunasan · tgl payment')}
              </div>
            </section>

            {/* Rincian proses */}
            <section className="rounded-lg border border-slate-200 overflow-hidden">
              <div className="px-4 py-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[#8ab0ed] text-slate-800" style={{ background: UNGU }}>
                <span className="text-xs font-bold uppercase tracking-wider">Rincian proses</span>
                <span className="text-xs">{rk.selesai}/{rk.total} selesai{rk.lewat ? ` · ${rk.lewat} lewat target` : ''}</span>
                <span className="text-xs ml-auto px-2 py-0.5 rounded" style={{ background: KUNING }}>Tanggal CV diisi Accounting</span>
              </div>
              <div className="p-3 sm:p-4 space-y-3 bg-slate-50">
                {o.proses.length === 0 && (
                  <p className="text-sm text-slate-500 text-center py-4">Belum ada rincian proses.{ungu && ' Tambah baris atau pakai contoh di bawah.'}</p>
                )}
                {o.proses.map((r, i) => {
                  const kd = keadaan(r);
                  const bayar = barisBayar(r);
                  const warnaBg = WARNA[r.warna]?.bg;
                  return (
                    <div key={r.id} className={`rounded-lg border bg-white ${kd === 'lewat' ? 'border-red-300' : 'border-slate-200'}`}>
                      <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-slate-100">
                        <span className="h-6 min-w-6 px-1.5 rounded-full bg-slate-800 text-white text-xs font-bold grid place-items-center">{i + 1}</span>
                        <span className="font-semibold text-sm px-2 py-0.5 rounded" style={{ background: warnaBg || 'transparent', color: bayar ? '#15803d' : '#1e293b' }}>{r.jenis || 'Baris baru'}</span>
                        {r.hasil && <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-white">HASIL PROSES</span>}
                        {kd === 'lewat' && <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-red-100 text-red-700">Lewat target finish</span>}
                        {kd === 'hariini' && <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">Target finish hari ini</span>}
                        {kd === 'selesai' && <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-green-100 text-green-800">Selesai</span>}
                        {ungu && (
                          <div className="ml-auto flex items-center gap-1">
                            <select value={r.warna} onChange={(e) => setRow(i, 'warna')(e.target.value)} className="text-xs border border-slate-300 rounded px-1.5 py-1" aria-label="Warna baris">
                              {Object.entries(WARNA).map(([k, w]) => <option key={k} value={k}>{w.l}</option>)}
                            </select>
                            <button type="button" onClick={() => pindah(i, -1)} disabled={i === 0} className="p-1.5 rounded hover:bg-slate-100 disabled:opacity-30" aria-label="Naikkan"><ArrowUp className="h-4 w-4" /></button>
                            <button type="button" onClick={() => pindah(i, 1)} disabled={i === o.proses.length - 1} className="p-1.5 rounded hover:bg-slate-100 disabled:opacity-30" aria-label="Turunkan"><ArrowDown className="h-4 w-4" /></button>
                            <button type="button" onClick={() => hapusBaris(i)} className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50" aria-label="Hapus baris"><Trash2 className="h-4 w-4" /></button>
                          </div>
                        )}
                      </div>
                      <div className={`p-3 grid gap-3 grid-cols-1 sm:grid-cols-2 ${ungu ? 'lg:grid-cols-6' : 'lg:grid-cols-7'}`}>
                        {ungu ? <>
                          <div className="lg:col-span-2"><Label>Jenis proses</Label><Combobox value={r.jenis} onChange={setRow(i, 'jenis')} options={opsi.jenis} placeholder="Mis. Pembayaran PNBP" /></div>
                          <div><Label>Processing place</Label><Combobox value={r.tempat} onChange={setRow(i, 'tempat')} options={opsi.tempat} /></div>
                          <div><Label>PIC</Label><Combobox value={r.pic} onChange={setRow(i, 'pic')} options={opsi.pic} /></div>
                          <div><Label>Tgl dok masuk</Label><DateOrText value={r.tglMasuk} onChange={setRow(i, 'tglMasuk')} quick={qTgl} /></div>
                          <div><Label>Tgl dok finish</Label><DateOrText value={r.tglFinish} onChange={setRow(i, 'tglFinish')} quick={qTgl} /></div>
                          <div><Label>Status</Label>
                            <select className="inp" value={r.status} onChange={(e) => setRow(i, 'status')(e.target.value)}>
                              {STATUS_PROSES.map((s) => <option key={s} value={s}>{s || '—'}</option>)}
                            </select>
                          </div>
                          <div>
                            <Label>Masa berlaku</Label>
                            <label className="flex items-center gap-2 text-sm mb-1.5"><input type="checkbox" checked={!!r.hasil} onChange={(e) => setRow(i, 'hasil')(e.target.checked)} /> Hasil proses</label>
                            {r.hasil && <DateOrText value={r.masaBerlaku} onChange={setRow(i, 'masaBerlaku')} />}
                          </div>
                          <div className="sm:col-span-2 lg:col-span-3"><Label>Remarks</Label>
                             <textarea className="inp" rows={2} value={r.remarks} onChange={(e) => setRow(i, 'remarks')(e.target.value)} placeholder="Mis. 10Des: verifikasi tidak disetujui …" />
                          </div>
                        </> : <>
                          <div className="lg:col-span-2"><Label>Processing place · PIC</Label><Kotak><Lihat v={[r.tempat, r.pic].filter(Boolean).join(' · ')} /></Kotak></div>
                          <div><Label>Tgl dok masuk</Label><Kotak><Lihat v={r.tglMasuk} kind="date" /></Kotak></div>
                          <div><Label>Tgl dok finish</Label><Kotak><Lihat v={r.tglFinish} kind="date" /></Kotak></div>
                          <div className="sm:col-span-2"><Label>Status · Remarks</Label><Kotak><Lihat v={[r.status, r.remarks].filter(Boolean).join(' · ')} /></Kotak></div>
                        </>}
                        <div className={`rounded-lg p-2 -m-1 ${bayar && kuning ? 'ring-2 ring-blue-400' : ''}`} style={{ background: KUNING }}>
                          <Label>Tanggal CV {bayar && <span className="font-normal text-slate-500">(baris pembayaran)</span>}</Label>
                          {kuning ? <DateOrText value={o.cv?.[r.id] || ''} onChange={setCv(r.id)} quick={qTgl} /> : <Kotak><Lihat v={o.cv?.[r.id]} kind="date" /></Kotak>}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {ungu && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button type="button" onClick={() => tambah([{}])} className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-md border border-slate-300 bg-white hover:bg-slate-50">
                      <Plus className="h-4 w-4" /> Tambah baris proses
                    </button>
                    <div className="inline-flex items-center gap-1.5">
                      <Copy className="h-4 w-4 text-slate-500" />
                      <select value={salin} onChange={(e) => { setSalin(e.target.value); pakai(e.target.value); }} className="text-sm border border-slate-300 rounded-md py-2 pl-2 pr-8 bg-white max-w-[18rem]" aria-label="Isi rincian dari contoh">
                        <option value="">Isi rincian dari…</option>
                        <optgroup label="Contoh">{TEMPLATE.map((t, j) => <option key={t.nama} value={`t:${j}`}>{t.nama} · {t.rows.length} baris</option>)}</optgroup>
                        {riwayat.length > 0 && (
                          <optgroup label="Salin dari order lain">
                            {riwayat.slice(0, 30).map((x) => <option key={x.id} value={`o:${x.id}`}>{x.noOrder} · {x.jenisUtama || x.perusahaan} · {x.proses.length} baris</option>)}
                          </optgroup>
                        )}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            </section>
            {err && <p className="text-sm text-red-700">{err}</p>}
          </div>

          <div className="px-4 sm:px-6 py-4 border-t border-slate-100 flex justify-end gap-3 sticky bottom-0 bg-white rounded-b-xl">
            {onDelete && <button type="button" onClick={onDelete} className="mr-auto inline-flex items-center gap-1.5 px-3 py-2 text-sm text-red-700 border border-red-200 rounded-md hover:bg-red-50"><Trash2 className="h-4 w-4" /> Hapus order</button>}
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50">{peran === 'lihat' ? 'Tutup' : 'Batal'}</button>
            {peran !== 'lihat' && (
              <button type="submit" disabled={busy} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50">
                {busy ? 'Menyimpan…' : editing ? 'Simpan perubahan' : 'Simpan order'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
