"use client";

import { useEffect, useState } from "react";
import type { z } from "zod";
import { accountRequest, apiData, errorMessage } from "@/lib/client";
import { formatDate } from "@/lib/domain";
import { clarificationHistorySchema } from "@/lib/report-clarifications";
import { tw } from "@/lib/tw";
import { DashboardSkeleton, DashboardState } from "./dashboard-state";
import { Pagination } from "./pagination";

export function useClarifications(reportId: string, page: number, ownerId?: string) {
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    data?: z.infer<typeof clarificationHistorySchema>;
    issue?: string;
  }>();

  const key = JSON.stringify([ownerId, reportId, page, reload]);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const init = ownerId ? accountRequest(ownerId, { signal }) : { signal };
    void apiData(
      `reports/${encodeURIComponent(reportId)}/clarifications?page=${page}`,
      clarificationHistorySchema,
      init,
    )
      .then((data) => {
        if (!signal.aborted) setResult({ key, data });
      })
      .catch((error) => {
        if (!signal.aborted) setResult({ key, issue: errorMessage(error) });
      });
    return () => controller.abort();
  }, [key, ownerId, reportId, page]);

  return { ...(result?.key === key ? result : undefined), retry: () => setReload((value) => value + 1) };
}

export function ClarificationHistory({ reportId, ownerId }: { reportId: string; ownerId?: string }) {
  const [page, setPage] = useState(0);
  const { data, issue, retry } = useClarifications(reportId, page, ownerId);

  if (issue)
    return (
      <DashboardState
        compact
        kind="error"
        title="Riwayat kelengkapan belum tersedia"
        description={issue}
        action={
          <button className={tw("secondary")} type="button" onClick={retry}>
            Coba lagi
          </button>
        }
      />
    );
  if (!data) return <DashboardSkeleton kind="inline" label="Memuat kelengkapan laporan…" />;
  if (!data.entries.length) return null;

  return (
    <section className={tw("panel-note")} aria-label="Riwayat kelengkapan">
      <h3>Riwayat kelengkapan</h3>
      <ul>
        {data.entries.map((entry) => (
          <li key={entry.id}>
            <strong>Permintaan PPL · {formatDate(entry.requestedAt)} WIB</strong>
            <p>{entry.message}</p>
            {entry.respondedAt ? (
              <>
                <p>Diterima {formatDate(entry.respondedAt)} WIB</p>
                {entry.responseNote && <p>{entry.responseNote}</p>}
                {entry.hasPhoto && (
                  <a
                    className={tw("text-link")}
                    href={`/api/reports/${reportId}/clarifications?photo=${entry.id}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Lihat foto tambahan
                  </a>
                )}
              </>
            ) : (
              <p>Menunggu kelengkapan</p>
            )}
          </li>
        ))}
      </ul>
      {(page > 0 || data.hasMore) && (
        <Pagination label="Halaman riwayat kelengkapan" page={page} hasNext={data.hasMore} onPage={setPage} />
      )}
    </section>
  );
}
