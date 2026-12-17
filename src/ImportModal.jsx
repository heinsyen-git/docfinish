import React, { useState } from 'react';
import { X, Upload, FileSpreadsheet, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { doc, writeBatch, getDoc, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { parseDocFinishExcel, BULAN } from './lib/parseExcel';
import { buildSaran, mergeSaran } from './lib/saran';
import { catat, jejak } from './lib/log';
import { useEscTutup } from './ui/shared';

const COLLECTION = 'documents';
const BATCH_SIZE = 450; // batas Firestore 500 operasi per batch

export default function ImportModal({ open, onClose, onDone, user, profile }) {
  const [file, setFile] = useState(null);
  const [tahun, setTahun] = useState(new Date().getFullYear());
  const [parsing, setParsing] = useState(false);
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState({});
  const [progress, setProgress] = useState(null); // {done, total}
  const [error, setError] = useState('');
  const [finished, setFinished] = useState(null);

  useEscTutup(open, () => close());
  if (!open) return null;

  const reset = () => {
    setFile(null); setResult(null); setSelected({}); setProgress(null); setError(''); setFinished(null);
  };
  const close = () => { if (progress && !finished) return; reset(); onClose(); };

  const handleParse = async () => {
    if (!file) return;
    setParsing(true); setError(''); setResult(null);
    try {
      const buf = await file.arrayBuffer();
      const res = await parseDocFinishExcel(buf, Number(tahun));
      setResult(res);
      const sel = {};
      Object.keys(res.perBulan).forEach((b) => { sel[b] = true; });
      setSelected(sel);
    } catch (e) {
      console.error(e);
      setError('File tidak bisa dibaca. Pastikan formatnya .xlsx dan susunannya sama seperti file Doc. Finish Daily.');
    } finally {
      setParsing(false);
    }
  };

  const chosenRows = result ? result.rows.filter((r) => selected[r.bulan]) : [];

  const handleImport = async () => {
    if (!chosenRows.length) return;
    setError('');
    const ops = chosenRows.map((r) => ({ type: 'set', id: r.id, data: { ...r, ...jejak(user, true) } }));
    // Hapus 21 data contoh lama (id "1"–"21") yang dulu dimasukkan otomatis
    for (let i = 1; i <= 21; i++) ops.push({ type: 'delete', id: String(i) });

    setProgress({ done: 0, total: ops.length });
    try {
      for (let i = 0; i < ops.length; i += BATCH_SIZE) {
        const batch = writeBatch(db);
        ops.slice(i, i + BATCH_SIZE).forEach((op) => {
          const ref = doc(db, COLLECTION, op.id);
          if (op.type === 'set') batch.set(ref, op.data);
          else batch.delete(ref);
        });
        await batch.commit();
        setProgress({ done: Math.min(i + BATCH_SIZE, ops.length), total: ops.length });
      }
      // Perbarui daftar saran form input dengan nilai dari file ini
      try {
        const ref = doc(db, 'meta', 'saran');
        const old = await getDoc(ref);
        const merged = mergeSaran(old.exists() ? old.data() : null, buildSaran(chosenRows));
        await setDoc(ref, merged);
      } catch (e) { console.error('Gagal memperbarui saran:', e); }
      catat(user, profile, 'impor', {
        jumlah: chosenRows.length,
        ringkas: `${file?.name || 'Excel'} · ${Object.keys(selected).filter((b) => selected[b]).join(', ')}`,
      });
      setFinished({ jumlah: chosenRows.length });
      onDone?.();
    } catch (e) {
      console.error(e);
      setError(
        e?.code === 'resource-exhausted'
          ? 'Kuota tulis Firebase harian (paket gratis: 20.000 tulis/hari) sudah habis. Data yang sudah masuk tetap tersimpan. Lanjutkan impor besok — data yang sama akan ditimpa, tidak dobel.'
          : `Impor berhenti karena error: ${e?.message || e}. Data yang sudah masuk tetap tersimpan; Anda bisa mengulang impor dengan aman (tidak akan dobel).`
      );
      setProgress((p) => (p ? { ...p, stopped: true } : p));
    }
  };

  const pct = progress ? Math.round((progress.done / progress.total) * 100) : 0;
  const busy = progress && !finished && !progress.stopped;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex items-center justify-center min-h-screen px-4 py-8">
        <div className="fixed inset-0 bg-slate-900/50" aria-hidden="true" />
        <div className="relative bg-white rounded-xl shadow-xl w-full max-w-2xl">
          <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-start">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">Impor data dari Excel</h3>
              <p className="text-sm text-slate-500 mt-1">File “Doc. Finish Daily” — satu sheet per bulan.</p>
            </div>
            <button onClick={close} disabled={busy} className="text-slate-400 hover:text-slate-600 p-1 rounded-md disabled:opacity-40">
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="px-6 py-5 space-y-5 bg-slate-50 rounded-b-xl">
            {!result && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-slate-700 mb-1">File Excel (.xlsx)</label>
                    <input
                      type="file"
                      accept=".xlsx"
                      onChange={(e) => setFile(e.target.files?.[0] || null)}
                      className="block w-full text-sm text-slate-700 file:mr-3 file:py-2 file:px-3 file:rounded-md file:border-0 file:bg-blue-50 file:text-blue-700 file:font-medium hover:file:bg-blue-100"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Tahun data</label>
                    <input
                      type="number"
                      value={tahun}
                      onChange={(e) => setTahun(e.target.value)}
                      className="block w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    onClick={handleParse}
                    disabled={!file || parsing}
                    className="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-md disabled:opacity-50"
                  >
                    {parsing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <FileSpreadsheet className="h-4 w-4 mr-2" />}
                    {parsing ? 'Membaca file…' : 'Baca file'}
                  </button>
                </div>
              </>
            )}

            {result && !finished && (
              <>
                <div className="rounded-lg bg-white border border-slate-200 p-4">
                  <p className="text-sm text-slate-700">
                    Ditemukan <strong>{result.rows.length.toLocaleString('id-ID')}</strong> baris data
                    ({result.jumlahSel.toLocaleString('id-ID')} sel terisi). Pilih bulan yang akan diimpor:
                  </p>
                  <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {BULAN.filter((b) => result.perBulan[b]).map((b) => (
                      <label key={b} className="flex items-center gap-2 text-sm text-slate-700 bg-slate-50 rounded-md px-2 py-1.5 border border-slate-200">
                        <input
                          type="checkbox"
                          checked={!!selected[b]}
                          disabled={!!progress}
                          onChange={(e) => setSelected((s) => ({ ...s, [b]: e.target.checked }))}
                        />
                        <span className="flex-1">{b}</span>
                        <span className="text-slate-500 tabular-nums">{result.perBulan[b].toLocaleString('id-ID')}</span>
                      </label>
                    ))}
                  </div>
                  <p className="text-xs text-slate-500 mt-3">
                    Mengimpor ulang file yang sama aman: data akan ditimpa, tidak dobel.
                    Paket gratis Firebase membatasi 20.000 tulis per hari.
                  </p>
                </div>

                {result.peringatan.length > 0 && (
                  <details className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
                    <summary className="cursor-pointer flex items-center gap-2 font-medium">
                      <AlertTriangle className="h-4 w-4" />
                      {result.peringatan.length} catatan tentang isi file (data tetap diimpor apa adanya)
                    </summary>
                    <ul className="mt-2 space-y-1 max-h-48 overflow-y-auto list-disc pl-5">
                      {result.peringatan.map((p, i) => <li key={i}>{p}</li>)}
                    </ul>
                  </details>
                )}

                {progress && (
                  <div>
                    <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-600 transition-all" style={{ width: `${pct}%` }} />
                    </div>
                    <p className="text-xs text-slate-500 mt-1">{progress.done.toLocaleString('id-ID')} / {progress.total.toLocaleString('id-ID')} ({pct}%)</p>
                  </div>
                )}

                <div className="flex justify-between gap-3 pt-2">
                  <button onClick={reset} disabled={busy} className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50">
                    Pilih file lain
                  </button>
                  <button
                    onClick={handleImport}
                    disabled={busy || !chosenRows.length}
                    className="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-md disabled:opacity-50"
                  >
                    {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
                    {busy ? 'Mengimpor…' : `Impor ${chosenRows.length.toLocaleString('id-ID')} baris`}
                  </button>
                </div>
              </>
            )}

            {finished && (
              <div className="text-center py-6">
                <CheckCircle2 className="h-12 w-12 text-green-600 mx-auto" />
                <p className="mt-3 text-slate-800 font-medium">
                  {finished.jumlah.toLocaleString('id-ID')} baris berhasil diimpor.
                </p>
                <button onClick={close} className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-md">
                  Selesai
                </button>
              </div>
            )}

            {error && <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
