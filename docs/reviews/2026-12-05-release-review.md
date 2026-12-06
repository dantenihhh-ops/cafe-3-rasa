# Cafe 3 Rasa — Paket Review Team

Tanggal: 2026-12-05
Branch: `feat/web-alur-meja-bantuan`
Status: **siap direview di branch, belum disetujui untuk merge ke `main`**

## Tujuan review

Menilai perubahan aplikasi yang sudah dipisah menjadi commit logis sebelum
dipush atau di-merge ke `main`. Paket ini sengaja memisahkan perubahan
perilaku aplikasi dari import katalog 108 menu.

## Pembagian commit

| Area | Isi | Keputusan review |
|---|---|---|
| Backend | validasi sesi akun aktif, update kategori, deduplikasi tambahan item, regression test | Review kode dan test API |
| Kasir/admin | kontrol akun aktif/nonaktif, model menu/kategori, UI admin/kasir, dialog pembayaran, back handler platform | Review UX dan build aplikasi |
| Web pelanggan | alur meja, retry validasi, keranjang, bantuan, status pesanan, aksesibilitas, API origin preview | Review UX mobile dan alur ordering |
| Katalog | 108 item PDF, 108 PNG, importer idempoten lokal | **Persetujuan metadata dan rencana deployment wajib terpisah** |

## Bukti verifikasi lokal

- Backend local tests: **3/3 lulus**.
- `desktopTest`: **lulus**.
- `:composeApp:assembleDebug`: **lulus**.
- Syntax check `tigarasa-web/js/app.js`: **lulus**.
- Syntax check `tigarasa-web/js/api.js`: **lulus**.
- Preview dengan `?meja=98`: **114 kartu menu, 114 gambar, tombol tambah dan keranjang lulus**.
- API `GET /api/tables/98/visit`: **200** pada lab lokal.
- API katalog: **114 item** pada lab lokal.

## Checklist persetujuan team

### Perubahan aplikasi

- [ ] Backend: perubahan auth tidak memutus sesi admin/kasir yang valid.
- [ ] Backend: tambahan item kasir tidak mengubah batch QR pelanggan yang sudah dikonfirmasi.
- [ ] Backend: pembayaran tetap idempoten dan total diverifikasi server.
- [ ] Kasir/admin: akun nonaktif ditolak login dan sesi lama ditolak.
- [ ] Kasir/admin: dialog pembayaran dan layout compact sudah diuji pada target perangkat.
- [ ] Web: pelanggan dengan QR valid dapat menambah menu, mengirim pesanan, melihat status, dan mengirim bantuan.
- [ ] Web: rating pelanggan sudah diverifikasi sampai tampil di laporan admin.
- [ ] Web: koneksi putus dan pemulihan katalog kasir sudah diuji.
- [ ] QA: scan QR menggunakan kamera HP fisik sudah diuji.

### Katalog 108 menu

- [ ] Nama item dibandingkan terhadap `D:\Downloads\MENU UPDATE AGUST 2026.pdf`.
- [ ] Kategori dan harga disetujui pemilik menu.
- [ ] Status kualitas setiap foto ditinjau; item `Perlu pembanding` atau
      `Perlu sumber/pengganti` tidak dianggap final hanya karena file PNG tersedia.
- [ ] Keputusan varian `Udang Mayonaise`: Small Rp80.000 dan Large Rp131.000.
- [ ] Diputuskan apakah katalog masuk production sekarang atau tetap di lab.
- [ ] Ada backup database dan prosedur rollback sebelum import production.
- [ ] `MENU_IMAGE_SOURCE` production ditentukan; importer saat ini memakai sumber
      file lokal dan **tidak boleh dijalankan di production tanpa adaptasi**.

## Risiko yang masih terbuka

1. Import katalog saat ini sudah dijalankan pada database lab, bukan production.
2. `Udang Mayonaise Large` belum dimodelkan sebagai varian/order item terpisah.
3. Sebagian foto masih berstatus perlu pembanding atau pengganti dari manifest.
4. QR fisik membutuhkan perangkat HP yang terhubung; tes browser tidak menggantikannya.
5. Preview statis port `5012` membutuhkan backend port `5010`; untuk deployment,
   gunakan konfigurasi origin yang sesuai environment.

## Keputusan merge

Merge ke `main` hanya setelah checklist aplikasi disetujui dan keputusan katalog
ditandatangani oleh team/pemilik menu. Dokumen ini **bukan** bukti approval dan
tidak mengubah database production.
