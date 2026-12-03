# Model klasifikasi tanaman

Model ONNX dan label map berasal dari commit `7db3388465f64919d72ce22b3e4092257cb3bf54` pada [Rafli0m/vector-AI](https://github.com/Rafli0m/vector-AI). `manifest.json` mencatat asal dan SHA-256 setiap aset runtime; job AI CI memeriksa digest tersebut.

`feature_centroids.f32` berisi matriks `centroids` dari `checkpoints/feature_centroids.npz`, dikonversi tanpa perubahan nilai dari float16 menjadi float32 little-endian, urutan baris, dengan bentuk 119 × 768. Runtime memuat aset ini dan `manifest.json` dengan digest centroid di direktori yang sama dengan model ONNX, termasuk ketika `PLANT_AI_MODEL_PATH` diatur. Ketiadaan atau kerusakan aset membuat layanan AI tidak tersedia, bukan menonaktifkan filter.

Saat mengganti model, perbarui ONNX, label map, centroid, commit sumber dan digest pada manifest. Pastikan label dan urutan kondisi cocok dengan `conditionIdsByCrop` di `lib/domain.ts`; uji runtime dan filter sebelum deployment. `.gitattributes` menjaga byte ONNX dan centroid serta akhir baris label map tetap konsisten.

Sumber model tidak menyertakan berkas lisensi yang dapat ditemukan pada checkout saat model ini dipaketkan. Pastikan hak redistribusi model ditetapkan sebelum mendistribusikan image atau repository di luar lingkup proyek.
