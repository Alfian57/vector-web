"use client";

import { ArrowLeft, Pencil, Smartphone, TriangleAlert } from "lucide-react";
import type { ComponentProps } from "react";
import { radarReportsPath } from "@/lib/routes";
import { DashboardSkeleton, DashboardState } from "./dashboard-state";
import { ReportForm } from "./report-form";

type Props = Pick<
  ComponentProps<typeof ReportForm>,
  "ownerId" | "online" | "edit" | "onSaved" | "tiles" | "offlineMap"
> & { queueIssue: boolean; queueReady: boolean };

export function ReportEditWorkspace({ queueIssue, queueReady, edit, ...formProps }: Props) {
  return (
    <div className="report-edit-workspace">
      <a className="report-edit-back" href={radarReportsPath}>
        <ArrowLeft size={16} aria-hidden="true" />
        Kembali ke laporan
      </a>
      <header className="farmer-reports-heading">
        <div className="farmer-reports-title">
          <span className="farmer-reports-title-icon">
            <Pencil size={25} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div>
            <h1>Perbaiki laporan</h1>
            <p>Periksa kembali foto, informasi pengamatan, dan lokasi laporan Anda.</p>
          </div>
        </div>
        {edit && (
          <span className="report-edit-device-status">
            <Smartphone size={15} aria-hidden="true" />
            Tersimpan di perangkat
          </span>
        )}
      </header>
      {edit ? (
        <>
          <section className="report-edit-attention" aria-label="Koreksi laporan">
            <span className="farmer-reports-warning-icon">
              <TriangleAlert size={23} aria-hidden="true" />
            </span>
            <div>
              <h2>Laporan perlu diperbaiki</h2>
              <p>{edit.error}</p>
              <small>Perubahan disimpan di perangkat sebelum pengiriman kembali dicoba.</small>
            </div>
          </section>
          <ReportForm key={edit.id} {...formProps} edit={edit} variant="edit" />
        </>
      ) : queueIssue ? (
        <DashboardState kind="error" title="Antrean perangkat belum dapat dibuka" />
      ) : queueReady ? (
        <section className="panel report-edit-not-found">
          <h2>Laporan tidak ditemukan</h2>
          <p>Laporan yang perlu diperbaiki tidak tersedia untuk akun ini di perangkat.</p>
        </section>
      ) : (
        <DashboardSkeleton kind="report-form" label="Memuat laporan lokal…" />
      )}
    </div>
  );
}
