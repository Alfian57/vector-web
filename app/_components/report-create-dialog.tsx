"use client";

import { ScanLine } from "lucide-react";
import type { MapPackage } from "@/lib/domain";
import type { OfflineMap } from "@/lib/pwa/storage";
import { tw } from "@/lib/tw";
import { DashboardFormDialog } from "./dashboard-form-dialog";
import { ReportForm } from "./report-form";
import { SurveyReportForm } from "./survey-report-form";
import { ClusterReportContext } from "./cluster-report-context";

export function ReportCreateDialog({
  open,
  onOpenChange,
  formInstance,
  ownerId,
  online,
  tiles,
  offlineMap,
  isCurrentForm,
  onSaved,
  surveyId,
  alertId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  formInstance: number;
  ownerId: string;
  online: boolean;
  tiles?: MapPackage;
  offlineMap?: OfflineMap;
  isCurrentForm: (instance: number) => boolean;
  onSaved: () => void;
  surveyId?: string | null;
  alertId?: string | null;
}) {
  function saved() {
    if (isCurrentForm(formInstance)) onOpenChange(false);
    onSaved();
  }
  return (
    <DashboardFormDialog
      open={open}
      onOpenChange={onOpenChange}
      trigger={
        <button type="button" className={tw("primary")}>
          <ScanLine size={18} aria-hidden="true" /> Buat laporan
        </button>
      }
      title={surveyId ? "Kirim hasil survei" : "Buat laporan"}
      description={
        surveyId
          ? "Catat temuan tanaman dan lokasi pengamatan dari lahan."
          : "Pindai foto daun terlebih dahulu, lalu lengkapi detail laporan."
      }
    >
      {surveyId ? (
        <SurveyReportForm
          key={surveyId}
          id={surveyId}
          ownerId={ownerId}
          online={online}
          tiles={tiles}
          offlineMap={offlineMap}
          onSaved={saved}
        />
      ) : (
        <ReportForm
          key={formInstance}
          ownerId={ownerId}
          online={online}
          tiles={tiles}
          offlineMap={offlineMap}
          context={alertId ? <ClusterReportContext key={alertId} id={alertId} ownerId={ownerId} /> : undefined}
          onSaved={saved}
        />
      )}
    </DashboardFormDialog>
  );
}
