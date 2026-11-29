# VECTOR

VECTOR menerima laporan temuan cabai, jagung, dan padi di Karawang, termasuk saat perangkat kehilangan koneksi. Model ConvNeXt pada server memberi saran klasifikasi foto saat online; petani memilih sendiri dugaan laporan dan PPL memverifikasi temuan sebelum masuk radar.

Animasi loading radar 0–100% hanya ditampilkan ketika halaman direfresh. Kunjungan biasa, perpindahan setelah login, navigasi antarmenu, serta tombol kembali/maju browser tidak memutar ulang animasi ini.

## Pengembangan lokal dengan Bun dan Docker

Gunakan Bun sesuai `package.json` dan Node.js 24.11 atau lebih baru pada seri 24 untuk Prisma 7. Jalankan perintah berikut dari root repository.

1. Salin `.env.example` ke `.env`. Isi kata sandi PostgreSQL dan rahasia Better Auth dengan nilai acak. Samakan kata sandi pada `POSTGRES_PASSWORD` dan `DATABASE_URL`.
2. Salin `.env` ke `.env.local` dan ubah host database menjadi `127.0.0.1:5433`. Bun dan Next.js memakai nilai host itu saat berjalan di luar Docker.
3. Jalankan `bun install --frozen-lockfile` untuk memasang dependensi dan membuat Prisma Client.
4. Untuk pendaftaran dan pemulihan kata sandi lewat WhatsApp, isi `FONNTE_TOKEN` dengan token perangkat yang terhubung di Fonnte. Simpan di `.env.local` untuk Next.js di host atau `.env` untuk aplikasi di Docker. Lihat [cara mendapatkan token perangkat](https://docs.fonnte.com/token-api-key/).
5. Jalankan `bun run dev:all`. Perintah ini menyalakan PostGIS melalui Docker, menerapkan migrasi Prisma, lalu menjalankan Next.js dengan hot reload dan worker dalam satu terminal.
6. Buka `http://localhost:3000/masuk`. Daftar sebagai petani dengan nomor WhatsApp dan kode yang diterima. Untuk mengaktifkan akses PPL, jalankan `bun --env-file=.env.local run officer:grant +6281234567890` dengan nomor yang sudah terverifikasi, lalu masuk kembali.

Jika versi sistem di Windows berbeda dari versi proyek, gunakan perintah berikut dari folder `vector-web`.

```powershell
npm.cmd exec --yes --package=node@24.11.1 --package=bun@1.4.5 -- bun install --frozen-lockfile
npm.cmd exec --yes --package=node@24.11.1 --package=bun@1.4.5 -- bun run dev:all --hostname 127.0.0.1
```

Untuk mencoba web lokal tanpa konfigurasi Fonnte, jalankan `bun run db:seed` dari terminal lain setelah migrasi selesai, lalu masuk dengan akun petani demo di bagian **Data demo untuk presentasi**. Jika memakai versi Node dan Bun lewat npm, awali perintah tersebut dengan `npm.cmd exec --yes --package=node@24.11.1 --package=bun@1.4.5 --`.

### Saran AI tanaman

Model ConvNeXt-Tiny ONNX dan `label_maps.json` yang dipakai aplikasi dilacak langsung di [`models/plant-disease`](models/plant-disease). Next.js menjalankan inferensi dengan ONNX Runtime CPU, jadi checkout `vector-ai` dan API Python terpisah tidak diperlukan saat aplikasi berjalan. Path default ditetapkan lewat `PLANT_AI_MODEL_PATH` dan `PLANT_AI_LABEL_MAPS_PATH` di `.env.example`; Compose memakai salinan yang ikut dalam image.

Endpoint `POST /api/ai/predict` hanya menerima akun Petani dan foto maksimal 1,5 MB. Model mengklasifikasikan cabai, jagung, atau padi, lalu memakai condition head untuk tanaman teratas. Saran tidak mengubah formulir sampai petani memilih **Gunakan saran AI**. Nilai confidence belum dikalibrasi dan model belum memeriksa objek di luar kelas atau menolak foto buram.

Pilih foto pada **Laporan → Buat laporan** untuk memulai analisis. Saat offline atau layanan tidak tersedia, form manual tetap dapat digunakan. PPL menentukan hasil akhir yang terverifikasi.

Endpoint lama `POST /api/reports/analysis` dan konfigurasi `PLANT_AI_URL` tetap tersedia untuk klien yang masih memakai layanan FastAPI. Form laporan memakai endpoint ONNX lokal di atas.

### Format kode dan styling

Tailwind CSS v4 diproses melalui plugin `@tailwindcss/postcss` di `postcss.config.mjs`. Semua layout, komponen dashboard, halaman Admin, halaman publik, dan popup peta memakai utility class Tailwind melalui pemetaan di `lib/tailwind`; helper `tw` mengubah nama kelas komponen menjadi utility Tailwind saat runtime. Variabel tema dan reset form bersama berada di `app/globals.css`. Aturan CSS komponen tersisa hanya untuk HTML artikel dan DOM editor Tiptap yang dibuat dinamis. Stylesheet MapLibre tetap diimpor sebagai stylesheet vendor.

Jalankan `bun run format` untuk merapikan kode dan mengurutkan utility class, atau `bun run format:check` untuk memeriksa format tanpa mengubah file. Prettier dan plugin Tailwind hanya dependency development, jadi tidak menambah paket ke runtime aplikasi.

Jalankan `bun run push:setup` untuk mengisi konfigurasi Web Push di `.env.local`, lalu mulai ulang Next.js dan worker. Perintah ini mempertahankan pasangan kunci yang sudah ada.

Di mode development, PostGIS memakai kebijakan restart `no`: menyalakan Docker saja tidak otomatis menyalakan container database setelah laptop atau Docker dimatikan. `bun run dev:all` tetap menyalakannya saat diminta dan `Ctrl+C` menghentikan Next.js serta worker. Untuk menghentikan PostGIS sebelum selesai bekerja, jalankan `docker compose --env-file .env -p vektor-dev -f docker/compose.yaml -f docker/compose.dev.yaml stop db`. Data tetap tersimpan di volume Docker.

Uji reload offline dengan `bun run build` dan `bun run start`. Worker produksi menyimpan landing page dan aset dari build. Masuk lalu pilih **Siapkan offline** untuk menyimpan halaman radar dan peta pada perangkat. Ikon PWA membuka radar.

Untuk menjalankan seluruh aplikasi di Compose, gunakan `docker compose --env-file .env -f docker/compose.yaml up --build -d` dengan `.env` yang memakai host `db`. Compose menerapkan migrasi, mengisi akun dan konten demo, lalu menjalankan aplikasi dan worker. Seeder deployment mengatur ulang kata sandi [akun demo](#data-demo-untuk-presentasi) setiap deployment. Nonaktifkan layanan seeder dan hapus akun demo sebelum membuka instance dengan data privat kepada pengguna. Jalankan `docker compose --env-file .env -f docker/compose.yaml exec app bun run officer:grant +6281234567890` untuk mengaktifkan akses PPL pada nomor yang sudah terverifikasi.

### Akun dan WhatsApp

Pendaftaran dan **Lupa kata sandi** menggunakan kode enam digit yang dikirim lewat WhatsApp. Kode berlaku lima menit. Permintaan kode ke nomor yang sama dibatasi sekali per menit untuk tiap alur. Masuk dengan nomor WhatsApp dan kata sandi. Nomor Indonesia bisa ditulis dengan awalan `08`, `62`, atau `+62`.

Akun yang sudah memverifikasi email dapat masuk dengan email. Pilih **Hubungkan WhatsApp** pada radar atau dasbor PPL, lalu masukkan kode WhatsApp dan kata sandi saat ini. Nomor terverifikasi dapat dipakai untuk masuk dan memulihkan kata sandi. Perintah `officer:grant` juga masih menerima email akun lama yang sudah terverifikasi. Admin mengelola akun petani/PPL, artikel edukasi, ringkasan worker, dan log aktivitas di `/admin`.

### Migrasi Prisma

Schema berada di [prisma/schema.prisma](prisma/schema.prisma) dan histori SQL di [prisma/migrations](prisma/migrations). Prisma menangani akun dan operasi database aplikasi. Kueri spasial dan batas database tetap dikelola dengan SQL PostGIS.

Untuk database baru maupun database VECTOR yang sudah berjalan, jalankan `bun --env-file=.env.local run db:migrate` di host atau gunakan layanan `migrate` dari Compose. Perintah ini menandai migrasi lama yang sudah tercatat, menerapkan migrasi yang tersisa, lalu memuat batas 30 kecamatan. Gunakan perintah ini saat beralih ke Prisma agar data lama dan riwayat migrasi tetap dipertahankan.

Migrasi `008_education_thumbnails` menambahkan kolom thumbnail sambil mempertahankan artikel dan gambar yang sudah ada. `bun run dev` dan `bun run dev:all` memperbarui Prisma Client saat startup. Jika skema berubah saat server masih berjalan, terapkan migrasi yang diperlukan dan mulai ulang server agar proses memuat Prisma Client terbaru.

### Tampilan dashboard

Radar, PPL, Admin, dan Profil menggunakan navigasi bawah di ponsel. Di layar lebar, Radar menempatkan ringkasan pemantauan di samping peta Karawang, diikuti cuaca, tren temuan, dan kesiapan perangkat. Kesiapan perangkat menampilkan status peta offline dan antrean laporan lokal. Pilih kecamatan dari tabel klaster untuk memusatkan peta. Tabel yang panjang dapat digulir di dalam panel agar tinggi halaman tetap terkendali. Saat koneksi terputus, Radar menunjukkan cuplikan yang tersimpan serta status antrean perangkat. Base UI menangani dialog dan popover dengan fokus keyboard, dan Lucide menyediakan ikon.

### Data demo untuk presentasi

Setelah PostGIS lokal berjalan dan migrasi selesai, jalankan `bun run db:seed`. Seeder host hanya berjalan pada database pengembangan VECTOR. Seeder Compose memakai flag deployment eksplisit dan hanya membuat data demo pada host database `db` dalam jaringan Compose. Seeder dapat dijalankan ulang tanpa menambah duplikat laporan, artikel, akun, atau log demo.

Semua akun demo menggunakan kata sandi `password`. Masukkan identitas berikut pada halaman **Masuk**.

| Peran  | Identitas masuk     |
| ------ | ------------------- |
| Admin  | `admin@gmail.com`   |
| Petani | `gading@gmail.com`  |
| Petani | `dery@gmail.com`    |
| Petani | `rafli@gmail.com`   |
| PPL    | `petugas@gmail.com` |

Gading, PPL, dan Admin memiliki nomor WhatsApp demo yang ditandai terverifikasi. Dery dan Rafli dapat masuk menggunakan email.

Gambar sumber avatar berada di `public/demo-avatars`. Seeder memproses avatar melalui pipeline unggahan web, menyimpan avatar sebagai WebP privat di tabel avatar, dan menaruh salinan bernama ID akun serta `default.webp` di `uploads/avatars`. Compose memakai volume persisten `uploads` bersama untuk layanan seed dan app. Git hanya melacak sumber gambar di `public/demo-avatars`.

- Buka **Radar** untuk melihat dua klaster contoh, kondisi cuaca, dan tren empat minggu. Data laporan dan lokasi adalah ilustrasi presentasi.
- Masuk sebagai `gading@gmail.com` untuk membuka petak pantauan, laporan dan foto, serta kotak masuk dengan pesan yang sudah dibaca dan belum dibaca.
- Masuk sebagai `petugas@gmail.com`, lalu buka **Dasbor PPL** untuk meninjau antrean, riwayat koreksi verifikasi, tindak lanjut, dan bantuan dengan contoh alokasi penuh atau sebagian tersalurkan.
- Masuk sebagai `admin@gmail.com` untuk mengelola akun petani dan PPL, menerbitkan panduan di **Edukasi**, dan meninjau log. Pengunjung dapat membaca artikel terbit di `/edukasi` dan Admin dapat membuka draf.

### Edukasi, Admin, dan audit

Editor edukasi memakai Tiptap 3 (MIT) untuk menyimpan konten terstruktur serta merendernya di server. Field **Gambar artikel** mengatur thumbnail opsional untuk daftar `/edukasi`. Tambahkan gambar ke isi panduan lewat toolbar editor. Keduanya dapat dipilih sejak dialog **Artikel baru** dan akan tersimpan bersama artikel. Gambar JPEG, PNG, dan WebP hingga 5 MB diproses menjadi WebP. Setiap penyimpanan menerima maksimal 10 gambar baru dengan total 20 MB. Artikel terbit dan media yang dirujuknya dapat dibaca publik. Draf dan medianya memerlukan sesi Admin. Artikel demo menyertakan rujukan resmi Kementerian Pertanian. LogTape 2 (MIT) menghasilkan log sistem JSON Lines dan catatan audit disimpan di PostgreSQL.

Pusat Edukasi menampilkan pencarian dan kartu panduan dengan ilustrasi kategori. Halaman baca menggunakan area teks utama dan catatan lapangan yang menyesuaikan layar. Ilustrasi WebP transparan beserta prompt pembuatannya berada di `public/education/`; kategorisasi ilustrasi tidak mengubah konten artikel.

Log mencatat autentikasi tanpa isi kredensial, perubahan data melalui API, kunjungan ke dashboard dan edukasi, perubahan akun/artikel, dan transisi status worker. Log dipertahankan 90 hari, lalu dihapus worker. Log tidak merekam kata sandi, kode OTP, token WhatsApp, atau payload laporan.

### Diagnostik layanan

- `database_not_configured` berarti proses Next.js belum menerima `DATABASE_URL`. Periksa `.env.local` untuk mode Bun, lalu mulai ulang server pengembangan.
- `database_connection_failed` berarti database belum dapat dijangkau atau kredensial koneksinya ditolak. Periksa status PostGIS dan alamat yang sesuai dengan mode aplikasi.
- `database_schema_missing` berarti tabel atau kolom yang dibutuhkan belum tersedia. Jalankan migrasi pada database VECTOR yang dipakai aplikasi.
- Radar tetap menampilkan cuplikan dengan waktu pembaruan jika ada data tersimpan. Worker yang baru dimulai akan mengisi cuaca setelah berhasil menjangkau Open-Meteo.

## Uji lapangan

- Sajikan aplikasi lewat HTTPS dan set `BETTER_AUTH_URL` ke origin yang digunakan peserta. Contoh konfigurasi Caddy pada host adalah blok domain dengan `reverse_proxy 127.0.0.1:3000`. Set `FONNTE_TOKEN` dengan token perangkat yang digunakan untuk OTP pilot.
- Buka VECTOR dan masuk saat terhubung. Pilih **Siapkan offline** sebelum berangkat. Untuk instalasi, gunakan menu browser **Instal aplikasi** atau **Tambahkan ke Layar Utama**. Saat koneksi kembali, VECTOR mencoba mengirim ulang antrean. Browser tanpa Background Sync akan mencoba saat aplikasi dibuka atau mendeteksi koneksi kembali.
- Riwayat laporan terkirim memerlukan koneksi setelah pemuatan ulang. Saat offline, peta yang sudah disiapkan, cuplikan radar, dan antrean laporan lokal tetap tersedia.
- Pada instalasi Compose yang baru, jalankan `bun run push:setup .env mailto:operator@contoh.id` dengan alamat kontak operator, lalu buat ulang container aplikasi dan worker agar membaca nilai terbaru. Web Push aktif saat `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, dan `VAPID_SUBJECT` terisi. Petani memilih **Aktifkan notifikasi** dari kotak masuk. iPhone dan iPad memerlukan aplikasi yang dibuka dari Layar Utama. Kotak masuk tetap dapat digunakan ketika izin notifikasi ditolak.
- Worker memperbarui cuaca Karawang dari Open-Meteo dan mengirim push dari antrean database. Isi `OPEN_METEO_API_KEY` untuk memakai layanan pelanggan. Cadangkan volume PostgreSQL yang berisi laporan, foto, petak, kotak masuk, dan catatan penyaluran bantuan.
- Waktu di antarmuka ditampilkan dalam WIB. Berkas batas disederhanakan untuk keperluan pilot. Jika lokasi berada di luar batas atau di celah batas, form akan meminta penyesuaian pin.

## Alokasi bantuan PPL

Di **Dasbor PPL → Alokasi bantuan**, PPL menentukan kecamatan, barang, jumlah, dan satuan. **Lihat penyaluran** membuka riwayat dan form untuk mencatat jumlah yang diserahkan ke kelompok tani. Alokasi selesai ketika sisanya nol. Jumlah dicatat sebagai bilangan bulat dalam satuan yang dipilih. Daftar dan riwayat hanya dapat diakses oleh PPL.

- **Koreksi alokasi** mengubah jumlah dan catatan. Kecamatan, barang, dan satuan dapat diubah sebelum penyaluran pertama. Jumlah alokasi tetap harus mencukupi seluruh penyaluran yang aktif.
- **Koreksi penyaluran** memperbarui jumlah, penerima, atau catatan. **Batalkan** mengembalikan jumlah ke sisa alokasi dan mempertahankan catatan penyaluran sebagai dibatalkan. Alasan dan perubahan sebelum serta sesudahnya tampil di **Riwayat koreksi bantuan**.

## Verifikasi dan tindak lanjut PPL

Buka laporan yang sudah ditinjau dari antrean PPL. **Riwayat verifikasi** tampil pada detail laporan, dan **Koreksi keputusan** membuka halaman formulir. Koreksi memerlukan alasan dan memicu penghitungan ulang radar. Jika koreksi mengubah klaster aktif menjadi tidak aktif, petak di kecamatan tersebut menerima pemberitahuan koreksi. **Riwayat tindak lanjut** menyimpan setiap pencatatan penyuluhan dan bantuan, termasuk catatan terakhir yang diimpor melalui migrasi.

Aplikasi memakai ID permintaan yang sama saat mencoba ulang siaran dan tindak lanjut yang belum mendapat konfirmasi. Klien API yang menginginkan perilaku ini dapat menyertakan `id` UUID pada `POST /api/ppl/broadcasts` dan `PUT /api/ppl/follow-ups`.

## Radar dan data

Landing page `/` dan pusat edukasi `/edukasi` terbuka untuk pengunjung. Seluruh halaman Radar memerlukan akun terverifikasi. Tautan dasbor mengarahkan pengunjung ke halaman masuk dan kembali ke tujuan setelah sesi aktif. Dasbor `/ppl` khusus petugas, dan `/admin` khusus Admin. Jika peran tidak sesuai, aplikasi mengarahkan petugas/Admin ke dashboard perannya dan petani ke Radar. Radar, antrean lokal, dan formulir laporan tersedia saat offline pada perangkat yang sudah disiapkan ketika masuk. Lihat [panduan rute](docs/application/routes.md) untuk URL daftar, detail, dan formulir.

Radar menghitung temuan terverifikasi selama tujuh hari terakhir per jenis dan kecamatan. Klaster DBSCAN dihitung di PostGIS dalam UTM zona 48S dengan radius 500 meter dan minimum tiga laporan. Kondisi cuaca ditampilkan untuk wilayah Karawang. Peringatan mengikuti kemunculan klaster aktif dan dikirim kepada akun dengan petak di kecamatan tersebut. Data radar agregat dapat tersimpan di perangkat untuk dibuka kembali tanpa jaringan. Foto, koordinat laporan, dan data petak dibatasi ke akun terkait sesuai perannya.

Perbesar peta untuk menampilkan lebih banyak nama kecamatan. Klik kecamatan untuk melihat jumlah laporan terverifikasi dan status klaster sesuai filter komoditas serta temuan yang aktif.

Isi `MAPTILER_API_KEY` di `.env.local` untuk pengembangan di host atau di `.env` untuk Compose, kemudian mulai ulang aplikasi. Gunakan kunci browser dan batasi ke origin VECTOR di pengaturan MapTiler. Saat terhubung, **Peta** memakai Dataviz Light dan **Satelit** menampilkan citra. VECTOR memakai PMTiles Karawang saat offline, tanpa kunci, atau saat peta online gagal dimuat. Tombol **Siapkan offline** menyimpan paket lokal. Lihat [pengaturan kunci MapTiler](https://docs.maptiler.com/guides/developer/credentials/api-key/).

Radar menampilkan tren empat periode tujuh hari berdasarkan laporan kondisi tidak sehat yang terverifikasi dan tanggal pengamatan WIB. Buat laporan dari halaman Laporan. Setiap laporan memiliki saran tindak lanjut berdasarkan status dan hasil verifikasi PPL. Waktu pembaruan ringkasan radar berubah saat agregat temuan berubah. Panel menandai cuaca sebagai kedaluwarsa ketika pengamatannya berusia 45 menit atau lebih.

Test split model mencatat akurasi tanaman 98,92%, akurasi gabungan tanaman-kondisi 88,41%, dan mean macro-F1 0,8381. Metrik lama per tanaman memilih condition head dari label crop acuan; evaluator `bun run ai:evaluate` mengukur pipeline server dengan crop hasil prediksi. Lihat [metode training](../vector-ai/README_TRAINING.md) dan [panduan uji AI](docs/engineering/plant-ai-testing.md). Hasil test split bukan jaminan performa pada foto lapangan.

Lihat [sumber dan lisensi peta](public/maps/README.md) dan [blueprint konsep VECTOR](docs/blueprint_konsep_radar_hama_tanaman_webgis_pwa_edge_ai.md).

## Pemeriksaan

Gunakan GitHub Actions untuk menjalankan pemeriksaan branch ini; rangkaian PostGIS, browser, dan ONNX tidak perlu dijalankan pada PC pengembangan.

- CI menjalankan static check, unit, ONNX runtime, lima kelompok API/migrasi, offline browser, production build, empat shard Chromium, dan smoke WebKit sebagai job terpisah. Rincian environment serta tanggung jawab setiap job ada di [panduan CI](docs/engineering/ci.md).
- Job tersebut menggunakan `bun run lint`, `bun run typecheck`, `bun run test` (`bun test tests/unit`), `bun run build`, dan `bun run test:ai`. Tes model memverifikasi digest manifest, inferensi JPEG/PNG/WebP, input rusak, dan bukti prediksi.
- `bun run test:integration` membuat PostGIS disposable pada port default `55433`, menjalankan stub Fonnte dan Next.js di `127.0.0.1:3101`, lalu menjalankan API, migrasi, harness antrean IndexedDB, dan test browser form AI. Tahap yang sama dengan job CI dapat dipilih melalui `VEKTOR_TEST_INTEGRATION_STAGE`; daftar nilai ada di [panduan CI](docs/engineering/ci.md). Runner menolak port pengembangan `5433` dan menghapus container setelah selesai.
- `bun run test:e2e:ci` adalah pengatur E2E produksi untuk CI. Ia memerlukan database lokal disposable bernama `vektor_test`, menjalankan migrasi dan data demo test, lalu memulai stub OTP serta aplikasi produksi. Untuk GitHub Actions, job menyiapkan DB dan shard otomatis; jangan arahkan script ini ke database pengembangan atau produksi.
- `bun run ai:evaluate` mengukur test split lewat preprocessing server; `bun run ai:evaluate:ood` meringkas score pada gambar tak berlabel; benchmark otomatis dijalankan manual dari GitHub Actions. Input dataset, foto luar domain, serta akun benchmark dijelaskan di [panduan uji AI](docs/engineering/plant-ai-testing.md). Benchmark CI memakai foto sintetis dan database disposable, bukan produksi.
- Dataset foto lapangan dan metrik produksi belum tersedia. Smoke test WebKit dan benchmark runner GitHub memberi sinyal regresi, bukan pengganti uji kamera, GPS, offline, dan latensi pada perangkat pilot.

Landing page dibuka dengan video sawah layar penuh dari `public/hero-vector.mp4` yang diputar tanpa suara. Judul ?Pantau sawah. Jaga panen.? dan deskripsi tetap di tengah video. Kontrol putar/jeda berada di kiri bawah, petunjuk gulir di kanan bawah, dan tombol Buka Radar di navbar. Judul memudar dan bergerak naik pada jarak gulir yang sama dengan sebelumnya.

Video berada dalam container CSS sticky setinggi viewport. Area hero 280svh bertumpuk satu viewport dengan section Tentang sehingga posisi video tetap selama kurva dan konten naik. Pemutaran dijeda setelah section menutupi video. Satu timeline GSAP ScrollTrigger mengatur progres teks dan perbedaan kecepatan kurva serta rumpun padi. Lapisan krem bergerak bersama section Tentang dalam alur halaman normal.

Refresh landing page mempertahankan posisi gulir dan penanda bagian seperti `#tentang` atau `#cara-kerja`. Posisi disimpan pada sesi tab dan dipulihkan setelah layout parallax serta font siap. Membuka tautan langsung dengan penanda tersebut membawa pengguna ke bagian yang dituju.

Pemuatan dokumen awal dan refresh menampilkan layar krem dengan logo VECTOR serta animasi angka 0–100% di tengah layar. Sapuan radar dan gelombang sinyal bergerak di belakang angka. Animasi menyelesaikan progres setelah dokumen dan font siap, dengan batas tunggu untuk koneksi lambat. Perpindahan rute melalui navigasi aplikasi tidak mengulang layar ini. Preferensi pengurangan gerak memakai tampilan singkat tanpa hitungan bergerak; halaman tetap dapat dibuka ketika JavaScript dinonaktifkan.

Bagian Tentang memakai komposisi teks dan foto pemeriksaan padi, panel statistik panen, serta kartu demo dengan pratinjau dari akun demo lokal. Angka panen menghitung dari nol sekali saat pertama terlihat, dengan format Indonesia; mode pengurangan gerak langsung menampilkan nilai akhir. Foto sawah pagi pada sambungan bawah dibuat dengan ImageGen dan disimpan sebagai `public/about-sawah-pagi.webp`, dengan teks terpusat di atas foto. Dekorasi padi tetap berada pada panel statistik. Tata letak statistik dan kartu demo menyesuaikan layar sempit.

Pembatas memakai tiga SVG di `public/botanical-harvest-{olive,sage,paper}.svg`. Kurva zaitun dan sage semitransparan. Kurva krem menutupi pangkal rumpun padi dan menyatu dengan latar Tentang `#f8f6ee`. Rumpun padi berbulir emas dibuat dengan ImageGen dan disimpan sebagai WebP transparan. Helai hijau buram di kedua sudut berasal dari SVG terpisah. Mode pengurangan gerak atau layar pendek memakai poster video dan pembatas statis. Service worker menyimpan aset ini untuk akses offline.

Bagian Cara Kerja menampilkan tiga langkah dengan ikon lingkaran dan garis penghubung, diikuti tiga kartu peran pengguna pada latar krem. Ukuran konten dibuat ringkas, dengan motif kurva sage pada sudut kanan bawah setiap kartu. Judul dan kartu peran memakai batas kiri dan kanan yang sama dengan konten navbar. Garis langkah disusun horizontal pada desktop dan vertikal pada ponsel. Bagian ini tidak memakai foto latar atau kurva di dasar section.

Area Cara Kerja memiliki tinggi minimum yang responsif pada desktop untuk menjaga posisi awal Radar Karawang saat ukuran isinya diperkecil. Ruang antarjudul, alur langkah, dan kartu pengguna dibagi secara seimbang; pada ponsel, area dapat bertambah tinggi sesuai kebutuhan konten.

Video hero berasal dari aset yang diberikan untuk proyek VECTOR. Cuplikan pertamanya memakai rekaman [Airlangga Jati](https://www.pexels.com/video/asian-farmer-working-in-a-lush-green-paddy-field-40476024/). PWA menyimpan gambar pembuka, ilustrasi pengamatan padi yang dibuat dengan ImageGen, serta pratinjau tampilan untuk akses offline.

Bagian Radar Karawang dimulai dengan teks di kiri dan peta di kanan pada desktop. Penanda geografis muncul saat peta bergerak ke tengah, lalu kartu kecamatan, verifikasi PPL, dan cuaca tampil berurutan. Satu timeline GSAP ScrollTrigger mengendalikan lapisan dan indikator progres desktop, sementara CSS sticky menjaga transisi tetap berada dalam alur halaman. Sapuan dan gelombang radar berjalan sendiri selama adegan terlihat. Riak penanda mulai setelah ketiga titik terlihat. Ponsel memakai susunan vertikal dan jarak gulir yang lebih pendek. Viewport di bawah 620 piksel memakai layout tanpa parallax, dan preferensi pengurangan gerak menampilkan ilustrasi statis.

Peta SVG memakai 30 batas kecamatan dari data proyek. Penanda merujuk pada lokasi geografis dan keterangan peta menandai tampilannya sebagai ilustrasi wilayah. Tombol radar, pencatatan laporan, dan akses PPL mengarah ke rute aplikasi sesuai hak akses. Demo VECTOR menampilkan tangkapan layar dasbor radar, form laporan, dan dasbor PPL dari akun demo. Daftar teknologi mengikuti komponen proyek yang digunakan, dan bagian panduan menampilkan artikel terbit dari pusat edukasi.

Bagian Fitur memakai tiga ilustrasi isometrik dan satu panel interaktif dengan lima tab. Tombol panah atas/bawah, Home, dan End dapat digunakan saat tab memiliki fokus. Bagian bawah menampilkan logo teknologi, artikel terbit dari pusat edukasi, FAQ, dan CTA dengan kontur topografi. Aset WebP berada di `public/landing-features/` dan dicakup oleh precache landing page. Animasi ilustrasi hanya berjalan saat terlihat, dan preferensi pengurangan gerak menampilkan versi statis.

Foto persawahan untuk laporan demo bersumber dari [Njc012 di Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Cikampek_Rice_field_in_west_Java,_Indonesia.jpg) dengan lisensi CC0. Versi lokal diperkecil dan dikompresi ke WebP.
