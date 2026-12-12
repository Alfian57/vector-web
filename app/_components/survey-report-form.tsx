"use client";

import { useEffect, useState } from "react";
import { accountRequest, apiData, apiSession, ApiError, errorMessage } from "@/lib/client";
import { cropLabels, findings, formatDate, type MapPackage } from "@/lib/domain";
import { farmerSurveySchema, type FarmerSurvey } from "@/lib/surveys";
import { offlineDb, type OfflineMap } from "@/lib/pwa/storage";
import { legacyDatasetId } from "@/lib/data-identity";
import { tw } from "@/lib/tw";
import { DashboardSkeleton, DashboardState } from "./dashboard-state";
import { ReportForm } from "./report-form";

export function SurveyReportForm({
  id,
  ownerId,
  online,
  tiles,
  offlineMap,
  onSaved,
}: {
  id: string;
  ownerId: string;
  online: boolean;
  tiles?: MapPackage;
  offlineMap?: OfflineMap;
  onSaved: () => void;
}) {
  const [result, setResult] = useState<{ survey?: FarmerSurvey; issue?: string }>();
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const database = offlineDb();
    const key = JSON.stringify([ownerId, id]);

    async function load() {
      if (online) {
        try {
          const active = await database.accounts.get("account");
          if (active?.account.id !== ownerId) throw new Error("Sesi pemilik berubah.");
          const datasetId = active.datasetId ?? legacyDatasetId;
          const before = await apiSession({ signal });
          if (before.account?.id !== ownerId || before.datasetId !== datasetId) {
            throw new Error("Database aktif berubah. Muat ulang undangan survei.");
          }
          const survey = await apiData(
            `surveys/${encodeURIComponent(id)}`,
            farmerSurveySchema,
            accountRequest(ownerId, { signal }),
          );
          if (signal.aborted) return;
          const after = await apiSession({ signal });
          if (after.account?.id !== ownerId || after.datasetId !== datasetId) {
            if (!signal.aborted) setResult({ issue: "Database aktif berubah. Muat ulang undangan survei." });
            return;
          }
          const saved = await database
            .transaction("rw", database.accounts, database.surveys, async () => {
              const active = await database.accounts.get("account");
              if (signal.aborted || active?.account.id !== ownerId ||
                (active.datasetId ?? legacyDatasetId) !== datasetId) return false;
              await database.surveys.put({ key, ownerId, datasetId, survey });
              return true;
            })
            .catch(() => false);
          if (!saved) {
            if (!signal.aborted) setResult({ issue: "Database aktif berubah. Muat ulang undangan survei." });
            return;
          }
          if (!signal.aborted) setResult({ survey });
          return;
        } catch (error) {
          if (signal.aborted) return;
          if (error instanceof ApiError && [400, 401, 403, 404, 422].includes(error.status)) {
            const [active, cached] = await Promise.all([
              database.accounts.get("account").catch(() => undefined),
              database.surveys.get(key).catch(() => undefined),
            ]);
            if (active?.account.id === ownerId && cached?.ownerId === ownerId &&
              (cached.datasetId ?? legacyDatasetId) === (active.datasetId ?? legacyDatasetId)) {
              await database.surveys.delete(key).catch(() => {});
            }
            if (!signal.aborted) setResult({ issue: errorMessage(error) });
            return;
          }
        }
      }
      const cached = await database.surveys.get(key).catch(() => undefined);
      const active = await database.accounts.get("account").catch(() => undefined);
      const datasetMatches = cached && active?.account.id === ownerId &&
        (cached.datasetId ?? legacyDatasetId) === (active.datasetId ?? legacyDatasetId);
      if (!signal.aborted) {
        setResult(
          cached?.ownerId === ownerId && datasetMatches
            ? { survey: cached.survey }
            : { issue: "Sambungkan perangkat ke internet untuk membuka undangan survei ini." },
        );
      }
    }
    void load();
    return () => controller.abort();
  }, [id, ownerId, online, reload]);

  if (!result) return <DashboardSkeleton kind="report-form" label="Memuat undangan survei…" />;
  const { survey, issue } = result;
  return survey ? (
    <>
      <div className={tw("panel-note")}>
        <strong>
          {cropLabels[survey.crop]} · {findings[survey.finding]}
        </strong>
        <p>
          {survey.districtName} · Tenggat {formatDate(survey.dueAt)} WIB
        </p>
      </div>
      {survey.closedAt ? (
        <DashboardState compact title="Survei sudah ditutup" />
      ) : !survey.plots.length ? (
        <DashboardState compact title="Belum ada petak Anda di kecamatan ini" />
      ) : (
        <ReportForm
          ownerId={ownerId}
          online={online}
          tiles={tiles}
          offlineMap={offlineMap}
          survey={survey}
          onSaved={onSaved}
        />
      )}
    </>
  ) : (
    <DashboardState
      compact
      kind="error"
      title="Undangan belum dapat dibuka"
      description={issue}
      action={
        <button type="button" className={tw("secondary")} onClick={() => setReload((n) => n + 1)}>
          Coba lagi
        </button>
      }
    />
  );
}
