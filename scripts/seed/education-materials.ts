import type { JSONContent } from "@tiptap/core";
import { demoId } from "./shared";

const sources = {
  rice: "https://doa.gov.lk/rrdi_ricediseases_diagnose/",
  chili:
    "https://pustaka.bppsdmp.pertanian.go.id/info-literasi/info-teknologi-kendalikan-hama-penyakit-tepat-produksi-cabai-meningkat",
  corn: "https://pustaka.bppsdmp.pertanian.go.id/info-literasi/tips-kendalikan-lima-hama-penting-tanaman-jagung",
};
const text = (value: string, href?: string): JSONContent => ({
  type: "text",
  text: value,
  ...(href ? { marks: [{ type: "link", attrs: { href, target: "_blank", rel: "noopener noreferrer" } }] } : {}),
});
const paragraph = (...content: JSONContent[]): JSONContent => ({ type: "paragraph", content });
const heading = (value: string): JSONContent => ({ type: "heading", attrs: { level: 2 }, content: [text(value)] });
const list = (...values: string[]): JSONContent => ({
  type: "bulletList",
  content: values.map((value) => ({ type: "listItem", content: [paragraph(text(value))] })),
});
const reference = (label: string, href: string) =>
  paragraph(
    text("Rujukan: "),
    text(label, href),
    text(". Ilustrasi thumbnail bukan foto temuan lapangan atau acuan diagnosis."),
  );

type SeedMaterial = {
  id: string;
  slug: string;
  category: string;
  title: string;
  summary: string;
  thumbnail: string;
  content: JSONContent;
  status?: "draft";
};

export const educationArticles: readonly SeedMaterial[] = [
  {
    id: demoId(301),
    slug: "mulai-mengamati-gejala-padi",
    category: "Pengamatan lahan",
    title: "Mulai dari pengamatan yang konsisten",
    summary:
      "Amati beberapa titik, bandingkan tanaman, dan simpan catatan yang membantu penyuluh memahami perubahan lahan.",
    thumbnail: "field-observation",
    content: {
      type: "doc",
      content: [
        heading("Lihat lahan sebelum mendekati gejala"),
        paragraph(
          text(
            "Mulailah dengan melihat kondisi petak secara keseluruhan. Perhatikan apakah perubahan hanya berada di satu sudut, berkelompok, atau tersebar. Riwayat lahan dan keadaan tanaman sama-sama membantu pemeriksaan; satu daun tidak selalu mewakili seluruh petak.",
          ),
        ),
        heading("Gunakan catatan yang bisa dibandingkan"),
        list(
          "Catat komoditas, tahap pertumbuhan yang diketahui, tanggal, dan lokasi pengamatan.",
          "Periksa beberapa titik yang mudah dikenali kembali. Sertakan tanaman yang tampak normal sebagai pembanding.",
          "Tuliskan bagian yang berubah, seperti daun, batang, atau buah, serta pola persebarannya.",
          "Catat kondisi air dan perubahan perawatan yang diketahui tanpa menyimpulkan penyebabnya.",
        ),
        heading("Pisahkan fakta dari dugaan"),
        paragraph(
          text(
            "Gunakan kalimat seperti ‘daun di beberapa rumpun tampak menguning sejak kemarin’. Bila jenis gangguan belum diketahui, pilih dugaan yang belum pasti dan jelaskan apa yang terlihat. Hindari menganggap semua perubahan warna disebabkan hama yang sama.",
          ),
        ),
        heading("Bawa hasil pengamatan ke laporan"),
        paragraph(
          text(
            "Ambil satu foto yang jelas untuk laporan VECTOR dan simpan foto tambahan sebagai konteks. Bandingkan catatan pada kunjungan berikutnya. Jika gejala meluas, sampaikan perubahan waktu dan sebarannya kepada PPL untuk ditinjau bersama.",
          ),
        ),
        reference("Pendekatan diagnosis tanaman padi — Department of Agriculture", sources.rice),
      ],
    },
  },
  {
    id: demoId(302),
    slug: "mengenali-gangguan-pada-padi",
    category: "Hama dan penyakit",
    title: "Mengenali gangguan pada padi secara bertahap",
    summary:
      "Baca perubahan daun dan rumpun bersama pola sebarannya, lalu siapkan bukti lapangan untuk peninjauan PPL.",
    thumbnail: "rice-symptoms",
    content: {
      type: "doc",
      content: [
        heading("Gejala adalah petunjuk awal"),
        paragraph(
          text(
            "Daun berubah warna, bercak, atau pertumbuhan yang tidak merata perlu dilihat bersama riwayat petak dan keadaan tanaman di sekitarnya. Beberapa penyebab dapat hadir bersamaan, sehingga pengamatan satu gejala belum cukup untuk memastikan penyebab gangguan.",
          ),
        ),
        heading("Periksa dari rumpun menuju bagian tanaman"),
        list(
          "Lihat apakah rumpun yang berubah berdampingan atau tersebar di petak.",
          "Amati bentuk dan letak perubahan pada daun, batang, dan malai bila sudah ada.",
          "Bandingkan tanaman yang menunjukkan gejala dengan tanaman di dekatnya yang tampak normal.",
          "Catat kapan perubahan terlihat dan apakah berkembang sejak pengamatan sebelumnya.",
        ),
        heading("Siapkan foto yang memperlihatkan konteks"),
        paragraph(
          text(
            "Pilih pencahayaan cukup dan fokuskan kamera pada bagian yang berubah. Hindari menutupi gejala dengan jari atau bayangan. Simpan juga gambaran petak sebagai bahan diskusi, lalu pilih foto utama yang paling mewakili temuan untuk laporan.",
          ),
        ),
        heading("Lanjutkan melalui pemeriksaan lapangan"),
        paragraph(
          text(
            "Pilih komoditas padi di VECTOR dan tulis dugaan hanya bila memang diketahui. Saran dari foto boleh dipakai sebagai bahan pertimbangan, sedangkan PPL menentukan hasil verifikasi laporan. Mintalah pemeriksaan lanjutan bila pola gejala belum dapat dijelaskan.",
          ),
        ),
        reference("Riwayat lahan, gejala lapangan, dan gejala tanaman — Department of Agriculture", sources.rice),
      ],
    },
  },
  {
    id: demoId(303),
    slug: "menyusun-laporan-pengamatan-yang-bermanfaat",
    category: "Pelaporan",
    title: "Susun laporan pengamatan yang mudah ditindaklanjuti",
    summary:
      "Pilih foto yang jelas, tandai lokasi dengan tepat, dan tulis fakta pengamatan agar laporan lebih mudah diperiksa.",
    thumbnail: "field-report",
    content: {
      type: "doc",
      content: [
        heading("Siapkan bukti sebelum mengisi formulir"),
        paragraph(
          text(
            "Foto, waktu, lokasi, dan catatan gejala membantu PPL memahami kejadian yang Anda laporkan. Ambil foto yang cukup terang dan tidak buram. Pilih satu bagian tanaman yang paling mewakili gejala; hindari menambahkan tulisan atau filter pada foto.",
          ),
        ),
        heading("Isi laporan langkah demi langkah"),
        list(
          "Buka Laporan, lalu pilih Buat laporan. Ambil foto atau pilih gambar dari perangkat.",
          "Pilih komoditas yang diamati dan periksa waktu pengamatan. Gunakan waktu kejadian, bukan hanya waktu mengirim.",
          "Pastikan penanda lokasi berada di petak yang benar. Koreksi titik jika posisi perangkat kurang tepat.",
          "Tuliskan gejala yang terlihat, perkiraan sebaran, dan sejak kapan perubahan diketahui.",
          "Pilih dugaan bila diketahui. Saran AI baru digunakan setelah Anda memilihnya; isian manual tetap tersedia.",
        ),
        heading("Ketika koneksi terputus"),
        paragraph(
          text(
            "Laporan dapat disimpan dalam antrean perangkat. Buka kembali aplikasi ketika tersambung agar sinkronisasi dapat berlangsung. Periksa status pada Laporan; tersimpan di perangkat belum berarti laporan sudah diterima server atau diverifikasi PPL.",
          ),
        ),
        heading("Periksa hasil peninjauan"),
        paragraph(
          text(
            "Ikuti catatan dan status laporan. Temuan masuk ke ringkasan radar setelah diverifikasi. Jika diperlukan perbaikan, sesuaikan foto, lokasi, atau catatan berdasarkan penjelasan petugas. Hindari memasukkan data pribadi yang tidak berkaitan dengan kondisi tanaman.",
          ),
        ),
      ],
    },
  },
  {
    id: demoId(304),
    slug: "mengamati-daun-dan-buah-cabai",
    category: "Pengamatan cabai",
    title: "Kenali perubahan pada daun dan buah cabai",
    summary: "Amati pucuk, permukaan daun, dan buah secara teratur. Catat perubahan sebelum memilih dugaan gangguan.",
    thumbnail: "chili-observation",
    content: {
      type: "doc",
      content: [
        heading("Amati lebih dari satu bagian tanaman"),
        paragraph(
          text(
            "Gangguan pada cabai dapat terlihat pada daun, pucuk, batang, atau buah. Daun yang menggulung, warna yang berubah, atau buah dengan bercak perlu dicatat bersama bagian tanaman dan sebarannya. Penampakan yang mirip belum tentu mempunyai penyebab yang sama.",
          ),
        ),
        heading("Buat catatan yang terarah"),
        list(
          "Amati pucuk serta permukaan atas dan bawah daun tanpa merusak tanaman.",
          "Bandingkan beberapa tanaman, termasuk yang belum menunjukkan perubahan.",
          "Catat bila ada serangga yang terlihat, bagian yang ditempati, serta perubahan pada buah.",
          "Tuliskan apakah gejala muncul pada satu tanaman, satu baris, atau beberapa bagian petak.",
        ),
        heading("Ambil foto yang sesuai dengan laporan"),
        paragraph(
          text(
            "Gunakan foto yang memperlihatkan bagian yang diamati dengan fokus jelas. Jika daun menjadi objek utama, jangan menggabungkan beberapa jenis tanaman dalam satu foto. Simpan foto buah atau gambaran petak sebagai konteks tambahan untuk diskusi dengan PPL.",
          ),
        ),
        heading("Pilih tindak lanjut bersama penyuluh"),
        paragraph(
          text(
            "Pilih komoditas cabai pada formulir VECTOR, lalu sampaikan pengamatan faktual. Pengenalan hama dan penyakit membutuhkan pemeriksaan kondisi lapangan; saran aplikasi tidak menentukan tindakan pengendalian secara otomatis. Bahas kebutuhan pengamatan lanjutan dengan penyuluh.",
          ),
        ),
        reference("Kendalikan Hama Penyakit Tepat, Produksi Cabai Meningkat — Kementerian Pertanian", sources.chili),
      ],
    },
  },
  {
    id: demoId(305),
    slug: "mengamati-kerusakan-tanaman-jagung",
    category: "Pengamatan jagung",
    title: "Periksa perubahan daun dan tongkol jagung",
    summary:
      "Perhatikan letak kerusakan dan perkembangan gejala pada jagung, lalu laporkan pengamatan dengan konteks yang cukup.",
    thumbnail: "corn-observation",
    content: {
      type: "doc",
      content: [
        heading("Catat letak kerusakan, bukan hanya bentuknya"),
        paragraph(
          text(
            "Gangguan pada jagung dapat terlihat pada daun, batang, atau tongkol. Lubang, tepi daun yang rusak, dan perubahan pada pucuk merupakan hal yang perlu didokumentasikan. Bentuk kerusakan saja tidak cukup untuk memastikan jenis organisme penyebabnya.",
          ),
        ),
        heading("Periksa beberapa titik pengamatan"),
        list(
          "Catat bagian tanaman yang menunjukkan perubahan dan tahap pertumbuhan yang diketahui.",
          "Perhatikan apakah kerusakan baru bertambah atau terlihat serupa dengan kunjungan sebelumnya.",
          "Lihat beberapa tanaman pembanding di area sekitar, tanpa membuka atau merusak bagian tanaman secara berlebihan.",
          "Catat serangga atau tanda lain bila benar-benar terlihat, dan hindari menyebut jenisnya jika belum yakin.",
        ),
        heading("Dokumentasikan sebelum memilih dugaan"),
        paragraph(
          text(
            "Ambil foto dengan pencahayaan merata. Sertakan bagian yang berubah secara jelas dan simpan gambaran posisi tanaman di petak. Dalam laporan VECTOR, pilih jagung sebagai komoditas dan tulis lokasi serta waktu pengamatan yang sesuai.",
          ),
        ),
        heading("Gunakan laporan untuk peninjauan"),
        paragraph(
          text(
            "PPL dapat memerlukan pengamatan tambahan untuk membedakan penyebab kerusakan. Sampaikan jika gejala berkembang pada kunjungan berikutnya. Tindak lanjut pengendalian sebaiknya didasarkan pada hasil pemeriksaan dan keadaan setempat, bukan semata-mata ilustrasi atau satu foto.",
          ),
        ),
        reference("Tips Kendalikan Lima Hama Penting Tanaman Jagung — Kementerian Pertanian", sources.corn),
      ],
    },
  },
  {
    id: demoId(306),
    slug: "menggunakan-saran-ai-dan-verifikasi-ppl",
    category: "AI dan verifikasi",
    title: "Gunakan saran AI sebagai petunjuk awal",
    summary:
      "Pahami arti saran dari foto, pilih dugaan dengan sadar, dan ikuti hasil pemeriksaan petugas penyuluh lapangan.",
    thumbnail: "ai-assistance",
    content: {
      type: "doc",
      content: [
        heading("Apa yang dilakukan AI di VECTOR?"),
        paragraph(
          text(
            "Saat terhubung, VECTOR dapat menjalankan model untuk memberi saran komoditas dan kondisi tanaman dari foto. Model mendukung cabai, jagung, dan padi. Hasilnya membantu pengisian dugaan laporan, sementara foto serta catatan lapangan tetap menjadi bukti yang perlu ditinjau.",
          ),
        ),
        heading("Periksa sebelum menggunakan saran"),
        list(
          "Pastikan foto jelas dan bagian tanaman yang ingin diperiksa terlihat cukup dekat.",
          "Bandingkan saran komoditas dengan tanaman yang sebenarnya Anda amati.",
          "Baca kandidat kondisi dan pilih Gunakan saran AI hanya jika sesuai dengan pengamatan.",
          "Jika ragu atau saran tidak sesuai, pertahankan pilihan belum diketahui dan jelaskan gejala secara manual.",
        ),
        heading("Angka confidence bukan kepastian diagnosis"),
        paragraph(
          text(
            "Confidence menunjukkan keluaran model, bukan jaminan penyebab gangguan sudah benar. Nilainya belum dikalibrasi. Filter membantu menolak foto yang tidak sesuai, tetapi belum memastikan foto berada dalam kelas yang didukung atau menolak semua foto buram dan objek lain; karena itu, hasilnya perlu dibaca bersama kondisi lahan.",
          ),
        ),
        heading("PPL menentukan hasil verifikasi laporan"),
        paragraph(
          text(
            "Saran tidak mengubah formulir sampai Anda memilihnya. Saat offline atau layanan tidak tersedia, isian manual tetap dapat digunakan. Setelah laporan terkirim, PPL memeriksa bukti dan menetapkan komoditas serta temuan terverifikasi. Ikuti status dan catatan peninjauan pada menu Laporan.",
          ),
        ),
        paragraph(
          text(
            "Materi ini menjelaskan alur VECTOR yang tersedia pada aplikasi. Thumbnail merupakan ilustrasi proses, bukan hasil analisis suatu temuan.",
          ),
        ),
      ],
    },
  },
  {
    id: demoId(560),
    slug: "demo-membaca-zona-pantau",
    category: "Pengamatan lahan",
    title: "Demo · Panduan membaca zona pantau",
    summary: "Draf panduan untuk menindaklanjuti temuan menggunakan peta Radar.",
    thumbnail: "field-observation",
    status: "draft",
    content: {
      type: "doc",
      content: [
        paragraph(
          text(
            "Pilih titik terverifikasi dan baca tingkat keparahannya. Lingkaran pada peta menunjukkan jarak pantau yang disarankan untuk demonstrasi.",
          ),
        ),
      ],
    },
  },
];
