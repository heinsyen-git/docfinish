// "Daily Report Team ITAS" — mengikuti template Excel TEST DAILY (kolom A–R).
// Satu order = satu baris judul (data order) + beberapa baris rincian proses.
// Warna ungu  = diisi Tim Info (1 PIC), dari tanggal order sampai proses berjalan.
// Warna kuning = diisi Accounting.

export const COLL = 'dailyItas';

// Warna tampilan mengikuti Dokumen Jadi Harian (Doc. Finish). Ekspor Excel tetap memakai warna template asli.
export const UNGU = '#a4c2f4';   // kolom Tim Info (header biru muda, sama dengan Doc. Finish)
export const KUNING = '#d6e4fb'; // kolom Accounting (biru lebih muda)
export const BIRU_DATA = '#475569';
export const HIJAU_BAYAR = '#15803d';
export const MERAH_REMARK = '#475569';

// Kolom tabel, urutan sama dengan Excel
export const KOL = [
  { k: 'tglOrder', l: 'TANGGAL ORDER', g: 'TANGGAL ORDER', w: 'ungu' },
  { k: 'perusahaan', l: 'COMPANY NAME', g: 'COMPANY NAME', w: 'ungu' },
  { k: 'customer', l: 'CUSTOMER NAME', g: 'CUSTOMER NAME', w: 'ungu' },
  { k: 'noOrder', l: 'NO ORDER', g: 'NO ORDER', w: 'ungu' },
  { k: 'quotTgl', l: 'TANGGAL', g: 'QUOTATION', w: 'kuning' },
  { k: 'dpInv', l: 'INVOICE', g: 'DP', w: 'kuning' },
  { k: 'dpPay', l: 'TGL PAYMENT', g: 'DP', w: 'kuning' },
  { k: 'masaBerlaku', l: 'MASA BERLAKU', g: 'MASA BERLAKU', w: 'ungu' },
  { k: 'jenis', l: 'JENIS PROSES', g: 'JENIS PROSES', w: 'ungu' },
  { k: 'tempat', l: 'PROCESSING PLACE', g: 'PROCESSING PLACE', w: 'ungu' },
  { k: 'pic', l: 'PIC', g: 'PIC', w: 'ungu' },
  { k: 'tglMasuk', l: 'TGL. DOK MASUK', g: 'TGL. DOK MASUK', w: 'ungu' },
  { k: 'tglFinish', l: 'TGL DOK FINISH', g: 'TGL DOK FINISH', w: 'ungu' },
  { k: 'status', l: 'STATUS', g: 'STATUS', w: 'ungu' },
  { k: 'remarks', l: 'REMARKS', g: 'REMARKS', w: 'ungu' },
  { k: 'cv', l: 'TANGGAL CV', g: 'TANGGAL CV', w: 'kuning' },
  { k: 'lunasInv', l: 'INVOICE', g: 'PELUNASAN', w: 'kuning' },
  { k: 'lunasPay', l: 'TGL PAYMENT', g: 'PELUNASAN', w: 'kuning' },
];

// Kolom judul order milik Tim Info dan Accounting (disimpan di dokumen order)
export const HEAD_INFO = ['tglOrder', 'perusahaan', 'customer', 'noOrder', 'jenisUtama', 'okProses', 'catatan'];
export const HEAD_ACC = ['quotTgl', 'dpInv', 'dpPay', 'lunasInv', 'lunasPay'];
// Kolom baris rincian proses (semua milik Tim Info). Tanggal CV per baris milik Accounting (peta cv).
export const ROW_FIELDS = ['id', 'hasil', 'masaBerlaku', 'jenis', 'tempat', 'pic', 'tglMasuk', 'tglFinish', 'status', 'remarks', 'warna'];

export const STATUS_PROSES = ['', 'Belum proses', 'Dalam proses', 'Pending', 'Ditolak', 'Selesai'];

// Warna sel Jenis Proses (sama dengan pewarnaan blok di Excel)
export const WARNA = {
  '': { l: 'Tanpa warna', bg: '' },
  kuning: { l: 'Kuning', bg: '#FFE699' },
  oranye: { l: 'Oranye', bg: '#F8CBAD' },
  hijau: { l: 'Hijau', bg: '#C6E0B4' },
  biru: { l: 'Biru', bg: '#BDD7EE' },
  abu: { l: 'Abu-abu', bg: '#D9D9D9' },
};

// Contoh rincian: ITAS Baru (12 bulan), sesuai data Excel
export const TEMPLATE = [
  {
    nama: 'ITAS Baru (12 bulan)',
    rows: [
      { jenis: 'HPK RPTKA', tempat: 'Kemnaker' },
      { jenis: 'Kode Biling Pengesahan RPTKA', tempat: 'Kemnaker', warna: 'kuning' },
      { jenis: 'Pembayaran DPKK', tempat: 'Bank', warna: 'kuning' },
      { jenis: 'Pengesahan RPTKA TKA', tempat: 'Kemnaker', warna: 'kuning', hasil: true },
      { jenis: 'Online VTT Normal', tempat: 'Dirjen', warna: 'oranye' },
      { jenis: 'Pembayaran PNBP', tempat: 'Bank', warna: 'oranye' },
      { jenis: 'VTT Normal', tempat: 'Dirjen', warna: 'oranye', hasil: true },
      { jenis: 'ITAS, Merp', tempat: 'Bandara' },
      { jenis: 'STM/TTKOA', tempat: 'Polres' },
      { jenis: 'SKTT', tempat: 'Capilduk Jaksel' },
    ],
  },
];

export const TEMPAT_AWAL = ['Kemnaker', 'Bank', 'Dirjen', 'Imigrasi', 'Bandara', 'Polres', 'Capilduk Jaksel', 'Online'];

export const terisi = (v) => { const t = String(v ?? '').trim(); return t !== '' && t !== '-'; };
export const barisBayar = (r) => /^pembayaran\b/i.test(r.jenis || '') || /^bank$/i.test(String(r.tempat || '').trim());
export const rowId = () => `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const barisKosong = (p = {}) => ({
  id: rowId(), hasil: false, masaBerlaku: '', jenis: '', tempat: '', pic: '', tglMasuk: '', tglFinish: '', status: '', remarks: '', warna: '', ...p,
});
export const emptyItas = () => ({
  tglOrder: '', perusahaan: '', customer: '', noOrder: '', jenisUtama: '', okProses: '', catatan: '',
  quotTgl: '', dpInv: '', dpPay: '', lunasInv: '', lunasPay: '', proses: [], cv: {},
});

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const hariIni = () => iso(new Date());
const isISO = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');

/** Keadaan satu baris proses */
export function keadaan(r) {
  if (r.status === 'Selesai') return 'selesai';
  if (r.status === 'Ditolak') return 'ditolak';
  if (isISO(r.tglFinish)) {
    const t = hariIni();
    if (r.tglFinish < t) return 'lewat';
    if (r.tglFinish === t) return 'hariini';
  }
  return r.status === 'Pending' ? 'pending' : 'jalan';
}

/** Ringkasan order: jumlah baris selesai, lewat target, dan selesai/tidak */
export function ringkas(o) {
  const rows = o.proses || [];
  const k = rows.map(keadaan);
  const selesai = k.filter((x) => x === 'selesai').length;
  return {
    total: rows.length, selesai,
    lewat: k.filter((x) => x === 'lewat').length,
    hariini: k.filter((x) => x === 'hariini').length,
    ditolak: k.filter((x) => x === 'ditolak').length,
    beres: rows.length > 0 && selesai === rows.length,
    pct: rows.length ? Math.round((selesai / rows.length) * 100) : 0,
  };
}

export function orderId(noOrder) {
  const s = String(noOrder || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);
  return s ? `i_${s}` : '';
}
export const periodeDari = (tgl) => {
  const m = /^(\d{4})-(\d{2})/.exec(tgl || '');
  if (m) return `${m[1]}-${m[2]}`;
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

// ===== Siapa mengisi apa =====
// Yang boleh mengisi: Tim Info (data order & rincian proses), Accounting (quotation, DP, CV, pelunasan),
// serta Admin dan divisi "Semua bagian" (semua kolom). PIC ITAS dan Doc. Finish hanya bisa melihat.
export function peranItas(profile, akses) {
  if (profile?.role === 'admin') return 'semua';
  if (akses) return ['info', 'acc', 'semua'].includes(akses.itas) ? akses.itas : 'lihat';
  if (!profile?.divisi || profile.divisi === 'semua') return 'semua';
  if (profile?.divisi === 'info') return 'info';
  if (profile?.divisi === 'acc') return 'acc';
  return 'lihat';
}
export const bolehUngu = (p) => p === 'info' || p === 'semua';
export const bolehKuning = (p) => p === 'acc' || p === 'semua';

/** Bersihkan data sebelum disimpan (hanya kolom resmi, lolos validasi server) */
export function bersihkan(o) {
  const s = (v, n = 300) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  const d = {};
  HEAD_INFO.forEach((k) => { d[k] = s(o[k]); });
  d.catatan = String(o.catatan ?? '').trim().slice(0, 2000); // boleh beberapa baris
  HEAD_ACC.forEach((k) => { d[k] = s(o[k], 60); });
  d.proses = (o.proses || []).slice(0, 80).map((r) => ({
    id: s(r.id, 40) || rowId(), hasil: !!r.hasil, masaBerlaku: s(r.masaBerlaku, 60), jenis: s(r.jenis), tempat: s(r.tempat),
    pic: s(r.pic, 100), tglMasuk: s(r.tglMasuk, 60), tglFinish: s(r.tglFinish, 60), status: s(r.status, 40),
    remarks: String(r.remarks ?? '').trim().slice(0, 2000), warna: WARNA[r.warna] ? r.warna : '',
  }));
  const ids = new Set(d.proses.map((r) => r.id));
  d.cv = Object.fromEntries(Object.entries(o.cv || {}).filter(([id, v]) => ids.has(id) && terisi(v)).map(([id, v]) => [id, s(v, 60)]));
  d.periode = periodeDari(d.tglOrder);
  d.selesai = ringkas(d).beres;
  return d;
}
