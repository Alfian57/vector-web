"use client";

import { ArrowUpRight, Clock3, Droplets, Wind } from "lucide-react";
import { useEffect, useState } from "react";
import { formatDate, type Weather } from "@/lib/domain";
import { normalizeBearing, weatherMaxAge, windCardinal } from "@/lib/radar-wind";
import { DashboardSkeleton, DashboardState } from "./dashboard-state";

const number = new Intl.NumberFormat("id-ID");

export function WeatherPanel({
  weather,
  issue,
  loading,
  onRetry,
}: {
  weather: Weather | null;
  issue: boolean;
  loading: boolean;
  onRetry: () => void;
}) {
  const [now, setNow] = useState<number>();
  const observedAt = weather?.observedAt;

  useEffect(() => {
    if (!observedAt) return;
    const readTime = () => setNow(Date.now());
    const initial = window.setTimeout(readTime, 0);
    const timer = window.setInterval(readTime, 60_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [observedAt]);

  const expired = observedAt !== undefined && now !== undefined && now - Date.parse(observedAt) >= weatherMaxAge;
  const windHeading = normalizeBearing(weather?.windDirection ?? 0);
  const windOrigin = windCardinal(windHeading);
  const hasWind = weather !== null && weather.windSpeed > 0;

  return (
    <section className="dashboard-radar-widget dashboard-weather" aria-labelledby="weather-title">
      <div className="dashboard-widget-heading">
        <h2 id="weather-title">Cuaca wilayah</h2>
        <a className="dashboard-widget-source" href="https://open-meteo.com/" target="_blank" rel="noreferrer">
          Open-Meteo <ArrowUpRight size={13} aria-hidden="true" />
        </a>
      </div>
      {weather ? (
        <>
          <dl className="dashboard-weather-measures">
            <div>
              <dt>
                <Droplets size={15} aria-hidden="true" /> Kelembapan udara
              </dt>
              <dd>
                <span className="dashboard-weather-reading">
                  {number.format(weather.humidity)}
                  <small>%</small>
                </span>
                <span className="dashboard-weather-humidity-track" aria-hidden="true">
                  <span style={{ inlineSize: `${weather.humidity}%` }} />
                </span>
              </dd>
            </div>
            <div className="dashboard-weather-wind">
              <dt>
                <Wind size={15} aria-hidden="true" /> Kecepatan angin
              </dt>
              <dd className="dashboard-weather-wind-reading">
                <span className="dashboard-weather-reading">
                  {number.format(weather.windSpeed)} <small>km/jam</small>
                </span>
                <span className="dashboard-weather-direction">
                  {hasWind ? `Dari ${windOrigin} (${number.format(windHeading)}°)` : "Angin tenang"}
                </span>
                {hasWind && (
                  <span className="dashboard-wind-compass" aria-hidden="true">
                    <span className="dashboard-compass-north">U</span>
                    <span className="dashboard-compass-east">T</span>
                    <span className="dashboard-compass-south">S</span>
                    <span className="dashboard-compass-west">B</span>
                    <i className="dashboard-compass-needle" style={{ transform: `rotate(${windHeading}deg)` }} />
                  </span>
                )}
              </dd>
            </div>
          </dl>
          <div className="dashboard-weather-observation">
            <p className="dashboard-weather-time">
              <span>
                <Clock3 size={14} aria-hidden="true" /> {issue ? "Data tersimpan" : "Waktu data"}
              </span>
              <time dateTime={weather.observedAt}>{formatDate(weather.observedAt)} WIB</time>
            </p>
            {(expired || issue) && (
              <p className="dashboard-weather-notice" role="status">
                {expired ? "Data cuaca kedaluwarsa" : "Gagal memperbarui cuaca"}
              </p>
            )}
          </div>
        </>
      ) : loading ? (
        <DashboardSkeleton label="Memuat cuaca…" kind="weather" />
      ) : issue ? (
        <DashboardState
          compact
          kind="error"
          title="Cuaca gagal diperbarui"
          action={
            <button type="button" className="dashboard-inline-link" onClick={onRetry}>
              Coba lagi
            </button>
          }
        />
      ) : (
        <DashboardState compact title="Data cuaca belum tersedia" />
      )}
    </section>
  );
}
