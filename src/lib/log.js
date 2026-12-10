import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';

/**
 * Catat aktivitas ke koleksi "log" (hanya bisa ditambah, tidak bisa diubah/dihapus — dijaga Firestore Rules).
 * Kegagalan mencatat tidak menghentikan pekerjaan pengguna.
 */
export function catat(user, profile, aksi, info = {}) {
  if (!user) return Promise.resolve();
  const data = { aksi, oleh: user.uid, nama: profile?.nama || user.email || '', waktu: serverTimestamp() };
  if (info.docId) data.docId = String(info.docId).slice(0, 150);
  if (info.ringkas) data.ringkas = String(info.ringkas).slice(0, 300);
  if (Number.isFinite(info.jumlah)) data.jumlah = info.jumlah;
  return addDoc(collection(db, 'log'), data).catch((e) => console.error('Gagal mencatat log:', e));
}

/** Kolom jejak perubahan yang wajib ada pada setiap penulisan dokumen. */
export function jejak(user, baru) {
  const j = { diubahOleh: user.uid, diubahPada: serverTimestamp() };
  if (baru) { j.dibuatOleh = user.uid; j.dibuatPada = serverTimestamp(); }
  return j;
}
