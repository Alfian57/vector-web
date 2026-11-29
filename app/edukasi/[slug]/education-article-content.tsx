import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { headers } from "next/headers";
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, Sprout, UserRound } from "lucide-react";
import { ArticleRichText } from "../article-rich-text";
import { educationPath } from "@/lib/routes";
import { getPublishedArticle } from "@/lib/server/education";
import { getAccount } from "@/lib/server/auth";
import { recordPageView } from "@/lib/server/activity-log";
import { RequestError } from "@/lib/server/http";
import { educationCategoryVisual, EducationBackdrop, EducationFooter, EducationHeader } from "../education-frame";
import styles from "../education.module.css";

export async function EducationArticleContent({ params }: Pick<PageProps<"/edukasi/[slug]">, "params">) {
  await connection();
  const { slug } = await params;
  let article: Awaited<ReturnType<typeof getPublishedArticle>>;
  try {
    article = await getPublishedArticle(slug);
  } catch (error) {
    if (error instanceof RequestError && error.status === 404) notFound();
    throw error;
  }
  const account = await getAccount(await headers()).catch(() => null);
  await recordPageView(account, `${educationPath}/${slug}`);
  const { Icon, image } = educationCategoryVisual(article.category);

  return (
    <div className={styles.page}>
      <EducationBackdrop />
      <div className={styles.shell}>
        <EducationHeader article />
        <main id="education-content">
          <nav className={styles.breadcrumb} aria-label="Jejak navigasi">
            <Link href={educationPath}><ArrowLeft size={16} aria-hidden="true" /> Semua panduan</Link>
            <span aria-hidden="true">/</span>
            <span>{article.category}</span>
          </nav>
          <article aria-labelledby="article-heading">
            <header className={styles.articleHero}>
              <div className={styles.articleHeroCopy}>
                <span className={styles.badge}><Icon size={20} aria-hidden="true" /> {article.category}</span>
                <h1 id="article-heading">{article.title}</h1>
                <p className={styles.introduction}>{article.summary}</p>
                <div className={styles.articleMeta}>
                  <span><UserRound size={17} aria-hidden="true" /> Disusun oleh {article.author}</span>
                  {article.publishedAt && (
                    <time dateTime={article.publishedAt}>
                      <CalendarDays size={16} aria-hidden="true" />
                      {new Intl.DateTimeFormat("id-ID", { dateStyle: "long" }).format(new Date(article.publishedAt))}
                    </time>
                  )}
                </div>
              </div>
              <div className={styles.detailArt} aria-hidden="true">
                <Image src={image} alt="" width={500} height={500} unoptimized preload sizes="(min-width: 900px) 340px, 65vw" />
              </div>
            </header>
            <div className={styles.readingLayout}>
              <div className={styles.readingSurface}>
                <div className={`education-rich-text ${styles.articleBody}`}>
                  <ArticleRichText content={article.content} />
                </div>
                <Link className={styles.readingBack} href={educationPath}>
                  <BookOpen size={19} aria-hidden="true" /> Jelajahi panduan lain <ArrowRight size={17} aria-hidden="true" />
                </Link>
              </div>
              <aside className={styles.fieldNote}>
                <span className={styles.noteIcon}><Sprout size={25} aria-hidden="true" /></span>
                <h2>Catatan lapangan</h2>
                <p>
                  Kenali kondisi tanaman secara langsung dan konsultasikan temuan dengan penyuluh setempat.
                  Panduan ini tidak menggantikan diagnosis atau rekomendasi perlakuan di lapangan.
                </p>
              </aside>
            </div>
          </article>
        </main>
        <EducationFooter article />
      </div>
    </div>
  );
}
