import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { headers } from "next/headers";
import { ArrowDown, ArrowLeft, ArrowRight, BookOpen, CalendarDays, Sprout, UserRound } from "lucide-react";
import { ArticleRichText } from "../article-rich-text";
import { SaveOffline } from "../save-offline";
import { educationPath } from "@/lib/routes";
import { getPublishedArticle } from "@/lib/server/education";
import { getAccount } from "@/lib/server/auth";
import { recordPageView } from "@/lib/server/activity-log";
import { RequestError } from "@/lib/server/http";
import { educationCategoryVisual, EducationBackdrop, EducationFooter, EducationHeader } from "../education-frame";
import styles from "../education.module.css";
import articleStyles from "./education-article.module.css";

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
        <EducationHeader />
        <main id="education-content">
          <nav className={articleStyles.breadcrumb} aria-label="Jejak navigasi">
            <Link href={educationPath}><ArrowLeft size={16} aria-hidden="true" /> Semua panduan</Link>
            <span aria-hidden="true">/</span>
            <span>{article.category}</span>
          </nav>
          <article aria-labelledby="article-heading">
            <header className={articleStyles.hero}>
              <div className={articleStyles.heroCopy}>
                <span className={styles.badge}><Icon size={20} aria-hidden="true" /> {article.category}</span>
                <h1 id="article-heading">{article.title}</h1>
                <p className={articleStyles.summary}>{article.summary}</p>
                <SaveOffline key={article.slug} slug={article.slug} />
              </div>
              <div className={articleStyles.heroArt} aria-hidden="true">
                <svg className={articleStyles.heroContours} viewBox="0 0 640 420" preserveAspectRatio="none">
                  <path d="M0 312C106 284 121 136 255 162S444 51 640 76V420H0Z" fill="#dce5c7" />
                  <path d="M0 384C144 243 208 368 355 259S529 181 640 205V420H0Z" fill="#c7d6ab" />
                </svg>
                <Image src={article.thumbnailSrc ?? image} alt="" width={600} height={400} unoptimized preload sizes="(min-width: 1200px) 490px, (min-width: 800px) 40vw, (min-width: 640px) 440px, 85vw" />
              </div>
              <div className={articleStyles.meta}>
                <div className={articleStyles.metaItem}>
                  <span className={articleStyles.metaIcon}><UserRound size={18} aria-hidden="true" /></span>
                  <div><span className={articleStyles.metaLabel}>Disusun oleh</span><span className={articleStyles.metaValue}>{article.author}</span></div>
                </div>
                {article.publishedAt && (
                  <div className={articleStyles.metaItem}>
                    <CalendarDays size={17} aria-hidden="true" />
                    <div>
                      <span className={articleStyles.metaLabel}>Diterbitkan</span>
                      <time className={articleStyles.metaValue} dateTime={article.publishedAt}>
                        {new Intl.DateTimeFormat("id-ID", { dateStyle: "long" }).format(new Date(article.publishedAt))}
                      </time>
                    </div>
                  </div>
                )}
                <a className={articleStyles.startReading} href="#isi-panduan">Mulai membaca <ArrowDown size={16} aria-hidden="true" /></a>
              </div>
            </header>
            <div className={articleStyles.readingLayout}>
              <div className={articleStyles.readingSurface} id="isi-panduan" tabIndex={-1}>
                <div className={`education-rich-text ${articleStyles.articleBody}`}>
                  <ArticleRichText content={article.content} />
                </div>
                <Link className={articleStyles.readingBack} href={educationPath}>
                  <BookOpen size={19} aria-hidden="true" /> Jelajahi panduan lain <ArrowRight size={17} aria-hidden="true" />
                </Link>
              </div>
              <aside className={articleStyles.fieldNote}>
                <span className={articleStyles.noteIcon}><Sprout size={23} aria-hidden="true" /></span>
                <span className={articleStyles.noteEyebrow}>Bekal sebelum ke lahan</span>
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
