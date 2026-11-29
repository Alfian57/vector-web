"use client";

import { useSyncExternalStore } from "react";

const preferenceKey = "vector-sidebar-collapsed";
const preferenceChanged = "vector-sidebar-preference";
let volatilePreference: boolean | undefined;

function readPreference() {
  if (volatilePreference !== undefined) return volatilePreference;
  try {
    return window.localStorage.getItem(preferenceKey) === "1";
  } catch {
    return false;
  }
}

function subscribe(update: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === preferenceKey || event.key === null) update();
  };
  window.addEventListener(preferenceChanged, update);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(preferenceChanged, update);
    window.removeEventListener("storage", onStorage);
  };
}

function toggleCollapsed() {
  const next = !readPreference();
  volatilePreference = next;
  try {
    window.localStorage.setItem(preferenceKey, next ? "1" : "0");
    volatilePreference = undefined;
  } catch {
    // Keep the control usable when browser storage is unavailable.
  }
  window.dispatchEvent(new Event(preferenceChanged));
}

export function useSidebarCollapse() {
  const collapsed = useSyncExternalStore(subscribe, readPreference, () => false);
  return { collapsed, toggleCollapsed };
}
