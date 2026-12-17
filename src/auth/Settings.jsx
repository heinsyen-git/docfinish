import React, { useEffect, useState } from 'react';
import { X, KeyRound, Users, ShieldCheck, Check, Loader2, LogOut, UserPlus, Mail, Eye, EyeOff, History, Lock, RotateCcw } from 'lucide-react';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  getAuth, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail,
  EmailAuthProvider, reauthenticateWithCredential, updatePassword,
} from 'firebase/auth';
import { collection, doc, onSnapshot, setDoc, updateDoc, serverTimestamp, query, orderBy, limit, getDocs } from 'firebase/firestore';
import { catat } from '../lib/log';

import { DIVISI, DIVISI_LIST, OPSI_DOC, OPSI_ITAS, BAWAAN, rapikanAkses, aksesPengguna, ringkasAkses } from './akses';
import { auth, db, firebaseConfig } from '../firebase';
import { useEscTutup } from '../ui/shared';
import { cekPassword, pesanAuth, LOCK_OPTIONS, PASSWORD_MIN } from './security';

export default function Settings({ open, onClose, user, profile, settings, logout, akses }) {
  useEscTutup(open, () => onClose());
  const isAdmin = profile?.role === 'admin';
  const [tab, setTab] = useState('akun');
  useEffect(() => { if (open) setTab('akun'); }, [open]);
  if (!open) return null;

  const tabs = [
    { id: 'akun', label: 'Akun saya', icon: KeyRound },
    ...(isAdmin ? [
      { id: 'pengguna', label: 'Pengguna', icon: Users },
      { id: 'akses', label: 'Hak akses', icon: Lock },
      { id: 'keamanan', label: 'Keamanan', icon: ShieldCheck },
      { id: 'log', label: 'Log aktivitas', icon: History },
    ] : []),
  ];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex items-center justify-center min-h-screen px-4 py-8">
        <div className="fixed inset-0 bg-slate-900/50" aria-hidden="true" />
        <div className="relative bg-white rounded-xl shadow-xl w-full max-w-3xl">
          <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center">
            <h3 className="text-lg font-semibold text-slate-900">Pengaturan</h3>
            <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 rounded-md" aria-label="Tutup"><X className="h-5 w-5" /></button>
          </div>
          <div className="px-6 pt-3 border-b border-slate-100 flex flex-wrap gap-1">
            {tabs.map((t) => (
              <button key={t.id} type="button" onClick={() => setTab(t.id)} aria-pressed={tab === t.id}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 -mb-px ${tab === t.id ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
                <t.icon className="h-4 w-4" /> {t.label}
              </button>
            ))}
          </div>
          <div className="px-6 py-5 bg-slate-50 rounded-b-xl">
            {tab === 'akun' && <AkunSaya user={user} profile={profile} logout={logout} />}
            {tab === 'pengguna' && isAdmin && <Pengguna me={user} profile={profile} akses={akses} keHakAkses={() => setTab('akses')} />}
            {tab === 'akses' && isAdmin && <HakAkses me={user} profile={profile} akses={akses} />}
            {tab === 'keamanan' && isAdmin && <Keamanan settings={settings} me={user} profile={profile} />}
            {tab === 'log' && isAdmin && <LogAktivitas />}
          </div>
        </div>
      </div>
    </div>
  );
}

function SyaratPassword({ pw }) {
  const kurang = cekPassword(pw);
  const items = [`minimal ${PASSWORD_MIN} karakter`, 'huruf kecil', 'huruf besar', 'angka', 'simbol (mis. ! @ # .)'];
  return (
    <ul className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs">
      {items.map((i) => {
        const ok = pw && !kurang.includes(i);
        return <li key={i} className={`flex items-center gap-1 ${ok ? 'text-green-700' : 'text-slate-500'}`}><Check className={`h-3 w-3 ${ok ? '' : 'opacity-30'}`} />{i}</li>;
      })}
    </ul>
  );
}

function PwInput({ id, value, onChange, autoComplete }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input id={id} type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} className="inp pr-10" />
      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Sembunyikan password' : 'Tampilkan password'}
        className="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-slate-600">{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
    </div>
  );
}

function AkunSaya({ user, profile, logout }) {
  const [lama, setLama] = useState('');
  const [baru, setBaru] = useState('');
  const [ulang, setUlang] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    if (cekPassword(baru).length) { setMsg({ err: true, t: 'Password baru belum memenuhi semua syarat.' }); return; }
    if (baru !== ulang) { setMsg({ err: true, t: 'Konfirmasi password tidak sama.' }); return; }
    if (baru === lama) { setMsg({ err: true, t: 'Password baru harus berbeda dari yang lama.' }); return; }
    setBusy(true);
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, lama));
      await updatePassword(user, baru);
      setLama(''); setBaru(''); setUlang('');
      setMsg({ t: 'Password berhasil diganti.' });
    } catch (ex) {
      setMsg({ err: true, t: ex?.code === 'auth/invalid-credential' || ex?.code === 'auth/wrong-password' ? 'Password lama salah.' : pesanAuth(ex) });
    } finally { setBusy(false); }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg p-3">
        <div className="text-sm">
          <p className="font-semibold text-slate-900">{profile?.nama || user.email}</p>
          <p className="text-slate-500">{user.email} · {profile?.role === 'admin' ? 'Admin' : 'Staf'}{profile?.role !== 'admin' && ` · ${DIVISI[profile?.divisi] || DIVISI.semua}`}</p>
        </div>
        <button type="button" onClick={() => logout()} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium border border-slate-300 rounded-md bg-white hover:bg-slate-50">
          <LogOut className="h-4 w-4" /> Keluar
        </button>
      </div>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm font-semibold text-slate-800">Ganti password</p>
        <div><label htmlFor="pl" className="block text-sm text-slate-700 mb-1">Password lama</label><PwInput id="pl" value={lama} onChange={setLama} autoComplete="current-password" /></div>
        <div><label htmlFor="pb" className="block text-sm text-slate-700 mb-1">Password baru</label><PwInput id="pb" value={baru} onChange={setBaru} autoComplete="new-password" /><SyaratPassword pw={baru} /></div>
        <div><label htmlFor="pu" className="block text-sm text-slate-700 mb-1">Ulangi password baru</label><PwInput id="pu" value={ulang} onChange={setUlang} autoComplete="new-password" /></div>
        {msg && <p className={`text-sm ${msg.err ? 'text-red-700' : 'text-green-700'}`}>{msg.t}</p>}
        <div className="flex justify-end">
          <button type="submit" disabled={busy || !lama || !baru} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50">
            {busy ? 'Menyimpan…' : 'Simpan password baru'}
          </button>
        </div>
      </form>
    </div>
  );
}

function Pengguna({ me, profile, akses, keHakAkses }) {
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [form, setForm] = useState({ nama: '', email: '', pw: '', role: 'staf', divisi: 'itas' });
  const [busy, setBusy] = useState(false);

  useEffect(() => onSnapshot(collection(db, 'users'),
    (s) => setList(s.docs.map((d) => ({ uid: d.id, ...d.data() })).sort((a, b) => (a.nama || '').localeCompare(b.nama || ''))),
    (e) => setErr(pesanAuth(e))), []);

  const tambah = async (e) => {
    e.preventDefault();
    setErr(''); setInfo('');
    if (cekPassword(form.pw).length) { setErr('Password awal belum memenuhi semua syarat.'); return; }
    setBusy(true);
    // Akun dibuat lewat instance Firebase terpisah agar admin tidak ikut keluar
    const tmp = initializeApp(firebaseConfig, `buat-${Date.now()}`);
    try {
      const tmpAuth = getAuth(tmp);
      const cred = await createUserWithEmailAndPassword(tmpAuth, form.email.trim(), form.pw);
      await setDoc(doc(db, 'users', cred.user.uid), {
        email: form.email.trim(), nama: form.nama.trim() || form.email.trim(), role: form.role, divisi: form.divisi, aktif: true,
        dibuat: serverTimestamp(), dibuatOleh: me.uid,
      });
      await signOut(tmpAuth);
      catat(me, profile, 'pengguna', { ringkas: `Buat akun ${form.email.trim()} (${form.role}, ${DIVISI[form.divisi]})` });
      setInfo(`Akun ${form.email.trim()} dibuat. Sampaikan password awal secara langsung (bukan lewat grup chat) dan minta ia menggantinya di Pengaturan.`);
      setForm({ nama: '', email: '', pw: '', role: 'staf', divisi: 'itas' });
    } catch (ex) { setErr(pesanAuth(ex)); } finally {
      setBusy(false);
      deleteApp(tmp).catch(() => {});
    }
  };

  const ubah = async (u, data) => {
    setErr(''); setInfo('');
    try {
      await updateDoc(doc(db, 'users', u.uid), { ...data, diubah: serverTimestamp(), diubahOleh: me.uid });
      const apa = 'aktif' in data ? (data.aktif ? 'Aktifkan' : 'Nonaktifkan')
        : 'divisi' in data ? `Ubah divisi ke ${DIVISI[data.divisi]}` : `Ubah peran ke ${data.role}`;
      catat(me, profile, 'pengguna', { ringkas: `${apa} ${u.email}` });
    }
    catch (ex) { setErr(pesanAuth(ex)); }
  };
  const reset = async (u) => {
    setErr(''); setInfo('');
    try {
      await sendPasswordResetEmail(auth, u.email);
      setInfo(`Link reset password dikirim ke ${u.email}.`);
      catat(me, profile, 'pengguna', { ringkas: `Kirim reset password ke ${u.email}` });
    }
    catch (ex) { setErr(pesanAuth(ex)); }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
        {list === null && <p className="p-3 text-sm text-slate-500 flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Memuat…</p>}
        {list?.map((u) => {
          const self = u.uid === me.uid;
          return (
            <div key={u.uid} className="p-3 flex flex-wrap items-center gap-3 text-sm">
              <div className="flex-1 min-w-[12rem]">
                <p className={`font-medium ${u.aktif ? 'text-slate-900' : 'text-slate-400 line-through'}`}>{u.nama}{self && <span className="ml-1 text-xs text-slate-400">(Anda)</span>}</p>
                <p className="text-slate-500 text-xs">{u.email}</p>
                <p className="mt-1 flex flex-wrap gap-1">
                  {(u.role === 'admin' ? ['Admin: semua modul & pengaturan'] : ringkasAkses(aksesPengguna(u, akses))).map((t) => (
                    <span key={t} className="text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">{t}</span>
                  ))}
                </p>
              </div>
              <select value={u.role} disabled={self} onChange={(e) => ubah(u, { role: e.target.value })}
                className="py-1 pl-2 pr-7 border border-slate-300 rounded-md text-sm bg-white disabled:opacity-50" aria-label="Peran">
                <option value="staf">Staf</option><option value="admin">Admin</option>
              </select>
              <select value={u.role === 'admin' ? 'semua' : (u.divisi || 'semua')} disabled={u.role === 'admin'} onChange={(e) => ubah(u, { divisi: e.target.value })}
                title={u.role === 'admin' ? 'Admin selalu bisa membuka dan mengisi semuanya' : 'Divisi menentukan hak akses (lihat tab Hak akses)'}
                className="py-1 pl-2 pr-7 border border-slate-300 rounded-md text-sm bg-white disabled:opacity-50" aria-label="Divisi">
                {DIVISI_LIST.map((d) => <option key={d.id} value={d.id}>{d.l}</option>)}
              </select>
              <button type="button" onClick={() => reset(u)} title="Kirim link reset password"
                className="inline-flex items-center gap-1 px-2 py-1 border border-slate-300 rounded-md text-xs hover:bg-slate-50"><Mail className="h-3.5 w-3.5" /> Reset</button>
              <button type="button" disabled={self} onClick={() => ubah(u, { aktif: !u.aktif })}
                className={`px-2 py-1 rounded-md text-xs font-medium border disabled:opacity-40 ${u.aktif ? 'border-red-200 text-red-700 hover:bg-red-50' : 'border-green-300 text-green-700 hover:bg-green-50'}`}>
                {u.aktif ? 'Nonaktifkan' : 'Aktifkan'}
              </button>
            </div>
          );
        })}
      </div>

      <form onSubmit={tambah} className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <p className="text-sm font-semibold text-slate-800 flex items-center gap-1.5"><UserPlus className="h-4 w-4" /> Tambah pengguna</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className="block text-sm text-slate-700 mb-1" htmlFor="un">Nama</label><input id="un" className="inp" required value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} /></div>
          <div><label className="block text-sm text-slate-700 mb-1" htmlFor="ue">Email</label><input id="ue" type="email" className="inp" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div><label className="block text-sm text-slate-700 mb-1" htmlFor="up">Password awal</label><PwInput id="up" value={form.pw} onChange={(v) => setForm({ ...form, pw: v })} autoComplete="new-password" /><SyaratPassword pw={form.pw} /></div>
          <div><label className="block text-sm text-slate-700 mb-1" htmlFor="ur">Peran</label>
            <select id="ur" className="inp" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              <option value="staf">Staf (lihat dan input data)</option><option value="admin">Admin (plus atur pengguna dan keamanan)</option>
            </select></div>
          <div><label className="block text-sm text-slate-700 mb-1" htmlFor="ud">Divisi</label>
            <select id="ud" className="inp" value={form.divisi} disabled={form.role === 'admin'} onChange={(e) => setForm({ ...form, divisi: e.target.value })}>
              {DIVISI_LIST.map((d) => <option key={d.id} value={d.id}>{d.l} — {ringkasAkses(aksesPengguna({ divisi: d.id }, akses)).join(', ')}</option>)}
            </select>
            <button type="button" onClick={keHakAkses} className="mt-1 text-xs text-blue-700 hover:underline">Atur hak akses tiap divisi</button></div>
        </div>
        <div className="flex justify-end">
          <button type="submit" disabled={busy} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50">{busy ? 'Membuat…' : 'Buat akun'}</button>
        </div>
      </form>
      {err && <p className="text-sm text-red-700">{err}</p>}
      {info && <p className="text-sm text-green-700">{info}</p>}
    </div>
  );
}

function HakAkses({ me, profile, akses }) {
  const [data, setData] = useState(() => rapikanAkses(akses));
  const [jumlah, setJumlah] = useState({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  useEffect(() => { setData(rapikanAkses(akses)); }, [akses]);
  useEffect(() => { getDocs(collection(db, 'users')).then((s) => {
    const n = {};
    s.docs.forEach((d) => { const u = d.data(); if (u.role !== 'admin' && u.aktif) { const k = DIVISI[u.divisi] ? u.divisi : 'semua'; n[k] = (n[k] || 0) + 1; } });
    setJumlah(n);
  }).catch(() => {}); }, []);
  const ubah = (id, k, v) => setData((p) => rapikanAkses({ ...p, [id]: { ...p[id], [k]: v } }));
  const berubah = JSON.stringify(data) !== JSON.stringify(rapikanAkses(akses));
  const simpan = async () => {
    setBusy(true); setMsg(null);
    try {
      await setDoc(doc(db, 'meta', 'akses'), { ...data, diubahOleh: me.uid, diubahPada: serverTimestamp() });
      catat(me, profile, 'pengaturan', { ringkas: `Ubah hak akses: ${DIVISI_LIST.map((d) => `${d.l} (${ringkasAkses(data[d.id]).join(', ')})`).join('; ')}`.slice(0, 300) });
      setMsg({ t: 'Hak akses disimpan. Berlaku langsung untuk semua pengguna.' });
    } catch (ex) {
      setMsg({ err: true, t: ex?.code === 'permission-denied' ? 'Ditolak server. Pastikan Firestore Rules terbaru sudah dipublish.' : pesanAuth(ex) });
    } finally { setBusy(false); }
  };
  const sel = 'w-full py-1.5 pl-2 pr-7 border border-slate-300 rounded-md text-sm bg-white';
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">Atur apa yang boleh dilakukan setiap divisi. Pengguna mengikuti hak akses divisinya (atur divisi di tab Pengguna). <strong>Admin</strong> selalu bisa membuka dan mengisi semuanya.</p>
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="hidden md:grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.1fr)_auto] gap-3 px-3 py-2 bg-[#a4c2f4] text-xs font-semibold text-slate-800">
          <span>Divisi</span><span>Daily Report Doc. Finish</span><span>Daily Report ITAS</span><span>Buat order</span>
        </div>
        {DIVISI_LIST.map((d) => {
          const a = data[d.id];
          const bisaBuat = ['info', 'semua'].includes(a.itas);
          return (
            <div key={d.id} className="grid gap-2 md:gap-3 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1.15fr)_auto] md:items-center px-3 py-3 border-t border-slate-100 first:border-t-0">
              <div>
                <p className="text-sm font-semibold text-slate-900">{d.l} <span className="ml-1 text-[11px] font-normal text-slate-500">{jumlah[d.id] || 0} pengguna</span></p>
                <p className="text-xs text-slate-500">{d.ket}</p>
              </div>
              <label className="block"><span className="md:hidden text-xs text-slate-500">Daily Report Doc. Finish</span>
                <select className={sel} value={a.docfinish} onChange={(e) => ubah(d.id, 'docfinish', e.target.value)}>{OPSI_DOC.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select>
              </label>
              <label className="block"><span className="md:hidden text-xs text-slate-500">Daily Report ITAS</span>
                <select className={sel} value={a.itas} onChange={(e) => ubah(d.id, 'itas', e.target.value)}>{OPSI_ITAS.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select>
              </label>
              <label className={`inline-flex items-center gap-2 text-sm ${bisaBuat ? 'text-slate-700' : 'text-slate-400'}`} title={bisaBuat ? '' : 'Hanya untuk akses "Isi kolom Tim Info" atau "Isi semua kolom"'}>
                <input type="checkbox" checked={a.itasBuat} disabled={!bisaBuat} onChange={(e) => ubah(d.id, 'itasBuat', e.target.checked)} className="h-4 w-4" />
                <span className="md:hidden">Boleh membuat order baru</span><span className="hidden md:inline">Boleh</span>
              </label>
            </div>
          );
        })}
        <div className="grid gap-2 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1.15fr)_auto] md:items-center px-3 py-3 border-t border-slate-100 bg-slate-50 text-sm text-slate-500">
          <p><span className="font-semibold text-slate-700">Admin</span><br /><span className="text-xs">Plus impor Excel, hapus data, pengguna, keamanan, log</span></p>
          <span>Lihat & isi data</span><span>Isi semua kolom</span><span>Boleh</span>
        </div>
      </div>
      <div className="text-xs text-slate-500 space-y-0.5">
        <p><b>Isi kolom Tim Info</b>: data order dan rincian proses. <b>Isi kolom Accounting</b>: quotation, DP, cash voucher, pelunasan.</p>
        <p>Pembatasan ini juga diperiksa server (Firestore Rules), jadi tidak bisa diakali dari browser.</p>
      </div>
      {msg && <p className={`text-sm ${msg.err ? 'text-red-700' : 'text-green-700'}`}>{msg.t}</p>}
      <div className="flex flex-wrap justify-between gap-2">
        <button type="button" onClick={() => setData(rapikanAkses(BAWAAN))} className="inline-flex items-center gap-1.5 px-3 py-2 text-sm border border-slate-300 rounded-md bg-white hover:bg-slate-50">
          <RotateCcw className="h-4 w-4" /> Kembalikan ke bawaan
        </button>
        <button type="button" onClick={simpan} disabled={busy || !berubah} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50">
          {busy ? 'Menyimpan…' : berubah ? 'Simpan hak akses' : 'Tersimpan'}
        </button>
      </div>
    </div>
  );
}

function Keamanan({ settings, me, profile }) {
  const [menit, setMenit] = useState(settings.autoLockMenit);
  const [msg, setMsg] = useState(null);
  useEffect(() => { setMenit(settings.autoLockMenit); }, [settings.autoLockMenit]);
  const simpan = async () => {
    setMsg(null);
    try {
      await setDoc(doc(db, 'meta', 'settings'), { autoLockMenit: Number(menit) }, { merge: true });
      setMsg({ t: 'Tersimpan. Berlaku untuk semua pengguna.' });
      catat(me, profile, 'pengaturan', { ringkas: `Kunci otomatis ${menit} menit` });
    }
    catch (ex) { setMsg({ err: true, t: pesanAuth(ex) }); }
  };
  const lbl = (m) => (m < 60 ? `${m} menit` : `${m / 60} jam`);
  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <label htmlFor="al" className="block text-sm font-semibold text-slate-800">Kunci otomatis</label>
        <p className="text-xs text-slate-500 mt-0.5 mb-2">Aplikasi keluar sendiri jika tidak ada aktivitas selama waktu ini, termasuk saat browser dibuka lagi.</p>
        <div className="flex gap-2">
          <select id="al" className="inp max-w-[12rem]" value={menit} onChange={(e) => setMenit(e.target.value)}>
            {LOCK_OPTIONS.map((m) => <option key={m} value={m}>{lbl(m)}</option>)}
          </select>
          <button type="button" onClick={simpan} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700">Simpan</button>
        </div>
        {msg && <p className={`mt-2 text-sm ${msg.err ? 'text-red-700' : 'text-green-700'}`}>{msg.t}</p>}
      </div>
      <ul className="text-xs text-slate-600 space-y-1 list-disc pl-5">
        <li>Password disimpan terenkripsi oleh Firebase, tidak pernah tersimpan di aplikasi ini.</li>
        <li>Setelah beberapa kali salah password, login dijeda oleh aplikasi dan dikunci sementara oleh server Firebase.</li>
        <li>Pengguna yang dinonaktifkan langsung kehilangan akses ke data, walaupun sedang membuka aplikasi.</li>
        <li>Hanya admin yang bisa menghapus data dan mengimpor Excel. Setiap perubahan tercatat di Log aktivitas dan tidak bisa dihapus.</li>
        <li>Server menolak data dengan kolom asing atau teks terlalu panjang.</li>
      </ul>
    </div>
  );
}

const AKSI = {
  tambah: ['Tambah', 'bg-green-100 text-green-800'],
  ubah: ['Ubah', 'bg-blue-100 text-blue-800'],
  hapus: ['Hapus', 'bg-red-100 text-red-800'],
  impor: ['Impor', 'bg-violet-100 text-violet-800'],
  masuk: ['Masuk', 'bg-slate-100 text-slate-700'],
  pengguna: ['Pengguna', 'bg-amber-100 text-amber-800'],
  pengaturan: ['Pengaturan', 'bg-amber-100 text-amber-800'],
};

function LogAktivitas() {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const [n, setN] = useState(100);
  useEffect(() => {
    setErr('');
    getDocs(query(collection(db, 'log'), orderBy('waktu', 'desc'), limit(n)))
      .then((s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() }))))
      .catch((e) => setErr(pesanAuth(e)));
  }, [n]);
  const fmt = (t) => (t?.toDate ? t.toDate().toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '…');
  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">Catatan ini hanya bisa ditambah oleh sistem dan tidak bisa diubah atau dihapus siapa pun, termasuk admin.</p>
      {err && <p className="text-sm text-red-700">{err}</p>}
      <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-[55vh] overflow-y-auto">
        {rows === null && !err && <p className="p-3 text-sm text-slate-500 flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Memuat…</p>}
        {rows?.length === 0 && <p className="p-3 text-sm text-slate-500">Belum ada aktivitas.</p>}
        {rows?.map((r) => {
          const [lbl, cls] = AKSI[r.aksi] || [r.aksi, 'bg-slate-100 text-slate-700'];
          return (
            <div key={r.id} className="p-3 text-sm flex gap-3">
              <span className={`shrink-0 self-start px-2 py-0.5 rounded text-xs font-medium ${cls}`}>{lbl}</span>
              <div className="min-w-0 flex-1">
                <p className="text-slate-800 break-words">
                  {r.ringkas || r.docId || '-'}{Number.isFinite(r.jumlah) ? ` (${r.jumlah.toLocaleString('id-ID')} baris)` : ''}
                </p>
                <p className="text-xs text-slate-500">{r.nama} · {fmt(r.waktu)}</p>
              </div>
            </div>
          );
        })}
      </div>
      {rows?.length === n && (
        <button type="button" onClick={() => setN((x) => x + 100)} className="text-sm text-blue-600 hover:text-blue-800">Muat 100 lagi</button>
      )}
    </div>
  );
}
