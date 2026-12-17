import React, { useState, useEffect, useMemo, useRef } from 'react';
import { AlertTriangle, CheckCircle2, CalendarDays, Layers, RefreshCw, Loader2, Plus, Edit2, Trash2, X, Search, FileText, Upload, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Settings as SettingsIcon, LogOut, ClipboardList, Table2 } from 'lucide-react';
import { collection, doc, setDoc, deleteDoc, onSnapshot, query, where, getDoc, getDocs, arrayUnion } from 'firebase/firestore';
import { auth, db, isConfigured } from './firebase';
import { BULAN } from './lib/parseExcel';
import ImportModal from './ImportModal';
import AuthGate from './auth/AuthGate';
import SettingsModal from './auth/Settings';
import PilihBahasa from './i18n/PilihBahasa';
import Combobox from './Combobox';
import { buildSaran, SARAN_FIELDS, norm, SEP } from './lib/saran';
import { catat, jejak } from './lib/log';
import { Field, Pager, DateOrText, TanggalInput, pad, todayISO, fmt, useEscTutup } from './ui/shared';
// Daily Order Proses disembunyikan sementara (kode & data tetap ada). Untuk mengaktifkan lagi:
// buka baris import ini dan baris 'order' di MODUL.
// import OrderReport from './orders/OrderReport';
import ItasReport from './itas/ItasReport';
import { rapikanAkses, aksesPengguna } from './auth/akses';

const COLLECTION = 'documents';
const PAGE_SIZE = 100;


// Kolom yang wajib terisi agar satu baris dianggap "lengkap".
// Nama TKA tidak wajib karena sebagian dokumen memang milik perusahaan (tanpa TKA).
const WAJIB = [
  { f: 'dueDate', l: 'Due Date' },
  { f: 'noOrder', l: 'No Order' },
  { f: 'namaPerusahaan', l: 'Nama Perusahaan' },
  { f: 'namaDokumen', l: 'Nama Dokumen' },
  { f: 'pic', l: 'PIC' },
  { f: 'remark', l: 'Remark' },
  { f: 'tanggalPengecekan', l: 'Tgl Pengecekan' },
  { f: 'tanggalKirimEmail', l: 'Tgl Kirim Email' },
];
const kosong = (v) => { const t = String(v ?? '').trim(); return !t || t === '-' || t === '—'; };
const kurangDari = (d) => WAJIB.filter((w) => kosong(d[w.f]));

const emptyForm = () => {
  const now = new Date();
  return {
    tanggal: todayISO(), bulan: BULAN[now.getMonth()], tahun: now.getFullYear(),
    noOrder: '', dueDate: '', namaPerusahaan: '', namaTKA: '', namaDokumen: '', pic: '',
    remark: 'By Inbox', tanggalPengecekan: '', tanggalKirimEmail: '', catatan: '',
  };
};

function remarkStyle(remark) {
  const t = (remark || '').toLowerCase();
  if (t.includes('inbox')) return 'bg-blue-100 text-blue-800 border-blue-200';
  if (t.includes('email')) return 'bg-green-100 text-green-800 border-green-200';
  if (t.includes('wa')) return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  if (t.includes('asli')) return 'bg-amber-100 text-amber-800 border-amber-200';
  return 'bg-slate-100 text-slate-800 border-slate-200';
}

export default function App() {
  return <AuthGate>{(ctx) => <Shell {...ctx} />}</AuthGate>;
}

const MODUL = [
  { id: 'docfinish', label: 'Daily Report Doc. Finish', icon: FileText },
  // { id: 'order', label: 'Daily Order Proses', icon: ClipboardList },
  { id: 'itas', label: 'Daily Report ITAS', icon: Table2 },
];

// Kerangka aplikasi: pindah modul, pengaturan, dan kunci
function Shell(ctx) {
  const { user, profile, settings, logout } = ctx;
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [modul, setModul] = useState(() => {
    const h = window.location.hash;
    if (/^#itas/.test(h)) return 'itas';
    if (/^#docfinish/.test(h)) return 'docfinish';
    try { return localStorage.getItem('woori:modul') || 'docfinish'; } catch { return 'docfinish'; }
  });
  const pilih = (m) => {
    setModul(m);
    try { localStorage.setItem('woori:modul', m); window.history.replaceState(null, '', `#${m}`); } catch { /* abaikan */ }
  };
  // Ctrl+F (⌘F di Mac) langsung ke kotak cari data. Saat form/jendela terbuka, Ctrl+F browser biasa tetap dipakai.
  useEffect(() => {
    const f = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'f') return;
      if (document.querySelector('.fixed.inset-0.z-50, [role="dialog"]')) return;
      const el = [...document.querySelectorAll('input[data-cari]')].find((x) => x.offsetParent !== null);
      if (!el) return;
      e.preventDefault();
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el.focus({ preventScroll: true }); el.select();
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);
  // Link langsung: #itas, #itas/laporan, #docfinish
  useEffect(() => {
    const f = () => { const h = window.location.hash; if (/^#itas/.test(h)) setModul('itas'); else if (/^#docfinish/.test(h)) setModul('docfinish'); };
    window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f);
  }, []);
  // Hak akses per divisi (Pengaturan → Hak akses, disimpan di meta/akses)
  const [aksesSemua, setAksesSemua] = useState(() => rapikanAkses(null));
  useEffect(() => onSnapshot(doc(db, 'meta', 'akses'),
    (s) => setAksesSemua(rapikanAkses(s.exists() ? s.data() : null)),
    () => { /* rules lama: pakai bawaan */ }), []);
  const akses = aksesPengguna(profile, aksesSemua);
  const divisi = profile?.role === 'admin' ? 'semua' : (profile?.divisi || 'semua');
  const modulTersedia = MODUL.filter((m) => (m.id === 'docfinish' ? akses.docfinish !== 'tidak' : m.id === 'itas' ? akses.itas !== 'tidak' : true));
  const modulAktif = modulTersedia.some((m) => m.id === modul) ? modul : modulTersedia[0]?.id;
  const labelTim = { itas: ['ITAS Team', '#2E75B6'], acc: ['Accounting', '#ED7D31'], info: ['Tim Info', '#C026D3'], fin: ['Doc. Finish', '#5B4F9C'] }[divisi];
  return (
    <div className="min-h-screen bg-slate-50">
      <nav className="bg-slate-900 text-slate-200">
        <div className="max-w-[95%] mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center gap-x-4 gap-y-1 py-1.5">
          <span className="text-sm font-semibold text-white mr-2">Woori ITAS</span>
          {labelTim && <span className="text-xs font-semibold px-2 py-0.5 rounded text-white" style={{ background: labelTim[1] }}>{labelTim[0]}</span>}
          <div className="flex flex-wrap gap-1 flex-1" role="tablist" aria-label="Modul">
            {modulTersedia.map((m) => (
              <button key={m.id} type="button" role="tab" aria-selected={modulAktif === m.id} onClick={() => pilih(m.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm ${modulAktif === m.id ? 'bg-white text-slate-900 font-medium' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}>
                <m.icon className="h-4 w-4" /> {m.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <PilihBahasa gelap />
            <button type="button" onClick={() => setIsSettingsOpen(true)} title="Pengaturan"
              className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-md text-sm text-slate-200 hover:bg-slate-800">
              <SettingsIcon className="h-4 w-4" />
              <span className="hidden sm:inline max-w-[10rem] truncate">{profile?.nama || user.email}</span>
            </button>
            <button type="button" onClick={() => logout()} title="Kunci / keluar" aria-label="Kunci aplikasi"
              className="inline-flex items-center px-2.5 py-1.5 rounded-md text-slate-200 hover:bg-slate-800">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </nav>
      {!modulAktif ? (
        <div className="max-w-md mx-auto mt-16 bg-white border border-slate-200 rounded-xl p-6 text-center text-slate-600">
          Akun Anda belum diberi akses ke modul apa pun. Hubungi admin untuk mengatur hak akses divisi Anda.
        </div>
      ) : modulAktif === 'itas' ? <ItasReport {...ctx} akses={akses} /> : <DocFinish {...ctx} akses={akses} />}
      <SettingsModal open={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} user={user} profile={profile} settings={settings} logout={logout} akses={aksesSemua} />
    </div>
  );
}

function DocFinish({ user, profile, akses }) {
  const isAdmin = profile?.role === 'admin';
  const bolehIsi = isAdmin || akses?.docfinish === 'isi';
  const [status, setStatus] = useState(isConfigured ? 'connecting' : 'not-configured');
  const [errorMsg, setErrorMsg] = useState('');

  const now = new Date();
  const [tahun, setTahun] = useState(now.getFullYear());
  const [bulanIdx, setBulanIdx] = useState(now.getMonth());
  const periode = `${tahun}-${pad(bulanIdx + 1)}`;

  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(false);

  // Mode "Semua bulan": seluruh data dimuat sekali (sesuai permintaan), lalu dicari/difilter di browser
  const [semua, setSemua] = useState(false);
  const [allDocs, setAllDocs] = useState(null);
  const [allLoading, setAllLoading] = useState(false);
  const [allLoadedAt, setAllLoadedAt] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterTanggal, setFilterTanggal] = useState('');
  const [page, setPage] = useState(0);
  const [hanyaKurang, setHanyaKurang] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState(emptyForm());

  // Daftar saran untuk form input (meta/saran)
  const [saran, setSaran] = useState(null);

  // 2. Muat data satu bulan saja (hemat kuota baca Firebase)
  useEffect(() => {
    if (!user) return;
    setLoading(true);
    const q = query(collection(db, COLLECTION), where('periode', '==', periode));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const rows = snapshot.docs.map((d) => ({ ...d.data(), id: d.id }));
      // Tanggal terbaru di atas; dalam satu hari, urutan sesuai Excel
      rows.sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || '') || a.id.localeCompare(b.id));
      setDocuments(rows);
      setStatus('live');
      setLoading(false);
    }, (error) => {
      console.error('Firestore error:', error);
      setStatus('error');
      setErrorMsg(error.code === 'resource-exhausted'
        ? 'Kuota baca Firebase hari ini sudah habis (paket gratis). Coba lagi besok, atau aktifkan paket Blaze.'
        : 'Tidak bisa membaca database. Periksa Firestore Rules dan konfigurasi Firebase.');
      setLoading(false);
    });
    return () => unsubscribe();
  }, [user, periode]);

  useEffect(() => { setPage(0); }, [searchTerm, filterTanggal, periode, hanyaKurang, semua]);

  // 3. Muat daftar saran. Jika belum ada, dibuat sekali dari seluruh data.
  const loadSaran = async () => {
    try {
      const ref = doc(db, 'meta', 'saran');
      const snap = await getDoc(ref);
      if (snap.exists()) { setSaran(snap.data()); return; }
      const all = await getDocs(collection(db, COLLECTION));
      if (all.empty) { setSaran({}); return; }
      const built = buildSaran(all.docs.map((d) => d.data()));
      await setDoc(ref, built);
      setSaran(built);
    } catch (e) {
      console.error('Gagal memuat saran:', e);
      setSaran({});
    }
  };
  useEffect(() => { if (user) loadSaran(); }, [user]);

  // Gabungkan saran tersimpan + data bulan yang sedang tampil
  const opsi = useMemo(() => {
    const res = {};
    SARAN_FIELDS.forEach((f) => {
      const base = (saran && saran[f]) || [];
      const seen = new Set(base.map(norm));
      const extra = [];
      documents.forEach((d) => {
        const v = (d[f] || '').trim();
        if (v && !seen.has(norm(v))) { seen.add(norm(v)); extra.push(v); }
      });
      res[f] = [...base, ...extra];
    });
    return res;
  }, [saran, documents]);

  // Peta perusahaan -> daftar TKA, dan TKA -> perusahaan
  const pasangan = useMemo(() => {
    const byP = new Map(); const byT = new Map();
    const add = (p, t) => {
      if (!p || !t) return;
      const kp = norm(p); const kt = norm(t);
      if (!byP.has(kp)) byP.set(kp, []);
      if (!byP.get(kp).some((x) => norm(x) === kt)) byP.get(kp).push(t);
      if (!byT.has(kt)) byT.set(kt, new Set());
      byT.get(kt).add(p);
    };
    ((saran && saran.pasangan) || []).forEach((s) => { const [p, t] = s.split(SEP); add(p, t); });
    documents.forEach((d) => add(d.namaPerusahaan, d.namaTKA));
    return { byP, byT };
  }, [saran, documents]);

  const setField = (name) => (v) => setFormData((prev) => ({ ...prev, [name]: v }));

  // --- FILTERING ---
  const loadAll = async () => {
    if (!user) return;
    setAllLoading(true);
    try {
      const snap = await getDocs(collection(db, COLLECTION));
      setAllDocs(snap.docs.map((d) => ({ ...d.data(), id: d.id })));
      setAllLoadedAt(new Date());
    } catch (e) {
      console.error('Gagal memuat semua data:', e);
      alert(e.code === 'resource-exhausted'
        ? 'Kuota baca Firebase hari ini sudah habis. Pencarian semua bulan belum bisa dipakai sampai besok.'
        : 'Gagal memuat semua data: ' + e.message);
      setSemua(false);
    } finally {
      setAllLoading(false);
    }
  };
  const pilihSemua = (on) => {
    setSemua(on);
    setFilterTanggal('');
    if (on && !allDocs && !allLoading) loadAll();
  };

  // Sumber data tabel: satu bulan (live) atau semua bulan.
  // Data bulan yang sedang tersambung live menggantikan salinan lamanya di daftar "semua".
  const sourceDocs = useMemo(() => {
    if (!semua) return documents;
    if (!allDocs) return [];
    const rows = allDocs.filter((d) => d.periode !== periode).concat(documents);
    return rows.sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || '') || a.id.localeCompare(b.id));
  }, [semua, allDocs, documents, periode]);
  const scopeLabel = semua ? 'semua bulan' : `${BULAN[bulanIdx]} ${tahun}`;

  const tanggalList = useMemo(() => [...new Set(sourceDocs.map((d) => d.tanggal).filter(Boolean))].sort().reverse(), [sourceDocs]);

  const filtered = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return sourceDocs.filter((d) => {
      if (filterTanggal && d.tanggal !== filterTanggal) return false;
      if (hanyaKurang && !kurangDari(d).length) return false;
      if (!q) return true;
      return [d.namaPerusahaan, d.namaTKA, d.noOrder, d.namaDokumen, d.pic, d.remark, d.catatan]
        .some((v) => (v || '').toLowerCase().includes(q));
    });
  }, [sourceDocs, searchTerm, filterTanggal, hanyaKurang]);

  // Rekap kelengkapan untuk bulan (dan tanggal) yang dipilih
  const kelengkapan = useMemo(() => {
    const scope = sourceDocs.filter((d) => !filterTanggal || d.tanggal === filterTanggal);
    const perKolom = {};
    let kurang = 0;
    scope.forEach((d) => {
      const m = kurangDari(d);
      if (m.length) kurang++;
      m.forEach((w) => { perKolom[w.l] = (perKolom[w.l] || 0) + 1; });
    });
    const total = scope.length;
    const pct = total ? Math.floor(((total - kurang) / total) * 1000) / 10 : 100;
    return { total, kurang, lengkap: total - kurang, pct, perKolom };
  }, [sourceDocs, filterTanggal]);
  useEffect(() => { if (hanyaKurang && kelengkapan.kurang === 0) setHanyaKurang(false); }, [hanyaKurang, kelengkapan.kurang]);

  const tableRef = useRef(null);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const goPage = (n) => {
    const next = Math.min(pageCount - 1, Math.max(0, n));
    if (next === page) return;
    setPage(next);
    tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const pageRows = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const showSubmit = pageRows.some((d) => d.submitDok);
  const showCatatan = pageRows.some((d) => d.catatan);

  // --- HANDLERS ---
  const openNew = () => {
    const f = emptyForm();
    f.bulan = BULAN[bulanIdx]; f.tahun = tahun;
    setFormData(f); setEditingId(null); setIsModalOpen(true); awalForm.current = JSON.stringify(f);
  };
  // Form hanya tertutup lewat tombol ✕ / Batal; kalau ada isian yang belum disimpan, minta konfirmasi
  const awalForm = useRef('');
  const tutupForm = () => {
    if (JSON.stringify(formData) !== awalForm.current && !window.confirm('Ada isian yang belum disimpan. Tutup form tanpa menyimpan?')) return;
    setIsModalOpen(false);
  };
  useEscTutup(isModalOpen, () => tutupForm());
  const openEdit = (d) => {
    const f = { ...emptyForm(), ...d };
    setFormData(f); awalForm.current = JSON.stringify(f);
    setEditingId(d.id); setIsModalOpen(true);
  };
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user) return;
    const belum = kurangDari(formData);
    if (belum.length && !window.confirm(
      `Data belum lengkap (${WAJIB.length - belum.length}/${WAJIB.length} kolom terisi).\n\nBelum diisi: ${belum.map((w) => w.l).join(', ')}.\n\nTetap simpan sekarang dan lengkapi nanti?`
    )) return;
    const bIdx = BULAN.indexOf(formData.bulan);
    const th = Number(formData.tahun) || now.getFullYear();
    const per = `${th}-${pad(bIdx + 1)}`;
    const docId = editingId || `${per}_${formData.tanggal || 'tanpa-tanggal'}_m${Date.now()}`;
    const { id, ...rest } = formData;
    const data = { ...rest, tahun: th, periode: per };
    Object.keys(data).forEach((k) => { if (typeof data[k] === 'string') data[k] = data[k].trim(); });
    if (!data.catatan) delete data.catatan;
    Object.assign(data, jejak(user, !editingId));
    try {
      await setDoc(doc(db, COLLECTION, docId), data);
      catat(user, profile, editingId ? 'ubah' : 'tambah', {
        docId, ringkas: [data.noOrder, data.namaPerusahaan, data.namaTKA, data.namaDokumen].filter(Boolean).join(' · '),
      });
      setAllDocs((all) => (all ? [...all.filter((x) => x.id !== docId), { ...data, id: docId }] : all));
      setIsModalOpen(false); setEditingId(null);
      // Tambahkan nilai baru ke daftar saran
      const baru = {};
      SARAN_FIELDS.forEach((f) => {
        const v = data[f];
        if (v && !opsi[f].some((o) => norm(o) === norm(v))) baru[f] = arrayUnion(v);
      });
      if (data.namaPerusahaan && data.namaTKA) baru.pasangan = arrayUnion(`${data.namaPerusahaan}${SEP}${data.namaTKA}`);
      if (Object.keys(baru).length) {
        setDoc(doc(db, 'meta', 'saran'), baru, { merge: true })
          .then(() => getDoc(doc(db, 'meta', 'saran')).then((s) => s.exists() && setSaran(s.data())))
          .catch((e) => console.error('Gagal memperbarui saran:', e));
      }
      if (per !== periode && !semua) { setTahun(th); setBulanIdx(bIdx); }
    } catch (error) {
      console.error('Error saving to Firebase:', error);
      alert(error.code === 'permission-denied'
        ? 'Data ditolak server: akses Anda tidak aktif atau isi data tidak sesuai format (mis. teks terlalu panjang).'
        : 'Gagal menyimpan data: ' + error.message);
    }
  };

  const handleDelete = async (d) => {
    if (!user) return;
    if (!window.confirm(`Hapus dokumen ${d.noOrder || ''} — ${d.namaTKA || d.namaPerusahaan || ''}? Data yang dihapus tidak bisa dikembalikan.`)) return;
    try {
      await deleteDoc(doc(db, COLLECTION, d.id));
      catat(user, profile, 'hapus', {
        docId: d.id, ringkas: [d.tanggal, d.noOrder, d.namaPerusahaan, d.namaTKA, d.namaDokumen].filter(Boolean).join(' · '),
      });
      setAllDocs((all) => (all ? all.filter((x) => x.id !== d.id) : all));
    } catch (error) {
      console.error('Error deleting from Firebase:', error);
      alert(error.code === 'permission-denied' ? 'Hanya admin yang boleh menghapus data.' : 'Gagal menghapus data: ' + error.message);
    }
  };

  const tahunOptions = [];
  for (let y = now.getFullYear() + 1; y >= 2025; y--) tahunOptions.push(y);

  const th = 'px-3 py-3 text-left text-xs font-bold text-slate-800 uppercase tracking-wider border-r border-[#8ab0ed] whitespace-nowrap';
  const td = 'px-3 py-2.5 text-sm text-slate-600 border-r border-slate-200 align-top';

  return (
    <div className="min-h-screen bg-slate-50 font-sans">
      <header className="bg-white shadow-sm border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-[95%] mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div>
              <h1 className="text-2xl font-bold text-slate-800 tracking-tight">
                DAILY REPORT <span className="text-blue-600">DOC. FINISH</span>
              </h1>
              <p className="text-sm text-slate-500 mt-1 flex items-center gap-2">
                Divisi Doc. Finish
                <span className="inline-flex items-center gap-1.5 text-xs">
                  <span className={`h-2 w-2 rounded-full ${status === 'live' ? 'bg-green-500' : status === 'connecting' ? 'bg-slate-400' : 'bg-red-500'}`} />
                  {status === 'live' ? 'Tersinkron' : status === 'connecting' ? 'Menghubungkan…' : 'Tidak tersambung'}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
              <button
                onClick={() => setIsImportOpen(true)}
                disabled={!user}
                className="inline-flex items-center px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-md shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Upload className="h-4 w-4 mr-2" /> Impor Excel
              </button>
              )}
              {bolehIsi && <button
                onClick={openNew}
                disabled={!user}
                className="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-md shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Plus className="h-5 w-5 mr-2" /> Input Data Baru
              </button>}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-[95%] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {status === 'not-configured' && (
          <div className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            Konfigurasi Firebase belum diisi. Salin <code>.env.example</code> menjadi <code>.env</code> lalu isi nilainya (lihat README).
          </div>
        )}
        {status === 'error' && (
          <div className="mb-6 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800">{errorMsg}</div>
        )}

        {/* Toolbar */}
        <div className="mb-6 bg-white p-4 rounded-xl shadow-sm border border-slate-100">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className="text-sm text-slate-500 mr-1">Tampilkan data:</span>
            <div className="inline-flex rounded-lg border border-slate-300 p-0.5 bg-slate-50" role="group" aria-label="Cakupan data">
              <button type="button" onClick={() => pilihSemua(false)} aria-pressed={!semua}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md ${!semua ? 'bg-white shadow-sm text-blue-700 border border-slate-200' : 'text-slate-600 hover:text-slate-800'}`}>
                <CalendarDays className="h-4 w-4" /> Per bulan
              </button>
              <button type="button" onClick={() => pilihSemua(true)} aria-pressed={semua}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md ${semua ? 'bg-white shadow-sm text-blue-700 border border-slate-200' : 'text-slate-600 hover:text-slate-800'}`}>
                <Layers className="h-4 w-4" /> Semua bulan &amp; tanggal
              </button>
            </div>
            {semua && (
              <span className="inline-flex items-center gap-2 text-xs text-slate-500">
                {allLoading ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Memuat semua data…</>
                  : allLoadedAt && <>Dimuat {allLoadedAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</>}
                {!allLoading && (
                  <button type="button" onClick={loadAll} className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 font-medium">
                    <RefreshCw className="h-3.5 w-3.5" /> Muat ulang
                  </button>
                )}
              </span>
            )}
          </div>
          <div className="flex flex-col lg:flex-row justify-between lg:items-center gap-4">
          <div className="flex flex-col sm:flex-row flex-wrap gap-3 flex-1">
            <div className="relative w-full sm:max-w-sm">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="h-5 w-5 text-slate-400" />
              </div>
              <input
                type="text"
                data-cari
                onKeyDown={(e) => { if (e.key === 'Escape' && searchTerm) { e.stopPropagation(); setSearchTerm(''); } }}
                placeholder={semua ? 'Cari di semua bulan: perusahaan, TKA, no order…' : 'Cari perusahaan, TKA, no order, dokumen, PIC…'}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="block w-full pl-10 pr-16 py-2 border border-slate-300 rounded-lg bg-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 sm:text-sm"
              />
              {!searchTerm && <kbd className="font-sans hidden sm:inline-flex absolute right-2 top-1/2 -translate-y-1/2 items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-medium text-slate-400 pointer-events-none" title="Tekan Ctrl+F untuk langsung mencari">Ctrl F</kbd>}
            </div>
            {!semua && <>
            <select value={bulanIdx} onChange={(e) => { setBulanIdx(Number(e.target.value)); setFilterTanggal(''); }}
              className="py-2 pl-3 pr-8 border border-slate-300 rounded-lg bg-white sm:text-sm">
              {BULAN.map((b, i) => <option key={b} value={i}>{b}</option>)}
            </select>
            <select value={tahun} onChange={(e) => { setTahun(Number(e.target.value)); setFilterTanggal(''); }}
              className="py-2 pl-3 pr-8 border border-slate-300 rounded-lg bg-white sm:text-sm">
              {tahunOptions.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
            </>}
            <select value={filterTanggal} onChange={(e) => setFilterTanggal(e.target.value)}
              className="py-2 pl-3 pr-8 border border-slate-300 rounded-lg bg-white sm:text-sm">
              <option value="">Semua tanggal</option>
              {tanggalList.map((t) => <option key={t} value={t}>{fmt(t)}</option>)}
            </select>
          </div>
          <div className="text-sm text-slate-500 whitespace-nowrap">
            {loading || allLoading ? 'Memuat…' : <>Menampilkan <span className="font-semibold text-slate-800">{filtered.length.toLocaleString('id-ID')}</span> dokumen{semua && ' dari semua bulan'}</>}
          </div>
          </div>
          {!semua && searchTerm.trim() && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-600 bg-blue-50 border border-blue-100 rounded-lg px-3 py-2">
              <span>Pencarian “<strong>{searchTerm.trim()}</strong>” saat ini hanya di {BULAN[bulanIdx]} {tahun}.</span>
              <button type="button" onClick={() => pilihSemua(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-sm font-medium rounded-md bg-blue-600 text-white hover:bg-blue-700">
                <Layers className="h-4 w-4" /> Cari di semua bulan &amp; tanggal
              </button>
            </div>
          )}
        </div>

        {/* Kelengkapan data */}
        {!loading && !allLoading && kelengkapan.total > 0 && (
          <div className={`mb-6 rounded-xl border p-4 ${kelengkapan.kurang ? 'bg-amber-50 border-amber-200' : 'bg-green-50 border-green-200'}`}>
            <div className="flex flex-col md:flex-row md:items-center gap-3 justify-between">
              <div className="flex items-start gap-2">
                {kelengkapan.kurang
                  ? <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                  : <CheckCircle2 className="h-5 w-5 text-green-600 shrink-0 mt-0.5" />}
                <div className="text-sm">
                  {kelengkapan.kurang ? (
                    <p className="text-amber-900">
                      <strong>{kelengkapan.kurang.toLocaleString('id-ID')} dokumen belum lengkap</strong> di {filterTanggal ? fmt(filterTanggal) : scopeLabel}.
                      {' '}Kolom kosong ditandai <span className="inline-block px-1.5 rounded bg-amber-100 border border-amber-300 text-amber-800 text-xs">Belum diisi</span>.
                    </p>
                  ) : (
                    <p className="text-green-900"><strong>Semua data lengkap</strong> untuk {filterTanggal ? fmt(filterTanggal) : scopeLabel}.</p>
                  )}
                  {kelengkapan.kurang > 0 && (
                    <p className="mt-1 text-xs text-amber-800">
                      {Object.entries(kelengkapan.perKolom).sort((a, b) => b[1] - a[1])
                        .map(([l, n]) => `${l}: ${n.toLocaleString('id-ID')}`).join(' · ')}
                    </p>
                  )}
                </div>
              </div>
              {kelengkapan.kurang > 0 && (
                <button type="button" onClick={() => setHanyaKurang((v) => !v)}
                  className={`shrink-0 px-3 py-1.5 text-sm font-medium rounded-md border ${hanyaKurang ? 'bg-amber-600 border-amber-600 text-white hover:bg-amber-700' : 'bg-white border-amber-300 text-amber-800 hover:bg-amber-100'}`}>
                  {hanyaKurang ? 'Tampilkan semua' : `Tampilkan yang belum lengkap (${kelengkapan.kurang.toLocaleString('id-ID')})`}
                </button>
              )}
            </div>
            <div className="mt-3 flex items-center gap-3">
              <div className="flex-1 h-2.5 rounded-full bg-white/80 border border-black/5 overflow-hidden"
                role="progressbar" aria-valuenow={kelengkapan.pct} aria-valuemin={0} aria-valuemax={100} aria-label="Kelengkapan data">
                <div className={`h-full transition-all ${kelengkapan.pct === 100 ? 'bg-green-500' : kelengkapan.pct >= 90 ? 'bg-amber-500' : 'bg-red-500'}`}
                  style={{ width: `${kelengkapan.pct}%` }} />
              </div>
              <span className="text-sm font-semibold tabular-nums text-slate-800 w-28 text-right">
                {kelengkapan.pct.toLocaleString('id-ID')}% lengkap
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">{kelengkapan.lengkap.toLocaleString('id-ID')} dari {kelengkapan.total.toLocaleString('id-ID')} dokumen terisi lengkap</p>
          </div>
        )}

        {/* Tabel */}
        <div ref={tableRef} className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden scroll-mt-24">
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse">
              <thead className="bg-[#a4c2f4]">
                <tr>
                  <th className={th}>Tanggal</th>
                  <th className={`${th} text-center`}>No</th>
                  {showSubmit && <th className={th}>Submit Dok</th>}
                  <th className={th}>Due Date</th>
                  <th className={th}>No Order</th>
                  <th className={th}>Nama Perusahaan</th>
                  <th className={th}>Nama TKA</th>
                  <th className={th}>Nama Dokumen</th>
                  <th className={th}>PIC</th>
                  <th className={th}>Remark</th>
                  <th className={th}>Tgl Pengecekan</th>
                  <th className={th}>Tgl Kirim Email</th>
                  {showCatatan && <th className={th}>Catatan</th>}
                  <th className="sticky right-0 z-[1] bg-[#a4c2f4] px-3 py-3 text-center text-xs font-bold text-slate-800 uppercase tracking-wider border-l border-[#8ab0ed] shadow-[-4px_0_6px_-4px_rgba(0,0,0,0.15)]">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pageRows.length > 0 ? pageRows.map((d) => { const miss = kurangDari(d); return (
                  <tr key={d.id} className={`transition-colors group ${miss.length ? 'bg-amber-50/60 hover:bg-amber-50' : 'hover:bg-blue-50'}`}>
                    <td className={`${td} whitespace-nowrap ${miss.length ? 'border-l-4 border-l-amber-400' : ''}`}
                      title={miss.length ? `Belum diisi: ${miss.map((w) => w.l).join(', ')}` : undefined}>{fmt(d.tanggal)}</td>
                    <td className={`${td} text-center`}>{d.no || '-'}</td>
                    {showSubmit && <td className={`${td} whitespace-nowrap`}>{fmt(d.submitDok)}</td>}
                    <td className={`${td} whitespace-nowrap`}>{kosong(d.dueDate) ? <BelumDiisi /> : fmt(d.dueDate)}</td>
                    <td className={`${td} font-semibold text-blue-700 min-w-[7rem] max-w-[14rem] break-words`}>{kosong(d.noOrder) ? <BelumDiisi /> : d.noOrder}</td>
                    <td className={`${td} text-slate-900 font-medium min-w-[10rem]`}>{kosong(d.namaPerusahaan) ? <BelumDiisi /> : d.namaPerusahaan}</td>
                    <td className={td}>{d.namaTKA || '-'}</td>
                    <td className={td}>{kosong(d.namaDokumen) ? <BelumDiisi /> : d.namaDokumen}</td>
                    <td className={`${td} whitespace-nowrap`}>{kosong(d.pic) ? <BelumDiisi /> : d.pic}</td>
                    <td className={`${td} min-w-[7rem] max-w-[14rem]`}>
                      {!kosong(d.remark)
                        ? <span className={`inline-block px-2 py-0.5 rounded-md text-xs font-medium border ${remarkStyle(d.remark)}`}>{d.remark}</span>
                        : <BelumDiisi />}
                    </td>
                    <td className={`${td} whitespace-nowrap`}>{kosong(d.tanggalPengecekan) ? <BelumDiisi /> : fmt(d.tanggalPengecekan)}</td>
                    <td className={`${td} whitespace-nowrap`}>{kosong(d.tanggalKirimEmail) ? <BelumDiisi /> : fmt(d.tanggalKirimEmail)}</td>
                    {showCatatan && <td className={`${td} italic`}>{d.catatan || ''}</td>}
                    <td className={`sticky right-0 z-[1] ${miss.length ? 'bg-amber-50 group-hover:bg-amber-100' : 'bg-white group-hover:bg-blue-50'} px-2 py-2.5 text-center border-l border-slate-200 shadow-[-4px_0_6px_-4px_rgba(0,0,0,0.15)]`}>
                      <div className="flex justify-center gap-1">
                        {bolehIsi && <button onClick={() => openEdit(d)} className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded" title="Edit data">
                          <Edit2 className="h-4 w-4" />
                        </button>}
                        {isAdmin && <button onClick={() => handleDelete(d)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded" title="Hapus data">
                          <Trash2 className="h-4 w-4" />
                        </button>}
                      </div>
                    </td>
                  </tr>
                ); }) : (
                  <tr>
                    <td colSpan={14} className="px-6 py-12 text-center text-slate-500">
                      <FileText className="mx-auto h-10 w-10 text-slate-300 mb-3" />
                      {loading || allLoading ? 'Memuat data…'
                        : sourceDocs.length ? 'Tidak ada dokumen yang cocok dengan pencarian.'
                        : semua ? 'Belum ada data.'
                        : `Belum ada data untuk ${BULAN[bulanIdx]} ${tahun}. Gunakan “Impor Excel” atau “Input Data Baru”.`}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {pageCount > 1 && (
            <Pager page={page} pageCount={pageCount} total={filtered.length} onGo={goPage} />
          )}
        </div>
      </main>

      {/* Modal Input / Edit */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen px-4 py-8">
            <div className="fixed inset-0 bg-slate-900/50" aria-hidden="true" />
            <div className="relative bg-white rounded-xl shadow-xl w-full max-w-3xl">
              <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-start">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">{editingId ? 'Edit Dokumen' : 'Input Dokumen Jadi Baru'}</h3>
                  <p className="text-sm text-slate-500 mt-1">{editingId ? 'Ubah informasi dokumen di bawah ini.' : 'Isi form di bawah untuk menambahkan data harian.'} Kolom bertanda ▾ menampilkan saran dari data sebelumnya{saran === null ? ' (memuat…)' : ''}.</p>
                </div>
                <button type="button" onClick={tutupForm} aria-label="Tutup" className="text-slate-400 hover:text-slate-600 p-1 rounded-md">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <form onSubmit={handleSubmit} className="px-6 py-5 bg-slate-50 rounded-b-xl">
                <FormProgress data={formData} />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <Field label="Tanggal (hari laporan)"><TanggalInput name="tanggal" required value={formData.tanggal} onChange={setField('tanggal')} /></Field>
                  <Field label="Bulan">
                    <select name="bulan" value={formData.bulan} onChange={handleInputChange} className="inp">
                      {BULAN.map((b) => <option key={b}>{b}</option>)}
                    </select>
                  </Field>
                  <Field label="Tahun"><input type="number" name="tahun" value={formData.tahun} onChange={handleInputChange} className="inp" /></Field>

                  <Field label="No Order"><input name="noOrder" required value={formData.noOrder} onChange={handleInputChange} placeholder="85680 - A" className="inp" /></Field>
                  <Field label="Due Date"><DateOrText name="dueDate" required value={formData.dueDate} onChange={setField('dueDate')} /></Field>
                  <Field label="PIC"><Combobox name="pic" required value={formData.pic} onChange={setField('pic')} options={opsi.pic} placeholder="Ketik / pilih PIC" /></Field>

                  <Field label="Nama Perusahaan" span>
                    <Combobox name="namaPerusahaan" required value={formData.namaPerusahaan} onChange={setField('namaPerusahaan')}
                      options={opsi.namaPerusahaan} placeholder="Ketik untuk mencari, mis. HMMI" />
                  </Field>
                  <Field label="Nama TKA">
                    <Combobox name="namaTKA" value={formData.namaTKA} onChange={setField('namaTKA')}
                      options={opsi.namaTKA} priorityLabel="perusahaan ini"
                      priority={pasangan.byP.get(norm(formData.namaPerusahaan)) || []}
                      onPick={(t) => {
                        // TKA hanya terdaftar di satu perusahaan -> isi otomatis jika perusahaan masih kosong
                        const ps = pasangan.byT.get(norm(t));
                        if (ps && ps.size === 1) setFormData((prev) => (prev.namaPerusahaan ? prev : { ...prev, namaPerusahaan: [...ps][0] }));
                      }}
                      placeholder="Mr. / Ms. ..." />
                  </Field>
                  <Field label="Nama Dokumen" span>
                    <Combobox name="namaDokumen" required value={formData.namaDokumen} onChange={setField('namaDokumen')}
                      options={opsi.namaDokumen} placeholder="Ketik untuk mencari, mis. Notifikasi DKP" />
                  </Field>
                  <Field label="Remark"><Combobox name="remark" value={formData.remark} onChange={setField('remark')} options={opsi.remark} /></Field>

                  <Field label="Tgl Pengecekan">
                    <DateOrText name="tanggalPengecekan" value={formData.tanggalPengecekan} onChange={setField('tanggalPengecekan')}
                      quick={[{ label: 'Hari ini', value: todayISO() }, { label: 'Tidak Di Cek', value: 'Dokumen Tidak Di Cek' }]} />
                  </Field>
                  <Field label="Tgl Kirim Email">
                    <DateOrText name="tanggalKirimEmail" value={formData.tanggalKirimEmail} onChange={setField('tanggalKirimEmail')}
                      quick={[{ label: 'Hari ini', value: todayISO() }, { label: 'Tidak Di Email', value: 'Tidak Di Email' }]} />
                  </Field>
                  <Field label="Catatan"><input name="catatan" value={formData.catatan || ''} onChange={handleInputChange} className="inp" /></Field>
                </div>
                <div className="mt-6 pt-4 border-t border-slate-200 flex justify-end gap-3">
                  <button type="button" onClick={tutupForm} className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50">Batal</button>
                  <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700">{editingId ? 'Simpan Perubahan' : 'Simpan Data'}</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {isAdmin && <ImportModal open={isImportOpen} onClose={() => setIsImportOpen(false)} onDone={loadSaran} user={user} profile={profile} />}
    </div>
  );
}

function BelumDiisi() {
  return <span className="inline-block px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-800 text-xs font-medium whitespace-nowrap">Belum diisi</span>;
}

function FormProgress({ data }) {
  const belum = kurangDari(data);
  const terisi = WAJIB.length - belum.length;
  const pct = Math.round((terisi / WAJIB.length) * 100);
  const done = belum.length === 0;
  return (
    <div className={`mb-5 rounded-lg border p-3 ${done ? 'bg-green-50 border-green-200' : 'bg-amber-50 border-amber-200'}`}>
      <div className="flex items-center justify-between text-sm">
        <span className={`flex items-center gap-1.5 font-medium ${done ? 'text-green-800' : 'text-amber-900'}`}>
          {done ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
          {done ? 'Semua kolom wajib sudah terisi' : 'Kelengkapan data'}
        </span>
        <span className="tabular-nums font-semibold text-slate-800">{terisi}/{WAJIB.length} · {pct}%</span>
      </div>
      <div className="mt-2 h-2 rounded-full bg-white border border-black/5 overflow-hidden"
        role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Kelengkapan form">
        <div className={`h-full transition-all duration-300 ${done ? 'bg-green-500' : pct >= 75 ? 'bg-amber-500' : 'bg-red-500'}`} style={{ width: `${pct}%` }} />
      </div>
      {!done && <p className="mt-1.5 text-xs text-amber-800">Belum diisi: {belum.map((w) => w.l).join(', ')}</p>}
    </div>
  );
}

