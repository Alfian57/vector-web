# Pengujian AI tanaman

Panduan ini mencakup runtime ONNX yang dipakai VEKTOR, alur laporan, evaluasi model, dan persiapan pilot. Evaluasi angka pada test split tidak menggantikan pengujian foto lapangan.

Inferensi ONNX berjalan pada satu thread worker per proses aplikasi. Permintaan inferensi tetap dilayani bergiliran, sementara server dapat menangani sesi dan permintaan lain. Paket server memerlukan `lib/server/plant-ai-worker.mjs` beserta dependency native ONNX.

## Pemeriksaan otomatis

Jalankan dari root `vector-web`:

| Perintah | Cakupan | Prasyarat |
|---|---|---|
| `bun run test:ai` | Memuat ONNX di ONNX Runtime CPU, mencoba JPEG/PNG/WebP dan input rusak, memeriksa bentuk keluaran filter foto, serta HMAC bukti yang terikat ke foto dan pemilik. | Model dan label map terikat versi di `models/plant-disease`; ONNX Runtime CPU tersedia dari dependency proyek. |
| `bun run test:integration` | Tes API nyata untuk akses Petani/PPL, format dan ukuran file, prediksi konkuren, bukti laporan, ownership, laporan tanpa AI valid, dan keputusan PPL. Runner juga menjalankan tes browser form AI dengan endpoint tiruan. | Docker, PostGIS, dan Chromium tersedia. Runner memakai database test disposable, bukan database pengembangan. |
| `bun run test:e2e` | Tes browser dengan respons AI tiruan mencakup pengisian komoditas dan dugaan temuan, perubahan manual selama analisis, penggantian foto, serta alur manual saat AI gagal atau perangkat offline. | Server E2E, akun/database test, serta stub Fonnte mengikuti konfigurasi test di repository. Tes ini tidak dijalankan oleh GitHub Actions. |

Untuk mengulang satu tahap, gunakan `VEKTOR_TEST_INTEGRATION_STAGE=api-auth-profile`, `api-reports-radar`, `api-admin-aid`, `api-alerts-ai`, `api-migrations`, `offline`, atau `ai-browser` sebelum `bun run test:integration`. Setiap job CI memulai database disposable sendiri. Default lokal `all` menjalankan seluruh tahap yang tersedia.

`test:ai` memakai model repository dan tidak memerlukan dataset training. Tes E2E menyimulasikan respons endpoint supaya hasil UI stabil; tes integrasi memanggil ONNX sebenarnya.

## Evaluasi terlabel pada test split

Evaluator `bun run ai:evaluate` memakai pipeline preprocessing dan crop-routing server, bukan hasil PyTorch yang disimpan sebelumnya. Dataset perlu disediakan pada struktur berikut:

```text
dataset_split/
  chili/test/<condition>/*.{jpg,jpeg,png,webp}
  corn/test/<condition>/*.{jpg,jpeg,png,webp}
  rice/test/<condition>/*.{jpg,jpeg,png,webp}
```

Jalankan evaluasi penuh dengan:

```sh
PLANT_AI_TEST_DATA_DIR=/path/to/dataset_split \
PLANT_AI_EVALUATION_OUT=artifacts/plant-ai-evaluation.json \
bun run ai:evaluate
```

Setiap kelas model harus punya folder dan minimal satu foto. Evaluator gagal jika ada folder kelas yang hilang, format yang tidak didukung, foto melebihi batas layanan 1,5 MB, atau hash model berubah ketika proses berjalan. `PLANT_AI_TEST_LIMIT_PER_CLASS=1` berguna untuk smoke test evaluator saja; output ditandai `smoke-limited` dan tidak boleh dipakai sebagai hasil mutu model.

Laporan menghitung jumlah foto yang ditolak dan diterima. Metrik berikut hanya mencakup foto yang diterima, sehingga tidak menggambarkan kinerja seluruh test split:


- akurasi crop, akurasi joint crop-kondisi, dan recall top-3 joint beserta interval Wilson 95%;
- mean macro-F1 end-to-end atas 77 pasangan crop-kondisi, interval bootstrap terstratifikasi dengan seed tetap, precision/recall/F1 serta jumlah sampel per kelas;
- confusion matrix crop dan joint crop-kondisi;
- ECE dan bin confidence untuk crop serta kondisi. Bin kondisi yang hanya memakai sampel dengan crop benar mengukur kondisi bersyarat. ECE `jointScore` memakai perkalian dua confidence sebagai diagnostik; jangan anggap perkalian itu probabilitas joint terkalibrasi;
- latensi inference pertama (termasuk pemuatan model), latensi warm, dan pemakaian memori proses.

Test split proyek berisi 6.693 foto dan metrik lama tersedia di `../vector-ai/checkpoints/test_evaluation.json`. Evaluator Python lama menghitung metrik kondisi per crop menggunakan crop acuan yang benar. Karena aplikasi memilih condition head memakai crop prediksi, angka macro-F1 lama itu bukan macro-F1 end-to-end; bandingkan `jointAccuracy` dan hasil evaluator ini secara terpisah.

Jangan memakai test split untuk memilih threshold atau mengubah model. Gunakan validation split untuk keputusan pengembangan, lalu bekukan model dan ukur sekali pada test split.

## Pemeriksaan preprocessing

Perbandingan tensor server dengan transformasi validasi PyTorch dapat dijalankan menggunakan Python environment milik `vector-ai` yang memasang PyTorch, torchvision, Pillow, dan NumPy:

```sh
python scripts/compare-plant-ai-preprocessing.py path/to/photo.jpg
```

Skrip melaporkan selisih maksimum, p99, rata-rata, dan persetujuan nilai tensor. Label map diambil dari repository. Kode transformasi PyTorch pembanding memerlukan checkout sumber `vector-ai`; atur `VECTOR_AI_SOURCE_DIR` jika lokasinya bukan `../vector-ai`. Tetapkan `PLANT_AI_PREPROCESS_MAX_ABS_ERROR` setelah mengevaluasi toleransi yang sesuai untuk resize Pillow/Sharp; jangan menyalin batas numerik tanpa memeriksa perbedaan hasil pada foto representatif. Uji beberapa rasio aspek dan orientasi EXIF, bukan hanya satu gambar.

## Foto luar domain

Letakkan foto bukan sasaran—misalnya tanaman lain, objek non-tanaman, gambar buram, gelap, atau daun yang tertutup—di satu folder atau subfolder. Jalankan:

```sh
PLANT_AI_OOD_DATA_DIR=path/to/ood-photos \
PLANT_AI_OOD_OUT=artifacts/plant-ai-ood.json \
bun run ai:evaluate:ood
```

Laporan menghitung foto yang ditolak dan distribusi score foto yang diterima, tanpa nama berkas. Ini bukan evaluasi akurasi. Filter memakai detail gambar, transparansi, confidence, dan kemiripan fitur; filter tidak menjamin semua gambar di luar domain atau foto buram akan ditolak.

## Kecepatan

`bun run ai:benchmark` mengukur cold start serta inferensi in-process pada foto tanaman bawaan atau foto yang diberikan sebagai argumen. Ini mengisolasi Sharp dan ONNX, tetapi tidak menghitung HTTP, autentikasi, multipart, atau jaringan.

Untuk mengukur endpoint lengkap, jalankan server lokal/staging yang memakai model produksi dan akun Petani test, lalu atur `PLANT_AI_BENCH_URL`, `PLANT_AI_BENCH_COOKIE`, dan `PLANT_AI_BENCH_IMAGE`, kemudian jalankan `bun run ai:benchmark:http`. Gunakan cookie sesi singkat khusus test, jangan jalankan beban uji pada produksi, dan jangan menaruh cookie dalam log atau laporan. Perintah mencatat latensi pertama, p50/p95/p99, concurrency, serta penggunaan memori klien; jarak jaringan eksternal tetap tidak tercakup.

Tetapkan target latensi dan concurrency sebelum pilot berdasarkan server yang akan dipakai. Laporkan hasil cold dan warm secara terpisah; satu nilai rata-rata tidak cukup untuk menetapkan kapasitas.

## Evaluasi lapangan dan kriteria pilot

Dataset lapangan belum tersedia di repository. Sebelum memakai AI dalam pilot:

1. Ambil foto dengan persetujuan pemilik, hilangkan identitas pribadi, dan pisahkan menurut petak/tanaman atau sesi sehingga gambar yang hampir sama tidak bocor ke train dan test.
2. Minta ahli memberi label tanpa melihat prediksi. Adjudikasi perbedaan anotasi dan catat jumlah sampel per crop-kondisi. Sertakan gambar kondisi sehat, gejala mirip, tahap tanaman berbeda, kualitas kamera/pencahayaan berbeda, serta contoh di luar domain.
3. Bekukan model, label map, preprocessing, dan aturan crop-routing sebelum evaluasi. Laporkan akurasi joint, macro-F1 end-to-end, top-3 recall, precision/recall kelas, calibration bins, interval kepercayaan, latensi, serta tingkat override PPL.
4. Tetapkan batas penerimaan per crop dan kelas berisiko bersama agronom sebelum membuka hasil. Jangan hanya memakai akurasi gabungan: dataset tidak seimbang dapat menyembunyikan kelas langka yang gagal.
5. Mulai dengan pilot terbatas. Prediksi tetap saran; keputusan PPL yang diverifikasi menjadi label evaluasi, dan laporan yang belum diverifikasi tidak dipakai sebagai ground truth.

Uji UI juga harus memastikan offline masih mendukung laporan manual, saran tidak mengubah form tanpa pilihan petani, kegagalan layanan tidak menggagalkan laporan manual, dan hanya temuan PPL terverifikasi yang memengaruhi radar.
