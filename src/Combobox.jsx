import React, { useMemo, useRef, useState, useEffect } from 'react';
import { ChevronDown, Plus, Check } from 'lucide-react';
import { norm } from './lib/saran';

const MAX = 60;

// Tebalkan bagian teks yang cocok dengan ketikan
function Highlight({ text, q }) {
  if (!q) return text;
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <strong className="font-semibold text-slate-900">{text.slice(i, i + q.length)}</strong>
      {text.slice(i + q.length)}
    </>
  );
}

/**
 * Input dengan daftar saran yang tersaring per huruf.
 * - options: daftar nilai (urut dari yang paling sering dipakai)
 * - priority: nilai yang ditampilkan paling atas (mis. TKA dari perusahaan terpilih)
 * - Saat keluar dari kolom, penulisan yang sama (beda huruf besar/kecil/spasi) dirapikan ke format yang sudah ada.
 */
export default function Combobox({ name, value, onChange, options = [], priority = [], placeholder, required, priorityLabel, onPick }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listRef = useRef(null);
  const inputRef = useRef(null);

  const q = (value || '').trim();
  const nq = norm(q);

  const canonical = useMemo(() => {
    const m = new Map();
    options.forEach((o) => { if (!m.has(norm(o))) m.set(norm(o), o); });
    return m;
  }, [options]);

  const items = useMemo(() => {
    const prioSet = new Set(priority.map(norm));
    const seen = new Set();
    const scored = [];
    const consider = (o, isPrio, idx) => {
      const k = norm(o);
      if (seen.has(k)) return;
      seen.add(k);
      let score;
      if (!nq) score = 0;
      else if (k.startsWith(nq)) score = 0;
      else if (k.split(/[\s,.()&/-]+/).some((w) => w.startsWith(nq))) score = 1;
      else if (k.includes(nq)) score = 2;
      else return;
      scored.push({ o, score: score - (isPrio ? 10 : 0), idx, isPrio });
    };
    priority.forEach((o, i) => consider(o, true, i));
    options.forEach((o, i) => consider(o, prioSet.has(norm(o)), i + priority.length));
    scored.sort((a, b) => a.score - b.score || a.idx - b.idx);
    return scored.slice(0, MAX);
  }, [options, priority, nq]);

  const exists = nq && canonical.has(nq);
  const showCreate = !!nq && !exists;
  const rows = showCreate ? [...items, { create: true }] : items;

  useEffect(() => { setActive(0); }, [nq]);
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-i="${active}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const pick = (v) => {
    onChange(v);
    onPick?.(v);
    setOpen(false);
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, rows.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter' && open && rows.length) {
      e.preventDefault();
      const r = rows[active];
      if (r?.create) setOpen(false); else if (r) pick(r.o);
    } else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
    else if (e.key === 'Tab') setOpen(false);
  };

  const onBlur = () => {
    setOpen(false);
    // Rapikan ke format baku jika sudah ada (mis. "hmmi,pt" -> "HMMI, PT")
    if (exists && canonical.get(nq) !== value) pick(canonical.get(nq));
    else if (value && value !== value.replace(/\s+/g, ' ').trim()) onChange(value.replace(/\s+/g, ' ').trim());
  };

  return (
    <div className="relative">
      <input
        ref={inputRef}
        name={name}
        value={value || ''}
        required={required}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        onChange={(e) => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={onBlur}
        onKeyDown={onKeyDown}
        className="inp pr-8"
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label="Tampilkan daftar"
        onMouseDown={(e) => { e.preventDefault(); setOpen((o) => !o); inputRef.current?.focus(); }}
        className="absolute inset-y-0 right-0 px-2 flex items-center text-slate-400 hover:text-slate-600"
      >
        <ChevronDown className="h-4 w-4" />
      </button>

      {open && rows.length > 0 && (
        <ul
          ref={listRef}
          role="listbox"
          className="absolute z-30 mt-1 w-full min-w-[16rem] max-h-64 overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg text-sm"
        >
          {rows.map((r, i) => (r.create ? (
            <li
              key="__create"
              data-i={i}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); setOpen(false); }}
              onMouseEnter={() => setActive(i)}
              className={`flex items-center gap-2 px-3 py-2 cursor-pointer border-t border-slate-100 text-blue-700 ${i === active ? 'bg-blue-50' : ''}`}
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>Tambah baru: “<strong>{q}</strong>”</span>
            </li>
          ) : (
            <li
              key={r.o}
              data-i={i}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(r.o); }}
              onMouseEnter={() => setActive(i)}
              className={`flex items-center gap-2 px-3 py-1.5 cursor-pointer text-slate-700 ${i === active ? 'bg-blue-50' : ''}`}
            >
              <span className="flex-1"><Highlight text={r.o} q={q} /></span>
              {r.isPrio && priorityLabel && <span className="text-[10px] uppercase tracking-wide text-blue-600 bg-blue-50 rounded px-1.5 py-0.5">{priorityLabel}</span>}
              {norm(r.o) === nq && <Check className="h-4 w-4 text-blue-600 shrink-0" />}
            </li>
          )))}
          {items.length === MAX && (
            <li className="px-3 py-1.5 text-xs text-slate-400">Ketik lebih banyak huruf untuk mempersempit pilihan…</li>
          )}
        </ul>
      )}
    </div>
  );
}
