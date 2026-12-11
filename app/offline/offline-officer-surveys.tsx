"use client";

import { useEffect, useState } from "react";
import { cropLabels, findings, formatDate } from "@/lib/domain";
import { offlineSurveysPath, officerSurveysPath } from "@/lib/routes";
import { deviceSignOutKey, officerDeviceAccountKey } from "@/lib/pwa/device-session";
import { readOfficerCopy, removeOfficerCopy } from "@/lib/pwa/officer-surveys";
import { offlineDb, type OfflineMap, type SavedOfficerSurveyCopy } from "@/lib/pwa/storage";
import type { OfficerSurveyCopy } from "@/lib/surveys";
import { RadarMap } from "../_components/radar-map";
import styles from "./offline.module.css";

type SurveyView = { copy: SavedOfficerSurveyCopy; map: OfflineMap | undefined };

export function OfflineOfficerSurveys({ id }: { id: string | null }) {
  const [view, setView] = useState<SurveyView | null>();
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let pending: AbortController | undefined;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    function checkAccess() {
      pending?.abort();
      clearTimeout(expiry);
      const { signal } = pending = new AbortController();
      void Promise.all([readOfficerCopy(signal), offlineDb().maps.get("karawang")]).then(([copy, map]) => {
        if (signal.aborted) return;
        setView(copy ? { copy, map } : null);
        if (copy) {
          expiry = setTimeout(() => {
            setView(null);
            void removeOfficerCopy(copy).catch(() => {});
          }, Math.max(0, Date.parse(copy.validUntil) - Date.now()));
        }
      }).catch(() => {
        if (!signal.aborted) {
          setView(null);
          setError("Akses ke salinan survei belum dapat diperiksa. Coba buka kembali halaman ini.");
        }
      });
    }
    function refresh() {
      setView(undefined);
      setError("");
      checkAccess();
    }
    function onStorage(event: StorageEvent) {
      if (event.key === officerDeviceAccountKey || event.key === deviceSignOutKey || event.key === null) refresh();
    }
    function onVisibility() {
      if (!document.hidden) refresh();
    }
    checkAccess();
    window.addEventListener("storage", onStorage);
    window.addEventListener("online", refresh);
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      pending?.abort();
      clearTimeout(expiry);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("online", refresh);
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  async function remove(copy: SavedOfficerSurveyCopy) {
    setDeleting(true);
    setError("");
    try {
      await removeOfficerCopy(copy);
      setView((current) => current?.copy === copy ? null : current);
    } catch {
      setError("Salinan belum terhapus. Coba lagi.");
    } finally {
      setDeleting(false);
    }
  }

  const survey = id && view?.copy.surveys.find((entry) => entry.id === id);
  return (
    <section className={styles.panel} aria-labelledby="offline-surveys-title">
      <h2 id="offline-surveys-title">Survei PPL tersimpan</h2>
      {error && <p role="alert">{error}</p>}
      {view === undefined && <p role="status">Memeriksa salinan survei…</p>}
      {view === null && !error && <p>Salinan survei tidak tersedia. Masuk sebagai PPL dan siapkan survei saat terhubung.</p>}
      {view && (
        <>
          <p>Disimpan <time dateTime={view.copy.savedAt}>{formatDate(view.copy.savedAt)} WIB</time></p>
          {id ? (
            survey ? <SavedSurvey survey={survey} map={view.map} /> : <p>Survei ini tidak ada dalam salinan perangkat.</p>
          ) : view.copy.surveys.length ? (
            <ul className={styles.list}>
              {view.copy.surveys.map((entry) => (
                <li key={entry.id}>
                  <a href={offlineSurveysPath(entry.id)}>{entry.districtName} · {cropLabels[entry.crop]} · {findings[entry.finding]}</a>
                  <span>Tenggat {formatDate(entry.dueAt)} WIB · {entry.plots.length} petak</span>
                </li>
              ))}
            </ul>
          ) : <p>Tidak ada survei aktif saat salinan disiapkan.</p>}
        </>
      )}
      <div className={styles.actions}>
        {id && <a href={offlineSurveysPath()}>Semua survei tersimpan</a>}
        <a href={officerSurveysPath}>Buka Survei lapangan daring</a>
        {view && !id && <button type="button" disabled={deleting} onClick={() => void remove(view.copy)}>Hapus salinan survei</button>}
      </div>
    </section>
  );
}

function SavedSurvey({ survey, map }: { survey: OfficerSurveyCopy["surveys"][number]; map?: OfflineMap }) {
  return (
    <>
      <h3>{survey.districtName} · {cropLabels[survey.crop]} · {findings[survey.finding]}</h3>
      <p>Tenggat {formatDate(survey.dueAt)} WIB</p>
      {map && (
        <div className={`dashboard-theme ${styles.map}`}>
          <RadarMap online={false} offlineMap={map} focusedDistrict={survey.districtId} plotLocations={survey.plots} />
        </div>
      )}
      {survey.plots.length ? (
        <table className={styles.coordinates}>
          <caption>Koordinat petak peserta</caption>
          <thead><tr><th scope="col">Petak</th><th scope="col">Lintang</th><th scope="col">Bujur</th></tr></thead>
          <tbody>
            {survey.plots.map((plot) => (
              <tr key={plot.id}><th scope="row">{plot.name}</th><td>{plot.latitude.toFixed(6)}</td><td>{plot.longitude.toFixed(6)}</td></tr>
            ))}
          </tbody>
        </table>
      ) : <p>Belum ada petak peserta yang tersimpan untuk survei ini.</p>}
    </>
  );
}
