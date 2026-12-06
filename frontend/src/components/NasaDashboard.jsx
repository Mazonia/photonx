import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { Card, EmptyState, SourceBadge, Skeleton } from './ui';
import { ExternalLink, ImageIcon, Rocket, ShieldAlert, Zap } from 'lucide-react';

const SUBTABS = [
  { id: 'apod', label: 'Picture of the Day' },
  { id: 'neo', label: 'Asteroids' },
  { id: 'wx', label: 'Space weather' },
];

const fmtTime = (t) => (t ? t.replace('T', ' ').replace('Z', ' UTC').slice(0, 20) : '');

function Apod() {
  const q = useQuery({ queryKey: ['apod'], queryFn: () => api.apod(null, 1), staleTime: 60 * 60 * 1000 });
  const apod = q.data?.apods?.[0];
  const [imgOk, setImgOk] = useState(true);
  if (q.isLoading) return <Skeleton className="h-64" />;
  if (!apod) return <EmptyState>The Astronomy Picture of the Day is unavailable.</EmptyState>;
  return (
    <div className="space-y-2.5">
      {apod.media_type === 'image' && imgOk ? (
        <a href={apod.hdurl || apod.url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl border border-sand-200 dark:border-white/10 bg-black">
          <img src={apod.url} alt={apod.title} loading="lazy" className="w-full max-h-56 object-cover hover:scale-[1.02] transition-transform duration-500" onError={() => setImgOk(false)} />
        </a>
      ) : (
        <div className="flex items-center gap-2 p-3 inset text-xs text-slate-500">
          <ImageIcon className="w-4 h-4" /> {apod.media_type === 'video' ? 'Today’s APOD is a video.' : 'Image could not be loaded.'}
        </div>
      )}
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h4 className="text-[14px] font-semibold text-slate-900 dark:text-white leading-snug">{apod.title}</h4>
          <span className="font-mono text-[11px] text-slate-400 shrink-0">{apod.date}</span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300 line-clamp-6">{apod.explanation}</p>
        {apod.copyright && <div className="mt-1 text-[11px] text-slate-400">© {apod.copyright.trim()}</div>}
      </div>
      <a href="https://apod.nasa.gov/apod/astropix.html" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-ocean-700 dark:text-ocean-300 hover:underline">
        Open on apod.nasa.gov <ExternalLink className="w-3 h-3" />
      </a>
    </div>
  );
}

function Neos() {
  const q = useQuery({ queryKey: ['neo'], queryFn: () => api.neo(), staleTime: 30 * 60 * 1000 });
  if (q.isLoading) return <Skeleton className="h-64" />;
  const d = q.data || {};
  const neos = d.neos || [];
  return (
    <div className="space-y-2.5">
      {d.sample && (
        <div className="px-3 py-2 rounded-lg inset text-[11.5px] text-slate-500 dark:text-slate-400">
          Offline sample of famous near-Earth asteroids and their next notable approaches. Run the backend for NASA NeoWs’ live 7-day feed.
        </div>
      )}
      <div className="grid grid-cols-3 gap-1.5">
        {[
          ['Objects', d.element_count ?? neos.length],
          ['Hazardous', d.hazardous_count ?? neos.filter((n) => n.is_hazardous).length],
          ['Listed', neos.length],
        ].map(([label, value]) => (
          <div key={label} className="inset p-2 text-center">
            <div className={`font-mono text-lg font-bold ${label === 'Hazardous' && value > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white'}`}>{value}</div>
            <div className="stat-label">{label}</div>
          </div>
        ))}
      </div>
      <ul className="space-y-1.5">
        {neos.slice(0, 8).map((n) => (
          <li key={n.id || n.name} className={`p-2.5 rounded-xl border ${n.is_hazardous ? 'border-red-500/30 bg-red-500/5' : 'border-sand-200 dark:border-white/[0.06] bg-sand-100/60 dark:bg-space-950/50'}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-900 dark:text-white min-w-0">
                {n.is_hazardous && <ShieldAlert className="w-3.5 h-3.5 text-red-500 shrink-0" />}
                <span className="truncate">{n.name}</span>
              </span>
              {n.nasa_jpl_url && (
                <a href={n.nasa_jpl_url} target="_blank" rel="noopener noreferrer" className="icon-btn !p-1" aria-label={`${n.name} in the JPL Small-Body Database`}>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap gap-x-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
              <span>{n.close_approach_date}</span>
              {Number.isFinite(Number(n.miss_distance_lunar)) && <span>{Number(n.miss_distance_lunar).toFixed(2)} LD</span>}
              {n.velocity_km_s && <span>{Number(n.velocity_km_s).toFixed(1)} km/s</span>}
              {n.diameter_km_max && (
                <span>
                  Ø {Number(n.diameter_km_min).toFixed(2)}–{Number(n.diameter_km_max).toFixed(2)} km
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
      {d.period?.start && (
        <div className="text-[11px] text-slate-400 text-right font-mono">
          {d.period.start} → {d.period.end} · LD = lunar distance
        </div>
      )}
    </div>
  );
}

function SpaceWeather() {
  const q = useQuery({ queryKey: ['space-weather'], queryFn: () => api.spaceWeather(), staleTime: 15 * 60 * 1000 });
  if (q.isLoading) return <Skeleton className="h-48" />;
  const d = q.data || {};
  const cmes = d.cmes || [];
  const storms = d.geomagnetic_storms || [];
  if (d.sample) {
    return <EmptyState>Space weather comes from NASA DONKI through the backend. Start the backend to see this week’s coronal mass ejections and geomagnetic storms.</EmptyState>;
  }
  return (
    <div className="space-y-3">
      <div>
        <div className="stat-label mb-1.5 flex items-center gap-1">
          <Zap className="w-3 h-3 text-amber-500" /> Coronal mass ejections
        </div>
        {cmes.length === 0 ? (
          <EmptyState>No significant CMEs in the last 7 days.</EmptyState>
        ) : (
          <ul className="space-y-1.5">
            {cmes.map((c) => (
              <li key={c.activity_id} className="p-2.5 rounded-xl border border-amber-500/25 bg-amber-500/5 text-xs">
                <div className="flex justify-between gap-2 font-mono">
                  <span className="text-slate-800 dark:text-slate-100">{fmtTime(c.start_time)}</span>
                  {c.speed_km_s && <span className="text-amber-700 dark:text-amber-300">{Math.round(c.speed_km_s)} km/s</span>}
                </div>
                {c.note && <p className="mt-1 text-[11.5px] leading-snug text-slate-600 dark:text-slate-300 line-clamp-3">{c.note}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {storms.length > 0 && (
        <div>
          <div className="stat-label mb-1.5">Geomagnetic storms</div>
          <ul className="space-y-1.5">
            {storms.map((g) => (
              <li key={g.activity_id} className="flex justify-between p-2.5 rounded-xl border border-purple-500/25 bg-purple-500/5 font-mono text-xs">
                <span className="text-slate-700 dark:text-slate-200">{fmtTime(g.start_time)}</span>
                <span className="text-purple-700 dark:text-purple-300">Kp {g.kp_index ?? '?'}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {d.period?.start && <div className="text-[11px] text-slate-400 text-right font-mono">NASA DONKI · {d.period.start} → {d.period.end}</div>}
    </div>
  );
}

export default function NasaDashboard() {
  const [tab, setTab] = useState('apod');
  // One cheap query just to show where data comes from.
  const health = useQuery({ queryKey: ['health'], queryFn: () => api.health(), staleTime: 5 * 60 * 1000 });

  return (
    <Card title="NASA open data" icon={Rocket} actions={<SourceBadge source={health.data?._source} />}>
      <div className="seg mb-3" role="tablist" aria-label="NASA data feeds">
        {SUBTABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className="seg-btn flex-1 !text-[11.5px]">
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'apod' && <Apod />}
      {tab === 'neo' && <Neos />}
      {tab === 'wx' && <SpaceWeather />}
    </Card>
  );
}
