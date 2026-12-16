import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Search, Upload, Download, Edit2, Trash2, Loader2, ClipboardList, X, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { collection, deleteDoc, doc, getDoc, onSnapshot, query, setDoc, where, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { BULAN } from '../lib/parseExcel';
import { SEP, norm } from '../lib/saran';
import { catat, jejak } from '../lib/log';
import { Pager, fmt, pad, todayISO } from '../ui/shared';
import OrderForm from './OrderForm';
import { bacaOrderExcel, unduhOrderExcel } from './excel';
import {
  KOLOM, STATUS, TAHAP, TIM, PENANGGUNG, TIDAK_PERLU, progres, emptyOrder, orderId, periodeDari,
  JENIS_PROSES_AWAL, TEMPAT_AWAL, DIVISI, KOLOM_IDENTITAS, divisiUser, bolehIsi, bolehBuatOrder, pemilikKolom,
} from './schema';

// Kolom tabel, urutan & warna sama dengan template Excel
const KOL = [
  { f: 'tglOrder', l: 'Tgl Order', g: 'ITAS TEAM', gc: '1F4E79', c: '2E75B6' },
  { f: 'perusahaan', l: 'Company / Sponsor', g: 'ITAS TEAM', gc: '1F4E79', c: '2E75B6', cls: 'font-medium text-slate-900 min-w-[12rem]' },
  { f: 'customer', l: 'Customer', g: 'ITAS TEAM', gc: '1F4E79', c: '2E75B6', cls: 'min-w-[9rem]' },
  { f: 'noOrder', l: 'No. Order', g: 'ITAS TEAM', gc: '1F4E79', c: '2E75B6', cls: 'font-semibold text-blue-700 whitespace-nowrap' },
  { f: 'tglQuotation', l: 'Tgl Quotation', g: 'ACCOUNTING', gc: 'C55A11', c: 'ED7D31' },
  { f: 'dpInv', l: 'DP Tgl INV', g: 'ACCOUNTING', gc: 'C55A11', c: 'C55A11' },
  { f: 'dpPay', l: 'DP Tgl Payment', g: 'ACCOUNTING', gc: 'C55A11', c: 'C55A11' },
  { f: 'jenisProses', l: 'Jenis Proses', g: 'ITAS TEAM ', gc: '1F4E79', c: '2E75B6', cls: 'min-w-[8rem]' },
  { f: 'tempat', l: 'Tempat', g: 'ITAS TEAM ', gc: '1F4E79', c: '2E75B6', cls: '' },
  { f: 'pic', l: 'PIC', g: 'ITAS TEAM ', gc: '1F4E79', c: '2E75B6', cls: 'whitespace-nowrap' },
  { f: 'tglCashVoucher', l: 'Tgl Cash Voucher', g: 'ACC ', gc: 'C55A11', c: 'ED7D31' },
  { f: 'tglMasuk', l: 'Tgl Masuk', g: 'ITAS TEAM  ', gc: '1F4E79', c: '2E75B6' },
  { f: 'tglSelesai', l: 'Tgl Selesai', g: 'ITAS TEAM  ', gc: '1F4E79', c: '2E75B6' },
  { f: 'pnbpInv', l: 'INV / Kode Billing', g: 'PNBP', gc: '0E7C7B', c: '0E7C7B' },
  { f: 'pnbpPay', l: 'Tgl Payment', g: 'PNBP', gc: '0E7C7B', c: '0E7C7B' },
  { f: 'dpkkInv', l: 'INV / Kode Billing', g: 'DPKK', gc: '5B3F8C', c: '5B3F8C' },
  { f: 'dpkkPay', l: 'Tgl Payment', g: 'DPKK', gc: '5B3F8C', c: '5B3F8C' },
  { f: 'pelunasanInv', l: 'Tgl INV', g: 'PELUNASAN', gc: 'C55A11', c: 'C55A11' },
  { f: 'pelunasanPay', l: 'Tgl Payment', g: 'PELUNASAN', gc: 'C55A11', c: 'C55A11' },
  { f: 'tglKirimDocFinish', l: 'Tgl Kirim Doc Finish', g: 'PENYELESAIAN', gc: '7F7F7F', c: 'C00000' },
  { f: 'status', l: 'Status', g: 'PENYELESAIAN', gc: '7F7F7F', c: 'C00000' },
  { f: 'remark', l: 'Remark', g: 'PENYELESAIAN', gc: '7F7F7F', c: '548235', cls: 'min-w-[12rem] max-w-[20rem] break-words' },
];
const TEKS = new Set(['perusahaan', 'customer', 'noOrder', 'jenisProses', 'tempat', 'pic', 'remark', 'status']);
// Kolom yang tampil untuk tiap tampilan bagian (identitas order selalu tampil)
const kolomBagian = (b) => KOL.filter((k) => b === 'semua' || KOLOM_IDENTITAS.includes(k.f)
  || pemilikKolom(k.f) === b || pemilikKolom(k.f) === 'bersama');
function grupHeader(cols) {
  const out = [];
  cols.forEach((k) => {
    const last = out[out.length - 1];
    if (last && last.g === k.g) last.n++; else out.push({ g: k.g, gc: k.gc, n: 1 });
  });
  return out;
}

const COLL = 'orders';
const PAGE = 50;
const STATUS_CLS = {
  'Blm Proses': 'bg-slate-100 text-slate-700 border-slate-300',
  Pending: 'bg-amber-100 text-amber-800 border-amber-300',
  Finish: 'bg-green-100 text-green-800 border-green-300',
};
const umurHari = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return null;
  return Math.floor((Date.now() - new Date(+m[1], +m[2] - 1, +m[3]).getTime()) / 86400000);
};
// Simpan hanya kolom resmi + periode (+ jejak) agar lolos validasi server
function bersihkan(o) {
  const d = {};
  KOLOM.forEach((k) => { d[k.f] = String(o[k.f] ?? '').replace(/\s+/g, ' ').trim(); });
  d.remark = String(o.remark ?? '').trim();
  if (!STATUS.includes(d.status)) d.status = 'Blm Proses';
  d.periode = periodeDari(d.tglOrder);
  return d;
}

export default function OrderReport({ user, profile }) {
  const isAdmin = profile?.role === 'admin';
  const divisi = divisiUser(profile);
  const [bagian, setBagian] = useState(divisi); // semua | itas | acc
  useEffect(() => { setBagian(divisi); setFTim(divisi === 'semua' ? '' : divisi); setFTahap(''); }, [divisi]);
  const tim = divisi === 'semua' ? null : divisi; // ruang kerja tim: itas | acc
  const warnaTim = tim === 'acc' ? '#C55A11' : '#1F4E79';
  const cols = useMemo(() => kolomBagian(bagian), [bagian]);
  const now = new Date();
  const [mode, setMode] = useState('jalan'); // jalan | bulan | semua
  const [bulanIdx, setBulanIdx] = useState(now.getMonth());
  const [tahun, setTahun] = useState(now.getFullYear());
  const periode = `${tahun}-${pad(bulanIdx + 1)}`;
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [fTahap, setFTahap] = useState('');
  const [fTim, setFTim] = useState(divisi === 'semua' ? '' : divisi);
  const [page, setPage] = useState(0);
  const [form, setForm] = useState(null); // { initial, editing }
  const [importOpen, setImportOpen] = useState(false);
  const [saran, setSaran] = useState(null);
  const tableRef = useRef(null);

  // Data order: hanya yang sedang berjalan, per bulan Tgl Order, atau semua
  useEffect(() => {
    setOrders(null); setError('');
    const ref = collection(db, COLL);
    const qy = mode === 'jalan' ? query(ref, where('status', 'in', ['Blm Proses', 'Pending']))
      : mode === 'bulan' ? query(ref, where('periode', '==', periode)) : ref;
    return onSnapshot(qy, (s) => {
      const rows = s.docs.map((d) => ({ ...d.data(), id: d.id }));
      rows.sort((a, b) => (b.tglOrder || '').localeCompare(a.tglOrder || '') || (b.noOrder || '').localeCompare(a.noOrder || ''));
      setOrders(rows);
    }, (e) => {
      setOrders([]);
      setError(e.code === 'permission-denied' ? 'Akses ditolak. Pastikan Firestore Rules terbaru sudah dipublish.' : `Gagal memuat order: ${e.message}`);
    });
  }, [mode, periode]);
  useEffect(() => { setPage(0); }, [mode, periode, q, fStatus, fTahap, fTim]);

  // Saran isian dari Doc. Finish (perusahaan, TKA, PIC)
  useEffect(() => {
    getDoc(doc(db, 'meta', 'saran')).then((s) => setSaran(s.exists() ? s.data() : {})).catch(() => setSaran({}));
  }, []);
  const opsi = useMemo(() => {
    const gabung = (...lists) => {
      const seen = new Set(); const out = [];
      lists.flat().forEach((v) => { const t = String(v || '').trim(); if (t && t !== TIDAK_PERLU && !seen.has(norm(t))) { seen.add(norm(t)); out.push(t); } });
      return out;
    };
    const dari = (f) => (orders || []).map((o) => o[f]);
    return {
      perusahaan: gabung(dari('perusahaan'), saran?.namaPerusahaan || []),
      customer: gabung(dari('customer'), saran?.namaTKA || []),
      pic: gabung(dari('pic'), saran?.pic || []),
      jenisProses: gabung(dari('jenisProses'), JENIS_PROSES_AWAL),
      tempat: gabung(dari('tempat'), TEMPAT_AWAL),
    };
  }, [orders, saran]);
  const pasanganTKA = useMemo(() => {
    const m = new Map();
    const add = (p, t) => { if (!p || !t) return; const k = norm(p); if (!m.has(k)) m.set(k, []); if (!m.get(k).includes(t)) m.get(k).push(t); };
    (saran?.pasangan || []).forEach((s) => { const [p, t] = s.split(SEP); add(p, t); });
    (orders || []).forEach((o) => add(o.perusahaan, o.customer));
    return (p) => m.get(norm(p)) || [];
  }, [saran, orders]);

  // Filter
  const withPr = useMemo(() => (orders || []).map((o) => ({ ...o, _pr: progres(o) })), [orders]);
  const filtered = useMemo(() => {
    const t = q.toLowerCase().trim();
    return withPr.filter((o) => {
      if (fStatus && o.status !== fStatus) return false;
      if (fTahap && o._pr.next?.id !== fTahap) return false;
      if (fTim && (!o._pr.next || PENANGGUNG[o._pr.next.tim] !== fTim || o.status === 'Finish')) return false;
      if (!t) return true;
      return ['noOrder', 'perusahaan', 'customer', 'jenisProses', 'tempat', 'pic', 'remark', 'pnbpInv', 'dpkkInv']
        .some((f) => String(o[f] || '').toLowerCase().includes(t));
    });
  }, [withPr, q, fStatus, fTahap, fTim]);

  const ringkas = useMemo(() => {
    const r = { total: withPr.length, 'Blm Proses': 0, Pending: 0, Finish: 0, itas: 0, acc: 0, tahap: {} };
    withPr.forEach((o) => {
      r[o.status] = (r[o.status] || 0) + 1;
      if (o.status !== 'Finish' && o._pr.next) {
        r[PENANGGUNG[o._pr.next.tim]]++;
        r.tahap[o._pr.next.id] = (r.tahap[o._pr.next.id] || 0) + 1;
      }
    });
    return r;
  }, [withPr]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE));
  const rows = filtered.slice(page * PAGE, (page + 1) * PAGE);
  const goPage = (n) => { setPage(Math.min(pageCount - 1, Math.max(0, n))); tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };

  // Simpan / hapus
  const simpan = async (o) => {
    const editing = !!form?.editing;
    // Kolom milik divisi lain tidak boleh berubah dari form ini
    const asal = editing ? form.initial : emptyOrder();
    const src = { ...o };
    KOLOM.forEach((k) => { if (!bolehIsi(divisi, k.f)) src[k.f] = asal[k.f] ?? ''; });
    const data = bersihkan(src);
    const id = editing ? form.initial.id : orderId(data.noOrder);
    if (!id) throw new Error('No. Order wajib diisi.');
    if (!editing) {
      const ada = await getDoc(doc(db, COLL, id));
      if (ada.exists()) throw new Error(`No. Order "${data.noOrder}" sudah ada. Cari order tersebut lalu edit.`);
    }
    const lama = editing ? { dibuatOleh: form.initial.dibuatOleh, dibuatPada: form.initial.dibuatPada } : {};
    Object.keys(lama).forEach((k) => lama[k] === undefined && delete lama[k]);
    try {
      await setDoc(doc(db, COLL, id), { ...data, ...lama, ...jejak(user, !editing) });
    } catch (e) {
      throw new Error(e.code === 'permission-denied'
        ? 'Ditolak server: Anda hanya boleh mengisi kolom bagian divisi Anda, atau akses tidak aktif.' : e.message);
    }
    catat(user, profile, editing ? 'ubah' : 'tambah', { docId: id, ringkas: `Order ${data.noOrder} · ${data.perusahaan} · ${data.status}` });
    setForm(null);
  };
  const hapus = async (o) => {
    if (!window.confirm(`Hapus order ${o.noOrder} (${o.perusahaan})? Data yang dihapus tidak bisa dikembalikan.`)) return;
    try {
      await deleteDoc(doc(db, COLL, o.id));
      catat(user, profile, 'hapus', { docId: o.id, ringkas: `Order ${o.noOrder} · ${o.perusahaan}` });
    } catch (e) { alert(e.code === 'permission-denied' ? 'Hanya admin yang boleh menghapus order.' : e.message); }
  };

  const th = 'px-2 py-2 text-[11px] font-semibold uppercase tracking-wide border-r border-white/30 whitespace-nowrap text-left';
  const td = 'px-2 py-2 text-[13px] text-slate-700 border-r border-slate-200 align-top';
  const sel = 'py-2 pl-3 pr-8 border border-slate-300 rounded-lg bg-white text-sm';
  const sel2 = (v) => (v === TIDAK_PERLU ? <span className="text-slate-400">—</span> : fmt(v));
  const tahunOptions = []; for (let y = now.getFullYear() + 1; y >= 2025; y--) tahunOptions.push(y);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white shadow-sm border-b border-slate-200" style={tim ? { borderTop: `4px solid ${warnaTim}` } : undefined}>
        <div className="max-w-[95%] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap justify-between items-center gap-3">
          <div>
            {tim ? <>
              <h1 className="text-2xl font-bold text-slate-800 tracking-tight">DAILY ORDER · <span style={{ color: warnaTim }}>BAGIAN {DIVISI[tim].toUpperCase()}</span></h1>
              <p className="text-sm text-slate-500 mt-1">
                {tim === 'acc'
                  ? 'Anda mengisi kolom oranye di template: Tgl Quotation, DP Invoice, Cash Voucher, dan Pelunasan.'
                  : 'Anda mengisi kolom biru di template: data order, jenis proses & PIC, tgl masuk/selesai, PNBP, DPKK, dan kirim Doc Finish.'}
              </p>
            </> : <>
              <h1 className="text-2xl font-bold text-slate-800 tracking-tight">DAILY ORDER <span className="text-blue-600">PROSES REPORT</span></h1>
              <p className="text-sm text-slate-500 mt-1">Alur order: ITAS Team → Accounting → PNBP / DPKK → Pelunasan → Doc. Finish</p>
            </>}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => unduhOrderExcel(filtered)} disabled={!filtered.length}
              className="inline-flex items-center px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-md disabled:opacity-50">
              <Download className="h-4 w-4 mr-2" /> Unduh Excel
            </button>
            {isAdmin && (
              <button type="button" onClick={() => setImportOpen(true)}
                className="inline-flex items-center px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-md">
                <Upload className="h-4 w-4 mr-2" /> Impor Excel
              </button>
            )}
            {bolehBuatOrder(divisi) && (
            <button type="button" onClick={() => setForm({ initial: emptyOrder(todayISO()), editing: false })}
              className="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-md">
              <Plus className="h-5 w-5 mr-1.5" /> Input order baru
            </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-[95%] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {error && <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</div>}

        {/* Ringkasan */}
        {tim ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { l: `Tugas ${DIVISI[tim]}`, n: tim === 'acc' ? ringkas.acc : ringkas.itas, on: fTim === tim && !fTahap, fn: () => { setFTim(tim); setFTahap(''); }, c: warnaTim },
              { l: 'Semua order', n: ringkas.total, on: !fTim && !fTahap, fn: () => { setFTim(''); setFTahap(''); }, c: '#334155' },
              ...TAHAP.filter((t) => PENANGGUNG[t.tim] === tim && t.id !== 'order').map((t) => ({
                l: `Menunggu ${t.l}`, n: ringkas.tahap[t.id] || 0, on: fTahap === t.id,
                fn: () => { setFTahap(fTahap === t.id ? '' : t.id); setFTim(''); }, c: '#334155',
              })),
            ].slice(0, 6).map((k) => (
              <button key={k.l} type="button" onClick={k.fn} aria-pressed={k.on}
                className={`text-left rounded-xl border p-3 bg-white hover:border-blue-400 ${k.on ? 'border-blue-600 ring-1 ring-blue-600' : 'border-slate-200'}`}>
                <p className="text-xs text-slate-500">{k.l}</p>
                <p className="text-2xl font-bold tabular-nums" style={{ color: k.c }}>{orders ? k.n.toLocaleString('id-ID') : '…'}</p>
              </button>
            ))}
          </div>
        ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            ['Total order', ringkas.total, '', () => { setFStatus(''); setFTim(''); setFTahap(''); }],
            ['Blm Proses', ringkas['Blm Proses'], 'text-slate-800', () => setFStatus(fStatus === 'Blm Proses' ? '' : 'Blm Proses')],
            ['Pending', ringkas.Pending, 'text-amber-700', () => setFStatus(fStatus === 'Pending' ? '' : 'Pending')],
            ['Finish', ringkas.Finish, 'text-green-700', () => setFStatus(fStatus === 'Finish' ? '' : 'Finish')],
            ['Menunggu ITAS Team', ringkas.itas, 'text-[#1F4E79]', () => setFTim(fTim === 'itas' ? '' : 'itas')],
            ['Menunggu Accounting', ringkas.acc, 'text-[#C55A11]', () => setFTim(fTim === 'acc' ? '' : 'acc')],
          ].map(([l, n, cls, fn], i) => {
            const aktif = (i === 1 && fStatus === 'Blm Proses') || (i === 2 && fStatus === 'Pending') || (i === 3 && fStatus === 'Finish') || (i === 4 && fTim === 'itas') || (i === 5 && fTim === 'acc');
            return (
              <button key={l} type="button" onClick={fn} aria-pressed={aktif}
                className={`text-left rounded-xl border p-3 bg-white hover:border-blue-400 ${aktif ? 'border-blue-600 ring-1 ring-blue-600' : 'border-slate-200'}`}>
                <p className="text-xs text-slate-500">{l}</p>
                <p className={`text-2xl font-bold tabular-nums ${cls}`}>{orders ? n.toLocaleString('id-ID') : '…'}</p>
              </button>
            );
          })}
        </div>
        )}

        {/* Toolbar */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
          {!tim && <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-slate-500">Bagian:</span>
            <div className="inline-flex rounded-lg border border-slate-300 p-0.5 bg-slate-50" role="group" aria-label="Bagian">
              {[['semua', 'Semua kolom', ''], ['itas', 'ITAS Team', 'bg-[#1F4E79]'], ['acc', 'Accounting', 'bg-[#C55A11]']].map(([id, l, dot]) => (
                <button key={id} type="button" onClick={() => { setBagian(id); setFTim(id === 'semua' ? '' : fTim); }} aria-pressed={bagian === id}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md ${bagian === id ? 'bg-white shadow-sm text-slate-900 border border-slate-200' : 'text-slate-600 hover:text-slate-800'}`}>
                  {dot && <span className={`h-2.5 w-2.5 rounded-sm ${dot}`} />}{l}{id === divisi && id !== 'semua' && <span className="text-[10px] text-blue-700">(Anda)</span>}
                </button>
              ))}
            </div>
            {bagian !== 'semua' && (
              <button type="button" onClick={() => setFTim(fTim === bagian ? '' : bagian)} aria-pressed={fTim === bagian}
                className={`px-3 py-1.5 text-sm rounded-md border ${fTim === bagian ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}>
                Hanya yang menunggu {DIVISI[bagian]} ({(bagian === 'itas' ? ringkas.itas : ringkas.acc).toLocaleString('id-ID')})
              </button>
            )}
          </div>}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-slate-500">Tampilkan:</span>
            <div className="inline-flex rounded-lg border border-slate-300 p-0.5 bg-slate-50" role="group" aria-label="Cakupan data">
              {[['jalan', 'Sedang berjalan'], ['bulan', 'Per bulan (Tgl Order)'], ['semua', 'Semua']].map(([id, l]) => (
                <button key={id} type="button" onClick={() => setMode(id)} aria-pressed={mode === id}
                  className={`px-3 py-1.5 text-sm font-medium rounded-md ${mode === id ? 'bg-white shadow-sm text-blue-700 border border-slate-200' : 'text-slate-600 hover:text-slate-800'}`}>{l}</button>
              ))}
            </div>
            {mode === 'bulan' && <>
              <select className={sel} value={bulanIdx} onChange={(e) => setBulanIdx(+e.target.value)} aria-label="Bulan">
                {BULAN.map((b, i) => <option key={b} value={i}>{b}</option>)}
              </select>
              <select className={sel} value={tahun} onChange={(e) => setTahun(+e.target.value)} aria-label="Tahun">
                {tahunOptions.map((y) => <option key={y}>{y}</option>)}
              </select>
            </>}
          </div>
          <div className="flex flex-col lg:flex-row gap-3 lg:items-center">
            <div className="relative flex-1 max-w-xl">
              <Search className="h-5 w-5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari No. Order, perusahaan, customer, jenis proses, PIC, kode billing…"
                className="w-full pl-10 pr-9 py-2 border border-slate-300 rounded-lg text-sm" />
              {q && <button type="button" onClick={() => setQ('')} aria-label="Hapus pencarian" className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>}
            </div>
            <select className={sel} value={fStatus} onChange={(e) => setFStatus(e.target.value)} aria-label="Filter status">
              <option value="">Semua status</option>{STATUS.map((s) => <option key={s}>{s}</option>)}
            </select>
            <span className="text-sm text-slate-500 lg:ml-auto">Menampilkan <strong className="text-slate-800">{filtered.length.toLocaleString('id-ID')}</strong> order</span>
          </div>
          {/* Order menunggu di tahap mana */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-slate-500 mr-1">Menunggu tahap:</span>
            {TAHAP.filter((t) => t.id !== 'order' && (!tim || PENANGGUNG[t.tim] === tim)).map((t) => {
              const n = ringkas.tahap[t.id] || 0;
              const on = fTahap === t.id;
              return (
                <button key={t.id} type="button" onClick={() => { setFTahap(on ? '' : t.id); if (tim) setFTim(''); }} aria-pressed={on} disabled={!n && !on}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs border disabled:opacity-40 ${on ? 'bg-blue-600 border-blue-600 text-white' : TIM[t.tim].soft}`}>
                  {t.no}. {t.l} <strong className="tabular-nums">{n}</strong>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tabel bergaya template Excel */}
        <div ref={tableRef} className="bg-white rounded-xl border border-slate-200 overflow-hidden scroll-mt-4">
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse">
              <thead>
                <tr className="text-white text-[11px] font-semibold text-center">
                  <th className="bg-slate-700 px-2 py-1 border-r border-white/30" rowSpan={2}>Kemajuan</th>
                  {grupHeader(cols).map((g, i) => (
                    <th key={i} colSpan={g.n} className="px-2 py-1 border-r border-white/30" style={{ background: `#${g.gc}` }}>{g.g.trim()}</th>
                  ))}
                  <th className="bg-slate-700 px-2 py-1 sticky right-0" rowSpan={2}>Aksi</th>
                </tr>
                <tr className="text-white">
                  {cols.map((k) => <th key={k.f} className={th} style={{ background: `#${k.c}` }}>{k.l}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {orders === null && (
                  <tr><td colSpan={cols.length + 2} className="p-10 text-center text-slate-500"><Loader2 className="h-5 w-5 animate-spin inline mr-2" />Memuat order…</td></tr>
                )}
                {orders && rows.length === 0 && (
                  <tr><td colSpan={cols.length + 2} className="p-10 text-center text-slate-500">
                    <ClipboardList className="h-10 w-10 mx-auto text-slate-300 mb-2" />
                    {withPr.length ? 'Tidak ada order yang cocok dengan pencarian atau filter.'
                      : mode === 'jalan' ? 'Tidak ada order yang sedang berjalan. Klik “Input order baru” untuk menambah.'
                      : 'Belum ada order.'}
                  </td></tr>
                )}
                {rows.map((o) => {
                  const pr = o._pr;
                  const umur = o.status !== 'Finish' ? umurHari(o.tglOrder) : null;
                  return (
                    <tr key={o.id} className="hover:bg-blue-50 group cursor-pointer" onClick={() => setForm({ initial: { ...emptyOrder(), ...o }, editing: true })}>
                      <td className={`${td} min-w-[10rem]`}>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                            <div className={`h-full ${pr.pct === 100 ? 'bg-green-500' : 'bg-blue-500'}`} style={{ width: `${pr.pct}%` }} />
                          </div>
                          <span className="text-xs tabular-nums text-slate-500">{pr.selesai}/{pr.total}</span>
                        </div>
                        {pr.next && o.status !== 'Finish' && (
                          <span className={`mt-1 inline-block text-[11px] px-1.5 py-0.5 rounded border ${TIM[pr.next.tim].soft}`}>Menunggu: {pr.next.l}</span>
                        )}
                        {umur !== null && <p className={`mt-0.5 text-[11px] ${umur > 30 ? 'text-red-600 font-medium' : 'text-slate-400'}`}>{umur} hari sejak order</p>}
                      </td>
                      {cols.map((k) => (
                        <td key={k.f} className={`${td} ${k.cls ?? (TEKS.has(k.f) ? '' : 'whitespace-nowrap')}`}>
                          {k.f === 'status'
                            ? <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${STATUS_CLS[o.status] || STATUS_CLS['Blm Proses']}`}>{o.status}</span>
                            : TEKS.has(k.f) ? (o[k.f] || '-') : sel2(o[k.f])}
                        </td>
                      ))}
                      <td className="sticky right-0 bg-white group-hover:bg-blue-50 px-2 py-2 border-l border-slate-200" onClick={(e) => e.stopPropagation()}>
                        <div className="flex gap-1">
                          <button type="button" onClick={() => setForm({ initial: { ...emptyOrder(), ...o }, editing: true })} className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded" title="Edit order"><Edit2 className="h-4 w-4" /></button>
                          {isAdmin && <button type="button" onClick={() => hapus(o)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded" title="Hapus order"><Trash2 className="h-4 w-4" /></button>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {pageCount > 1 && <Pager page={page} pageCount={pageCount} total={filtered.length} onGo={goPage} pageSize={PAGE} />}
        </div>
      </main>

      <OrderForm open={!!form} initial={form?.initial} editing={!!form?.editing} onClose={() => setForm(null)} onSave={simpan} opsi={opsi} pasanganTKA={pasanganTKA} divisi={divisi} />
      {isAdmin && <ImporOrder open={importOpen} onClose={() => setImportOpen(false)} user={user} profile={profile} />}
    </div>
  );
}

function ImporOrder({ open, onClose, user, profile }) {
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
    try { setHasil(await bacaOrderExcel(await file.arrayBuffer())); } catch (e) { console.error(e); setErr('File tidak bisa dibaca. Pastikan memakai template Daily Order Proses Report (.xlsx).'); } finally { setBusy(false); }
  };
  const impor = async () => {
    // Baris dengan No. Order sama: pakai yang terakhir
    const map = new Map(); hasil.rows.forEach((r) => map.set(r.id, r));
    const list = [...map.values()];
    setBusy(true); setErr(''); setProg(0);
    try {
      for (let i = 0; i < list.length; i += 400) {
        const b = writeBatch(db);
        list.slice(i, i + 400).forEach((r) => b.set(doc(db, COLL, r.id), { ...bersihkan(r), ...jejak(user, true) }, { merge: true }));
        await b.commit();
        setProg(Math.min(i + 400, list.length));
      }
      catat(user, profile, 'impor', { jumlah: list.length, ringkas: `Order dari ${file?.name || 'Excel'}` });
      setSelesai(list.length);
    } catch (e) {
      setErr(e.code === 'permission-denied' ? 'Ditolak server. Pastikan Anda admin dan Firestore Rules terbaru sudah dipublish.' : e.message);
    } finally { setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex items-center justify-center min-h-screen px-4 py-8">
        <div className="fixed inset-0 bg-slate-900/50" aria-hidden="true" />
        <div className="relative bg-white rounded-xl shadow-xl w-full max-w-lg">
          <div className="px-6 py-4 border-b border-slate-100 flex justify-between">
            <div><h3 className="text-lg font-semibold">Impor order dari Excel</h3><p className="text-sm text-slate-500">Template Daily Order Proses Report, data mulai baris 6.</p></div>
            <button type="button" onClick={tutup} aria-label="Tutup" className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
          </div>
          <div className="px-6 py-5 space-y-4 bg-slate-50 rounded-b-xl">
            {!hasil && <>
              <input type="file" accept=".xlsx" onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="block w-full text-sm file:mr-3 file:py-2 file:px-3 file:rounded-md file:border-0 file:bg-blue-50 file:text-blue-700" />
              <div className="flex justify-end"><button type="button" disabled={!file || busy} onClick={baca} className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md disabled:opacity-50">{busy ? 'Membaca…' : 'Baca file'}</button></div>
            </>}
            {hasil && !selesai && <>
              <p className="text-sm text-slate-700">Ditemukan <strong>{hasil.rows.length}</strong> order di sheet “{hasil.sheet}”.
                {hasil.dilewati > 0 && ` Baris contoh (ORD-001) dilewati.`} Order dengan No. Order yang sama akan diperbarui, bukan digandakan.</p>
              {hasil.catatan.length > 0 && (
                <details className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
                  <summary className="cursor-pointer font-medium flex items-center gap-1.5"><AlertTriangle className="h-4 w-4" />{hasil.catatan.length} catatan</summary>
                  <ul className="mt-2 list-disc pl-5 space-y-0.5 max-h-40 overflow-y-auto">{hasil.catatan.map((c, i) => <li key={i}>{c}</li>)}</ul>
                </details>
              )}
              {prog !== null && <p className="text-sm text-slate-600">Menyimpan {prog}/{hasil.rows.length}…</p>}
              <div className="flex justify-between">
                <button type="button" disabled={busy} onClick={() => setHasil(null)} className="px-4 py-2 text-sm border border-slate-300 rounded-md bg-white">Pilih file lain</button>
                <button type="button" disabled={busy || !hasil.rows.length} onClick={impor} className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md disabled:opacity-50">{busy ? 'Mengimpor…' : `Impor ${hasil.rows.length} order`}</button>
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
