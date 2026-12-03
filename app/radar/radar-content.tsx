import { Suspense } from "react";
import { requireDashboardAccount } from "@/lib/server/dashboard-access";
import { recordPageView } from "@/lib/server/activity-log";
import { radarSectionPath, type RadarScreen } from "@/lib/routes";
import { DashboardWorkspaceLoading } from "../_components/dashboard-workspace-loading";
import { FarmerApp } from "../_components/farmer-app";

async function ProtectedRadar({ screen }: { screen: RadarScreen }) {
  const path = radarSectionPath(screen.section);
  const account = await requireDashboardAccount(path, "farmer");
  await recordPageView(account, path);
  return <FarmerApp initialScreen={screen} />;
}

export function RadarContent({ screen }: { screen: RadarScreen }) {
  return (
    <Suspense
      fallback={
        <DashboardWorkspaceLoading
          label="Memeriksa sesi akun…"
          workspace="radar"
          kind={screen.section === "radar" ? "map" : "table"}
        />
      }
    >
      <ProtectedRadar screen={screen} />
    </Suspense>
  );
}
