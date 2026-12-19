# ☕ Cafe 3 Rasa — Menu QR & Kasir

![Platform: Desktop & Android](https://img.shields.io/badge/platform-Desktop%20%26%20Android-31837F?style=flat-square)
![Kotlin 2.0.21](https://img.shields.io/badge/Kotlin-2.0.21-7F52FF?style=flat-square&logo=kotlin&logoColor=white)
![Compose Multiplatform 1.7.0](https://img.shields.io/badge/Compose%20Multiplatform-1.7.0-4285F4?style=flat-square)
![Web: HTML, CSS & JavaScript](https://img.shields.io/badge/Web-HTML%2FCSS%2FJS-E34F26?style=flat-square)
![Backend: TypeScript & Express](https://img.shields.io/badge/Backend-TypeScript%20%26%20Express-3178C6?style=flat-square&logo=typescript&logoColor=white)

> Di **Cafe 3 Rasa by Maharewa**, pelanggan memesan dari meja lewat QR. Pesanan masuk ke aplikasi kasir secara real-time, pelanggan menerima pembaruan status kiriman, dan setelah dibayar, penjualannya tercatat di laporan admin.

---

## 🧩 Gambaran Besar

| Modul | Peran |
|---|---|
| [`backend/`](backend/) | API Express/TypeScript, autentikasi, dan pembaruan lewat Socket.IO. Data disimpan di MySQL/MariaDB melalui Prisma. |
| [`tigarasa-web/`](tigarasa-web/) | Web pelanggan (HTML, CSS, JavaScript). Backend menyajikan halaman dan foto menu dari server yang sama. |
| [`composeApp/`](composeApp/) | Aplikasi kasir dan admin untuk Android dan desktop, dibangun dengan Kotlin dan Compose Multiplatform. Staf masuk memakai akun aktif di server. |

## ✨ Fitur

- **🛒 Pelanggan** — Lihat menu dan foto tanpa login. Setelah meja tervalidasi, tambahkan pesanan ke keranjang, ikuti status per kiriman, terima notifikasi saat kiriman siap diantar, atau panggil staf dari halaman bantuan.
- **🧾 Kasir** — Tinjau pesanan per meja dan konfirmasi item yang masuk ke dapur. Tandai **Siap diantar** saat kiriman siap, lalu **Disajikan** setelah sampai di meja. Periksa tagihan sebelum mencatat pembayaran.
- **📊 Admin** — Kelola foto dan ketersediaan produk, akun staf, serta QR meja. Buka **Laporan** untuk melihat penjualan per periode, membaca ulasan pelanggan, atau mengunduh CSV.
- **🔔 Notifikasi real-time** — Kasir mendapat pemberitahuan beserta nomor meja saat ada pesanan baru atau panggilan bantuan. Pelanggan melihat pemberitahuan saat pesanan siap diantar atau dibatalkan. Bunyi dan getaran mengikuti dukungan perangkat dan pengaturan browser.
- **📖 Onboarding** — Panduan singkat untuk alur kasir dan admin yang dapat dilewati atau diputar ulang, serta halaman **Info Aplikasi**.

---

## 🚀 Cara Menjalankan Demo Lokal

### 1. Nyalakan database dan backend

Gunakan Node.js dengan npm dan database **lab** MySQL/MariaDB yang sudah berisi skema, akun staf, dan meja demo. Dari folder `backend/`:

1. Untuk instalasi pertama, salin [`.env.example`](backend/.env.example) menjadi `.env` **jika `.env` belum ada**. Atur `DATABASE_URL` ke database lab, isi `JWT_SECRET`, dan gunakan `PORT=5010` untuk mengikuti contoh di bawah. Jangan commit `.env`.
2. Jalankan `npm ci` untuk memasang dependensi, lalu `npm run dev` untuk menyalakan server.
3. Buka `http://127.0.0.1:5010/api/health` untuk memeriksa koneksi backend. Jika aplikasi terbuka tetapi katalog kosong, cek juga `http://127.0.0.1:5010/api/menu` sebelum mengimpor data apa pun.

### 2. Buka web pelanggan

| Alamat di laptop | Hasil yang diharapkan |
|---|---|
| `http://127.0.0.1:5010/` pada sesi baru | Menu bisa dilihat. Tanpa kunjungan meja yang valid, pelanggan tidak bisa mengirim pesanan atau meminta bantuan. |
| `http://127.0.0.1:5010/?meja=98` | Contoh untuk lab yang memiliki meja 98. Setelah backend memvalidasi meja, pelanggan bisa menambah menu ke keranjang dan memesan. |

Live Server tidak diperlukan dan **bukan pengganti backend**. Untuk HP fisik, gunakan alamat IP LAN laptop, bukan `127.0.0.1`, dan pastikan HP dapat menjangkau port backend. Membuka URL secara manual tidak menggantikan pengujian scan QR dengan kamera.

### 3. Buka aplikasi kasir/admin

- **Desktop:** gunakan JDK 21 dan jalankan `./gradlew :composeApp:run` dari root repositori (`.\gradlew.bat :composeApp:run` di PowerShell).
- **Android:** gunakan Android Studio dengan Android SDK 34. Pilih modul `composeApp`, lalu jalankan di perangkat atau emulator.
- **APK staf** terhubung ke server Kelompok 7 tanpa menu **Atur Server**. Menjalankan backend lokal tidak mengalihkan koneksi APK. Untuk menguji pesanan, gunakan build yang terhubung ke backend lab yang sama dengan web pelanggan.

---

## 🍽️ Katalog Agustus 2026

[Data katalog](backend/prisma/menu-catalog-2026.json) berisi **108 menu baru**: 40 makanan, 40 minuman, dan 28 camilan. **114 produk** adalah hasil pada database lab saat verifikasi (108 baru + 6 yang sudah ada), bukan target produksi. Foto katalog ada di [`tigarasa-web/img/menu/`](tigarasa-web/img/menu/).

**Merge kode tidak menjalankan impor atau mengubah database.** Menjalankan ulang [importer lab](backend/prisma/import-menu-2026.ts) dapat memperbarui harga dan ketersediaan item katalog dengan ID yang sama. Sebelum impor produksi, tinjau harga, varian, dan foto bersama pemilik menu serta siapkan backup dan prosedur pemulihan. Revert Git tidak membatalkan perubahan data.

---

## 🧪 Build & Verifikasi

| Pemeriksaan | Jalankan dari | Perintah |
|---|---|---|
| Sesi staf, pesanan, pembayaran | `backend/` | `node --test --test-concurrency=1 tests/local/*.test.mjs` |
| Tes desktop dan build APK debug | Root repositori | `./gradlew :composeApp:desktopTest :composeApp:assembleDebug` |

Tes backend membuat data uji dan membutuhkan API lab aktif di `127.0.0.1:5010`. Jangan arahkan ke database produksi. Untuk pemeriksaan manual dan risiko yang masih terbuka, lihat [checklist review rilis](docs/reviews/2026-12-05-release-review.md).

---

## 📌 Status Project

Tahap **Project Based Learning (PjBL)** sudah selesai. Tim telah mempresentasikan sistem kepada dosen dan menunggu masukan dari **Cafe 3 Rasa by Maharewa** untuk menentukan pengembangan berikutnya.

> Fitur notifikasi terbaru masuk ke `main` setelah [rilis v1.1.0](https://github.com/dantenihhh-ops/cafe-3-rasa/releases/tag/v1.1.0).

---

© 2026 **Cafe 3 Rasa by Maharewa** · PjBL Politeknik Negeri Ujung Pandang.
