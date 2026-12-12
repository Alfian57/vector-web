import { educationPath, offlineEducationPath, offlineSurveysPath, officerSurveysPath } from "../routes";

export const cacheOfflineLibraryMessage = "vektor-cache-offline-library";

export function offlineLibraryFallback(pathname: string) {
  if (pathname === educationPath) return offlineEducationPath();
  if (pathname === officerSurveysPath) return offlineSurveysPath();
  const parent = pathname.slice(0, pathname.lastIndexOf("/"));
  const detail = pathname.slice(parent.length + 1);
  if (parent === educationPath && /^[a-z0-9-]+$/.test(detail)) return offlineEducationPath(detail);
  if (parent === officerSurveysPath && /^[\da-f-]{36}$/i.test(detail)) return offlineSurveysPath(detail);
  return undefined;
}

export async function activeOfflineWorker() {
  if (!navigator.serviceWorker) throw new Error("Service worker unavailable");
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const { active } = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error("Service worker unavailable")), 10_000);
      }),
    ]);
    if (!active) throw new Error("Service worker unavailable");
    return active;
  } finally {
    clearTimeout(timeout);
  }
}

export async function prepareOfflineLibrary() {
  const worker = await activeOfflineWorker();
  await new Promise<void>((resolve, reject) => {
    const channel = new MessageChannel();
    const timeout = setTimeout(() => finish(false), 15_000);
    function finish(ready: boolean) {
      clearTimeout(timeout);
      channel.port1.close();
      if (ready) resolve();
      else reject(new Error("Pustaka offline belum siap. Muat ulang halaman lalu coba lagi."));
    }
    channel.port1.onmessage = ({ data }) => finish(data === true);
    worker.postMessage(cacheOfflineLibraryMessage, [channel.port2]);
  });
}
