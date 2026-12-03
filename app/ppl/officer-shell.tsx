"use client";

import { usePathname } from "next/navigation";
import { Radio } from "lucide-react";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Account } from "@/lib/domain";
import { whatsappLinkPath } from "@/lib/routes";
import { DashboardWorkspace } from "../_components/dashboard-workspace";

const revisionContext = createContext("");

export function useOfficerRevision() {
  return useContext(revisionContext);
}

export function OfficerShell({ account, children }: { account: Account; children: ReactNode }) {
  const pathname = usePathname();
  const [connection, setConnection] = useState<"connecting" | "live" | "retrying">("connecting");
  const [revision, setRevision] = useState("");

  useEffect(() => {
    let stream: EventSource | undefined;
    let retryTimer: number | undefined;
    let retryDelay = 1000;

    function connect() {
      const source = new EventSource("/api/ppl/events");
      stream = source;
      source.onopen = () => {
        if (stream !== source) return;
        retryDelay = 1000;
        setConnection("live");
      };
      source.addEventListener("refresh", (event: MessageEvent) => {
        if (stream !== source) return;
        retryDelay = 1000;
        setConnection("live");
        setRevision(event.lastEventId);
      });
      source.onerror = () => {
        if (stream !== source) return;
        setConnection("retrying");
        source.close();
        if (retryTimer !== undefined) return;
        retryTimer = window.setTimeout(() => {
          retryTimer = undefined;
          if (stream === source) connect();
        }, retryDelay);
        retryDelay = Math.min(retryDelay * 2, 30_000);
      };
    }

    connect();
    return () => {
      window.clearTimeout(retryTimer);
      stream?.close();
      stream = undefined;
    };
  }, []);

  return (
    <DashboardWorkspace
      account={account}
      workspace="officer"
      whatsappHref={!account.whatsappLinked ? `${whatsappLinkPath}&next=${encodeURIComponent(pathname)}` : undefined}
      status={
        <span
          className={`dashboard-connection${connection === "live" ? "" : " dashboard-connection--offline"}`}
          role="status"
        >
          <Radio size={15} aria-hidden="true" />{" "}
          {connection === "live"
            ? "Daring"
            : connection === "retrying"
              ? "Menyambungkan ulang…"
              : "Menyambungkan…"}
        </span>
      }
    >
      <revisionContext.Provider value={revision}>{children}</revisionContext.Provider>
    </DashboardWorkspace>
  );
}
