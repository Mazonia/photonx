import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import useStore from '../../store/useStore';
import { resolveCelestialTarget } from '../../data/celestialCatalog';
import { channelToBand, channelToWavelength } from '../../lib/spherex';
import { Card, SourceBadge, Stat, Skeleton } from '../ui';
import FeaturedTargets from '../FeaturedTargets';
import { Orbit, Sparkles, Telescope } from 'lucide-react';

const fmtTemp = (t) => {
  if (t === undefined || t === null || t === '') return null;
  if (typeof t === 'number') return `${t > 0 ? '+' : ''}${t}°C`;
  return String(t);
};

function WorldProfile({ info }) {
  const setPosition = useStore((s) => s.setPosition);
  const temp = fmtTemp(info.surface_temp_c);
  const stats = [
    info.diameter_km && { label: 'Diameter', value: Number(info.diameter_km).toLocaleString(), unit: 'km' },
    temp && { label: 'Temperature', value: temp },
    info.gravity_g !== undefined && info.gravity_g !== null && { label: 'Gravity', value: info.gravity_g, unit: 'g' },
    info.mass_earth && { label: 'Mass', value: Number(info.mass_earth).toLocaleString(), unit: 'M⊕' },
  ].filter(Boolean);

  return (
    <Card title="About this object" icon={Orbit} actions={info.category && <span className="badge-amber">{info.category}</span>}>
      {info.desc && <p className="text-[13px] leading-relaxed text-slate-700 dark:text-slate-300">{info.desc}</p>}

      {stats.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-1.5">
          {stats.map((s) => (
            <Stat key={s.label} {...s} />
          ))}
        </div>
      )}

      {info.atmosphere && (
        <div className="mt-2 inset px-3 py-2">
          <div className="stat-label mb-0.5">Atmosphere and composition</div>
          <div className="text-xs leading-snug text-slate-700 dark:text-slate-300">{info.atmosphere}</div>
        </div>
      )}

      {info.spherex_diag && (
        <div className="mt-2 px-3 py-2 rounded-xl bg-ocean-500/[0.08] border border-ocean-500/20">
          <div className="stat-label !text-ocean-700 dark:!text-ocean-300 mb-0.5">What SPHEREx sees</div>
          <div className="text-xs leading-snug text-slate-700 dark:text-slate-200">{info.spherex_diag}</div>
        </div>
      )}

      {info.orbit && (
        <div className="mt-2 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <Orbit className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span className="font-semibold">Orbit:</span>
          <span className="truncate">{info.orbit}</span>
        </div>
      )}

      {Array.isArray(info.moons) && info.moons.length > 0 && (
        <div className="mt-3">
          <div className="stat-label mb-1.5">Moons ({info.moons_count || info.moons.length}) · click to centre</div>
          <div className="flex flex-wrap gap-1.5">
            {info.moons.map((moon) => {
              const moonName = typeof moon === 'string' ? moon : moon?.name || String(moon);
              const target = resolveCelestialTarget(moonName);
              return (
                <button
                  key={moonName}
                  type="button"
                  className="chip"
                  disabled={!target}
                  onClick={() => target && setPosition(target.ra, target.dec, target.name)}
                >
                  {moonName}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {info.funFact && (
        <div className="mt-3 flex items-start gap-2 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs leading-snug text-amber-900 dark:text-amber-100">
          <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
          <span>{info.funFact}</span>
        </div>
      )}
    </Card>
  );
}

export default function OverviewTab({ pos }) {
  const activeChannel = useStore((s) => s.activeChannel);
  const activeEpoch = useStore((s) => s.activeEpoch);
  const info = useMemo(() => resolveCelestialTarget(pos.targetName), [pos.targetName]);

  const cutout = useQuery({
    queryKey: ['cutout', pos.ra.toFixed(4), pos.dec.toFixed(4), activeChannel],
    queryFn: () => api.cutout(pos.ra, pos.dec, activeChannel),
  });

  const wl = channelToWavelength(activeChannel);
  const band = channelToBand(activeChannel);

  return (
    <>
      {info && info.category !== 'Coordinates' && <WorldProfile info={info} />}

      <Card
        title="SPHEREx image tile"
        icon={Telescope}
        actions={
          <>
            <span className="badge-muted font-mono">
              CH {activeChannel} · {wl.toFixed(2)} µm
            </span>
            <SourceBadge source={cutout.data?._source} />
          </>
        }
      >
        {cutout.isLoading || !cutout.data ? (
          <Skeleton className="w-full aspect-[4/3]" />
        ) : (
          <figure className="relative overflow-hidden rounded-xl border border-sand-200 dark:border-white/10 bg-black">
            <img
              src={`data:image/png;base64,${cutout.data.image_base64}`}
              alt={`False-colour SPHEREx tile at ${wl.toFixed(2)} microns centred on ${pos.targetName}`}
              className="w-full aspect-[4/3] object-cover [image-rendering:auto]"
            />
            <figcaption className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-black/70 backdrop-blur text-[10.5px] text-slate-200">
              <span>
                Band {band.band} · R≈{band.R} · {activeEpoch}
              </span>
              <span className="flex items-center gap-1.5">
                faint
                <span className="w-16 h-1.5 rounded-full bg-gradient-to-r from-[#0b1630] via-ocean-400 to-amber-300" />
                bright
              </span>
            </figcaption>
          </figure>
        )}
        <p className="mt-2 text-[11.5px] text-slate-500 dark:text-slate-400 leading-snug">
          Change the channel in the bottom bar to see how the field looks at other wavelengths. Cool sources brighten toward 5 µm.
        </p>
      </Card>

      <FeaturedTargets />
    </>
  );
}
