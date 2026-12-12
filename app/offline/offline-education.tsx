"use client";

import Image from "next/image";
import type { JSONContent } from "@tiptap/core";
import { useEffect, useState } from "react";
import { educationArticlePath, educationPath, offlineEducationPath } from "@/lib/routes";
import { mapEducationImageSources } from "@/lib/education-images";
import { offlineDb, type SavedEducationArticle } from "@/lib/pwa/storage";
import { ArticleRichText } from "../edukasi/article-rich-text";
import styles from "./offline.module.css";

export function OfflineEducation({ slug }: { slug: string | null }) {
  const [articles, setArticles] = useState<SavedEducationArticle[]>();
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<string>();

  useEffect(() => {
    let current = true;
    const read = slug
      ? offlineDb().education.get(slug).then((article) => article ? [article] : [])
      : offlineDb().education.toArray();
    void read.then((saved) => {
      if (current) setArticles(saved);
    }).catch(() => {
      if (current) setError("Salinan panduan tidak dapat dibaca dari perangkat.");
    });
    return () => { current = false; };
  }, [slug]);

  async function remove(entry: SavedEducationArticle) {
    setDeleting(entry.slug);
    setError("");
    try {
      await offlineDb().education.delete(entry.slug);
      setArticles((previous) => previous?.filter((saved) => saved.slug !== entry.slug));
    } catch {
      setError("Salinan belum terhapus. Coba lagi.");
    } finally {
      setDeleting(undefined);
    }
  }

  return (
    <section className={styles.panel} aria-labelledby="offline-education-title">
      <h2 id="offline-education-title">Panduan tersimpan</h2>
      {error && <p role="alert">{error}</p>}
      {!articles && !error && <p role="status">Memuat panduan…</p>}
      {articles?.length === 0 && <p>{slug ? "Panduan ini belum tersimpan di perangkat." : "Belum ada panduan yang tersimpan di perangkat."}</p>}
      {articles?.length ? slug ? (
        <OfflineArticle key={articles[0].slug} saved={articles[0]} />
      ) : (
        <ul className={styles.list}>
          {articles.map((entry) => (
            <li key={entry.slug}>
              <a href={offlineEducationPath(entry.slug)}>{entry.article.title}</a>
              <button type="button" aria-label={`Hapus salinan ${entry.article.title}`} disabled={Boolean(deleting)} onClick={() => void remove(entry)}>Hapus salinan</button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className={styles.actions}>
        {slug && <a href={offlineEducationPath()}>Semua panduan tersimpan</a>}
        <a href={slug ? educationArticlePath(slug) : educationPath}>{slug ? "Buka panduan daring" : "Buka Pusat Edukasi"}</a>
      </div>
    </section>
  );
}

function OfflineArticle({ saved }: { saved: SavedEducationArticle }) {
  const [images, setImages] = useState<Record<string, string>>();
  const { article } = saved;

  useEffect(() => {
    const urls = Object.fromEntries(Object.entries(saved.images).map(([source, blob]) => [source, URL.createObjectURL(blob)]));
    let current = true;
    queueMicrotask(() => { if (current) setImages(urls); });
    return () => {
      current = false;
      for (const url of Object.values(urls)) URL.revokeObjectURL(url);
    };
  }, [saved]);

  if (!images) return <p role="status">Membuka panduan…</p>;
  const cover = article.thumbnailSrc ? images[article.thumbnailSrc] : undefined;
  const content = mapEducationImageSources(article.content as JSONContent, (source) => images[source] ?? "");
  return (
    <article>
      <h3>{article.title}</h3>
      <p>{article.summary}</p>
      {cover && <Image src={cover} alt="" width={600} height={400} className={styles.cover} unoptimized />}
      <div className="education-rich-text">
        <ArticleRichText content={content} />
      </div>
    </article>
  );
}
