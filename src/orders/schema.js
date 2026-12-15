// Struktur "Daily Order Proses Report" — mengikuti template Excel (kolom A–V).
// Setiap order melewati tahapan berurutan yang dikerjakan bergantian oleh ITAS TEAM dan ACCOUNTING.

export const STATUS = ['Blm Proses', 'Pending', 'Finish'];
export const TIDAK_PERLU = 'Tidak perlu';

export const TIM = {
  itas: { label: 'ITAS Team', bar: 'bg-[#2E75B6]', head: 'bg-[#1F4E79] text-white', soft: 'bg-blue-50 text-blue-800 border-blue-200' },
  acc: { label: 'Accounting', bar: 'bg-[#ED7D31]', head: 'bg-[#C55A11] text-white', soft: 'bg-orange-50 text-orange-800 border-orange-200' },
  pnbp: { label: 'PNBP', bar: 'bg-[#0E7C7B]', head: 'bg-[#0E7C7B] text-white', soft: 'bg-teal-50 text-teal-800 border-teal-200' },
  dpkk: { label: 'DPKK', bar: 'bg-[#5B3F8C]', head: 'bg-[#5B3F8C] text-white', soft: 'bg-violet-50 text-violet-800 border-violet-200' },
  akhir: { label: 'Penyelesaian', bar: 'bg-[#C00000]', head: 'bg-[#7F7F7F] text-white', soft: 'bg-slate-100 text-slate-700 border-slate-300' },
};

// Kolom, urutan sama dengan Excel. kind: text | date | code (tanggal ATAU kode billing)
export const KOLOM = [
  { f: 'tglOrder', l: 'Tgl Order', kind: 'date', col: 'A' },
  { f: 'perusahaan', l: 'Company Name / Sponsor', kind: 'text', col: 'B' },
  { f: 'customer', l: 'Customer Name', kind: 'text', col: 'C' },
  { f: 'noOrder', l: 'No. Order', kind: 'text', col: 'D' },
  { f: 'tglQuotation', l: 'Tgl Quotation', kind: 'date', col: 'E' },
  { f: 'dpInv', l: 'DP Invoice · Tgl INV', kind: 'date', col: 'F' },
  { f: 'dpPay', l: 'DP Invoice · Tgl Payment', kind: 'date', col: 'G' },
  { f: 'jenisProses', l: 'Jenis Proses', kind: 'text', col: 'H' },
  { f: 'tempat', l: 'Tempat', kind: 'text', col: 'I' },
  { f: 'pic', l: 'PIC', kind: 'text', col: 'J' },
  { f: 'tglCashVoucher', l: 'Tgl Cash Voucher', kind: 'date', col: 'K' },
  { f: 'tglMasuk', l: 'Tgl Masuk', kind: 'date', col: 'L' },
  { f: 'tglSelesai', l: 'Tgl Selesai', kind: 'date', col: 'M' },
  { f: 'pnbpInv', l: 'PNBP · Tgl INV / Kode Billing', kind: 'code', col: 'N' },
  { f: 'pnbpPay', l: 'PNBP · Tgl Payment', kind: 'date', col: 'O' },
  { f: 'dpkkInv', l: 'DPKK · Tgl INV / Kode Billing', kind: 'code', col: 'P' },
  { f: 'dpkkPay', l: 'DPKK · Tgl Payment', kind: 'date', col: 'Q' },
  { f: 'pelunasanInv', l: 'Pelunasan · Tgl INV', kind: 'date', col: 'R' },
  { f: 'pelunasanPay', l: 'Pelunasan · Tgl Payment', kind: 'date', col: 'S' },
  { f: 'tglKirimDocFinish', l: 'Tgl Kirim Doc Finish', kind: 'date', col: 'T' },
  { f: 'status', l: 'Status', kind: 'text', col: 'U' },
  { f: 'remark', l: 'Remark', kind: 'text', col: 'V' },
];
export const FIELD = Object.fromEntries(KOLOM.map((k) => [k.f, k]));

// Tahapan alur order. "opsional" = boleh diisi "Tidak perlu" (mis. order tanpa DP/PNBP/DPKK).
export const TAHAP = [
  { id: 'order', no: 1, l: 'Order masuk', tim: 'itas', fields: ['tglOrder', 'perusahaan', 'customer', 'noOrder'] },
  { id: 'quotation', no: 2, l: 'Quotation', tim: 'acc', fields: ['tglQuotation'] },
  { id: 'dp', no: 3, l: 'DP Invoice', tim: 'acc', fields: ['dpInv', 'dpPay'], opsional: true },
  { id: 'proses', no: 4, l: 'Jenis proses & PIC', tim: 'itas', fields: ['jenisProses', 'tempat', 'pic'] },
  { id: 'cv', no: 5, l: 'Cash Voucher', tim: 'acc', fields: ['tglCashVoucher'], opsional: true },
  { id: 'masuk', no: 6, l: 'Berkas masuk', tim: 'itas', fields: ['tglMasuk'] },
  { id: 'pnbp', no: 7, l: 'PNBP', tim: 'pnbp', fields: ['pnbpInv', 'pnbpPay'], opsional: true },
  { id: 'dpkk', no: 8, l: 'DPKK', tim: 'dpkk', fields: ['dpkkInv', 'dpkkPay'], opsional: true },
  { id: 'selesai', no: 9, l: 'Proses selesai', tim: 'itas', fields: ['tglSelesai'] },
  { id: 'pelunasan', no: 10, l: 'Pelunasan', tim: 'acc', fields: ['pelunasanInv', 'pelunasanPay'], opsional: true },
  { id: 'kirim', no: 11, l: 'Kirim Doc Finish', tim: 'akhir', fields: ['tglKirimDocFinish'] },
];
// Tim yang bertanggung jawab di tiap tahap (PNBP & DPKK dikerjakan ITAS TEAM)
export const PENANGGUNG = { itas: 'itas', acc: 'acc', pnbp: 'itas', dpkk: 'itas', akhir: 'itas' };

export const terisi = (v) => {
  const t = String(v ?? '').trim();
  return t !== '' && t !== '-';
};

export function tahapSelesai(o, t) {
  return t.fields.every((f) => terisi(o[f]));
}

/** Kemajuan order: jumlah tahap selesai, tahap berikutnya, persen. */
export function progres(o) {
  const done = TAHAP.filter((t) => tahapSelesai(o, t));
  const next = TAHAP.find((t) => !tahapSelesai(o, t)) || null;
  return { selesai: done.length, total: TAHAP.length, pct: Math.round((done.length / TAHAP.length) * 100), next };
}

export const emptyOrder = (tglOrder) => ({
  ...Object.fromEntries(KOLOM.map((k) => [k.f, ''])),
  tglOrder: tglOrder || '',
  status: 'Blm Proses',
});

// ID dokumen = No. Order (supaya tidak ada order ganda dan impor ulang tidak dobel)
export function orderId(noOrder) {
  const s = String(noOrder || '').trim().toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);
  return s ? `o_${s}` : '';
}

export const periodeDari = (tglOrder) => {
  const m = /^(\d{4})-(\d{2})/.exec(tglOrder || '');
  if (m) return `${m[1]}-${m[2]}`;
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

// Pilihan awal untuk kolom yang sering diisi (ditambah otomatis dari data yang sudah ada)
export const JENIS_PROSES_AWAL = [
  'RPTKA', 'Notifikasi', 'ITAS', 'ITAP', 'VK C17', 'VK C17 Express', 'Perpanjangan ITAS', 'Perpanjangan RPTKA',
  'EPO', 'MERP', 'SKTT', 'Mutasi Paspor', 'Pencabutan RPTKA', 'Legalisir Paspor',
];
export const TEMPAT_AWAL = ['Kemnaker', 'Imigrasi', 'Online', 'Disdukcapil'];

// ===== Pembagian pengisian per divisi =====
// Sama dengan pembagian warna di template Excel. Dijaga juga oleh Firestore Rules (server).
export const DIVISI = { itas: 'ITAS Team', acc: 'Accounting', semua: 'Semua bagian' };
// Tim Info adalah bagian ITAS Team: di Daily Order mengisi kolom ITAS
export const KOLOM_ITAS = ['tglOrder', 'perusahaan', 'customer', 'noOrder', 'jenisProses', 'tempat', 'pic',
  'tglMasuk', 'tglSelesai', 'pnbpInv', 'pnbpPay', 'dpkkInv', 'dpkkPay', 'tglKirimDocFinish'];
export const KOLOM_ACC = ['tglQuotation', 'dpInv', 'dpPay', 'tglCashVoucher', 'pelunasanInv', 'pelunasanPay'];
export const KOLOM_BERSAMA = ['status', 'remark'];
export const KOLOM_IDENTITAS = ['tglOrder', 'perusahaan', 'customer', 'noOrder'];

/** Divisi pengguna: admin = semua; staf tanpa divisi = semua (sampai diatur admin). */
export function divisiUser(profile) {
  if (profile?.role === 'admin') return 'semua';
  if (profile?.divisi === 'info') return 'itas';
  return ['itas', 'acc'].includes(profile?.divisi) ? profile.divisi : 'semua';
}
export function pemilikKolom(f) {
  if (KOLOM_BERSAMA.includes(f)) return 'bersama';
  return KOLOM_ACC.includes(f) ? 'acc' : 'itas';
}
export const bolehIsi = (div, f) => div === 'semua' || pemilikKolom(f) === 'bersama' || pemilikKolom(f) === div;
export const bolehBuatOrder = (div) => div !== 'acc';
