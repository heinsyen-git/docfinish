// Aturan keamanan bersama untuk login & pengaturan
export const PASSWORD_MIN = 10;

/** Kembalikan daftar syarat password yang belum terpenuhi (kosong = kuat). */
export function cekPassword(pw) {
  const s = String(pw || '');
  const kurang = [];
  if (s.length < PASSWORD_MIN) kurang.push(`minimal ${PASSWORD_MIN} karakter`);
  if (!/[a-z]/.test(s)) kurang.push('huruf kecil');
  if (!/[A-Z]/.test(s)) kurang.push('huruf besar');
  if (!/[0-9]/.test(s)) kurang.push('angka');
  if (!/[^A-Za-z0-9]/.test(s)) kurang.push('simbol (mis. ! @ # .)');
  return kurang;
}

export const DEFAULT_SETTINGS = { autoLockMenit: 30 };
export const LOCK_OPTIONS = [5, 10, 15, 30, 60, 120, 240];

/** Pesan error Firebase Auth dalam Bahasa Indonesia. */
export function pesanAuth(e) {
  const c = e?.code || '';
  if (c === 'auth/invalid-credential' || c === 'auth/wrong-password' || c === 'auth/user-not-found' || c === 'auth/invalid-email')
    return 'Email atau password salah.';
  if (c === 'auth/too-many-requests') return 'Terlalu banyak percobaan gagal. Akun dikunci sementara oleh sistem, coba lagi beberapa menit lagi.';
  if (c === 'auth/user-disabled') return 'Akun ini dinonaktifkan.';
  if (c === 'auth/network-request-failed') return 'Tidak ada koneksi internet.';
  if (c === 'auth/email-already-in-use') return 'Email ini sudah terdaftar.';
  if (c === 'auth/weak-password' || c === 'auth/password-does-not-meet-requirements') return 'Password belum memenuhi syarat keamanan.';
  if (c === 'auth/requires-recent-login') return 'Demi keamanan, masukkan ulang password lama Anda.';
  if (c === 'permission-denied') return 'Anda tidak punya izin untuk tindakan ini.';
  return e?.message || 'Terjadi kesalahan.';
}
