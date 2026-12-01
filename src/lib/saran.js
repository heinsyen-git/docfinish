// Daftar saran (autocomplete) untuk form input, disimpan di Firestore: meta/saran
// Bentuk: { namaPerusahaan: [...], namaTKA: [...], namaDokumen: [...], pic: [...], remark: [...], pasangan: ["Perusahaan␟TKA", ...] }
// Urutan: paling sering dipakai lebih dulu.

export const SARAN_FIELDS = ['namaPerusahaan', 'namaTKA', 'namaDokumen', 'pic', 'remark'];
export const SEP = '\u001f';

// Kunci pembanding: abaikan huruf besar/kecil, spasi ganda, spasi di sekitar koma, dan titik di akhir
export const norm = (v) => String(v || '').toLowerCase().replace(/\s*,\s*/g, ', ').replace(/\s*\.\s*$/, '').replace(/\s+/g, ' ').trim();

/** Bangun daftar saran dari baris-baris data. */
export function buildSaran(rows) {
  const out = {};
  SARAN_FIELDS.forEach((f) => {
    const groups = new Map(); // norm -> { total, forms: Map(original -> count) }
    rows.forEach((r) => {
      const v = String(r[f] || '').trim();
      if (!v) return;
      const k = norm(v);
      if (!groups.has(k)) groups.set(k, { total: 0, forms: new Map() });
      const g = groups.get(k);
      g.total++;
      g.forms.set(v, (g.forms.get(v) || 0) + 1);
    });
    // Ambil penulisan yang paling sering sebagai format baku
    out[f] = [...groups.values()]
      .sort((a, b) => b.total - a.total)
      .map((g) => [...g.forms.entries()].sort((a, b) => b[1] - a[1])[0][0]);
  });

  const canon = {};
  SARAN_FIELDS.forEach((f) => { canon[f] = new Map(out[f].map((v) => [norm(v), v])); });
  const pairs = new Set();
  rows.forEach((r) => {
    const p = canon.namaPerusahaan.get(norm(r.namaPerusahaan));
    const t = canon.namaTKA.get(norm(r.namaTKA));
    if (p && t) pairs.add(`${p}${SEP}${t}`);
  });
  out.pasangan = [...pairs];
  return out;
}

/** Gabungkan dua daftar saran: urutan & format daftar lama dipertahankan, nilai baru ditambahkan di belakang. */
export function mergeSaran(oldS, newS) {
  const res = {};
  [...SARAN_FIELDS, 'pasangan'].forEach((f) => {
    const a = (oldS && oldS[f]) || [];
    const seen = new Set(a.map(norm));
    const add = ((newS && newS[f]) || []).filter((v) => {
      const k = norm(v);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    res[f] = [...a, ...add];
  });
  return res;
}
