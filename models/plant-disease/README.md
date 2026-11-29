# Model klasifikasi tanaman

Model ONNX dan label map di direktori ini adalah versi yang dipakai runtime AI VECTOR. Berkas disalin dari commit `a0e2441ff00b396f8a96247bb15b4e63a10ddb7d` pada [Rafli0m/vector-AI](https://github.com/Rafli0m/vector-AI). `manifest.json` mencatat asal serta SHA-256 untuk kedua berkas; job AI CI memverifikasi digest tersebut.

Saat mengganti model, salin ONNX dan label map baru ke direktori ini, perbarui commit sumber dan digest pada manifest, lalu jalankan `bun run test:ai` di GitHub Actions. Perubahan label atau urutan kondisi juga harus cocok dengan kontrak `conditionIdsByCrop` di `lib/domain.ts`.

`.gitattributes` mempertahankan ONNX sebagai berkas biner dan mengunci akhir baris label map ke LF agar SHA-256 sesuai manifest pada checkout Windows maupun Linux.

Sumber model tidak menyertakan berkas lisensi yang dapat ditemukan pada checkout saat model ini dipaketkan. Pastikan hak redistribusi model ditetapkan sebelum mendistribusikan image atau repository di luar lingkup proyek.
