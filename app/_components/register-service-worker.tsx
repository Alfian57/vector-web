"use client";

import { useEffect } from "react";
import { observeInstallPrompt } from "@/lib/pwa/install";

export function RegisterServiceWorker() {
  useEffect(() => {
    const stopObserving = observeInstallPrompt();
    const script = process.env.NODE_ENV === "development" ? "/sw-dev.js" : "/sw.js";
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register(script).catch(() => {});
    return stopObserving;
  }, []);

  return null;
}
