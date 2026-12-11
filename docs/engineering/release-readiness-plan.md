# Rencana pengujian kesiapan rilis VECTOR

## Tujuan dan ruang lingkup

Rencana ini mencakup delapan paket pengujian. Tiga paket pertama menutup celah smoke test production, skema PostgreSQL, dan upgrade penyimpanan offline. Lima berikutnya menguji image Docker rilis, pemulihan layanan, pemulihan database dan rollback image, PWA pada perangkat asli, serta beban penjurian.

Hasil akhirnya adalah rilis yang memeriksa database yang benar sebelum mengganti container, menjalankan image yang sama dengan image yang akan dipasang, dan membuktikan bahwa Petani, PPL, serta Admin bisa memakai API production setelah deploy. Simulasi kegagalan, penulisan data, pergantian database, dan uji beban berlangsung di lingkungan pengujian yang terisolasi.

Kasus acuan adalah Beranda dan status deploy yang sehat saat `/api/alerts` serta `/api/reports` mengembalikan `503` untuk pengguna masuk. Pemeriksaan deploy saat ini hanya memverifikasi Beranda dan SHA pada `/release.json`. CI aplikasi sudah memiliki tes API, migrasi, Playwright, serta antrean offline pada PostGIS disposable.

### Branch dan batas pekerjaan

- Lanjutkan di branch kerja yang sekarang bernama `feature/pwa-offline-access`. Nama yang disarankan saat implementasi adalah `feature/release-readiness-tests`. Gunakan `git branch -m feature/release-readiness-tests` dari branch aktif jika nama tujuan tersedia. Pertahankan semua perubahan PWA dan seeder, termasuk file yang belum dilacak Git.
- Kerjakan perubahan di repo `vector-web`. Gunakan entrypoint deployment yang sudah ada. Perubahan konfigurasi VPS dan kredensial GitHub environment adalah prasyarat operasional terpisah. Jika prasyaratnya belum tersedia, selesaikan implementasi dan gladi bersih lokal lalu laporkan bagian production yang tertunda.
- Tiga akun demo, kebijakan seed sekali, periode penjurian, dan perilaku prod untuk laporan tetap mengikuti kontrak proyek. Perubahan aplikasi dibatasi pada pemeriksaan kesiapan dan perbaikan regresi yang diperlukan oleh tes, terutama pemisahan data offline antar database.
- Periksa `AGENTS.md`, panduan proyek, dan dokumentasi Next.js versi terpasang sebelum mengubah kode. Ikuti aturan repo untuk commit, push, PR, dan merge.

## Lingkungan uji bersama

- Pertahankan runner yang sudah ada. Gunakan `bun test` untuk integrasi, Playwright untuk browser, dan Node/Bun plus Docker Compose untuk pengujian image. Gunakan PostgreSQL/PostGIS `postgis/postgis:17-3.5`, Node 24, dan Bun 1.4.5 sesuai repo. Mulai dari [matriks CI](ci.md).
- Tambahkan `tests/release/compose.yaml` dan satu runner `scripts/test-release.ts`. Runner menerima `--scenario image|recovery|rollback|load`, kandidat image melalui `VECTOR_TEST_IMAGE`, dan image sebelumnya melalui `VECTOR_TEST_PREVIOUS_IMAGE` untuk rollback serta pembandingan beban. Tambahkan skrip paket `test:release` yang meneruskan argumen ke runner ini.
- Gunakan project Compose baru dengan nama berawalan `vector-release-`, port web yang dibind ke `127.0.0.1`, volume sementara, dan file environment eksplisit di direktori temporer. Runner mengelola `db`, `setup`, `app`, serta `worker`. Image dan konfigurasi web serta worker harus sama. Validasi namespace project sebelum menjalankan penghentian layanan atau penghapusan volume. Bersihkan hanya resource project uji di blok `finally`.
- Untuk sebagian besar skenario, gunakan `db:5432/vektor` di jaringan Compose uji agar memakai jalur seed yang sudah didukung. Aktifkan alur lomba pada satu profil image dengan alias `postgres-db`, database dan role `vector_web_jury`, batas lomba 14 hari dari waktu tes, dan opt-in seed yang hanya dipasang pada proses setup. Pakai data seed dan artefak foto yang sudah ada. Kosongkan konfigurasi pengiriman WhatsApp dan Web Push di lab. Untuk loop cuaca, isi fixture `local_weather` yang masih segar sebelum startup dan sebelum setiap fase panjang. Pakai stub jika suatu skenario sengaja menguji kegagalan provider.
- Gunakan batas waktu dan polling kondisi yang dapat diamati. Simpan log bertahap, laporan tes, serta trace browser saat gagal. Catat nama skenario, SHA, digest, versi browser/runtime, dan hasil. Hindari menyertakan kata sandi, cookie, DSN, isi respons berisi data pengguna, dan foto laporan dalam artefak diagnostik.

## Tiga pengujian utama

### 1. Smoke test terautentikasi setelah deploy

**Lokasi.** Tambahkan `scripts/smoke-release.ts`, unit test untuk runner dengan server lokal, dan panggil runner dari `.github/workflows/publish-image.yml` setelah pemeriksaan `/release.json` yang sudah ada.

**Implementasi.**

1. Gunakan `SMOKE_BASE_URL` dan `SMOKE_EXPECTED_SHA` sebagai input runner. Pertahankan cek Beranda dan cocokkan `commit` pada `/release.json` dengan SHA yang dipasang. Jalankan tahap autentikasi setelah SHA benar agar kredensial tes dipakai untuk rilis yang tepat.
2. Login ketiga peran lewat `POST /api/auth/sign-in/email`. Kirim `Origin` asal situs, pakai cookie jar terpisah per peran, lalu validasi `GET /api/session` dengan `sessionSchema` dan peran yang diharapkan. Runner menerima origin HTTPS production yang tetap dan origin loopback untuk tes.
3. Simpan email dan kata sandi ketiga akun demo sebagai secrets environment GitHub `production`. Gunakan nama `SMOKE_FARMER_EMAIL`, `SMOKE_FARMER_PASSWORD`, `SMOKE_OFFICER_EMAIL`, `SMOKE_OFFICER_PASSWORD`, `SMOKE_ADMIN_EMAIL`, dan `SMOKE_ADMIN_PASSWORD`. Isi variabel environment `SMOKE_EXPECTED_DATASET` dengan `vector-web` untuk database lama atau `vector-web-jury-2026` untuk lomba. Cek keberadaan nilai sebelum pemanggilan SSH deploy. Cocokkan nilai dataset dengan header `X-Vektor-Dataset` dari sesi production. Gunakan tiga akun yang sudah disiapkan seeder.
4. Jalankan pemeriksaan berikut. Minta JSON, validasi dengan skema proyek yang sesuai, dan izinkan koleksi kosong jika bentuknya valid. Langkah login adalah satu-satunya operasi yang membuat sesi. Langkah sesudahnya memakai `GET`.

| Peran | Endpoint wajib |
| --- | --- |
| Petani | `/api/session`, `/api/radar`, `/api/alerts`, dan `/api/reports?page=0` |
| PPL | `/api/session`, `/api/ppl/surveys`, dan `/api/reports?scope=ppl&page=0` |
| Admin | `/api/session`, `/api/admin/overview`, dan `/api/admin/education?status=draft` |

5. Gunakan `sessionSchema`, `radarSnapshotSchema`, `reportPageResponseSchema`, `z.array(alertSchema)`, `surveyPageSchema`, dan `adminOverviewSchema`. Untuk daftar edukasi Admin, gunakan validator paging yang dipakai klien atau gunakan `educationArticleSummarySchema` untuk setiap `entries`, bersama tipe `hasMore` dan `totalPages` dari kontrak halaman.
6. Batas setiap permintaan 8 detik. Setelah login berhasil, retry `GET` maksimal tiga kali dengan jeda dua detik untuk timeout, `502`, `503`, atau `504`. Perlakukan `401`, `403`, redirect ke halaman masuk, respons HTML, dan payload yang salah sebagai kegagalan. Laporkan metode, path, peran, dan status tanpa body respons. Jika smoke gagal, job deploy harus gagal dengan informasi tahap yang jelas. Operator menggunakan prosedur pemulihan pada tes 6.

**Kriteria lulus.** Runner lokal lulus pada fixture sehat. Fixture dengan Beranda dan SHA yang benar tetapi `/api/alerts` atau `/api/reports` berulang kali mengembalikan `503` harus menghasilkan exit nonzero. Fixture dengan peran salah atau respons HTML juga gagal. Pada production, semua permintaan yang tercantum harus berhasil untuk SHA yang baru dilayani.

### 2. Pemeriksaan skema sebelum mengganti container

**Lokasi.** Ekstrak pemeriksaan ke `scripts/check-release-schema.ts`, panggil pemeriksa dari `scripts/migrate.ts`, dan perluas `tests/integration/migrations-seed.test.ts`. Helper rilis VPS sudah menjalankan `scripts/migrate.ts` dari image baru sebelum mengganti web dan worker.

**Implementasi.**

- Periksa database aktif sebelum `prisma migrate deploy` memakai client aplikasi yang sama. Cocokkan nama database dengan path pada `DATABASE_URL` dan `VEKTOR_EXPECTED_DATABASE` jika diisi. Saat memakai database lomba, wajibkan `VEKTOR_EXPECTED_DATABASE=vector_web_jury` dan `VEKTOR_DATASET_ID=vector-web-jury-2026`. Lanjutkan dengan pemeriksaan skema setelah migrasi berhasil dan sebelum upsert batas kecamatan. Catat pengaturan di `.env.example` serta prosedur rilis.
- Periksa PostGIS, status sukses `011_radar_demo_zones` pada `_prisma_migrations`, serta objek yang digunakan bersama oleh laporan, peringatan, survei, dan worker. Periksa `public.report_clarifications`, `public.surveys`, `public.survey_reports`, `public.alert_recipients`, dan `public.worker_job_status`. Periksa juga `public.alerts.survey_id`, `public.alerts.clarification_id`, `public.reports.crop`, `public.reports.evidence_revision`, `public.reports.resubmitted_at`, `public.reports.is_demo`, dan `public.reports.demo_zone`.
- Pastikan role aplikasi dapat membaca objek dengan probe tetap yang hanya menyentuh skema, misalnya `SELECT` atas kolom yang dipakai query produksi dengan `LIMIT 0`. Bedakan koneksi gagal, target salah, migrasi belum selesai, skema menyimpang, dan hak akses kurang. Keluarkan nama objek yang gagal secara terstruktur tanpa isi baris, DSN, atau secret. Exit nonzero bila pemeriksaan gagal. Gunakan upaya pemeriksaan kedua hanya untuk mengumpulkan diagnosis yang bebas data.
- Buat fixture drift pada database disposable. Terapkan seluruh migrasi sehingga `011` tercatat sukses, lalu ubah nama `report_clarifications` hanya pada database tes. Menjalankan migrasi lagi harus gagal pada pemeriksaan skema walau Prisma melaporkan bahwa migrasi sudah terpasang. Tambahkan kasus kolom hilang yang berdiri sendiri dan kasus `VEKTOR_EXPECTED_DATABASE` berbeda. Pulihkan objek pada fixture dan verifikasi probe kembali lulus.

**Kriteria lulus.** Database kosong setelah migrasi dan database legacy yang sudah di-upgrade lulus. Database drift dan target yang salah gagal dengan kategori yang spesifik. Helper rilis menerima exit nonzero sebelum `docker compose up`. Pembetulan drift dilakukan dengan migrasi maju setelah root cause dikonfirmasi. Skema dan data production berada di luar fixture kegagalan.

### 3. Upgrade PWA dan pergantian database pada origin yang sama

**Lokasi.** Tambahkan `tests/e2e/pwa-upgrade.spec.ts`. Gunakan alur dan assertion dari `tests/e2e/pwa-offline.spec.ts` serta fixture antrean dari harness offline. Kasus upgrade penyimpanan masuk CI Chromium normal. Kasus pergantian dua database dijalankan oleh lab image.

**Skenario wajib.**

1. Buat profil browser dengan schema IndexedDB versi 3, satu laporan tertunda beserta foto, dan satu peta lokal. Buka build baru pada database yang sama. Pastikan peta, foto, dan laporan tersedia. Pulihkan jaringan lalu pastikan laporan tercatat sekali, dan antrean baru berkurang setelah ada acknowledgement.
2. Gunakan satu profil browser Petani dan satu profil PPL pada database A. Simpan laporan dan salinan survei, lalu arahkan port loopback yang sama ke database B. Siapkan DB dan seeder untuk dua project Compose terpisah. Jalankan `app` dan `worker` dari satu project pada satu waktu. Gunakan akun demo dengan ID yang sama di kedua database. Pertahankan penyimpanan browser masing-masing profil. Ganti sesi server lewat login ulang di B tanpa aksi keluar yang bisa lebih dulu menghapus salinan lokal. Setelah pembacaan sesi dari B berhasil, pastikan laporan lama tidak terkirim ke B dan lokasi dari salinan PPL A tidak muncul sebagai data B. Uji lewat frontend dan satu permintaan dari klien lama tanpa header pengenal database.
3. Setelah pembacaan pertama dari B, aktifkan offline lagi. Pastikan profil melihat salinan B yang baru disimpan. Simpan laporan baru di B, sambungkan kembali, dan pastikan hanya laporan B yang masuk ke database B. Pada browser baru di B, peta dan panduan offline tetap bisa disiapkan. Tambahkan satu kasus sign-out lalu akses ulang agar perilaku penghapusan salinan pribadi tetap tercakup.

**Kontrak pemisahan yang dipakai bila tes mengungkap regresi.**

- Gunakan ID nonrahasia yang tetap per database, `VEKTOR_DATASET_ID`. Pilih `vector-web` untuk database lama dan `vector-web-jury-2026` untuk database lomba. ID tetap sama sepanjang deploy dan rollback image terhadap database yang sama. ID ini membedakan data lintas database. Hak akses tetap ditentukan sesi, peran, dan kepemilikan.
- Kirim ID melalui header `X-Vektor-Dataset` pada `GET /api/session` sambil mempertahankan bentuk JSON endpoint. Refaktor pembaca sesi klien dan worker secukupnya agar memperoleh header dari respons sukses. Pada klien baru yang membaca server lama tanpa header, petakan ke ID legacy `vector-web`. Cache sesi offline hanya dipakai untuk database yang terakhir berhasil dikenali perangkat.
- Tambahkan versi Dexie berikutnya dan beri `datasetId` pada akun tersimpan, antrean, riwayat pengiriman, snapshot Radar, serta salinan survei pribadi Petani dan PPL. Tandai data legacy tanpa tag sebagai `vector-web`. Tambahkan indeks jika diperlukan dan pertahankan primary key tabel yang sudah ada. Pertahankan Blob dan ID laporan, serta paket peta dan panduan publik yang sudah disimpan. Filter data pribadi dan proses klaim sinkronisasi berdasarkan dataset dan pemilik. Draf dari database lain tetap tersimpan dan diberi status terpisah di tampilan antrean. Snapshot yang dibuat ulang untuk akun atau topik sama boleh menggantikan salinan kedaluwarsa. Hindari reset IndexedDB atau penghapusan massal.
- Di database lomba, `POST /api/reports` memerlukan `X-Vektor-Dataset` yang sama dengan ID server. Respons untuk header kosong atau berbeda adalah `409` dengan kode `DATASET_CHANGED`. Pemroses antrean menangani kode itu sebagai pemisahan database dan mempertahankan draf. Jalur ini berbeda dari konflik ID laporan dan tidak membuat ID laporan baru. Untuk klien offline yang belum membuat permintaan setelah perpindahan server, batas kepastian dimulai pada pembacaan sesi sukses pertama.

**Kriteria lulus.** Draf lama tetap aman pada perangkat, laporan dari database aktif terkirim tepat sekali, dan pergantian database tidak membawa koordinat atau laporan lama ke konteks baru. Tes harus memeriksa isi database B selain tampilan browser. Pertahankan tes upgrade dan rollback pada profil yang sama untuk mendeteksi inkompatibilitas versi Dexie.

## Lima pengujian tambahan

### 4. Smoke test terhadap image Docker rilis

**Lokasi.** Tambahkan job `candidate-smoke` setelah `publish` di `.github/workflows/publish-image.yml`. Panggil `bun run test:release --scenario image`. Jadikan `deploy` bergantung pada kandidat yang lulus.

- Langkah `publish` menerbitkan tag commit untuk kandidat dan meneruskan digest. Jalankan Compose lab dengan `ghcr.io/alfian57/vector-web-production@<digest>` yang sama untuk web, setup, dan worker. Pertahankan pemeriksaan SHA `main` yang sudah ada dan kirim digest, bukan alias, ke deployment. Setelah smoke kandidat dan smoke production lulus, promosikan alias `latest` ke digest yang sama dan verifikasi hasilnya. Gunakan `docker buildx imagetools create --prefer-index=false` untuk penyalinan tag. [Dokumentasi Buildx](https://docs.docker.com/reference/cli/docker/buildx/imagetools/create/)
- Jalankan `scripts/setup-db.ts --jury` pada profil lab lomba dari dalam kandidat. Verifikasi tidak ada migrasi tertunda, marker seed selesai, dan tiga sesi demo benar. Cek ketiga peran dengan runner smoke pada tes 1. Pastikan persiapan media bisa menulis volume uploads sebagai pengguna `node` seperti di image rilis.
- Dari sesi Petani, jalankan satu inferensi nyata ke `/api/ai/predict` dengan `chili-observation.webp` yang dikonversi menjadi JPEG seperti `scripts/benchmark-plant-ai-http.ts`. Validasi kontrak respons dan model yang dilaporkan. Ambil paket peta melalui `/api/map-package` lalu verifikasi file lengkap dengan panjang yang dilaporkan dan awalan `PMTiles`. Cek akses manifest, ikon, `sw.js` dengan tipe JavaScript, dan registrasi service worker pada browser.
- Jalankan worker bersama web. Catat jumlah dari `radar_counts` untuk temuan dengan laporan demo terverifikasi, lalu ubah status satu laporan fixture pada DB lab menjadi `rejected` langsung lewat helper DB tes. Gunakan laporan yang tidak terhubung ke survei. Jalur langsung ini memastikan API peninjauan tidak menjalankan penghitungan Radar terlebih dahulu. Poll hingga jumlah turun satu dan `worker_job_status.last_success_at` untuk radar bergerak. Gunakan batas 90 detik dari perubahan fixture. Cek bahwa paket aset, model, dan proses worker benar-benar berfungsi sebagai bagian dari image.
- Tambahkan satu alur lintas fitur dalam smoke browser image. Admin menerbitkan draf demo dari staging, pengunjung membuka halaman artikel, menyimpannya, memutus koneksi, lalu membaca ulang artikel dan satu gambar. Pakai fixture dari suite publikasi Edukasi dan suite PWA. Pertahankan pemeriksaan penolakan akses draf melalui origin publik sebelum publikasi. Semua perubahan artikel hanya terjadi pada DB lab.

**Kriteria lulus.** Rilis menguji digest yang akan dipasang. Kegagalan runtime ONNX, aset, migrasi, atau worker menghentikan deploy. Kondisi image kandidat gagal harus meninggalkan `latest` pada image yang sebelumnya lolos.

### 5. Uji kegagalan dan pemulihan web, database, serta worker

**Lokasi.** `bun run test:release --scenario recovery`. Skenario default di workflow uji staging manual. Hubungkan ke gate rilis setelah fixture stabil dan dapat diulang.

1. Pada lab sehat, simpan satu laporan Petani secara offline dengan UUID fixture yang diketahui. Catat jumlah laporan dan jumlah baris terkirim untuk UUID itu.
2. Hentikan hanya service `db` di project lab, lalu pulihkan jaringan browser. Pemeriksaan positif sebelum gangguan harus sudah lulus. Selama DB terhenti, pastikan API privat yang membutuhkan DB menunjukkan kegagalan dependency yang terkendali, antrean masih memiliki foto, dan UI menunjukkan laporan belum terkirim. Gunakan status `503` untuk jalur yang saat ini dipetakan oleh penangan error aplikasi. Bedakan kegagalan DB dari browser yang sepenuhnya offline.
3. Pulihkan DB dan tunggu PostgreSQL menerima koneksi. Jalankan sinkronisasi ulang dari browser sesuai alur produk. Uji dua tab dari akun yang sama agar klaim IndexedDB dan idempotensi `POST /api/reports` berjalan bersama. Setelah lulus, tepat satu laporan harus tercatat dan antrean harus selesai. Pertahankan uji HTTP replay yang mengirim UUID sama dengan payload sama serta kasus payload berbeda yang menghasilkan konflik.
4. Pada fixture baru, restart `worker` dan `app` lewat Compose tanpa mengganti volume. Pastikan laporan yang menunggu bisa diproses setelah layanan kembali, status pekerjaan Radar kembali sukses, dan alert internal yang timbul dari perubahan klaster tidak berlipat. Untuk Web Push, gunakan fixture retry yang ada dan ukur bahwa status antrean serta inbox tetap konsisten. Pengiriman jaringan saat worker mati setelah mengirim dapat dicoba ulang oleh desain, jadi pengujian ini memeriksa konsistensi data internal dan idempotensi laporan.

**Kriteria lulus.** Setelah DB siap, endpoint baca kembali sehat dalam 30 detik, antrean laporan selesai dalam 90 detik, worker menunjukkan keberhasilan baru dalam 90 detik, dan pemeriksaan database membuktikan satu laporan untuk satu UUID. Saat gagal, laporan uji menandai tahap `gangguan`, `pulih`, atau `sinkronisasi` agar masalah bisa dilokalisasi.

### 6. Gladi restore dan kelayakan rollback image

**Lokasi.** `bun run test:release --scenario rollback` menggunakan `VECTOR_TEST_IMAGE` dan `VECTOR_TEST_PREVIOUS_IMAGE`, keduanya digest yang eksplisit. Jalankan manual sebelum rilis berisi migrasi atau menjelang penjurian.

- Gunakan dua database PostGIS disposable. Jalankan image sebelumnya pada database pertama, isi fixture, lalu tambahkan satu laporan, foto, progres survei, dan perubahan artikel yang dapat dikenali lewat ID. Simpan manifest kecil berisi ID fixture dan ringkasan yang diharapkan. Ambil dump format custom dengan `pg_dump -Fc` dari database fixture.
- Pulihkan dump ke database kedua dengan `pg_restore --exit-on-error --no-owner --no-privileges`, memakai tool PostgreSQL 17 dari container tes. Siapkan PostGIS di target dan gunakan role aplikasi yang ditentukan untuk pembacaan. Bandingkan catatan migrasi, ID laporan, digest foto, progres survei, dan status artikel dengan manifest fixture. Cek API dengan login terhadap database hasil restore.
- Terapkan migrasi kandidat pada database kedua melalui rute produksi, lalu buka kandidat dan verifikasi fixture. Tambahkan satu perubahan penilaian melalui kandidat. Coba jalankan image sebelumnya pada **database kedua yang sudah dimigrasikan**. Periksa smoke autentikasi, worker, serta kemampuan membaca perubahan terakhir kandidat tanpa merestore dump lagi.
- Jika kandidat mengubah penyimpanan browser, uji juga profil yang sudah pernah dibuka pada kandidat. Gunakan hasil tes 3 untuk menilai apakah image sebelumnya masih bisa mengakses IndexedDB dan apakah pemisahan dataset tetap berlaku. Klasifikasikan hasil sebagai `image-rollback-compatible` hanya jika web, worker, dan profil lama lulus. Jika gagal, tandai `forward-fix-required` dengan pemeriksaan yang gagal. Jika restore sendiri gagal, rehearsal gagal terlepas dari hasil rollback image.

**Kriteria lulus.** Restore berhasil dan manifest fixture cocok. Kompatibilitas rollback image dinilai terpisah dan tercatat. Jalur restore diperlakukan sebagai pemulihan ke waktu backup. Keputusan production tetap mengikuti prosedur operator dan mempertimbangkan data yang ditulis setelah backup.

### 7. Pengujian PWA pada Android dan iPhone asli

**Lokasi.** Tambahkan checklist manual di `docs/engineering/pwa-device-checklist.md`. Gunakan lingkungan staging HTTPS yang sudah berisi data demo dan menampilkan SHA kandidat.

- Android memakai Chrome. iPhone memakai Safari. Catat model perangkat, versi OS/browser, SHA, dan hasil tiap langkah. Jalankan sekali dengan profil bersih, lalu ulangi skenario antrean dan pembaruan dengan PWA yang sudah dipasang. Chromium dengan user-agent iPhone dan smoke WebKit tetap menjadi pemeriksaan CI yang ada.
- Buka Radar Petani, pasang lewat dialog browser atau panduan Safari, lalu buka dari ikon. Uji bahwa ikon membuka VECTOR dalam mode aplikasi dan ajakan pasang tersembunyi pada mode itu.
- Dari PWA terpasang, siapkan peta dan simpan satu panduan bergambar. Putuskan jaringan, tutup app, buka dari ikon, baca gambar panduan, buka peta, dan buat satu laporan. Validasi status tersimpan di perangkat. Sambungkan kembali dan buka app di foreground. Periksa laporan diterima tepat sekali. Pada Safari, lakukan persiapan offline dari app terpasang karena penyimpanannya terpisah dari tab asal. [Penyimpanan Home Screen di WebKit](https://webkit.org/blog/14787/webkit-features-in-safari-17-2/)
- Login sebagai PPL pada staging dan simpan survei. Saat offline, lihat peta dan koordinat. Setelah kembali online, keluar lalu masuk sebagai peran lain. Salinan pribadi PPL harus tersembunyi. Jalankan tes upgrade dengan service worker versi sebelumnya dan satu draf tertunda sesuai tes 3.

**Kriteria lulus.** Semua langkah selesai pada kedua platform dengan bukti minimal berupa versi perangkat, SHA, dan status per langkah. Simpan tangkapan layar hanya jika diperlukan untuk diagnosis. Jika satu perangkat belum tersedia, beri status `belum diuji di perangkat` pada platform itu.

### 8. Uji beban campuran dan stabilitas

**Lokasi.** `bun run test:release --scenario load`. Gunakan Bun dan API langsung untuk generator beban, serta kumpulkan status container dari Compose. Pakai digest tetap untuk setiap image, dengan fixture dan runner yang sama saat membandingkan baseline dan kandidat. Jalankan hanya pada lab loopback.

- Isi database lab dari seed dan buat sesi pengujian sebelum pengukuran agar rate limiter login terpisah dari pengukuran beban. Setiap klien virtual memakai sesi sendiri. Beban baca mencampur Radar, peringatan, riwayat laporan, daftar survei, dan ringkasan Admin. Jalankan skenario tulis kecil dengan UUID baru untuk menyimpan laporan dan memeriksa idempotensi. Selama fase beban, batasi inferensi latar hingga dua request aktif dan operasikan worker seperti biasa.
- Pada setiap push, gunakan profil `quick`: baseline dan kandidat masing-masing satu putaran pada 2, 4, dan 8 klien virtual dengan pengukuran 60 detik per tingkat, lalu satu soak 3 menit pada kandidat. Profil ini ditujukan untuk menangkap kegagalan dasar dan regresi besar; p95 satu putaran lebih berisik.
- Sebelum rilis, pilih `full` pada `workflow_dispatch` untuk mengukur baseline dan kandidat secara berurutan. Ambil tiga putaran per image pada 2, 4, dan 8 klien dengan pengukuran 90 detik per tingkat, lalu satu soak 10 menit per image. Beri jeda sekitar satu detik antarpanggilan per klien baca. Gunakan foto fixture benchmark yang sudah ada. Pisahkan permintaan pertama ONNX dari pengukuran hangat.
- Simpan jumlah request per endpoint, p50/p95/p99, jumlah 5xx dan timeout, CPU dan memori web/worker/PostGIS, jumlah restart, panjang antrean, serta waktu hingga antrean terselesaikan. Catat versi host, batas CPU/memori, SHA, dan digest. Laporkan median dari tiga p95 per kelompok endpoint.
- Syarat untuk lab sehat adalah nol 5xx dan timeout tak terduga, nol restart/OOM, nol laporan rangkap, dan antrean terselesaikan dalam 90 detik setelah beban selesai. Untuk perbandingan, tandai regresi bila p95 baca kandidat lebih lambat dari `maksimal(baseline × 1,25, baseline + 150 ms)`, atau p95 inferensi hangat lebih lambat dari `maksimal(baseline × 1,25, baseline + 500 ms)`. Perbandingan latensi membutuhkan baseline valid. Jika belum ada, laporkan hasil sebagai pengukuran awal dan nilai syarat integritas serta ketersediaan secara terpisah.

**Kriteria lulus.** Profil `quick` memenuhi syarat integritas dan ketersediaan serta selesai tanpa 5xx, timeout, laporan rangkap, atau restart/OOM. Profil `full` juga memenuhi syarat tersebut dan laporannya menampilkan baseline yang dipakai serta menandai regresi secara eksplisit. Hasil pengukuran ini adalah target lab untuk penjurian, sehingga uji ketahanan otomatis tidak mengirim beban ke situs publik.

## Urutan implementasi dan kriteria selesai

1. Mulai dengan tes 2 dan tes 1. Buat kasus negatif drift dan Beranda-hijau/API-503 terlebih dahulu. Jalankan subset `api-migrations` dan integrasi smoke sebelum menyambungkannya ke workflow rilis.
2. Buat fixture IndexedDB lama dari tes 3 dan fondasi lab Compose, lalu tambahkan pergantian dua database. Terapkan pemisahan dataset bila fixture gagal. Verifikasi akun berbeda, sign-out, antrean kosong, antrean lama, dan retry normal. Tambahkan konfigurasi dataset ke dokumen penjurian.
3. Selesaikan runner image dan tes 4 pada lab yang sama, kemudian gunakan lab itu untuk tes 5, 6, dan 8. Jalankan tes 7 dengan build kandidat di staging HTTPS.
4. Hubungkan gate image ke workflow rilis, lalu hubungkan smoke production setelah pemeriksaan SHA. Dokumentasikan secret yang perlu diisi, `VEKTOR_DATASET_ID`, `VEKTOR_EXPECTED_DATABASE`, semua perintah runner, dan lokasi artefak di [CI](ci.md). Pertahankan kategori dan cakupan tes yang sudah ada.
5. Jalankan suite relevan secara terpisah terlebih dahulu, lalu verifikasi lint, typecheck, unit, integrasi, build, serta Playwright sesuai `docs/project/workflow.md`. Untuk job migrasi, beri waktu lebih panjang hanya pada tes fixture yang memang membuat beberapa database jika terbukti melebihi batas default 45 detik. Pelihara batas waktu per langkah agar kegagalan tetap terdeteksi.

### Perintah verifikasi lokal setelah implementasi

```sh
VEKTOR_TEST_INTEGRATION_STAGE=api-migrations bun run test:integration
VEKTOR_TEST_INTEGRATION_STAGE=offline bun run test:integration
bun run test
bun run lint
bun run typecheck
bun run build
```

Jalankan Playwright terhadap origin loopback dengan aplikasi sehat dan seed disposable. Isi `E2E_BASE_URL` sesuai port lab. Untuk skenario image gunakan `VECTOR_TEST_IMAGE` yang menunjuk ke image yang tersedia. Tambahkan `VECTOR_TEST_PREVIOUS_IMAGE` sebelum menjalankan `rollback` atau pembandingan `load`.

```sh
bun run test:e2e --project=chromium tests/e2e/pwa-upgrade.spec.ts
bun run test:release --scenario image
bun run test:release --scenario recovery
bun run test:release --scenario rollback
bun run test:release --scenario load
```

Pekerjaan dinyatakan lengkap jika delapan paket punya skenario, kriteria lulus, dan hasil yang tercatat. Release readiness production baru dinyatakan lulus setelah digest kandidat, preflight database tujuan, dan smoke terautentikasi pada SHA terpasang hijau. Jika akses Docker, staging, perangkat fisik, atau secret production belum tersedia, laporkan skenario yang tertunda berikut hambatan spesifiknya. Sertakan SHA, digest, perintah yang benar-benar dijalankan, dan artefak bersih yang mendukung laporan akhir.
