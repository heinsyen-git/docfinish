import React, { useEffect, useRef, useState } from 'react';
import { Lock, Loader2, LogOut, ShieldCheck, Eye, EyeOff, AlertTriangle } from 'lucide-react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail } from 'firebase/auth';
import { doc, getDoc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, isConfigured } from '../firebase';
import { DEFAULT_SETTINGS, pesanAuth } from './security';
import { catat } from '../lib/log';
import PilihBahasa from '../i18n/PilihBahasa';

const LAST_KEY = 'docfinish:lastActivity';
const readLast = () => { try { return Number(localStorage.getItem(LAST_KEY)) || 0; } catch { return 0; } };
const writeLast = () => { try { localStorage.setItem(LAST_KEY, String(Date.now())); } catch { /* abaikan */ } };

/**
 * Mengunci aplikasi di balik login email + password (Firebase Authentication).
 * Keamanan ditegakkan oleh Firestore Rules di server: tanpa akun aktif, data tidak bisa dibaca/ditulis.
 * children: function({ user, profile, settings, logout }) => ReactNode
 */
export default function AuthGate({ children }) {
  const [authUser, setAuthUser] = useState(undefined); // undefined = memuat
  const [profile, setProfile] = useState(undefined);   // undefined = memuat, null = belum ada
  const [setupDone, setSetupDone] = useState(undefined);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [lockedMsg, setLockedMsg] = useState('');

  useEffect(() => {
    if (!isConfigured) return undefined;
    return onAuthStateChanged(auth, (u) => {
      // Sesi lama dari login anonim tidak lagi berlaku
      if (u && u.isAnonymous) { signOut(auth); return; }
      setAuthUser(u || null);
      if (!u) { setProfile(undefined); setSetupDone(undefined); }
    });
  }, []);

  // Profil pengguna (users/{uid}) dan status penyiapan admin pertama
  useEffect(() => {
    if (!authUser) return undefined;
    getDoc(doc(db, 'meta', 'setup'))
      .then((s) => setSetupDone(s.exists()))
      .catch(() => setSetupDone(true));
    const unsub = onSnapshot(doc(db, 'users', authUser.uid),
      (s) => setProfile(s.exists() ? s.data() : null),
      () => setProfile(null));
    return unsub;
  }, [authUser]);

  // Pengaturan keamanan bersama (meta/settings)
  useEffect(() => {
    if (!authUser || !profile?.aktif) return undefined;
    return onSnapshot(doc(db, 'meta', 'settings'),
      (s) => setSettings({ ...DEFAULT_SETTINGS, ...(s.exists() ? s.data() : {}) }),
      () => {});
  }, [authUser, profile?.aktif]);

  const logout = async (msg = '') => {
    setLockedMsg(msg);
    try { localStorage.removeItem(LAST_KEY); } catch { /* abaikan */ }
    await signOut(auth);
  };

  // Catat waktu masuk (sekali per sesi login)
  useEffect(() => {
    if (!authUser || !profile?.aktif) return;
    const key = `docfinish:masuk:${authUser.uid}:${authUser.metadata?.lastSignInTime || ''}`;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, '1'); } catch { /* abaikan */ }
    catat(authUser, profile, 'masuk', { ringkas: navigator.userAgent.slice(0, 120) });
  }, [authUser, profile?.aktif]);

  // Kunci otomatis saat tidak ada aktivitas (termasuk saat browser dibuka lagi setelah lama)
  const timer = useRef(null);
  useEffect(() => {
    if (!authUser || !profile?.aktif) return undefined;
    const ms = Math.max(1, Number(settings.autoLockMenit) || DEFAULT_SETTINGS.autoLockMenit) * 60000;
    const last = readLast();
    if (last && Date.now() - last > ms) { logout('Aplikasi terkunci otomatis karena tidak ada aktivitas.'); return undefined; }
    const arm = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => logout('Aplikasi terkunci otomatis karena tidak ada aktivitas.'), ms);
    };
    let lastWrite = 0;
    const onAct = () => {
      const now = Date.now();
      if (now - lastWrite > 15000) { writeLast(); lastWrite = now; }
      arm();
    };
    const onVis = () => {
      if (document.visibilityState === 'visible' && readLast() && Date.now() - readLast() > ms) {
        logout('Aplikasi terkunci otomatis karena tidak ada aktivitas.');
      }
    };
    writeLast(); arm();
    const evs = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    evs.forEach((e) => window.addEventListener(e, onAct, { passive: true }));
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearTimeout(timer.current);
      evs.forEach((e) => window.removeEventListener(e, onAct));
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [authUser, profile?.aktif, settings.autoLockMenit]);

  if (!isConfigured) {
    return <Shell><p className="text-sm text-amber-800">Konfigurasi Firebase belum diisi. Lihat README.</p></Shell>;
  }
  if (authUser === undefined || (authUser && (profile === undefined || setupDone === undefined))) {
    return <Shell><p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Memeriksa akses…</p></Shell>;
  }
  if (!authUser) return <LoginForm notice={lockedMsg} />;

  if (!profile && !setupDone) return <FirstAdmin user={authUser} onLogout={() => logout()} />;
  if (!profile || !profile.aktif) {
    return (
      <Shell>
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-sm text-slate-700">
            <p className="font-semibold text-slate-900">Akses belum aktif</p>
            <p className="mt-1">Akun <strong>{authUser.email}</strong> belum diaktifkan atau sudah dinonaktifkan oleh admin. Hubungi admin aplikasi.</p>
          </div>
        </div>
        <button onClick={() => logout()} className="mt-5 w-full inline-flex justify-center items-center gap-2 px-4 py-2 text-sm font-medium border border-slate-300 rounded-md hover:bg-slate-50">
          <LogOut className="h-4 w-4" /> Keluar
        </button>
      </Shell>
    );
  }
  return children({ user: authUser, profile, settings, logout });
}

function Shell({ children }) {
  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="flex justify-end mb-3"><PilihBahasa /></div>
        <div className="text-center mb-6">
          <div className="mx-auto h-12 w-12 rounded-xl bg-blue-600 text-white grid place-items-center"><Lock className="h-6 w-6" /></div>
          <h1 className="mt-3 text-xl font-bold text-slate-800">WOORI <span className="text-blue-600">ITAS</span></h1>
          <p className="text-sm text-slate-500">Daily Report ITAS · Daily Report Doc. Finish</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">{children}</div>
      </div>
    </div>
  );
}

function LoginForm({ notice }) {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [gagal, setGagal] = useState(0);
  const [tungguSampai, setTungguSampai] = useState(0);
  const [, tick] = useState(0);

  useEffect(() => {
    if (!tungguSampai) return undefined;
    const t = setInterval(() => { tick((x) => x + 1); if (Date.now() >= tungguSampai) setTungguSampai(0); }, 1000);
    return () => clearInterval(t);
  }, [tungguSampai]);
  const sisa = tungguSampai ? Math.ceil((tungguSampai - Date.now()) / 1000) : 0;

  const submit = async (e) => {
    e.preventDefault();
    if (sisa > 0) return;
    setErr(''); setInfo(''); setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), pw);
      writeLast();
    } catch (ex) {
      const n = gagal + 1;
      setGagal(n);
      setErr(pesanAuth(ex));
      setPw('');
      // Jeda bertambah setiap 3 kali gagal (tambahan di atas proteksi server Firebase)
      if (n % 3 === 0) setTungguSampai(Date.now() + Math.min(300, 15 * 2 ** (n / 3 - 1)) * 1000);
    } finally { setBusy(false); }
  };

  const lupa = async () => {
    setErr(''); setInfo('');
    if (!email.trim()) { setErr('Isi email Anda dulu, lalu klik "Lupa password".'); return; }
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch { /* jangan bocorkan apakah email terdaftar */ }
    setInfo('Jika email terdaftar, link untuk membuat password baru sudah dikirim. Cek juga folder spam.');
  };

  return (
    <Shell>
      {notice && <p className="mb-4 rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-sm text-amber-900">{notice}</p>}
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="em" className="block text-sm font-medium text-slate-700 mb-1">Email</label>
          <input id="em" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className="inp" placeholder="nama@woori.co.id" />
        </div>
        <div>
          <label htmlFor="pw" className="block text-sm font-medium text-slate-700 mb-1">Password</label>
          <div className="relative">
            <input id="pw" type={show ? 'text' : 'password'} autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} className="inp pr-10" />
            <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Sembunyikan password' : 'Tampilkan password'}
              className="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-slate-600">
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        {err && <p className="text-sm text-red-700">{err}</p>}
        {info && <p className="text-sm text-green-700">{info}</p>}
        <button type="submit" disabled={busy || sisa > 0}
          className="w-full inline-flex justify-center items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-md disabled:opacity-50">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
          {sisa > 0 ? `Tunggu ${sisa} detik` : 'Masuk'}
        </button>
        <button type="button" onClick={lupa} className="w-full text-center text-sm text-blue-600 hover:text-blue-800">Lupa password</button>
      </form>
    </Shell>
  );
}

function FirstAdmin({ user, onLogout }) {
  const [nama, setNama] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      await setDoc(doc(db, 'meta', 'setup'), { adminUid: user.uid, at: serverTimestamp() });
      await setDoc(doc(db, 'users', user.uid), {
        email: user.email, nama: nama.trim() || user.email, role: 'admin', aktif: true, dibuat: serverTimestamp(),
      });
    } catch (ex) { setErr(pesanAuth(ex)); } finally { setBusy(false); }
  };
  return (
    <Shell>
      <div className="flex items-start gap-3 mb-4">
        <ShieldCheck className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
        <div className="text-sm text-slate-700">
          <p className="font-semibold text-slate-900">Penyiapan admin pertama</p>
          <p className="mt-1">Belum ada admin. Akun <strong>{user.email}</strong> akan menjadi admin yang mengatur pengguna dan keamanan. Langkah ini hanya bisa dilakukan sekali.</p>
        </div>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="nm" className="block text-sm font-medium text-slate-700 mb-1">Nama Anda</label>
          <input id="nm" value={nama} onChange={(e) => setNama(e.target.value)} className="inp" placeholder="Nama lengkap" />
        </div>
        {err && <p className="text-sm text-red-700">{err}</p>}
        <button type="submit" disabled={busy} className="w-full px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-md disabled:opacity-50">
          {busy ? 'Menyimpan…' : 'Jadikan saya admin'}
        </button>
        <button type="button" onClick={onLogout} className="w-full text-sm text-slate-500 hover:text-slate-700">Keluar</button>
      </form>
    </Shell>
  );
}
