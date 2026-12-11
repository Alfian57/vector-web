import Link from "next/link";
import { Suspense } from "react";
import { cacheLife } from "next/cache";
import { ArrowRight, BookOpen, ChevronDown, ExternalLink, MapPin, Network } from "lucide-react";
import { educationPath, offlineLibraryPath, radarCreateReportPath, radarPath, radarPlotsPath } from "@/lib/routes";
import { Brand } from "./brand";
import { LandingActivities } from "./landing-activities";
import { LandingArticles } from "./landing-articles";
import { LandingFeatureArt, type FeatureArtName } from "./landing-feature-art";
import { LandingResourceMotion } from "./landing-resource-motion";
import styles from "./landing-resources.module.css";

const features = [
  {
    art: "map", title: "Peta temuan",
    description: "Lihat sebaran temuan yang telah diperiksa penyuluh pada peta interaktif.",
    href: radarPath,
  },
  {
    art: "report", title: "Laporan tanpa sinyal",
    description: "Simpan temuan di perangkat saat offline, lalu kirim ketika koneksi kembali.",
    href: radarCreateReportPath(),
  },
  {
    art: "alert", title: "Peringatan petak",
    description: "Dapatkan kabar ketika muncul klaster temuan di kecamatan yang Anda pantau.",
    href: radarPlotsPath,
  },
] satisfies Array<{ art: FeatureArtName; title: string; description: string; href: string }>;

const questions = [
  { question: "Apakah saya perlu membuat akun?", answer: "Masuk untuk membuka radar, membuat laporan, dan menerima peringatan petak. Panduan bisa dibaca tanpa akun." },
  { question: "Apakah radar mencakup sawah saya?", answer: "Radar memantau padi di Kabupaten Karawang. Pilih kecamatan tempat petak Anda berada untuk membaca temuan." },
  { question: "Di mana saya bisa melihat status laporan?", answer: "Buka menu Laporan untuk mengikuti peninjauan. Temuan akan masuk ke ringkasan radar setelah diverifikasi." },
  { question: "Bagaimana saran dari analisis foto digunakan?", answer: "Pakai saran AI sebagai bantuan saat mengisi dugaan gejala, atau isi secara manual. Penyuluh memeriksa laporan dan menetapkan hasilnya." },
];

function Features() {
  return (
    <section id="fitur" tabIndex={-1} className={`${styles.chapter} ${styles.featureChapter}`} aria-labelledby="feature-heading" data-resource-reveal>
      <header className={styles.sectionHeading} data-resource-heading>
        <h2 id="feature-heading">Perlengkapan untuk turun ke sawah.</h2>
        <p>Tiga alat utama untuk mencatat temuan, tetap bekerja tanpa sinyal, dan tahu petak yang perlu diwaspadai.</p>
      </header>
      <ul className={styles.featureGrid} role="list">
        {features.map(({ art, title, description, href }) => (
          <li key={art} data-resource-item data-art-scene>
            <Link href={href} className={styles.featureCard} prefetch={false}>
              <div className={styles.featureIllustration}><LandingFeatureArt name={art} /></div>
              <div className={styles.featureCaption}>
                <h3>{title}</h3>
                <p>{description}</p>
                <span className={styles.roundArrow}><ArrowRight size={19} aria-hidden="true" /></span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Technology() {
  return (
    <section className={`${styles.chapter} ${styles.featureChapter}`} aria-labelledby="technology-heading" data-resource-reveal>
      <header className={styles.sectionHeading} data-resource-heading>
        <h2 id="technology-heading">Teknologi di balik VECTOR.</h2>
        <p>Alat yang mendukung peta, analisis spasial, akses offline, dan pemeriksaan foto.</p>
      </header>
      <ul className={styles.technologyList} role="list">
        <li data-resource-item><span className={styles.nextIcon} aria-hidden="true">N</span>Next.js</li>
        <li data-resource-item>
          <svg viewBox="0 0 32 32" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M11 22C7 24 4 18 3 12 2 7 4 3 8 3c2 0 3 1 5 1 3-2 7-2 10 0 7-2 8 4 6 9-1 5-3 9-6 10-2 1-4 0-5-2m-5-15c-4 2-4 7-3 11 1 5 2 6 2 9 0 3 4 4 6 2 2-2 1-6 2-10m4-13c3 2 3 8 1 11m-12-5h1m7 0h1" />
          </svg>
          PostGIS
        </li>
        <li data-resource-item><MapPin size={29} aria-hidden="true" />MapLibre</li>
        <li data-resource-item><span className={styles.pwaWordmark}>PWA</span></li>
        <li data-resource-item><Network size={27} aria-hidden="true" />ONNX Runtime</li>
      </ul>
    </section>
  );
}

function FinalCta() {
  return (
    <section className={`${styles.finalCta} ${styles.contentWidth}`} aria-labelledby="cta-heading" data-cta-depth data-resource-reveal>
      <svg className={styles.contours} viewBox="0 0 510 230" fill="none" aria-hidden="true">
        <g stroke="currentColor">
          <path d="M4 245C29 208 54 186 90 179c43-8 81-17 112-51 27-29 56-41 96-34 55 10 88-10 92-53 4-33 33-49 103-56" />
          <path d="M62 250c22-28 45-43 83-55 36-12 63-23 89-49 24-25 46-33 80-26 51 12 94-6 99-51 4-41 26-56 99-63" />
          <path d="M104 250c35-29 62-32 88-47 22-12 41-37 73-52 30-15 55 1 88 0 49-2 79-22 81-64 3-43 28-64 83-66" />
          <path d="M151 249c40-20 61-27 95-56 36-33 62-21 103-18 53 5 96-17 108-54 15-44 18-62 71-62" />
          <path d="M208 252c30-14 57-48 100-51 30-2 53 8 84 6 48-3 78-26 88-61 10-37 15-49 45-53" />
          <path d="M286 250c37-28 66-20 97-19 61 2 99-22 110-57 11-37 13-44 36-57" />
        </g>
      </svg>
      <div className={styles.ctaCopy} data-resource-heading>
        <h2 id="cta-heading">Bagaimana kondisi padi di dekat Anda?</h2>
        <p>Cek sebaran temuan hama, catat laporan, dan dapatkan peringatan lebih awal.</p>
      </div>
      <div className={styles.ctaActions}>
        <div data-resource-item>
          <Link className={styles.primaryAction} href={radarPath} prefetch={false}>
            <ExternalLink size={20} aria-hidden="true" /> Buka Radar
          </Link>
        </div>
        <div data-resource-item>
          <Link className={styles.guideAction} href={educationPath}>
            <BookOpen size={20} aria-hidden="true" /> Baca panduan
          </Link>
        </div>
      </div>
    </section>
  );
}

export function LandingResources() {
  return (
    <LandingResourceMotion className={styles.resources}>
      <div className={styles.shell}>
        <Features />
        <LandingActivities />
        <Technology />
        <section className={`${styles.chapter} ${styles.compactChapter} ${styles.contentWidth}`} aria-labelledby="articles-heading" data-resource-reveal>
          <header className={styles.sectionHeading} data-resource-heading>
            <h2 id="articles-heading">Bekal membaca gejala.</h2>
            <p>Panduan ringkas untuk mengenali gejala dan mencatat temuan dengan jelas.</p>
          </header>
          <Suspense fallback={<div className={styles.articleLoading} role="status">Menyiapkan panduan lapangan…</div>}>
            <LandingArticles />
          </Suspense>
        </section>
        <section id="faq" tabIndex={-1} className={`${styles.chapter} ${styles.compactChapter} ${styles.contentWidth}`} aria-labelledby="faq-heading" data-resource-reveal>
          <header className={styles.sectionHeading} data-resource-heading>
            <h2 id="faq-heading">Tanya jawab.</h2>
            <p>Beberapa pertanyaan yang sering diajukan tentang VECTOR.</p>
          </header>
          <div className={styles.faqList} data-resource-item>
            {questions.map(({ question, answer }) => (
              <details key={question}>
                <summary>{question}<ChevronDown size={19} aria-hidden="true" /></summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
        <FinalCta />
      </div>
    </LandingResourceMotion>
  );
}

export async function LandingFooter() {
  "use cache";
  cacheLife("days");

  return (
    <footer className={styles.footer}>
      <div className={`${styles.shell} ${styles.footerInner}`}>
        <Brand />
        <nav aria-label="Navigasi kaki halaman">
          <a href="#tentang">Tentang</a>
          <Link href={educationPath}>Edukasi</Link>
          <a href={offlineLibraryPath}>Tersimpan offline</a>
          <button type="button" popoverTarget="vector-privacy">Kebijakan Privasi</button>
          <button type="button" popoverTarget="vector-terms">Syarat Penggunaan</button>
        </nav>
        <small>© {new Date().getFullYear()} VECTOR. Semua hak dilindungi.</small>
      </div>
      <div id="vector-privacy" className={styles.footerPopover} popover="auto" role="dialog" aria-labelledby="vector-privacy-heading">
        <div className="dialog-scroll">
          <h2 id="vector-privacy-heading">Kebijakan Privasi</h2>
          <p>Radar menampilkan ringkasan temuan per kecamatan. Foto, koordinat laporan, dan data petak hanya dapat diakses akun yang berhak sesuai perannya.</p>
          <p>Perangkat yang disiapkan untuk akses offline dapat menyimpan peta, cuplikan radar, dan antrean laporan secara lokal.</p>
          <button type="button" popoverTarget="vector-privacy" popoverTargetAction="hide">Tutup</button>
        </div>
      </div>
      <div id="vector-terms" className={styles.footerPopover} popover="auto" role="dialog" aria-labelledby="vector-terms-heading">
        <div className="dialog-scroll">
          <h2 id="vector-terms-heading">Syarat Penggunaan</h2>
          <p>Masuk dengan akun terverifikasi untuk menggunakan radar, mengirim laporan, atau mengikuti peringatan petak. Panduan edukasi dapat dibaca tanpa akun.</p>
          <p>Saran analisis foto membantu mencatat dugaan gejala. Petugas penyuluh lapangan menetapkan hasil verifikasi laporan.</p>
          <button type="button" popoverTarget="vector-terms" popoverTargetAction="hide">Tutup</button>
        </div>
      </div>
    </footer>
  );
}
