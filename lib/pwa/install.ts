type InstallPrompt = Event & { prompt: () => Promise<{ outcome: "accepted" | "dismissed" }> };

const listeners = new Set<() => void>();
let prompt: InstallPrompt | undefined;
let installed = false;

function publish() {
  for (const listener of listeners) listener();
}

export function observeInstallPrompt() {
  const display = window.matchMedia("(display-mode: standalone)");
  function ready(event: Event) {
    if (!("prompt" in event) || typeof event.prompt !== "function") return;
    event.preventDefault();
    prompt = event as InstallPrompt;
    publish();
  }
  function finish() {
    prompt = undefined;
    installed = true;
    publish();
  }
  window.addEventListener("beforeinstallprompt", ready);
  window.addEventListener("appinstalled", finish);
  display.addEventListener("change", publish);
  return () => {
    window.removeEventListener("beforeinstallprompt", ready);
    window.removeEventListener("appinstalled", finish);
    display.removeEventListener("change", publish);
  };
}

export function subscribeToInstallPrompt(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function installOption() {
  if (installed || window.matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in navigator && navigator.standalone === true)) return null;
  if (prompt) return "native";
  const { userAgent, maxTouchPoints } = navigator;
  const appleMobile = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  return appleMobile && /Safari\//.test(userAgent) && !/CriOS|FxiOS|EdgiOS/.test(userAgent) ? "safari" : null;
}

export async function requestInstall() {
  const available = prompt;
  if (!available) return;
  prompt = undefined;
  try {
    const result = await available.prompt();
    if (result.outcome === "accepted") installed = true;
  } finally {
    publish();
  }
}
