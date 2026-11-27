// Membaca file Excel "Doc. Finish Daily" (satu sheet per bulan, satu blok per hari)
// dan mengubahnya menjadi daftar baris untuk disimpan ke Firestore.
//
// Susunan tiap sheet:
//   DOKUMEN JADI HARIAN (FINISH)         <- judul (dilewati)
//   Jakarta, 3 - Februari - 2026         <- tanggal hari itu (disimpan sebagai "tanggal")
//   No | Due Date | No Order | ...       <- header (dipakai untuk memetakan kolom)
//   1  | ...                             <- data
//
// Setiap sel yang terisi di baris data pasti tersimpan: jika kolomnya tidak dikenali,
// nilainya masuk ke field "catatan".

export const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

const MON = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7, aug: 8, agu: 8, agt: 8,
  sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, des: 12,
};
BULAN.forEach((b, i) => { MON[b.toLowerCase()] = i + 1; });

const HMAP = {
  'no': 'no',
  'submit dok': 'submitDok',
  'due date': 'dueDate',
  'no order': 'noOrder',
  'nama perusahaan': 'namaPerusahaan',
  'nama tka': 'namaTKA',
  'nama dokumen': 'namaDokumen',
  'pic': 'pic',
  'remark': 'remark',
  'tanggal pengecekan dokumen': 'tanggalPengecekan',
  'tanggal kirim email': 'tanggalKirimEmail',
};
const DATE_FIELDS = new Set(['submitDok', 'dueDate', 'tanggalPengecekan', 'tanggalKirimEmail']);
export const DATA_FIELDS = ['no', 'submitDok', 'dueDate', 'noOrder', 'namaPerusahaan', 'namaTKA', 'namaDokumen', 'pic', 'remark', 'tanggalPengecekan', 'tanggalKirimEmail'];

const pad = (n, w = 2) => String(n).padStart(w, '0');
// ExcelJS menggeser tanggal sebelum 1 Maret 1900 satu hari (bug tahun kabisat 1900 di Excel)
const fix1900 = (d) => (d.getTime() < Date.UTC(1900, 2, 1) ? new Date(d.getTime() + 86400000) : d);
const isoUTC = (d0) => {
  const d = fix1900(d0);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

// Ambil nilai mentah sel ExcelJS (rumus, rich text, hyperlink, dll.)
function raw(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'object') {
    if ('result' in v) return raw(v.result);
    if ('richText' in v) return v.richText.map((t) => t.text).join('');
    if ('text' in v) return raw(v.text);
    if ('error' in v) return String(v.error);
    return null;
  }
  return v;
}

// Bersihkan: Date tetap Date, selain itu jadi teks tanpa spasi berlebih
function clean(v) {
  v = raw(v);
  if (v === null) return '';
  if (v instanceof Date) return v;
  return String(v).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseDateText(s) {
  if (s instanceof Date) return isoUTC(s);
  const t = s.toLowerCase().trim();
  const m = t.match(/^(\d{1,2})\s*[-/ ]\s*([a-z]+)\s*[-/ ]\s*(\d{2,4})$/);
  if (!m || !MON[m[2]]) return null;
  let y = parseInt(m[3], 10);
  if (y < 100) y += 2000;
  const mo = MON[m[2]];
  const d = parseInt(m[1], 10);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return isoUTC(dt);
}

function parseDayHeader(v) {
  if (v instanceof Date) return isoUTC(v);
  if (!/^jakarta/i.test(v)) return null;
  const s = v.replace(/^jakarta\s*,?\s*/i, '').split(' - ').join('-').split(' -').join('-').split('- ').join('-');
  return parseDateText(s);
}

const toText = (v) => (v instanceof Date ? isoUTC(v) : String(v));

/**
 * @param {ArrayBuffer|Buffer} data isi file .xlsx
 * @param {number} tahun tahun data (dipakai untuk "periode", mis. 2026-03)
 * @returns {Promise<{rows: object[], perBulan: Record<string, number>, peringatan: string[], jumlahSel: number}>}
 */
export async function parseDocFinishExcel(data, tahun) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data);

  const rows = [];
  const perBulan = {};
  const peringatan = [];
  let jumlahSel = 0;

  wb.eachSheet((ws) => {
    const sheetName = ws.name.trim();
    const idx = BULAN.findIndex((b) => b.toLowerCase() === sheetName.toLowerCase());
    if (idx < 0) {
      peringatan.push(`Sheet "${ws.name}" dilewati karena namanya bukan nama bulan.`);
      return;
    }
    const bulan = BULAN[idx];
    const periode = `${tahun}-${pad(idx + 1)}`;
    const colCount = ws.columnCount;
    let cols = null;
    let tanggal = null;
    const urutanPerHari = {};

    for (let r = 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const vals = [];
      for (let c = 1; c <= colCount; c++) {
        const cell = row.getCell(c);
        // Sel bagian dari merge (bukan sel utama) diabaikan agar tidak terhitung dua kali
        vals.push(cell.isMerged && cell.master !== cell ? '' : clean(cell.value));
      }
      const filled = vals.map((v, i) => (v !== '' ? i : -1)).filter((i) => i >= 0);
      if (!filled.length) continue;
      const a = vals[0];
      const aMerged = row.getCell(1).isMerged;

      if (typeof a === 'string' && a.toLowerCase() === 'no') {
        const prev = cols || {};
        const next = {};
        vals.forEach((v, i) => {
          if (v === '') return;
          let f = HMAP[String(v).toLowerCase()];
          if (!f && prev[i]) {
            f = prev[i];
            peringatan.push(`${bulan} baris ${r}: judul kolom "${v}" tidak dikenal, dianggap kolom ${f} seperti bagian sebelumnya.`);
          }
          next[i] = f || null;
        });
        cols = next;
        continue;
      }

      if ((filled.length === 1 && filled[0] === 0) || aMerged) {
        if (typeof a === 'string' && a.toUpperCase().startsWith('DOKUMEN JADI HARIAN')) continue;
        let d = parseDayHeader(a);
        if (d) {
          // Salah ketik tahun di baris "Jakarta, ..." (mis. 2025 padahal sheet 2026) -> pakai tahun impor
          if (+d.slice(5, 7) === idx + 1 && +d.slice(0, 4) !== tahun) {
            const fixed = `${tahun}${d.slice(4)}`;
            peringatan.push(`${bulan} baris ${r}: tanggal hari "${toText(a)}" bertahun ${d.slice(0, 4)}, dikoreksi menjadi ${fixed}.`);
            d = fixed;
          }
          tanggal = d; continue;
        }
        peringatan.push(`${bulan} baris ${r}: baris "${toText(a)}" tidak dikenali dan dilewati.`);
        continue;
      }

      if (!cols) {
        peringatan.push(`${bulan} baris ${r}: ada data sebelum baris header, dilewati.`);
        continue;
      }

      const key = tanggal || 'tanpa-tanggal';
      urutanPerHari[key] = (urutanPerHari[key] || 0) + 1;
      const rec = {
        id: `${periode}_${key}_${pad(urutanPerHari[key], 4)}`,
        bulan, tahun, periode, tanggal: tanggal || '',
        sumber: `${bulan} baris ${r}`,
      };
      const extra = [];
      vals.forEach((v, i) => {
        if (v === '') return;
        jumlahSel++;
        const f = cols[i];
        if (!f) { extra.push(toText(v)); return; }
        rec[f] = DATE_FIELDS.has(f) ? (parseDateText(v) || toText(v)) : toText(v);
      });
      if (extra.length) rec.catatan = extra.join(' | ');
      DATE_FIELDS.forEach((f) => {
        const y = /^(\d{4})-\d\d-\d\d$/.exec(rec[f] || '');
        if (y && (+y[1] < tahun - 1 || +y[1] > tahun + 1)) {
          peringatan.push(`${bulan} baris ${r}: ${f} bernilai ${rec[f]} — kemungkinan salah ketik di Excel (tetap disimpan apa adanya).`);
        }
      });
      if (!tanggal) peringatan.push(`${bulan} baris ${r}: tidak ada tanggal hari di atasnya.`);
      rows.push(rec);
      perBulan[bulan] = (perBulan[bulan] || 0) + 1;
    }
  });

  return { rows, perBulan, peringatan, jumlahSel };
}
