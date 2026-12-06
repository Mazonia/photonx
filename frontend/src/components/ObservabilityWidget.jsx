import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import useStore from '../store/useStore';
import { Card, SourceBadge, Stat, Skeleton } from './ui';
import { CheckCircle2, AlertTriangle, CloudSun, LocateFixed, X } from 'lucide-react';

export default function ObservabilityWidget() {
  const ra = useStore((s) => s.ra);
  const dec = useStore((s) => s.dec);
  const lat = useStore((s) => s.observerLat);
  const lon = useStore((s) => s.observerLon);
  const setObserverLocation = useStore((s) => s.setObserverLocation);
  const toggleObservability = useStore((s) => s.toggleObservability);
  const notify = useStore((s) => s.notify);
  const [locating, setLocating] = useState(false);

  // Round so dragging the sky doesn't refetch weather every frame.
  const qRa = Number(ra.toFixed(1));
  const qDec = Number(dec.toFixed(1));
  const q = useQuery({
    queryKey: ['observability', qRa, qDec, lat.toFixed(2), lon.toFixed(2)],
    queryFn: () => api.observability(qRa, qDec, lat, lon),
    refetchInterval: 5 * 60 * 1000,
  });

  const locate = () => {
    if (!navigator.geolocation) {
      notify('Location is not available in this browser.', 'warn');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setObserverLocation(Number(p.coords.latitude.toFixed(3)), Number(p.coords.longitude.toFixed(3)));
        setLocating(false);
        notify('Using your location for observing conditions.', 'success');
      },
      () => {
        setLocating(false);
        notify('Could not get your location. Using the saved site.', 'warn');
      },
      { timeout: 8000, maximumAge: 600000 }
    );
  };

  const d = q.data;
  const alt = d?.target_altitude_deg;
  const altTone = alt === undefined ? 'default' : alt > 30 ? 'good' : alt > 10 ? 'warn' : 'bad';

  return (
    <Card
      title="Observing conditions"
      icon={CloudSun}
      actions={
        <>
          <SourceBadge source={d?._source} />
          <button type="button" className="icon-btn" onClick={toggleObservability} aria-label="Close observing conditions">
            <X className="w-4 h-4" />
          </button>
        </>
      }
    >
      {!d ? (
        <Skeleton className="h-40" />
      ) : (
        <div className="space-y-3">
          <div
            className={`flex items-start gap-2.5 px-3 py-2.5 rounded-xl border ${
              d.is_observable
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-100'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-100'
            }`}
          >
            {d.is_observable ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" /> : <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600" />}
            <div>
              <div className="text-[13px] font-semibold">{d.is_observable ? 'Observable now' : 'Not ideal right now'}</div>
              <p className="text-xs leading-snug mt-0.5 opacity-90">{d.recommendation}</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <Stat label="Altitude" value={alt !== undefined ? `${alt}°` : null} tone={altTone} hint="Height of the target above your horizon. Above 30° is good." />
            <Stat label="Airmass" value={d.airmass ?? '—'} hint={d.airmass ? 'How much atmosphere you look through (1.0 = straight up).' : 'Target is too low to observe.'} />
            <Stat label="Seeing" value={d.seeing_arcsec ? `${d.seeing_arcsec}″` : null} tone={d.seeing_arcsec && d.seeing_arcsec < 2 ? 'good' : 'default'} hint="Estimated blur from turbulence. Under 2″ is good." />
            <Stat label="Sun" value={Number.isFinite(d.sun_altitude_deg) ? `${d.sun_altitude_deg}°` : d.is_night ? 'down' : 'up'} hint={d.sky_state ? `Sky: ${d.sky_state}` : 'Night needs the Sun below −12°.'} />
            <Stat label="Moon" value={d.moon_illumination_pct !== undefined ? `${d.moon_illumination_pct}%` : null} hint={d.moon_phase} />
            <Stat label="Clouds" value={d.cloud_cover_pct !== null && d.cloud_cover_pct !== undefined ? `${d.cloud_cover_pct}%` : 'n/a'} tone={d.cloud_cover_pct > 50 ? 'warn' : 'default'} hint={d.weather?.description} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-sand-200 dark:border-white/[0.07]">
            <span className="font-mono text-[11px] text-slate-500">
              Site {lat.toFixed(2)}°, {lon.toFixed(2)}° · {d.provider}
            </span>
            <button type="button" className="btn-ghost !px-2 !py-1" onClick={locate} disabled={locating}>
              <LocateFixed className="w-3.5 h-3.5" /> {locating ? 'Locating…' : 'Use my location'}
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}
