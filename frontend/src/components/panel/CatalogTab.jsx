import React from 'react';
import { Card, EmptyState, SourceBadge, Skeleton, ErrorNote } from '../ui';
import { Globe2, Orbit, ShieldAlert, ExternalLink } from 'lucide-react';

const simbadUrl = (name) => `https://simbad.cds.unistra.fr/simbad/sim-id?Ident=${encodeURIComponent(name)}`;

export default function CatalogTab({ enrich }) {
  const d = enrich.data;

  if (enrich.isError) return <ErrorNote error={enrich.error} onRetry={enrich.refetch} />;
  if (enrich.isLoading || !d) {
    return (
      <>
        <Skeleton className="h-28" />
        <Skeleton className="h-40" />
      </>
    );
  }

  const exoplanets = d.exoplanets || [];
  const neos = d.nearby_neos || [];

  return (
    <>
      <Card title="SIMBAD identification" icon={Globe2} actions={<SourceBadge source={d._source} />}>
        {d.simbad_name ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[14px] font-semibold text-slate-900 dark:text-white">{d.simbad_name}</span>
              <a href={simbadUrl(d.simbad_name)} target="_blank" rel="noopener noreferrer" className="btn-ghost !px-2 !py-1">
                SIMBAD <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
              {d.object_type && (
                <>
                  <dt className="text-slate-500">Type</dt>
                  <dd className="text-slate-800 dark:text-slate-200">{d.object_type}</dd>
                </>
              )}
              {d.spectral_type && (
                <>
                  <dt className="text-slate-500">Spectral type</dt>
                  <dd className="font-mono text-slate-800 dark:text-slate-200">{d.spectral_type}</dd>
                </>
              )}
              {Number.isFinite(d.magnitude_v) && (
                <>
                  <dt className="text-slate-500">V magnitude</dt>
                  <dd className="font-mono text-slate-800 dark:text-slate-200">{d.magnitude_v}</dd>
                </>
              )}
              {Number.isFinite(d.distance_pc) && (
                <>
                  <dt className="text-slate-500">Distance</dt>
                  <dd className="font-mono text-slate-800 dark:text-slate-200">
                    {d.distance_pc} pc ({(d.distance_pc * 3.2616).toFixed(2)} ly)
                  </dd>
                </>
              )}
              {Number.isFinite(d.separation_arcsec) && (
                <>
                  <dt className="text-slate-500">Offset</dt>
                  <dd className="font-mono text-slate-800 dark:text-slate-200">{d.separation_arcsec}″</dd>
                </>
              )}
            </dl>
          </div>
        ) : (
          <EmptyState>No catalogued object near the centre of the field.</EmptyState>
        )}
      </Card>

      <Card title="Confirmed exoplanets" icon={Orbit}>
        {exoplanets.length === 0 ? (
          <EmptyState>No confirmed planets around a star at this position.</EmptyState>
        ) : (
          <div className="overflow-x-auto -mx-1">
            <table className="w-full text-xs">
              <thead className="text-slate-500 dark:text-slate-400">
                <tr>
                  <th scope="col" className="text-left font-semibold px-1 pb-1.5">Planet</th>
                  <th scope="col" className="text-right font-semibold px-1 pb-1.5">Period</th>
                  <th scope="col" className="text-right font-semibold px-1 pb-1.5">Size</th>
                  <th scope="col" className="text-right font-semibold px-1 pb-1.5">Found</th>
                </tr>
              </thead>
              <tbody className="font-mono text-slate-800 dark:text-slate-200">
                {exoplanets.map((p) => (
                  <tr key={p.name} className="border-t border-sand-200 dark:border-white/[0.06]">
                    <td className="px-1 py-1.5 font-sans font-medium">{p.name}</td>
                    <td className="px-1 py-1.5 text-right">{Number.isFinite(p.orbital_period_days) ? `${p.orbital_period_days.toFixed(2)} d` : '—'}</td>
                    <td className="px-1 py-1.5 text-right">
                      {Number.isFinite(p.radius_earth) ? `${p.radius_earth} R⊕` : Number.isFinite(p.mass_earth) ? `≥${p.mass_earth} M⊕` : '—'}
                    </td>
                    <td className="px-1 py-1.5 text-right">{p.discovery_year ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
          Source: NASA Exoplanet Archive. Masses from radial velocity are minimum values (m sin i).
        </p>
      </Card>

      <Card title="Near-Earth asteroids" icon={ShieldAlert} actions={d.neos_are_sample && <span className="badge-muted">Sample</span>}>
        {neos.length === 0 ? (
          <EmptyState>No close approaches listed.</EmptyState>
        ) : (
          <ul className="space-y-1.5">
            {neos.slice(0, 4).map((n) => (
              <li key={n.name} className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5 min-w-0">
                  {n.is_hazardous && <span className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" title="Potentially hazardous" />}
                  <span className="truncate text-slate-800 dark:text-slate-200">{n.name}</span>
                </span>
                <span className="font-mono text-slate-500 shrink-0">{n.close_approach_date}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
          {d.neos_are_sample
            ? 'Offline sample of well-known near-Earth asteroids. Connect the backend for this week’s NASA NeoWs feed.'
            : 'From NASA NeoWs. Near-Earth asteroids move across the whole sky, so this list is not tied to the field.'}
        </p>
      </Card>
    </>
  );
}
