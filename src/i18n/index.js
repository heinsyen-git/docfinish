// Pilihan bahasa: Indonesia (sumber), English, 한국어.
// Teks aplikasi ditulis dalam bahasa Indonesia; lapisan ini menerjemahkan teks yang tampil di layar
// (teks, placeholder, title, aria-label, confirm/alert) memakai kamus. Isian data pengguna tidak disentuh.
import { KAMUS, BLN, BULAN_PANJANG } from './kamus';

export const BAHASA = [
  { id: 'id', label: 'Indonesia', pendek: 'ID' },
  { id: 'en', label: 'English', pendek: 'EN' },
  { id: 'ko', label: '한국어', pendek: 'KO' },
];
const KUNCI = 'woori:bahasa';
let lang = 'id';
try { const s = localStorage.getItem(KUNCI); if (s === 'en' || s === 'ko') lang = s; } catch { /* abaikan */ }
const pendengar = new Set();
export const getLang = () => lang;
export const subscribeLang = (fn) => { pendengar.add(fn); return () => pendengar.delete(fn); };

const PETA = new Map();
KAMUS.forEach(([id, en, ko]) => PETA.set(id, { en, ko }));
const kata = (s) => PETA.get(s)?.[lang];

// ---------- Tanggal ----------
const BLN_ID_RE = 'Jan|Feb|Mar|Apr|Mei|Jun|Jul|Agu|Sep|Okt|Nov|Des';
const BULAN_ID_RE = BULAN_PANJANG.id.join('|');
const iBln = (s) => { const i = BLN.id.indexOf(s); return i >= 0 ? i : BULAN_PANJANG.id.indexOf(s); };
const tglTeks = (d, mi, y, jam) => {
  if (lang === 'ko') return `${y}년 ${mi + 1}월 ${+d}일${jam ? ` ${jam}` : ''}`;
  return `${+d} ${BLN.en[mi]} ${y}${jam ? `, ${jam}` : ''}`;
};
// "17 Des 2026", "17 Desember 2026", "17 Des 2026, 13.37" di dalam kalimat
const gantiTanggal = (s) => s
  .replace(new RegExp(`\\b(\\d{1,2}) (${BULAN_ID_RE}|${BLN_ID_RE}) (\\d{4})(?:, (\\d{1,2})\\.(\\d{2}))?\\b`, 'g'),
    (_, d, b, y, h, m) => tglTeks(d, iBln(b), y, h ? `${h.padStart(2, '0')}:${m}` : ''))
  .replace(new RegExp(`\\b(${BULAN_ID_RE}) (\\d{4})\\b`, 'g'), (_, b, y) => (lang === 'ko' ? `${y}년 ${iBln(b) + 1}월` : `${BULAN_PANJANG.en[iBln(b)]} ${y}`));

const daftar = (s) => s.split(', ').map((x) => tr1(x) ?? x).join(', ');
const E = (en, ko) => (lang === 'ko' ? ko : en);

// Pola untuk teks yang berisi angka/nama. Fungsi menerima hasil regex, mengembalikan terjemahan.
const POLA = [
  [/^Lihat (\d+) proses berjalan$/, (m) => E(`Show ${m[1]} running processes`, `진행 중 처리 ${m[1]}건 보기`)],
  [/^Lihat (\d+) proses$/, (m) => E(`Show ${m[1]} processes`, `처리 ${m[1]}건 보기`)],
  [/^Tampilkan yang berjalan saja \((\d+)\)$/, (m) => E(`Show running only (${m[1]})`, `진행 중만 보기 (${m[1]})`)],
  [/^Tampilkan semua proses \((\d+)\)$/, (m) => E(`Show all processes (${m[1]})`, `모든 처리 보기 (${m[1]})`)],
  [/^Tampilkan yang belum lengkap \(([\d.]+)\)$/, (m) => E(`Show incomplete (${m[1]})`, `미완성만 보기 (${m[1]})`)],
  [/^(\d+) lewat target$/, (m) => E(`${m[1]} overdue`, `${m[1]}건 기한 초과`)],
  [/^(\d+) selesai hari ini$/, (m) => E(`${m[1]} due today`, `${m[1]}건 오늘 마감`)],
  [/^(\d+)\/(\d+) selesai$/, (m) => E(`${m[1]}/${m[2]} done`, `${m[1]}/${m[2]} 완료`)],
  [/^(\d+) proses berjalan$/, (m) => E(`${m[1]} running processes`, `진행 중 ${m[1]}건`)],
  [/^(\d+) sub-proses$/, (m) => E(`${m[1]} sub-processes`, `하위 처리 ${m[1]}건`)],
  [/^(\d+) cash voucher belum diisi$/, (m) => E(`${m[1]} cash voucher not filled`, `현금 전표 ${m[1]}건 미입력`)],
  [/^Berakhir (\d+) hari lagi$/, (m) => E(`Ends in ${m[1]} days`, `${m[1]}일 후 만료`)],
  [/^Masa berlaku s\.d\. (.+)$/, (m) => E(`Valid until ${m[1]}`, `유효기간 ${m[1]}`)],
  [/^Masa berlaku berakhir (\S+) s\.d\. (\S+)$/, (m) => E(`Validity ends ${m[1]} to ${m[2]}`, `유효기간 만료 ${m[1]} ~ ${m[2]}`)],
  [/^Order tanggal (.+)$/, (m) => E(`Orders on ${m[1]}`, `${m[1]} 주문`)],
  [/^Order (\d{2}-\w{3}-\d{2}) s\.d\. (\d{2}-\w{3}-\d{2})$/, (m) => E(`Orders ${m[1]} to ${m[2]}`, `${m[1]} ~ ${m[2]} 주문`)],
  [new RegExp(`^Order (${BULAN_ID_RE}) (\\d{4})$`), (m) => E(`Orders ${BULAN_PANJANG.en[iBln(m[1])]} ${m[2]}`, `${m[2]}년 ${iBln(m[1]) + 1}월 주문`)],
  [/^Order (\d[\w-]*) · (.+)$/, (m) => E(`Order ${m[1]} · ${m[2]}`, `주문 ${m[1]} · ${m[2]}`)],
  [/^Order baru · salinan dari (.+)$/, (m) => E(`New order · copy of ${m[1]}`, `새 주문 · ${m[1]} 복사본`)],
  [/^OK proses (.+)$/, (m) => E(`OK to process ${m[1]}`, `처리 승인 ${m[1]}`)],
  [/^\*OK Proses (.+)$/, (m) => E(`*OK to process ${m[1]}`, `*처리 승인 ${m[1]}`)],
  [/^Diterima: (.+)$/, (m) => E(`Received by: ${m[1]}`, `접수: ${m[1]}`)],
  [/^Diterima$/, () => E('Received by', '접수')],
  [/^cari “(.+)”$/, (m) => E(`search “${m[1]}”`, `검색 “${m[1]}”`)],
  [/^Total (Rp .+)$/, (m) => E(`Total ${m[1]}`, `합계 ${m[1]}`)],
  [/^Total invoice (Rp .+)$/, (m) => E(`Invoice total ${m[1]}`, `청구 합계 ${m[1]}`)],
  [/^Nominal payment (Rp .+)$/, (m) => E(`Payment amount ${m[1]}`, `입금액 ${m[1]}`)],
  [/^Sisa (Rp .+)$/, (m) => E(`Balance ${m[1]}`, `잔액 ${m[1]}`)],
  [/^Belum diisi: (.+)$/, (m) => E(`Not filled: ${daftar(m[1])}`, `미입력: ${daftar(m[1])}`)],
  [/^Wajib diisi: (.+)\.$/, (m) => E(`Required: ${daftar(m[1])}.`, `필수 입력: ${daftar(m[1])}.`)],
  [/^Data belum lengkap \((\d+)\/(\d+) kolom terisi\)\.$/, (m) => E(`Data incomplete (${m[1]}/${m[2]} fields filled).`, `데이터 미완성 (${m[2]}개 중 ${m[1]}개 입력).`)],
  [/^Tetap simpan sekarang dan lengkapi nanti\?$/, () => E('Save now anyway and complete it later?', '지금 저장하고 나중에 완성할까요?')],
  [/^Belum ada data untuk (.+)\. Gunakan “Impor Excel” atau “Input Data Baru”\.$/, (m) => E(`No data for ${m[1]} yet. Use “Import Excel” or “New entry”.`, `${m[1]} 데이터가 없습니다. “Excel 가져오기” 또는 “새 데이터 입력”을 사용하세요.`)],
  [/^Hapus dokumen (.*?) — (.*)\? Data yang dihapus tidak bisa dikembalikan\.$/, (m) => E(`Delete document ${m[1]} — ${m[2]}? Deleted data cannot be restored.`, `서류 ${m[1]} — ${m[2]}을(를) 삭제할까요? 삭제한 데이터는 복구할 수 없습니다.`)],
  [/^Hapus order (.+) \((.*)\) beserta (\d+) baris prosesnya\? Tidak bisa dikembalikan\.$/, (m) => E(`Delete order ${m[1]} (${m[2]}) with its ${m[3]} process rows? This cannot be undone.`, `주문 ${m[1]} (${m[2]})과(와) 처리 행 ${m[3]}개를 삭제할까요? 되돌릴 수 없습니다.`)],
  [/^Hapus tagihan "(.*)"\?$/, (m) => E(`Delete bill "${m[1]}"?`, `청구 "${m[1]}"을(를) 삭제할까요?`)],
  [/^Hapus baris "(.*)"\?$/, (m) => E(`Delete row "${m[1]}"?`, `행 "${m[1]}"을(를) 삭제할까요?`)],
  [/^Tambahkan (\d+) baris ke bawah rincian yang sudah ada\?$/, (m) => E(`Add ${m[1]} rows below the existing details?`, `기존 내역 아래에 ${m[1]}개 행을 추가할까요?`)],
  [/^No order "(.+)" sudah dipakai order lain\. Simpan sebagai order terpisah dengan No Order yang sama\?$/, (m) => E(`Order no. "${m[1]}" is already used by another order. Save as a separate order with the same number?`, `주문번호 "${m[1]}"은(는) 이미 다른 주문에서 사용 중입니다. 같은 번호의 별도 주문으로 저장할까요?`)],
  [/^Impor ([\d.]+) order$/, (m) => E(`Import ${m[1]} orders`, `주문 ${m[1]}건 가져오기`)],
  [/^Impor ([\d.]+) baris$/, (m) => E(`Import ${m[1]} rows`, `${m[1]}행 가져오기`)],
  [/^\(([\d.]+) baris\)$/, (m) => E(`(${m[1]} rows)`, `(${m[1]}행)`)],
  [/^Gagal memuat data: (.*)$/, (m) => E(`Failed to load data: ${m[1]}`, `데이터를 불러오지 못했습니다: ${m[1]}`)],
  [/^Gagal memuat semua data: (.*)$/, (m) => E(`Failed to load all data: ${m[1]}`, `전체 데이터를 불러오지 못했습니다: ${m[1]}`)],
  [/^Gagal menyimpan data: (.*)$/, (m) => E(`Failed to save data: ${m[1]}`, `데이터를 저장하지 못했습니다: ${m[1]}`)],
  [/^Gagal menghapus data: (.*)$/, (m) => E(`Failed to delete data: ${m[1]}`, `데이터를 삭제하지 못했습니다: ${m[1]}`)],
  [/^Impor berhenti karena error: (.*)\. Data yang sudah masuk tetap tersimpan; Anda bisa mengulang impor dengan aman \(tidak akan dobel\)\.$/, (m) => E(`Import stopped due to an error: ${m[1]}. Data already imported is kept; you can safely import again (no duplicates).`, `오류로 가져오기가 중단되었습니다: ${m[1]}. 이미 가져온 데이터는 유지되며, 중복 없이 다시 가져올 수 있습니다.`)],
  [/^minimal (\d+) karakter$/, (m) => E(`at least ${m[1]} characters`, `최소 ${m[1]}자`)],
  [/^Kunci otomatis (\d+) menit$/, (m) => E(`Auto-lock ${m[1]} minutes`, `자동 잠금 ${m[1]}분`)],
  [/^(\d+) menit$/, (m) => E(`${m[1]} minutes`, `${m[1]}분`)],
  [/^(\d+) jam$/, (m) => E(`${m[1]} hour${m[1] === '1' ? '' : 's'}`, `${m[1]}시간`)],
  [/^Tunggu (\d+) detik$/, (m) => E(`Wait ${m[1]} seconds`, `${m[1]}초 기다리세요`)],
  [/^Buat akun (\S+) \((\w+), (.+)\)$/, (m) => E(`Create account ${m[1]} (${m[2]}, ${tr1(m[3]) ?? m[3]})?`, `계정 ${m[1]} (${m[2]}, ${tr1(m[3]) ?? m[3]})을(를) 만들까요?`)],
  [/^Akun (\S+) dibuat\. Sampaikan password awal secara langsung \(bukan lewat grup chat\) dan minta ia menggantinya di Pengaturan\.$/, (m) => E(`Account ${m[1]} created. Give the initial password in person (not via group chat) and ask them to change it in Settings.`, `계정 ${m[1]}이(가) 생성되었습니다. 초기 비밀번호는 직접 전달하고(단체 채팅 금지) 설정에서 변경하도록 안내하세요.`)],
  [/^Link reset password dikirim ke (\S+)\.$/, (m) => E(`Password reset link sent to ${m[1]}.`, `${m[1]}(으)로 비밀번호 재설정 링크를 보냈습니다.`)],
  [/^Kirim reset password ke (\S+)$/, (m) => E(`Send password reset to ${m[1]}?`, `${m[1]}(으)로 비밀번호 재설정을 보낼까요?`)],
  [/^Ubah divisi ke (.+)$/, (m) => E(`Change division to ${tr1(m[1]) ?? m[1]}`, `부서를 ${tr1(m[1]) ?? m[1]}(으)로 변경`)],
  [/^Ubah peran ke (.+)$/, (m) => E(`Change role to ${m[1]}`, `역할을 ${m[1]}(으)로 변경`)],
  [/^(.+) \+ buat order$/, (m) => { const t = tr1(m[1]); return t == null ? null : `${t} ${E('+ create orders', '+ 주문 생성')}`; }],
  [/^· (.+)$/, (m) => { const t = tr1(m[1]); return t == null ? null : `· ${t}`; }],
  [/^(.+?): ([\d.]+)$/, (m) => { const t = tr1(m[1]); return t == null ? null : `${t}: ${m[2]}`; }],
];

// Terjemahkan satu potongan teks (tanpa spasi tepi). null = tidak dikenal.
function tr1(s) {
  const k = kata(s); if (k != null) return k;
  for (const [re, fn] of POLA) { const m = re.exec(s); if (m) { const r = fn(m); if (r != null) return gantiTanggal(r); } }
  if (s.includes(' · ')) {
    const bag = s.split(' · '); let ada = false;
    const hasil = bag.map((b) => { const t = tr1(b); if (t != null) { ada = true; return t; } return b; });
    if (ada) return hasil.join(' · ');
  }
  const tg = gantiTanggal(s);
  if (tg !== s) return tg;
  if (s.includes(', ')) {
    const bag = s.split(', '); let ada = 0;
    const hasil = bag.map((b) => { const t = tr1(b); if (t != null) { ada += 1; return t; } return b; });
    if (ada && ada >= bag.length / 2) return hasil.join(', ');
  }
  const t = gantiTanggal(s);
  return t !== s ? t : null;
}

export function tr(text) {
  if (lang === 'id' || text == null) return text;
  const s = String(text);
  if (!/[A-Za-z]/.test(s)) return s;
  if (s.includes('\n')) return s.split('\n').map((l) => tr(l)).join('\n');
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
  const t = m[2] ? tr1(m[2]) : null;
  return t == null ? s : m[1] + t + m[3];
}

// ---------- Menerapkan ke DOM ----------
const ASAL = new WeakMap(); // node teks → { src, out }
const ASAL_ATR = new WeakMap(); // elemen → { attr: { src, out } }
const ATR = ['placeholder', 'title', 'aria-label'];
const lewati = (el) => !el || el.closest?.('[data-notr],textarea,script,style');

function teksNode(n) {
  const p = n.parentElement; if (lewati(p)) return;
  const now = n.nodeValue; const rek = ASAL.get(n);
  const src = rek && now === rek.out ? rek.src : now;
  const out = tr(src);
  if (out !== src || rek) { ASAL.set(n, { src, out }); if (now !== out) n.nodeValue = out; }
}
function atrEl(el, a) {
  if (!el || el.closest?.('[data-notr]')) return;
  const now = el.getAttribute(a); if (now == null) return;
  let rek = ASAL_ATR.get(el); if (!rek) { rek = {}; ASAL_ATR.set(el, rek); }
  const r = rek[a]; const src = r && now === r.out ? r.src : now;
  const out = tr(src);
  rek[a] = { src, out }; if (now !== out) el.setAttribute(a, out);
}
function terapkan(root) {
  if (root.nodeType === 3) { teksNode(root); return; }
  if (root.nodeType !== 1) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) teksNode(n);
  ATR.forEach((a) => { if (root.hasAttribute?.(a)) atrEl(root, a); root.querySelectorAll(`[${a}]`).forEach((el) => atrEl(el, a)); });
}

let mo = null;

export function mulaiTerjemah() {
  if (mo || typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  // confirm/alert ikut diterjemahkan
  const c = window.confirm.bind(window); const al = window.alert.bind(window);
  window.confirm = (m) => c(tr(m));
  window.alert = (m) => al(tr(m));
  mo = new MutationObserver((list) => {
    if (lang === 'id' && !adaTerjemahan) return;
    for (const r of list) {
      if (r.type === 'characterData') teksNode(r.target);
      else if (r.type === 'attributes') atrEl(r.target, r.attributeName);
      else r.addedNodes.forEach(terapkan);
    }
  });
  mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATR });
  terapkan(document.body);
}
let adaTerjemahan = lang !== 'id';

export function setLang(l) {
  if (l === lang) return;
  lang = l; adaTerjemahan = true;
  try { localStorage.setItem(KUNCI, l); } catch { /* abaikan */ }
  document.documentElement.lang = l;
  terapkan(document.body);
  pendengar.forEach((fn) => fn(l));
}
