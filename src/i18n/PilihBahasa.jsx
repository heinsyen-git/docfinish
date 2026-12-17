import React, { useSyncExternalStore } from 'react';
import { Languages } from 'lucide-react';
import { BAHASA, getLang, setLang, subscribeLang } from './index';

export const useLang = () => useSyncExternalStore(subscribeLang, getLang, getLang);

// Pemilih bahasa. gelap = untuk bar navigasi gelap.
export default function PilihBahasa({ gelap = false }) {
  const lang = useLang();
  return (
    <label data-notr className={`inline-flex items-center gap-1 rounded-md px-1.5 ${gelap ? 'text-slate-200 hover:bg-slate-800' : 'text-slate-600 border border-slate-300 bg-white'}`}
      title="Bahasa · Language · 언어">
      <Languages className="h-4 w-4 shrink-0" aria-hidden="true" />
      <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Bahasa · Language · 언어"
        className={`py-1.5 pr-1 text-sm bg-transparent border-0 focus:ring-0 cursor-pointer ${gelap ? 'text-slate-200 [&>option]:text-slate-900' : 'text-slate-700'}`}>
        {BAHASA.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
      </select>
    </label>
  );
}
