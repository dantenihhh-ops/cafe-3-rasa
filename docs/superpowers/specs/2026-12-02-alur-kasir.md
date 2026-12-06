# Alur kasir: pembayaran, pesanan tambahan, dan antrean meja

Untuk kasir Cafe 3 Rasa di Android dan desktop. Satu meja tetap satu tagihan; uang diterima langsung oleh staf. Tidak ada gateway atau perubahan alur pelanggan. Pengerjaan dan pengujian hanya terhadap stack lokal port 5010.

## Pembayaran

Semua pintu masuk pembayaran membuka ringkasan yang sama: nomor meja, nomor pesanan, total, pilihan Tunai atau Transfer, Batal, dan Catat pembayaran. Metode awal kosong. Memilih, menutup, berpindah meja, atau membatalkan ringkasan tidak menulis ke server. Pilihan tidak terbawa ke pesanan lain. Tombol catat baru aktif setelah metode dipilih. Selama proses berlangsung cegah tap kedua. Lunas bukan toggle; mengosongkan meja merupakan tindakan terpisah.

Permintaan pencatatan mengikat ID pesanan dan total yang ditinjau. Server memeriksa kembali tagihan di dalam transaksi sebelum mencatat; jika ada tambahan atau perubahan jumlah, kasir harus meninjau ulang. Pengulangan untuk pembayaran yang sama tidak mengubah waktu lunas, metode, atau memancarkan notifikasi kedua. Jika kasir lain sudah mencatat dengan metode berbeda, tampilkan hasil tersimpan tanpa menimpanya.

Setelah server mengakui pembayaran, langsung tampilkan hasil itu. Jika pemuatan daftar meja kemudian gagal, tampilkan “Pembayaran tercatat. Dashboard belum diperbarui.” Jika balasan transaksi hilang, tampilkan “Pembayaran belum bisa dipastikan” dengan tombol **Periksa pembayaran**. Tombol hanya membaca pesanan semula, bukan pesanan terbaru di nomor meja tersebut. Lunas hanya ditampilkan berdasarkan hasil server. Jika belum tercatat, minta kasir meninjau ulang sebelum mencoba lagi. Setelah aplikasi dibuka kembali, baca data server sebelum menawarkan pencatatan baru.

## Pesanan baru dan tambahan

Pisahkan kiriman pelanggan yang perlu disiapkan dari rincian semua item pada tagihan. Simpan hubungan antara kiriman dan baris menu di server, termasuk urutan/waktu kirim serta status konfirmasi. Jangan menentukan item baru dengan membandingkan nama menu, waktu di HP, atau hanya dari notifikasi Socket.IO. Dua kiriman berurutan sebelum dikonfirmasi tetap dapat dibedakan. Kiriman ulang dari web dengan identitas sama tidak menambah pekerjaan dapur.

Detail memperlihatkan “Pesanan pertama” atau “Tambahan”, jumlah, nama menu dan catatan pada baris terkait; tagihan lengkap tetap tersedia. Konfirmasi berlaku untuk kiriman yang ditinjau: kiriman yang datang saat panel sedang terbuka tidak ikut dianggap telah dibaca. Untuk pesanan lama tanpa riwayat kiriman yang dapat dipastikan, tampilkan rincian tagihan dan status pesanan yang ada, jangan mereka-reka item tambahan.

## Dashboard dan interaksi

Letakkan **Perlu tindakan** di atas peta meja. Satu baris berisi nomor meja, alasan (pesanan pertama, tambahan, bantuan, atau minta tagihan), waktu tunggu sejak peristiwa itu, dan aksi untuk membuka detail yang tepat. Urutkan yang paling lama menunggu lebih dahulu. Buka detail tidak melakukan konfirmasi, pembayaran, atau menyelesaikan bantuan. Bila kosong, tampilkan “Tidak ada yang menunggu”. Perbarui dari server saat tersambung kembali.

HP: antrean ringkas satu kolom, detail meja dan satu aksi utama yang mudah disentuh. Desktop: antrean dan detail dapat berdampingan. Gunakan identitas visual aplikasi yang sudah ada, label tindakan dalam bahasa Indonesia, target sentuh minimal 48 dp, fokus keyboard terlihat, dan keterangan teks untuk setiap status; jangan mengandalkan warna saja. Pesan hasil tak pasti ditempatkan dekat aksi, bukan hanya notifikasi sesaat.

## Kriteria penerimaan lokal

- Pilih Transfer lalu batal: tidak ada penulisan dan tagihan tetap belum bayar. Pindah meja: pilihan kosong kembali.
- Konfirmasi pembayaran, hilangkan balasan, lalu periksa: metode dan waktu lunas tetap sama, tidak ada pencatatan kedua. Uji terpisah ketika pembayaran berhasil tetapi refresh daftar gagal.
- Dua kasir membuka tagihan yang sama dan pelanggan menambah item sebelum pembayaran: tidak ada total lama yang dilunasi atau metode yang tertimpa.
- Pesanan nasi diikuti dua tambahan minuman (termasuk menu sama dengan catatan berbeda): dapur melihat jumlah dan catatan tiap kiriman, juga setelah aplikasi dibuka ulang tanpa event live. Tagihan tetap satu.
- Antrean mencakup bantuan sebelum pelanggan memesan; mengetuk Minta tagihan tidak otomatis menandai lunas. Setelah meja dikosongkan, aksi lama tidak berlaku untuk kunjungan baru.
- Periksa tata letak layar sempit, navigasi keyboard desktop, dan teks panjang. Bedakan hasil uji API dari hasil uji langsung aplikasi. Tidak ada push, merge, atau deploy.
