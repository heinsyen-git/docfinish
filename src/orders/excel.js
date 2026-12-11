// Impor & ekspor Excel untuk "Daily Order Proses Report" (format sama dengan template).
import { KOLOM, STATUS, orderId, periodeDari } from './schema.js';

const pad = (n) => String(n).padStart(2, '0');
const isoUTC = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7, aug: 8, agu: 8, agt: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, des: 12 };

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
  return String(v).replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
}
// Tanggal: Date asli Excel, atau teks "05-Dec-2026" / "5/12/2026"
function tanggal(v) {
  const r = raw(v);
  if (r instanceof Date) return isoUTC(r);
  const s = teks(r);
  let m = /^(\d{1,2})[-/ ]([A-Za-z]{3,})[-/ ](\d{2,4})$/.exec(s);
  if (m && MON[m[2].slice(0, 3).toLowerCase()]) {
    const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    return `${y}-${pad(MON[m[2].slice(0, 3).toLowerCase()])}-${pad(+m[1])}`;
  }
  m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
  if (m) return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  return s; // teks lain (mis. kode billing) disimpan apa adanya
}

const CONTOH = (o) => o.noOrder === 'ORD-001' && /contoh/i.test(o.perusahaan);

/** Baca file Excel template Daily Order. Data mulai baris 6, kolom A–V. */
export async function bacaOrderExcel(buffer) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.getWorksheet('Daily Order') || wb.worksheets[0];
  const rows = [];
  const catatan = [];
  let dilewati = 0;
  for (let r = 6; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const o = {};
    let ada = false;
    KOLOM.forEach((k, i) => {
      const cell = row.getCell(i + 1).value;
      const v = k.kind === 'text' ? teks(cell) : tanggal(cell);
      o[k.f] = v;
      if (v) ada = true;
    });
    if (!ada) continue;
    if (CONTOH(o)) { dilewati++; continue; }
    if (!STATUS.includes(o.status)) {
      if (o.status) catatan.push(`Baris ${r}: status "${o.status}" tidak dikenal, diganti "Blm Proses".`);
      o.status = 'Blm Proses';
    }
    if (!o.noOrder) catatan.push(`Baris ${r}: No. Order kosong.`);
    o.id = orderId(o.noOrder) || `o_baris-${r}-${Date.now()}`;
    o.periode = periodeDari(o.tglOrder);
    o.sumber = r;
    rows.push(o);
  }
  // No. Order yang muncul lebih dari sekali
  const hit = {};
  rows.forEach((o) => { if (o.noOrder) hit[o.id] = (hit[o.id] || 0) + 1; });
  Object.entries(hit).filter(([, n]) => n > 1).forEach(([id]) => {
    const no = rows.find((o) => o.id === id).noOrder;
    catatan.push(`No. Order "${no}" muncul ${hit[id]}x — baris terakhir yang dipakai.`);
  });
  return { rows, catatan, dilewati, sheet: ws.name };
}

/** Buat file Excel dengan format template (judul, grup tim berwarna, dropdown status). */
export async function bukuOrderExcel(orders) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Daily Order', { views: [{ state: 'frozen', xSplit: 4, ySplit: 5 }] });
  const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
  const putih = { color: { argb: 'FFFFFFFF' }, bold: true };
  const garis = { style: 'thin', color: { argb: 'FFBFBFBF' } };
  const border = { top: garis, left: garis, bottom: garis, right: garis };

  ws.mergeCells('A1:V1');
  ws.getCell('A1').value = 'DAILY ORDER PROSES REPORT';
  ws.getCell('A1').font = { bold: true, size: 14 };
  ws.mergeCells('A2:V2');
  ws.getCell('A2').value = `Diekspor ${new Date().toLocaleString('id-ID')} · ${orders.length} order · Warna: BIRU = ITAS TEAM · ORANYE = ACCOUNTING · TEAL = PNBP · UNGU = DPKK`;
  ws.getCell('A2').font = { italic: true, size: 9, color: { argb: 'FF595959' } };

  const grup = [['A3:D3', 'ITAS TEAM', 'FF1F4E79'], ['E3:G3', 'ACCOUNTING', 'FFC55A11'], ['H3:J3', 'ITAS TEAM', 'FF1F4E79'],
    ['K3', 'ACCOUNTING', 'FFC55A11'], ['L3:Q3', 'ITAS TEAM', 'FF1F4E79'], ['R3:S3', 'ACCOUNTING', 'FFC55A11'], ['T3:V3', '', 'FF7F7F7F']];
  grup.forEach(([rg, t, c]) => {
    if (rg.includes(':')) ws.mergeCells(rg);
    const cell = ws.getCell(rg.split(':')[0]);
    cell.value = t; cell.fill = fill(c); cell.font = putih; cell.alignment = { horizontal: 'center' };
  });

  const h4 = ['Tgl Order', 'Company Name / Sponsor', 'Customer Name', 'No. Order', 'Tgl Quotation', 'DP Invoice', '', 'Jenis Proses', 'Tempat', 'PIC',
    'Tgl Cash Voucher', 'Tgl Masuk', 'Tgl Selesai', 'PNBP', '', 'DPKK', '', 'Pelunasan', '', 'Tgl Kirim Doc Finish', 'Status', 'Remark'];
  const h5 = ['', '', '', '', '', 'Tgl INV', 'Tgl Payment', '', '', '', '', '', '', 'Tgl INV / Kode Billing', 'Tgl Payment',
    'Tgl INV / Kode Billing', 'Tgl Payment', 'Tgl INV', 'Tgl Payment', '', '', ''];
  const warna4 = ['2E75B6', '2E75B6', '2E75B6', '2E75B6', 'ED7D31', 'C55A11', 'C55A11', '2E75B6', '2E75B6', '2E75B6', 'ED7D31', '2E75B6', '2E75B6',
    '0E7C7B', '0E7C7B', '5B3F8C', '5B3F8C', 'C55A11', 'C55A11', 'C00000', 'C00000', '548235'];
  h4.forEach((t, i) => {
    const c4 = ws.getCell(4, i + 1); const c5 = ws.getCell(5, i + 1);
    c4.value = t; c5.value = h5[i];
    [c4, c5].forEach((c) => { c.fill = fill(`FF${warna4[i]}`); c.font = putih; c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; c.border = border; });
  });
  ['A', 'B', 'C', 'D', 'E', 'H', 'I', 'J', 'K', 'L', 'M', 'T', 'U', 'V'].forEach((c) => ws.mergeCells(`${c}4:${c}5`));
  ['F4:G4', 'N4:O4', 'P4:Q4', 'R4:S4'].forEach((rg) => ws.mergeCells(rg));

  const isoKeDate = (v) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
    return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : (v || null);
  };
  orders.forEach((o, i) => {
    const r = 6 + i;
    KOLOM.forEach((k, j) => {
      const c = ws.getCell(r, j + 1);
      const v = k.kind === 'text' ? (o[k.f] || null) : isoKeDate(o[k.f]);
      c.value = v;
      if (v instanceof Date) c.numFmt = 'dd-mmm-yyyy';
      c.border = border;
      c.alignment = { vertical: 'top', wrapText: k.f === 'remark' || k.f === 'perusahaan' };
    });
  });
  const last = Math.max(205, 5 + orders.length + 50);
  ws.dataValidations.add(`U6:U${last}`, { type: 'list', allowBlank: true, formulae: [`"${STATUS.join(',')}"`] });
  const lebar = [12, 30, 22, 14, 13, 12, 12, 18, 14, 12, 13, 12, 12, 16, 12, 16, 12, 12, 12, 14, 12, 30];
  lebar.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  ws.getRow(4).height = 30;

  return wb.xlsx.writeBuffer();
}

export async function unduhOrderExcel(orders, judul = 'Daily Order Proses Report') {
  const buf = await bukuOrderExcel(orders);
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${judul} ${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
