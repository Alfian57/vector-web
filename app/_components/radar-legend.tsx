import type { CSSProperties } from "react";
import { radarPalette } from "./radar-style";

const legend = [
  ["Klaster aktif", radarPalette.cluster],
  ["Temuan sporadis", radarPalette.observed],
  ["Tanpa temuan", radarPalette.empty],
] as const;

export function RadarLegend({
  showPoints = false,
  showWind = false,
  showDemoZones = false,
  demo = false,
}: {
  showPoints?: boolean;
  showWind?: boolean;
  showDemoZones?: boolean;
  demo?: boolean;
}) {
  return (
    <div className="dashboard-map-legend" aria-label="Legenda peta">
      {legend.map(([label, color]) => (
        <span key={label}>
          <i aria-hidden="true" style={{ "--legend-color": color } as CSSProperties} />
          {label}
        </span>
      ))}
      {showPoints && (
        <span>
          <i aria-hidden="true" className="dashboard-legend-report-point" />
          {demo ? "Titik laporan demo" : "Titik laporan"}
        </span>
      )}
      {showDemoZones && (
        <span>
          <i aria-hidden="true" className="dashboard-legend-wind-zone" />
          Zona contoh
        </span>
      )}
      {showWind && (
        <>
          <span>
            <i aria-hidden="true" className="dashboard-legend-wind-zone" />
            Zona pantau searah angin
          </span>
          <span>
            <i aria-hidden="true" className="dashboard-legend-report-radius" />
            Zona pantau tanpa arah
          </span>
        </>
      )}
    </div>
  );
}
