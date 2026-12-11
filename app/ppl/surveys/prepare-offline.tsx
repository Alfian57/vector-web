"use client";

import { useState } from "react";
import { offlineSurveysPath } from "@/lib/routes";
import { saveOfficerSurveys } from "@/lib/pwa/officer-surveys";
import { tw } from "@/lib/tw";
import { showToast } from "../../_components/toast";

export function PrepareOfficerSurveys({ ownerId }: { ownerId: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function prepare() {
    setBusy(true);
    setError("");
    try {
      await saveOfficerSurveys(ownerId);
      showToast("Daftar survei dan peta siap dibuka offline.");
    } catch {
      setError("Survei belum tersimpan. Periksa koneksi dan ruang penyimpanan, lalu coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={tw("panel")} aria-labelledby="prepare-offline-surveys">
      <h2 id="prepare-offline-surveys">Survei offline</h2>
      <p>Simpan semua survei aktif dan lokasi petak peserta untuk dibuka saat di lapangan.</p>
      <div className="dashboard-dialog-actions">
        <button className={tw("secondary")} type="button" disabled={busy} onClick={() => void prepare()}>
          {busy ? "Menyiapkan survei…" : "Siapkan survei offline"}
        </button>
        {/* A document navigation can reach the service worker when Next.js data requests cannot. */}
        <a className={tw("text-link")} href={offlineSurveysPath()}>Buka survei tersimpan</a>
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
