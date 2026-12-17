import React, { useEffect, useRef, useState } from 'react';
import { getLang } from '../i18n';
import { useLang } from '../i18n/PilihBahasa';
import { X, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, CalendarDays } from 'lucide-react';

export const MON_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const pad = (n, w = 2) => String(n).padStart(w, '0');
export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
// Tampilkan tanggal ISO sebagai 02-Nov-26 (seperti di Excel); teks lain apa adanya
export const fmt = (v) => {
  if (!v) return '-';
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(v);
  return m ? `${m[3]}-${MON_ABBR[+m[2] - 1]}-${m[1].slice(2)}` : v;
};

export function Field({ label, children, span, extra }) {
  return (
    <div className={span ? 'md:col-span-2' : ''}>
      <label className="flex flex-wrap justify-between items-center gap-x-2 text-sm font-medium text-slate-700 mb-1">{label}{extra}</label>
      {children}
    </div>
  );
}


// Nomor halaman yang ditampilkan: 1 … 4 5 [6] 7 8 … 12
function pageList(page, count) {
  const set = new Set([0, count - 1]);
  for (let i = page - 2; i <= page + 2; i++) if (i >= 0 && i < count) set.add(i);
  const sorted = [...set].sort((a, b) => a - b);
  const out = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push(n - sorted[i - 1] === 2 ? n - 1 : `gap${n}`);
    out.push(n);
  });
  return out;
}

export function Pager({ page, pageCount, total, onGo, pageSize = 100 }) {
  const [jump, setJump] = useState('');
  const from = page * pageSize + 1;
  const to = Math.min(total, (page + 1) * pageSize);
  const btn = 'inline-flex items-center justify-center h-9 min-w-[2.25rem] px-2 border rounded-md text-sm disabled:opacity-40 disabled:cursor-not-allowed';
  const idle = 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50';
  const submitJump = (e) => {
    e.preventDefault();
    const n = parseInt(jump, 10);
    if (n >= 1 && n <= pageCount) onGo(n - 1);
    setJump('');
  };
  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 text-sm text-slate-600">
      <span>
        Menampilkan <strong className="text-slate-800">{from.toLocaleString('id-ID')}–{to.toLocaleString('id-ID')}</strong> dari{' '}
        <strong className="text-slate-800">{total.toLocaleString('id-ID')}</strong> · Halaman {page + 1} dari {pageCount}
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={() => onGo(0)} disabled={page === 0} className={`${btn} ${idle}`} title="Halaman awal">
          <ChevronsLeft className="h-4 w-4 mr-1" /> Awal
        </button>
        <button type="button" onClick={() => onGo(page - 1)} disabled={page === 0} className={`${btn} ${idle}`} title="Sebelumnya" aria-label="Halaman sebelumnya">
          <ChevronLeft className="h-4 w-4" />
        </button>
        {pageList(page, pageCount).map((n) => (typeof n === 'string' ? (
          <span key={n} className="px-1 text-slate-400">…</span>
        ) : (
          <button key={n} type="button" onClick={() => onGo(n)} aria-current={n === page ? 'page' : undefined}
            className={`${btn} ${n === page ? 'border-blue-600 bg-blue-600 text-white font-semibold' : idle}`}>
            {n + 1}
          </button>
        )))}
        <button type="button" onClick={() => onGo(page + 1)} disabled={page >= pageCount - 1} className={`${btn} ${idle}`} title="Berikutnya" aria-label="Halaman berikutnya">
          <ChevronRight className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => onGo(pageCount - 1)} disabled={page >= pageCount - 1} className={`${btn} ${idle}`} title="Halaman terakhir">
          Akhir <ChevronsRight className="h-4 w-4 ml-1" />
        </button>
        <form onSubmit={submitJump} className="flex items-center gap-1 ml-2">
          <span className="text-slate-500">Ke</span>
          <input type="number" min={1} max={pageCount} value={jump} onChange={(e) => setJump(e.target.value)}
            placeholder={String(page + 1)} aria-label="Lompat ke halaman"
            className="w-16 h-9 px-2 border border-slate-300 rounded-md text-sm" />
        </form>
      </div>
    </div>
  );
}


// Tombol Esc menutup jendela/form (lewat fungsi tutupnya sendiri, jadi konfirmasi "belum disimpan" tetap muncul)
export function useEscTutup(aktif, fn) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!aktif) return undefined;
    const h = (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing) { e.preventDefault(); ref.current?.(); } };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [aktif]);
}

// ---------- Input tanggal yang bisa diketik bebas ----------
// "12" → tgl 12 bulan & tahun ini · "12 des" / "12/12" / "1212" → 12 Des tahun ini
// "12 des 25" / "12/12/2025" / "12122025" / "2025-12-12" juga bisa.
const BLN_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const NAMA_BLN = {
  jan: 1, januari: 1, january: 1, feb: 2, februari: 2, february: 2, peb: 2, mar: 3, maret: 3, march: 3,
  apr: 4, april: 4, mei: 5, may: 5, jun: 6, juni: 6, june: 6, jul: 7, juli: 7, july: 7,
  agu: 8, agt: 8, ags: 8, agustus: 8, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  okt: 10, oktober: 10, oct: 10, october: 10, nov: 11, nopember: 11, november: 11, des: 12, desember: 12, dec: 12, december: 12,
};
const isISO = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
const BLN_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const tglPanjang = (v) => {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(v || '');
  if (!m) return v || '';
  const L = getLang();
  if (L === 'ko') return `${m[1]}년 ${+m[2]}월 ${+m[3]}일`;
  return `${+m[3]} ${(L === 'en' ? BLN_EN : BLN_ID)[+m[2] - 1]} ${m[1]}`;
};
export function parseTanggal(input, dasar = new Date()) {
  const t = String(input || '').trim().toLowerCase().replace(/,/g, ' ');
  if (!t) return '';
  let d, m, y;
  let r;
  const ko = getLang() === 'ko'; // format Korea: bulan dulu (12/17, 1217, 20261217)
  if ((r = /^(?:(\d{2,4})\s*년\s*)?(\d{1,2})\s*월\s*(\d{1,2})\s*일?$/.exec(t))) { [, y, m, d] = r; }
  else if ((r = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t))) { [, y, m, d] = r; }
  else if (ko && (r = /^(\d{1,2})[-/. ]+(\d{1,2})(?:[-/. ]+(\d{2}|\d{4}))?$/.exec(t))) { [, m, d, y] = r; }
  else if (ko && /^\d{4}$/.test(t)) { m = t.slice(0, 2); d = t.slice(2); }
  else if (ko && /^(19|20)\d{6}$/.test(t)) { y = t.slice(0, 4); m = t.slice(4, 6); d = t.slice(6); }
  else if ((r = /^(\d{1,2})\s*[-/. ]?\s*([a-z]+)\.?\s*[-/. ]?\s*(\d{2}|\d{4})?$/.exec(t))) {
    const nm = NAMA_BLN[r[2]] || Object.entries(NAMA_BLN).find(([k]) => k.startsWith(r[2]) && r[2].length >= 3)?.[1];
    if (!nm) return null;
    [d, m, y] = [r[1], nm, r[3]];
  } else if ((r = /^(\d{1,2})[-/. ]+(\d{1,2})(?:[-/. ]+(\d{2}|\d{4}))?$/.exec(t))) { [, d, m, y] = r; }
  else if (/^\d+$/.test(t)) {
    if (t.length <= 2) { d = t; }
    else if (t.length === 4) { d = t.slice(0, 2); m = t.slice(2); }
    else if (t.length === 6) { d = t.slice(0, 2); m = t.slice(2, 4); y = t.slice(4); }
    else if (t.length === 8) { d = t.slice(0, 2); m = t.slice(2, 4); y = t.slice(4); }
    else return null;
  } else return null;
  d = +d; m = m ? +m : dasar.getMonth() + 1; y = y ? +y : dasar.getFullYear();
  if (y < 100) y += 2000;
  const cek = new Date(y, m - 1, d);
  if (!d || cek.getFullYear() !== y || cek.getMonth() !== m - 1 || cek.getDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

export function TanggalInput({ name, value, onChange, required, className = 'inp h-[38px]', ariaLabel, placeholder = 'Ketik mis. 12 des' }) {
  const lang = useLang();
  const v = String(value || '');
  const [teks, setTeks] = useState(tglPanjang(v));
  const [fokus, setFokus] = useState(false);
  const [salah, setSalah] = useState(false);
  const picker = useRef(null);
  useEffect(() => { if (!fokus) { setTeks(tglPanjang(v)); setSalah(false); } }, [v, fokus, lang]);
  const hasil = fokus && teks.trim() && teks !== tglPanjang(v) ? parseTanggal(teks) : undefined;
  const simpan = () => {
    const t = teks.trim();
    if (!t) { if (v) onChange(''); setSalah(false); return true; }
    if (t === tglPanjang(v)) return true;
    const iso = parseTanggal(t);
    if (iso) { onChange(iso); setTeks(tglPanjang(iso)); setSalah(false); return true; }
    setSalah(true); return false;
  };
  const bukaKalender = () => {
    const el = picker.current; if (!el) return;
    try { el.showPicker(); } catch (_) { el.focus(); el.click(); }
  };
  return (
    <div className="relative">
      <input type="text" name={name ? `${name}__teks` : undefined} required={required} value={teks} placeholder={placeholder}
        aria-label={ariaLabel} autoComplete="off" inputMode="text"
        onChange={(e) => { setTeks(e.target.value); setSalah(false); }}
        onFocus={(e) => { setFokus(true); e.target.select(); }}
        onBlur={() => { if (!simpan()) setTeks(tglPanjang(v)); setFokus(false); }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); simpan(); }
          if (e.key === 'Escape') { e.stopPropagation(); setTeks(tglPanjang(v)); setSalah(false); }
          if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && isISO(v)) {
            e.preventDefault();
            const d = new Date(`${v}T00:00:00`); d.setDate(d.getDate() + (e.key === 'ArrowUp' ? 1 : -1));
            const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; onChange(iso); setTeks(tglPanjang(iso));
          }
        }}
        className={`${className} w-full pr-9 ${salah ? '!border-red-500 !ring-red-200' : ''}`} />
      <button type="button" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={bukaKalender} title="Pilih dari kalender" aria-label="Pilih dari kalender"
        className="absolute right-1 top-1/2 -translate-y-1/2 p-1.5 rounded text-slate-500 hover:text-blue-700 hover:bg-slate-100">
        <CalendarDays className="h-4 w-4" />
      </button>
      <input ref={picker} type="date" tabIndex={-1} aria-hidden="true" value={isISO(v) ? v : ''}
        onChange={(e) => { onChange(e.target.value); setTeks(tglPanjang(e.target.value)); setSalah(false); }}
        className="absolute right-1 bottom-0 h-px w-px opacity-0 pointer-events-none" />
      {name && <input type="hidden" name={name} value={v} />}
      {fokus && hasil !== undefined && (
        <div className={`absolute left-0 top-full mt-1 z-20 px-2 py-1 rounded-md text-xs shadow-md whitespace-nowrap ${hasil ? 'bg-slate-800 text-white' : 'bg-red-600 text-white'}`}>
          {hasil ? <>→ {tglPanjang(hasil)} <span className="opacity-70">(Enter)</span></> : 'Format tidak dikenali, mis. 12 des / 12/12 / 12122026'}
        </div>
      )}
      {salah && !fokus && <div className="mt-1 text-xs text-red-600">Tanggal tidak dikenali.</div>}
    </div>
  );
}

// Kolom tanggal dengan kalender (sama seperti "Tanggal (hari laporan)").
// Jika isinya teks (mis. "Tidak Di Email" atau data lama dari Excel), ditampilkan sebagai label
// dengan tombol × untuk kembali memilih tanggal.
export function DateOrText({ name, value, onChange, required, quick = [] }) {
  const v = String(value || '');
  const isText = v !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(v);
  const field = isText ? (
    <div className="flex items-center gap-2 w-full h-[38px] px-3 border border-slate-300 rounded-lg bg-slate-100 text-sm">
      <span className="flex-1 truncate text-slate-800" title={v}>{v}</span>
      <button type="button" onClick={() => onChange('')} title="Ganti dengan tanggal" aria-label="Ganti dengan tanggal"
        className="text-slate-400 hover:text-red-600 shrink-0"><X className="h-4 w-4" /></button>
      <input type="hidden" name={name} value={v} />
    </div>
  ) : (
    <TanggalInput name={name} required={required} value={v} onChange={onChange} />
  );
  return (
    <div>
      {field}
      {quick.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {quick.map((q) => {
            const on = v === q.value;
            return (
              <button key={q.label} type="button" onClick={() => onChange(q.value)} aria-pressed={on}
                className={`px-2 py-0.5 rounded-full text-xs font-medium border transition-colors ${on
                  ? 'bg-blue-600 border-blue-600 text-white'
                  : 'bg-white border-slate-300 text-slate-600 hover:border-blue-400 hover:text-blue-700'}`}>
                {q.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
