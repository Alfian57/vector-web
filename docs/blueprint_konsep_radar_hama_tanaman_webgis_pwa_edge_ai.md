# Blueprint Konsep Aplikasi Web: Radar Hama Tanaman (*Crop Epidemic & Vector Tracker*)

* **Tema Lomba:** *Empowering Innovation Through Technology*
* **Subtema:** Pertanian dan Ketahanan Pangan
* **Pendekatan Teknologi:** ONNX Runtime pada server Next.js, WebGIS (PostGIS & MapLibre GL), Offline-First Progressive Web App (PWA), dan data meteorologi Karawang
* **Nama Aplikasi:** VECTOR (Vegetation Epidemic & Crop Threat Observation Radar)

---

## 1. Latar Belakang & Rumusan Masalah

### A. Permasalahan Nyata di Lapangan
Serangan Organisme Pengganggu Tumbuhan (OPT) seperti wereng batang cokelat (*Nilaparvata lugens*), blas daun (*Pyricularia oryzae*), dan hawar daun bakteri pada tanaman pangan sering kali menyebabkan penurunan produktivitas hingga gagal panen (puso). Permasalahan utama dalam pengendalian OPT di tingkat petani meliputi:
1. **Keterlambatan Deteksi & Pelaporan:** Petani kerap kesulitan mengidentifikasi gejala awal penyakit tanaman secara akurat dan baru melapor ke Petugas Penyuluh Lapangan (PPL) ketika serangan sudah meluas.
2. **Aplikasi Diagnosis yang Terisolasi:** Solusi identifikasi penyakit berbasis kamera yang ada saat ini hanya memberikan hasil secara individual di ponsel masing-masing pengguna tanpa memetakan risiko penularan ke lahan sekitar.
3. **Pengabaian Faktor Meteorologi (Angin):** Spora jamur patogen dan hama vektor menyebar mengikuti arah serta kecepatan angin dalam hitungan hari, sehingga petani di jalur hilir angin tidak memiliki peringatan dini.
4. **Keterbatasan Infrastruktur Internet (*Blank Spot*):** Lahan persawahan dan perkebunan umumnya memiliki koneksi internet yang tidak stabil, membuat aplikasi berbasis *cloud* murni sulit digunakan langsung di lapangan.

### B. Rujukan & Landasan Argumentasi Proposal
* **Direktorat Perlindungan Tanaman Pangan, Kementerian Pertanian RI:** Data statistik luas tambah serangan OPT utama (padi dan palawija) serta dampak kerugian produksi nasional.
* **Badan Pusat Statistik (BPS):** Statistik luas panen, produktivitas komoditas pangan utama, dan profil petani di Indonesia.
* **Jurnal Agronomi & Fitopatologi:** Kajian ilmiah mengenai mekanisme dispersi spora patogen tanaman berbasis arah dan kecepatan angin (*aerobiology*).

---

## 2. Solusi yang Ditawarkan (*Value Proposition*)

Membangun platform **Radar Hama Tanaman**, sebuah sistem pemantauan pertanian berbasis komunitas. Petani dapat mengirim laporan dari ponsel, mendapat saran klasifikasi foto ketika terhubung ke internet, dan melihat temuan terverifikasi pada radar. PWA tetap menerima laporan manual tanpa koneksi dan menyinkronkannya kemudian.

---

## 3. Arsitektur Teknologi (Sinergi 4 Pilar Utama)

### A. Model klasifikasi tanaman dan kondisi
Implementasi saat ini memakai model multi-head **ConvNeXt-Tiny**, bukan model Edge AI di browser. Bobot tersedia di checkout sibling `../vector-ai` dan dipanggil server Next.js melalui `onnxruntime-node` dengan CPU provider.

* **Arsitektur keluaran:** satu backbone ConvNeXt-Tiny berbobot awal ImageNet, satu *crop head* untuk cabai (`chili`), jagung (`corn`), dan padi (`rice`), serta tiga *condition head* terpisah yang masing-masing mengeluarkan 18, 15, dan 44 kelas kondisi (77 kelas keseluruhan).
* **Prosedur training:** 66.858 gambar (53.472 train, 6.693 validation, 6.693 test); augmentasi crop acak, flip, rotasi dan perubahan warna; *WeightedRandomSampler* dengan eksponen inverse-frequency `alpha=0.5`; bobot loss kelas minoritas `alpha=0.25`. Loss menggabungkan 0,5 kali cross-entropy tanaman (label smoothing 0,05) dengan cross-entropy kondisi (label smoothing 0,1). Satu epoch awal backbone dibekukan, lalu fine-tuning memakai AdamW, cosine learning-rate schedule, dan early stopping patience 4. Checkpoint terbaik dipilih berdasarkan rata-rata macro-F1 validasi; checkpoint model yang disediakan berasal dari epoch 11, dari maksimal 15 epoch. Rincian pipeline ada di `../vector-ai/README_TRAINING.md`.
* **Preprocessing inferensi:** koreksi orientasi foto, resize sisi pendek ke 1,14 kali ukuran masukan, center crop, normalisasi ImageNet, lalu tensor NCHW. Input layanan web dibatasi 1,5 MB dan diterima sebagai JPEG, PNG, atau WebP.
* **Pemilihan prediksi:** sistem memilih tanaman dengan probabilitas tertinggi, lalu menjalankan softmax pada *condition head* tanaman tersebut. Jika confidence kondisi di bawah 75%, UI menampilkan tiga kandidat. Nilai ini belum dikalibrasi. Filter menolak sebagian gambar yang tidak sesuai, tetapi tidak menjamin semua foto buram, objek lain, atau tanaman yang tidak dikenali akan ditolak.
* **Batas peran AI:** hasil model hanya saran. Petani memilih sendiri apakah akan memakai saran itu; PPL memeriksa dan menetapkan komoditas serta temuan verifikasi. Foto, versi hash model, probabilitas tanaman/kondisi, dan kandidat AI disimpan terpisah dari dugaan petani agar tidak mengubah keputusan verifikasi.
* **Ketersediaan:** inferensi perlu koneksi ke server. Saat offline, pengguna tetap dapat membuat laporan manual; AI tidak berjalan di browser.

Metrik test yang disertakan dalam repository model: akurasi tanaman 98,92%, akurasi gabungan tanaman-kondisi 88,41%, dan mean macro-F1 0,8381. Macro-F1 per tanaman: cabai 0,7754, jagung 0,8990, padi 0,8398. Angka tersebut adalah evaluasi pada test split proyek model, bukan jaminan performa untuk foto lapangan Karawang. Model ONNX berbobot FP16 berukuran sekitar 53 MB; latensi server dan perangkat pilot belum diukur.

### B. WebGIS & Simulasi Sebaran Berbasis Angin
Menyajikan visualisasi spasial aktif menggunakan **MapLibre GL JS** di sisi klien dan **PostgreSQL + PostGIS** di sisi server:
* **Yang tersedia:** `ST_ClusterDBSCAN` mengelompokkan laporan terverifikasi menurut komoditas dan temuan dalam UTM zona 48S, radius 500 meter, minimum 3 laporan, dan jendela 7 hari. Radar dapat difilter menurut komoditas dan temuan.
* **Zona pantau searah angin** tersedia pada titik karat daun umum jagung dan embun tepung cabai yang terverifikasi. Peta menggambar zona membulat yang memanjang ke arah tujuan angin Karawang saat ini. Detail titik menampilkan jangkauan awal menurut keparahan dan jarak antartemuan terverifikasi secara terpisah.

### C. Offline-First Progressive Web App (PWA)
Menjamin keandalan operasional di area pertanian minim sinyal:
* **Local Storage & Antrean Sinkronisasi:** Laporan manual, foto terkompresi, dugaan komoditas/kondisi, dan koordinat disimpan di **IndexedDB** (via *Dexie.js*). Saran AI yang sudah didapat saat online ikut tersimpan sebagai metadata terpisah. Foto baru yang dipilih saat offline tidak dapat dianalisis sampai koneksi tersedia.
* **Caching Peta & Aset:** *Service Worker* menyimpan aset antarmuka serta *vector tiles* peta wilayah lokal sehingga radar tetap dapat dibuka tanpa internet.
* **Sinkronisasi & notifikasi:** Antrean dikirim ketika koneksi pulih atau aplikasi dibuka. Notifikasi dikirim untuk klaster terverifikasi baru di kecamatan petak pantauan. Peringatan berdasarkan kerucut angin belum tersedia.

### D. Integrasi Data Meteorologi & Real-Time Command Center
* **Integrasi API Cuaca:** Worker mengambil kecepatan dan arah angin serta kelembapan dari Open-Meteo. Radar memakai arah angin untuk menentukan arah pengecekan lapangan dan menampilkan lingkaran pantau jika angin tenang atau data sudah kedaluwarsa.
* **Dasbor:** PPL melihat antrean laporan dan agregat radar melalui API aplikasi. Pembaruan push, SSE, dan WebSockets belum diterapkan.

---

## 4. Alur Pengguna (*User Journey*) & Fitur Utama

| Peran Pengguna | Alur Aktivitas di Aplikasi | Manfaat Utama |
| :--- | :--- | :--- |
| **Petani / Pengamat Lapangan** | 1. Membuka PWA dan memilih komoditas.<br>2. Memotret tanaman; saat online aplikasi menawarkan klasifikasi model sebagai saran.<br>3. Memakai saran atau memasukkan temuan manual, lalu mengirim laporan; saat offline laporan masuk antrean perangkat.<br>4. Menandai lokasi dan menunggu verifikasi PPL. | Membuat laporan lapangan dengan atau tanpa saran model, tanpa menjadikan prediksi otomatis sebagai diagnosis final. |
| **Petugas PPL / Dinas Pertanian** | 1. Memantau peta dan klaster per komoditas/kondisi.<br>2. Memeriksa foto, saran model, lokasi, dan catatan petani.<br>3. Menetapkan komoditas, temuan, dan tingkat keparahan terverifikasi.<br>4. Menindaklanjuti laporan serta mengalokasikan bantuan OPT. | Memakai laporan yang telah diperiksa untuk memandu pemantauan dan penyuluhan. |

---

## 5. Metrik Evaluasi & Indikator Keberhasilan Prototipe

* **Evaluasi model yang tersedia:** test split mencatat akurasi gabungan 88,41% dan mean macro-F1 0,8381. Performa tiap komoditas berbeda, dan beberapa kelas minoritas masih memiliki F1 rendah; lihat `vector-ai/checkpoints/test_evaluation.json`.
* **Target pilot yang belum diukur:** ukur latensi ONNX di server produksi dan kualitas prediksi pada foto lapangan Karawang sebelum menentukan batas layanan.
* **Keandalan offline:** laporan manual dan sinkronisasinya didukung saat offline. Inferensi foto memerlukan jaringan; dukungan AI offline merupakan pengembangan terpisah.
* **Pemetaan:** verifikasi, agregasi klaster, dan pengukuran jarak antartemuan berjalan pada backend. Zona pantau angin membantu PPL memilih arah pengecekan.

## 6. Kandidat pengembangan untuk demo juri

VECTOR saat ini disiapkan untuk demonstrasi kepada juri. Ringkasan radar dan perhitungan klaster menggunakan data contoh bersama laporan baru agar juri bisa melihat suatu laporan masuk ke alur yang sudah memiliki temuan dan klaster. Skenario Tempuran bisa dimulai dari klaster contoh yang tersedia. [Panduan demo](../README.md#menjalankan-demo-juri)

| Kandidat | Keputusan |
| --- | --- |
| Aksi langsung dari peringatan klaster | Tersedia. Tombol **Laporkan hasil pengamatan** membuka formulir laporan yang sudah ada setelah petani memeriksa petaknya. |
| Umur laporan dan urutan terlama pada antrean PPL | Tersedia. PPL melihat lama menunggu dan memilih urutan **Terbaru** atau **Terlama**. [Kueri laporan](../lib/server/reports.ts#L71) |
| Permintaan melengkapi laporan | Tersedia. PPL dapat meminta bukti tambahan dan menerima jawaban pada laporan awal. [Detail laporan petani](../app/_components/report-list.tsx#L13) |
| AI offline dan perluasan prediksi sebaran | Ditunda. Pelaporan manual secara offline sudah tersedia. Kebutuhan AI offline dan validitas prediksi sebaran perlu dibuktikan sebelum cakupan diperluas. |

## 7. Survei lapangan berbasis klaster

PPL menggunakan klaster terverifikasi untuk mengarahkan pemeriksaan petak di kecamatan terkait. Hasilnya membantu PPL menentukan pengamatan mana yang sudah diperiksa dan apakah perlu menjadwalkan pemeriksaan tambahan. Alur ini menghubungkan peta PPL, peringatan wilayah, laporan offline, dan verifikasi. [Klaster aktif PPL](../app/ppl/officer-clusters.tsx#L45) · [Penerima peringatan](../lib/server/radar.ts#L38) · [Verifikasi laporan](../lib/server/reports.ts#L199)

### Cakupan versi pertama

1. **PPL membuka survei dari klaster aktif.** PPL memilih satu kecamatan, satu komoditas, dan satu temuan, lalu menetapkan tenggat serta target jumlah petak yang akan diperiksa. Pemilik petak di kecamatan sasaran menerima undangan di kotak masuk.
2. **Petani memeriksa petak dan mengirim hasil.** Dari undangan, petani memilih petak miliknya dan mengonfirmasi komoditas yang sedang ditanam. Petani mengirim foto, waktu, dan kondisi yang diamati, termasuk bila gejala tidak terlihat. Saat koneksi terputus, laporan masuk ke antrean perangkat dan ikut tersinkron dengan surveinya.
3. **PPL memverifikasi dan melihat kemajuan.** Halaman survei menunjukkan jumlah petak dengan hasil terverifikasi dibandingkan target, daftar laporan yang menunggu pemeriksaan, dan hasil per petak yang sudah diperiksa. Beberapa laporan dari satu petak tetap dihitung sebagai satu petak. Hasil terverifikasi tanpa gejala menambah kemajuan survei. Radar menghitung temuan sesuai aturan verifikasi dan periode pengamatan.
4. **PPL menutup survei dengan catatan.** Ringkasan penutupan mencatat hasil yang sudah terverifikasi dan keputusan PPL, misalnya menjadwalkan pemeriksaan tambahan untuk memenuhi target.

### Skenario demo

Siapkan survei **Karat daun umum pada jagung di Tempuran** dengan target tiga petak dan satu hasil survei contoh yang sudah terverifikasi. Saat demo, PPL membuka survei dari klaster aktif. Seorang petani menyimpan foto dan pengamatan dari petak kedua saat offline, lalu laporan terkirim setelah koneksi kembali. Setelah PPL memeriksa laporan itu, kemajuan berubah dari **1 dari 3** menjadi **2 dari 3 petak dengan hasil terverifikasi**. Ringkasan memperlihatkan satu petak dengan gejala dan satu petak tanpa gejala. PPL mencatat bahwa satu pemeriksaan lagi diperlukan untuk memenuhi target.
