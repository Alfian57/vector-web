import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeft, ArrowRight, BookOpen, Search, UserRound, X } from "lucide-react";
import { headers } from "next/headers";
import { listPublishedArticles } from "@/lib/server/education";
import { educationArticlePath, educationPath } from "@/lib/routes";
import { getAccount } from "@/lib/server/auth";
import { recordPageView } from "@/lib/server/activity-log";
import { educationCategoryVisual, EducationBackdrop, EducationFooter, EducationHeader } from "./education-frame";
import styles from "./education.module.css";

export async function EducationContent({ searchParams }: Pick<PageProps<"/edukasi">, "searchParams">) {
  await connection();
  const account = await getAccount(await headers()).catch(() => null);
  await recordPageView(account, educationPath);
  const query = await searchParams;
  const params = new URLSearchParams();
  const search = typeof query.q === "string" ? query.q : "";
  const category = typeof query.category === "string" ? query.category : "";
  const currentPage =
    typeof query.page === "string" && Number.isSafeInteger(Number(query.page)) ? Number(query.page) : 0;
  if (search) params.set("q", search);
  if (category) params.set("category", category);
  if (currentPage > 0) params.set("page", String(currentPage));
  const { entries, hasMore } = await listPublishedArticles(params);
  const nextParams = new URLSearchParams(params);
  nextParams.set("page", String(currentPage + 1));
  const previousParams = new URLSearchParams(params);
  if (currentPage <= 1) previousParams.delete("page");
  else previousParams.set("page", String(currentPage - 1));

  return (
    <div className={styles.page}>
      <EducationBackdrop />
      <div className={styles.shell}>
        <EducationHeader />
        <main id="education-content">
          <section className={styles.hero} aria-labelledby="education-heading">
            <div className={styles.heroCopy}>
              <span className={styles.badge}><BookOpen size={21} aria-hidden="true" /> Pusat Edukasi</span>
              <h1 id="education-heading">Kenali gejala, pilih<br className={styles.desktopBreak} /> langkah <span>yang tepat.</span></h1>
              <p className={styles.introduction}>
                Panduan ringkas untuk membantu pengamatan di lahan. Informasi ini mendukung diskusi dengan penyuluh,
                bukan menggantikan pemeriksaan langsung.
              </p>
              <form className={styles.searchForm} action={educationPath} role="search" aria-label="Pencarian panduan">
                <label className={styles.searchField}>
                  <span className="sr-only">Cari panduan</span>
                  <Search size={21} aria-hidden="true" />
                  <input id="education-search" name="q" type="search" placeholder="Cari panduan (contoh: wereng, blas, pengamatan)" defaultValue={search} />
                </label>
                {category && <input type="hidden" name="category" value={category} />}
                <button className={styles.searchButton} type="submit">Cari <ArrowRight size={19} aria-hidden="true" /></button>
              </form>
            </div>
            <div className={styles.heroArt} aria-hidden="true">
              <Image src="/education/hero.webp" alt="" width={900} height={620} unoptimized preload sizes="(min-width: 1200px) 540px, (min-width: 800px) 45vw, 85vw" />
            </div>
          </section>
          {(search || category) && (
            <div className={styles.searchContext}>
              <p>{search ? <>Hasil pencarian untuk <strong>“{search}”</strong></> : "Panduan berdasarkan kategori"}
                {category && <> · <strong>{category}</strong></>}
              </p>
              <Link href={educationPath}><X size={14} aria-hidden="true" /> Semua panduan</Link>
            </div>
          )}
          {entries.length ? (
            <section aria-label="Daftar panduan">
              <div className={styles.articleGrid}>
                {entries.map((article) => {
                  const { Icon, image } = educationCategoryVisual(article.category);
                  return (
                    <article className={styles.articleCard} key={article.id}>
                      <div className={styles.cardCopy}>
                        <span className={styles.badge}><Icon size={19} aria-hidden="true" /> {article.category}</span>
                        <h2><Link href={educationArticlePath(article.slug)}>{article.title}</Link></h2>
                        <p>{article.summary}</p>
                        <footer className={styles.cardFooter}>
                          <span className={styles.author}><UserRound size={17} aria-hidden="true" /> {article.author}</span>
                          <Link href={educationArticlePath(article.slug)}>Baca panduan <ArrowRight size={17} aria-hidden="true" /></Link>
                        </footer>
                      </div>
                      <div className={styles.cardArt} aria-hidden="true">
                        <Image src={image} alt="" fill unoptimized sizes="(min-width: 1200px) 265px, (min-width: 800px) 24vw, 45vw" />
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ) : (
            <section className={styles.empty} aria-labelledby="empty-heading">
              <BookOpen size={30} aria-hidden="true" />
              <h2 id="empty-heading">Belum ada panduan yang cocok</h2>
              <p>Coba kata kunci lain atau kembali lagi saat panduan baru tersedia.</p>
              <Link href={educationPath}>Lihat semua panduan <ArrowRight size={17} aria-hidden="true" /></Link>
            </section>
          )}
          {(currentPage > 0 || hasMore) && (
            <nav className={styles.pagination} aria-label="Halaman panduan">
              {currentPage > 0 && <Link href={`${educationPath}?${previousParams}`}><ArrowLeft size={16} aria-hidden="true" /> Artikel sebelumnya</Link>}
              {hasMore && <Link href={`${educationPath}?${nextParams}`}>Artikel berikutnya <ArrowRight size={16} aria-hidden="true" /></Link>}
            </nav>
          )}
        </main>
        <EducationFooter />
      </div>
    </div>
  );
}
