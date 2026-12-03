"use client";

import { useEffect, useState } from "react";
import { alertSchema } from "@/lib/api-contracts";
import { accountRequest, apiData } from "@/lib/client";
import { cropLabels, findings, type Alert } from "@/lib/domain";
import { tw } from "@/lib/tw";

export function ClusterReportContext({ id, ownerId }: { id: string; ownerId: string }) {
  const [alert, setAlert] = useState<Alert>();
  useEffect(() => {
    const controller = new AbortController();
    void apiData(
      `alerts/${encodeURIComponent(id)}`,
      alertSchema,
      accountRequest(ownerId, { signal: controller.signal }),
    )
      .then((data) => {
        if (!controller.signal.aborted) setAlert(data);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [id, ownerId]);

  if (alert?.action?.kind !== "cluster") return null;
  return (
    <div className={tw("panel-note")}>
      <strong>
        {alert.districtName} · {cropLabels[alert.action.crop]}
      </strong>
      <p>Peringatan wilayah untuk {findings[alert.action.finding]}. Catat kondisi yang terlihat di petak Anda.</p>
    </div>
  );
}
