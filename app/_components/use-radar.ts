"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, apiData, apiSession } from "@/lib/client";
import { mapPackageSchema, radarPointsSchema, radarSnapshotSchema, weatherSchema } from "@/lib/api-contracts";
import { type MapPackage, type RadarPoint, type RadarSnapshot, type Weather } from "@/lib/domain";
import { prepareRadarShell } from "@/lib/pwa/radar-shell";
import { downloadOfflineMap } from "@/lib/pwa/map-package";
import { activeOfflineWorker } from "@/lib/pwa/offline-library";
import { offlineDb, type OfflineMap } from "@/lib/pwa/storage";
import { legacyDatasetId } from "@/lib/data-identity";
import { showToast } from "./toast";

export function useRadar(enabled = true, mode: "farmer" | "officer" | "officer-points" = "farmer", watchWind = true) {
  const [radar, setRadar] = useState<RadarSnapshot>();
  const [demoPoints, setDemoPoints] = useState<RadarPoint[]>();
  const [officerPoints, setOfficerPoints] = useState<RadarPoint[]>();
  const [pointsIssue, setPointsIssue] = useState(false);
  const [weather, setWeather] = useState<Weather | null>(null);
  const [tiles, setTiles] = useState<MapPackage>();
  const [offlineMap, setOfflineMap] = useState<OfflineMap>();
  const [mapBusy, setMapBusy] = useState(false);
  const [mapMessage, setMapMessage] = useState("");
  const [radarIssue, setRadarIssue] = useState(false);
  const [weatherIssue, setWeatherIssue] = useState(false);
  const [loading, setLoading] = useState(true);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [packageLoading, setPackageLoading] = useState(true);
  const [mapResult, setMapResult] = useState<"error">();
  const pending = useRef<AbortController>(null);

  const refreshData = useCallback(
    async (weatherOnly = false) => {
      if (!enabled || (weatherOnly && pending.current)) return;
      pending.current?.abort();
      const controller = new AbortController();
      pending.current = controller;
      const { signal } = controller;
      const request = { signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]) };
      const storage = offlineDb();
      const cached = (async () => {
        const savedAccount = await storage.accounts.get("account").catch(() => undefined);
        let datasetId = savedAccount?.datasetId ?? legacyDatasetId;
        let accountAllowed = Boolean(savedAccount?.account);
        try {
          const session = await apiSession(request);
          datasetId = session.datasetId;
          accountAllowed = Boolean(session.account);
          if (session.account && savedAccount?.account.id === session.account.id) {
            await storage.accounts.put({ ...savedAccount, account: session.account, datasetId }).catch(() => {});
          }
        } catch (error) {
          if (error instanceof ApiError) accountAllowed = false;
        }
        const snapshot = await storage.snapshots.get("radar").catch(() => undefined);
        const matchesDataset = (snapshot?.datasetId ?? legacyDatasetId) === datasetId;
        return { datasetId, snapshot: accountAllowed && matchesDataset ? snapshot : undefined };
      })();
      try {
        const weatherRequest = apiData("weather", weatherSchema.nullable(), request)
          .then((conditions) => {
            if (!signal.aborted) {
              setWeather(conditions);
              setWeatherIssue(false);
            }
            return { conditions, updated: true };
          })
          .catch(async () => {
            const conditions = (await cached).snapshot?.weather ?? null;
            if (!signal.aborted) {
              setWeather((current) => current ?? conditions);
              setWeatherIssue(true);
            }
            return { conditions, updated: false };
          })
          .finally(() => {
            if (!signal.aborted) setWeatherLoading(false);
          });

        if (weatherOnly) {
          const { conditions, updated } = await weatherRequest;
          if (!signal.aborted && updated && mode === "farmer") {
            const context = await cached;
            const snapshot = await storage.snapshots.get("radar").catch(() => undefined);
            if (snapshot && (snapshot.datasetId ?? legacyDatasetId) === context.datasetId) {
              await storage.snapshots.update("radar", { weather: conditions }).catch(() => {});
            }
          }
          return;
        }

        setLoading(true);
        setWeatherLoading(true);
        setPackageLoading(true);

        const radarRequest = apiData("radar", radarSnapshotSchema, request)
          .then((snapshot) => {
            if (!signal.aborted) {
              setRadar(snapshot);
              setRadarIssue(false);
              setLoading(false);
            }
            return snapshot;
          })
          .catch(async () => {
            const snapshot = (await cached).snapshot?.radar;
            if (!signal.aborted) {
              setRadar((current) => current ?? snapshot);
              setRadarIssue(true);
              setLoading(false);
            }
            return snapshot;
          });

        const pointsRequest =
          mode === "officer-points"
            ? apiData("radar/points", radarPointsSchema, request)
                .then((points) => {
                  if (signal.aborted) return;
                  setOfficerPoints(points);
                  setPointsIssue(false);
                })
                .catch(() => {
                  if (signal.aborted) return;
                  setOfficerPoints(undefined);
                  setPointsIssue(true);
                })
            : undefined;

        const demoPointsRequest =
          mode === "farmer"
            ? apiData("radar/demo-points", radarPointsSchema, request)
                .then((points) => {
                  if (!signal.aborted) setDemoPoints(points);
                  return points;
                })
                .catch(async () => {
                  const points = (await cached).snapshot?.demoPoints;
                  if (!signal.aborted && points) setDemoPoints((current) => current ?? points);
                  return points;
                })
            : Promise.resolve(undefined);

        const mapRequest = Promise.allSettled([
          storage.maps.get("karawang"),
          apiData("map-package", mapPackageSchema, request),
        ]).then(([saved, available]) => {
          if (signal.aborted) return;
          if (saved.status === "fulfilled") {
            setOfflineMap((previous) => (previous?.version === saved.value?.version ? previous : saved.value));
          }
          if (available.status === "fulfilled") setTiles(available.value);
          setPackageLoading(false);
        });

        const [snapshot, { conditions }, , cachedDemoPoints] = await Promise.all([
          radarRequest,
          weatherRequest,
          mapRequest,
          demoPointsRequest,
        ]);
        if (!signal.aborted && snapshot && mode === "farmer") {
          await storage.snapshots
            .put({
              key: "radar",
              datasetId: (await cached).datasetId,
              radar: snapshot,
              ...(cachedDemoPoints ? { demoPoints: cachedDemoPoints } : {}),
              weather: conditions,
            })
            .catch(() => {});
        }
        await pointsRequest;
      } finally {
        if (pending.current === controller) pending.current = null;
      }
    },
    [enabled, mode],
  );
  const refresh = useCallback(() => refreshData(), [refreshData]);
  const shouldPollWind =
    enabled &&
    watchWind &&
    (mode === "officer-points" || (mode === "farmer" && demoPoints?.some((point) => point.windObservations)));

  useEffect(() => {
    if (!enabled) return;
    const initial = setTimeout(refresh, 0);
    window.addEventListener("online", refresh);
    return () => {
      pending.current?.abort();
      clearTimeout(initial);
      window.removeEventListener("online", refresh);
    };
  }, [enabled, refresh]);

  useEffect(() => {
    if (!shouldPollWind) return;
    function poll() {
      if (document.visibilityState === "visible" && navigator.onLine) void refreshData(true);
    }
    const timer = window.setInterval(poll, 60_000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [refreshData, shouldPollWind]);

  async function saveMap() {
    if (!tiles || mapBusy) return;
    setMapBusy(true);
    setMapResult(undefined);
    setMapMessage("");
    try {
      const worker = await activeOfflineWorker();
      const [archive] = await Promise.all([downloadOfflineMap(tiles), prepareRadarShell(worker, true)]);
      await offlineDb().maps.put(archive);
      setOfflineMap(archive);
      showToast("Peta Karawang siap dibuka offline.");
    } catch {
      setMapResult("error");
      setMapMessage("Peta belum tersimpan. Periksa koneksi dan ruang penyimpanan.");
    } finally {
      setMapBusy(false);
    }
  }

  return {
    radar,
    demoPoints,
    officerPoints,
    pointsIssue,
    weather,
    tiles,
    offlineMap,
    mapBusy,
    mapMessage,
    radarIssue,
    weatherIssue,
    loading,
    weatherLoading,
    packageLoading,
    mapResult,
    refresh,
    saveMap,
  };
}
