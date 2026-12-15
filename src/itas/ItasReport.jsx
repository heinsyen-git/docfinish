import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Search, Upload, Download, Loader2, ClipboardList, X, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { collection, deleteDoc, doc, getDoc, onSnapshot, query, setDoc, where, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { BULAN } from '../lib/parseExcel';
import { norm } from '../lib/saran';
import { catat, jejak } from '../lib/log';
import { Pager, fmt, pad } from '../ui/shared';
import ItasForm, { okTeks } from './ItasForm';
import { bacaItasExcel, unduhItasExcel } from './excel';
import {
  COLL, KOL, UNGU, KUNING, BIRU_DATA, HIJAU_BAYAR, MERAH_REMARK, WARNA, TEMPLATE, TEMPAT_AWAL, HEAD_INFO, HEAD_ACC,
  emptyItas, bersihkan, orderId, ringkas, keadaan, barisBayar, terisi, peranItas, bolehUngu, bolehKuning, hariIni,
} from './schema';

const PAGE = 25;
const kosongAcc = (v) => (terisi(v) ? (v === 'Tidak perlu' ? <span className="text-slate-400">Tidak perlu</span> : fmt(v)) : <span className="text-slate-400">00-00-00</span>);

export default function ItasReport({ user, profile }) {
  const isAdmin = profile?.role === 'admin';
  const peran = peranItas(profile);
  const now = new Date();
  const [mode, setMode] = useState('jalan');
  const [bulanIdx, setBulanIdx] = useState(now.getMonth());
  const [tahun, setTahun] = useState(now.getFullYear());
  const periode = `${tahun}-${pad(bulanIdx + 1)}`;
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [fokus, setFokus] = useState('');
  const [page, setPage] = useState(0);
  const [form, setForm] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [saran, setSaran] = useState(null);
  const tableRef = useRef(null);

  useEffect(() => {
    setOrders(null); setError('');
    const ref = collection(db, COLL);
    const qy = mode === 'jalan' ? query(ref, where('selesai', '==', false))
      : mode === 'bulan' ? query(ref, where('periode', '==', periode)) : ref;
    return onSnapshot(qy, (s) => {
      const rows = s.docs.map((d) => ({ ...emptyItas(), ...d.data(), id: d.id }));
      rows.sort((a, b) => (b.tglOrder || '').localeCompare(a.tglOrder || '') || (b.noOrder || '').localeCompare(a.noOrder || ''));
      setOrders(rows);
    }, (e) => {
      setOrders([]);
      setError(e.code === 'permission-denied' ? 'Akses ditolak. Pastikan Firestore Rules terbaru sudah dipublish.' : `Gagal memuat data: ${e.message}`);
    });
  }, [mode, periode]);
  useEffect(() => { setPage(0); }, [mode, periode, q, fokus]);
  useEffect(() => {
    getDoc(doc(db, 'meta', 'saran')).then((s) => setSaran(s.exists() ? s.data() : {})).catch(() => setSaran({}));
  }, []);

  const opsi = useMemo(() => {
    const gabung = (...lists) => {
      const seen = new Set(); const out = [];
      lists.flat().forEach((v) => { const t = String(v || '').trim(); if (t && !seen.has(norm(t))) { seen.add(norm(t)); out.push(t); } });
      return out;
    };
    const all = orders || [];
    const rows = all.flatMap((o) => o.proses || []);
    return {
      perusahaan: gabung(all.map((o) => o.perusahaan), saran?.namaPerusahaan || []),
      customer: gabung(all.map((o) => o.customer), saran?.namaTKA || []),
      jenisUtama: gabung(all.map((o) => o.jenisUtama), TEMPLATE.map((t) => t.nama)),
      jenis: gabung(rows.map((r) => r.jenis), TEMPLATE.flatMap((t) => t.rows.map((r) => r.jenis))),
      tempat: gabung(rows.map((r) => r.tempat), TEMPAT_AWAL),
      pic: gabung(rows.map((r) => r.pic), saran?.pic || []),
    };
  }, [orders, saran]);

  const withR = useMemo(() => (orders || []).map((o) => ({ ...o, _r: ringkas(o) })), [orders]);
  const FOKUS = {
    lewat: { l: 'Lewat target finish', fn: (o) => o._r.lewat > 0, c: '#b91c1c' },
    hariini: { l: 'Target finish hari ini', fn: (o) => o._r.hariini > 0, c: '#b45309' },
    quot: { l: 'Belum quotation', fn: (o) => !terisi(o.quotTgl), c: '#854d0e', acc: true },
    cv: { l: 'Pembayaran belum CV', fn: (o) => (o.proses || []).some((r) => barisBayar(r) && !terisi(o.cv?.[r.id])), c: '#854d0e', acc: true },
    lunas: { l: 'Belum pelunasan', fn: (o) => o._r.beres && !terisi(o.lunasPay), c: '#854d0e', acc: true },
    selesai: { l: 'Semua proses selesai', fn: (o) => o._r.beres, c: '#15803d' },
  };
  const filtered = useMemo(() => {
    const t = q.toLowerCase().trim();
    return withR.filter((o) => {
      if (fokus && !FOKUS[fokus].fn(o)) return false;
      if (!t) return true;
      return ['noOrder', 'perusahaan', 'customer', 'jenisUtama'].some((f) => String(o[f] || '').toLowerCase().includes(t))
        || (o.proses || []).some((r) => [r.jenis, r.tempat, r.pic, r.remarks, r.status].some((v) => String(v || '').toLowerCase().includes(t)));
    });
  }, [withR, q, fokus]); // eslint-disable-line react-hooks/exhaustive-deps
  const hitung = (k) => withR.filter(FOKUS[k].fn).length;

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE));
  const rows = filtered.slice(page * PAGE, (page + 1) * PAGE);
  const goPage = (n) => { setPage(Math.min(pageCount - 1, Math.max(0, n))); tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };

  const buka = (o) => setForm({ initial: { ...emptyItas(), ...o, proses: [...(o.proses || [])], cv: { ...(o.cv || {}) } }, editing: !!o.id });
  const simpan = async (o) => {
    const editing = !!form?.editing;
    const asal = editing ? form.initial : emptyItas();
    const src = { ...o };
    // Kolom tim lain tidak ikut berubah dari form ini
    if (!bolehUngu(peran)) { HEAD_INFO.forEach((k) => { src[k] = asal[k]; }); src.proses = asal.proses; }
    if (!bolehKuning(peran)) { HEAD_ACC.forEach((k) => { src[k] = asal[k]; }); src.cv = asal.cv; }
    const data = bersihkan(src);
    const id = editing ? form.initial.id : orderId(data.noOrder);
    if (!id) throw new Error('No order wajib diisi.');
    if (!editing) {
      const ada = await getDoc(doc(db, COLL, id));
      if (ada.exists()) throw new Error(`No order "${data.noOrder}" sudah ada. Cari order tersebut lalu edit.`);
    }
    const lama = editing ? { dibuatOleh: form.initial.dibuatOleh, dibuatPada: form.initial.dibuatPada } : {};
    Object.keys(lama).forEach((k) => lama[k] === undefined && delete lama[k]);
    try {
      await setDoc(doc(db, COLL, id), { ...data, ...lama, ...jejak(user, !editing) });
    } catch (e) {
      throw new Error(e.code === 'permission-denied' ? 'Ditolak server: Anda hanya boleh mengisi kolom bagian tim Anda, atau akses tidak aktif.' : e.message);
    }
    catat(user, profile, editing ? 'ubah' : 'tambah', { docId: id, ringkas: `Daily ITAS ${data.noOrder} · ${data.perusahaan}` });
    setForm(null);
  };
  const hapus = async (o) => {
    if (!window.confirm(`Hapus order ${o.noOrder} (${o.perusahaan}) beserta ${o.proses?.length || 0} baris prosesnya? Tidak bisa dikembalikan.`)) return false;
    try {
      await deleteDoc(doc(db, COLL, o.id));
      catat(user, profile, 'hapus', { docId: o.id, ringkas: `Daily ITAS ${o.noOrder} · ${o.perusahaan}` });
      return true;
    } catch (e) { alert(e.code === 'permission-denied' ? 'Hanya admin yang boleh menghapus.' : e.message); return false; }
  };

  const riwayat = useMemo(() => (orders || []).filter((o) => (o.proses || []).length), [orders]);
  const sel = 'py-2 pl-3 pr-8 border border-slate-300 rounded-lg bg-white text-sm';
  const tahunOptions = []; for (let y = now.getFullYear() + 1; y >= 2025; y--) tahunOptions.push(y);
  const bd = 'border border-slate-200';
  const td = `${bd} px-2.5 py-2 align-top text-[13px] leading-snug`;
  const peranTeks = {
    info: ['Tim Info', 'Anda mengisi kolom Tim Info: data order dan rincian proses, dari tanggal order sampai proses berjalan.', UNGU],
    acc: ['Accounting', 'Anda mengisi kolom Accounting: Quotation, DP, Tanggal CV, dan Pelunasan.', KUNING],
    lihat: ['ITAS Team', 'Tampilan baca. Data diisi oleh Tim Info dan Accounting.', '#e2e8f0'],
  }[peran];
  const fokusList = Object.entries(FOKUS).filter(([, f]) => !f.acc || peran !== 'info');

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white shadow-sm border-b border-slate-200">
        <div className="max-w-[98%] mx-auto px-4 sm:px-6 py-4 flex flex-wrap justify-between items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-800 tracking-tight">DAILY REPORT <span className="text-blue-600">TEAM ITAS</span>
              {peranTeks && <span className="ml-2 align-middle text-xs font-semibold px-2 py-1 rounded text-slate-800 border border-[#8ab0ed]" style={{ background: peranTeks[2] }}>{peranTeks[0]}</span>}</h1>
            <p className="text-sm text-slate-500 mt-1">{peranTeks ? peranTeks[1] : 'Kolom biru diisi Tim Info, kolom biru muda diisi Accounting.'}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => unduhItasExcel(filtered)} disabled={!filtered.length}
              className="inline-flex items-center px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-md disabled:opacity-50">
              <Download className="h-4 w-4 mr-2" /> Unduh Excel
            </button>
            {isAdmin && (
              <button type="button" onClick={() => setImportOpen(true)} className="inline-flex items-center px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-md">
                <Upload className="h-4 w-4 mr-2" /> Impor Excel
              </button>
            )}
            {bolehUngu(peran) && (
              <button type="button" onClick={() => buka({ ...emptyItas(), tglOrder: hariIni() })}
                className="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-md">
                <Plus className="h-5 w-5 mr-1.5" /> Order baru
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-[98%] mx-auto px-4 sm:px-6 py-6 space-y-4">
        {error && <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</div>}

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          <button type="button" onClick={() => setFokus('')} aria-pressed={!fokus}
            className={`text-left rounded-xl border p-3 bg-white hover:border-blue-400 ${!fokus ? 'border-blue-600 ring-1 ring-blue-600' : 'border-slate-200'}`}>
            <p className="text-xs text-slate-500">{mode === 'jalan' ? 'Order berjalan' : 'Semua order'}</p>
            <p className="text-2xl font-bold tabular-nums text-slate-800">{orders ? withR.length : '…'}</p>
          </button>
          {fokusList.map(([k, f]) => (
            <button key={k} type="button" onClick={() => setFokus(fokus === k ? '' : k)} aria-pressed={fokus === k}
              className={`text-left rounded-xl border p-3 bg-white hover:border-blue-400 ${fokus === k ? 'border-blue-600 ring-1 ring-blue-600' : 'border-slate-200'}`}
              style={f.acc ? { background: '#f5f9ff' } : undefined}>
              <p className="text-xs text-slate-500">{f.l}</p>
              <p className="text-2xl font-bold tabular-nums" style={{ color: f.c }}>{orders ? hitung(k) : '…'}</p>
            </button>
          ))}
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col xl:flex-row gap-3 xl:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-300 p-0.5 bg-slate-50" role="group" aria-label="Cakupan data">
              {[['jalan', 'Sedang berjalan'], ['bulan', 'Per bulan (Tanggal Order)'], ['semua', 'Semua']].map(([id, l]) => (
                <button key={id} type="button" onClick={() => setMode(id)} aria-pressed={mode === id}
                  className={`px-3 py-1.5 text-sm font-medium rounded-md ${mode === id ? 'bg-white shadow-sm text-blue-700 border border-slate-200' : 'text-slate-600 hover:text-slate-800'}`}>{l}</button>
              ))}
            </div>
            {mode === 'bulan' && <>
              <select className={sel} value={bulanIdx} onChange={(e) => setBulanIdx(+e.target.value)} aria-label="Bulan">{BULAN.map((b, i) => <option key={b} value={i}>{b}</option>)}</select>
              <select className={sel} value={tahun} onChange={(e) => setTahun(+e.target.value)} aria-label="Tahun">{tahunOptions.map((y) => <option key={y}>{y}</option>)}</select>
            </>}
          </div>
          <div className="relative flex-1 max-w-xl">
            <Search className="h-5 w-5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari no order, company, customer, jenis proses, PIC, remarks…"
              className="w-full pl-10 pr-9 py-2 border border-slate-300 rounded-lg text-sm" />
            {q && <button type="button" onClick={() => setQ('')} aria-label="Hapus pencarian" className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 xl:ml-auto">
            <span className="inline-flex items-center gap-1"><i className="h-3 w-3 rounded-sm border border-[#8ab0ed]" style={{ background: UNGU }} /> Tim Info</span>
            <span className="inline-flex items-center gap-1"><i className="h-3 w-3 rounded-sm border border-[#8ab0ed]" style={{ background: KUNING }} /> Accounting</span>
            <span>Menampilkan <strong className="text-slate-800">{filtered.length}</strong> order</span>
          </div>
        </div>

        {/* Tabel bergaya Excel */}
        <div ref={tableRef} className="bg-white rounded-xl border border-slate-200 overflow-hidden scroll-mt-4">
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-slate-600">
              <thead className="sticky top-0 z-[2]">
                <tr className="text-[11px] font-bold text-left text-slate-800 uppercase tracking-wider">
                  {KOL.map((k, i) => {
                    if (k.k === 'dpPay' || k.k === 'lunasPay') return null;
                    const dua = k.k === 'dpInv' || k.k === 'lunasInv';
                    const sub = k.k === 'quotTgl' || dua;
                    return <th key={k.k} colSpan={dua ? 2 : 1} rowSpan={sub ? 1 : 2} className={`border border-[#8ab0ed] px-2.5 py-2`} style={{ background: k.w === 'kuning' ? KUNING : UNGU, minWidth: { tglOrder: 82, perusahaan: 150, customer: 130, noOrder: 78, jenis: 180, tempat: 110, pic: 120, remarks: 200 }[k.k] }}>{k.g}</th>;
                  })}
                </tr>
                <tr className="text-[10.5px] font-bold text-left text-slate-800 uppercase tracking-wider">
                  {KOL.filter((k) => ['quotTgl', 'dpInv', 'dpPay', 'lunasInv', 'lunasPay'].includes(k.k)).map((k) => (
                    <th key={k.k} className="border border-[#8ab0ed] px-2.5 py-1.5" style={{ background: KUNING }}>{k.l}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {orders === null && <tr><td colSpan={18} className="p-10 text-center text-slate-500"><Loader2 className="h-5 w-5 animate-spin inline mr-2" />Memuat…</td></tr>}
                {orders && rows.length === 0 && (
                  <tr><td colSpan={18} className="p-10 text-center text-slate-500">
                    <ClipboardList className="h-10 w-10 mx-auto text-slate-300 mb-2" />
                    {withR.length ? 'Tidak ada order yang cocok.' : mode === 'jalan' ? 'Tidak ada order yang sedang berjalan.' : 'Belum ada data.'}
                  </td></tr>
                )}
                {rows.map((o) => {
                  const r = o._r;
                  const n = (o.proses || []).length;
                  return (
                    <React.Fragment key={o.id}>
                      <tr className="cursor-pointer bg-slate-50 hover:bg-blue-50 border-t-2 border-slate-300" onClick={() => buka(o)}>
                        <td className={`${td} whitespace-nowrap`}>{fmt(o.tglOrder)}</td>
                        <td className={`${td} font-medium text-slate-900`}>{o.perusahaan}</td>
                        <td className={td}>{o.customer}</td>
                        <td className={`${td} font-semibold text-blue-700`}>
                          {o.noOrder}
                          {n > 0 && <div className="mt-1 h-1 rounded-full bg-slate-200 overflow-hidden" title={`${r.selesai}/${n} proses selesai`}><div className={`h-full ${r.beres ? 'bg-green-500' : 'bg-blue-500'}`} style={{ width: `${r.pct}%` }} /></div>}
                          {n > 0 && <div className="text-[10px] font-normal text-slate-500">{r.selesai}/{n} selesai</div>}
                        </td>
                        <td className={`${td} whitespace-nowrap`}>{kosongAcc(o.quotTgl)}</td>
                        <td className={`${td} whitespace-nowrap`}>{kosongAcc(o.dpInv)}</td>
                        <td className={`${td} whitespace-nowrap`}>{kosongAcc(o.dpPay)}</td>
                        <td className={td} />
                        <td className={`${td} font-semibold text-slate-800`}>{o.jenisUtama}</td>
                        <td className={td} />
                        <td className={`${td} text-[12px]`}>{okTeks(o.okProses)}</td>
                        <td className={td} /><td className={td} />
                        <td className={`${td} text-center`}>
                          {r.lewat > 0 && <span className="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-100 text-red-700 whitespace-nowrap">{r.lewat} lewat target</span>}
                          {r.beres && <span className="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded bg-green-100 text-green-800">Selesai</span>}
                        </td>
                        <td className={td} /><td className={td} />
                        <td className={`${td} whitespace-nowrap`}>{terisi(o.lunasInv) ? fmt(o.lunasInv) : ''}</td>
                        <td className={`${td} whitespace-nowrap`}>{terisi(o.lunasPay) ? fmt(o.lunasPay) : ''}</td>
                      </tr>
                      {(o.proses || []).map((p) => {
                        const kd = keadaan(p);
                        const warna = barisBayar(p) ? HIJAU_BAYAR : BIRU_DATA;
                        return (
                          <tr key={p.id} className="cursor-pointer hover:bg-blue-50" onClick={() => buka(o)}>
                            <td className={td} /><td className={td} /><td className={td} /><td className={td} />
                            <td className={td} /><td className={td} /><td className={td} />
                            <td className={`${td} font-semibold text-center text-[11px] text-slate-700`}>{p.masaBerlaku ? fmt(p.masaBerlaku) : p.hasil ? <>HASIL<br />PROSES</> : ''}</td>
                            <td className={td} style={{ color: warna, background: WARNA[p.warna]?.bg || undefined }}>{p.jenis}</td>
                            <td className={td} style={{ color: warna }}>{p.tempat}</td>
                            <td className={td} style={{ color: warna }}>{p.pic}</td>
                            <td className={`${td} whitespace-nowrap`} style={{ color: warna }}>{p.tglMasuk ? fmt(p.tglMasuk) : ''}</td>
                            <td className={`${td} whitespace-nowrap`} style={{ color: warna, background: kd === 'lewat' ? '#fee2e2' : kd === 'hariini' ? '#fef3c7' : undefined }}
                              title={kd === 'lewat' ? 'Lewat target finish, status belum Selesai' : kd === 'hariini' ? 'Target finish hari ini' : undefined}>
                              {p.tglFinish ? fmt(p.tglFinish) : ''}{kd === 'lewat' && <span className="ml-1 text-red-600">●</span>}
                            </td>
                            <td className={td}>{p.status && <span className={`inline-block px-2 py-0.5 rounded-md text-xs font-medium border whitespace-nowrap ${{ Selesai: 'bg-green-100 text-green-800 border-green-200', 'Dalam proses': 'bg-blue-100 text-blue-800 border-blue-200', Pending: 'bg-amber-100 text-amber-800 border-amber-200', Ditolak: 'bg-red-100 text-red-800 border-red-200' }[p.status] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>{p.status}</span>}</td>
                            <td className={`${td} min-w-[12rem] max-w-[18rem]`} style={{ color: MERAH_REMARK }}><div className="line-clamp-4 whitespace-pre-line" title={p.remarks}>{p.remarks}</div></td>
                            <td className={`${td} whitespace-nowrap`}>{terisi(o.cv?.[p.id]) ? fmt(o.cv[p.id]) : barisBayar(p) && bolehKuning(peran) ? <span className="text-[11px] text-amber-700">perlu CV</span> : ''}</td>
                            <td className={td} /><td className={td} />
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          {pageCount > 1 && <Pager page={page} pageCount={pageCount} total={filtered.length} onGo={goPage} pageSize={PAGE} />}
        </div>
        <p className="text-xs text-slate-500">Klik baris order untuk membuka dan mengisi data. Tanggal di kolom TGL DOK FINISH yang sudah lewat tetapi statusnya belum “Selesai” ditandai merah; target hari ini ditandai kuning.</p>
      </main>

      <ItasForm open={!!form} initial={form?.initial} editing={!!form?.editing} onClose={() => setForm(null)} onSave={simpan} opsi={opsi} peran={peran} riwayat={riwayat} onDelete={isAdmin && form?.editing ? () => hapus(form.initial).then((ok) => ok && setForm(null)) : null} />
      {isAdmin && <ImporItas open={importOpen} onClose={() => setImportOpen(false)} user={user} profile={profile} />}
    </div>
  );
}

function ImporItas({ open, onClose, user, profile }) {
  const [file, setFile] = useState(null);
  const [hasil, setHasil] = useState(null);
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState(null);
  const [err, setErr] = useState('');
  const [selesai, setSelesai] = useState(0);
  if (!open) return null;
  const tutup = () => { if (busy) return; setFile(null); setHasil(null); setProg(null); setErr(''); setSelesai(0); onClose(); };
  const baca = async () => {
    setBusy(true); setErr('');
    try { setHasil(await bacaItasExcel(await file.arrayBuffer())); } catch (e) { console.error(e); setErr(e.message || 'File tidak bisa dibaca.'); } finally { setBusy(false); }
  };
  const impor = async () => {
    const map = new Map(); hasil.orders.forEach((o) => map.set(o.id, o));
    const list = [...map.values()];
    setBusy(true); setErr(''); setProg(0);
    try {
      for (let i = 0; i < list.length; i += 300) {
        const b = writeBatch(db);
        list.slice(i, i + 300).forEach((o) => b.set(doc(db, COLL, o.id), { ...bersihkan(o), ...jejak(user, true) }));
        await b.commit();
        setProg(Math.min(i + 300, list.length));
      }
      catat(user, profile, 'impor', { jumlah: list.length, ringkas: `Daily ITAS dari ${file?.name || 'Excel'}` });
      setSelesai(list.length);
    } catch (e) {
      setErr(e.code === 'permission-denied' ? 'Ditolak server. Pastikan Anda admin dan Firestore Rules terbaru sudah dipublish.' : e.message);
    } finally { setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex items-center justify-center min-h-screen px-4 py-8">
        <div className="fixed inset-0 bg-slate-900/50" onClick={tutup} />
        <div className="relative bg-white rounded-xl shadow-xl w-full max-w-lg">
          <div className="px-6 py-4 border-b border-slate-100 flex justify-between">
            <div><h3 className="text-lg font-semibold">Impor Daily Report ITAS</h3><p className="text-sm text-slate-500">Format sama dengan file TEST DAILY: baris order lalu baris rincian proses.</p></div>
            <button type="button" onClick={tutup} aria-label="Tutup" className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
          </div>
          <div className="px-6 py-5 space-y-4 bg-slate-50 rounded-b-xl">
            {!hasil && <>
              <input type="file" accept=".xlsx" onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="block w-full text-sm file:mr-3 file:py-2 file:px-3 file:rounded-md file:border-0 file:bg-blue-50 file:text-blue-700" />
              <div className="flex justify-end"><button type="button" disabled={!file || busy} onClick={baca} className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md disabled:opacity-50">{busy ? 'Membaca…' : 'Baca file'}</button></div>
            </>}
            {hasil && !selesai && <>
              <p className="text-sm text-slate-700">Ditemukan <strong>{hasil.orders.length}</strong> order dengan <strong>{hasil.barisProses}</strong> baris proses di sheet “{hasil.sheet}”. Order dengan No Order yang sama akan diganti dengan isi file.</p>
              {hasil.catatan.length > 0 && (
                <details className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
                  <summary className="cursor-pointer font-medium flex items-center gap-1.5"><AlertTriangle className="h-4 w-4" />{hasil.catatan.length} catatan</summary>
                  <ul className="mt-2 list-disc pl-5 space-y-0.5 max-h-40 overflow-y-auto">{hasil.catatan.map((c, i) => <li key={i}>{c}</li>)}</ul>
                </details>
              )}
              {prog !== null && <p className="text-sm text-slate-600">Menyimpan {prog}/{hasil.orders.length}…</p>}
              <div className="flex justify-between">
                <button type="button" disabled={busy} onClick={() => setHasil(null)} className="px-4 py-2 text-sm border border-slate-300 rounded-md bg-white">Pilih file lain</button>
                <button type="button" disabled={busy || !hasil.orders.length} onClick={impor} className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md disabled:opacity-50">{busy ? 'Mengimpor…' : `Impor ${hasil.orders.length} order`}</button>
              </div>
            </>}
            {selesai > 0 && (
              <div className="text-center py-4">
                <CheckCircle2 className="h-10 w-10 text-green-600 mx-auto" />
                <p className="mt-2 font-medium">{selesai} order berhasil diimpor.</p>
                <button type="button" onClick={tutup} className="mt-3 px-4 py-2 bg-blue-600 text-white text-sm rounded-md">Selesai</button>
              </div>
            )}
            {err && <p className="text-sm text-red-700">{err}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
