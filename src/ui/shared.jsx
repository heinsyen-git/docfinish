import React, { useState } from 'react';
import { X, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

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
    <input type="date" name={name} required={required} value={v} onChange={(e) => onChange(e.target.value)}
      onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch (_) { /* kalender lewat ikon */ } }}
      className="inp h-[38px] cursor-pointer" />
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
