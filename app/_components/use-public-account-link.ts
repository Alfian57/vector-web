"use client";

import { useEffect, useState } from "react";
import { apiSession } from "@/lib/client";
import type { Account } from "@/lib/domain";
import { dashboardForRole, signInPath } from "@/lib/routes";

export function usePublicAccountLink() {
  const [account, setAccount] = useState<Account | null>(null);

  useEffect(() => {
    let pending: AbortController | undefined;
    const refreshSession = () => {
      if (pending && !pending.signal.aborted) return;
      const controller = new AbortController();
      pending = controller;
      void apiSession({
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
      }).then(({ account }) => {
        if (!controller.signal.aborted) setAccount(account);
      }).catch(() => {
        if (!controller.signal.aborted) setAccount(null);
      }).finally(() => {
        if (pending === controller) pending = undefined;
      });
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshSession();
    };
    refreshSession();
    window.addEventListener("pageshow", refreshSession);
    window.addEventListener("focus", refreshSession);
    window.addEventListener("online", refreshSession);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      pending?.abort();
      pending = undefined;
      window.removeEventListener("pageshow", refreshSession);
      window.removeEventListener("focus", refreshSession);
      window.removeEventListener("online", refreshSession);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return {
    href: account ? dashboardForRole(account.role) : signInPath,
    label: account ? "Dashboard" : "Masuk",
  };
}
