"use client";

import Link from "next/link";
import { ArrowUpRight, ClipboardPlus, Megaphone, PackagePlus } from "lucide-react";
import { useRef, useState } from "react";
import { officerAidCreateDialogPath, officerFollowUpDialogPath } from "@/lib/routes";
import { DashboardPageHeading } from "../_components/dashboard-page-heading";
import { ObservationTrend } from "../_components/observation-trend";
import { WeatherPanel } from "../_components/weather-panel";
import { OfficerMapPanel, useOfficerRadar } from "./officer-map";
import { OfficerVerificationPanel } from "./verification-preview";
import { OfficerClusters, rankedDistrictClusters } from "./officer-clusters";

const fieldActions = [
  { href: officerFollowUpDialogPath("broadcast"), label: "Kirim siaran", icon: Megaphone },
  { href: officerFollowUpDialogPath("follow-up"), label: "Catat tindak lanjut", icon: ClipboardPlus },
  { href: officerAidCreateDialogPath(), label: "Buat alokasi", icon: PackagePlus },
] as const;

export function OfficerRadar() {
  const data = useOfficerRadar(true);
  const mapRegion = useRef<HTMLElement>(null);
  const [focusedDistrict, setFocusedDistrict] = useState<string>();
  const clusters = rankedDistrictClusters(data.radar?.summaries);
  const activeDistrict = clusters.some((cluster) => cluster.id === focusedDistrict) ? focusedDistrict : undefined;

  function focusDistrict(id: string) {
    const region = mapRegion.current;
    setFocusedDistrict(activeDistrict === id ? undefined : id);
    region?.focus({ preventScroll: true });
    if (region && region.getBoundingClientRect().top < 66) region.scrollIntoView({ block: "start" });
  }

  function resetFocus() {
    setFocusedDistrict(undefined);
    mapRegion.current?.focus({ preventScroll: true });
  }

  return (
    <>
      <DashboardPageHeading title="Dasbor PPL" />
      <div className="dashboard-staff-grid dashboard-staff-grid--officer">
        <OfficerVerificationPanel />
        <OfficerMapPanel data={data} mapRegion={mapRegion} focusedDistrict={activeDistrict} onResetFocus={resetFocus} />
      </div>
      <div className="dashboard-staff-widgets">
        <WeatherPanel
          weather={data.weather}
          issue={data.weatherIssue}
          loading={data.weatherLoading}
          onRetry={data.refresh}
        />
        <ObservationTrend weeks={data.radar?.trend} loading={data.loading} cached={data.radarIssue} />
        <section className="dashboard-radar-widget dashboard-field-actions" aria-labelledby="officer-actions-title">
          <h2 id="officer-actions-title">Aksi lapangan</h2>
          <ul role="list">
            {fieldActions.map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <Link href={href}>
                  <Icon size={17} aria-hidden="true" />
                  {label}
                  <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <OfficerClusters
        clusters={clusters}
        available={Boolean(data.radar)}
        loading={data.loading}
        issue={data.radarIssue}
        onRetry={data.refresh}
        focusedDistrict={activeDistrict}
        onFocusDistrict={focusDistrict}
      />
    </>
  );
}
