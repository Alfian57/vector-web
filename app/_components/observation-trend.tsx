import type { ObservedWeek } from "@/lib/domain";
import { DashboardSkeleton, DashboardState } from "./dashboard-state";

import { WeeklyBarChart } from "./weekly-bar-chart";
import { ChartNoAxesColumnIncreasing } from "lucide-react";

export function ObservationTrend({
  weeks,
  loading,
  cached,
  showIcon = false,
}: {
  weeks?: readonly ObservedWeek[];
  loading: boolean;
  cached: boolean;
  showIcon?: boolean;
}) {
  const recent = weeks?.slice(-4) ?? [];

  return (
    <section className="dashboard-radar-widget dashboard-field-trend" aria-labelledby="trend-heading">
      <div className="dashboard-widget-heading">
        <h2 id="trend-heading">{showIcon && <ChartNoAxesColumnIncreasing size={20} aria-hidden="true" />} Tren temuan</h2>
        <p>{cached && recent.length ? "Cuplikan tersimpan" : "Karawang, 4 minggu"}</p>
      </div>
      {recent.length ? (
        <WeeklyBarChart weeks={recent} />
      ) : loading ? (
        <DashboardSkeleton label="Memuat tren temuan…" kind="trend" />
      ) : (
        <DashboardState compact title="Riwayat mingguan belum tersedia" />
      )}
    </section>
  );
}
