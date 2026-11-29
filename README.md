<p align="center"><img src="public/logo-vector-tunas.webp" width="76" alt="Logo VECTOR" /></p>

# VECTOR — Radar Hama Tanaman Karawang

VECTOR adalah aplikasi WebGIS dan PWA untuk mencatat serta memantau temuan tanaman **padi, cabai, dan jagung** di Kabupaten Karawang. Petani menyimpan foto, gejala, waktu, dan lokasi pengamatan; penyuluh lapangan (PPL) memeriksa laporan; temuan terverifikasi menjadi dasar peta pemantauan dan peringatan wilayah.

Sistem mendukung laporan lokal saat koneksi terputus, peta offline, pusat edukasi, dan saran klasifikasi foto menggunakan **ConvNeXt-Tiny melalui ONNX Runtime CPU**. Model tersedia di repository sehingga aplikasi dapat dijalankan secara lokal tanpa API AI eksternal. Saran model tetap memerlukan pemeriksaan manusia.

## Daftar isi

- [Fitur dan hak akses](#fitur-dan-hak-akses)
- [Alur kerja sistem](#alur-kerja-sistem)
- [Arsitektur dan teknologi](#arsitektur-dan-teknologi)
- [Menjalankan di lokal](#menjalankan-di-lokal)
- [Seeder dan akun demo](#seeder-dan-akun-demo)
- [Integrasi AI lokal](#integrasi-ai-lokal)
- [Peta, cuaca, dan mode offline](#peta-cuaca-dan-mode-offline)
- [Halaman dan API](#halaman-dan-api)
- [Database dan penyimpanan](#database-dan-penyimpanan)
- [Deployment dan operasi](#deployment-dan-operasi)
- [Pengujian dan CI](#pengujian-dan-ci)
- [Pemecahan masalah](#pemecahan-masalah)
- [Struktur repository](#struktur-repository)
- [Sumber aset dan dokumentasi lanjutan](#sumber-aset-dan-dokumentasi-lanjutan)

## Fitur dan hak akses

| Pengguna             | Kemampuan                                                                                                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pengunjung           | Membuka landing page, mencari materi edukasi, dan membaca panduan yang diterbitkan.                                                                                         |
| Petani (`farmer`)    | Melihat radar, membuat laporan, memperbaiki antrean lokal, memantau status pemeriksaan, mengelola petak, dan membaca peringatan.                                            |
| Penyuluh (`officer`) | Memeriksa laporan, menetapkan kondisi/keparahan, mengoreksi keputusan dengan riwayat, mencatat tindak lanjut, mengirim informasi wilayah, dan mengelola penyaluran bantuan. |
| Admin (`admin`)      | Mengelola akun Petani/PPL, artikel edukasi, log aktivitas, dan memantau status pekerjaan worker.                                                                            |

### Ruang kerja Petani

- **Radar wilayah:** ringkasan, peta interaktif, filter komoditas/temuan, legenda klaster, cuaca, tren, kesiapan offline, dan rincian kecamatan.
- **Laporan saya:** alur laporan, antrean perangkat, foto asli tiap laporan, status pemeriksaan, catatan PPL, filter, dan pagination.
- **Perbaiki laporan:** foto dan isian sebelumnya tersedia untuk mengoreksi laporan lokal yang gagal validasi sebelum mencoba pengiriman lagi.
- **Petak pantauan:** menyimpan titik petak sebagai lokasi awal laporan; titik tetap dapat diubah.
- **Peringatan:** riwayat informasi wilayah, status dibaca/belum dibaca, dan tautan tindakan terkait.
- **Profil:** identitas, avatar, kata sandi, serta pengaitan WhatsApp sesuai kemampuan akun.

Sidebar desktop dapat diperkecil. Pada ponsel, navigasi utama tersedia di bawah layar. Pencarian dashboard mendukung `Ctrl + K`, dan indikator koneksi mengikuti kondisi perangkat.

### Halaman publik

Landing page menampilkan hero video, transisi botanical parallax, pengantar sistem, cara kerja, visual Radar Karawang, fitur interaktif, panduan, FAQ, dan CTA. Preferensi pengurangan gerak mendapat tampilan yang sesuai. Loading radar 0–100% ditampilkan saat **refresh**, sementara perpindahan menu tidak mengulangnya.

Pusat edukasi menyediakan pencarian, thumbnail, kategori, dan halaman baca. Navbar publik menampilkan **Dashboard** ketika sesi aktif. Peta promosi diberi keterangan ilustrasi wilayah; kondisi pemantauan aktual dibuka melalui dashboard.

## Alur kerja sistem

1. Petani memilih atau memotret tanaman, lalu mencatat waktu, dugaan kondisi, gejala, dan lokasi.
2. Saat server dapat dihubungi, foto dapat dianalisis. Petani memilih **Gunakan saran AI** untuk menerapkan saran; pilihan formulir tidak berubah secara otomatis.
3. Laporan disimpan ke IndexedDB perangkat. Status **tersimpan di perangkat** belum berarti server sudah menerima laporan.
4. Sinkronisasi mengirim data dan foto menggunakan ID tetap. Setelah acknowledgement server, antrean lokal dihapus dan laporan tampil pada daftar diterima server.
5. Kesalahan validasi mempertahankan laporan dengan tombol **Perbaiki**. Kegagalan jaringan mempertahankan antrean untuk percobaan berikutnya.
6. PPL memeriksa foto, lokasi, gejala, dan informasi pendukung, lalu menetapkan hasil pemeriksaan serta catatan.
7. Hasil terverifikasi yang memenuhi aturan periode/kondisi masuk ke agregasi radar. Kemunculan klaster dapat menghasilkan peringatan untuk akun dengan petak terkait.

**Saran AI, laporan lokal, laporan diterima server, dan hasil verifikasi adalah status berbeda.** Laporan manual tetap dapat dibuat ketika analisis foto tidak tersedia.

## Arsitektur dan teknologi

```mermaid
flowchart LR
    Visitor[Pengunjung] --> Web[Next.js App Router]
    Farmer[PWA Petani] -->|HTTPS dan API| Web
    Farmer <--> Local[(IndexedDB dan Cache Storage)]
    Officer[Dashboard PPL] --> Web
    Admin[Dashboard Admin] --> Web
    Web --> DB[(PostgreSQL dan PostGIS)]
    Web --> AI[ONNX Runtime CPU / ConvNeXt-Tiny]
    Web --> OTP[Fonnte / WhatsApp OTP]
    Worker[Worker Bun] --> DB
    Worker --> Weather[Open-Meteo]
    Worker --> Push[Web Push]
    Tiles[PMTiles dan GeoJSON lokal] --> Farmer
    OnlineMap[MapTiler opsional] --> Farmer
```

| Bagian      | Implementasi                                                                                |
| ----------- | ------------------------------------------------------------------------------------------- |
| Web dan API | Next.js 16.4.6, React 19.3, TypeScript; API dan UI berada dalam repository yang sama.       |
| Runtime     | Node.js 24 dan Bun 1.4.5; versi Bun dikunci pada `package.json`.                            |
| UI          | Tailwind CSS 4, CSS lokal, Base UI, Lucide, GSAP dan ScrollTrigger untuk landing.           |
| Database    | PostgreSQL 17/PostGIS 3.5 pada Compose, Prisma 7, serta SQL spasial.                        |
| Identitas   | Better Auth, sesi akun, akses berdasarkan peran, verifikasi WhatsApp melalui Fonnte.        |
| Peta        | MapLibre GL, PMTiles, GeoJSON 30 kecamatan, MapTiler opsional.                              |
| Offline     | Service worker, Cache Storage, IndexedDB melalui Dexie, antrean sinkronisasi.               |
| AI          | ConvNeXt-Tiny multi-head, `onnxruntime-node`, Sharp, bukti prediksi bertanda tangan server. |
| Edukasi     | Tiptap 3, gambar terproses, status draft/published/archived.                                |
| Operasi     | SSE pada dashboard PPL, Web Push, worker berkala, LogTape, audit PostgreSQL.                |
| Pengujian   | Bun test, Playwright, PostGIS disposable, GitHub Actions.                                   |

Nama teknis lama seperti database `vektor`, header `x-vektor-account`, dan variabel `VEKTOR_*` dipertahankan untuk kompatibilitas. Nama produk pada antarmuka adalah **VECTOR**.

## Menjalankan di lokal

### Prasyarat

- Git, Node.js **24.11 atau lebih baru dalam seri 24**, dan **Bun 1.4.5**.
- Docker Engine/Desktop dengan container Linux dan Docker Compose.
- Browser dengan WebGL untuk peta interaktif.
- Port `3000` untuk web dan `5433` untuk PostgreSQL development tersedia.

Python dan checkout training terpisah bersifat opsional. Inferensi utama memakai model di `models/plant-disease/`.

### 1. Ambil source

```powershell
git clone https://github.com/Alfian57/vector-web.git
cd vector-web
```

### 2. Siapkan environment

Untuk checkout baru:

```powershell
Copy-Item .env.example .env
```

Isi `POSTGRES_PASSWORD`, kata sandi pada `DATABASE_URL`, dan `BETTER_AUTH_SECRET`. Kata sandi PostgreSQL pada kedua variabel harus sama. Buat nilai acak untuk setiap rahasia, misalnya:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

`.env` dipakai Compose dan menggunakan host database internal:

```dotenv
POSTGRES_PASSWORD=<kata_sandi_database_acak>
DATABASE_URL=postgresql://vektor:<kata_sandi_database_acak>@db:5432/vektor
BETTER_AUTH_URL=http://localhost:3000
BETTER_AUTH_SECRET=<rahasia_acak_minimal_32_karakter>
```

Buat environment proses host:

```powershell
Copy-Item .env .env.local
```

Ubah alamat database pada `.env.local` menjadi:

```dotenv
DATABASE_URL=postgresql://vektor:<kata_sandi_database_acak>@127.0.0.1:5433/vektor
```

Kedua berkas memakai kata sandi yang sama. Pada instalasi yang sudah berjalan, pertahankan environment yang ada dan tambahkan konfigurasi yang diperlukan dari `.env.example`. Environment lokal tidak dimasukkan ke Git.

| Variabel                                                 | Fungsi                                                                                             |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `POSTGRES_PASSWORD`                                      | Kata sandi database Compose.                                                                       |
| `DATABASE_URL`                                           | Koneksi Prisma; `db:5432` di Compose, `127.0.0.1:5433` dari host development.                      |
| `BETTER_AUTH_URL`                                        | Origin aplikasi, harus sesuai alamat yang dibuka pengguna.                                         |
| `BETTER_AUTH_SECRET`                                     | Rahasia autentikasi dan penandatanganan data server.                                               |
| `FONNTE_TOKEN`                                           | Token perangkat untuk pendaftaran, pengaitan WhatsApp, dan pemulihan melalui OTP.                  |
| `MAPTILER_API_KEY`                                       | Opsional, basemap online dan citra satelit; tanpa kunci memakai paket lokal.                       |
| `OPEN_METEO_API_KEY`                                     | Opsional, endpoint pelanggan Open-Meteo.                                                           |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Opsional, konfigurasi Web Push.                                                                    |
| `PLANT_AI_MODEL_PATH`                                    | Default `models/plant-disease/plant_convnext_multihead.onnx`.                                      |
| `PLANT_AI_LABEL_MAPS_PATH`                               | Default `models/plant-disease/label_maps.json`.                                                    |
| `PLANT_AI_URL`                                           | Opsional, FastAPI untuk endpoint analisis kompatibilitas lama. Form utama memakai ONNX di Next.js. |

### 3. Pasang dependensi dan jalankan sistem

Setelah environment siap, pasang dependensi. Script `postinstall` juga membuat Prisma Client:

```powershell
bun install --frozen-lockfile
```

```powershell
bun run dev:all
```

Script menjalankan pembuatan Prisma Client, PostGIS development beserta pemeriksaan kesiapan, migrasi dan pemuatan kecamatan, persiapan worker peta/service worker, lalu Next.js dengan hot reload dan worker aplikasi.

Buka [http://localhost:3000](http://localhost:3000). Gunakan alamat yang konsisten dengan `BETTER_AUTH_URL`; sesi `localhost` dan `127.0.0.1` berbeda.

Untuk akun serta konten demo, jalankan dari terminal kedua:

```powershell
bun run db:seed
```

### Alternatif runtime di Windows

Jika versi Node/Bun sistem berbeda dari proyek, jalankan dari folder `vector-web`:

```powershell
npm.cmd exec --yes --package=node@24.11.1 --package=bun@1.4.5 -- bun install --frozen-lockfile
npm.cmd exec --yes --package=node@24.11.1 --package=bun@1.4.5 -- bun run dev:all --hostname 127.0.0.1
```

Seeder dengan versi runtime yang sama:

```powershell
npm.cmd exec --yes --package=node@24.11.1 --package=bun@1.4.5 -- bun run db:seed
```

### Menjalankan layanan secara terpisah

```powershell
docker compose --env-file .env -p vektor-dev -f docker/compose.yaml -f docker/compose.dev.yaml up -d --wait db
bun --env-file=.env.local run db:migrate
bun run dev
```

Worker dijalankan dari terminal lain:

```powershell
bun --env-file=.env.local run worker
```

`bun run dev` memperbarui Prisma Client dan aset development, tetapi tidak menyalakan PostGIS atau worker aplikasi. Hentikan proses foreground dengan `Ctrl + C`. Untuk menghentikan database sambil mempertahankan volume:

```powershell
docker compose --env-file .env -p vektor-dev -f docker/compose.yaml -f docker/compose.dev.yaml stop db
```

### Pemeriksaan awal

```powershell
Invoke-RestMethod http://localhost:3000/api/map-package
```

Endpoint ini mengembalikan versi, URL, dan ukuran paket peta. Setelah login, periksa interaksi Radar, laporan, dan saran AI dari foto tanaman. Cuaca diperbarui worker ketika sumber dapat dihubungi.

## Seeder dan akun demo

Seeder penuh menyiapkan akun, avatar demo, enam materi edukasi/thumbnail, laporan dan foto contoh, petak, peringatan, tindak lanjut, serta data bantuan. Seeder idempotent untuk data demo yang dikelolanya.

Semua akun berikut memakai kata sandi demo **`password`**:

| Peran  | Email               |
| ------ | ------------------- |
| Admin  | `admin@gmail.com`   |
| Petani | `gading@gmail.com`  |
| Petani | `dery@gmail.com`    |
| Petani | `rafli@gmail.com`   |
| PPL    | `petugas@gmail.com` |

Login email akun demo tidak memerlukan Fonnte. Pendaftaran dan pemulihan melalui WhatsApp membutuhkan layanan OTP yang berfungsi. Seeder penuh mengatur ulang kata sandi akun demo setiap kali dijalankan.

Pendaftaran dan pemulihan memakai kode WhatsApp enam digit yang berlaku lima menit. Permintaan kode ke nomor yang sama dibatasi sekali per menit untuk tiap alur. Nomor Indonesia dapat ditulis dengan awalan `08`, `62`, atau `+62`. Akun dengan email terverifikasi dapat masuk melalui email; pengguna lama dapat menghubungkan WhatsApp melalui alur pengaitan yang meminta OTP dan kata sandi saat ini.

Seeder host menerima target development lokal `:5433/vektor`. Jalur deployment dan CI memakai flag serta pemeriksaan target tersendiri; jangan mengubah pemeriksaan tersebut untuk menjalankan seed pada database lain.

### Memperbarui hanya edukasi

```powershell
bun run db:seed:education
```

Perintah memerlukan Admin demo yang sudah tersedia dan memperbarui enam materi/thumbnail tanpa menjalankan ulang seed akun atau laporan:

1. Mulai dari pengamatan yang konsisten.
2. Mengenali gangguan pada padi secara bertahap.
3. Susun laporan pengamatan yang mudah ditindaklanjuti.
4. Kenali perubahan pada daun dan buah cabai.
5. Periksa perubahan daun dan tongkol jagung.
6. Gunakan saran AI sebagai petunjuk awal.

ID seed tetap stabil. Artikel lain tidak ditimpa, dan benturan slug menghentikan transaksi. Lihat [dokumentasi thumbnail](public/education/thumbnails/README.md).

### Alur demo singkat

- **Petani:** masuk sebagai Gading, buka Radar dan rincian kecamatan, buat laporan dari petak, lalu periksa antrean serta status server.
- **PPL:** masuk sebagai Petugas Demo, periksa antrean, lalu tinjau riwayat keputusan, tindak lanjut, dan bantuan.
- **Admin:** kelola akun, materi edukasi, dan log; pengunjung dapat membaca artikel yang diterbitkan.

Data demo merupakan ilustrasi presentasi. Laporan demo dan cuaca seed tidak mewakili pengamatan lapangan terkini.

## Integrasi AI lokal

### Model dan runtime utama

Berkas berikut dilacak Git dan dipakai langsung server:

```text
models/plant-disease/
├── plant_convnext_multihead.onnx
├── label_maps.json
├── manifest.json
└── README.md
```

Model berukuran sekitar 53 MiB dan memprediksi tiga tanaman (`chili`, `corn`, `rice`), kemudian memilih condition head tanaman hasil prediksi: 18 kondisi cabai, 15 jagung, dan 44 padi, total 77 kelas kondisi. Manifest mencatat commit asal dan SHA-256 model/label map.

Alur inferensi:

1. Form mengirim field multipart `photo` ke `POST /api/ai/predict` menggunakan sesi Petani.
2. Server memvalidasi ukuran maksimal **1.500.000 byte**, format, dan isi gambar.
3. Sharp menyiapkan gambar sesuai preprocessing model; ONNX Runtime CPU menghasilkan prediksi.
4. Respons berisi kandidat, confidence, versi model, dan bukti prediksi bertanda tangan.
5. Petani menerapkan saran atau mengisi dugaan sendiri. Server memeriksa keterkaitan bukti ketika saran disertakan dalam laporan.

Model berada di luar `public/` dan tidak dikirim sebagai aset browser. Perangkat yang tidak dapat menghubungi server tetap bisa mencatat manual; inferensi tidak dijalankan di service worker.

Confidence belum dikalibrasi sebagai probabilitas diagnosis. Model belum menyediakan penolakan khusus foto luar domain/buram. Saran mendukung pengamatan; PPL menetapkan pemeriksaan akhir. Metrik training perlu dibedakan dari evaluasi pipeline server dan data lapangan. Lihat [panduan pengujian AI](docs/engineering/plant-ai-testing.md).

### Python opsional

Repository training berada di [Rafli0m/vector-AI](https://github.com/Rafli0m/vector-AI). Untuk pengembangan model atau endpoint kompatibilitas lama:

```powershell
git clone https://github.com/Rafli0m/vector-AI.git
cd vector-AI
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-inference.txt
.\.venv\Scripts\python.exe -m uvicorn src.api_server:app --host 127.0.0.1 --port 8000
```

Isi `PLANT_AI_URL=http://127.0.0.1:8000` pada environment proses web bila memakai jalur ini. Pengaturan melayani `POST /api/reports/analysis`; **`/api/ai/predict` dan form utama tetap memakai ONNX dalam aplikasi**. Python tidak menjadi prasyarat setup web biasa.

Penggantian model harus menjaga urutan label, memperbarui manifest, dan lulus tes AI. Lihat [README model](models/plant-disease/README.md).

## Peta, cuaca, dan mode offline

### Peta dan perhitungan radar

- MapLibre memakai PMTiles Protomaps dan batas asli 30 kecamatan Karawang.
- Radar menghitung laporan **terverifikasi** dalam tujuh hari terakhir. Kondisi `healthy` dan `unknown` dikecualikan dari agregasi temuan.
- Klaster memakai `ST_ClusterDBSCAN` pada UTM zona 48S (`EPSG:32748`), radius 500 meter, minimum tiga laporan, dikelompokkan per komoditas dan kondisi.
- Tren menampilkan empat periode tujuh hari berdasarkan pengamatan WIB.
- Legenda **Klaster aktif**, **Temuan sporadis**, dan **Tanpa temuan** mengikuti kategori aktual.
- Klik kecamatan atau pilih rincian untuk menyorot wilayah. Filter memengaruhi temuan yang ditampilkan.
- Radar wilayah membatasi zoom-out dan pergeseran sesuai cakupan peta, termasuk saat ukuran layar berubah.

Statistik landing dan peta promosi terpisah dari temuan dashboard. Sumber/lisensi ada di [dokumentasi peta](public/maps/README.md).

### MapTiler opsional

Isi `MAPTILER_API_KEY`, batasi kunci browser ke origin yang digunakan, lalu restart proses web. Mode **Peta** memakai Dataviz Light dan **Satelit** memakai citra. Tanpa kunci, saat luring, atau ketika sumber online gagal, aplikasi memakai peta lokal Karawang.

### Cuaca dan worker

Worker memeriksa pekerjaan setiap sekitar 30 detik. Cuaca Open-Meteo diperbarui bila cache pengambilan sudah berusia 15 menit. Dashboard menampilkan kelembapan, arah/kecepatan angin, sumber, waktu observasi, dan status kebaruan; pengamatan berusia 45 menit atau lebih ditandai kedaluwarsa.

Kegagalan sumber mempertahankan data terakhir dengan penjelasan status. Worker juga menghitung radar, mengirim Web Push dengan percobaan ulang, dan membersihkan log. Status pekerjaan tersedia bagi Admin.

### Menyiapkan offline

1. Masuk ketika perangkat terhubung.
2. Pilih **Siapkan offline** pada Radar sampai peta berstatus siap.
3. Gunakan perangkat dan origin yang sama; halaman, peta, serta cuplikan agregat yang disiapkan tersedia dari penyimpanan lokal.
4. Buat laporan ketika koneksi terputus; foto/isian tetap berada di antrean perangkat.
5. Setelah terhubung, periksa pengiriman. Laporan diterima hanya setelah acknowledgement server.

IndexedDB menyimpan pemilik antrean. Pergantian akun tidak memberi akun lain akses mengirim laporan pemilik sebelumnya. Jangan menghapus data situs sebelum laporan lokal terkirim karena antrean melekat pada penyimpanan browser.

Background Sync mengikuti dukungan browser. Aplikasi juga mencoba sinkronisasi ketika kembali terhubung atau melalui tombol pengiriman. Uji reload offline menggunakan build produksi karena caching development berbeda.

## Halaman dan API

### Route antarmuka

| Route                                                          | Akses dan fungsi                                                   |
| -------------------------------------------------------------- | ------------------------------------------------------------------ |
| `/`                                                            | Landing publik.                                                    |
| `/masuk`                                                       | Masuk, daftar, pemulihan, dan pengaitan WhatsApp sesuai mode.      |
| `/edukasi`, `/edukasi/[slug]`                                  | Pusat edukasi dan artikel terbit.                                  |
| `/radar`                                                       | Radar wilayah Petani.                                              |
| `/radar/reports`                                               | Laporan saya, filter, antrean perangkat, dialog pembuatan laporan. |
| `/radar/reports/[id]/edit`                                     | Koreksi laporan lokal pemilik yang memerlukan perbaikan.           |
| `/radar/plots`, `/radar/alerts`                                | Petak pantauan dan riwayat peringatan.                             |
| `/ppl`                                                         | Ringkasan ruang kerja PPL.                                         |
| `/ppl/reports`, `/ppl/reports/[id]`                            | Antrean dan detail pemeriksaan PPL.                                |
| `/ppl/reports/[id]/correct`                                    | Koreksi keputusan dengan riwayat.                                  |
| `/ppl/follow-ups`                                              | Tindak lanjut dan informasi wilayah.                               |
| `/ppl/aid-allocations`, `/ppl/aid-allocations/[id]`            | Alokasi, penyaluran, dan koreksi bantuan.                          |
| `/admin`, `/admin/accounts`, `/admin/education`, `/admin/logs` | Pengelolaan berdasarkan hak Admin.                                 |
| `/profil`                                                      | Profil akun aktif.                                                 |

Tujuan setelah login dibatasi peran. Tautan dashboard mengarah ke login ketika belum memiliki sesi. Detail query, pagination, dan rute lama tersedia pada [panduan route](docs/application/routes.md); helper berada di [lib/routes.ts](lib/routes.ts).

### Ringkasan API

Semua URL berada pada origin aplikasi. Akses dan validasi diperiksa server.

| Endpoint                                      | Fungsi                                                        |
| --------------------------------------------- | ------------------------------------------------------------- |
| `GET /api/session`                            | Identitas sesi aktif.                                         |
| `/api/auth/*`                                 | Autentikasi Better Auth dan alur akun.                        |
| `GET /api/map-package`                        | URL, versi, ukuran, konfigurasi publik paket peta.            |
| `GET /api/education`, `/api/education/[slug]` | Daftar/detail artikel publik.                                 |
| `GET /api/education/images/[id]`              | Media; akses mengikuti publikasi dan peran.                   |
| `GET /api/radar`, `GET /api/weather`          | Agregat dan cuaca untuk Petani/PPL.                           |
| `GET /api/search?q=...`                       | Pencarian dashboard sesuai akses.                             |
| `GET /api/reports`                            | Laporan pemilik; scope PPL memerlukan hak PPL.                |
| `POST /api/reports`                           | Pengiriman laporan dan foto multipart.                        |
| `GET /api/reports/[id]/photo`                 | Foto privat dengan pemeriksaan pemilik/peran.                 |
| `PATCH /api/reports/[id]/review`              | Keputusan pemeriksaan PPL.                                    |
| `GET/PATCH /api/reports/[id]/reviews`         | Riwayat dan koreksi keputusan.                                |
| `POST /api/ai/predict`                        | Saran ONNX untuk Petani.                                      |
| `POST /api/reports/analysis`                  | Analisis kompatibilitas melalui `PLANT_AI_URL`.               |
| `/api/plots`, `/api/alerts`, `/api/push`      | Petak, peringatan, subscription sesuai operasi yang didukung. |
| `/api/ppl/*`                                  | SSE dan operasi PPL.                                          |
| `/api/admin/*`                                | Ringkasan, akun, edukasi, log, operasi Admin.                 |

Pengiriman laporan memakai multipart `report` (JSON), `photo`, serta `aiProof` bila tersedia. Header `x-vektor-account` harus sesuai pemilik aktif. API prediksi memakai multipart `photo`. Tipe/enum otoritatif ada di [lib/domain.ts](lib/domain.ts) dan [lib/api-contracts.ts](lib/api-contracts.ts); dispatcher ada di [lib/server/api](lib/server/api).

## Database dan penyimpanan

| Kelompok   | Data utama                                                                    |
| ---------- | ----------------------------------------------------------------------------- |
| Identitas  | `User`, `Account`, `Session`, `Verification`, `UserAvatar`.                   |
| Pengamatan | `Report`, `ReportPhoto`, `ReportReviewHistory`, `District`, `Plot`.           |
| Pemantauan | `RadarCount`, `RadarState`, `LocalWeather`.                                   |
| Tindakan   | `Alert`, `AlertRecipient`, `FollowUp`, `FollowUpEntry`.                       |
| Bantuan    | `AidAllocation`, `AidDelivery`, `AidCorrection`.                              |
| Edukasi    | `EducationArticle`, `EducationImage`.                                         |
| Operasi    | `PushSubscription`, `PushJob`, `ActivityLog`, `WorkerJobStatus`, `RateLimit`. |

[Schema Prisma](prisma/schema.prisma) dan [histori migrasi](prisma/migrations) menjadi acuan. `db:migrate` mengadopsi catatan migrasi lama bila ada, menerapkan migrasi tertunda, dan memuat kecamatan tanpa reset database.

Foto laporan serta avatar pengguna disimpan melalui mekanisme privat di database. Foto laporan tidak dipublikasikan lewat folder aset statis. Artikel terbit dapat memiliki media publik; draf/medianya membutuhkan Admin. Seeder avatar juga menaruh salinan terproses di `uploads/avatars` untuk lingkungan demo.

Laporan lokal terpisah dari PostgreSQL. Backup database tidak mencakup laporan yang belum dikirim dari perangkat.

## Deployment dan operasi

### Produksi pada host

Siapkan database/environment dan jalankan migrasi sebelum melayani trafik:

```powershell
bun install --frozen-lockfile
bun --env-file=.env.local run db:migrate
bun run build
bun run start
```

Worker dijalankan terpisah:

```powershell
bun --env-file=.env.local run worker
```

Build menyiapkan worker MapLibre, Next.js, dan service worker produksi. Model harus dapat dibaca proses web. Gunakan HTTPS dengan `BETTER_AUTH_URL` yang sesuai untuk deployment di luar localhost agar PWA, GPS, dan sesi dapat digunakan sesuai dukungan browser.

### Compose seluruh layanan

Dengan `.env` yang menggunakan host database `db`:

```powershell
docker compose --env-file .env -f docker/compose.yaml up --build -d
```

Layanan: `db`, `migrate`, `seed`, `app`, `worker`. Web diikat ke `127.0.0.1:3000`; database internal memakai `db:5432`. Volume `postgres` dan `uploads` mempertahankan data antar-restart. Model ikut ke image tanpa mount checkout AI terpisah.

**Compose bawaan adalah deployment demo:** seed mengisi data contoh dan mengatur ulang kata sandi akun demo. Untuk instalasi dengan data pengguna nyata, sesuaikan dependensi startup agar menjalankan migrasi tanpa seed demo otomatis dan gunakan pengelolaan akun tersendiri.

```powershell
docker compose --env-file .env -f docker/compose.yaml ps
docker compose --env-file .env -f docker/compose.yaml logs --tail 100 app worker
```

### Akun dan notifikasi

Setelah identitas akun terverifikasi, akses PPL dapat diaktifkan dengan:

```powershell
bun --env-file=.env.local run officer:grant <nomor_WhatsApp_terverifikasi_atau_email>
```

Masuk kembali setelah perubahan akses. Untuk Web Push, jalankan `bun run push:setup` dan ikuti konfigurasi VAPID yang dihasilkan. Worker mengirim notifikasi; izin pengguna dan dukungan browser tetap diperlukan.

Log sistem memakai JSON Lines dan audit database. Worker membersihkan log berusia lebih dari 90 hari. Rahasia autentikasi, OTP, dan isi payload laporan tidak dimasukkan ke audit aplikasi.

## Pengujian dan CI

### Pemeriksaan lokal

```powershell
bun run lint
bun run typecheck
bun run test
bun run test:ai
bun run build
```

| Perintah                                            | Cakupan                                                                |
| --------------------------------------------------- | ---------------------------------------------------------------------- |
| `bun run lint`                                      | ESLint dan aturan proyek.                                              |
| `bun run typecheck`                                 | Generasi tipe Next.js dan TypeScript.                                  |
| `bun run test`                                      | Unit test domain, query, pagination, aturan pendukung.                 |
| `bun run test:ai`                                   | Model terpaket, digest, gambar, inferensi, bukti prediksi.             |
| `bun run test:integration`                          | API, PostGIS disposable, antrean offline, form AI sesuai tahap runner. |
| `bun run test:e2e`                                  | Browser terhadap server dan database test yang disiapkan.              |
| `bun run test:e2e:ci`                               | Runner produksi, seed test terjaga, stub Fonnte, shard browser CI.     |
| `bun run ai:evaluate`                               | Test split berlabel melalui pipeline server.                           |
| `bun run ai:evaluate:ood`                           | Ringkasan skor luar domain; bukan pengukuran akurasi.                  |
| `bun run ai:benchmark`, `bun run ai:benchmark:http` | Inferensi in-process dan endpoint HTTP.                                |

Integrasi memerlukan Docker dan Chromium. Runner memakai database disposable `vektor_test` pada port default `55433`, aplikasi `3101`, dan direktori build terpisah. Pemeriksaan target mencegah penggunaan database development `:5433`.

```powershell
bunx playwright install chromium webkit
```

E2E penuh memakai database test tersendiri, server produksi, VAPID test, dan stub Fonnte. Jalankan stub dengan `bun run test:fonnte`; arahkan aplikasi/runner ke `FONNTE_TEST_URL=http://127.0.0.1:18080/send` dan samakan `E2E_BASE_URL` dengan origin server.

Runner `test:e2e:ci` memerlukan database `vektor_test` yang lolos pemeriksaan serta `E2E_SHARD` seperti `1/4`, atau mode smoke/benchmark yang didukung. Lihat [panduan CI](docs/engineering/ci.md).

Tes Petani terkait ada pada `farmer-workflow.spec.ts`, `report-presentation.spec.ts`, `radar-navigation.spec.ts`, dan `landing-header.spec.ts`. Tes laporan membedakan foto lokal/endpoint privat, memeriksa koreksi data, serta menguji pemilihan lokasi.

### GitHub Actions

Workflow [VECTOR checks](.github/workflows/checks.yml) berjalan pada push dan pull request: static checks, unit test, validasi ONNX/SHA-256, matrix integrasi API, pengujian offline, build produksi, empat shard Chromium dengan satu worker per runner, dan smoke WebKit untuk halaman publik.

[Benchmark AI manual](.github/workflows/plant-ai-benchmark.yml) menghasilkan artefak JSON pengukuran model/endpoint. Benchmark runner tidak menggantikan evaluasi perangkat dan data lapangan. Metode/dataset ada di [panduan AI](docs/engineering/plant-ai-testing.md).

## Pemecahan masalah

| Gejala                                                     | Pemeriksaan dan tindakan                                                                                                                                          |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Akun demo tidak bisa masuk                                 | Pastikan seed dan aplikasi memakai database sama, migrasi selesai, lalu jalankan `db:seed` pada target development yang benar. Gunakan email demo dan `password`. |
| `database_not_configured`                                  | Periksa `DATABASE_URL` pada environment proses, lalu restart.                                                                                                     |
| `database_connection_failed`                               | Periksa PostGIS, host, port, dan kata sandi. Perubahan `.env` tidak otomatis mengganti kata sandi database pada volume yang sudah ada.                            |
| `database_schema_missing` atau kolom Prisma tidak dikenali | Jalankan migrasi, buat ulang Prisma Client bila diperlukan, dan restart web.                                                                                      |
| Node/Prisma tidak cocok di Windows                         | Gunakan Node 24/Bun yang diminta atau wrapper `npm.cmd exec`.                                                                                                     |
| AI `503`                                                   | Periksa berkas, runtime CPU, dan path model/label. Override lama ke checkout sibling dapat diganti dengan `models/plant-disease`; restart proses.                 |
| AI gagal tetapi perlu melapor                              | Isi dugaan manual; foto/lokasi tetap dapat disimpan tanpa menerapkan saran.                                                                                       |
| OTP tidak diterima                                         | Periksa token, koneksi Fonnte, nomor, dan pembatasan pengiriman. Akun demo dapat memakai email.                                                                   |
| Peta tidak tampil                                          | Periksa WebGL, worker MapLibre, PMTiles, dan GeoJSON. Lokasi laporan juga dapat diisi melalui koordinat.                                                          |
| Cuaca kedaluwarsa                                          | Periksa worker dan akses Open-Meteo; observasi terakhir dipertahankan dengan timestamp.                                                                           |
| Laporan belum masuk radar                                  | Periksa acknowledgement, verifikasi PPL, kondisi yang dihitung, dan periode pengamatan.                                                                           |
| Laporan lokal tidak muncul di perangkat lain               | Antrean melekat pada perangkat/origin; perangkat lain melihat laporan setelah server menerima data.                                                               |
| Reload offline gagal                                       | Gunakan build produksi, siapkan offline ketika masuk, dan periksa service worker pada origin yang sama.                                                           |
| Sesi berubah saat berganti alamat                          | Gunakan satu origin sesuai `BETTER_AUTH_URL`; cookie `localhost` dan `127.0.0.1` berbeda.                                                                         |

Pertahankan data perangkat dan volume database ketika menelusuri kegagalan sampai status laporan serta sumber masalah diketahui.

## Struktur repository

```text
vector-web/
├── app/
│   ├── _components/           # UI, hook client, peta, laporan, dialog, navigasi
│   ├── api/                  # Route HTTP dan autentikasi
│   ├── radar/                # Ruang kerja Petani
│   ├── ppl/                  # Ruang kerja penyuluh
│   ├── admin/                # Pengelolaan sistem
│   ├── edukasi/              # Pusat edukasi dan halaman baca
│   └── *.css                 # Design system dan styling
├── lib/
│   ├── server/               # Auth, laporan, radar, AI, edukasi, audit, pekerjaan
│   ├── pwa/                  # IndexedDB, cache, sinkronisasi, service worker
│   ├── domain.ts             # Tipe dan validasi domain
│   ├── api-contracts.ts       # Kontrak response API
│   └── routes.ts             # Helper route dan tujuan berdasarkan peran
├── models/plant-disease/     # ONNX, label map, manifest
├── prisma/                  # Schema dan histori migrasi
├── public/                  # Peta, logo, video, ilustrasi, edukasi
├── scripts/                 # Setup, seed, worker, runner test, evaluasi AI
├── tests/                   # Unit, integrasi, AI, offline, E2E
├── docker/                  # Dockerfile dan Compose
├── docs/                    # Panduan engineering/aplikasi
└── .github/workflows/       # CI dan benchmark manual
```

## Sumber aset dan dokumentasi lanjutan

- [Peta Karawang dan lisensi](public/maps/README.md): Protomaps/OpenStreetMap dan batas kecamatan.
- [Thumbnail edukasi](public/education/thumbnails/README.md): sumber ilustrasi serta pengelolaan seed.
- [Aset model](models/plant-disease/README.md): asal checkpoint, manifest, dan status lisensi dari sumber proyek.
- Video hero memakai aset yang diberikan untuk VECTOR; cuplikan pertama tercatat berasal dari [Airlangga Jati di Pexels](https://www.pexels.com/video/asian-farmer-working-in-a-lush-green-paddy-field-40476024/).
- Foto persawahan demo berasal dari [Njc012 di Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Cikampek_Rice_field_in_west_Java,_Indonesia.jpg), dengan atribusi CC0 sebagaimana dicatat proyek. Versi lokal dikompresi menjadi WebP.
- Ilustrasi botanical, fitur, dan edukasi merupakan aset visual antarmuka; foto card laporan berasal dari laporan terkait.
- [Indeks dokumentasi](docs/README.md), [konteks proyek](docs/project/context.md), [workflow](docs/project/workflow.md), [kontrak dan privasi](docs/engineering/contracts.md), [aksesibilitas](docs/application/accessibility.md).
- [Blueprint konsep](docs/blueprint_konsep_radar_hama_tanaman_webgis_pwa_edge_ai.md) memuat rancangan awal. Source code dan kontrak aktual menjadi acuan kemampuan yang sudah tersedia.
