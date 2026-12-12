<p align="center"><img src="public/logo-vector-tunas.webp" width="76" alt="Logo VECTOR" /></p>

# VECTOR — Radar Hama Tanaman Karawang

VECTOR adalah aplikasi WebGIS dan PWA untuk mencatat serta memantau temuan tanaman **padi, cabai, dan jagung** di Kabupaten Karawang. Petani menyimpan foto, gejala, waktu, dan lokasi pengamatan; penyuluh lapangan (PPL) memeriksa laporan; temuan terverifikasi menjadi dasar peta pemantauan dan peringatan wilayah.

Sistem mendukung laporan lokal saat koneksi terputus, peta offline, pusat edukasi, dan saran klasifikasi foto menggunakan **ConvNeXt-Tiny melalui ONNX Runtime CPU**. Model tersedia di repository sehingga aplikasi dapat dijalankan secara lokal tanpa API AI eksternal. Saran model tetap memerlukan pemeriksaan manusia.

## Daftar isi

- [Fitur dan hak akses](#fitur-dan-hak-akses)
- [Pemasangan dan akses offline](#pemasangan-dan-akses-offline)
- [Alur kerja sistem](#alur-kerja-sistem)
- [Arsitektur dan teknologi](#arsitektur-dan-teknologi)
- [Menjalankan di lokal](#menjalankan-di-lokal)
- [Seeder dan akun demo](#seeder-dan-akun-demo)
- [Menjalankan demo juri](#menjalankan-demo-juri)
- [Sumber aset dan dokumentasi lanjutan](#sumber-aset-dan-dokumentasi-lanjutan)

## Fitur dan hak akses

| Pengguna             | Kemampuan                                                                                                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pengunjung           | Membuka landing page, mencari materi edukasi, dan membaca panduan yang diterbitkan.                                                                                         |
| Petani (`farmer`)    | Melihat radar, membuat laporan, memperbaiki antrean lokal, memantau status pemeriksaan, mengelola petak, dan membaca peringatan.                                            |
| Penyuluh (`officer`) | Memeriksa laporan, menetapkan kondisi/keparahan, mengoreksi keputusan dengan riwayat, mencatat tindak lanjut, mengirim informasi wilayah, dan mengelola penyaluran bantuan. |
| Admin (`admin`)      | Mengelola akun Petani/PPL, artikel edukasi, log aktivitas, dan memantau status pekerjaan worker.                                                                            |

### Ruang kerja Petani

- **Radar:** ringkasan, peta interaktif, filter komoditas dan temuan, legenda klaster, cuaca, tren, kesiapan offline, dan rincian kecamatan.
- **Laporan:** tabel laporan terkirim dengan akses ke foto, status pemeriksaan, dan catatan PPL. Antrean perangkat dibuka lewat dialog.
- **Perbaiki laporan:** foto dan isian sebelumnya tersedia untuk mengoreksi laporan lokal yang gagal validasi sebelum mencoba pengiriman lagi.
- **Petak:** kelola lokasi petak yang dipantau untuk menerima peringatan wilayah.
- **Peringatan:** buka formulir laporan dari peringatan klaster, jawab permintaan kelengkapan PPL, dan akses undangan survei dari ikon lonceng.
- **Profil:** identitas, avatar, kata sandi, serta pengaitan WhatsApp sesuai kemampuan akun.

Pada ponsel, navigasi utama tersedia di bawah layar. Pencarian dashboard mendukung `Ctrl + K`, dan indikator koneksi mengikuti kondisi perangkat.

### Halaman publik

Landing page menampilkan hero video, transisi botanical parallax, pengantar sistem, cara kerja, visual Radar Karawang, fitur interaktif, panduan, FAQ, dan CTA. Preferensi pengurangan gerak mendapat tampilan yang sesuai. Loading radar 0–100% ditampilkan saat **refresh**, sementara perpindahan menu tidak mengulangnya.

Pusat edukasi menyediakan pencarian, thumbnail, kategori, dan halaman baca. Navbar publik menampilkan **Dashboard** ketika sesi aktif. Peta promosi diberi keterangan ilustrasi wilayah; kondisi pemantauan aktual dibuka melalui dashboard.

## Pemasangan dan akses offline

- **Pasang VECTOR.** Buka **Radar Petani → Kesiapan perangkat → Pasang VECTOR**. Chrome menampilkan dialog pemasangan jika tersedia. Di Safari iPhone atau iPad, buka **Bagikan → Tambahkan ke Layar Utama**, aktifkan **Buka sebagai App Web** jika muncul, lalu ketuk **Tambah**. Buka VECTOR dari ikon sebelum memilih **Siapkan offline** untuk menyimpan peta Karawang.
- **Simpan panduan.** Buka artikel terbit di **Pusat Edukasi** dan pilih **Simpan untuk offline**. Isi dan gambar dapat dibuka kembali melalui **Tersimpan offline**. Dari artikel yang sama, gunakan **Perbarui salinan offline** saat terhubung. Salinan dapat dihapus dari daftar panduan tersimpan.
- **Siapkan survei PPL.** Dari **Survei lapangan**, pilih **Siapkan survei offline** saat terhubung. Salinan mencakup survei yang belum ditutup dan lokasi petak peserta undangan di kecamatan survei, termasuk saat belum ada laporan. Buka **Tersimpan offline → Survei PPL** untuk membaca daftar, peta, dan koordinat di perangkat yang sama. Salinan tersedia hingga 72 jam atau sampai masa berlaku sesi berakhir, mana yang lebih dulu. Keluar atau berganti akun menghapus salinan terkait. Pembuatan dan penutupan survei serta pemeriksaan laporan dilakukan saat terhubung.

## Alur kerja sistem

1. Petani memilih atau memotret daun tanaman, lalu mencatat waktu pengamatan, gejala, dan lokasi.
2. Saat server dapat dihubungi, AI menganalisis foto dan mengisi **Komoditas** serta **Dugaan temuan** secara otomatis. Petani tetap bisa mengubah keduanya. Jika petani sudah mengubah isian saat analisis berjalan, isian itu dipertahankan dan hasil AI dapat diterapkan lewat **Gunakan saran AI**.
3. Setelah analisis selesai, petani bisa menyimpan laporan ke IndexedDB perangkat. Jika analisis gagal atau perangkat offline, petani bisa mengisi dan menyimpan laporan secara manual. Status **tersimpan di perangkat** belum berarti server sudah menerima laporan.
4. Sinkronisasi mengirim data dan foto menggunakan ID tetap. Setelah acknowledgement server, antrean lokal dihapus dan laporan tampil pada daftar diterima server.
5. Kesalahan validasi mempertahankan laporan dengan tombol **Perbaiki**. Kegagalan jaringan mempertahankan antrean untuk percobaan berikutnya.
6. PPL memeriksa foto, lokasi, gejala, dan informasi pendukung, lalu menetapkan hasil pemeriksaan serta catatan.
7. Hasil terverifikasi yang memenuhi aturan periode/kondisi masuk ke agregasi radar. Kemunculan klaster dapat menghasilkan peringatan untuk akun dengan petak terkait.

**Saran AI, laporan lokal, laporan diterima server, dan hasil verifikasi adalah status berbeda.**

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

- Git, Node.js `24.11+` dalam seri `24`, dan Bun `1.4.5` sesuai `package.json`.
- Docker Compose v2 dengan dukungan container Linux.
- Port `3000` (web) dan `5433` (PostgreSQL lokal) tersedia.

### Linux dan macOS

Clone project dan siapkan file environment:

```sh
git clone https://github.com/Alfian57/vector-web-private.git vector-web
cd vector-web
cp .env.example .env
```

### Windows (PowerShell)

Clone project dan siapkan file environment:

```powershell
git clone https://github.com/Alfian57/vector-web-private.git vector-web
Set-Location vector-web
Copy-Item .env.example .env
```

### Konfigurasi environment dan jalankan

Buat nilai acak terpisah untuk `POSTGRES_PASSWORD` dan `BETTER_AUTH_SECRET` dengan menjalankan perintah berikut dua kali:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Isi `POSTGRES_PASSWORD` dan `BETTER_AUTH_SECRET` di `.env`. Pertahankan `BETTER_AUTH_URL=http://localhost:3000` dan URL database dari templat. Aplikasi pada host menghubungi PostgreSQL melalui `127.0.0.1:5433`. Docker memakai kredensial yang sama dari `.env` dan mengganti alamat internal menjadi `db:5432`.

Worker memakai API publik Open-Meteo untuk mengambil data kelembapan serta kecepatan dan arah angin yang tampil di Radar dan beranda PPL. Akses gratis untuk penggunaan nonkomersial ini tidak memerlukan API key.

Di terminal proyek, pasang dependensi dan jalankan aplikasi:

```sh
bun install --frozen-lockfile
bun run dev:all
```

Perintah `dev:all` menyalakan PostGIS, menerapkan migrasi, dan mengisi data contoh jika belum ada akun. Perintah ini juga menjalankan Next.js dan worker. Biarkan terminal berjalan dan buka [http://localhost:3000](http://localhost:3000) setelah Next.js siap.

### Menjalankan hasil build

Setelah project selesai di-build dengan `bun run build`, jalankan perintah berikut dari folder proyek:

```sh
bun run start:all
```

Perintah ini memakai setup database yang sama dan menjalankan worker serta `next start` memakai hasil build. Hentikan `dev:all` terlebih dahulu agar port web tersedia.

### Menjalankan seluruh aplikasi dengan Docker

```sh
docker compose --env-file .env -f docker/compose.yaml up -d --build
```

Docker memakai alamat web dan volume PostgreSQL yang sama dengan `dev:all`. Hentikan aplikasi pada host sebelum menjalankan seluruh aplikasi di Docker. Untuk kembali ke mode host, hentikan service `app` dan `worker` di Docker.

## Seeder dan akun demo

Seeder menyiapkan tiga akun beserta avatar dan nomor WhatsApp terverifikasi, enam materi edukasi terbit dan satu draf, 59 laporan, delapan petak dan peringatan, satu survei lapangan, satu permintaan kelengkapan, serta riwayat tindak lanjut, verifikasi, dan penyaluran bantuan. Seluruh data ini digunakan untuk simulasi lomba.

Kata sandi awal semua akun demo adalah `password`.

| Peran  | Email               |
| ------ | ------------------- |
| Admin  | `admin@gmail.com`   |
| Petani | `petani@gmail.com`  |
| PPL    | `petugas@gmail.com` |

Login email akun demo tidak memerlukan Fonnte. Setup mengisi data contoh otomatis jika database belum berisi akun. Untuk melengkapi data contoh pada database yang sudah terisi, jalankan `bun run db:seed` dari host. Menjalankannya kembali mempertahankan kata sandi, koreksi laporan, dan ID data contoh yang sudah ada. Jika email atau nomor WhatsApp demo sudah dimiliki akun lain, seeder berhenti.

### Menyiapkan database penjurian 20–30 Desember 2026

Siapkan `vector_web_jury` dengan pengguna `vector_web_jury` di PostgreSQL/PostGIS melalui deployment VECTOR yang terlingkup. Simpan konfigurasi koneksi lama untuk pemulihan dan pertahankan database `vector_web`. Gunakan image yang sudah lulus CI dan arahkan proses inisialisasi ke database baru sebelum mengalihkan web dan worker.

Menjelang penjurian, arahkan `DATABASE_URL` ke database lomba yang kosong. Jalankan `bun scripts/setup-db.ts --jury` melalui deployment dengan `VEKTOR_ALLOW_REMOTE_DEMO_SEED=1` dan `VEKTOR_DATASET_ID=vector-web-jury-2026`. Perintah memeriksa target, menjalankan migrasi, memeriksa kelengkapan data, lalu mencatat keberhasilan seed di dalam transaksi. Percobaan berikutnya mempertahankan data yang telah diisi atau diubah juri. Database uji loopback bernama `vektor_test`, `vektor_test_seed`, atau `vektor_test_jury` juga dapat digunakan untuk gladi bersih dengan `VEKTOR_TEST_SEED_URL` yang sama dengan `DATABASE_URL`.

Setelah inisialisasi lulus, arahkan web dan worker ke `vector_web_jury` melalui `DATABASE_URL` dan gunakan `VEKTOR_DATASET_ID=vector-web-jury-2026`. Kosongkan `FONNTE_TOKEN` untuk lingkungan lomba. Masuk lewat email sebagai ketiga peran dan verifikasi Radar, laporan, peringatan, survei, serta draf edukasi. Gunakan database uji terpisah untuk gladi bersih yang mengubah laporan atau progres survei.

`VEKTOR_DATASET_ID` memberi PWA identitas untuk menyimpan draf dan salinan offline sesuai database aktif. Gunakan `vector-web` untuk database lama. Pemeriksaan wajib GitHub Actions, alur deployment production, dan daftar pengujian yang tersedia di repository dijelaskan di [panduan CI](docs/engineering/ci.md). Pengecekan pemasangan PWA di Android/iPhone ada di [checklist perangkat](docs/engineering/pwa-device-checklist.md).

Seed lomba memberi survei demo tenggat 14 hari sejak inisialisasi. Sampai waktu yang sama, Radar menyertakan temuan simulasi yang masih berada dalam jendela tujuh hari saat seed pertama. Laporan yang dibuat saat demo tetap mengikuti jendela tujuh hari berjalan.

## Menjalankan demo juri

Buka [http://localhost:3000](http://localhost:3000) dan gunakan akun demo di atas. Radar Petani menampilkan titik dan zona contoh yang tersedia di database. Isi `MAPTILER_API_KEY` di `.env` untuk memakai citra satelit.

1. Masuk sebagai Petani. Pilih **Jagung → Karat daun umum** untuk lima titik di Tempuran atau **Cabai → Embun tepung** untuk empat titik di Rengasdengklok. Buka daftar titik untuk membandingkan kipas, lingkaran, dan oval dengan arah berbeda. Detail menandai bentuk ini sebagai **Zona contoh**. **Antraknosa** tampil sebagai penanda tanpa zona angin.
2. Masuk sebagai PPL. Periksa laporan terbaru dari tiga komoditas, lalu buka peta, riwayat tindak lanjut, dan penyaluran bantuan jagung di Tempuran untuk melihat contoh pembatalan.
3. Buka **Survei lapangan** sebagai PPL dan pilih survei jagung Tempuran. Survei dimulai dengan **1 dari 3 petak dengan hasil terverifikasi**. Sebagai Petani, buka undangan melalui ikon lonceng selagi terhubung, pilih **Petak Jagung Tanggul Timur**, lalu simpan foto dan hasil **Tidak terlihat gejala** saat offline. Pulihkan koneksi dan verifikasi laporan itu sebagai PPL. Kemajuan menjadi **2 dari 3 petak dengan hasil terverifikasi**.
4. Buka notifikasi **Lengkapi laporan** sebagai Petani, baca permintaan PPL, lalu kirim catatan atau foto tambahan saat terhubung. Laporan yang sama kembali ke antrean PPL. Urutkan antrean dengan **Terbaru** atau **Terlama** untuk memperlihatkan lama laporan menunggu.
5. Masuk sebagai Admin. Buka draf panduan zona pantau di **Edukasi** dan riwayat penyiapannya di **Log aktivitas**.

Zona pantau memanjang ke arah tujuan angin terkini di Karawang, dengan jangkauan awal 150 m, 300 m, atau 500 m sesuai keparahan. Jangkauan pada sisi sebaliknya adalah sepertiga dari jangkauan awal. Jika angin tenang atau data angin tidak tersedia atau sudah berumur 45 menit, aplikasi menampilkan lingkaran tanpa arah. Detail titik menampilkan jarak terjauh ke temuan sejenis yang terverifikasi dalam tujuh hari terakhir dan berada dalam 1 km dari titik yang dipilih. Jarak antartemuan tidak menunjukkan penyebab atau jalur penularan.

Radar Petani menampilkan ringkasan kecamatan untuk laporan nyata. Koordinat laporan nyata tersedia pada peta PPL. Bentuk dan arah **Zona contoh** disimpan bersama laporan contoh di database.

## Sumber aset dan dokumentasi lanjutan

- [Peta Karawang dan lisensi](public/maps/README.md): Protomaps/OpenStreetMap dan batas kecamatan.
- [Thumbnail edukasi](public/education/thumbnails/README.md): sumber ilustrasi serta pengelolaan seed.
- [Aset model](models/plant-disease/README.md): asal checkpoint, manifest, dan status lisensi dari sumber proyek.
- Video hero memakai aset yang diberikan untuk VECTOR; cuplikan pertama tercatat berasal dari [Airlangga Jati di Pexels](https://www.pexels.com/video/asian-farmer-working-in-a-lush-green-paddy-field-40476024/).
- Foto persawahan demo berasal dari [Njc012 di Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Cikampek_Rice_field_in_west_Java,_Indonesia.jpg), dengan atribusi CC0 sebagaimana dicatat proyek. Versi lokal dikompresi menjadi WebP.
- Ilustrasi botanical, fitur, dan edukasi merupakan aset visual antarmuka; foto card laporan berasal dari laporan terkait.
- [Indeks dokumentasi](docs/README.md), [konteks proyek](docs/project/context.md), [workflow](docs/project/workflow.md), [kontrak dan privasi](docs/engineering/contracts.md), [aksesibilitas](docs/application/accessibility.md).
- [Blueprint konsep](docs/blueprint_konsep_radar_hama_tanaman_webgis_pwa_edge_ai.md) memuat rancangan awal. Source code dan kontrak aktual menjadi acuan kemampuan yang sudah tersedia.
