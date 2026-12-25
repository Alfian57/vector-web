"use client";

import { useEffect, useState } from "react";
import { ArrowRight, BookMarked } from "lucide-react";
import { offlineEducationPath } from "@/lib/routes";
import { saveOfflineArticle } from "@/lib/pwa/education";
import { offlineDb } from "@/lib/pwa/storage";
import { showToast } from "../_components/toast";
import styles from "./education.module.css";

export function SaveOffline({ slug }: { slug: string }) {
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    void offlineDb().education.get(slug).then((article) => {
      if (current) setSaved(Boolean(article));
    }).catch(() => {});
    return () => { current = false; };
  }, [slug]);

  async function save() {
    setSaving(true);
    setError("");
    try {
      await saveOfflineArticle(slug);
      setSaved(true);
      showToast("Panduan siap dibaca offline.");
    } catch {
      setError("Panduan belum tersimpan. Periksa koneksi dan ruang penyimpanan, lalu coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.offlineActions}>
      <button className={styles.searchButton} type="button" disabled={saving} onClick={() => void save()}>
        {saving ? "Menyimpan panduan…" : saved ? "Perbarui salinan offline" : "Simpan untuk offline"}
      </button>
      {saved && (
        <a className={styles.savedCopyLink} href={offlineEducationPath(slug)}>
          <BookMarked size={16} aria-hidden="true" /> Baca salinan tersimpan <ArrowRight size={15} aria-hidden="true" />
        </a>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
