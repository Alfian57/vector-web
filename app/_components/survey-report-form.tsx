"use client";

import { useEffect, useState } from "react";
import { accountRequest, apiData, ApiError, errorMessage } from "@/lib/client";
import { cropLabels, findings, formatDate, type MapPackage } from "@/lib/domain";
import { farmerSurveySchema, type FarmerSurvey } from "@/lib/surveys";
import { offlineDb, type OfflineMap } from "@/lib/pwa/storage";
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
          const survey = await apiData(
            `surveys/${encodeURIComponent(id)}`,
            farmerSurveySchema,
            accountRequest(ownerId, { signal }),
          );
          if (signal.aborted) return;
          await database
            .transaction("rw", database.accounts, database.surveys, async () => {
              const active = await database.accounts.get("account");
              if (!signal.aborted && active?.account.id === ownerId)
                await database.surveys.put({ key, ownerId, survey });
            })
            .catch(() => {});
          if (!signal.aborted) setResult({ survey });
          return;
        } catch (error) {
          if (signal.aborted) return;
          if (error instanceof ApiError && [400, 401, 403, 404, 422].includes(error.status)) {
            await database.surveys.delete(key).catch(() => {});
            if (!signal.aborted) setResult({ issue: errorMessage(error) });
            return;
          }
        }
      }
      const cached = await database.surveys.get(key).catch(() => undefined);
      if (!signal.aborted) {
        setResult(
          cached?.ownerId === ownerId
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
