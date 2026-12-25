import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ArrowRight, BookMarked, BookOpen, Search, UserRound, X } from "lucide-react";
import { headers } from "next/headers";
import { listPublishedArticles } from "@/lib/server/education";
import { educationArticlePath, educationPath, offlineEducationPath } from "@/lib/routes";
import { getAccount } from "@/lib/server/auth";
import { recordPageView } from "@/lib/server/activity-log";
import { educationCategoryVisual, EducationBackdrop, EducationFooter, EducationHeader } from "./education-frame";
import styles from "./education.module.css";
import { paginationPageNumbers } from "@/lib/pagination";
import { Pagination } from "@/app/_components/pagination";
import { pageQueryValue, parsePageIndex } from "@/lib/query-state";

export async function EducationContent({ searchParams }: Pick<PageProps<"/edukasi">, "searchParams">) {
  await connection();
  const account = await getAccount(await headers()).catch(() => null);
  const query = await searchParams;
  const params = new URLSearchParams();
  const rawSearch = typeof query.q === "string" ? query.q : "";
  const rawCategory = typeof query.category === "string" ? query.category : "";
  const search = rawSearch.trim().slice(0, 100);
  const category = rawCategory.trim().slice(0, 50);
  const rawPage = typeof query.page === "string" ? query.page : null;
  const requestedPage = parsePageIndex(rawPage);
  if (search) params.set("q", search);
  if (category) params.set("category", category);
  if (requestedPage > 0) params.set("page", String(requestedPage));
  const firstPage = await listPublishedArticles(params);
  const currentPageCount = firstPage.totalPages ?? 0;
  const currentPage = currentPageCount > 0 ? Math.min(requestedPage, currentPageCount - 1) : 0;
  const canonicalPage = pageQueryValue(currentPage);
  const routeParams = new URLSearchParams();
  const originalParams = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (typeof value === "string") originalParams.set(key, value);
    else if (value !== undefined) {
      for (const entry of value) originalParams.append(key, entry);
    }

    if (key === "q") {
      if (search) routeParams.set("q", search);
    } else if (key === "category") {
      if (category) routeParams.set("category", category);
    } else if (key === "page") {
      if (canonicalPage) routeParams.set("page", canonicalPage);
    } else if (typeof value === "string") {
      routeParams.set(key, value);
    } else if (value !== undefined) {
      for (const entry of value) routeParams.append(key, entry);
    }
  }
  if (!Object.prototype.hasOwnProperty.call(query, "q") && search) routeParams.set("q", search);
  if (!Object.prototype.hasOwnProperty.call(query, "category") && category) routeParams.set("category", category);
  if (!Object.prototype.hasOwnProperty.call(query, "page") && canonicalPage) routeParams.set("page", canonicalPage);
  if (routeParams.toString() !== originalParams.toString()) {
    const canonicalQuery = routeParams.toString();
    redirect(canonicalQuery ? `${educationPath}?${canonicalQuery}` : educationPath);
  }
  await recordPageView(account, educationPath);
  const { entries, hasMore, totalPages } = firstPage;
  const pageHrefs = paginationPageNumbers(currentPage, totalPages, hasMore).map((pageIndex) => {
    const pageParams = new URLSearchParams(routeParams);
    const pageValue = pageQueryValue(pageIndex);
    if (pageValue) pageParams.set("page", pageValue);
    else pageParams.delete("page");
    const queryString = pageParams.toString();
    return { page: pageIndex, href: queryString ? `${educationPath}?${queryString}` : educationPath };
  });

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
              <a className={styles.savedGuidesLink} href={offlineEducationPath()}>
                <BookMarked size={16} aria-hidden="true" /> Panduan tersimpan offline{" "}
                <ArrowRight size={15} aria-hidden="true" />
              </a>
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
                      <div className={styles.cardArt} aria-hidden="true">
                        <Image src={article.thumbnailSrc ?? image} alt="" fill unoptimized sizes="(min-width: 1100px) 380px, (min-width: 640px) 44vw, 90vw" />
                      </div>
                      <div className={styles.cardCopy}>
                        <span className={styles.badge}><Icon size={19} aria-hidden="true" /> {article.category}</span>
                        <h2><Link href={educationArticlePath(article.slug)}>{article.title}</Link></h2>
                        <p>{article.summary}</p>
                        <footer className={styles.cardFooter}>
                          <span className={styles.author}><UserRound size={17} aria-hidden="true" /> {article.author}</span>
                          <Link href={educationArticlePath(article.slug)}>Baca panduan <ArrowRight size={17} aria-hidden="true" /></Link>
                        </footer>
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
          <Pagination
            label="Halaman panduan"
            page={currentPage}
            hasNext={hasMore}
            totalPages={totalPages}
            pageHrefs={pageHrefs}
            className="dashboard-pagination--standalone"
          />
        </main>
        <EducationFooter />
      </div>
    </div>
  );
}
