"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { Account } from "@/lib/domain";
import { profilePath, signInFor } from "@/lib/routes";
import { subscribeToDeviceSignOut } from "@/lib/pwa/device-session";
import { disconnectDevicePush } from "@/lib/pwa/push";
import { offlineDb } from "@/lib/pwa/storage";
import { DashboardWorkspace } from "@/app/_components/dashboard-workspace";
import { DashboardState } from "@/app/_components/dashboard-state";

const profileSignInPath = signInFor(profilePath);

export function ProfileWorkspace({ account, children }: { account: Account; children: ReactNode }) {
  const [signedOut, setSignedOut] = useState(false);

  useEffect(() => {
    return subscribeToDeviceSignOut(() => {
      setSignedOut(true);
      if (navigator.onLine) window.location.replace(profileSignInPath);
    });
  }, []);

  async function isDeviceAccount() {
    const saved = await offlineDb()
      .accounts.get("account")
      .catch(() => undefined);
    return saved?.account.id === account.id;
  }

  if (signedOut) {
    return (
      <main className="dashboard-theme dashboard-bootstrap">
        <DashboardState title="Sesi telah berakhir" action={<a href={profileSignInPath}>Masuk kembali</a>} />
      </main>
    );
  }

  return (
    <DashboardWorkspace
      account={account}
      beforeSignOut={async () => {
        if (await isDeviceAccount()) await disconnectDevicePush();
      }}
    >
      {children}
    </DashboardWorkspace>
  );
}
