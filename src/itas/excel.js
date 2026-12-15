// Impor & ekspor Excel "Daily Report Team ITAS" (format sama dengan file TEST DAILY).
import { KOL, ringkas, barisBayar, rowId, orderId, periodeDari, WARNA, terisi } from './schema.js';

const pad = (n) => String(n).padStart(2, '0');
const isoUTC = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7, aug: 8, agu: 8, agt: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, des: 12 };
const BULAN_ID = { januari: 1, februari: 2, maret: 3, april: 4, mei: 5, juni: 6, juli: 7, agustus: 8, september: 9, oktober: 10, november: 11, desember: 12 };
const KOSONG = /^0{1,2}-0{1,2}-0{1,4}$/; // "00-00-00" = belum diisi

function raw(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'object') {
    if ('result' in v) return raw(v.result);
    if ('richText' in v) return v.richText.map((t) => t.text).join('');
    if ('text' in v) return raw(v.text);
    return null;
  }
  return v;
}
function teks(v) {
  v = raw(v);
  if (v === null) return '';
  if (v instanceof Date) return isoUTC(v);
  return String(v).replace(/ /g, ' ').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}
function tanggal(v) {
  const r = raw(v);
  if (r instanceof Date) return isoUTC(r);
  const s = teks(r).replace(/\n/g, ' ');
  if (!s || KOSONG.test(s)) return '';
  let m = /^(\d{1,2})[-/ ]([A-Za-z]{3,})[-/ ](\d{2,4})$/.exec(s);
  if (m && MON[m[2].slice(0, 3).toLowerCase()]) {
    const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    return `${y}-${pad(MON[m[2].slice(0, 3).toLowerCase()])}-${pad(+m[1])}`;
  }
  m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
  if (m) return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  return s;
}
/** "*OK Proses 1 Desember 2026" → 2026-12-01 (kalau tidak terbaca, teks disimpan apa adanya) */
export function bacaOk(v) {
  const r = raw(v);
  if (r instanceof Date) return isoUTC(r);
  const s = teks(r).replace(/\n/g, ' ');
  const m = /(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/.exec(s);
  if (m && BULAN_ID[m[2].toLowerCase()]) return `${m[3]}-${pad(BULAN_ID[m[2].toLowerCase()])}-${pad(+m[1])}`;
  return s;
}
// Warna isi sel Jenis Proses → kunci WARNA
function warnaSel(cell) {
  const f = cell?.fill;
  if (!f || f.type !== 'pattern' || !f.fgColor) return '';
  const c = f.fgColor;
  if (c.theme !== undefined) return { 7: 'kuning', 5: 'oranye', 9: 'hijau', 6: 'abu', 4: 'biru', 8: 'biru', 3: 'biru' }[c.theme] || '';
  const argb = String(c.argb || '').toUpperCase().slice(-6);
  if (!argb || argb === 'FFFFFF' || argb === '000000') return '';
  const rgb = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r, g, b] = rgb(argb);
  let best = ''; let jarak = 1e9;
  Object.entries(WARNA).forEach(([k, w]) => {
    if (!w.bg) return;
    const [R, G, B] = rgb(w.bg.slice(1));
    const d = (r - R) ** 2 + (g - G) ** 2 + (b - B) ** 2;
    if (d < jarak) { jarak = d; best = k; }
  });
  if (jarak < 9000) return best;
  if (r > 200 && g > 200 && b < 120) return 'kuning';
  if (r > 200 && g < 200 && b < 150) return 'oranye';
  return '';
}

const LABEL = {
  'tanggal order': 'tglOrder', 'company name': 'perusahaan', 'customer name': 'customer', 'no order': 'noOrder',
  quotation: 'quot', dp: 'dp', 'masa berlaku': 'masaBerlaku', 'jenis proses': 'jenis', 'processing place': 'tempat', pic: 'pic',
  'tgl. dok masuk': 'tglMasuk', 'tgl dok masuk': 'tglMasuk', 'tgl dok finish': 'tglFinish', 'tgl. dok finish': 'tglFinish',
  status: 'status', remarks: 'remarks', remark: 'remarks', 'tanggal cv': 'cv', pelunasan: 'lunas',
};

/** Baca file Excel Daily Report ITAS. */
export async function bacaItasExcel(buffer) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const catatan = [];
  let ws = null; let hr = 0; let col = {};
  for (const w of wb.worksheets) {
    for (let r = 1; r <= Math.min(20, w.rowCount); r++) {
      const m = {};
      w.getRow(r).eachCell((c, i) => { const k = LABEL[teks(c.value).toLowerCase()]; if (k && !(k in m)) m[k] = i; });
      if (m.noOrder && m.jenis) { ws = w; hr = r; col = m; break; }
    }
    if (ws) break;
  }
  if (!ws) throw new Error('Judul kolom tidak ditemukan. Pastikan ada kolom "NO ORDER" dan "JENIS PROSES" seperti template.');
  const c = {
    ...col,
    quotTgl: col.quot, dpInv: col.dp, dpPay: col.dp ? col.dp + 1 : undefined,
    lunasInv: col.lunas, lunasPay: col.lunas ? col.lunas + 1 : undefined,
  };
  const ambil = (row, k, fn = teks) => (c[k] ? fn(row.getCell(c[k]).value) : '');
  const orders = [];
  let cur = null;
  let kosongBeruntun = 0;
  for (let r = hr + 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const head = { tglOrder: ambil(row, 'tglOrder', tanggal), perusahaan: ambil(row, 'perusahaan'), customer: ambil(row, 'customer'), noOrder: ambil(row, 'noOrder') };
    const p = {
      mb: ambil(row, 'masaBerlaku'), jenis: ambil(row, 'jenis'), tempat: ambil(row, 'tempat'), pic: ambil(row, 'pic'),
      tglMasuk: ambil(row, 'tglMasuk', tanggal), tglFinish: ambil(row, 'tglFinish', tanggal), status: ambil(row, 'status'),
      remarks: ambil(row, 'remarks'), cv: ambil(row, 'cv', tanggal),
    };
    const acc = { quotTgl: ambil(row, 'quotTgl', tanggal), dpInv: ambil(row, 'dpInv', tanggal), dpPay: ambil(row, 'dpPay', tanggal), lunasInv: ambil(row, 'lunasInv', tanggal), lunasPay: ambil(row, 'lunasPay', tanggal) };
    const adaHead = Object.values(head).some(Boolean);
    const adaProses = Object.values(p).some(Boolean);
    if (!adaHead && !adaProses && !Object.values(acc).some(Boolean)) {
      if (++kosongBeruntun > 200) break; // sisa baris kosong yang hanya berformat
      continue;
    }
    kosongBeruntun = 0;
    if (adaHead) {
      cur = {
        ...head, jenisUtama: p.jenis, okProses: bacaOk(row.getCell(c.pic).value), ...acc, proses: [], cv: {}, sumber: r,
      };
      if (!cur.noOrder) catatan.push(`Baris ${r}: No Order kosong.`);
      orders.push(cur);
      continue;
    }
    if (!cur) { catatan.push(`Baris ${r} dilewati: belum ada baris order di atasnya.`); continue; }
    const mbTgl = tanggal(row.getCell(c.masaBerlaku || 1).value);
    const hasil = /hasil/i.test(p.mb) || /^\d{4}-\d{2}-\d{2}$/.test(mbTgl);
    const id = rowId();
    cur.proses.push({
      id, hasil, masaBerlaku: /^\d{4}-\d{2}-\d{2}$/.test(mbTgl) ? mbTgl : (hasil ? '' : p.mb), jenis: p.jenis, tempat: p.tempat, pic: p.pic,
      tglMasuk: p.tglMasuk, tglFinish: p.tglFinish, status: p.status, remarks: p.remarks, warna: warnaSel(row.getCell(c.jenis)),
    });
    if (p.cv) cur.cv[id] = p.cv;
    ['quotTgl', 'dpInv', 'dpPay', 'lunasInv', 'lunasPay'].forEach((k) => { if (acc[k] && !cur[k]) cur[k] = acc[k]; });
  }
  // Status ditulis seragam (mis. "dalam Proses" → "Dalam proses")
  const rapi = { 'dalam proses': 'Dalam proses', 'belum proses': 'Belum proses', selesai: 'Selesai', finish: 'Selesai', pending: 'Pending', ditolak: 'Ditolak' };
  orders.forEach((o) => {
    o.proses.forEach((r) => { const k = r.status.toLowerCase(); if (rapi[k]) r.status = rapi[k]; });
    o.id = orderId(o.noOrder) || `i_baris-${o.sumber}`;
    o.periode = periodeDari(o.tglOrder);
    o.selesai = ringkas(o).beres;
  });
  const hit = {};
  orders.forEach((o) => { hit[o.id] = (hit[o.id] || 0) + 1; });
  Object.entries(hit).filter(([, n]) => n > 1).forEach(([id, n]) => catatan.push(`No Order "${orders.find((o) => o.id === id).noOrder}" muncul ${n}x — yang terakhir dipakai.`));
  return { orders, catatan, sheet: ws.name, barisProses: orders.reduce((a, o) => a + o.proses.length, 0) };
}

/** Buat file Excel dengan tampilan sama seperti template (ungu = Tim Info, kuning = Accounting). */
export async function bukuItasExcel(orders) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('DAILY ITAS', { views: [{ state: 'frozen', xSplit: 4, ySplit: 3 }] });
  const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
  const garis = { style: 'thin', color: { argb: 'FF000000' } };
  const border = { top: garis, left: garis, bottom: garis, right: garis };
  const fUngu = fill('FFF422E8'); const fKuning = fill('FFFFFF00');

  KOL.forEach((k, i) => {
    const c2 = ws.getCell(2, i + 1); const c3 = ws.getCell(3, i + 1);
    const sub = ['quotTgl', 'dpInv', 'dpPay', 'lunasInv', 'lunasPay'].includes(k.k);
    c2.value = k.g; c3.value = sub ? k.l : null;
    [c2, c3].forEach((c) => {
      c.fill = k.w === 'kuning' ? fKuning : fUngu; c.font = { bold: true, size: 9 }; c.border = border;
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    });
  });
  // Gabung judul: DP (F2:G2), PELUNASAN (Q2:R2), lainnya 2 baris
  ws.mergeCells('F2:G2'); ws.mergeCells('Q2:R2');
  ['A', 'B', 'C', 'D', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P'].forEach((x) => ws.mergeCells(`${x}2:${x}3`));

  const tgl = (v) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
    return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : (v || null);
  };
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const okTeks = (v) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
    return m ? `*OK Proses ${+m[3]} ${BULAN[+m[2] - 1]} ${m[1]}` : (v || null);
  };
  const tulis = (r, i, v, font = {}, extra = {}) => {
    const c = ws.getCell(r, i);
    c.value = v; c.border = border;
    if (v instanceof Date) c.numFmt = 'd-mmm-yy';
    c.font = { size: 9, ...font };
    c.alignment = { vertical: 'middle', wrapText: true, ...(extra.align || {}) };
    if (extra.fill) c.fill = extra.fill;
  };
  const biru = { color: { argb: 'FF0E41E8' } };
  let r = 4;
  orders.forEach((o) => {
    const acc = (v) => (terisi(v) ? tgl(v) : '00-00-00');
    const head = [tgl(o.tglOrder), o.perusahaan, o.customer, o.noOrder && /^\d+$/.test(o.noOrder) ? +o.noOrder : o.noOrder,
      acc(o.quotTgl), acc(o.dpInv), acc(o.dpPay), null, o.jenisUtama || null, null, okTeks(o.okProses), null, null, null, null, null,
      tgl(o.lunasInv), tgl(o.lunasPay)];
    head.forEach((v, i) => tulis(r, i + 1, v, { bold: true, ...([1, 2, 3].includes(i) ? biru : {}) }, { align: { horizontal: i < 8 ? 'center' : 'left' } }));
    ws.getRow(r).height = 36;
    r++;
    (o.proses || []).forEach((p) => {
      const warnaFont = { color: { argb: barisBayar(p) ? 'FF27A34C' : 'FF0E41E8' } };
      const vals = Array(18).fill(null);
      vals[7] = p.masaBerlaku ? tgl(p.masaBerlaku) : (p.hasil ? 'HASIL PROSES' : null);
      vals[8] = p.jenis; vals[9] = p.tempat; vals[10] = p.pic; vals[11] = tgl(p.tglMasuk); vals[12] = tgl(p.tglFinish);
      vals[13] = p.status || null; vals[14] = p.remarks || null; vals[15] = tgl(o.cv?.[p.id]);
      vals.forEach((v, i) => {
        const font = i === 7 ? { bold: true } : i === 14 ? { color: { argb: 'FFFF0000' } } : i >= 8 && i <= 13 ? warnaFont : {};
        tulis(r, i + 1, v, font, { fill: i === 8 && WARNA[p.warna]?.bg ? fill(`FF${WARNA[p.warna].bg.slice(1)}`) : undefined, align: { horizontal: i === 7 ? 'center' : 'left' } });
      });
      r++;
    });
  });
  [17, 31.5, 21.4, 13.6, 11, 10, 10, 10.7, 29.5, 17.2, 12, 13.4, 13, 12, 30, 12, 10.2, 10.2].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  ws.getRow(2).height = 26; ws.getRow(3).height = 22;
  return wb.xlsx.writeBuffer();
}

export async function unduhItasExcel(orders, judul = 'Daily Report ITAS') {
  const buf = await bukuItasExcel(orders);
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `${judul} ${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
