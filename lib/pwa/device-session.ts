import { offlineDb } from "./storage";

export const deviceSignOutKey = "vektor-device-sign-out";

export function deviceSignOutMarker() {
  try {
    return localStorage.getItem(deviceSignOutKey);
  } catch {
    return null;
  }
}

export function subscribeToDeviceSignOut(onSignOut: () => void) {
  let marker = deviceSignOutMarker();
  function observeSignOut() {
    const current = deviceSignOutMarker();
    if (current === marker) return;
    marker = current;
    if (current !== null) onSignOut();
  }
  function onStorage(event: StorageEvent) {
    if (event.key === deviceSignOutKey) observeSignOut();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener("pageshow", observeSignOut);
  document.addEventListener("visibilitychange", observeSignOut);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("pageshow", observeSignOut);
    document.removeEventListener("visibilitychange", observeSignOut);
  };
}

export async function signOutDevice(ownerId: string) {
  try {
    localStorage.setItem(deviceSignOutKey, crypto.randomUUID());
  } catch {
    // The offline account can still be cleared if localStorage is unavailable.
  }

  const database = offlineDb();
  await database.transaction("rw", database.accounts, database.surveys, async () => {
    const saved = await database.accounts.get("account");
    if (saved?.account.id === ownerId) await database.accounts.delete("account");
    await database.surveys.where("ownerId").equals(ownerId).delete();
  });
}
