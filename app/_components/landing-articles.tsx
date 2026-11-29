import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, BookOpen, ChevronRight, FileText } from "lucide-react";
import { educationArticlePath, educationPath } from "@/lib/routes";
import { listPublishedArticles } from "@/lib/server/education";
import styles from "./landing-resources.module.css";

export async function LandingArticles() {
  await connection();
  const articles = await listPublishedArticles(new URLSearchParams())
    .then(({ entries }) => entries.slice(0, 3))
    .catch(() => []);
  if (!articles.length) return (
    <Link className={styles.educationEmpty} href={educationPath}>
      <BookOpen size={28} aria-hidden="true" />
      <span>Jelajahi pusat edukasi untuk panduan pengamatan dan pelaporan padi.</span>
      <ArrowRight size={20} aria-hidden="true" />
    </Link>
  );

  return (
    <ul
      className={styles.articleGrid}
      role="list"
      data-reveal-group
    >
      {articles.map(({ slug, category, title, summary, thumbnailSrc }, index) => {
        const Icon = index === 1 ? FileText : BookOpen;
        return (
          <li key={slug} data-reveal-item>
            {index === 0 ? (
              <Link href={educationArticlePath(slug)} className={styles.featuredArticle}>
                <div className={styles.articlePhoto}>
                  <Image
                    src={thumbnailSrc ?? "/landing-features/leaf-guide.webp"}
                    alt=""
                    fill
                    unoptimized
                    sizes="(min-width: 920px) 350px, 90vw"
                  />
                </div>
                <div className={styles.articleCaption}>
                  <span className={styles.articleCategory}>{category}</span>
                  <h3>{title}</h3>
                  <p>{summary}</p>
                  <span className={styles.articleAction}>Baca selengkapnya <ArrowRight size={16} aria-hidden="true" /></span>
                </div>
              </Link>
            ) : (
              <Link href={educationArticlePath(slug)} className={styles.supportArticle}>
                <span><Icon size={23} aria-hidden="true" /></span>
                <h3>{title}</h3>
                <ChevronRight size={18} aria-hidden="true" />
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
