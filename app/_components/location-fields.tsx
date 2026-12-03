"use client";

import { LocateFixed } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { MapPackage, Position } from "@/lib/domain";
import { isInKarawang } from "@/lib/karawang-boundary";
import type { OfflineMap } from "@/lib/pwa/storage";
import { Map } from "./map";
import { FieldLabel } from "./field-label";
import { tw } from "@/lib/tw";

export type Coordinates = { longitude: string; latitude: string };

export function LocationFields({
  value,
  onChange,
  tiles,
  offlineMap,
  error,
}: {
  value: Coordinates;
  onChange: (value: Coordinates) => void;
  tiles?: MapPackage;
  offlineMap?: OfflineMap;
  error?: string;
}) {
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean }>();
  const errorId = useId();
  const [locating, setLocating] = useState(false);
  const gpsRequest = useRef(0);
  const selected =
    value.longitude &&
    value.latitude &&
    Number.isFinite(Number(value.longitude)) &&
    Number.isFinite(Number(value.latitude))
      ? { longitude: Number(value.longitude), latitude: Number(value.latitude) }
      : undefined;

  useEffect(
    () => () => {
      gpsRequest.current += 1;
    },
    [],
  );

  function coordinatesFor(point: Position): Coordinates {
    return { longitude: point.longitude.toFixed(6), latitude: point.latitude.toFixed(6) };
  }

  function chooseLocation(coordinates: Coordinates) {
    gpsRequest.current += 1;
    setLocating(false);
    setFeedback(undefined);
    onChange(coordinates);
  }

  async function applyGpsPosition(coords: GeolocationCoordinates, request: number) {
    if (gpsRequest.current !== request) return;
    const coordinates = coordinatesFor(coords);
    const inKarawang = await isInKarawang({
      longitude: Number(coordinates.longitude),
      latitude: Number(coordinates.latitude),
    }).catch(() => null);
    if (gpsRequest.current !== request) return;
    setLocating(false);

    if (!inKarawang) {
      setFeedback({
        error: true,
        message:
          inKarawang === null
            ? "Batas Karawang belum dapat dimuat. Coba lagi, pilih titik di peta, atau isi koordinat."
            : "Lokasi GPS berada di luar Karawang. Pilih titik di peta atau isi koordinat di Karawang.",
      });
      return;
    }

    onChange(coordinates);
    setFeedback({ message: `Lokasi ditemukan, ketelitian ±${Math.round(coords.accuracy)} m.` });
  }

  function locate() {
    if (locating) return;
    if (!navigator.geolocation) {
      setFeedback({ message: "GPS tidak tersedia. Pilih titik di peta atau isi koordinat.", error: true });
      return;
    }
    setFeedback({ message: "Mencari lokasi…" });
    setLocating(true);
    const request = ++gpsRequest.current;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => void applyGpsPosition(coords, request),
      () => {
        if (gpsRequest.current !== request) return;
        setLocating(false);
        setFeedback({ message: "Lokasi belum ditemukan. Pilih titik di peta atau isi koordinat.", error: true });
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  return (
    <fieldset className={tw("location-fields")}>
      <legend>Lokasi di Karawang</legend>
      <div className={tw("button-row")}>
        <button className={tw("secondary")} type="button" onClick={locate} disabled={locating}>
          <LocateFixed size={17} aria-hidden="true" /> {locating ? "Mencari lokasi…" : "Gunakan GPS"}
        </button>
      </div>
      <p className={tw("field-hint")}>
        Pilih titik langsung di peta atau gunakan GPS saat berada di Karawang.
      </p>
      <Map
        className={tw("small-map")}
        tileUrl={tiles?.url}
        mapTilerKey={tiles?.mapTilerKey}
        offlineMap={offlineMap}
        selected={selected}
        onPick={(point) => chooseLocation(coordinatesFor(point))}
      />
      <div className={tw("form-two")}>
        <label>
          <FieldLabel required>Lintang</FieldLabel>
          <input
            name="latitude"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            type="number"
            placeholder="Contoh: -6.33755"
            step="any"
            min={-90}
            max={90}
            required
            value={value.latitude}
            onChange={(event) => chooseLocation({ ...value, latitude: event.target.value })}
          />
        </label>
        <label>
          <FieldLabel required>Bujur</FieldLabel>
          <input
            name="longitude"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            type="number"
            placeholder="Contoh: 107.29758"
            step="any"
            min={-180}
            max={180}
            required
            value={value.longitude}
            onChange={(event) => chooseLocation({ ...value, longitude: event.target.value })}
          />
        </label>
      </div>
      {error && (
        <p id={errorId} className={tw("error-text")} role="alert">
          {error}
        </p>
      )}
      <p className={feedback ? tw(feedback.error ? "small error-text" : "small muted") : "sr-only"} role="status">
        {feedback?.message}
      </p>
    </fieldset>
  );
}
