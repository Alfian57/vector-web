import { DashboardPageSkeleton } from "../_components/dashboard-state";
import { DashboardWorkspaceLoading } from "../_components/dashboard-workspace-loading";
import { Suspense } from "react";
import { AdminLayoutContent } from "./layout-content";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense
      fallback={
        <DashboardWorkspaceLoading label="Memeriksa akses Admin…" workspace="admin" />
      }
    >
      <AdminLayoutContent>
        <Suspense fallback={<DashboardPageSkeleton label="Memuat halaman Admin…" />}>{children}</Suspense>
      </AdminLayoutContent>
    </Suspense>
  );
}
