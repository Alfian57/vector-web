"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ApiError, apiData } from "@/lib/client";
import { reportPageResponseSchema } from "@/lib/api-contracts";
import { accountUnavailablePath, radarReportsPath, signInFor } from "@/lib/routes";
import type { Report } from "@/lib/domain";
import { legacyDatasetId } from "@/lib/data-identity";
import { offlineDb, type QueuedReport } from "@/lib/pwa/storage";
import { scheduleReports, syncReports } from "@/lib/pwa/sync";
import { useRadarSession } from "./use-radar-session";
import { readReportFilters, type ReportFilters } from "./report-filters";
import { normalizeBrowserPage, parsePageIndex, patchBrowserQuery } from "@/lib/query-state";

function subscribeToNetwork(update: () => void) {
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  return () => {
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
  };
}

function reportQuery(page: number, filters: ReportFilters) {
  const params = new URLSearchParams({ page: String(page) });
  if (filters.status) params.set("status", filters.status);
  if (filters.crop) params.set("crop", filters.crop);
  if (filters.finding) params.set("finding", filters.finding);
  return params.toString();
}

function browserReportQuery() {
  const { pathname, search } = window.location;
  if (pathname !== radarReportsPath) return undefined;
  const page = parsePageIndex(new URLSearchParams(search).get("page"));
  return reportQuery(page, readReportFilters(pathname + search));
}

export function useFarmerWorkspace(destination: string, showReports: boolean) {
  const browserOnline = useSyncExternalStore(
    subscribeToNetwork,
    () => navigator.onLine,
    () => true,
  );
  const [queue, setQueue] = useState<QueuedReport[]>([]);
  const [sent, setSent] = useState(0);
  const [reports, setReports] = useState<Report[]>();
  const reportFilters = useMemo(() => readReportFilters(destination), [destination]);
  const search = new URL(destination, "https://vektor.invalid").searchParams;
  const rawPage = search.get("page");
  const rawStatus = search.get("status");
  const rawCrop = search.get("crop");
  const rawFinding = search.get("finding");
  const page = parsePageIndex(rawPage);
  const [more, setMore] = useState(false);
  const [pagination, setPagination] = useState<{ query: string; totalPages?: number }>();
  const query = reportQuery(page, reportFilters);
  const totalPages = pagination?.query === query ? pagination.totalPages : undefined;
  const [message, setMessage] = useState("");
  const [listIssue, setListIssue] = useState(false);
  const [queueReady, setQueueReady] = useState(false);
  const [queueIssue, setQueueIssue] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [discard, setDiscard] = useState<string>();
  const [discarding, setDiscarding] = useState(false);
  const [discardIssue, setDiscardIssue] = useState("");
  const [reportsLoading, setReportsLoading] = useState(false);
  const reportRequest = useRef<AbortController>(null);
  const retriedClaimsThrough = useRef(0);
  const leaving = useRef(false);

  const resetOwner = useCallback(() => {
    retriedClaimsThrough.current = 0;
    setQueue([]);
    setReports(undefined);
    setMessage("");
    setSent(0);
    setMore(false);
    setPagination(undefined);
    setListIssue(false);
    setQueueReady(false);
    setQueueIssue(false);
    setDiscard(undefined);
    setDiscardIssue("");
    reportRequest.current?.abort();
  }, [setMore, setPagination]);
  const {
    account,
    accountId: accountIdRef,
    datasetId,
    sessionIssue,
    usingCachedSession,
    loadSession,
    clearSession: clearDeviceSession,
  } = useRadarSession(resetOwner);
  const online = browserOnline && !usingCachedSession;

  const loadQueue = useCallback(
    async (ownerId: string) => {
      const database = offlineDb();
      const [items, count] = await Promise.all([
        database.queue.where("ownerId").equals(ownerId).toArray(),
        database.sent.where("ownerId").equals(ownerId).filter((item) => (item.datasetId ?? legacyDatasetId) === datasetId).count(),
      ]);
      if (accountIdRef.current !== ownerId) return;
      setQueue(items
        .map((item) => ({ ...item, datasetChanged: item.datasetChanged || (item.datasetId ?? legacyDatasetId) !== datasetId }))
        .sort((first, second) => second.report.observedAt.localeCompare(first.report.observedAt)));
      setSent(count);
      setQueueReady(true);
      setQueueIssue(false);
    },
    [accountIdRef, datasetId],
  );

  const loadReports = useCallback(
    async () => {
      const ownerId = accountIdRef.current;
      const query = browserReportQuery();
      if (account?.role !== "farmer" || !ownerId || query === undefined) return;
      reportRequest.current?.abort();
      const controller = new AbortController();
      reportRequest.current = controller;
      const { signal } = controller;
      setListIssue(false);
      setReportsLoading(true);
      try {
        const value = await apiData(`reports?${query}`, reportPageResponseSchema, {
          headers: { "x-vektor-account": ownerId },
          signal,
        });
        if (signal.aborted || accountIdRef.current !== ownerId || browserReportQuery() !== query) return;
        setReports(value.reports);
        setMore(value.hasMore);
        setPagination({ query, totalPages: value.totalPages });
      } catch (error) {
        if (signal.aborted || accountIdRef.current !== ownerId || browserReportQuery() !== query) return;
        if (error instanceof ApiError && error.status === 401) void loadSession();
        else setListIssue(true);
      } finally {
        if (!signal.aborted && accountIdRef.current === ownerId) setReportsLoading(false);
      }
    },
    [account?.role, accountIdRef, loadSession, setMore, setPagination],
  );

  const applyReportFilters = useCallback((filters: ReportFilters) => {
    patchBrowserQuery({
      status: filters.status || null,
      crop: filters.crop || null,
      finding: filters.finding || null,
      page: null,
    });
  }, []);

  useEffect(() => {
    if (showReports && online) void loadReports();
  }, [loadReports, online, query, showReports]);

  useEffect(() => {
    const normalizedStatus = reportFilters.status || null;
    const normalizedCrop = reportFilters.crop || null;
    const normalizedFinding = reportFilters.finding || null;
    if (rawStatus !== normalizedStatus || rawCrop !== normalizedCrop || rawFinding !== normalizedFinding) {
      patchBrowserQuery({ status: normalizedStatus, crop: normalizedCrop, finding: normalizedFinding }, "replace");
    }
  }, [destination, rawCrop, rawFinding, rawStatus, reportFilters.crop, reportFilters.finding, reportFilters.status]);

  useEffect(() => {
    normalizeBrowserPage("page", rawPage, page);
  }, [page, rawPage]);

  useEffect(() => {
    if (totalPages === undefined) return;
    normalizeBrowserPage("page", rawPage, totalPages > 0 ? Math.min(page, totalPages - 1) : 0);
  }, [page, rawPage, totalPages]);

  const sync = useCallback(
    async (ownerId: string, syncOnline = true) => {
      setSyncing(true);
      try {
        if (syncOnline && navigator.onLine) {
          await scheduleReports().catch(() => {});
          await syncReports().catch(() => {});
        }
        await Promise.all([
          loadQueue(ownerId),
          syncOnline && accountIdRef.current === ownerId && navigator.onLine ? loadReports() : undefined,
        ]);
      } catch {
        if (accountIdRef.current === ownerId) {
          setQueueIssue(true);
          setMessage("Antrean perangkat belum dapat dibuka.");
        }
      } finally {
        setSyncing(false);
      }
    },
    [accountIdRef, loadQueue, loadReports],
  );

  useEffect(() => {
    const connected = () => {
      void loadSession().then((user) => {
        if (user?.role === "farmer") void sync(user.id);
      });
    };
    connected();
    const onVisible = () => {
      if (document.visibilityState === "visible" && navigator.onLine) connected();
    };
    window.addEventListener("online", connected);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", connected);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loadSession, sync]);

  useEffect(() => () => reportRequest.current?.abort(), []);

  const ownerId = account?.id;
  useEffect(() => {
    if (!ownerId || !online || syncing || !queueReady || queueIssue) return;
    // A stopped uploader leaves a claim until its lease expires.
    const nextExpiry = queue.reduce((earliest, { error, claimedUntil }) => {
      if (error || claimedUntil === undefined || claimedUntil <= retriedClaimsThrough.current) return earliest;
      return Math.min(earliest, claimedUntil);
    }, Infinity);
    if (!Number.isFinite(nextExpiry)) return;
    const timer = window.setTimeout(() => {
      if (accountIdRef.current !== ownerId || !navigator.onLine) return;
      retriedClaimsThrough.current = Date.now();
      void sync(ownerId);
    }, Math.max(0, nextExpiry - Date.now()));
    return () => window.clearTimeout(timer);
  }, [accountIdRef, online, ownerId, queue, queueIssue, queueReady, sync, syncing]);

  useEffect(() => {
    if (account?.role !== "farmer" || !ownerId) return;
    const update = () => {
      void loadQueue(ownerId).catch(() => {
        if (accountIdRef.current === ownerId) setQueueIssue(true);
      });
      if (online) void loadReports();
    };
    const onWorker = (event: MessageEvent) => {
      if (event.data === "vektor-queue-changed") update();
    };
    update();
    navigator.serviceWorker?.addEventListener("message", onWorker);
    return () => navigator.serviceWorker?.removeEventListener("message", onWorker);
  }, [account?.role, ownerId, accountIdRef, loadQueue, loadReports, online]);

  useEffect(() => {
    if (account || !online || leaving.current) return;
    if (sessionIssue) window.location.replace(accountUnavailablePath);
    else if (account === null) window.location.replace(signInFor(destination));
  }, [account, online, destination, sessionIssue]);

  async function clearSession() {
    leaving.current = true;
    await clearDeviceSession();
  }

  const cancelDiscard = useCallback(() => {
    setDiscard(undefined);
    setDiscardIssue("");
  }, []);
  const discardReport = useCallback((id: string) => setDiscard(id), []);

  const confirmDiscard = useCallback(async () => {
    if (account?.role !== "farmer" || !discard || discarding) return;
    setDiscarding(true);
    setDiscardIssue("");
    try {
      const database = offlineDb();
      const removed = await database.transaction("rw", database.queue, database.accounts, async () => {
        const [item, active] = await Promise.all([database.queue.get(discard), database.accounts.get("account")]);
        if (
          active?.account.id !== account.id ||
          (item && (item.ownerId !== account.id || (!item.error && (item.datasetId ?? legacyDatasetId) === datasetId)))
        ) return false;
        if (item) await database.queue.delete(discard);
        return true;
      });
      await loadQueue(account.id);
      if (!removed) {
        setDiscardIssue("Laporan atau sesi pemilik sudah berubah. Buka kembali antrean laporan.");
        return;
      }
      setDiscard(undefined);
    } catch {
      setDiscardIssue("Laporan belum dapat dihapus.");
    } finally {
      setDiscarding(false);
    }
  }, [account, datasetId, discard, discarding, loadQueue]);

  const retrySession = useCallback(async () => {
    const user = await loadSession();
    if (user?.role === "farmer") void sync(user.id);
  }, [loadSession, sync]);

  const syncCurrentPage = useCallback(() => {
    if (account?.role === "farmer") void sync(account.id, online);
  }, [account, online, sync]);

  return {
    account,
    online,
    sessionIssue,
    canRetryCachedSession: browserOnline && usingCachedSession,
    loadSession,
    clearSession,
    queue,
    queueReady,
    queueIssue,
    sent,
    reports,
    reportFilters,
    reportsLoading,
    page,
    more,
    totalPages,
    message,
    listIssue,
    syncing,
    discard,
    discarding,
    discardIssue,
    loadReports,
    applyReportFilters,
    sync,
    syncCurrentPage,
    discardReport,
    cancelDiscard,
    confirmDiscard,
    retrySession,
  };
}
