"use client";

import { Bell, Check, MapPin, RefreshCw } from "lucide-react";
import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { formatDate } from "@/lib/domain";
import { dashboardPageSize } from "@/lib/pagination";
import { normalizeBrowserPage, pageQueryValue, parsePageIndex, patchBrowserQuery } from "@/lib/query-state";
import { radarPlotsPath } from "@/lib/routes";
import { tw } from "@/lib/tw";
import { AlertDestinations } from "./alert-destinations";
import { DashboardSkeleton, DashboardState } from "./dashboard-state";
import { Pagination } from "./pagination";
import { useAlerts } from "./use-alerts";

export function FarmerAlerts({ online }: { online: boolean }) {
  const { alerts, issue, marking, markAlertRead, retryAlerts, subscribed, busy, togglePushNotifications } = useAlerts();
  const search = useSearchParams();
  const unreadOnly = search.get("read") === "unread";
  const rawPage = search.get("page");
  const page = parsePageIndex(rawPage);
  const unread = alerts?.filter((alert) => !alert.read).length ?? 0;
  const visible = alerts?.filter((alert) => !unreadOnly || !alert.read) ?? [];
  const totalPages = Math.ceil(visible.length / dashboardPageSize);
  const currentPage = Math.min(page, Math.max(0, totalPages - 1));

  useEffect(() => {
    if (alerts) normalizeBrowserPage("page", rawPage, currentPage);
  }, [alerts, currentPage, rawPage]);

  return (
    <>
      <div className={tw("page-heading")}>
        <div>
          <h1>Peringatan wilayah</h1>
          <p>Kabar dari kecamatan tempat petak pantauan Anda terdaftar.</p>
        </div>
        <a className={tw("secondary")} href={radarPlotsPath}>
          <MapPin size={16} aria-hidden="true" /> Kelola petak pantauan
        </a>
      </div>
      <section className="farmer-alert-settings" aria-label="Pengaturan notifikasi">
        <span className="farmer-feature-icon">
          <Bell size={20} aria-hidden="true" />
        </span>
        <div>
          <h2>Terima kabar di perangkat</h2>
          <p>
            {subscribed
              ? "Notifikasi perangkat aktif."
              : "Aktifkan notifikasi agar kabar wilayah lebih mudah diketahui."}{" "}
            Peringatan tetap dapat dibaca di halaman ini.
          </p>
        </div>
        <button
          type="button"
          className={tw("secondary")}
          disabled={!online || busy || subscribed === undefined}
          onClick={() => void togglePushNotifications()}
        >
          {busy ? "Memperbarui…" : subscribed ? "Nonaktifkan notifikasi" : "Aktifkan notifikasi"}
        </button>
      </section>
      <div className="farmer-alert-toolbar">
        <div className="farmer-choice-group" role="group" aria-label="Tampilkan peringatan">
          <button
            type="button"
            aria-pressed={!unreadOnly}
            onClick={() => patchBrowserQuery({ read: null, page: null })}
          >
            Semua {alerts && <span>{alerts.length}</span>}
          </button>
          <button
            type="button"
            aria-pressed={unreadOnly}
            onClick={() => patchBrowserQuery({ read: "unread", page: null })}
          >
            Belum dibaca {alerts && <span>{unread}</span>}
          </button>
        </div>
        <button type="button" className={tw("secondary")} disabled={!online} onClick={retryAlerts}>
          <RefreshCw size={15} aria-hidden="true" /> Perbarui
        </button>
      </div>
      {!online && (
        <DashboardState
          compact
          kind="offline"
          title="Sambungkan untuk memperbarui peringatan"
          description="Daftar yang sudah dimuat tetap dapat Anda baca."
        />
      )}
      {issue && (
        <DashboardState
          compact
          kind="error"
          title="Peringatan belum dapat diperbarui"
          description={issue}
          action={
            <button type="button" className={tw("secondary")} onClick={retryAlerts} disabled={!online}>
              Coba lagi
            </button>
          }
        />
      )}
      {alerts ? (
        visible.length ? (
          <section className="farmer-alert-list" aria-label="Riwayat peringatan">
            {visible.slice(currentPage * dashboardPageSize, (currentPage + 1) * dashboardPageSize).map((alert) => (
              <article key={alert.id} className="farmer-alert-card" data-unread={!alert.read || undefined}>
                <div className="farmer-alert-card-top">
                  <span className="farmer-alert-place">
                    <MapPin size={14} aria-hidden="true" /> {alert.districtName}
                  </span>
                  <span className={tw(alert.read ? "tag" : "tag tag-verified")}>{alert.read ? "Dibaca" : "Baru"}</span>
                </div>
                <h2>{alert.title}</h2>
                <p>{alert.body}</p>
                <time dateTime={alert.createdAt}>{formatDate(alert.createdAt)} WIB</time>
                <div className="farmer-alert-card-bottom">
                  <AlertDestinations />
                  {!alert.read && (
                    <button
                      type="button"
                      className={tw("secondary")}
                      disabled={!online || Boolean(marking)}
                      onClick={() => void markAlertRead(alert.id)}
                    >
                      <Check size={15} aria-hidden="true" /> {marking === alert.id ? "Menyimpan…" : "Tandai dibaca"}
                    </button>
                  )}
                </div>
              </article>
            ))}
            {alerts.length === 100 && <p className="farmer-alert-limit">Menampilkan 100 peringatan terbaru.</p>}
            <Pagination
              label="Halaman peringatan"
              page={currentPage}
              totalPages={totalPages}
              hasNext={currentPage < totalPages - 1}
              onPage={(next) => patchBrowserQuery({ page: pageQueryValue(next) })}
            />
          </section>
        ) : (
          <DashboardState
            kind={unreadOnly ? "filtered" : "empty"}
            title={unreadOnly ? "Semua peringatan sudah dibaca" : "Belum ada peringatan wilayah"}
            description={
              unreadOnly
                ? "Kabar yang sudah dibaca tetap tersedia pada pilihan Semua."
                : "Daftarkan petak pantauan untuk mengikuti kabar kecamatan. Tidak ada peringatan bukan berarti lahan bebas gangguan."
            }
            action={
              !unreadOnly && (
                <a className={tw("secondary")} href={radarPlotsPath}>
                  Tambah petak pantauan
                </a>
              )
            }
          />
        )
      ) : !issue && online ? (
        <DashboardSkeleton label="Memuat peringatan…" kind="list" rows={3} />
      ) : null}
    </>
  );
}
