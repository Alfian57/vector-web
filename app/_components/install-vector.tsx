"use client";

import { useSyncExternalStore } from "react";
import { installOption, requestInstall, subscribeToInstallPrompt } from "@/lib/pwa/install";
import { showToast } from "./toast";

export function InstallVector() {
  const option = useSyncExternalStore(subscribeToInstallPrompt, installOption, () => null);
  if (!option) return null;

  return (
    <div className="dashboard-install-vector">
      {option === "native" ? (
        <>
          <p>Buka Radar langsung dari ikon VECTOR.</p>
          <button className="dashboard-readiness-action" type="button" onClick={() => {
            void requestInstall().catch(() => showToast("Buka menu browser untuk memasang VECTOR.", "info"));
          }}>
            Pasang VECTOR
          </button>
        </>
      ) : (
        <details>
          <summary className="dashboard-readiness-action">Pasang VECTOR</summary>
          <p>Ketuk <strong>Bagikan</strong>, lalu <strong>Tambahkan ke Layar Utama</strong>.</p>
          <p>Aktifkan <strong>Buka sebagai App Web</strong> jika muncul, lalu ketuk <strong>Tambah</strong>.</p>
          <p>Buka VECTOR dari ikon baru, lalu pilih <strong>Siapkan offline</strong> untuk menyimpan peta.</p>
        </details>
      )}
    </div>
  );
}
