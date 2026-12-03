"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import * as maplibre from "maplibre-gl";
import type { StyleSpecification } from "maplibre-gl";
import { tw } from "@/lib/tw";
import { FileSource, PMTiles, Protocol } from "pmtiles";
import { mapBounds, type DistrictSummary, type Position } from "@/lib/domain";
import type { OfflineMap } from "@/lib/pwa/storage";
import {
  districtFill,
  districtsSource,
  districtStates,
  localRadarStyle,
  localSource,
  type DistrictState,
} from "./radar-style";
import { updatePopup, type PopupState } from "./radar-map-popup";
import { radarPointLayer } from "./radar-points";

const protocol = new Protocol();
let registered = false;

const regionalMapBounds: maplibre.LngLatBoundsLike = [
  [106.1, -6.95],
  [108.62, -5.6],
];

export function useRadarMapInstance({
  container,
  summaries,
  tileUrl,
  offlineMap,
  onPick,
  fullscreenFrame,
  onPointsPicked,
}: {
  container: RefObject<HTMLDivElement | null>;
  summaries: readonly DistrictSummary[] | undefined;
  tileUrl: string | undefined;
  offlineMap: OfflineMap | undefined;
  onPick: ((point: Position) => void) | undefined;
  fullscreenFrame?: RefObject<HTMLDivElement | null>;
  onPointsPicked: (ids: string[]) => void;
}) {
  const map = useRef<maplibre.Map | null>(null);
  const localStyle = useRef<StyleSpecification | null>(null);
  const usingProvider = useRef(false);
  const picker = useRef(onPick);
  const popup = useRef<PopupState | null>(null);
  const currentDistricts = useRef<Map<string, DistrictState> | null>(summaries ? districtStates(summaries) : null);
  const [ready, setReady] = useState(false);
  const [tileIssue, setTileIssue] = useState(false);
  const [mapIssue, setMapIssue] = useState(false);

  useEffect(() => {
    picker.current = onPick;
  }, [onPick]);
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const frame = fullscreenFrame?.current;
    if (!registered) {
      maplibre.setWorkerUrl(`/maplibre-worker.mjs?v=${maplibre.getVersion()}`);
      maplibre.addProtocol("pmtiles", protocol.tile);
      registered = true;
    }
    let archive: PMTiles | undefined;
    if (offlineMap) {
      const fileName = `karawang-${offlineMap.version}.pmtiles`;
      archive = protocol.get(fileName) ?? new PMTiles(new FileSource(new File([offlineMap.file], fileName)));
    } else if (tileUrl) {
      const url = new URL(tileUrl, location.origin).href;
      archive = protocol.get(url) ?? new PMTiles(url);
    }
    if (archive) protocol.add(archive);
    const fallbackStyle = localRadarStyle(archive?.source.getKey());
    localStyle.current = fallbackStyle;
    usingProvider.current = false;

    let instance: maplibre.Map;
    try {
      instance = new maplibre.Map({
        container: element,
        style: fallbackStyle,
        bounds: mapBounds,
        fitBoundsOptions: { padding: 18 },
        locale: {
          "FullscreenControl.Enter": "Tampilkan peta layar penuh",
          "FullscreenControl.Exit": "Keluar dari layar penuh",
          "NavigationControl.ZoomIn": "Perbesar peta",
          "NavigationControl.ZoomOut": "Perkecil peta",
          "Popup.CloseButton": "Tutup ringkasan",
        },
        maxBounds: regionalMapBounds,
        maxPitch: 0,
        dragRotate: false,
        touchPitch: false,
        fadeDuration: 0,
      });
    } catch {
      queueMicrotask(() => setMapIssue(true));
      return;
    }

    map.current = instance;
    instance.touchZoomRotate.disableRotation();
    instance.keyboard.disableRotation();
    if (frame) {
      instance.addControl(
        new maplibre.FullscreenControl({ container: frame, pseudo: !document.fullscreenEnabled }),
        "top-right",
      );
    }
    instance.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
    instance.on("load", () => setReady(true));
    instance.on("error", (event) => {
      if ("sourceId" in event && (event.sourceId === localSource || event.sourceId === districtsSource))
        setTileIssue(true);
    });
    void archive
      ?.getHeader()
      .then(({ minLon, minLat, maxLon, maxLat }) => {
        if (map.current !== instance || !(minLon < maxLon && minLat < maxLat)) return;
        instance.setMaxBounds([
          [minLon, minLat],
          [maxLon, maxLat],
        ]);
      })
      .catch(() => {
        // The map source reports archive load failures.
      });
    instance.on("click", (event) => {
      const { lng, lat } = event.lngLat;
      if (picker.current) {
        picker.current({ longitude: +lng.toFixed(6), latitude: +lat.toFixed(6) });
        return;
      }
      if (instance.getLayer(radarPointLayer)) {
        const { x, y } = event.point;
        const hits = instance.queryRenderedFeatures(
          [
            [x - 4, y - 4],
            [x + 4, y + 4],
          ],
          { layers: [radarPointLayer] },
        );
        const ids = [
          ...new Set(hits.map((hit) => hit.properties.id).filter((id): id is string => typeof id === "string")),
        ];
        onPointsPicked(ids);
        if (ids.length) {
          popup.current?.popup.remove();
          return;
        }
      }
      if (!instance.getLayer(districtFill)) return;
      const feature = instance.queryRenderedFeatures(event.point, { layers: [districtFill] })[0];
      const name: unknown = feature?.properties.name;
      if (typeof feature?.id !== "string" || typeof name !== "string") return;
      popup.current?.popup.remove();
      const nextPopup: PopupState = {
        popup: new maplibre.Popup({ className: tw("radar-popup"), maxWidth: "240px", focusAfterOpen: false }),
        id: feature.id,
        name,
      };
      updatePopup(nextPopup, currentDistricts.current);
      nextPopup.popup.setLngLat(event.lngLat).addTo(instance);
      popup.current = nextPopup;
    });
    instance.on("mouseenter", districtFill, () => {
      if (!picker.current) instance.getCanvas().style.cursor = "pointer";
    });
    instance.on("mouseleave", districtFill, () => {
      instance.getCanvas().style.cursor = "";
    });

    return () => {
      if (frame) {
        frame.classList.remove("maplibregl-pseudo-fullscreen");
        if (document.fullscreenElement === frame) void document.exitFullscreen().catch(() => {});
      }
      popup.current?.popup.remove();
      popup.current = null;
      map.current = null;
      localStyle.current = null;
      instance.remove();
    };
  }, [container, fullscreenFrame, offlineMap, onPointsPicked, tileUrl]);

  return { map, localStyle, usingProvider, popup, currentDistricts, ready, tileIssue, mapIssue };
}
