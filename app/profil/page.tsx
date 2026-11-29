import type { Metadata } from "next";
import { DashboardWorkspaceLoading } from "../_components/dashboard-workspace-loading";
import { Suspense } from "react";
import { ProtectedProfile } from "./protected-profile";

export const metadata: Metadata = { title: "Profil akun · VECTOR" };

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <DashboardWorkspaceLoading label="Memeriksa sesi akun…" workspace="profile" kind="profile" />
      }
    >
      <ProtectedProfile />
    </Suspense>
  );
}
