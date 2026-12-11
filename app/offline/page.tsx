import { Suspense } from "react";
import type { Metadata } from "next";
import { homePath } from "@/lib/routes";
import { OfflineLibrary } from "./offline-library";
import styles from "./offline.module.css";

export const metadata: Metadata = { title: "Tersimpan offline · VECTOR" };

export default function OfflinePage() {
  return (
    <main className={styles.page}>
      <a href={homePath}>Beranda VECTOR</a>
      <h1>Tersimpan offline</h1>
      <Suspense fallback={<p role="status">Memuat salinan perangkat…</p>}>
        <OfflineLibrary />
      </Suspense>
    </main>
  );
}
