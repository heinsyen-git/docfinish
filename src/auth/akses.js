// Hak akses per divisi. Diatur admin di Pengaturan → Hak akses (disimpan di meta/akses).
// Firestore Rules membaca dokumen yang sama, jadi pembatasan juga berlaku di server.

export const DIVISI_LIST = [
  { id: 'itas', l: 'ITAS Team', ket: 'PIC ITAS' },
  { id: 'info', l: 'Tim Info (ITAS)', ket: 'Mengisi data order & rincian proses' },
  { id: 'acc', l: 'Accounting', ket: 'Quotation, DP, cash voucher, pelunasan' },
  { id: 'fin', l: 'Doc. Finish', ket: 'Daily Report Doc. Finish' },
  { id: 'semua', l: 'Semua bagian', ket: 'Akses luas tanpa menjadi admin' },
  { id: 'lihat', l: 'Lihat saja', ket: 'Hanya melihat laporan, tidak bisa menambah atau mengubah data' },
];
export const DIVISI = Object.fromEntries(DIVISI_LIST.map((d) => [d.id, d.l]));

export const OPSI_DOC = [
  { v: 'tidak', l: 'Tidak bisa buka' },
  { v: 'lihat', l: 'Hanya lihat' },
  { v: 'isi', l: 'Lihat & isi data' },
];
export const OPSI_ITAS = [
  { v: 'tidak', l: 'Tidak bisa buka' },
  { v: 'lihat', l: 'Hanya lihat' },
  { v: 'info', l: 'Isi kolom Tim Info' },
  { v: 'acc', l: 'Isi kolom Accounting' },
  { v: 'semua', l: 'Isi semua kolom' },
];

// Bawaan (sama dengan aturan sebelum halaman ini dibuat)
export const BAWAAN = {
  itas: { docfinish: 'isi', itas: 'lihat', itasBuat: false },
  info: { docfinish: 'isi', itas: 'info', itasBuat: true },
  acc: { docfinish: 'tidak', itas: 'acc', itasBuat: false },
  fin: { docfinish: 'isi', itas: 'lihat', itasBuat: false },
  semua: { docfinish: 'isi', itas: 'semua', itasBuat: true },
  lihat: { docfinish: 'lihat', itas: 'lihat', itasBuat: false },
};
export const ADMIN_AKSES = { docfinish: 'isi', itas: 'semua', itasBuat: true };

/** Gabungkan isi meta/akses dengan bawaan, dan rapikan nilai yang tidak dikenal. */
export function rapikanAkses(data) {
  const out = {};
  DIVISI_LIST.forEach(({ id }) => {
    const b = BAWAAN[id];
    const d = { ...b, ...(data?.[id] || {}) };
    if (!OPSI_DOC.some((o) => o.v === d.docfinish)) d.docfinish = b.docfinish;
    if (!OPSI_ITAS.some((o) => o.v === d.itas)) d.itas = b.itas;
    // Membuat order hanya masuk akal kalau boleh mengisi kolom Tim Info
    d.itasBuat = !!d.itasBuat && ['info', 'semua'].includes(d.itas);
    out[id] = { docfinish: d.docfinish, itas: d.itas, itasBuat: d.itasBuat };
  });
  return out;
}

export const divisiDari = (profile) => (DIVISI[profile?.divisi] ? profile.divisi : 'semua');

/** Hak akses efektif satu pengguna. */
export function aksesPengguna(profile, akses) {
  if (profile?.role === 'admin') return ADMIN_AKSES;
  return (akses || rapikanAkses(null))[divisiDari(profile)];
}

/** Ringkasan singkat untuk ditampilkan di daftar pengguna. */
export function ringkasAkses(a) {
  const doc = { tidak: 'Doc. Finish: –', lihat: 'Doc. Finish: lihat', isi: 'Doc. Finish: isi' }[a.docfinish];
  const it = { tidak: 'Daily ITAS: –', lihat: 'Daily ITAS: lihat', info: 'Daily ITAS: kolom Tim Info', acc: 'Daily ITAS: kolom Accounting', semua: 'Daily ITAS: semua kolom' }[a.itas];
  return [doc, it + (a.itasBuat ? ' + buat order' : '')];
}
