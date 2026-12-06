import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import useStore from '../store/useStore';
import { angularSeparation } from '../lib/astro';
import { Card, Skeleton } from './ui';
import { Star } from 'lucide-react';

export default function FeaturedTargets() {
  const setPosition = useStore((s) => s.setPosition);
  const ra = useStore((s) => s.ra);
  const dec = useStore((s) => s.dec);

  const { data, isLoading } = useQuery({ queryKey: ['featured'], queryFn: api.featured, staleTime: Infinity });
  const targets = data?.targets || [];

  return (
    <Card title="Curated targets" icon={Star} actions={<span className="text-[11px] text-slate-400">{targets.length || ''}</span>}>
      <p className="text-xs text-slate-500 dark:text-slate-400 mb-3 leading-relaxed">
        Hand-picked fields that show off moving objects, ices and cold worlds. Pick one to slew there.
      </p>
      {isLoading ? (
        <Skeleton className="h-48" />
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2">
          {targets.map((t) => {
            const here = angularSeparation(ra, dec, t.ra, t.dec) < 0.02;
            return (
              <li key={t.name}>
                <button
                  type="button"
                  onClick={() => setPosition(t.ra, t.dec, t.name)}
                  aria-current={here ? 'location' : undefined}
                  title={t.why_interesting}
                  className={`w-full h-full text-left p-2.5 rounded-xl border transition-colors ${
                    here
                      ? 'border-ocean-500/60 bg-ocean-500/10'
                      : 'border-sand-200 dark:border-white/[0.06] bg-sand-100/60 dark:bg-space-950/50 hover:border-ocean-400/50'
                  }`}
                >
                  <div className="text-[12.5px] font-semibold text-slate-900 dark:text-white leading-tight">{t.name}</div>
                  <div className="mt-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">{t.category}</div>
                  <p className="mt-1 text-[11.5px] leading-snug text-slate-600 dark:text-slate-400 line-clamp-2">{t.description}</p>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
