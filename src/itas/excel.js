// Impor & ekspor Excel "Daily Report Team ITAS" (format sama dengan file TEST DAILY).
import { KOL, ringkas, barisBayar, rowId, orderId, periodeDari, WARNA, terisi, penerimaDari, HUBUNGAN } from './schema.js';

// "Jung Jiwoo, Ms (Istri)" → { nama: 'Jung Jiwoo, Ms', hubungan: 'Istri' }
const bacaKeluarga = (t) => {
  const m = new RegExp(`^(.*?)\\s*\\((${HUBUNGAN.join('|')})\\)\\s*$`, 'i').exec(String(t || '').trim());
  if (!m) return { nama: String(t || '').trim(), hubungan: '' };
  return { nama: m[1], hubungan: HUBUNGAN.find((h) => h.toLowerCase() === m[2].toLowerCase()) };
};
const miripNama = (t) => /(^|[\s,])(mr|ms|mrs|miss|mstr|master)\.?(\s|$)/i.test(t || '');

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
/** Cari tanggal di dalam teks: "12 Maret 2025", "30 Mar 26", "04NOV25", "16/5/25". Hasil ISO atau ''. */
export function tglDalamTeks(t) {
  const s = String(t || '');
  let m = /(\d{1,2})\s*([A-Za-z]{3,})\.?\s*'?(\d{4}|\d{2})\b/.exec(s);
  if (m) {
    const k = m[2].toLowerCase();
    const bl = BULAN_ID[k] || MON[k.slice(0, 3)];
    if (bl && +m[1] >= 1 && +m[1] <= 31) return `${m[3].length === 2 ? 2000 + +m[3] : m[3]}-${pad(bl)}-${pad(+m[1])}`;
  }
  m = /\b(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\b/.exec(s);
  if (m) return `${m[3].length === 2 ? 2000 + +m[3] : m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  return '';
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
  if (!ws) {
    const alt = await bacaFormatPerusahaan(wb);
    if (alt) return alt;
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
    // Baris lanjutan yang hanya berisi nama di kolom Customer = keluarga TKA yang ikut
    const hanyaCustomer = cur && head.customer && !head.tglOrder && !head.perusahaan && !head.noOrder;
    if (hanyaCustomer) { (cur.keluarga ||= []).push(bacaKeluarga(head.customer)); head.customer = ''; }
    const adaHead = Object.values(head).some(Boolean);
    const adaProses = Object.values(p).some(Boolean);
    if (hanyaCustomer && !adaProses) { kosongBeruntun = 0; continue; }
    if (!adaHead && !adaProses && !Object.values(acc).some(Boolean)) {
      if (++kosongBeruntun > 200) break; // sisa baris kosong yang hanya berformat
      continue;
    }
    kosongBeruntun = 0;
    if (adaHead) {
      cur = {
        ...head, jenisUtama: p.jenis, penerima: penerimaDari(p.jenis), okProses: bacaOk(row.getCell(c.pic).value), ...acc, proses: [], cv: {}, sumber: r, catatan: p.remarks,
        masaBerlaku: /^\d{4}-\d{2}-\d{2}$/.test(tanggal(row.getCell(c.masaBerlaku || 1).value)) ? tanggal(row.getCell(c.masaBerlaku || 1).value) : '',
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
  idUnik(orders, catatan);
  return { orders, catatan, sheet: ws.name, barisProses: orders.reduce((a, o) => a + o.proses.length, 0) };
}

// No Order yang sama untuk beberapa order (mis. ITAS + EPO + Mutasi Paspor): simpan terpisah dengan akhiran -2, -3 …
function idUnik(orders, catatan) {
  const hit = {};
  const dobel = new Set();
  orders.forEach((o) => {
    hit[o.id] = (hit[o.id] || 0) + 1;
    if (hit[o.id] > 1) { dobel.add(o.noOrder); o.id = `${o.id}-${hit[o.id]}`; }
  });
  if (dobel.size) catatan.push(`${dobel.size} No Order dipakai lebih dari satu order (mis. ${[...dobel].slice(0, 3).join(', ')}). Masing-masing disimpan sebagai order terpisah.`);
}

/**
 * Format laporan per perusahaan (mis. sheet TSPMFF): kolom COMPANY NAME/SPONSOR, NAME, NO ORDER, MASA BERLAKU,
 * ORDER ITEM, INSTASI, PIC, TGL. DOK MASUK, TGL. FINISH, STATUS, REMARK, INVOICE, TGL CV, TGL CV, TGL, DOC DIANTAR.
 * Tanggal order diambil dari teks order item ("ITAS Baru - Nanda 6 Maret 2025").
 */
async function bacaFormatPerusahaan(wb) {
  const LBL = {
    'company name/sponsor': 'perusahaan', 'company name': 'perusahaan', name: 'customer', 'customer name': 'customer', 'no order': 'noOrder',
    'masa berlaku': 'masaBerlaku', 'order item': 'jenis', instasi: 'tempat', instansi: 'tempat', 'processing place': 'tempat', pic: 'pic',
    'tgl. dok masuk': 'tglMasuk', 'tgl dok masuk': 'tglMasuk', 'tgl. finish': 'tglFinish', 'tgl finish': 'tglFinish', status: 'status',
    remark: 'remark', remarks: 'remark', invoice: 'invoice', 'tgl cv': 'cv', tgl: 'tgl', 'doc diantar': 'diantar',
  };
  const orders = []; const catatan = []; const sheets = [];
  for (const ws of wb.worksheets) {
    let hr = 0; const c = {};
    for (let r = 1; r <= Math.min(15, ws.rowCount) && !hr; r++) {
      const m = {};
      ws.getRow(r).eachCell((cell, i) => {
        const k = LBL[teks(cell.value).toLowerCase().replace(/\s+/g, ' ')];
        if (!k) return;
        if (k === 'cv' && m.cv) m.cv2 = i; else if (!(k in m)) m[k] = i;
      });
      if (m.noOrder && m.jenis && m.tempat) { hr = r; Object.assign(c, m); }
    }
    if (!hr) continue;
    sheets.push(ws.name);
    const v = (row, k) => (c[k] ? teks(row.getCell(c[k]).value) : '');
    const raw0 = (row, k) => (c[k] ? raw(row.getCell(c[k]).value) : null);
    const tgl = (row, k) => (c[k] ? tanggal(row.getCell(c[k]).value) : '');
    const isIso = (x) => /^\d{4}-\d{2}-\d{2}$/.test(x);
    let cur = null; let kosong = 0;
    const catat = (t) => { if (cur && t) cur._cat.push(t); };
    const tambahInvoice = (t) => {
      if (!cur || !t) return;
      if (!cur._inv.includes(t)) cur._inv.push(t);
      if (/lunas/i.test(t)) { const d = tglDalamTeks(t.replace(/(\d{1,2})([A-Za-z]{3})(\d{2})/, '$1 $2 $3')); if (d) cur.lunasPay = d; }
    };
    for (let r = hr + 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const d = {
        perusahaan: v(row, 'perusahaan'), customer: v(row, 'customer'), noOrder: v(row, 'noOrder'), jenis: v(row, 'jenis'),
        tempat: v(row, 'tempat'), pic: v(row, 'pic'), status: v(row, 'status'), remark: v(row, 'remark'), invoice: v(row, 'invoice'),
        diantar: v(row, 'diantar'),
      };
      const mbRaw = raw0(row, 'masaBerlaku'); const mb = tgl(row, 'masaBerlaku');
      const masuk = tgl(row, 'tglMasuk'); const fin = tgl(row, 'tglFinish');
      const cv1 = tgl(row, 'cv'); const cv2 = tgl(row, 'cv2'); const tgl3 = tgl(row, 'tgl');
      const ada = Object.values(d).some(Boolean) || mb || masuk || fin || cv1 || cv2 || tgl3;
      if (!ada) { if (++kosong > 200) break; continue; }
      kosong = 0;
      const catatanSel = (x) => x && /^\*|^note|^\[|rencana|akan pergi|cancel/i.test(x);
      if (/^no\.? order$/i.test(d.noOrder)) continue; // baris kedua judul (sel gabung)
      if (d.noOrder) {
        // Baris judul order
        const tOrder = tglDalamTeks(d.jenis);
        cur = {
          tglOrder: tOrder, perusahaan: d.perusahaan, customer: d.customer, noOrder: d.noOrder, jenisUtama: d.jenis, penerima: penerimaDari(d.jenis), okProses: '',
          quotTgl: '', dpInv: '', dpPay: '', lunasInv: '', lunasPay: '', proses: [], cv: {}, sumber: r, _cat: [], _inv: [],
        };
        if (!tOrder) catatan.push(`Baris ${r} (${d.noOrder}): tanggal order tidak ditemukan di "${d.jenis}".`);
        orders.push(cur);
        // "*OK Proses" bisa ada di kolom INSTASI atau PIC; catatan lain dari kolom berikutnya
        [d.tempat, d.pic].forEach((x) => { if (/ok\s*proses/i.test(x)) cur.okProses = x.replace(/\s+/g, ' ').replace(/^\*\s*/, '*'); });
        const tempatAsli = d.tempat && !/ok\s*proses/i.test(d.tempat) && !catatanSel(d.tempat);
        const picAsli = d.pic && !/ok\s*proses/i.test(d.pic) && !catatanSel(d.pic);
        [d.tempat, d.pic].filter((x) => x && !/ok\s*proses/i.test(x) && catatanSel(x)).forEach(catat);
        [c.tglMasuk, c.tglFinish].forEach((ci) => { const x = teks(row.getCell(ci).value); if (x && !isIso(tanggal(row.getCell(ci).value)) && !/^finish/i.test(x)) catat(x); });
        [d.status, d.remark].forEach(catat);
        tambahInvoice(d.invoice);
        if (isIso(mb)) cur.masaBerlaku = mb;
        if (mbRaw !== null && mbRaw !== '' && !isIso(mb)) catat(`Masa berlaku: ${teks(mbRaw)}`);
        // Order satu langkah: proses tercatat di baris judul yang sama
        if (tempatAsli && (picAsli || isIso(masuk) || fin)) {
          d.jenis = d.jenis.replace(/\s+-\s+.*$/, '').trim();
          d.status = ''; d.remark = ''; d.invoice = '';
        } else continue;
      }
      if (!cur) { catatan.push(`Baris ${r} dilewati: belum ada baris order di atasnya.`); continue; }
      // Judul order kadang ada di baris berikutnya (kolom ORDER ITEM baris judul kosong)
      if (!cur.jenisUtama && cur.proses.length === 0 && d.jenis && tglDalamTeks(d.jenis) && (!d.tempat || /ok\s*proses/i.test(d.tempat) || /ok\s*proses/i.test(d.pic))) {
        cur.jenisUtama = d.jenis; cur.penerima = penerimaDari(d.jenis); cur.tglOrder = tglDalamTeks(d.jenis);
        [d.tempat, d.pic].forEach((x) => { if (/ok\s*proses/i.test(x)) cur.okProses = x.replace(/\s+/g, ' ').replace(/^\*\s*/, '*'); else if (x) catat(x); });
        const mt = teks(row.getCell(c.tglMasuk).value); if (mt) catat(mt);
        [d.status, d.remark].forEach(catat);
        const i = catatan.findIndex((x) => x.includes(`(${cur.noOrder})`)); if (i >= 0) catatan.splice(i, 1);
        continue;
      }
      // Keterangan: "PIC Woori : …", "Request: …", "Alamat : …", "Jabatan : …"
      if (d.perusahaan && !d.noOrder) catat(d.perusahaan);
      if (d.customer && !d.noOrder) {
        if (miripNama(d.customer) || warnaSel(row.getCell(c.customer)) === 'abu') (cur.keluarga ||= []).push(bacaKeluarga(d.customer));
        else catat(d.customer);
      }
      const barisProses = d.jenis && (d.tempat || d.pic || masuk || fin || cv1);
      if (!barisProses) { if (d.jenis) catat(d.jenis); tambahInvoice(d.invoice); continue; }
      // TGL. FINISH: "Finished 20 Mar 25" / "Finish by sistem" = selesai; tanggal saja = target
      const finTeks = teks(row.getCell(c.tglFinish).value);
      let status = ''; let tglFinish = ''; const cat = [];
      if (/^(finish|finsih|by sistem)/i.test(finTeks)) { status = 'Selesai'; tglFinish = tglDalamTeks(finTeks); }
      else if (isIso(fin)) tglFinish = fin;
      else if (finTeks) { cat.push(finTeks); if (/dionline|online|proses/i.test(finTeks)) status = 'Dalam proses'; }
      if (/^dalam proses$/i.test(d.status)) { status = status || 'Dalam proses'; d.status = ''; }
      if (/cancel/i.test(teks(row.getCell(c.tglMasuk).value))) status = 'Ditolak';
      const masukTeks = teks(row.getCell(c.tglMasuk).value);
      if (masukTeks && !isIso(masuk)) cat.push(masukTeks);
      const id = rowId();
      cur.proses.push({
        id, hasil: (mbRaw !== null && mbRaw !== '') || false, masaBerlaku: isIso(mb) ? mb : (mbRaw ? teks(mbRaw).slice(0, 60) : ''),
        jenis: d.jenis, tempat: d.tempat, pic: d.pic, tglMasuk: isIso(masuk) ? masuk : '', tglFinish, status,
        remarks: [...cat, d.status, d.remark].filter(Boolean).join('\n'), warna: warnaSel(row.getCell(c.jenis)),
      });
      const cvTeks = [cv1, cv2, tgl3].filter(Boolean);
      if (cvTeks.length) cur.cv[id] = cvTeks.map((x) => (isIso(x) ? x : x)).join(' · ').slice(0, 60);
      if (cvTeks.length && !isIso(cvTeks[0])) cur.cv[id] = cvTeks.join(' · ').slice(0, 60);
      else if (cvTeks.length) cur.cv[id] = cvTeks[0];
      tambahInvoice(d.invoice);
      if (d.diantar) catat(`Doc diantar: ${d.diantar}`);
    }
  }
  if (!sheets.length) return null;
  const rapiStatus = (o) => o.proses.forEach((p) => { if (!p.status && p.tglFinish && p.tglFinish < new Date().toISOString().slice(0, 10) && /finish/i.test(p.remarks)) p.status = 'Selesai'; });
  orders.forEach((o) => {
    rapiStatus(o);
    o.catatan = o._cat.join('\n').slice(0, 2000);
    o.lunasInv = o._inv.join(' · ').slice(0, 60);
    delete o._cat; delete o._inv;
    o.id = orderId(o.noOrder) || `i_baris-${o.sumber}`;
    o.periode = periodeDari(o.tglOrder);
    o.selesai = ringkas(o).beres;
  });
  // Judul tanpa tanda "-" (mis. "ITAS Alih Jabatan Fera 19 November 2026"): pakai nama yang sudah dikenal dari order lain
  const kenal = new Set(orders.map((o) => o.penerima).filter(Boolean));
  orders.forEach((o) => {
    if (o.penerima) return;
    const m = /([A-Za-z]+)\s+\d{1,2}\s+[A-Za-z]+\s+\d{2,4}/.exec(o.jenisUtama || '');
    if (m && kenal.has(m[1])) o.penerima = m[1];
  });
  idUnik(orders, catatan);
  return { orders, catatan, sheet: sheets.join(', '), barisProses: orders.reduce((a, o) => a + o.proses.length, 0), format: 'perusahaan' };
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
      acc(o.quotTgl), acc(o.dpInv), acc(o.dpPay), tgl(o.masaBerlaku), (o.penerima && !penerimaDari(o.jenisUtama) ? `${o.jenisUtama || ''} - ${o.penerima}`.replace(/^ - /, '') : o.jenisUtama) || null, null, okTeks(o.okProses), null, null, null, o.catatan || null, null,
      tgl(o.lunasInv), tgl(o.lunasPay)];
    head.forEach((v, i) => tulis(r, i + 1, v, { bold: true, ...([1, 2, 3].includes(i) ? biru : {}) }, { align: { horizontal: i < 8 ? 'center' : 'left' } }));
    ws.getRow(r).height = 36;
    r++;
    const awal = r;
    const kel = o.keluarga || [];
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
    // Keluarga TKA: di kolom Customer baris berikutnya, latar abu-abu seperti template
    kel.forEach((k, i) => {
      const baris = awal + i;
      if (baris >= r) { for (let j = 1; j <= 18; j++) tulis(baris, j, null); r = baris + 1; }
      tulis(baris, 3, `${k.nama}${k.hubungan ? ` (${k.hubungan})` : ''}`, { bold: true }, { fill: fill('FFD9D9D9'), align: { horizontal: 'center' } });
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
