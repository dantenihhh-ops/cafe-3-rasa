# Alur Kasir Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Kasir dapat mencatat dan memeriksa pembayaran, mengonfirmasi kiriman dapur yang tepat, dan membuka antrean meja dari satu dashboard.

**Architecture:** MariaDB menyimpan hasil pembayaran dan status tiap kiriman; Socket.IO hanya memberi sinyal untuk mengambil data server yang terbaru. Compose menampilkan status transaksi terpisah dari status refresh dashboard dan memakai komponen yang sama di semua layout kasir.

**Tech Stack:** Kotlin Compose Multiplatform, Express/TypeScript, Prisma/MariaDB, Socket.IO.

**Spec:** [Alur kasir](../specs/2026-12-02-alur-kasir.md).

## Global Constraints

- Satu meja tetap satu tagihan; pembayaran diterima langsung oleh staf. Tidak ada gateway.
- Gunakan stack lokal `:5010` dan DB `cafe_visit_lab`; jangan push, merge, deploy, atau menyentuh data/QR produksi. Pertahankan perubahan web lokal yang sudah ada.
- Gunakan identitas visual aplikasi yang sudah ada, label bahasa Indonesia, target sentuh minimal 48 dp, fokus keyboard terlihat, dan keterangan teks untuk setiap status.
- Laporkan hasil uji API secara terpisah dari pengujian Android/desktop. Jangan isi UAT formal sebagai lulus berdasarkan simulasi.

## Review Focus

- Meja sudah dipakai kembali ketika hasil pembayaran diperiksa: baca ID pesanan asal, bukan ID yang sedang aktif di meja.
- Kasir lain mencatat metode berbeda hampir bersamaan: hasil pertama tidak tertimpa dan `paidAt` tidak berubah.
- Pesanan tambahan tiba saat kasir meninjau kiriman lain: yang belum dilihat tetap menunggu.
- Tagihan lama tidak punya metadata kiriman: jangan menyebut baris lama sebagai tambahan baru.
- Bantuan masuk sebelum pesanan atau saat meja baru dibuka: antrean tetap bisa membuka permintaan yang benar, tanpa melakukan aksi tulis.

---

## Tahap 1 — Pembayaran (rilis lokal mandiri)

### Task 1: Kontrak server pembayaran

**Files:** `backend/src/controllers/order.controller.ts`, `backend/src/utils/orderHelpers.ts`; tambah `backend/tests/local/payment.test.mjs`.

**Interfaces:** `PATCH /api/orders/:id/payment` menerima `{paymentBillStatus:'LUNAS', paymentMethod:'CASH'|'TRANSFER', expectedTotal:number}`; sukses mengembalikan `OrderDto` termasuk `paidAt`. `GET /api/orders/:id` dipakai untuk memeriksa hasil. Pembukaan ulang pembayaran tidak disediakan UI baru; jangan menambahkan jalan koreksi diam-diam.

- [ ] Buat uji API `node --test tests/local/payment.test.mjs`: perubahan total menjadikan pembayaran `409` dan `BELUM_BAYAR`; pengulangan metode dan total yang sama mengembalikan `200` dengan `paidAt` awal; metode berbeda setelah lunas mendapat `409` tanpa perubahan metode/waktu. Gunakan order uji milik tes, jangan meja yang terisi.
- [ ] Jalankan tes sebelum edit dan pastikan skenario tersebut gagal karena kontrak lama belum melindunginya.
- [ ] Kunci meja lalu baris pesanan di transaksi, baca ulang status, ID pesanan aktif dan total sebelum menulis. Selaraskan urutan lock dengan mutasi pesanan yang turut menyentuh meja; hindari menghitung status dari snapshot sebelum lock. Saat replay yang cocok, kembalikan hasil lama tanpa notifikasi ulang. Pesanan historis tetap bisa dibaca, tapi tidak boleh dibayar ulang. Pasangkan backend dan klien baru di lingkungan uji; dokumentasikan bahwa klien lama belum mengirim `expectedTotal`.
- [ ] Bangun dengan `npm.cmd run build`, mulai ulang backend lokal, jalankan tes lagi. Tambahkan skenario dua PATCH serentak dan pengambilan `GET` setelah respons dibuang. Simpan commit lokal hanya untuk tahap ini.

### Task 2: Satu dialog dengan pemeriksaan hasil

**Files:** `composeApp/src/commonMain/kotlin/com/cafe3rasa/kasir/` → `data/ApiModels.kt`, `state/CashierDashboardState.kt`, `ui/CashierDashboardScreen.kt`, `ui/components/PaymentSection.kt`; tambah `ui/components/RecordPaymentDialog.kt` dan tes state di `composeApp/src/commonTest`.

**Interfaces:** `PaymentDraft(orderId:String, tableNumber:String, orderNumber:String, expectedTotal:Long, method:PaymentMethod? = null)`; aksi `openPayment()`, `selectPaymentMethod(method)`, `cancelPayment()`, `recordPayment()`, `checkPayment()`. Pisahkan state `Editing`, `Saving`, `Uncertain`, dan hasil terkonfirmasi; hanya `recordPayment()` melakukan PATCH, hanya `checkPayment()` melakukan GET ke ID asal.

- [ ] Tulis uji state: pilih Transfer lalu batal menghasilkan nol PATCH; klik dua kali menghasilkan satu PATCH; pindah meja tidak membawa metode; sesudah timeout, tombol periksa membaca ID asal meskipun meja berganti. Simulasikan PATCH sukses lalu refresh gagal, pastikan status tetap **Lunas**.
- [ ] Hubungkan dialog yang sama dari seluruh layout dashboard. Tampilkan nomor meja/pesanan, total, metode, **Batal**, dan **Catat pembayaran**. Aksi simpan aktif hanya setelah metode dipilih. Jangan beri default Tunai. Tampilkan “Pembayaran tercatat. Dashboard belum diperbarui.” saat PATCH sukses tapi refresh gagal; “Pembayaran belum bisa dipastikan” dan **Periksa pembayaran** saat hasil PATCH tidak diketahui. Jika server menolak total lama atau GET menunjukkan belum bayar, tampilkan hasil terbaru untuk ditinjau ulang; jangan otomatis ulang PATCH. Tombol **Kosongkan meja** tetap terpisah.
- [ ] Jalankan `gradlew.bat :composeApp:desktopTest`, lalu uji alur dialog dengan desktop dan Android lokal. Termasuk pindah meja setelah putus koneksi, pembayaran sebelum penyajian, dan metode yang sudah tercatat oleh kasir lain. Commit lokal.

## Tahap 2 — Kiriman dapur (setelah kontrak pembayaran stabil)

### Task 3: Simpan item dan konfirmasi per kiriman

**Files:** `backend/prisma/schema.prisma`, `backend/init.sql`, `backend/src/controllers/order.controller.ts`, `backend/src/utils/orderHelpers.ts`, controller yang menyajikan `GET /api/tables`; tambah `backend/tests/local/order-submissions.test.mjs` dan SQL penambahan kolom yang aman untuk DB lokal yang sudah terisi.

**Interfaces:** perluas `OrderSubmission` dengan `createdAt`, `confirmedAt?`, `isAddOn?`, dan relasi ke `OrderItem` lewat `submissionId?`. Respons kasir `OrderDto.submissions` memuat `{id, createdAt, confirmedAt, isAddOn, items}`. `PATCH /api/orders/:id/confirm` menerima `{submissionIds:string[]}` untuk batch yang ditinjau; alur lama tanpa metadata menggunakan konfirmasi pesanan biasa. DTO publik web tidak memuat metadata kasir.

- [ ] Tulis tes: pesan nasi lalu dua minuman dengan catatan berbeda; masing-masing batch harus bisa diambil kembali dengan item dan catatannya. Konfirmasi batch minuman pertama setelah batch kedua tiba: batch kedua tetap menunggu, total mencakup keduanya, dan replay kiriman web tidak menambah baris. Untuk pesanan lama, `submissions` tidak berisi batch rekaan.
- [ ] Terapkan skema aditif dan tautkan item ke `OrderSubmission` dalam transaksi yang sama dengan pencatatan order web. Saat baca data lama yang tipenya tidak dapat ditentukan, abaikan metadata kosong. Konfirmasi hanya ID milik pesanan itu; jika masih ada batch menunggu, pertahankan status antrean. Tolak konfirmasi tanpa ID pada pesanan yang punya batch menunggu agar klien lama tidak mengonfirmasi semua tanpa melihatnya. Pertahankan satu total tagihan.
- [ ] Jalankan Prisma generate dan sinkronisasi skema pada `cafe_visit_lab`, build backend, lalu `node --test tests/local/order-submissions.test.mjs` dan tes pembayaran. Commit lokal.

### Task 4: Rincian kerja dapur dalam Compose

**Files:** `composeApp/src/commonMain/kotlin/com/cafe3rasa/kasir/` → `data/ApiModels.kt`, `state/CashierDashboardState.kt`, `ui/components/OrderDetailSection.kt`.

**Interfaces:** `OrderSubmissionDto` mengikuti Task 3; `confirmNewOrder(tableNumber:String, submissionIds:List<String>)` menerima daftar dari tampilan yang ditinjau, bukan dari refresh berikutnya.

- [ ] Pisahkan **Kiriman untuk dapur** dari **Tagihan lengkap**. Baris batch menampilkan jenis, jumlah, nama dan catatan. Jika batch baru masuk ketika rincian sedang ditinjau, jangan perluas ID konfirmasi secara otomatis; tawarkan melihat kiriman baru. Pesanan lama masih bisa dikonfirmasi dari rincian tagihan biasa.
- [ ] Uji desktop tanpa Socket.IO: buka ulang dashboard dan verifikasi batch, catatan dan hasil konfirmasi hanya untuk batch yang dipilih. Pastikan pesanan lama masih terbaca. Commit lokal.

## Tahap 3 — Antrean dan UX dashboard

### Task 5: Antrean Perlu tindakan di semua layout

**Files:** `composeApp/src/commonMain/kotlin/com/cafe3rasa/kasir/` → `state/CashierDashboardState.kt`, `ui/CashierDashboardScreen.kt`; tambah `ui/components/CashierActionQueue.kt` dan tes pengurutan di `composeApp/src/commonTest`.

**Interfaces:** `CashierAction(id:String, tableNumber:String, kind:CashierActionKind, waitingSince:Instant)`; `kind` bernilai `FIRST_ORDER`, `ADD_ON`, `HELP`, atau `BILL`. ID harus merujuk ke batch, pesanan lama, atau permintaan yang ditampilkan, bukan sekadar nomor meja. Pilih baris dengan `openCashierAction(action)`; ini hanya navigasi.

- [ ] Tulis tes pengurutan: gunakan waktu dari server, paling lama dahulu dengan ID sebagai pemecah seri. Permintaan bantuan tanpa pesanan muncul; permintaan selesai dan batch terkonfirmasi tidak muncul; ID yang sudah hilang setelah refresh tidak membuka aksi untuk tamu berikutnya.
- [ ] Letakkan **Perlu tindakan** sebelum peta pada HP dan di sisi detail jika ruang desktop cukup. Setiap entri menampilkan meja, alasan, dan lama tunggu. Saat kosong tampilkan **Tidak ada yang menunggu**. Buka detail yang tepat tanpa melakukan konfirmasi, pembayaran, atau aksi selesai. Tampilkan indikator data terakhir bila refresh gagal; pertahankan data yang sudah dimuat sampai server mengirim hasil baru.
- [ ] Jalankan tes backend dan `gradlew.bat :composeApp:desktopTest`. Verifikasi HP/emulator dengan teks panjang dan desktop dengan keyboard. Ulangi alur QR → kasir → dapur → tagihan → bayar → kosongkan meja, termasuk tanpa Socket.IO. Laporkan bagian yang benar-benar diuji pada tiap platform. Commit lokal; tidak ada push/merge/deploy.
