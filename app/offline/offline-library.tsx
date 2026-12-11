"use client";

import { useSearchParams } from "next/navigation";
import { offlineEducationPath, offlineSurveysPath } from "@/lib/routes";
import { OfflineEducation } from "./offline-education";
import { OfflineOfficerSurveys } from "./offline-officer-surveys";
import styles from "./offline.module.css";

export function OfflineLibrary() {
  const parameters = useSearchParams();
  const view = parameters.get("view");

  return (
    <>
      <nav className={styles.actions} aria-label="Tersimpan offline">
        <a href={offlineEducationPath()} aria-current={view === "education" ? "page" : undefined}>Panduan Edukasi</a>
        <a href={offlineSurveysPath()} aria-current={view === "ppl" ? "page" : undefined}>Survei PPL</a>
      </nav>
      {view === "education" && <OfflineEducation slug={parameters.get("article")} />}
      {view === "ppl" && <OfflineOfficerSurveys id={parameters.get("survey")} />}
    </>
  );
}
