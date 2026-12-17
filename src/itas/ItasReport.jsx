import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Search, Upload, Download, Loader2, ClipboardList, X, AlertTriangle, CheckCircle2, Layers, AlarmClock, CalendarClock, FileText, Receipt, Wallet, ChevronRight, ChevronDown, LayoutList, FileDown, MapPin, User, Hourglass, Link2, Check, Users } from 'lucide-react';
import { collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, query, setDoc, where, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { BULAN } from '../lib/parseExcel';
import { norm } from '../lib/saran';
import { catat, jejak } from '../lib/log';
import { Pager, TanggalInput, fmt, pad, useEscTutup } from '../ui/shared';
import ItasForm from './ItasForm';
import { okTeks } from './ItasForm';
import { bacaItasExcel, unduhItasExcel } from './excel';
import {
  COLL, UNGU, KUNING, WARNA, TEMPLATE, TEMPAT_AWAL, HEAD_INFO, HEAD_ACC,
  emptyItas, penerimaOrder, tagihanOrder, ringkasTagihan, sisaTagihan, rupiah, bersihkan, orderId, ringkas, keadaan, barisBayar, barisKosong, terisi, peranItas, bolehUngu, bolehKuning, hariIni,
  berlakuOrder, tambahBulan, sisaHari, pecahNama,
} from './schema';

const PAGE = 25;
// Isi sel Accounting di tabel laporan: satu baris per tagihan
const angkaRp = (n) => (Number(n) || 0).toLocaleString('id-ID');
const tglAcc = (v) => (v === 'Tidak perlu' ? 'Tidak perlu' : terisi(v) ? fmt(v) : '00-00-00');
function SelAcc({ o, jenis, cetak }) {
  const t = tagihanOrder(o);
  if (!t.length) return <span className={cetak ? '' : 'text-slate-300'}>00-00-00</span>;
  const multi = t.length > 1;
  return t.map((x, i) => (
    <div key={x.id} className={i ? 'mt-1.5 pt-1.5 border-t border-dashed border-slate-200' : ''}>
      {multi && <div className="text-[12px] text-slate-500 truncate" title={x.proses}>{i + 1}. {x.proses || '—'}</div>}
      {jenis === 'quot' && <div className="whitespace-nowrap">{tglAcc(x.quotTgl)}</div>}
      {jenis === 'dp' && <>
        <div className="whitespace-nowrap" title="Invoice">{tglAcc(x.invTgl)}</div>
        {x.invNominal > 0 && <div className="font-semibold text-slate-800 tabular-nums text-[13px]" title={`Total invoice ${rupiah(x.invNominal)}`}>{angkaRp(x.invNominal)}</div>}
        <div className="whitespace-nowrap text-slate-500" title="Payment date">{tglAcc(x.dpTgl)}</div>
        {x.dpNominal > 0 && x.dpTgl !== 'Tidak perlu' && <div className="text-slate-600 tabular-nums text-[13px]" title={`Nominal payment ${rupiah(x.dpNominal)}`}>{angkaRp(x.dpNominal)}</div>}
      </>}
      {jenis === 'lunas' && <>
        <div className="whitespace-nowrap" title="Kirim inv. pelunasan">{terisi(x.lunasInvTgl) ? fmt(x.lunasInvTgl) : '—'}</div>
        {x.invNominal > 0 && !terisi(x.lunasTgl) && <div className="text-amber-700 font-semibold tabular-nums text-[13px]" title={`Sisa ${rupiah(sisaTagihan(x))}`}>Sisa<br />{angkaRp(sisaTagihan(x))}</div>}
        {terisi(x.lunasTgl) ? <div className="whitespace-nowrap"><span className="inline-block rounded bg-green-600 px-1.5 text-[12px] font-bold text-white">LUNAS</span> {fmt(x.lunasTgl)}</div> : <div className="text-slate-400">belum lunas</div>}
      </>}
    </div>
  ));
}
// ===== Sorot kata yang dicari =====
const CariCtx = React.createContext('');
const cocok = (t, q) => !!q && String(t || '').toLowerCase().includes(q);
function S({ t }) {
  const q = React.useContext(CariCtx);
  const s = String(t ?? '');
  if (!q || !s) return s;
  const low = s.toLowerCase(); const out = []; let i = 0; let k = 0;
  for (let j = low.indexOf(q); j >= 0; j = low.indexOf(q, i)) {
    if (j > i) out.push(s.slice(i, j));
    out.push(<mark key={k++} className="rounded-sm bg-yellow-300 text-inherit px-0.5 -mx-0.5">{s.slice(j, j + q.length)}</mark>);
    i = j + q.length;
  }
  out.push(s.slice(i));
  return <>{out}</>;
}
const barisCocok = (p, q) => !!q && [p.jenis, p.tempat, p.pic, p.remarks, p.status].some((v) => cocok(v, q));
const cel = 'px-1 py-2 text-[13px] leading-snug border-b border-r border-slate-200 align-top overflow-hidden break-words';
// Judul kolom (urutan sama dengan Excel), ditulis rapi agar mudah dibaca
const JUDUL = [
  { k: 'tglOrder', l: 'Tgl Order', w: 6 }, { k: 'perusahaan', l: 'Company', w: 8.5 }, { k: 'customer', l: 'Customer', w: 6.5 }, { k: 'noOrder', l: 'No Order', w: 5 },
  { k: 'quotTgl', l: 'Quotation', w: 6, acc: true }, { k: 'dp', l: 'DP (Inv / Pay)', w: 6, acc: true },
  { k: 'masaBerlaku', l: 'Masa Berlaku', w: 6.5 }, { k: 'jenis', l: 'Jenis Proses', w: 10 }, { k: 'tempat', l: 'Processing Place', w: 6.5 }, { k: 'pic', l: 'PIC', w: 4.5 },
  { k: 'tglMasuk', l: 'Tgl Dok Masuk', w: 6 }, { k: 'tglFinish', l: 'Tgl Dok Finish', w: 6.5 }, { k: 'status', l: 'Status', w: 5.5 }, { k: 'remarks', l: 'Remarks', w: 4.5 },
  { k: 'cv', l: 'Tgl CV', w: 6 }, { k: 'lunas', l: 'Pelunasan (Inv / Pay)', w: 6, acc: true },
];
const GRUP = [
  { l: 'Data Order', n: 4 }, { l: 'Quotation & DP', n: 2, acc: true }, { l: 'Rincian Proses', n: 8 }, { l: 'CV & Pelunasan', n: 2, acc: true },
];
const STATUS_CLS = {
  Selesai: 'bg-green-50 text-green-700 border-green-200', 'Dalam proses': 'bg-blue-50 text-blue-700 border-blue-200',
  Pending: 'bg-amber-50 text-amber-800 border-amber-200', Ditolak: 'bg-red-50 text-red-700 border-red-200', 'Belum proses': 'bg-slate-50 text-slate-600 border-slate-200',
};
const kosongAcc = (v) => (terisi(v) ? (v === 'Tidak perlu' ? <span className="text-[12.5px] text-slate-400">Tidak perlu</span> : fmt(v)) : <span className="text-slate-300 tabular-nums">00-00-00</span>);

export default function ItasReport({ user, profile, akses }) {
  const isAdmin = profile?.role === 'admin';
  const peran = peranItas(profile, akses);
  const bolehBuat = isAdmin || (akses ? !!akses.itasBuat : bolehUngu(peran));
  const now = new Date();
  const [mode, setMode] = useState('jalan');
  const hari = hariIni();
  const batasBerlaku = tambahBulan(hari, 3);
  const [berlakuN, setBerlakuN] = useState(null);
  const [bulanIdx, setBulanIdx] = useState(now.getMonth());
  const [tahun, setTahun] = useState(now.getFullYear());
  const periode = `${tahun}-${pad(bulanIdx + 1)}`;
  const [dari, setDari] = useState(hariIni());
  const [sampai, setSampai] = useState(hariIni());
  const [tglA, tglB] = dari <= sampai ? [dari, sampai] : [sampai, dari];
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [fokus, setFokus] = useState('');
  const [tampil, setTampil] = useState(() => {
    if (/^#itas\/laporan/.test(window.location.hash)) return 'laporan';
    try { return localStorage.getItem('woori:itasTampil') === 'laporan' ? 'laporan' : 'ringkas'; } catch { return 'ringkas'; }
  });
  const gantiTampil = (v) => {
    setTampil(v);
    try { localStorage.setItem('woori:itasTampil', v); window.history.replaceState(null, '', v === 'laporan' ? '#itas/laporan' : '#itas'); } catch { /* abaikan */ }
  };
  useEffect(() => {
    const f = () => { if (/^#itas\/laporan/.test(window.location.hash)) setTampil('laporan'); };
    window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f);
  }, []);
  const [linkOpen, setLinkOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [form, setForm] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [saran, setSaran] = useState(null);
  const tableRef = useRef(null);

  useEffect(() => {
    setOrders(null); setError('');
    const ref = collection(db, COLL);
    const qy = mode === 'jalan' ? query(ref, where('selesai', '==', false))
      : mode === 'bulan' ? query(ref, where('periode', '==', periode))
      : mode === 'tanggal' ? query(ref, where('tglOrder', '>=', tglA), where('tglOrder', '<=', tglB))
      : mode === 'berlaku' ? query(ref, where('berlaku', '>=', hari), where('berlaku', '<=', batasBerlaku)) : ref;
    return onSnapshot(qy, (s) => {
      const rows = s.docs.map((d) => ({ ...emptyItas(), ...d.data(), id: d.id }));
      if (mode === 'berlaku') rows.sort((a, b) => (a.berlaku || '').localeCompare(b.berlaku || '') || (a.noOrder || '').localeCompare(b.noOrder || ''));
      else rows.sort((a, b) => (b.tglOrder || '').localeCompare(a.tglOrder || '') || (b.noOrder || '').localeCompare(a.noOrder || ''));
      setOrders(rows);
    }, (e) => {
      setOrders([]);
      setError(e.code === 'permission-denied' ? 'Akses ditolak. Pastikan Firestore Rules terbaru sudah dipublish.' : `Gagal memuat data: ${e.message}`);
    });
  }, [mode, periode, tglA, tglB, hari, batasBerlaku]);
  // Jumlah order yang masa berlakunya berakhir dalam 3 bulan (untuk kartu)
  useEffect(() => onSnapshot(
    query(collection(db, COLL), where('berlaku', '>=', hari), where('berlaku', '<=', batasBerlaku)),
    (s) => setBerlakuN(s.size), () => setBerlakuN(0),
  ), [hari, batasBerlaku]);
  // Sekali per browser admin: isi kolom "berlaku" untuk order lama (dari masa berlaku order & hasil proses)
  useEffect(() => {
    if (!isAdmin) return;
    const KUNCI = 'woori:itasBerlakuV1';
    try { if (localStorage.getItem(KUNCI)) return; } catch { return; }
    (async () => {
      try {
        const snap = await getDocs(collection(db, COLL));
        const perlu = snap.docs.filter((d) => { const x = d.data(); return berlakuOrder(x) !== (x.berlaku || '') && (berlakuOrder(x) || 'berlaku' in x); });
        for (let i = 0; i < perlu.length; i += 300) {
          const b = writeBatch(db);
          perlu.slice(i, i + 300).forEach((d) => b.update(doc(db, COLL, d.id), { berlaku: berlakuOrder(d.data()), ...jejak(user, false) }));
          await b.commit();
        }
        localStorage.setItem(KUNCI, '1');
      } catch (e) { console.warn('Isi masa berlaku order lama gagal:', e?.code || e); }
    })();
  }, [isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setPage(0); }, [mode, periode, tglA, tglB, q, fokus]);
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
      penerima: gabung(all.map((o) => penerimaOrder(o))),
      jenisUtama: gabung(all.map((o) => o.jenisUtama), TEMPLATE.map((t) => t.nama)),
      prosesTagihan: gabung(all.flatMap((o) => (o.tagihan || []).map((t) => t.proses)), all.map((o) => (o.jenisUtama || '').replace(/\s+-\s+.*$/, '')), TEMPLATE.map((t) => t.nama)),
      jenis: gabung(rows.map((r) => r.jenis), TEMPLATE.flatMap((t) => t.rows.map((r) => r.jenis))),
      tempat: gabung(rows.map((r) => r.tempat), TEMPAT_AWAL),
      pic: gabung(rows.flatMap((r) => pecahNama(r.pic)), (saran?.pic || []).flatMap(pecahNama)),
    };
  }, [orders, saran]);

  const withR = useMemo(() => (orders || []).map((o) => ({ ...o, _r: ringkas(o) })), [orders]);
  const FOKUS = {
    lewat: { l: 'Lewat target', ic: AlarmClock, fn: (o) => o._r.lewat > 0, c: '#b91c1c' },
    hariini: { l: 'Target selesai hari ini', ic: CalendarClock, fn: (o) => o._r.hariini > 0, c: '#b45309' },
    quot: { l: 'Quotation belum dibuat', ic: FileText, fn: (o) => !tagihanOrder(o).some((x) => terisi(x.quotTgl)), c: '#854d0e', acc: true },
    cv: { l: 'Cash voucher belum diisi', ic: Receipt, fn: (o) => (o.proses || []).some((r) => barisBayar(r) && !terisi(o.cv?.[r.id])), c: '#854d0e', acc: true },
    lunas: { l: 'Menunggu pelunasan', ic: Wallet, fn: (o) => o._r.beres && !ringkasTagihan(o).lunas, c: '#854d0e', acc: true },
    selesai: { l: 'Order selesai', ic: CheckCircle2, fn: (o) => o._r.beres, c: '#15803d' },
  };
  const filtered = useMemo(() => {
    const t = q.toLowerCase().trim();
    return withR.filter((o) => {
      if (fokus && !FOKUS[fokus].fn(o)) return false;
      if (!t) return true;
      return ['noOrder', 'perusahaan', 'customer', 'jenisUtama', 'catatan'].some((f) => String(o[f] || '').toLowerCase().includes(t))
        || penerimaOrder(o).toLowerCase().includes(t)
        || (o.keluarga || []).some((k) => [k.nama, k.hubungan].some((v) => String(v || '').toLowerCase().includes(t)))
        || (o.proses || []).some((r) => [r.jenis, r.tempat, r.pic, r.remarks, r.status].some((v) => String(v || '').toLowerCase().includes(t)));
    });
  }, [withR, q, fokus]); // eslint-disable-line react-hooks/exhaustive-deps
  const hitung = (k) => withR.filter(FOKUS[k].fn).length;

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE));
  const rows = filtered.slice(page * PAGE, (page + 1) * PAGE);
  const goPage = (n) => { setPage(Math.min(pageCount - 1, Math.max(0, n))); tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };

  const buka = (o, prosesId) => setForm({ fokus: prosesId || '', initial: { ...emptyItas(), ...o, penerima: penerimaOrder(o), proses: [...(o.proses || [])], cv: { ...(o.cv || {}) } }, asli: o, editing: !!o.id });
  // Salin order: data order & langkah proses ikut, tanggal/status/accounting dikosongkan, No order diisi baru
  const salin = (o) => {
    const salinan = {
      ...emptyItas(), perusahaan: o.perusahaan, customer: o.customer, keluarga: (o.keluarga || []).map((k) => ({ ...k })), penerima: o.penerima, jenisUtama: o.jenisUtama, catatan: o.catatan,
      tglOrder: hariIni(),
      proses: (o.proses || []).map(({ jenis, tempat, pic, warna, hasil }) => barisKosong({ jenis, tempat, pic, warna, hasil })),
    };
    setForm({ initial: salinan, asli: null, editing: false, dari: o.noOrder });
  };
  const simpan = async (o) => {
    const editing = !!form?.editing;
    const asal = editing ? { ...emptyItas(), ...form.asli } : emptyItas();
    const src = { ...o };
    // Kolom tim lain tidak ikut berubah dari form ini
    if (!bolehUngu(peran)) { HEAD_INFO.forEach((k) => { src[k] = asal[k]; }); src.proses = asal.proses; src.keluarga = asal.keluarga; }
    if (!bolehKuning(peran)) { HEAD_ACC.forEach((k) => { src[k] = asal[k]; }); src.cv = asal.cv; src.tagihan = asal.tagihan; }
    const data = bersihkan(src);
    // Kolom turunan "berlaku" milik Tim Info: tim lain tidak mengubahnya
    if (!bolehUngu(peran)) { if (editing && 'berlaku' in (form.asli || {})) data.berlaku = form.asli.berlaku; else delete data.berlaku; }
    // Kolom kosong yang belum pernah ada di data lama tidak ditulis, agar tidak dianggap mengubah kolom tim lain
    if (editing) Object.keys(data).forEach((k) => { const v = data[k]; if (!(k in (form.asli || {})) && (v === '' || (Array.isArray(v) && !v.length))) delete data[k]; });
    let id = editing ? form.initial.id : orderId(data.noOrder);
    if (!id) throw new Error('No order wajib diisi.');
    if (!editing) {
      // Satu No Order boleh punya beberapa order (mis. ITAS + EPO): disimpan terpisah dengan akhiran -2, -3 …
      const dasar = id;
      for (let k = 2; (await getDoc(doc(db, COLL, id))).exists(); k++) {
        if (k === 2 && !window.confirm(`No order "${data.noOrder}" sudah dipakai order lain. Simpan sebagai order terpisah dengan No Order yang sama?`)) return;
        id = `${dasar}-${k}`;
      }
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

  const cariQ = q.trim().toLowerCase();
  const judulLaporan = (mode === 'jalan' ? 'Order sedang berjalan' : mode === 'bulan' ? `Order ${BULAN[bulanIdx]} ${tahun}`
    : mode === 'tanggal' ? (tglA === tglB ? `Order tanggal ${fmt(tglA)}` : `Order ${fmt(tglA)} s.d. ${fmt(tglB)}`)
    : mode === 'berlaku' ? `Masa berlaku berakhir ${fmt(hari)} s.d. ${fmt(batasBerlaku)}` : 'Semua order')
    + (fokus ? ` · ${FOKUS[fokus].l}` : '') + (q.trim() ? ` · cari “${q.trim()}”` : '');
  const cetakPdf = () => {
    const judul = document.title;
    document.title = `Daily Report ITAS ${hariIni()}`;
    window.print();
    setTimeout(() => { document.title = judul; }, 500);
  };
  const riwayat = useMemo(() => (orders || []).filter((o) => (o.proses || []).length), [orders]);
  const sel = 'py-2 pl-3 pr-8 border border-slate-300 rounded-lg bg-white text-sm';
  const tahunOptions = []; for (let y = now.getFullYear() + 1; y >= 2025; y--) tahunOptions.push(y);
  const peranTeks = {
    info: ['Tim Info', 'Anda mengisi data order dan rincian proses, dari tanggal order sampai proses selesai.', UNGU],
    acc: ['Accounting', 'Anda mengisi quotation, DP, cash voucher (Tgl CV), dan pelunasan.', KUNING],
    lihat: [{ itas: 'PIC ITAS', fin: 'Doc. Finish', lihat: 'Lihat saja' }[profile?.divisi] || 'Hanya lihat', 'Hanya lihat. Data diisi oleh Tim Info dan Accounting.', '#e2e8f0'],
    semua: isAdmin ? null : ['Semua bagian', 'Anda bisa mengisi semua kolom: data order, rincian proses, quotation, DP, cash voucher, dan pelunasan.', '#e2e8f0'],
  }[peran];
  const fokusList = Object.entries(FOKUS).filter(([, f]) => !f.acc || peran !== 'info');

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white shadow-sm border-b border-slate-200">
        <div className="max-w-[98%] mx-auto px-4 sm:px-6 py-4 flex flex-wrap justify-between items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-800 tracking-tight">DAILY REPORT <span className="text-blue-600">TEAM ITAS</span>
              {peranTeks && <span className="ml-2 align-middle text-xs font-semibold px-2 py-1 rounded text-slate-800 border border-[#8ab0ed]" style={{ background: peranTeks[2] }}>{peranTeks[0]}</span>}</h1>
            <p className="text-sm text-slate-500 mt-1">{peranTeks ? peranTeks[1] : 'Data order dan rincian proses diisi Tim Info. Quotation, DP, cash voucher, dan pelunasan diisi Accounting.'}</p>
            <div className="mt-3 inline-flex rounded-lg border border-slate-300 p-0.5 bg-slate-50" role="tablist" aria-label="Tampilan">
              {[['ringkas', 'Daftar order', LayoutList], ['laporan', 'Laporan (tabel lengkap)', FileText]].map(([id, l, Ic]) => (
                <button key={id} type="button" role="tab" onClick={() => gantiTampil(id)} aria-selected={tampil === id}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md ${tampil === id ? 'bg-white shadow-sm text-blue-700 border border-slate-200' : 'text-slate-600 hover:text-slate-800'}`}><Ic className="h-4 w-4" />{l}</button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <button type="button" onClick={() => setLinkOpen((v) => !v)} aria-expanded={linkOpen}
                className="inline-flex items-center px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-md">
                <Link2 className="h-4 w-4 mr-2" /> Link laporan
              </button>
              {linkOpen && <LinkLaporan onClose={() => setLinkOpen(false)} />}
            </div>
            <button type="button" onClick={() => unduhItasExcel(filtered)} disabled={!filtered.length}
              className="inline-flex items-center px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-md disabled:opacity-50">
              <Download className="h-4 w-4 mr-2" /> Unduh Excel
            </button>
            {isAdmin && (
              <button type="button" onClick={() => setImportOpen(true)} className="inline-flex items-center px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-md">
                <Upload className="h-4 w-4 mr-2" /> Impor Excel
              </button>
            )}
            {bolehBuat && bolehUngu(peran) && (
              <button type="button" onClick={() => buka({ ...emptyItas(), tglOrder: hariIni() })}
                className="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-md">
                <Plus className="h-5 w-5 mr-1.5" /> Order baru
              </button>
            )}
          </div>
        </div>
      </header>

      <CariCtx.Provider value={q.trim().toLowerCase()}>
      <main className="max-w-[98%] mx-auto px-4 sm:px-6 py-6 space-y-4">
        {error && <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</div>}

        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
          {[['', { l: mode === 'jalan' ? 'Order berjalan' : 'Semua order', c: '#1d4ed8', ic: Layers }], ...fokusList].map(([k, f]) => {
            const on = fokus === k;
            const n = k ? hitung(k) : withR.length;
            const Ic = f.ic;
            return (
              <button key={k || 'all'} type="button" onClick={() => setFokus(on || !k ? '' : k)} aria-pressed={on}
                className={`group text-left rounded-xl border bg-white p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${on ? 'border-blue-500 ring-2 ring-blue-500/30' : 'border-slate-200'}`}>
                <div className="flex items-center gap-2">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ background: `${f.c}14`, color: f.c }}><Ic className="h-4 w-4" /></span>
                  {f.acc && <span className="ml-auto text-[11.5px] font-semibold uppercase tracking-wide text-slate-400">Tugas Accounting</span>}
                </div>
                <p className="mt-2 text-[28px] leading-none font-bold tabular-nums" style={{ color: n || !k ? f.c : '#94a3b8' }}>{orders ? n : '…'}</p>
                <p className="mt-1 text-xs font-medium text-slate-500">{f.l}</p>
              </button>
            );
          })}
          {(() => {
            const on = mode === 'berlaku';
            return (
              <button type="button" onClick={() => { setFokus(''); setMode(on ? 'jalan' : 'berlaku'); }} aria-pressed={on}
                title={`Masa berlaku berakhir ${fmt(hari)} s.d. ${fmt(batasBerlaku)}`}
                className={`group text-left rounded-xl border bg-white p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${on ? 'border-rose-500 ring-2 ring-rose-500/30' : 'border-slate-200'}`}>
                <div className="flex items-center gap-2">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-rose-50 text-rose-700"><Hourglass className="h-4 w-4" /></span>
                  <span className="ml-auto text-[11.5px] font-semibold uppercase tracking-wide text-slate-400">≤ 3 bulan</span>
                </div>
                <p className="mt-2 text-[28px] leading-none font-bold tabular-nums" style={{ color: berlakuN ? '#be123c' : '#94a3b8' }}>{berlakuN ?? '…'}</p>
                <p className="mt-1 text-xs font-medium text-slate-500">Masa berlaku akan berakhir</p>
              </button>
            );
          })()}
        </div>

        <div className={`bg-white p-4 rounded-xl border border-slate-200 flex flex-col gap-3 ${mode === 'tanggal' || mode === 'berlaku' ? '' : 'xl:flex-row xl:items-center'}`}>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-300 p-0.5 bg-slate-50" role="group" aria-label="Cakupan data">
              {[['jalan', 'Sedang berjalan'], ['tanggal', 'Per tanggal'], ['bulan', 'Per bulan'], ['berlaku', 'Berakhir ≤ 3 bulan'], ['semua', 'Semua']].map(([id, l]) => (
                <button key={id} type="button" onClick={() => setMode(id)} aria-pressed={mode === id}
                  className={`px-3 py-1.5 text-sm font-medium rounded-md ${mode === id ? 'bg-white shadow-sm text-blue-700 border border-slate-200' : 'text-slate-600 hover:text-slate-800'}`}>{l}</button>
              ))}
            </div>
            {mode === 'tanggal' && (() => {
              const geser = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
              const cepat = [['Hari ini', 0, 0], ['Kemarin', 1, 1], ['7 hari', 6, 0], ['30 hari', 29, 0]];
              return <>
                <label className="inline-flex items-center gap-1.5 text-sm text-slate-600">Dari
                  <span className="w-40"><TanggalInput className="py-2 pl-3 border border-slate-300 rounded-lg bg-white text-sm" value={dari} onChange={(x) => x && setDari(x)} ariaLabel="Dari tanggal order" /></span></label>
                <label className="inline-flex items-center gap-1.5 text-sm text-slate-600">s.d.
                  <span className="w-40"><TanggalInput className="py-2 pl-3 border border-slate-300 rounded-lg bg-white text-sm" value={sampai} onChange={(x) => x && setSampai(x)} ariaLabel="Sampai tanggal order" /></span></label>
                <div className="inline-flex flex-wrap gap-1">
                  {cepat.map(([l, a, b]) => {
                    const aktif = tglA === geser(a) && tglB === geser(b);
                    return <button key={l} type="button" onClick={() => { setDari(geser(a)); setSampai(geser(b)); }}
                      className={`px-2.5 py-1 text-xs rounded-full border ${aktif ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}>{l}</button>;
                  })}
                </div>
              </>;
            })()}
            {mode === 'berlaku' && <span className="text-sm text-slate-600">Masa berlaku berakhir <b>{tglPendek(hari)}</b> s.d. <b>{tglPendek(batasBerlaku)}</b>, urut dari yang paling dekat</span>}
            {mode === 'bulan' && <>
              <select className={sel} value={bulanIdx} onChange={(e) => setBulanIdx(+e.target.value)} aria-label="Bulan">{BULAN.map((b, i) => <option key={b} value={i}>{b}</option>)}</select>
              <select className={sel} value={tahun} onChange={(e) => setTahun(+e.target.value)} aria-label="Tahun">{tahunOptions.map((y) => <option key={y}>{y}</option>)}</select>
            </>}
          </div>
          <div className="relative flex-1 max-w-xl min-w-[260px]">
            <Search className="h-5 w-5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input data-cari value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari no order, company, customer, jenis proses, PIC, remarks…"
              onKeyDown={(e) => { if (e.key === 'Escape' && q) { e.stopPropagation(); setQ(''); } }}
              className="w-full pl-10 pr-16 py-2 border border-slate-300 rounded-lg text-sm" />
            {!q && <kbd className="font-sans hidden sm:inline-flex absolute right-2 top-1/2 -translate-y-1/2 items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-400 pointer-events-none" title="Tekan Ctrl+F untuk langsung mencari">Ctrl F</kbd>}
            {q && <button type="button" onClick={() => setQ('')} aria-label="Hapus pencarian" className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 xl:ml-auto">
            <span className="inline-flex items-center gap-1"><i className="h-3 w-3 rounded-sm border border-[#8ab0ed]" style={{ background: UNGU }} /> Tim Info</span>
            <span className="inline-flex items-center gap-1"><i className="h-3 w-3 rounded-sm border border-[#8ab0ed]" style={{ background: KUNING }} /> Accounting</span>
            <span>Menampilkan <strong className="text-slate-800">{filtered.length}</strong> order</span>
            {tampil === 'laporan' && (
              <button type="button" onClick={cetakPdf} disabled={!filtered.length}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-md disabled:opacity-50">
                <FileDown className="h-4 w-4" /> Unduh PDF
              </button>
            )}
          </div>
        </div>

        {tampil === 'laporan' ? (
        <div id="laporan-cetak" ref={tableRef} className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden scroll-mt-4">
          <div className="flex flex-wrap items-end justify-between gap-2 px-4 py-3 border-b border-slate-200">
            <div>
              <p className="text-[12.5px] font-semibold tracking-wider text-slate-500">WOORI CONSULTING · TEAM ITAS</p>
              <h2 className="text-lg font-bold text-slate-900 leading-tight">DAILY REPORT TEAM ITAS</h2>
              <p className="text-sm text-slate-600">{judulLaporan} · {filtered.length} order</p>
            </div>
            <p className="text-xs text-slate-500 text-right">Dicetak {new Date().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}<br />oleh {profile?.nama || '-'}</p>
          </div>
          <div className="overflow-auto max-h-[75vh] cetak-lepas print:hidden">
            <table className="w-full min-w-[1380px] table-fixed border-separate border-spacing-0 text-slate-600">
              <colgroup>{JUDUL.map((j) => <col key={j.k} className={`c-${j.k}`} style={{ width: `${j.w}%` }} />)}</colgroup>
              <thead className="sticky top-0 z-[2]">
                <tr>
                  {GRUP.map((g) => (
                    <th key={g.l} colSpan={g.n} className="px-2 py-1.5 text-left text-[12px] font-semibold uppercase tracking-wider text-slate-600 border-b border-r border-[#8ab0ed] truncate" style={{ background: g.acc ? KUNING : UNGU }}>
                      <span className="inline-flex items-center gap-1.5"><i className={`h-1.5 w-1.5 rounded-full ${g.acc ? 'bg-sky-500' : 'bg-blue-700'}`} />{g.l}</span>
                    </th>
                  ))}
                </tr>
                <tr>
                  {JUDUL.map((j) => (
                    <th key={j.k} className="px-1.5 py-2 text-left text-[13px] font-semibold leading-tight text-slate-800 border-b-2 border-r border-[#8ab0ed] align-bottom"
                      style={{ background: j.acc ? KUNING : UNGU }}>{j.l}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {orders === null && <tr><td colSpan={18} className="p-10 text-center text-slate-500"><Loader2 className="h-5 w-5 animate-spin inline mr-2" />Memuat…</td></tr>}
                {orders && rows.length === 0 && (
                  <tr><td colSpan={18} className="p-10 text-center text-slate-500">
                    <ClipboardList className="h-10 w-10 mx-auto text-slate-300 mb-2" />
                    {withR.length ? 'Tidak ada order yang cocok.' : mode === 'jalan' ? 'Tidak ada order yang sedang berjalan.' : mode === 'berlaku' ? 'Tidak ada order yang masa berlakunya berakhir dalam 3 bulan.' : 'Belum ada data.'}
                  </td></tr>
                )}
              </tbody>
                {filtered.map((o) => {
                  const r = o._r;
                  const n = (o.proses || []).length;
                  const span = n + 1;
                  const gabung = `${cel} bg-white align-top`;
                  return (
                    <tbody key={o.id} className="cetak-grup">
                      <tr className="cursor-pointer group/o" onClick={() => buka(o)}>
                        <td rowSpan={span} className={`${gabung} border-t-2 border-t-slate-300 whitespace-nowrap`}>{fmt(o.tglOrder)}</td>
                        <td rowSpan={span} className={`${gabung} border-t-2 border-t-slate-300`}><span className="font-semibold text-slate-900"><S t={o.perusahaan} /></span></td>
                        <td rowSpan={span} className={`${gabung} border-t-2 border-t-slate-300`}><S t={o.customer} /><Keluarga o={o} /></td>
                        <td rowSpan={span} className={`${gabung} border-t-2 border-t-slate-300`}>
                          <span className="font-semibold text-blue-700 text-[14.5px] break-all"><S t={o.noOrder} /></span>
                          {n > 0 && <>
                            <div className="mt-2 h-1.5 w-full max-w-16 rounded-full bg-slate-200 overflow-hidden"><div className={`h-full rounded-full ${r.beres ? 'bg-green-500' : 'bg-blue-500'}`} style={{ width: `${r.pct}%` }} /></div>
                            <div className="mt-1 text-[12.5px] text-slate-500 tabular-nums">{r.selesai}/{n} selesai</div>
                          </>}
                        </td>
                        <td rowSpan={span} className={`${gabung} border-t-2 border-t-slate-300`}><SelAcc o={o} jenis="quot" /></td>
                        <td rowSpan={span} className={`${gabung} border-t-2 border-t-slate-300`}><SelAcc o={o} jenis="dp" /></td>
                        <td className={`${cel} border-t-2 border-t-slate-300 bg-slate-50 group-hover/o:bg-blue-50 text-center`}>
                          {terisi(o.masaBerlaku) && <span className="inline-block text-[13.5px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-800 text-white whitespace-nowrap" title="Masa berlaku order">{fmt(o.masaBerlaku)}</span>}
                          <SisaBerlaku o={o} kecil />
                        </td>
                        <td colSpan={8} className={`${cel} border-t-2 border-t-slate-300 bg-slate-50 group-hover/o:bg-blue-50`}>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <ChevronRight className="h-4 w-4 text-slate-400" />
                            <span className="font-semibold text-slate-900">{o.jenisUtama ? <S t={o.jenisUtama} /> : <span className="italic font-normal text-slate-400">Jenis proses belum diisi</span>}</span>
                            {penerimaOrder(o) && <span className="inline-flex items-center gap-1 text-[13.5px] px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-blue-800" title="Penerima order (PIC ITAS)"><User className="h-3 w-3" />Diterima <b><S t={penerimaOrder(o)} /></b></span>}
                            {o.okProses && <span className="text-[13.5px] px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700">{okTeks(o.okProses)}</span>}
                            {r.lewat > 0 && <span className="text-[12.5px] font-semibold px-2 py-0.5 rounded-md bg-red-50 text-red-700 border border-red-200">{r.lewat} lewat target</span>}
                            {r.hariini > 0 && <span className="text-[12.5px] font-semibold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">{r.hariini} selesai hari ini</span>}
                            {r.beres && <span className="text-[12.5px] font-semibold px-2 py-0.5 rounded-md bg-green-50 text-green-800 border border-green-200">Order selesai</span>}
                            {n === 0 && <span className="text-[13.5px] text-slate-400 italic">Belum ada rincian proses</span>}
                          </div>
                          {o.catatan && <p className="mt-1 ml-7 text-[13.5px] text-slate-500 line-clamp-2 whitespace-pre-line" title={o.catatan}><S t={o.catatan.replace(/\n/g, ' · ')} /></p>}
                        </td>
                        <td rowSpan={span} className={`${gabung} border-t-2 border-t-slate-300`}><SelAcc o={o} jenis="lunas" /></td>
                      </tr>
                      {(o.proses || []).map((p, i) => {
                        const kd = keadaan(p);
                        const bayar = barisBayar(p);
                        const w = WARNA[p.warna]?.bg;
                        return (
                          <tr key={p.id} className={`cursor-pointer hover:bg-blue-50/60 ${barisCocok(p, cariQ) ? 'bg-yellow-50' : ''}`} onClick={() => buka(o, p.id)} title="Buka proses ini">
                            <td className={`${cel} text-center`}>
                              {p.masaBerlaku ? <span className="text-[13.5px] font-semibold text-slate-800 whitespace-nowrap">{fmt(p.masaBerlaku)}</span>
                                : p.hasil ? <span className="inline-block text-[9.5px] font-bold leading-tight px-1 py-0.5 rounded bg-slate-800 text-white">HASIL<br />PROSES</span> : ''}
                            </td>
                            <td className={cel} style={w ? { background: w, boxShadow: 'inset 3px 0 0 rgba(0,0,0,.12)' } : undefined}>
                              <span className="inline-flex items-start gap-2">
                                <span className="mt-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-white/80 border border-slate-300 text-[11.5px] font-semibold text-slate-500">{i + 1}</span>
                                <span className={bayar ? 'text-green-700 font-medium' : 'text-slate-800'}><S t={p.jenis} /></span>
                              </span>
                            </td>
                            <td className={cel}><span className={bayar ? 'text-green-700' : ''}><S t={p.tempat} /></span></td>
                            <td className={cel}><S t={p.pic} /></td>
                            <td className={`${cel} whitespace-nowrap`}>{p.tglMasuk ? fmt(p.tglMasuk) : ''}</td>
                            <td className={`${cel} whitespace-nowrap`}>
                              {p.tglFinish && (kd === 'lewat' ? <span className="inline-block -mx-1 px-1 py-0.5 rounded-md bg-red-50 text-red-700 font-medium" title="Lewat target finish, status belum Selesai">{fmt(p.tglFinish)}</span>
                                : kd === 'hariini' ? <span className="inline-block -mx-1 px-1 py-0.5 rounded-md bg-amber-50 text-amber-800 font-medium" title="Target finish hari ini">{fmt(p.tglFinish)}</span>
                                : fmt(p.tglFinish))}
                            </td>
                            <td className={cel}>{p.status && <span className={`inline-block px-1.5 py-0.5 rounded-full text-[12.5px] font-medium border ${STATUS_CLS[p.status] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>{p.status}</span>}</td>
                            <td className={cel}><div className="line-clamp-3 text-[13.5px] whitespace-pre-line" title={p.remarks}><S t={p.remarks} /></div></td>
                            <td className={`${cel} whitespace-nowrap`} style={{ background: '#f5f9ff' }}>{terisi(o.cv?.[p.id]) ? fmt(o.cv[p.id]) : bayar && bolehKuning(peran) ? <span className="text-[12.5px] font-medium text-amber-700 whitespace-normal">belum diisi</span> : ''}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  );
                })}
            </table>
          </div>
          <TabelCetak rows={filtered} />
        </div>
        ) : (
        <div ref={tableRef} className="space-y-3 scroll-mt-4">
            {orders === null && <div className="p-10 text-center text-slate-500 bg-white rounded-xl border border-slate-200"><Loader2 className="h-5 w-5 animate-spin inline mr-2" />Memuat…</div>}
            {orders && rows.length === 0 && (
              <div className="p-10 text-center text-slate-500 bg-white rounded-xl border border-slate-200">
                <ClipboardList className="h-10 w-10 mx-auto text-slate-300 mb-2" />
                {withR.length ? 'Tidak ada order yang cocok.' : mode === 'jalan' ? 'Tidak ada order yang sedang berjalan.' : mode === 'berlaku' ? 'Tidak ada order yang masa berlakunya berakhir dalam 3 bulan.' : 'Belum ada data.'}
              </div>
            )}
            {rows.map((o, i) => <KartuOrder key={o.id} o={o} no={page * PAGE + i + 1} onBuka={(pid) => buka(o, pid)} peran={peran} />)}
            {pageCount > 1 && <div className="bg-white rounded-xl border border-slate-200"><Pager page={page} pageCount={pageCount} total={filtered.length} onGo={goPage} pageSize={PAGE} /></div>}
          </div>
        )}
        <p className="text-xs text-slate-500">Klik kartu order untuk membuka detailnya. Tanggal finish yang sudah lewat tetapi statusnya belum “Selesai” ditandai merah, dan yang jatuh hari ini ditandai kuning.</p>
      </main>
      </CariCtx.Provider>

      <ItasForm open={!!form} initial={form?.initial} editing={!!form?.editing} onClose={() => setForm(null)} onSave={simpan} opsi={opsi} peran={peran} riwayat={riwayat} onSalin={bolehBuat && bolehUngu(peran) ? salin : null} dariOrder={form?.dari} fokusProses={form?.fokus} onDelete={isAdmin && form?.editing ? () => hapus(form.initial).then((ok) => ok && setForm(null)) : null} />
      {isAdmin && <ImporItas open={importOpen} onClose={() => setImportOpen(false)} user={user} profile={profile} />}
    </div>
  );
}

// Keluarga TKA di sel Customer (abu-abu seperti di Excel)
function Keluarga({ o }) {
  const k = o.keluarga || [];
  if (!k.length) return null;
  return (
    <div className="mt-1 space-y-0.5">
      {k.map((x, i) => (
        <div key={i} className="rounded px-1 bg-slate-200/80 text-slate-700 text-[13px] leading-snug">
          <S t={x.nama} />{x.hubungan && <span className="text-slate-500 text-[12px]"> · {x.hubungan}</span>}
        </div>
      ))}
    </div>
  );
}
// Penanda masa berlaku yang akan berakhir dalam 3 bulan
function SisaBerlaku({ o, kecil }) {
  const b = berlakuOrder(o);
  if (!b) return null;
  const n = sisaHari(b);
  if (n < 0 || n > 92) return null;
  const teks = n === 0 ? 'Berakhir hari ini' : `Berakhir ${n} hari lagi`;
  if (kecil) return <div className={`mt-1 text-[12px] font-semibold ${n <= 30 ? 'text-red-700' : 'text-amber-700'}`}>{teks}</div>;
  return <Chip c={n <= 30 ? 'red' : 'amber'} title={`Masa berlaku s.d. ${tglPendek(b)}`}>{teks}</Chip>;
}
// Link untuk membuka laporan lengkap (perlu login; akun "lihat" tidak bisa mengubah data)
function LinkLaporan({ onClose }) {
  const url = `${window.location.origin}${window.location.pathname}#itas/laporan`;
  const [disalin, setDisalin] = useState(false);
  const ref = useRef(null);
  useEscTutup(true, onClose);
  const salin = async () => {
    try { await navigator.clipboard.writeText(url); setDisalin(true); }
    catch { ref.current?.select(); }
  };
  return (
    <div className="absolute right-0 top-full mt-2 z-30 w-[22rem] max-w-[90vw] rounded-xl border border-slate-200 bg-white p-4 shadow-xl text-left">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold text-slate-800">Link laporan Daily Report ITAS</p>
        <button type="button" onClick={onClose} aria-label="Tutup" className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
      </div>
      <p className="mt-1 text-[13px] text-slate-500">Membuka laporan lengkap: bisa dicari dan diunduh PDF. Penerima tetap login dengan akunnya sendiri; akun divisi PIC ITAS hanya bisa melihat, tidak bisa mengubah.</p>
      <div className="mt-3 flex gap-2">
        <input ref={ref} readOnly value={url} onFocus={(e) => e.target.select()} className="inp text-[13px] flex-1 min-w-0" aria-label="Link laporan" />
        <button type="button" onClick={salin} className="inline-flex items-center gap-1 px-3 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium whitespace-nowrap">
          {disalin ? <><Check className="h-4 w-4" /> Disalin</> : 'Salin'}
        </button>
      </div>
    </div>
  );
}

// ===== Tampilan ringkas: satu kartu per order =====
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const tglPendek = (v) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
  return m ? `${+m[3]} ${BLN[+m[2] - 1]} ${m[1]}` : (v || '');
};
function Chip({ c = 'slate', children, title }) {
  const cls = {
    slate: 'bg-slate-100 text-slate-700', red: 'bg-red-50 text-red-700', amber: 'bg-amber-50 text-amber-800',
    green: 'bg-green-50 text-green-700', blue: 'bg-blue-50 text-blue-700', sky: 'bg-sky-50 text-sky-800',
  }[c];
  const dot = { slate: 'bg-slate-400', red: 'bg-red-500', amber: 'bg-amber-500', green: 'bg-green-500', blue: 'bg-blue-500', sky: 'bg-sky-500' }[c];
  return <span title={title} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13.5px] font-semibold whitespace-nowrap ${cls}`}><i className={`h-1.5 w-1.5 rounded-full ${dot}`} />{children}</span>;
}
// Versi cetak/PDF: tata letak seperti Excel (tanpa sel gabung) supaya halaman terisi penuh
function TabelCetak({ rows }) {
  const td = 'border border-slate-300 px-1 py-0.5 align-top';
  return (
    <table className="hidden print:table w-full table-fixed border-collapse text-slate-800">
      <colgroup>{JUDUL.map((j) => <col key={j.k} className={`c-${j.k}`} style={{ width: `${j.w}%` }} />)}</colgroup>
      <thead>
        <tr>{JUDUL.map((j) => <th key={j.k} className="border border-slate-400 px-1 py-1 text-left font-semibold" style={{ background: j.acc ? KUNING : UNGU }}>{j.l}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((o) => {
          const r = o._r;
          const cat = [penerimaOrder(o) && `Diterima: ${penerimaOrder(o)}`, o.okProses && okTeks(o.okProses), r.lewat ? `${r.lewat} lewat target` : '', r.beres ? 'Semua proses selesai' : ''].filter(Boolean).join(' · ');
          return (
            <React.Fragment key={o.id}>
              <tr style={{ background: '#f1f5f9', borderTop: '2px solid #475569' }}>
                <td className={`${td} whitespace-nowrap`}>{fmt(o.tglOrder)}</td>
                <td className={`${td} font-semibold`}><S t={o.perusahaan} /></td>
                <td className={td}><S t={o.customer} />{(o.keluarga || []).map((k, i) => <div key={i} style={{ background: '#d9d9d9', marginTop: 2, padding: '0 2px' }}><S t={k.nama} />{k.hubungan ? ` (${k.hubungan})` : ''}</div>)}</td>
                <td className={`${td} font-semibold`} style={{ color: '#1d4ed8' }}><S t={o.noOrder} /><br /><span style={{ color: '#64748b', fontWeight: 400 }}>{r.selesai}/{(o.proses || []).length} selesai</span></td>
                <td className={td}><SelAcc o={o} jenis="quot" cetak /></td>
                <td className={td}><SelAcc o={o} jenis="dp" cetak /></td>
                <td className={`${td} text-center font-semibold whitespace-nowrap`}>{terisi(o.masaBerlaku) ? fmt(o.masaBerlaku) : ''}</td>
                <td className={td} colSpan={8}>
                  <b>{o.jenisUtama ? <S t={o.jenisUtama} /> : '—'}</b>{cat && <> · {cat}</>}
                  {o.catatan && <div style={{ color: '#475569' }}><S t={o.catatan.replace(/\n/g, ' · ')} /></div>}
                </td>
                <td className={td}><SelAcc o={o} jenis="lunas" cetak /></td>
              </tr>
              {(o.proses || []).map((p, i) => {
                const kd = keadaan(p);
                const cv = o.cv?.[p.id];
                return (
                  <tr key={p.id}>
                    <td className={td} colSpan={6} />
                    <td className={`${td} text-center font-semibold`}>{p.masaBerlaku ? fmt(p.masaBerlaku) : p.hasil ? 'HASIL PROSES' : ''}</td>
                    <td className={td} style={{ background: WARNA[p.warna]?.bg || undefined, color: barisBayar(p) ? '#15803d' : undefined }}>{i + 1}. <S t={p.jenis} /></td>
                    <td className={td}><S t={p.tempat} /></td>
                    <td className={td}><S t={p.pic} /></td>
                    <td className={`${td} whitespace-nowrap`}>{p.tglMasuk ? fmt(p.tglMasuk) : ''}</td>
                    <td className={`${td} whitespace-nowrap`} style={kd === 'lewat' ? { color: '#b91c1c', fontWeight: 600 } : undefined}>{p.tglFinish ? fmt(p.tglFinish) : ''}</td>
                    <td className={td}><S t={p.status} /></td>
                    <td className={`${td} whitespace-pre-line`}><S t={p.remarks} /></td>
                    <td className={td}>{terisi(cv) ? fmt(cv) : ''}</td>
                    <td className={td} />
                  </tr>
                );
              })}
            </React.Fragment>
          );
        })}
      </tbody>
    </table>
  );
}

function KartuOrder({ o, no, onBuka, peran }) {
  const q = React.useContext(CariCtx);
  const adaCocok = (o.proses || []).some((p) => barisCocok(p, q));
  const [buka, setBuka] = useState(false);
  const [semua, setSemua] = useState(false);
  // Saat mencari, rincian order yang cocok otomatis terbuka dan menampilkan semua proses
  useEffect(() => { if (adaCocok) { setBuka(true); setSemua(true); } else if (q) { setBuka(false); } }, [q, adaCocok]);
  const r = o._r;
  const proses = o.proses || [];
  const berjalan = proses.filter((p) => p.status !== 'Selesai' && p.status !== 'Ditolak');
  const tampilProses = semua || !berjalan.length ? proses : berjalan;
  const okT = /^\d{4}-\d{2}-\d{2}$/.test(o.okProses || '') ? `OK proses ${tglPendek(o.okProses)}` : (o.okProses || '').replace(/^\*/, '');
  const belumCv = proses.filter((p) => barisBayar(p) && !terisi(o.cv?.[p.id])).length;
  const tAcc = (v) => (v === 'Tidak perlu' ? 'tidak perlu' : terisi(v) ? tglPendek(v) : '—');
  return (
    <article className={`bg-white rounded-xl border shadow-sm transition hover:shadow-md ${r.lewat ? 'border-red-200' : 'border-slate-200 hover:border-blue-300'}`}>
      <div className="flex gap-3 sm:gap-4 p-4 cursor-pointer" onClick={() => onBuka()}>
        <span className="hidden sm:grid h-9 w-9 shrink-0 place-items-center rounded-full bg-blue-50 text-blue-700 text-sm font-bold">{no}</span>
        <div className="min-w-0 flex-1 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0">
            <p className="text-[14.5px] text-slate-500 truncate">
              <span className="font-semibold text-blue-700"><S t={o.noOrder} /></span>
              {okT && <> · {okT}</>}
              {o.tglOrder && <span className="hidden sm:inline"> · order {tglPendek(o.tglOrder)}</span>}
              {penerimaOrder(o) && <> · diterima <b className="text-slate-700"><S t={penerimaOrder(o)} /></b></>}
              {berlakuOrder(o) && <> · berlaku s.d. <b className="text-slate-700">{tglPendek(berlakuOrder(o))}</b></>}
            </p>
            <h3 className="mt-0.5 text-[17px] sm:text-[18.5px] font-bold uppercase tracking-tight text-slate-900 leading-snug break-words">{o.perusahaan ? <S t={o.perusahaan} /> : '—'}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14.5px]">
              {o.customer && <span className="text-slate-700 font-medium"><S t={o.customer} /></span>}
              {(o.keluarga || []).length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 text-[13px]" title={(o.keluarga || []).map((k) => `${k.nama}${k.hubungan ? ` (${k.hubungan})` : ''}`).join(', ')}>
                  <Users className="h-3.5 w-3.5" />+ {(o.keluarga || []).map((k, i) => <React.Fragment key={i}>{i ? ', ' : ''}<S t={k.nama} />{k.hubungan ? <span className="text-slate-500"> ({k.hubungan})</span> : ''}</React.Fragment>)}
                </span>
              )}
              {o.jenisUtama && <span className="uppercase text-slate-500 break-words">{o.customer ? '· ' : ''}<S t={o.jenisUtama} /></span>}
              <span className="rounded-full bg-blue-50 text-blue-700 px-2 py-0.5 text-[13px] font-semibold">{proses.length} sub-proses</span>
            </div>
            {o.catatan && <p className="mt-1 text-[13.5px] text-slate-500 line-clamp-1" title={o.catatan}><S t={o.catatan.replace(/\n/g, ' · ')} /></p>}
          </div>
          <div className="flex flex-col items-start md:items-end gap-2 md:min-w-[17rem]">
            <div className="flex items-center gap-2 w-full md:w-auto">
              <span className="text-[14.5px] text-slate-500 tabular-nums whitespace-nowrap">{r.selesai}/{proses.length} selesai</span>
              <div className="h-1.5 flex-1 md:w-32 md:flex-none rounded-full bg-slate-200 overflow-hidden"><div className={`h-full rounded-full ${r.beres ? 'bg-green-500' : 'bg-blue-500'}`} style={{ width: `${r.pct}%` }} /></div>
            </div>
            <div className="flex flex-wrap gap-1.5 md:justify-end">
              <SisaBerlaku o={o} />
              {r.lewat > 0 && <Chip c="red">{r.lewat} lewat target</Chip>}
              {r.hariini > 0 && <Chip c="amber">{r.hariini} selesai hari ini</Chip>}
              {berjalan.length > 0 && <Chip c="amber">{berjalan.length} proses berjalan</Chip>}
              {r.beres && <Chip c="green">Order selesai</Chip>}
              {peran !== 'info' && !terisi(o.quotTgl) && <Chip c="sky" title="Tugas Accounting">Quotation belum dibuat</Chip>}
              {peran !== 'info' && belumCv > 0 && <Chip c="sky" title="Tugas Accounting">{belumCv} cash voucher belum diisi</Chip>}
              {(() => { const rt = ringkasTagihan(o); return rt.ada && (rt.lunas ? <Chip c="green" title="Semua tagihan lunas">Lunas</Chip>
                : rt.total > 0 && <Chip c="amber" title={`Total ${rupiah(rt.total)} · DP ${rupiah(rt.dp)}`}>Sisa {rupiah(rt.sisa)}</Chip>); })()}
              {peran !== 'info' && r.beres && !ringkasTagihan(o).lunas && <Chip c="sky" title="Tugas Accounting">Menunggu pelunasan</Chip>}
            </div>
            {proses.length > 0 && (
              <button type="button" onClick={(e) => { e.stopPropagation(); setBuka((v) => !v); }} aria-expanded={buka}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-[14.5px] font-semibold text-blue-700 hover:bg-blue-50">
                {buka ? 'Tutup rincian' : berjalan.length ? `Lihat ${berjalan.length} proses berjalan` : `Lihat ${proses.length} proses`}
                <ChevronDown className={`h-4 w-4 transition ${buka ? 'rotate-180' : ''}`} />
              </button>
            )}
          </div>
        </div>
      </div>
      {buka && (
        <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3 rounded-b-xl">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mb-2 text-[13.5px] text-slate-500">
            {tagihanOrder(o).length === 0 && <span>Accounting: belum ada tagihan</span>}
            {tagihanOrder(o).map((x) => (
              <span key={x.id} className="inline-flex flex-wrap items-center gap-x-1.5">
                <b className="text-slate-700">{x.proses || 'Tagihan'}</b>
                <span>quotation {tAcc(x.quotTgl)}</span>·<span>invoice {tAcc(x.invTgl)}{x.invNominal > 0 && <> <b className="text-slate-700">{rupiah(x.invNominal)}</b></>}</span>
                ·<span>DP {tAcc(x.dpTgl)}{x.dpNominal > 0 && x.dpTgl !== 'Tidak perlu' && <> <b className="text-slate-700">{rupiah(x.dpNominal)}</b></>}</span>
                ·{terisi(x.lunasTgl) ? <span className="rounded bg-green-600 px-1.5 text-[12px] font-bold text-white">LUNAS {tAcc(x.lunasTgl)}</span> : <span>sisa <b className="text-amber-700">{rupiah(sisaTagihan(x))}</b></span>}
              </span>
            ))}
            {berjalan.length > 0 && berjalan.length < proses.length && (
              <button type="button" onClick={() => setSemua((v) => !v)} className="ml-auto font-semibold text-blue-700 hover:underline">
                {semua ? `Tampilkan yang berjalan saja (${berjalan.length})` : `Tampilkan semua proses (${proses.length})`}
              </button>
            )}
          </div>
          <ol className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white overflow-hidden">
            {tampilProses.map((p) => {
              const idx = proses.indexOf(p) + 1;
              const kd = keadaan(p);
              const bayar = barisBayar(p);
              const w = WARNA[p.warna]?.bg;
              const cv = o.cv?.[p.id];
              return (
                <li key={p.id} className={`grid gap-x-3 gap-y-1 px-3 py-2.5 text-[14.5px] sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.1fr)_auto] sm:items-center cursor-pointer hover:bg-blue-50/50 ${barisCocok(p, q) ? 'bg-yellow-50' : ''}`} onClick={() => onBuka(p.id)} title="Buka proses ini"
                  style={w ? { boxShadow: `inset 4px 0 0 ${w}` } : undefined}>
                  <div className="flex items-start gap-2 min-w-0">
                    <span className="mt-px grid h-5 min-w-5 place-items-center rounded-full bg-slate-100 text-[12px] font-semibold text-slate-500">{idx}</span>
                    <div className="min-w-0">
                      <p className={`font-semibold break-words ${bayar ? 'text-green-700' : 'text-slate-800'}`}>{p.jenis ? <S t={p.jenis} /> : '—'}
                        {p.hasil && <span className="ml-1.5 align-middle rounded bg-slate-800 px-1.5 py-px text-[9.5px] font-bold text-white">HASIL{p.masaBerlaku ? ` · s.d. ${tglPendek(p.masaBerlaku)}` : ''}</span>}
                      </p>
                      {p.remarks && <p className="text-[13.5px] text-slate-500 line-clamp-2 whitespace-pre-line" title={p.remarks}><S t={p.remarks} /></p>}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-slate-600 pl-7 sm:pl-0">
                    {p.tempat && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-slate-400" /><S t={p.tempat} /></span>}
                    {p.pic && <span className="inline-flex items-center gap-1"><User className="h-3.5 w-3.5 text-slate-400" /><S t={p.pic} /></span>}
                  </div>
                  <div className="text-slate-600 pl-7 sm:pl-0 whitespace-nowrap">
                    <span className="text-slate-400">Masuk</span> {p.tglMasuk ? tglPendek(p.tglMasuk) : '—'}
                    <span className="text-slate-400"> · Finish</span>{' '}
                    <span className={kd === 'lewat' ? 'font-semibold text-red-700' : kd === 'hariini' ? 'font-semibold text-amber-700' : ''}>{p.tglFinish ? tglPendek(p.tglFinish) : '—'}</span>
                    {terisi(cv) && <span className="block text-[13px] text-sky-700">CV {/^\d{4}-/.test(cv) ? tglPendek(cv) : cv}</span>}
                  </div>
                  <div className="pl-7 sm:pl-0 sm:text-right">
                    {p.status ? <span className={`inline-block px-1.5 py-0.5 rounded-full text-[12.5px] font-medium border ${STATUS_CLS[p.status] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>{p.status}</span>
                      : <span className="text-[13.5px] text-slate-400">Status belum diisi</span>}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </article>
  );
}

function ImporItas({ open, onClose, user, profile }) {
  const [file, setFile] = useState(null);
  const [hasil, setHasil] = useState(null);
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState(null);
  const [err, setErr] = useState('');
  const [selesai, setSelesai] = useState(0);
  useEscTutup(open, () => tutup());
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
        <div className="fixed inset-0 bg-slate-900/50" aria-hidden="true" />
        <div className="relative bg-white rounded-xl shadow-xl w-full max-w-lg">
          <div className="px-6 py-4 border-b border-slate-100 flex justify-between">
            <div><h3 className="text-lg font-semibold">Impor Daily Report ITAS</h3><p className="text-sm text-slate-500">Format TEST DAILY atau laporan per perusahaan (mis. TSPMFF).</p></div>
            <button type="button" onClick={tutup} aria-label="Tutup" className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
          </div>
          <div className="px-6 py-5 space-y-4 bg-slate-50 rounded-b-xl">
            {!hasil && <>
              <input type="file" accept=".xlsx" onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="block w-full text-sm file:mr-3 file:py-2 file:px-3 file:rounded-md file:border-0 file:bg-blue-50 file:text-blue-700" />
              <div className="flex justify-end"><button type="button" disabled={!file || busy} onClick={baca} className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-md disabled:opacity-50">{busy ? 'Membaca…' : 'Baca file'}</button></div>
            </>}
            {hasil && !selesai && <>
              <p className="text-sm text-slate-700">Ditemukan <strong>{hasil.orders.length}</strong> order dengan <strong>{hasil.barisProses}</strong> baris proses di sheet “{hasil.sheet}”{hasil.format === 'perusahaan' ? ' (format laporan per perusahaan)' : ''}. Order yang sudah ada dengan nomor yang sama akan diganti dengan isi file.</p>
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
