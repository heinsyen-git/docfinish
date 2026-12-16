# Dokumen Jadi Harian (Finish)

Dashboard pencatatan dokumen jadi harian untuk Divisi Doc. Finish.
Dibuat dengan React + Vite + Tailwind, data disimpan di **Firebase Firestore**,
dan di-online-kan gratis lewat **GitHub Pages**.

---

## Deploy ke Firebase Hosting (disarankan)

Alamat aplikasi: **https://dailydocfin.web.app**. Satu perintah memasang aplikasi **dan** Firestore Rules,
lengkap dengan header keamanan (CSP, HSTS, anti-clickjacking) dari `firebase.json`.

### Dari komputer (sekali siapkan, lalu cukup `npm run deploy`)
1. Pasang Node.js LTS dari nodejs.org (lewati jika sudah ada).
2. Ekstrak proyek, mis. ke `C:\Projects\docfinish`.
3. Buat file `.env` di folder itu (isi sama dengan GitHub Secrets, lihat `.env.example`).
4. Buka terminal di folder itu, lalu:
   ```
   npm install
   npm install -g firebase-tools
   firebase login
   npm run deploy
   ```
   `npm run deploy` = build + `firebase deploy` (hosting + firestore rules).
   Hanya memperbarui rules: `npm run deploy:rules`.

### Otomatis dari GitHub (opsional)
1. Firebase Console → ⚙️ Project settings → **Service accounts** → **Generate new private key** (file JSON).
2. GitHub → Settings → Secrets → Actions → secret baru `FIREBASE_SERVICE_ACCOUNT`, isi seluruh teks file JSON tadi.
   Simpan file JSON di tempat aman lalu hapus dari folder Downloads. Jangan pernah meng-upload file itu ke repository.
3. Tambahkan file workflow `.github/workflows/firebase-deploy.yml` (ada di paket update).
4. Setiap commit ke `main` akan otomatis deploy ke dailydocfin.web.app.

Setelah pindah ke Firebase Hosting: matikan GitHub Pages (Settings → Pages → Unpublish site) agar tidak ada dua versi,
perbarui link di Woori Portal, dan tambahkan `https://dailydocfin.web.app/*` di pembatasan API key.

## 1. Siapkan Firebase

1. Buka https://console.firebase.google.com → **Add project** → beri nama (misal `dokumen-finish`).
2. **Firestore Database** → *Create database* → pilih lokasi `asia-southeast2 (Jakarta)` → mode *production*.
3. Masih di Firestore, buka tab **Rules**, ganti isinya dengan isi file `firestore.rules` dari proyek ini, lalu **Publish**.
4. **Authentication** → *Get started* → tab **Sign-in method** → aktifkan **Anonymous**.
5. **Project settings** (ikon ⚙️) → bagian *Your apps* → klik ikon **Web `</>`** → daftarkan app.
   Anda akan mendapat konfigurasi seperti ini — simpan nilainya:
   ```js
   apiKey: "AIza...",
   authDomain: "dokumen-finish.firebaseapp.com",
   projectId: "dokumen-finish",
   storageBucket: "dokumen-finish.appspot.com",
   messagingSenderId: "1234567890",
   appId: "1:1234567890:web:abc123"
   ```

## 2. Jalankan di komputer (opsional, untuk mencoba)

Butuh Node.js versi 18 atau lebih baru (https://nodejs.org).

```bash
npm install
cp .env.example .env      # di Windows: copy .env.example .env
# isi file .env dengan konfigurasi Firebase dari langkah 1.5
npm run dev
```

Buka http://localhost:5173.

## 3. Upload ke GitHub

1. Buat repository baru di https://github.com/new (misal `dokumen-finish`).
2. Di folder proyek ini jalankan:
   ```bash
   git init
   git add .
   git commit -m "Versi awal"
   git branch -M main
   git remote add origin https://github.com/USERNAME/dokumen-finish.git
   git push -u origin main
   ```
   File `.env` **tidak** ikut ter-upload (sudah diatur di `.gitignore`).

## 4. Online-kan dengan GitHub Pages

1. Di repository GitHub → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**.
   Tambahkan 6 secret berikut, isi dengan nilai dari Firebase:

   | Nama secret | Isi |
   |---|---|
   | `VITE_FIREBASE_API_KEY` | apiKey |
   | `VITE_FIREBASE_AUTH_DOMAIN` | authDomain |
   | `VITE_FIREBASE_PROJECT_ID` | projectId |
   | `VITE_FIREBASE_STORAGE_BUCKET` | storageBucket |
   | `VITE_FIREBASE_MESSAGING_SENDER_ID` | messagingSenderId |
   | `VITE_FIREBASE_APP_ID` | appId |

2. **Settings** → **Pages** → *Source*: pilih **GitHub Actions**.
3. Buka tab **Actions** → pilih *Deploy ke GitHub Pages* → **Run workflow**
   (atau cukup push perubahan baru ke branch `main`).
4. Setelah selesai (± 1–2 menit), aplikasi bisa dibuka di:
   `https://USERNAME.github.io/dokumen-finish/`
5. Di Firebase → **Authentication** → **Settings** → **Authorized domains**,
   tambahkan `USERNAME.github.io`.

Setiap kali Anda push perubahan ke `main`, website otomatis diperbarui.

---

## 5. Memasukkan data dari Excel

1. Buka aplikasi → klik **Impor Excel**.
2. Pilih file Excel (misal `Doc. Finish Daily Start - 27-Maret-2026.xlsx`), isi **Tahun data**, klik **Baca file**.
3. Aplikasi menampilkan jumlah baris per bulan dan catatan tentang isi file (misal tanggal yang kemungkinan salah ketik).
4. Centang bulan yang ingin dimasukkan → klik **Impor**.

Aturan pembacaan file:
- Setiap sheet = satu bulan (nama sheet harus nama bulan: Januari, Februari, …).
- Baris `Jakarta, 3 - Februari - 2026` menjadi kolom **Tanggal** untuk baris-baris di bawahnya.
- Kolom dibaca berdasarkan judul header di tiap hari, jadi susunan kolom yang berbeda (misal Januari–Februari dengan "Submit Dok", atau Maret dengan kolom kosong) tetap terbaca benar.
- Sel terisi yang tidak punya judul kolom tetap disimpan di kolom **Catatan**.
- Impor ulang file yang sama **aman**: data ditimpa, tidak dobel. Data yang Anda hapus dari Excel tidak otomatis terhapus di aplikasi.

### Kuota Firebase (paket gratis "Spark")
- **20.000 tulis per hari** — impor seluruh file (±15.000 baris) memakai hampir semuanya. Impor penuh cukup sekali; untuk update harian, impor bulan berjalan saja.
- **50.000 baca per hari** — aplikasi hanya memuat satu bulan (±1.000–2.000 baris) per tampilan untuk menghemat kuota. Jika tim besar dan sering membuka aplikasi, aktifkan paket **Blaze** (bayar sesuai pemakaian; untuk skala ini biasanya hanya beberapa ribu rupiah per bulan).

## Modul Daily Order Proses Report

Pindah modul lewat menu gelap di paling atas (Dokumen Jadi Harian / Daily Order Proses).

- **Alur 11 tahap** sesuai template Excel: Order masuk (ITAS) → Quotation → DP Invoice (Accounting) → Jenis proses & PIC (ITAS) →
  Cash Voucher (Accounting) → Berkas masuk → PNBP → DPKK → Proses selesai (ITAS) → Pelunasan (Accounting) → Kirim Doc Finish.
- Setiap order menampilkan **kemajuan**, **tahap yang sedang ditunggu**, dan **umur order** (merah jika lebih dari 30 hari).
- Tampilan **Sedang berjalan** (Blm Proses + Pending), **Per bulan** (Tgl Order), atau **Semua**.
- Kartu ringkasan dan tombol "Menunggu tahap" bisa diklik untuk menyaring, mis. semua order yang menunggu Accounting.
- Tahap DP, Cash Voucher, PNBP, DPKK, dan Pelunasan boleh diisi **"Tidak perlu"**.
- Saran isian perusahaan, customer (TKA), dan PIC diambil dari data Doc. Finish.
- Saat membuka order, terlihat **dokumen jadi terkait** di Doc. Finish dengan No. Order yang sama.
- **Unduh Excel**: hasil filter diekspor dengan format template (warna tim, dropdown status).
- **Impor Excel** (admin): template Daily Order Proses Report, data mulai baris 6. Baris contoh ORD-001 dilewati;
  No. Order yang sama diperbarui, tidak digandakan.
- Satu No. Order = satu order. Menghapus order hanya admin.

## Keamanan

Lapisan yang sudah ada di aplikasi:

| Lapisan | Keterangan |
|---|---|
| Login per orang | Email + password (Firebase Authentication). Login anonim ditolak. |
| Peran | **Admin**: atur pengguna, keamanan, impor Excel, hapus data. **Staf**: lihat, tambah, ubah data. |
| Firestore Rules | Dijaga di server: tanpa akun aktif data tidak bisa dibaca. Kolom asing dan teks terlalu panjang ditolak. Hapus data hanya admin. |
| Jejak perubahan | Setiap data menyimpan `diubahOleh`/`diubahPada` (waktu dari server, tidak bisa dipalsukan). |
| Log aktivitas | Masuk, tambah, ubah, hapus, impor, perubahan pengguna & pengaturan tercatat di koleksi `log`. Hanya bisa ditambah, tidak bisa diubah/dihapus siapa pun. |
| Kunci otomatis | Keluar sendiri setelah tidak ada aktivitas (diatur admin, bawaan 30 menit). |
| Password kuat | Minimal 10 karakter, huruf besar, huruf kecil, angka, simbol. |
| Content Security Policy | Browser hanya boleh memuat skrip dari aplikasi ini dan layanan Google/Firebase. |
| App Check (opsional) | Hanya aplikasi ini yang boleh memakai Firebase, bukan skrip/bot dari luar. |

### Pengaturan wajib di Firebase Console
1. **Authentication → Sign-in method**: Email/Password **aktif**, Anonymous **nonaktif**.
2. **Authentication → Settings → Password policy**: aktifkan, minimal 10 karakter, wajib huruf besar/kecil/angka/simbol, mode *Require*.
3. **Authentication → Settings → User actions**: pastikan **Email enumeration protection** aktif.
4. **Authentication → Settings → Authorized domains**: hanya `localhost`, domain Firebase bawaan, dan `heinsyen-git.github.io` (plus domain sendiri jika ada).
5. **Firestore → Rules**: tempel isi `firestore.rules`, lalu Publish.

### Batasi API key (Google Cloud Console)
APIs & Services → Credentials → pilih *Browser key* → **Application restrictions: Websites** → tambahkan
`https://heinsyen-git.github.io/*` (dan `http://localhost:5173/*` untuk uji lokal).

### App Check (opsional, disarankan)
1. Buat site key **reCAPTCHA v3** untuk domain `heinsyen-git.github.io`.
2. Firebase → App Check → daftarkan aplikasi web dengan provider reCAPTCHA v3 dan *secret key*-nya.
3. GitHub → Settings → Secrets → tambah `VITE_RECAPTCHA_SITE_KEY` berisi *site key*, lalu deploy ulang.
4. Pantau metrik App Check beberapa hari, lalu klik **Enforce** untuk **Cloud Firestore**.

### Kebiasaan aman
- Jangan pernah meng-upload file Excel berisi data klien/TKA ke repository (repository ini publik).
- Sampaikan password awal pengguna baru secara langsung, bukan lewat grup chat.
- Nonaktifkan akun karyawan yang keluar pada hari yang sama.
- Periksa **Pengaturan → Log aktivitas** secara berkala.

## Catatan keamanan

Lihat bagian **Keamanan** di atas.

## Struktur data

Koleksi Firestore `documents`, satu dokumen per baris tabel:
`noOrder, dueDate, namaPerusahaan, namaTKA, namaDokumen, pic, remark, bulan, tanggalPengecekan, tanggalKirimEmail`.
Dokumen `meta/seeded` menandai bahwa data awal sudah pernah dimasukkan.
