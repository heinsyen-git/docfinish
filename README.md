# Dokumen Jadi Harian (Finish)

Dashboard pencatatan dokumen jadi harian untuk Divisi Doc. Finish.
Dibuat dengan React + Vite + Tailwind, data disimpan di **Firebase Firestore**,
dan di-online-kan gratis lewat **GitHub Pages**.

---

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

## Catatan keamanan

Aplikasi memakai login **anonim**, jadi **siapa pun yang tahu link-nya bisa melihat dan mengubah data**.
Jangan sebar link ke luar tim. Jika nanti perlu login per pengguna (email & password),
aktifkan metode *Email/Password* di Firebase Authentication dan tambahkan halaman login di aplikasi.

## Struktur data

Koleksi Firestore `documents`, satu dokumen per baris tabel:
`noOrder, dueDate, namaPerusahaan, namaTKA, namaDokumen, pic, remark, bulan, tanggalPengecekan, tanggalKirimEmail`.
Dokumen `meta/seeded` menandai bahwa data awal sudah pernah dimasukkan.
