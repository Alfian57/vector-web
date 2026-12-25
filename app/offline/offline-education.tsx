"use client";

import { useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, BookOpen } from "lucide-react";
import { educationArticlePath, educationPath, offlineEducationPath } from "@/lib/routes";
import { offlineDb, type SavedEducationArticle } from "@/lib/pwa/storage";
import { showToast } from "../_components/toast";
import { OfflineArticle, SavedArticleCard } from "./offline-article-view";
import styles from "./offline.module.css";

export function OfflineEducation({ slug }: { slug: string | null }) {
  const [articles, setArticles] = useState<SavedEducationArticle[]>();
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<string>();

  useEffect(() => {
    let current = true;
    const read = slug
      ? offlineDb().education.get(slug).then((article) => (article ? [article] : []))
      : offlineDb().education.toArray();
    void read
      .then((saved) => {
        if (current) setArticles(saved);
      })
      .catch(() => {
        if (current) setError("Salinan panduan tidak dapat dibaca dari perangkat.");
      });
    return () => {
      current = false;
    };
  }, [slug]);

  async function remove(entry: SavedEducationArticle) {
    setDeleting(entry.slug);
    setError("");
    try {
      await offlineDb().education.delete(entry.slug);
      setArticles((previous) => previous?.filter((saved) => saved.slug !== entry.slug));
      showToast("Salinan panduan dihapus dari perangkat.");
    } catch {
      setError("Salinan belum terhapus. Coba lagi.");
    } finally {
      setDeleting(undefined);
    }
  }

  return (
    <section className={styles.section} aria-labelledby="offline-education-title">
      {!slug ? (
        <div className={styles.sectionHeader}>
          <div className={styles.sectionHeadingGroup}>
            <h2 id="offline-education-title">Panduan tersimpan</h2>
            {articles && articles.length > 0 && (
              <span className={styles.countChip}>{articles.length} panduan di perangkat</span>
            )}
          </div>
          {articles && articles.length > 0 && (
            <a className={styles.secondaryPill} href={educationPath}>
              Buka Pusat Edukasi <ArrowRight size={15} aria-hidden="true" />
            </a>
          )}
        </div>
      ) : (
        <h2 id="offline-education-title" className="sr-only">
          Panduan tersimpan
        </h2>
      )}

      {error && (
        <>
          <div className={styles.alertBanner} role="alert">
            <AlertCircle size={17} aria-hidden="true" />
            <span>{error}</span>
          </div>
          {!articles && (
            <div className={styles.bottomActions}>
              {slug && (
                <a className={styles.secondaryPill} href={offlineEducationPath()}>
                  <ArrowLeft size={15} aria-hidden="true" /> Semua panduan tersimpan
                </a>
              )}
              <a className={styles.primaryPill} href={slug ? educationArticlePath(slug) : educationPath}>
                {slug ? "Buka panduan daring" : "Buka Pusat Edukasi"} <ArrowRight size={16} aria-hidden="true" />
              </a>
            </div>
          )}
        </>
      )}

      {!articles && !error && (
        <div className={styles.statusCard}>
          <p role="status">Memuat panduan…</p>
        </div>
      )}

      {articles?.length === 0 && (
        <div className={styles.emptyCard}>
          <span className={styles.emptyIcon} aria-hidden="true">
            <BookOpen size={25} />
          </span>
          <h3>{slug ? "Panduan belum tersimpan" : "Belum ada panduan tersimpan"}</h3>
          <p>
            {slug
              ? "Panduan ini belum tersimpan di perangkat."
              : "Belum ada panduan yang tersimpan di perangkat."}
          </p>
          <div className={styles.emptyActions}>
            {slug && (
              <a className={styles.secondaryPill} href={offlineEducationPath()}>
                <ArrowLeft size={15} aria-hidden="true" /> Semua panduan tersimpan
              </a>
            )}
            <a className={styles.primaryPill} href={slug ? educationArticlePath(slug) : educationPath}>
              {slug ? "Buka panduan daring" : "Buka Pusat Edukasi"} <ArrowRight size={16} aria-hidden="true" />
            </a>
          </div>
        </div>
      )}

      {articles?.length ? (
        slug ? (
          <OfflineArticle key={articles[0].slug} saved={articles[0]} />
        ) : (
          <ul className={styles.articleGrid}>
            {articles.map((entry) => (
              <SavedArticleCard key={entry.slug} entry={entry} deleting={Boolean(deleting)} onRemove={remove} />
            ))}
          </ul>
        )
      ) : null}
    </section>
  );
}
