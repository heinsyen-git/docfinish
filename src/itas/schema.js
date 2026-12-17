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
export const HEAD_INFO = ['tglOrder', 'perusahaan', 'customer', 'noOrder', 'penerima', 'masaBerlaku', 'jenisUtama', 'okProses', 'catatan'];
export const HEAD_ACC = ['quotTgl', 'dpInv', 'dpPay', 'lunasInv', 'lunasPay'];
// Kolom baris rincian proses (semua milik Tim Info). Tanggal CV per baris milik Accounting (peta cv).
// ===== Tagihan Accounting (bisa lebih dari satu per order: per jenis proses & biaya) =====
// quotTgl = Quotation send date, invTgl + invNominal = invoice & total, dpTgl + dpNominal = payment (DP),
// lunasInvTgl = kirim invoice pelunasan (nominal sisa dihitung otomatis), lunasTgl = tanggal pelunasan → LUNAS
export const tagihanKosong = (p = {}) => ({
  id: `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, proses: '', quotTgl: '', invTgl: '', invNominal: 0,
  dpTgl: '', dpNominal: 0, lunasInvTgl: '', lunasTgl: '', ...p,
});
const angka = (v) => { const n = Math.round(Number(String(v ?? '').replace(/[^\d-]/g, '')) || 0); return Math.max(0, Math.min(n, 1e13)); };
export const sisaTagihan = (t) => Math.max(0, angka(t.invNominal) - (t.dpTgl === 'Tidak perlu' ? 0 : angka(t.dpNominal)));
export const rupiah = (n) => `Rp ${angka(n).toLocaleString('id-ID')}`;
/** Daftar tagihan order; order lama (sebelum fitur ini) dibuat satu tagihan dari kolom lama. */
export function tagihanOrder(o) {
  if (Array.isArray(o?.tagihan) && o.tagihan.length) return o.tagihan;
  if (!o || ![o.quotTgl, o.dpInv, o.dpPay, o.lunasInv, o.lunasPay].some((v) => terisi(v))) return [];
  return [tagihanKosong({ id: 'lama', proses: o.jenisUtama || '', quotTgl: o.quotTgl || '', invTgl: o.dpInv || '', dpTgl: o.dpPay || '', lunasInvTgl: o.lunasInv || '', lunasTgl: o.lunasPay || '' })];
}
export function ringkasTagihan(o) {
  const t = tagihanOrder(o);
  const total = t.reduce((a, x) => a + angka(x.invNominal), 0);
  const dp = t.reduce((a, x) => a + (x.dpTgl === 'Tidak perlu' ? 0 : angka(x.dpNominal)), 0);
  const belumLunas = t.filter((x) => !terisi(x.lunasTgl));
  return { ada: t.length > 0, jumlah: t.length, total, dp, sisa: belumLunas.reduce((a, x) => a + sisaTagihan(x), 0), lunas: t.length > 0 && belumLunas.length === 0 };
}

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

/** Nama PIC ITAS penerima order dari judul order: "EPO - Fera 23 November 2026" → "Fera" */
export function penerimaDari(judul) {
  const m = /(?:\s-\s*|-\s+)([A-Za-z][A-Za-z .']{0,40}?)(?:\s+\d{1,2}\s+[A-Za-z]+\.?\s+\d{2,4})?(?:\s*\([^)]*\))?\s*$/.exec(String(judul || ''));
  return m ? m[1].trim() : '';
}
export const penerimaOrder = (o) => (o?.penerima || '').trim() || penerimaDari(o?.jenisUtama);
export const terisi = (v) => { const t = String(v ?? '').trim(); return t !== '' && t !== '-'; };
export const barisBayar = (r) => /^pembayaran\b/i.test(r.jenis || '') || /^bank$/i.test(String(r.tempat || '').trim());
export const rowId = () => `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const barisKosong = (p = {}) => ({
  id: rowId(), hasil: false, masaBerlaku: '', jenis: '', tempat: '', pic: '', tglMasuk: '', tglFinish: '', status: '', remarks: '', warna: '', ...p,
});
export const emptyItas = () => ({
  tglOrder: '', perusahaan: '', customer: '', noOrder: '', penerima: '', masaBerlaku: '', jenisUtama: '', okProses: '', catatan: '', tagihan: [], keluarga: [],
  quotTgl: '', dpInv: '', dpPay: '', lunasInv: '', lunasPay: '', proses: [], cv: {},
});

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const hariIni = () => iso(new Date());
const isISO = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');

// Keluarga TKA yang ikut (istri, anak, dll)
export const HUBUNGAN = ['Istri', 'Suami', 'Anak', 'Orang tua', 'Saudara', 'Lainnya'];
// Masa berlaku order = tanggal paling akhir dari masa berlaku order & hasil proses (dipakai filter "akan berakhir")
export const berlakuOrder = (o) => [o.masaBerlaku, ...(o.proses || []).map((r) => r.masaBerlaku)].filter(isISO).sort().pop() || '';
export const tambahBulan = (iso0, n) => {
  const [y, m, d] = iso0.split('-').map(Number);
  const t = new Date(y, m - 1 + n, d);
  if (t.getDate() !== d) t.setDate(0); // 31 → akhir bulan
  return iso(t);
};
export const sisaHari = (isoTgl) => Math.round((new Date(`${isoTgl}T00:00:00`) - new Date(`${hariIni()}T00:00:00`)) / 86400000);
// Daftar PIC dipecah per nama: "Agif / Nora" → "Agif", "Nora"
export const pecahNama = (v) => String(v || '').split(/\s*(?:\/|&|,|\+|\bdan\b)\s*/i).map((x) => x.trim()).filter((x) => x && x.length <= 40);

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
  d.tagihan = (o.tagihan || []).slice(0, 30).map((t) => ({
    id: s(t.id, 40) || tagihanKosong().id, proses: s(t.proses), quotTgl: s(t.quotTgl, 60), invTgl: s(t.invTgl, 60), invNominal: angka(t.invNominal),
    dpTgl: s(t.dpTgl, 60), dpNominal: angka(t.dpNominal), lunasInvTgl: s(t.lunasInvTgl, 60), lunasTgl: s(t.lunasTgl, 60),
  })).filter((t) => terisi(t.proses) || t.invNominal || t.dpNominal || ['quotTgl', 'invTgl', 'dpTgl', 'lunasInvTgl', 'lunasTgl'].some((k) => terisi(t[k])));
  // Kolom ringkas (dipakai filter, kartu & ekspor Excel) mengikuti tagihan
  if (d.tagihan.length) {
    const pertama = (k) => d.tagihan.map((t) => t[k]).find((v) => terisi(v)) || '';
    const semua = (k) => (d.tagihan.every((t) => terisi(t[k])) ? d.tagihan.map((t) => t[k]).sort().pop() : '');
    d.quotTgl = pertama('quotTgl'); d.dpInv = pertama('invTgl'); d.dpPay = pertama('dpTgl');
    d.lunasInv = pertama('lunasInvTgl'); d.lunasPay = semua('lunasTgl');
  }
  d.proses = (o.proses || []).slice(0, 80).map((r) => ({
    id: s(r.id, 40) || rowId(), hasil: !!r.hasil, masaBerlaku: s(r.masaBerlaku, 60), jenis: s(r.jenis), tempat: s(r.tempat),
    pic: s(r.pic, 100), tglMasuk: s(r.tglMasuk, 60), tglFinish: s(r.tglFinish, 60), status: s(r.status, 40),
    remarks: String(r.remarks ?? '').trim().slice(0, 2000), warna: WARNA[r.warna] ? r.warna : '',
  }));
  const ids = new Set(d.proses.map((r) => r.id));
  d.cv = Object.fromEntries(Object.entries(o.cv || {}).filter(([id, v]) => ids.has(id) && terisi(v)).map(([id, v]) => [id, s(v, 60)]));
  d.keluarga = (o.keluarga || []).slice(0, 20).map((k) => ({ nama: s(k.nama, 200), hubungan: s(k.hubungan, 40) })).filter((k) => k.nama);
  d.berlaku = berlakuOrder(d);
  d.periode = periodeDari(d.tglOrder);
  d.selesai = ringkas(d).beres;
  return d;
}
