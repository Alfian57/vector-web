import { DashboardPageSkeleton } from "../_components/dashboard-state";
import { DashboardWorkspaceLoading } from "../_components/dashboard-workspace-loading";
import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { requireDashboardAccount } from "@/lib/server/dashboard-access";
import { officerPath } from "@/lib/routes";
import { OfficerShell } from "./officer-shell";

async function ProtectedLayout({ children }: { children: ReactNode }) {
  await connection();
  const account = await requireDashboardAccount(officerPath, "officer");
  return <OfficerShell account={account}>{children}</OfficerShell>;
}

export default function OfficerLayout({ children }: LayoutProps<"/ppl">) {
  return (
    <Suspense
      fallback={
        <DashboardWorkspaceLoading label="Memeriksa akses PPL…" workspace="officer" />
      }
    >
      <ProtectedLayout>
        <Suspense fallback={<DashboardPageSkeleton label="Memuat halaman PPL…" />}>{children}</Suspense>
      </ProtectedLayout>
    </Suspense>
  );
}
