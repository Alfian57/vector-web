"use client";

import { useRef, useSyncExternalStore, type ComponentProps } from "react";
import type { RadarMap } from "./radar-map";
import dynamic from "next/dynamic";
import { DashboardSkeleton } from "./dashboard-state";

const MapContent = dynamic(() => import("./radar-map").then((module) => module.RadarMap), {
  ssr: false,
  loading: () => <DashboardSkeleton kind="map" label="Memuat peta Karawang…" />,
});

function watchNetwork(update: () => void) {
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  return () => {
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
  };
}

export function Map({
  tileUrl,
  offlineMap,
  onPick,
  className,
  allowFullscreen = false,
  ...props
}: Omit<ComponentProps<typeof RadarMap>, "online" | "fullscreenFrame"> & {
  className?: string;
  allowFullscreen?: boolean;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const online = useSyncExternalStore(
    watchNetwork,
    () => navigator.onLine,
    () => true,
  );
  const savedMap = !online || !tileUrl || offlineMap?.url === tileUrl ? offlineMap : undefined;
  const remoteTileUrl = online && !savedMap ? tileUrl : undefined;
  const frameClass = onPick ? "dashboard-map-frame dashboard-map-frame--picker" : "dashboard-map-frame";

  return (
    <div ref={frame} className={`map-frame ${frameClass}${className ? ` ${className}` : ""}`}>
      <MapContent
        key={savedMap?.version ?? remoteTileUrl ?? "districts"}
        {...props}
        tileUrl={remoteTileUrl}
        offlineMap={savedMap}
        online={online}
        onPick={onPick}
        fullscreenFrame={allowFullscreen ? frame : undefined}
      />
    </div>
  );
}
