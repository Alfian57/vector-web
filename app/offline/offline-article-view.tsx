"use client";

import Image from "next/image";
import type { JSONContent } from "@tiptap/core";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Bug,
  CalendarDays,
  ClipboardList,
  Leaf,
  ScanLine,
  Sprout,
  Trash2,
  UserRound,
  WifiOff,
} from "lucide-react";
import { educationArticlePath, offlineEducationPath } from "@/lib/routes";
import { mapEducationImageSources } from "@/lib/education-images";
import type { SavedEducationArticle } from "@/lib/pwa/storage";
import { ArticleRichText } from "../edukasi/article-rich-text";
import styles from "./offline.module.css";

function offlineCategoryVisual(category: string) {
  const name = category.toLocaleLowerCase("id-ID");
  if (name.includes("cabai")) return { fallbackImage: "/education/leaf.webp", Icon: Leaf };
  if (name.includes("jagung")) return { fallbackImage: "/education/notebook.webp", Icon: Sprout };
  if (name.startsWith("ai")) return { fallbackImage: "/education/report.webp", Icon: ScanLine };
  if (name.includes("lapor")) return { fallbackImage: "/education/report.webp", Icon: ClipboardList };
  if (name.includes("hama") || name.includes("penyakit")) return { fallbackImage: "/education/leaf.webp", Icon: Bug };
  if (name.includes("pengamatan")) return { fallbackImage: "/education/notebook.webp", Icon: Leaf };
  return { fallbackImage: "/education/notebook.webp", Icon: BookOpen };
}

export function SavedArticleCard({
  entry,
  deleting,
  onRemove,
}: {
  entry: SavedEducationArticle;
  deleting: boolean;
  onRemove: (entry: SavedEducationArticle) => Promise<void>;
}) {
  const { article, images } = entry;
  const { Icon, fallbackImage } = offlineCategoryVisual(article.category);
  const [thumbnailUrl, setThumbnailUrl] = useState<string>();

  useEffect(() => {
    const blob = article.thumbnailSrc ? images[article.thumbnailSrc] : undefined;
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    let current = true;
    queueMicrotask(() => {
      if (current) setThumbnailUrl(url);
    });
    return () => {
      current = false;
      URL.revokeObjectURL(url);
    };
  }, [article.thumbnailSrc, images]);

  return (
    <li className={styles.articleCard}>
      <div className={styles.cardArt} aria-hidden="true">
        <Image src={thumbnailUrl ?? fallbackImage} alt="" width={600} height={375} unoptimized />
      </div>
      <div className={styles.cardCopy}>
        <div className={styles.cardBadges}>
          <span className={styles.badge}>
            <Icon size={16} aria-hidden="true" /> {article.category}
          </span>
          <span className={`${styles.badge} ${styles.badgeSubtle}`}>
            <WifiOff size={13} aria-hidden="true" /> Tersimpan
          </span>
        </div>
        <h3 className={styles.cardTitle}>
          <a href={offlineEducationPath(entry.slug)}>{article.title}</a>
        </h3>
        <p className={styles.cardSummary}>{article.summary}</p>
        <div className={styles.cardFooter}>
          <span className={styles.author}>
            <UserRound size={15} aria-hidden="true" /> {article.author}
          </span>
          <a className={styles.cardReadLink} href={offlineEducationPath(entry.slug)}>
            Baca panduan <ArrowRight size={15} aria-hidden="true" />
          </a>
        </div>
        <div className={styles.cardManage}>
          <button
            type="button"
            className={styles.dangerButton}
            aria-label={`Hapus salinan ${article.title}`}
            disabled={deleting}
            onClick={() => void onRemove(entry)}
          >
            <Trash2 size={14} aria-hidden="true" /> Hapus salinan
          </button>
        </div>
      </div>
    </li>
  );
}

export function OfflineArticle({ saved }: { saved: SavedEducationArticle }) {
  const [images, setImages] = useState<Record<string, string>>();
  const { article } = saved;
  const { Icon } = offlineCategoryVisual(article.category);

  useEffect(() => {
    const urls = Object.fromEntries(
      Object.entries(saved.images).map(([source, blob]) => [source, URL.createObjectURL(blob)]),
    );
    let current = true;
    queueMicrotask(() => {
      if (current) setImages(urls);
    });
    return () => {
      current = false;
      for (const url of Object.values(urls)) URL.revokeObjectURL(url);
    };
  }, [saved]);

  if (!images) {
    return (
      <div className={styles.statusCard}>
        <p role="status">Membuka panduan…</p>
      </div>
    );
  }

  const cover = article.thumbnailSrc ? images[article.thumbnailSrc] : undefined;
  const content = mapEducationImageSources(article.content as JSONContent, (source) => images[source] ?? "");

  return (
    <>
      <nav className={styles.breadcrumb} aria-label="Jejak navigasi panduan offline">
        <a href={offlineEducationPath()}>
          <ArrowLeft size={16} aria-hidden="true" /> Semua panduan tersimpan
        </a>
        <span aria-hidden="true">/</span>
        <span>{article.category}</span>
      </nav>

      <article>
        <header className={`${styles.articleHero} ${cover ? "" : styles.articleHeroFull}`}>
          <div className={styles.articleHeroCopy}>
            <div className={styles.cardBadges}>
              <span className={styles.badge}>
                <Icon size={18} aria-hidden="true" /> {article.category}
              </span>
              <span className={`${styles.badge} ${styles.badgeSubtle}`}>
                <WifiOff size={14} aria-hidden="true" /> Salinan offline
              </span>
            </div>
            <h3 className={styles.articleTitle}>{article.title}</h3>
            <p className={styles.articleSummary}>{article.summary}</p>
          </div>
          {cover && (
            <div className={styles.articleHeroArt} aria-hidden="true">
              <svg className={styles.heroContours} viewBox="0 0 640 420" preserveAspectRatio="none">
                <path d="M0 312C106 284 121 136 255 162S444 51 640 76V420H0Z" fill="#dce5c7" />
                <path d="M0 384C144 243 208 368 355 259S529 181 640 205V420H0Z" fill="#c7d6ab" />
              </svg>
              <Image src={cover} alt="" width={600} height={400} className={styles.cover} unoptimized />
            </div>
          )}
          <div className={styles.articleMeta}>
            <div className={styles.metaItem}>
              <span className={styles.metaIcon}>
                <UserRound size={17} aria-hidden="true" />
              </span>
              <div>
                <span className={styles.metaLabel}>Disusun oleh</span>
                <span className={styles.metaValue}>{article.author}</span>
              </div>
            </div>
            {article.publishedAt && (
              <div className={styles.metaItem}>
                <CalendarDays size={17} aria-hidden="true" />
                <div>
                  <span className={styles.metaLabel}>Diterbitkan</span>
                  <time className={styles.metaValue} dateTime={article.publishedAt}>
                    {new Intl.DateTimeFormat("id-ID", { dateStyle: "long" }).format(new Date(article.publishedAt))}
                  </time>
                </div>
              </div>
            )}
            <a className={`${styles.secondaryPill} ${styles.metaAction}`} href={educationArticlePath(article.slug)}>
              Buka panduan daring <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </div>
        </header>

        <div className={styles.readingLayout}>
          <div className={styles.readingSurface}>
            <div className={`education-rich-text ${styles.articleBody}`}>
              <ArticleRichText content={content} />
            </div>
          </div>
          <aside className={styles.fieldNote}>
            <span className={styles.noteIcon} aria-hidden="true">
              <Sprout size={22} />
            </span>
            <span className={styles.noteEyebrow}>Salinan perangkat</span>
            <h4>Mode baca offline</h4>
            <p>
              Panduan ini dibaca dari penyimpanan perangkat. Gunakan informasi ini untuk mendukung pengamatan di lahan
              dan diskusikan temuan bersama penyuluh setempat.
            </p>
          </aside>
        </div>
      </article>
    </>
  );
}
