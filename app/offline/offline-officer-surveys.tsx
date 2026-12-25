"use client";

import { useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, ArrowUpRight, CalendarDays, ClipboardList, MapPin, Trash2 } from "lucide-react";
import { cropLabels, findings, formatDate } from "@/lib/domain";
import { offlineSurveysPath, officerSurveysPath } from "@/lib/routes";
import { deviceSignOutKey, officerDeviceAccountKey } from "@/lib/pwa/device-session";
import { readOfficerCopy, removeOfficerCopy } from "@/lib/pwa/officer-surveys";
import { offlineDb, type OfflineMap, type SavedOfficerSurveyCopy } from "@/lib/pwa/storage";
import type { OfficerSurveyCopy } from "@/lib/surveys";
import { RadarMap } from "../_components/radar-map";
import { showToast } from "../_components/toast";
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
      const { signal } = (pending = new AbortController());
      void Promise.all([readOfficerCopy(signal), offlineDb().maps.get("karawang")])
        .then(([copy, map]) => {
          if (signal.aborted) return;
          setView(copy ? { copy, map } : null);
          if (copy) {
            expiry = setTimeout(() => {
              setView(null);
              void removeOfficerCopy(copy).catch(() => {});
            }, Math.max(0, Date.parse(copy.validUntil) - Date.now()));
          }
        })
        .catch(() => {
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
      setView((current) => (current?.copy === copy ? null : current));
      showToast("Salinan survei dihapus dari perangkat.");
    } catch {
      setError("Salinan belum terhapus. Coba lagi.");
    } finally {
      setDeleting(false);
    }
  }

  const survey = id && view?.copy.surveys.find((entry) => entry.id === id);

  return (
    <section className={styles.section} aria-labelledby="offline-surveys-title">
      {!id ? (
        <div className={styles.sectionHeader}>
          <div className={styles.sectionHeadingGroup}>
            <h2 id="offline-surveys-title">Survei PPL tersimpan</h2>
            {view && view.copy.surveys.length > 0 && (
              <span className={styles.countChip}>{view.copy.surveys.length} survei aktif</span>
            )}
          </div>
          {view && (
            <a className={styles.secondaryPill} href={officerSurveysPath}>
              Buka Survei lapangan daring <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          )}
        </div>
      ) : (
        <h2 id="offline-surveys-title" className="sr-only">
          Survei PPL tersimpan
        </h2>
      )}

      {error && (
        <div className={styles.alertBanner} role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {view === undefined && (
        <div className={styles.statusCard}>
          <p role="status">Memeriksa salinan survei…</p>
        </div>
      )}

      {view === null && !error && (
        <div className={styles.emptyCard}>
          <span className={styles.emptyIcon} aria-hidden="true">
            <ClipboardList size={25} />
          </span>
          <h3>Salinan survei belum tersedia</h3>
          <p>Salinan survei tidak tersedia. Masuk sebagai PPL dan siapkan survei saat terhubung.</p>
          <div className={styles.emptyActions}>
            {id && (
              <a className={styles.secondaryPill} href={offlineSurveysPath()}>
                <ArrowLeft size={15} aria-hidden="true" /> Semua survei tersimpan
              </a>
            )}
            <a className={styles.primaryPill} href={officerSurveysPath}>
              Buka Survei lapangan daring <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </div>
        </div>
      )}

      {view && (
        <>
          {id && (
            <nav className={styles.breadcrumb} aria-label="Jejak navigasi survei offline">
              <a href={offlineSurveysPath()}>
                <ArrowLeft size={16} aria-hidden="true" /> Semua survei tersimpan
              </a>
              <span aria-hidden="true">/</span>
              <span>{survey ? survey.districtName : "Detail survei"}</span>
            </nav>
          )}

          <div className={styles.surveyMetaRow}>
            <span>
              Disimpan <time dateTime={view.copy.savedAt}>{formatDate(view.copy.savedAt)} WIB</time>
            </span>
            {!id && (
              <button
                type="button"
                className={styles.dangerButton}
                disabled={deleting}
                onClick={() => void remove(view.copy)}
              >
                <Trash2 size={14} aria-hidden="true" /> Hapus salinan survei
              </button>
            )}
          </div>

          {id ? (
            survey ? (
              <SavedSurvey survey={survey} map={view.map} />
            ) : (
              <div className={styles.emptyCard}>
                <span className={styles.emptyIcon} aria-hidden="true">
                  <ClipboardList size={25} />
                </span>
                <p>Survei ini tidak ada dalam salinan perangkat.</p>
                <div className={styles.emptyActions}>
                  <a className={styles.primaryPill} href={officerSurveysPath}>
                    Buka Survei lapangan daring <ArrowUpRight size={15} aria-hidden="true" />
                  </a>
                </div>
              </div>
            )
          ) : view.copy.surveys.length ? (
            <ul className={styles.surveyGrid}>
              {view.copy.surveys.map((entry) => (
                <li key={entry.id} className={styles.surveyCard}>
                  <div className={styles.cardBadges}>
                    <span className={styles.badge}>
                      <MapPin size={14} aria-hidden="true" /> {entry.districtName}
                    </span>
                    <span className={`${styles.badge} ${styles.badgeSubtle}`}>{cropLabels[entry.crop]}</span>
                  </div>
                  <a className={styles.surveyCardTitle} href={offlineSurveysPath(entry.id)}>
                    {entry.districtName} · {cropLabels[entry.crop]} · {findings[entry.finding]}
                  </a>
                  <span className={styles.surveyCardMeta}>
                    Tenggat {formatDate(entry.dueAt)} WIB · {entry.plots.length} petak
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className={styles.emptyCard}>
              <span className={styles.emptyIcon} aria-hidden="true">
                <ClipboardList size={25} />
              </span>
              <p>Tidak ada survei aktif saat salinan disiapkan.</p>
            </div>
          )}

          {id && survey && (
            <div className={styles.bottomActions}>
              <a className={styles.secondaryPill} href={officerSurveysPath}>
                Buka Survei lapangan daring <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function SavedSurvey({ survey, map }: { survey: OfficerSurveyCopy["surveys"][number]; map?: OfflineMap }) {
  return (
    <div className={styles.surveyDetailSurface}>
      <div className={styles.surveyDetailHeader}>
        <div className={styles.cardBadges}>
          <span className={styles.badge}>
            <MapPin size={15} aria-hidden="true" /> {survey.districtName}
          </span>
          <span className={`${styles.badge} ${styles.badgeSubtle}`}>{cropLabels[survey.crop]}</span>
        </div>
        <h3>
          {survey.districtName} · {cropLabels[survey.crop]} · {findings[survey.finding]}
        </h3>
        <p className={styles.surveyDue}>
          <CalendarDays size={15} aria-hidden="true" /> Tenggat {formatDate(survey.dueAt)} WIB
        </p>
      </div>

      {map && (
        <div className={`dashboard-theme ${styles.map}`}>
          <RadarMap online={false} offlineMap={map} focusedDistrict={survey.districtId} plotLocations={survey.plots} />
        </div>
      )}

      {survey.plots.length ? (
        <div className={styles.tableScroll}>
          <table className={styles.coordinates}>
            <caption>Koordinat petak peserta</caption>
            <thead>
              <tr>
                <th scope="col">Petak</th>
                <th scope="col">Lintang</th>
                <th scope="col">Bujur</th>
              </tr>
            </thead>
            <tbody>
              {survey.plots.map((plot) => (
                <tr key={plot.id}>
                  <th scope="row">{plot.name}</th>
                  <td>{plot.latitude.toFixed(6)}</td>
                  <td>{plot.longitude.toFixed(6)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className={styles.surveyCardMeta}>Belum ada petak peserta yang tersimpan untuk survei ini.</p>
      )}
    </div>
  );
}
