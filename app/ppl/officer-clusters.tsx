import { cropLabels, findings, type Crop, type DistrictSummary, type Finding } from "@/lib/domain";
import Link from "next/link";
import { officerSurveyCreatePath } from "@/lib/routes";
import { tw } from "@/lib/tw";
import { DataTable } from "../_components/data-table";
import { DashboardSkeleton, DashboardState } from "../_components/dashboard-state";

type Cluster = { id: string; name: string; crop: Crop; count: number; findings: Finding[] };
const number = new Intl.NumberFormat("id-ID");

export function rankedDistrictClusters(summaries: readonly DistrictSummary[] = []) {
  const byDistrict = new Map<string, Cluster>();
  for (const row of summaries) {
    if (!row.clustered) continue;
    const key = `${row.id}:${row.crop}`;
    const existing = byDistrict.get(key);
    if (existing) {
      existing.count += row.count;
      existing.findings.push(row.finding);
    } else {
      byDistrict.set(key, { id: row.id, name: row.name, crop: row.crop, count: row.count, findings: [row.finding] });
    }
  }
  return [...byDistrict.values()].sort(
    (first, second) => second.count - first.count || first.name.localeCompare(second.name, "id"),
  );
}

export function OfficerClusters({
  clusters,
  available,
  loading,
  issue,
  focusedDistrict,
  onRetry,
  onFocusDistrict,
}: {
  clusters: readonly Cluster[];
  available: boolean;
  loading: boolean;
  issue: boolean;
  focusedDistrict?: string;
  onRetry: () => void;
  onFocusDistrict: (id: string) => void;
}) {
  const districtCount = new Set(clusters.map((cluster) => cluster.id)).size;

  return (
    <section className="dashboard-panel dashboard-staff-detail" aria-labelledby="officer-clusters-title">
      <header className="dashboard-staff-panel-heading">
        <h2 id="officer-clusters-title">Klaster aktif</h2>
        {available && (
          <p>
            {issue ? "Cuplikan tersimpan · " : ""}
            {clusters.length > 5 ? "5 dari " : ""}
            {number.format(clusters.length)} kombinasi komoditas-kecamatan · {number.format(districtCount)} kecamatan
          </p>
        )}
      </header>
      {clusters.length ? (
        <DataTable
          label="Kecamatan dengan klaster aktif"
          columns={["Kecamatan", "Komoditas", "Temuan", { label: "Laporan", numeric: true }, "Survei"]}
        >
          {clusters.slice(0, 5).map((cluster) => (
            <tr key={`${cluster.id}-${cluster.crop}`}>
              <th scope="row">
                <button
                  type="button"
                  className="dashboard-district-focus"
                  aria-controls="officer-map"
                  aria-pressed={focusedDistrict === cluster.id}
                  onClick={() => onFocusDistrict(cluster.id)}
                >
                  {cluster.name}
                </button>
              </th>
              <td>{cropLabels[cluster.crop]}</td>
              <td>{cluster.findings.map((finding) => findings[finding]).join(", ")}</td>
              <td className="dashboard-table-number">{number.format(cluster.count)}</td>
              <td>
                {cluster.findings.map((finding) => (
                  <div key={finding}>
                    <Link className={tw("text-link")} href={officerSurveyCreatePath(cluster.id, cluster.crop, finding)}
                      aria-label={`Buka survei ${findings[finding]} di ${cluster.name}`}>
                      {cluster.findings.length === 1 ? "Buka survei" : findings[finding]}
                    </Link>
                  </div>
                ))}
              </td>
            </tr>
          ))}
        </DataTable>
      ) : loading && !available ? (
        <DashboardSkeleton kind="table" columns={5} rows={2} label="Memuat klaster aktif…" />
      ) : issue && !available ? (
        <DashboardState
          compact
          kind="error"
          title="Klaster aktif belum dapat dimuat"
          action={
            <button type="button" className="dashboard-inline-link" onClick={onRetry}>
              Coba lagi
            </button>
          }
        />
      ) : (
        <DashboardState compact title="Belum ada klaster aktif" />
      )}
    </section>
  );
}
