# Pemeriksaan PWA pada perangkat asli

Pemeriksaan PWA ini dilakukan manual pada perangkat fisik. GitHub Actions tidak menjalankan tes browser PWA dan tidak membuktikan dialog pemasangan, penyimpanan Home Screen, atau siklus hidup aplikasi pada Android maupun iPhone.

## Catatan setiap sesi

Isi satu lembar untuk setiap perangkat. Gunakan staging HTTPS dengan data demo, bukan akun peserta nyata.

| Catatan | Nilai |
| --- | --- |
| Tanggal dan zona waktu |  |
| Perangkat dan model |  |
| Versi OS |  |
| Browser dan versi |  |
| SHA kandidat (`/release.json`) |  |
| Profil | Bersih / PWA terpasang sebelumnya |
| Hasil keseluruhan | Lulus / Gagal / Belum diuji di perangkat |

Catat hasil tiap langkah sebagai `Lulus`, `Gagal`, atau `Belum diuji di perangkat`. Sertakan langkah, waktu, dan pesan error yang sudah disamarkan bila gagal. Hindari tangkapan layar yang memuat nomor telepon, cookie, kredensial, atau foto pengguna.

## Android — Chrome

1. Hapus instalasi VECTOR sebelumnya atau siapkan profil Chrome baru. Buka halaman masuk staging melalui HTTPS dan verifikasi SHA cocok dengan kandidat.
2. Masuk sebagai akun demo Petani, buka Radar, lalu pilih **Pasang VECTOR** atau gunakan menu Chrome **Install app**. Selesaikan dialog pemasangan.
3. Tutup tab browser. Buka VECTOR dari ikon layar utama. Pastikan aplikasi tampil tanpa bilah alamat browser dan ajakan instalasi tidak tampil lagi.
4. Buka Radar dan pilih **Siapkan offline**. Pastikan unduhan peta Karawang selesai. Buka panduan edukasi bergambar dan pilih **Simpan untuk offline**; tunggu konfirmasi bahwa salinan tersimpan.
5. Aktifkan mode pesawat, tutup aplikasi dari pemilih aplikasi, lalu buka kembali lewat ikon. Buka Radar dan petanya. Buka daftar panduan tersimpan dan pastikan teks serta gambar dapat dibaca.
6. Buat satu laporan dengan foto. Pastikan laporan muncul di antrean perangkat sebagai menunggu sinkronisasi. Tutup dan buka lagi aplikasi saat masih offline; pastikan draf dan foto tetap ada.
7. Matikan mode pesawat, buka aplikasi, dan tunggu sinkronisasi. Pastikan laporan muncul sekali di riwayat dan antrean selesai. Periksa laporan melalui akun demo PPL/Admin.
8. Saat ada rilis kandidat baru, biarkan PWA terpasang. Buka aplikasi dengan jaringan aktif, tunggu service worker diperbarui, lalu ulangi langkah offline dan antrean. Pastikan data lokal yang belum terkirim tetap ada.

## iPhone — Safari

1. Gunakan profil Safari bersih atau hapus aplikasi Home Screen sebelumnya. Buka staging HTTPS di Safari dan cocokkan SHA kandidat.
2. Masuk sebagai akun demo Petani, buka Radar, pilih **Pasang VECTOR**, lalu ikuti petunjuk **Tambahkan ke Layar Utama** dari menu Bagikan.
3. Tutup Safari. Buka VECTOR dari ikon layar utama. Pastikan aplikasi berjalan sebagai aplikasi mandiri dan ajakan pemasangan tidak tampil.
4. Dari aplikasi yang terpasang, buka Radar dan pilih **Siapkan offline**. Tunggu paket peta selesai diunduh. Simpan panduan bergambar untuk dibaca offline.
5. Aktifkan mode pesawat, tutup aplikasi dari pemilih aplikasi, lalu buka kembali lewat ikon. Pastikan Radar, peta, teks panduan, dan gambar panduan tersedia.
6. Buat satu laporan dengan foto. Pastikan draf dan foto berada di antrean perangkat. Tutup dan buka kembali aplikasi dalam mode pesawat untuk memastikan draf tetap tersimpan.
7. Matikan mode pesawat, buka aplikasi, dan tunggu sinkronisasi. Pastikan laporan muncul sekali di riwayat dan antrean selesai. Verifikasi hasil dengan akun demo PPL/Admin.
8. Dengan PWA tetap terpasang, buka kembali aplikasi setelah SHA kandidat berubah. Tunggu pembaruan service worker, lalu pastikan peta, panduan tersimpan, dan antrean lama tetap dapat digunakan.

## Alur akun PPL

Lakukan pada masing-masing platform dengan profil bersih bila memungkinkan:

1. Masuk sebagai PPL dan buka **Survei lapangan**.
2. Pilih **Siapkan survei offline**. Pastikan daftar survei, peta Karawang, dan lokasi petak peserta yang diundang selesai disimpan.
3. Aktifkan mode pesawat, tutup dan buka aplikasi dari ikon, lalu buka survei. Pastikan nama lokasi dan koordinat petak tampil serta peta dapat dibuka.
4. Kembali online, keluar, lalu masuk sebagai Petani. Matikan jaringan dan buka kembali salinan survei PPL. Salinan pribadi PPL harus tersembunyi.

## Hasil perangkat pada rilis

Catat hasil Android dan iPhone secara terpisah. Jika perangkat tidak tersedia, gunakan status **Belum diuji di perangkat** dan jangan menyatakan pemeriksaan fisik sudah lulus. Simpan catatan bersama ringkasan artefak workflow kandidat; hasil manual tidak mengubah status job CI.
