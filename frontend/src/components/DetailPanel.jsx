import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import useStore from '../store/useStore';
import HuntMode from './HuntMode';
import NasaDashboard from './NasaDashboard';
import ObservabilityWidget from './ObservabilityWidget';
import OverviewTab from './panel/OverviewTab';
import MoversTab from './panel/MoversTab';
import CatalogTab from './panel/CatalogTab';
import Tooltip from './Tooltip';
import { Skeleton } from './ui';

// Recharts is the heaviest dependency; load it only when the spectrum is opened.
const SpectrumTab = lazy(() => import('./panel/SpectrumTab'));
import { formatDec, formatRA } from '../lib/astro';
import { shareUrl } from '../lib/urlState';
import { Copy, Link2, Info, Sparkles, Target, Globe2, Rocket } from 'lucide-react';

const TABS = [
  { id: 'overview', label: 'Overview', icon: Info, desc: 'What this object is, a SPHEREx image tile and curated targets.' },
  { id: 'spectrum', label: 'Spectrum', icon: Sparkles, desc: '102-channel spectrum from 0.75 to 5.0 µm with ice and molecular markers.' },
  { id: 'diff', label: 'Movers', icon: Target, desc: 'Subtract two epochs to reveal sources that moved: asteroids, brown dwarfs, Planet X candidates.' },
  { id: 'catalogs', label: 'Catalogs', icon: Globe2, desc: 'Cross-match with SIMBAD, the NASA Exoplanet Archive and near-Earth objects.' },
  { id: 'nasa', label: 'NASA', icon: Rocket, desc: 'Astronomy Picture of the Day, asteroid close approaches and space weather.' },
];

/** Debounce coordinates while the sky is being dragged, but react instantly to new targets. */
function useSettledPosition(ra, dec, targetName) {
  const [settled, setSettled] = useState({ ra, dec, targetName });
  const prevName = useRef(targetName);
  useEffect(() => {
    if (prevName.current !== targetName) {
      prevName.current = targetName;
      setSettled({ ra, dec, targetName });
      return undefined;
    }
    const t = setTimeout(() => setSettled({ ra, dec, targetName }), 300);
    return () => clearTimeout(t);
  }, [ra, dec, targetName]);
  return settled;
}

export default function DetailPanel() {
  const ra = useStore((s) => s.ra);
  const dec = useStore((s) => s.dec);
  const fov = useStore((s) => s.fov);
  const targetName = useStore((s) => s.targetName);
  const mode = useStore((s) => s.mode);
  const showObservability = useStore((s) => s.showObservability);
  const notify = useStore((s) => s.notify);

  const [activeTab, setActiveTab] = useState('overview');
  const tabRefs = useRef({});
  const pos = useSettledPosition(ra, dec, targetName);
  const hasPos = Number.isFinite(pos.ra) && Number.isFinite(pos.dec);

  // Entering Inspect mode from the header opens the analysis tabs.
  useEffect(() => {
    if (mode === 'investigate') setActiveTab((t) => (t === 'overview' ? 'spectrum' : t));
  }, [mode]);

  const enrichQuery = useQuery({
    queryKey: ['enrich', pos.ra.toFixed(4), pos.dec.toFixed(4)],
    queryFn: () => api.enrich(pos.ra, pos.dec),
    enabled: hasPos,
  });

  const objectType = useMemo(() => enrichQuery.data?.object_type, [enrichQuery.data]);

  const copy = async (text, what) => {
    try {
      await navigator.clipboard.writeText(text);
      notify(`${what} copied to clipboard.`, 'success');
    } catch {
      notify('Clipboard is not available in this browser.', 'warn');
    }
  };

  const onTabKey = (e) => {
    const i = TABS.findIndex((t) => t.id === activeTab);
    let next = null;
    if (e.key === 'ArrowRight') next = (i + 1) % TABS.length;
    if (e.key === 'ArrowLeft') next = (i - 1 + TABS.length) % TABS.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = TABS.length - 1;
    if (next !== null) {
      e.preventDefault();
      e.stopPropagation();
      setActiveTab(TABS[next].id);
      tabRefs.current[TABS[next].id]?.focus();
    }
  };

  return (
    <div data-tour="detail-panel" className="flex flex-col h-full w-full min-h-0 bg-sand-50/95 dark:bg-space-950/80 backdrop-blur-xl lg:border-l border-sand-300 dark:border-white/10">
      {/* Target header */}
      <div className="shrink-0 px-4 pt-3.5 pb-3 border-b border-sand-200 dark:border-white/[0.07]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="eyebrow mb-0.5 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-ocean-500" />
              {mode === 'hunt' ? 'Hunting near' : 'Centred on'}
            </div>
            <h2 className="font-display font-bold text-lg leading-tight text-slate-900 dark:text-white truncate" title={targetName}>
              {targetName}
            </h2>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <Tooltip content="Copy J2000 coordinates" tag="COPY" position="bottom-left">
              <button type="button" className="icon-btn" aria-label="Copy coordinates" onClick={() => copy(`${ra.toFixed(5)} ${dec >= 0 ? '+' : ''}${dec.toFixed(5)}`, 'Coordinates')}>
                <Copy className="w-4 h-4" />
              </button>
            </Tooltip>
            <Tooltip content="Copy a link that reopens this exact field" tag="SHARE" position="bottom-left">
              <button type="button" className="icon-btn" aria-label="Copy share link" onClick={() => copy(shareUrl({ ra, dec, fov, targetName }), 'Link')}>
                <Link2 className="w-4 h-4" />
              </button>
            </Tooltip>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11.5px] text-slate-600 dark:text-slate-300">
          <span title={`RA ${ra.toFixed(5)}°`}>
            <span className="text-slate-400">α</span> {formatRA(ra)}
          </span>
          <span title={`Dec ${dec.toFixed(5)}°`}>
            <span className="text-slate-400">δ</span> {formatDec(dec)}
          </span>
          {objectType && <span className="badge-ocean font-sans !text-[10.5px]">{objectType}</span>}
        </div>
      </div>

      {mode === 'hunt' ? (
        <div className="flex-1 min-h-0 overflow-y-auto">
          <HuntMode />
        </div>
      ) : (
        <>
          <div className="shrink-0 px-3 pt-3">
            <div data-tour="detail-tabs" role="tablist" aria-label="Target data" className="seg w-full" onKeyDown={onTabKey}>
              {TABS.map(({ id, label, icon: Icon, desc }) => (
                <button
                  key={id}
                  ref={(el) => (tabRefs.current[id] = el)}
                  id={`tab-${id}`}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === id}
                  aria-controls={`tabpanel-${id}`}
                  tabIndex={activeTab === id ? 0 : -1}
                  title={desc}
                  onClick={() => setActiveTab(id)}
                  className="seg-btn flex-1 !px-1.5"
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div
            id={`tabpanel-${activeTab}`}
            role="tabpanel"
            aria-labelledby={`tab-${activeTab}`}
            className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3"
          >
            {showObservability && <ObservabilityWidget />}
            {activeTab === 'overview' && <OverviewTab pos={pos} enrich={enrichQuery} />}
            {activeTab === 'spectrum' && (
              <Suspense fallback={<Skeleton className="h-72" />}>
                <SpectrumTab pos={pos} />
              </Suspense>
            )}
            {activeTab === 'diff' && <MoversTab pos={pos} />}
            {activeTab === 'catalogs' && <CatalogTab enrich={enrichQuery} />}
            {activeTab === 'nasa' && <NasaDashboard />}
          </div>
        </>
      )}

      <div className="shrink-0 px-4 py-2 border-t border-sand-200 dark:border-white/[0.07] text-center">
        <span className="text-[10.5px] text-slate-500 dark:text-slate-500">
          SPHEREx data: NASA/IPAC IRSA ·{' '}
          <a className="underline decoration-dotted hover:text-ocean-600" href="https://doi.org/10.26131/IRSA629" target="_blank" rel="noopener noreferrer">
            DOI 10.26131/IRSA629
          </a>
        </span>
      </div>
    </div>
  );
}
