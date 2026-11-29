<!-- BEGIN my-skill-gweh -->
<!-- my-skill-gweh-sha256:2a68315ac720e91a65931640484ddb069972b519e9c3d0c2569fcb51cfe78888 -->
# routes

Gunakan helper rute proyek dan jaga perilaku URL pada boundary pemiliknya.

## Pemetaan route

- Cari definisi route, middleware, nama route, dan pemanggil sebelum mengubah URL atau method.

- Pertahankan route name/constant yang sudah menjadi sumber link dan redirect; jangan membuat string path duplikat.

- Tempatkan endpoint baru mengikuti pengelompokan dan middleware route yang berdekatan.

- Pisahkan autentikasi, authorization resource, dan validasi input; ketiganya melindungi boundary yang berbeda.


## URL dan integrasi

- Gunakan URL generator atau helper yang telah dipakai proyek untuk link internal.

- Untuk route API, pertahankan versi, format respons, status code, dan validasi agar client tetap kompatibel.

- Perubahan route publik memerlukan tes akses dan dokumentasi kontrak yang sesuai.


## Penerapan pada stack yang terdeteksi

- Pertahankan struktur App Router dan file privat sesuai pola route yang ada.

## Route VECTOR

- Header halaman edukasi dan baca panduan memakai tombol akun yang sama dengan landing: **Masuk** untuk pengunjung dan **Dashboard** menuju halaman sesuai role untuk sesi aktif.
- `/` adalah landing page publik. Navbar menampilkan **Masuk** untuk pengunjung dan **Dashboard** untuk sesi aktif, menuju `/radar` (Petani), `/ppl` (PPL), atau `/admin` (Admin), termasuk menu mobile. Sesi diperiksa kembali saat halaman kembali aktif. Navigasi antarbagian memakai smooth scroll dengan jarak aman dari navbar; penanda aktif menggunakan warna teks tanpa garis bawah. Preferensi reduced motion tetap dihormati. `/edukasi` dan `/edukasi/[slug]` menyajikan artikel yang sudah terbit. `/masuk` tersedia tanpa sesi; akun dengan sesi valid diarahkan ke dashboard sesuai rolenya, kecuali mode `link` untuk menghubungkan WhatsApp.
- Radar Petani hanya dapat dibuka oleh role `farmer`. Navigasi berisi Radar wilayah (`/radar`), Laporan saya (`/radar/reports`), Petak pantauan (`/radar/plots`), dan Peringatan (`/radar/alerts`), dengan pintasan Buat laporan di sidebar desktop dan halaman Radar. Notifikasi ringkas tetap tersedia melalui lonceng; status dibaca disinkronkan dengan halaman Peringatan. Halaman Peringatan memfilter dan memaginasi maksimal 100 kabar terbaru yang dikembalikan API, serta menyediakan tautan ke Radar dan Laporan saya. Filter `read=unread` dan `page` disimpan di URL. Formulir laporan baru dan petak baru dibuka sebagai dialog. Tautan `/radar/reports?plot=<id>#buat-laporan` mengambil titik awal dari daftar petak milik akun aktif; titik dapat diubah dan bukan hubungan laporan-petak baru di database. Laporan yang belum terkirim tampil langsung di halaman Laporan saya, terpisah dari laporan yang sudah diterima server; dialog antrean tetap tersedia untuk pengelolaan teknis. Tahapan laporan tidak menyamakan penyimpanan lokal dengan penerimaan server atau verifikasi PPL. Perbaikan laporan antrean tersedia di `/radar/reports/[id]/edit` dan hanya membaca antrean milik akun aktif di perangkat. Endpoint petak, peringatan, langganan notifikasi, serta laporan milik Petani hanya menerima role `farmer`.
- PPL hanya untuk peran `officer` dan tidak dapat membuka dashboard Petani. Beranda `/ppl` menampilkan jumlah dan tiga laporan terbaru yang menunggu verifikasi, peta Karawang dengan fokus klaster, cuaca, tren temuan terverifikasi empat minggu, dan pintasan aksi lapangan. Buka antrean lengkap di `/ppl/reports`, tindak lanjut dan siaran di `/ppl/follow-ups`, serta alokasi di `/ppl/aid-allocations`. Peta radar PPL memakai agregat bersama; antrean laporan tersedia melalui `GET /api/reports?scope=ppl`. Respons menyertakan `totalReports` sesuai filter ketika hitungan tersedia. Form siaran dan tindak lanjut dibuka sebagai dialog melalui query `dialog=broadcast` atau `dialog=follow-up`; form alokasi baru dibuka melalui `dialog=create`. Detail alokasi ada di `/ppl/aid-allocations/[id]`; koreksi alokasi, pencatatan penyaluran, koreksi penyaluran, dan pembatalannya dibuka sebagai dialog melalui `dialog=allocation-edit`, `dialog=delivery-create`, `dialog=delivery-edit`, dan `dialog=delivery-cancel`. Aksi pada baris penyaluran juga memakai query `deliveryId`.
- Admin hanya untuk peran `admin`. Beranda `/admin` menampilkan kesehatan proses, tren laporan masuk empat minggu, beban verifikasi, antrean push, serta lima aktivitas terbaru selain kunjungan halaman, dengan tautan ke `/admin/accounts`, `/admin/education`, dan log worker di `/admin/logs?kind=system&category=worker`. Aksi kelola akses akun, buat artikel, dan sunting artikel dibuka sebagai dialog dari daftar. Parameter `manage`, `create`, dan `edit` dapat membuka dialog yang sama melalui tautan langsung.
- Query string memuat preferensi tampilan data seperti filter, pencarian, pagination, dan dialog yang sedang dibuka. Tujuan setelah masuk hanya menerima rute internal dashboard yang dikenali.
- Filter, pagination, dan dialog daftar disimpan di query URL agar dapat dibagikan, dipulihkan setelah reload, dan dinavigasi dengan Back/Forward. Nomor halaman dimulai dari `0`; nilai awal `0` dihilangkan dari URL. Query yang digunakan: `/radar` memakai `crop`, `finding`, `clustersPage`, dan `findingsPage`; `/radar/reports` memakai `status`, `crop`, `finding`, `page`, dan `queuePage`; `/radar/plots` memakai `page`; antrean `/ppl/reports` memakai `status`, `crop`, `finding`, dan `page`; `/ppl/follow-ups` memakai `dialog`, `page`, dan `historyPage`; `/ppl/aid-allocations` memakai `dialog` dan `page`; detail alokasi memakai `dialog`, `deliveryId`, `page`, dan `historyPage`; riwayat laporan PPL memakai `page` dan `historyPage` secara terpisah; `/admin/accounts` memakai `q`, `role`, `state`, dan `page`; `/admin/logs` memakai `q`, `kind`, `category`, `from`, `to`, dan `page`; `/admin/education` memakai `status` dan `page`; `/edukasi` memakai `q`, `category`, dan `page`. Tanggal log menggunakan format `YYYY-MM-DD` dan ditafsirkan sebagai hari kalender WIB.
- `POST /api/ai/predict` memerlukan sesi Petani dan multipart field `file` berisi satu JPEG, PNG, atau WebP maksimal 1,5 MB. Respons mencakup komoditas, condition teratas, hingga tiga kandidat, confidence, hash versi model, dan bukti bertanda tangan untuk mengaitkan saran dengan pemilik serta foto. Endpoint ini menjalankan ONNX di server Node dan tidak tersedia saat perangkat offline.
- `POST /api/reports` tetap menerima multipart `report` dan `photo`; field `aiProof` opsional mengizinkan server menyimpan saran model terverifikasi sebagai `aiPrediction` terpisah. `crop` adalah pilihan komoditas laporan; `finding` tetap dugaan petani. `GET /api/reports` menerima filter `crop`, `finding`, `status`, dan `page`; respons laporan memuat `crop` serta `aiPrediction` (null jika tidak ada prediksi yang terverifikasi).
- PATCH verifikasi laporan menerima `crop` dan `finding` yang ditetapkan PPL. Riwayat verifikasi juga mengembalikan komoditas yang tercatat pada setiap revisi.
- `/api/education` dan `/api/education/[slug]` hanya mengembalikan artikel terbit, dengan `thumbnailSrc` bernilai URL lokal atau `null`. Media publik harus dirujuk oleh artikel terbit melalui thumbnail atau isi panduan. Media lain memerlukan sesi Admin.
- Endpoint simpan Admin `POST /api/admin/education` dan `PATCH /api/admin/education/[id]` menerima JSON seperti sebelumnya. Untuk gambar baru, kirim multipart berisi JSON di field `article` dan file di field `image:<referensi>`. Gunakan referensi `pending-image:<UUID>` pada `thumbnailSrc` atau atribut `src` gambar isi panduan. Respons simpan mengembalikan URL thumbnail dan pemetaan `imageSources` dari referensi sementara ke URL media. Pada PATCH JSON, melewatkan `thumbnailSrc` mempertahankan thumbnail dan mengirim `null` menghapusnya.
- Endpoint `/api/admin/*` memeriksa sesi Admin di handler API. Pengelolaan akun hanya dapat menetapkan peran `farmer` atau `officer`; UI tidak dapat membuat Admin.
- `/api/admin/search?q=...` mengembalikan maksimal lima akun, artikel edukasi, dan log yang cocok untuk dialog pencarian Admin.
- `/api/search?q=...` memerlukan sesi dan membatasi hasil berdasarkan peran: petani hanya mencari laporan, petak, serta edukasi terbit; PPL mencari antrean laporan, tindak lanjut, alokasi bantuan, dan edukasi terbit. Admin menggunakan endpoint pencarian Admin yang memeriksa perannya.
- `/profil` tersedia untuk akun yang masuk dari seluruh role. `/api/profile` hanya mengembalikan kontak akun sendiri dan menerima perubahan nama; `/api/profile/avatar` hanya mengakses avatar milik sesi aktif. Email dan WhatsApp tetap baca-saja hingga tersedia alur verifikasi kontak yang sesuai.
- `/api/auth/change-password` memakai validasi Better Auth, meminta kata sandi saat ini, dan dapat mengakhiri sesi akun di perangkat lain.
- Perubahan route harus memperbarui suite kontrak pemilik alurnya: akses umum dan peran di `tests/integration/access-privacy.test.ts`, autentikasi WhatsApp di `tests/integration/whatsapp-auth.test.ts`, profil di `tests/integration/profile.test.ts`, serta administrasi dan edukasi di `tests/integration/admin-education-logs.test.ts`. Perubahan navigasi yang terlihat pengguna juga perlu dicakup oleh suite terkait di `tests/e2e/`.


- Sidebar Petani dapat diperkecil menjadi ikon lewat tombol di kiri pencarian. Preferensi tersimpan di perangkat dan dipulihkan saat berpindah halaman atau reload. Buka/tutup berlangsung langsung tanpa animasi; navigasi bawah tetap tersedia di mobile.
- Laporan saya menampilkan alur laporan, card antrean perangkat, dan card laporan yang diterima server. Thumbnail antrean memakai Blob foto asli di perangkat dengan object URL yang dibersihkan saat dilepas; thumbnail laporan terkirim memakai endpoint foto privat yang sudah tersedia. Foto yang gagal dimuat mendapat placeholder berlabel, tanpa menggantinya dengan foto stok. Status, jumlah antrean, filter, pagination, serta dialog detail tetap berasal dari state dan API yang sama. Halaman Perbaiki memakai pratinjau foto, detail pengamatan, dan peta pemilih lokasi yang sama dengan form laporan; penyimpanan koreksi tetap melalui mekanisme antrean lokal yang ada sebelum kembali ke daftar laporan.

- Radar wilayah memakai card ringkasan, peta interaktif, cuaca, tren, dan kesiapan perangkat, dengan rincian kecamatan yang dapat dibuka melalui tombol accordion. Lebar card peta dibatasi mengikuti cakupan peta dasar lokal; area kanvas di luar cakupan barat dipotong secara visual, dengan tinggi dan proyeksi Maps tetap. Pada desktop, ruang yang tersedia diberikan kepada ringkasan. Legenda berada di kanan bawah peta. Zoom-out dibatasi pada tampilan seluruh kecamatan, dihitung kembali ketika ukuran peta berubah; pengguna tetap dapat memperbesar peta. Pergeseran ke empat arah dibatasi pada cakupan tile dari metadata sumber peta yang sudah dimuat. Batas kamera memperhitungkan area card yang terlihat, tingkat zoom sumber, perubahan ukuran layar, dan orientasi kamera agar area di luar cakupan tidak terlihat. Batas ini khusus Radar wilayah, tanpa mengubah peta pemilih lokasi maupun dasbor PPL. Filter, sumber data, validasi usia cuaca, dan mekanisme offline tetap memakai implementasi yang sama.

[Konteks proyek](../project/context.md)
<!-- END my-skill-gweh -->
