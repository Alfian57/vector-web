"use client";

import { ScanLine } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { z } from "zod";
import { plantAnalysisSchema } from "@/lib/api-contracts";
import { apiData, ApiError } from "@/lib/client";
import { findings, type Finding } from "@/lib/domain";
import { tw } from "@/lib/tw";

type Analysis = z.infer<typeof plantAnalysisSchema>;
type AnalysisState =
  { status: "idle" | "running" } | { status: "done"; result: Analysis } | { status: "error"; message: string };

const cropNames = { rice: "Padi", corn: "Jagung", chili: "Cabai" };
const percent = new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 0 });

export function ReportPhotoAnalysis({
  photo,
  ownerId,
  online,
  onSelect,
}: {
  photo: Blob;
  ownerId: string;
  online: boolean;
  onSelect: (finding: Finding) => void;
}) {
  const [state, setState] = useState<AnalysisState>({ status: "idle" });
  const pending = useRef<AbortController>(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function analyze() {
    if (!online || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setState({ status: "running" });
    try {
      const result = await apiData("reports/analysis", plantAnalysisSchema, {
        method: "POST",
        headers: { "Content-Type": "image/jpeg", "x-vektor-account": ownerId },
        body: photo,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) setState({ status: "done", result });
    } catch (error) {
      if (!controller.signal.aborted) {
        const detail = error instanceof ApiError ? error.message : "Analisis foto gagal karena koneksi terputus.";
        setState({ status: "error", message: `${detail} Anda tetap bisa mengisi laporan secara manual.` });
      }
    } finally {
      pending.current = null;
    }
  }

  return (
    <div className={tw("button-row")}>
      <button
        type="button"
        className={tw("secondary")}
        onClick={() => void analyze()}
        disabled={!online || state.status === "running"}
      >
        <ScanLine size={17} aria-hidden="true" /> {state.status === "running" ? "Menganalisis foto…" : "Analisis foto"}
      </button>
      {!online && (
        <p className={tw("inline-note")} role="status">
          Analisis foto memerlukan koneksi. Isi dugaan secara manual saat offline.
        </p>
      )}
      {state.status === "running" && <p role="status">Foto sedang dianalisis.</p>}
      {state.status === "error" && (
        <p className={tw("error-text")} role="alert">
          {state.message}
        </p>
      )}
      {state.status === "done" && (
        <div className={tw("inline-note")}>
          <p role="status">
            Perkiraan tanaman {cropNames[state.result.crop.label]} ({percent.format(state.result.crop.confidence)}).
            {state.result.crop.label !== "rice"
              ? " Laporan VECTOR untuk padi. Periksa foto atau isi dugaan secara manual."
              : " Pilih saran yang sesuai dengan gejala. PPL akan memverifikasi laporan."}
          </p>
          {state.result.crop.label === "rice" && (
            <>
              {Math.min(state.result.crop.confidence, state.result.candidates[0]?.confidence ?? 0) < 0.75 && (
                <p>Keyakinan model rendah. Periksa gejala sebelum memilih dugaan.</p>
              )}
              <ul aria-label="Saran kondisi dari AI" className="my-2 grid list-disc gap-2 pl-5">
                {state.result.candidates.map(({ label, confidence, finding }) => (
                  <li key={label}>
                    {finding ? (
                      <button type="button" className={tw("text-link")} onClick={() => onSelect(finding)}>
                        Gunakan {findings[finding]} ({percent.format(confidence)})
                      </button>
                    ) : (
                      <span>
                        {label.replaceAll("_", " ")} ({percent.format(confidence)}) · di luar pilihan laporan
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}
