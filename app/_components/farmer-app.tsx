"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { CloudOff, Radio } from "lucide-react";
import { prepareRadarShell } from "@/lib/pwa/radar-shell";
import { disconnectDevicePush } from "@/lib/pwa/push";
import { dashboardForRole, radarScreen, whatsappLinkPath, type RadarScreen } from "@/lib/routes";
import { DashboardWorkspace } from "./dashboard-workspace";
import { DashboardState } from "./dashboard-state";
import { DashboardWorkspaceLoading } from "./dashboard-workspace-loading";
import { Plots } from "./plots";
import { FarmerReports } from "./farmer-reports";
import { RadarView } from "./radar-view";
import { useRadar } from "./use-radar";
import { useFarmerWorkspace } from "./use-farmer-workspace";
import { showToast } from "./toast";
import { patchBrowserQuery } from "@/lib/query-state";
import { tw } from "@/lib/tw";

const notices: Record<string, string> = {
  "ppl-required": "Dasbor PPL hanya tersedia untuk akun petugas.",
  "admin-required": "Panel pengelolaan hanya tersedia untuk akun Admin.",
  "report-saved": "Laporan tersimpan di perangkat.",
};

export function FarmerApp({ initialScreen }: { initialScreen: RadarScreen }) {
  const pathname = usePathname();
  const params = useSearchParams();
  // When the worker serves the cached Radar document, the browser keeps the requested URL.
  const screen = initialScreen.section === "radar" ? (radarScreen(pathname) ?? initialScreen) : initialScreen;
  const destination = `${pathname}${params.size ? `?${params}` : ""}`;
  const workspace = useFarmerWorkspace(destination, screen.section === "reports");
  const { account, online, sessionIssue, canRetryCachedSession, clearSession, retrySession, queue, queueReady, queueIssue, message } =
    workspace;
  const radar = useRadar(account?.role === "farmer", "farmer", screen.section === "radar");
  const noticeCode = params.get("notice") ?? "";
  const notice = notices[noticeCode];
  const lastAnnouncedNotice = useRef("");

  const signedIn = account?.role === "farmer";
  useEffect(() => {
    if (!notice) {
      lastAnnouncedNotice.current = "";
      return;
    }
    if (lastAnnouncedNotice.current === noticeCode) return;
    lastAnnouncedNotice.current = noticeCode;
    showToast(notice, noticeCode === "report-saved" ? "success" : "error");
    patchBrowserQuery({ notice: null }, "replace");
  }, [notice, noticeCode]);

  useEffect(() => {
    const serviceWorker = navigator.serviceWorker;
    if (!online || !signedIn || !serviceWorker) return;
    let current = true;
    function prepareCurrentWorker(worker: ServiceWorker | null) {
      if (current && worker) void prepareRadarShell(worker).catch(() => {});
    }
    const onControllerChange = () => prepareCurrentWorker(serviceWorker.controller);
    serviceWorker.addEventListener("controllerchange", onControllerChange);
    void serviceWorker.ready
      .then((registration) => {
        prepareCurrentWorker(serviceWorker.controller ?? registration.active);
      })
      .catch(() => {});
    return () => {
      current = false;
      serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, [online, signedIn]);

  if (!account) {
    if (!online && account === null) {
      return (
        <main className="dashboard-theme dashboard-bootstrap">
          <DashboardState
            kind="offline"
            title="Sambungkan perangkat untuk masuk"
            description="Radar offline tersedia setelah perangkat menyiapkan sesi dan peta."
          />
        </main>
      );
    }
    return (
      <DashboardWorkspaceLoading
        label="Memeriksa sesi…"
        workspace="radar"
        kind={initialScreen.section === "radar" ? "map" : "table"}
      />
    );
  }

  if (account.role !== "farmer") {
    const home = dashboardForRole(account.role);
    return (
      <main className="dashboard-theme dashboard-bootstrap">
        <DashboardState
          kind="error"
          title="Radar Petani hanya tersedia untuk akun Petani"
          description="Gunakan menu dan fitur yang tersedia di dashboard sesuai peran akun Anda."
        />
        <a className={tw("secondary")} href={home}>
          Buka dashboard Anda
        </a>
      </main>
    );
  }

  return (
    <DashboardWorkspace
      account={account}
      workspace="radar"
      beforeSignOut={disconnectDevicePush}
      afterSignOut={clearSession}
      whatsappHref={
        !account.whatsappLinked && online ? `${whatsappLinkPath}&next=${encodeURIComponent(destination)}` : undefined
      }
      status={
        <span className={`dashboard-connection${online ? "" : " dashboard-connection--offline"}`} role="status">
          {online ? <Radio size={15} aria-hidden="true" /> : <CloudOff size={15} aria-hidden="true" />}
          {online ? "Daring" : "Offline"}
        </span>
      }
    >
      {message && <DashboardState title={message} kind="error" compact />}
      {((online && sessionIssue) || canRetryCachedSession) && (
        <p className={tw("message")} role="status">
          {canRetryCachedSession ? "Server belum dapat dijangkau." : "Layanan akun sedang tidak tersedia."}{" "}
          <button className={tw("text-link")} onClick={() => void retrySession()}>
            Coba lagi
          </button>
        </p>
      )}
      {screen.section === "radar" && (
        <RadarView
          data={radar}
          readiness={{
            online,
            queueReady,
            queueIssue,
            queued: queue.length,
            needsReview: queue.filter((item) => item.error).length,
          }}
        />
      )}
      {screen.section === "reports" && (
        <FarmerReports {...workspace} ownerId={account.id} tiles={radar.tiles} offlineMap={radar.offlineMap} />
      )}
      {screen.section === "plots" && <Plots tiles={radar.tiles} offlineMap={radar.offlineMap} />}
    </DashboardWorkspace>
  );
}
