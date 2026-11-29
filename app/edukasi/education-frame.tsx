import Link from "next/link";
import { ArrowLeft, BookOpen, Bug, ClipboardList, Leaf, ScanLine, Sprout } from "lucide-react";
import { Brand } from "@/app/_components/brand";
import { educationPath } from "@/lib/routes";
import { EducationAccountLink } from "./education-account-link";
import styles from "./education.module.css";

export function educationCategoryVisual(category: string) {
  const name = category.toLocaleLowerCase("id-ID");
  if (name.includes("cabai")) return { image: "/education/thumbnails/chili-observation.webp", Icon: Leaf };
  if (name.includes("jagung")) return { image: "/education/thumbnails/corn-observation.webp", Icon: Sprout };
  if (name.startsWith("ai")) return { image: "/education/thumbnails/ai-assistance.webp", Icon: ScanLine };
  if (name.includes("lapor")) return { image: "/education/report.webp", Icon: ClipboardList };
  if (name.includes("hama") || name.includes("penyakit")) return { image: "/education/leaf.webp", Icon: Bug };
  if (name.includes("pengamatan")) return { image: "/education/notebook.webp", Icon: Leaf };
  return { image: "/education/notebook.webp", Icon: BookOpen };
}

export function EducationHeader() {
  return (
    <header className={styles.topbar}>
      <Brand />
      <nav aria-label="Navigasi edukasi">
        <EducationAccountLink />
      </nav>
    </header>
  );
}

export function EducationFooter({ article = false }: { article?: boolean }) {
  return (
    <footer className={styles.footer}>
      {article && (
        <Link href={educationPath}>
          <ArrowLeft size={15} aria-hidden="true" /> Jelajahi panduan lain
        </Link>
      )}
      <span>VECTOR · Pemantauan padi Karawang</span>
    </footer>
  );
}

export function EducationBackdrop() {
  return (
    <div className={styles.backdrop} aria-hidden="true">
      <svg viewBox="0 0 1440 340" preserveAspectRatio="none">
        <defs>
          <linearGradient id="education-hills" x1="760" y1="35" x2="760" y2="340" gradientUnits="userSpaceOnUse">
            <stop stopColor="#acbf82" stopOpacity=".46" />
            <stop offset="1" stopColor="#dce5c7" stopOpacity=".1" />
          </linearGradient>
        </defs>
        <path d="M0 282C170 202 293 332 484 285S811 82 962 114s241 61 478-75v301H0Z" fill="#d4dfbc" opacity=".32" />
        <path d="M0 305c179-71 254 70 428 18s297-139 443-79S1177 82 1332 75c49-3 77 8 108 24v241H0Z" fill="url(#education-hills)" />
      </svg>
    </div>
  );
}

export function EducationLoading({ article = false }: { article?: boolean }) {
  return (
    <div className={styles.page}>
      <div className={styles.shell}>
        <EducationHeader />
        <main className={styles.loading}>
          <span className={styles.badge}><BookOpen size={19} aria-hidden="true" /> Pusat Edukasi</span>
          <p role="status">{article ? "Memuat panduan…" : "Memuat panduan edukasi…"}</p>
        </main>
      </div>
    </div>
  );
}
