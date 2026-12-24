import React, { useEffect, useRef, useState } from 'react';
import useStore from '../store/useStore';
import SearchBar from './SearchBar';
import Tooltip from './Tooltip';
import { getDataMode, subscribeDataMode } from '../api/client';
import {
  Sun,
  Moon,
  CloudSun,
  Compass,
  Telescope,
  Crosshair,
  Target,
  Rocket,
  Presentation,
  Keyboard,
  GraduationCap,
  MoreHorizontal,
  Orbit,
} from 'lucide-react';

const MODES = [
  { id: 'explore', label: 'Explore', icon: Compass, tip: 'Browse the sky and curated targets.', tag: 'EXPLORE' },
  { id: 'investigate', label: 'Inspect', icon: Crosshair, tip: 'Spectrum, epoch differencing and catalog cross-matches for the centred target.', tag: 'INSPECT' },
  { id: 'hunt', label: 'Hunt', icon: Target, tip: 'Citizen-science console: log moving candidates and export observation reports.', tag: 'HUNT' },
];

function DataModePill() {
  const [mode, setMode] = useState(getDataMode());
  useEffect(() => subscribeDataMode(setMode), []);

  const live = mode === 'live';
  const label = live ? 'Live API' : mode === 'model' ? 'Offline models' : 'Connecting';
  const tip = live
    ? 'Connected to the PhotonX backend: NASA, IRSA, SIMBAD and weather services are queried live (with modelled fallbacks).'
    : 'No backend on this host, so spectra, cutouts and differences come from in-browser physical models. Run the FastAPI backend for live NASA services.';

  return (
    <Tooltip position="bottom" content={tip} tag="DATA SOURCE">
      <span className={live ? 'badge-ocean' : 'badge-amber'}>
        <span className={`w-1.5 h-1.5 rounded-full ${live ? 'bg-emerald-500' : 'bg-amber-500'} ${mode === 'unknown' ? 'animate-pulse' : ''}`} />
        {label}
      </span>
    </Tooltip>
  );
}

function OverflowMenu({ items }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative md:hidden" ref={ref}>
      <button type="button" className="icon-btn" aria-label="More options" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((v) => !v)}>
        <MoreHorizontal className="w-4 h-4" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full mt-2 w-56 p-1.5 rounded-xl surface-raised animate-slide-up z-50">
          {items.map(({ label, icon: Icon, onClick, href }) =>
            href ? (
              <a key={label} role="menuitem" href={href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/[0.06]" onClick={() => setOpen(false)}>
                <Icon className="w-4 h-4 text-slate-500" />
                {label}
              </a>
            ) : (
              <button key={label} type="button" role="menuitem" className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-left text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/[0.06]" onClick={() => { setOpen(false); onClick(); }}>
                <Icon className="w-4 h-4 text-slate-500" />
                {label}
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}

export default function Header() {
  const mode = useStore((s) => s.mode);
  const setMode = useStore((s) => s.setMode);
  const showObservability = useStore((s) => s.showObservability);
  const toggleObservability = useStore((s) => s.toggleObservability);
  const theme = useStore((s) => s.theme);
  const toggleTheme = useStore((s) => s.toggleTheme);
  const openTour = useStore((s) => s.openTour);
  const openTutorial = useStore((s) => s.openTutorial);
  const setShortcutsOpen = useStore((s) => s.setShortcutsOpen);

  const utilities = [
    { label: 'Guided space tour', icon: Rocket, onClick: openTour, tip: 'A guided trip to moving stars, cold brown dwarfs and exoplanet systems.', tag: 'TOUR' },
    { label: 'Observing conditions', icon: CloudSun, onClick: toggleObservability, tip: 'Altitude, airmass, Moon and weather for the centred target from your site.', tag: 'CONDITIONS', pressed: showObservability, dataTour: 'observability-btn' },
    { label: 'Tutorial', icon: GraduationCap, onClick: openTutorial, tip: 'Step-by-step walkthrough of every panel and control.', tag: 'TUTORIAL', dataTour: 'tutorial-btn' },
    { label: 'Keyboard shortcuts', icon: Keyboard, onClick: () => setShortcutsOpen(true), tip: 'All keyboard commands.', tag: 'SHORTCUTS', shortcut: '?' },
  ];

  return (
    <header className="relative z-30 flex items-center gap-2 sm:gap-3 px-3 py-2 bg-sand-50/95 dark:bg-space-950/90 border-b border-sand-300 dark:border-white/10 backdrop-blur-2xl select-none">
      {/* Brand */}
      <div data-tour="brand-logo" className="flex items-center gap-2.5 shrink-0">
        <a href="./" className="flex items-center gap-2" aria-label="PhotonX home">
          <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-ocean-500/15 border border-ocean-500/30 text-ocean-600 dark:text-ocean-300">
            <Telescope className="w-4 h-4" />
          </span>
          <span className="hidden sm:flex items-baseline font-display font-extrabold text-[17px] tracking-[0.12em] text-slate-900 dark:text-white">
            PHOTON<span className="text-amber-500 dark:text-amber-400 tracking-normal">X</span>
          </span>
        </a>
        <div className="hidden xl:flex items-center gap-2 pl-2.5 border-l border-sand-300 dark:border-white/10">
          <Tooltip position="bottom" content="SPHEREx: Spectro-Photometer for the History of the Universe, Epoch of Reionization and Ices Explorer. Quick Release 2 data, DOI 10.26131/IRSA629." tag="MISSION">
            <span className="badge-muted font-mono">SPHEREx QR2</span>
          </Tooltip>
          <DataModePill />
        </div>
      </div>

      {/* Search */}
      <div data-tour="search-bar" className="flex-1 min-w-0 max-w-lg mx-auto">
        <SearchBar />
      </div>

      {/* Modes (desktop and tablet; phones use the bottom bar) */}
      <div data-tour="mode-selector" className="seg hidden lg:flex shrink-0" role="group" aria-label="Workspace mode">
        {MODES.map(({ id, label, icon: Icon, tip, tag }) => (
          <Tooltip key={id} position="bottom" content={tip} tag={tag}>
            <button type="button" onClick={() => setMode(id)} aria-pressed={mode === id} className={`seg-btn ${id === 'hunt' ? 'seg-btn-amber' : ''}`}>
              <Icon className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">{label}</span>
            </button>
          </Tooltip>
        ))}
      </div>

      {/* How SPHEREx works: the scroll-through explainer */}
      <Tooltip position="bottom" content="A scroll-through drawing of how SPHEREx maps the sky." tag="HOW IT WORKS">
        <a href="story.html" className="btn-outline hidden md:inline-flex shrink-0">
          <Orbit className="w-3.5 h-3.5 text-ocean-600 dark:text-ocean-300" />
          <span className="hidden 2xl:inline">How it works</span>
        </a>
      </Tooltip>

      {/* Slides */}
      <Tooltip position="bottom" content="Open the 7-slide project presentation (PowerPoint download inside)." tag="PRESENTATION" shortcut="P">
        <a data-tour="slides-btn" href="presentation.html" target="_blank" rel="noopener noreferrer" className="btn-outline hidden md:inline-flex shrink-0">
          <Presentation className="w-3.5 h-3.5 text-amber-500" />
          <span className="hidden 2xl:inline">Slides</span>
        </a>
      </Tooltip>

      {/* Utilities */}
      <div className="flex items-center gap-0.5 shrink-0">
        <div className="hidden md:flex items-center gap-0.5 p-0.5 rounded-xl border border-sand-300 dark:border-white/10 bg-white/70 dark:bg-space-900/70">
          {utilities.map(({ label, icon: Icon, onClick, tip, tag, shortcut, pressed, dataTour }) => (
            <Tooltip key={label} position="bottom-left" content={tip} tag={tag} shortcut={shortcut}>
              <button type="button" data-tour={dataTour} onClick={onClick} className="icon-btn" aria-label={label} aria-pressed={pressed === undefined ? undefined : pressed}>
                <Icon className="w-4 h-4" />
              </button>
            </Tooltip>
          ))}
        </div>

        <Tooltip position="bottom-left" content={theme === 'dark' ? 'Switch to the light sand theme' : 'Switch to the dark night theme'} tag="THEME" shortcut="T">
          <button type="button" onClick={toggleTheme} className="icon-btn" aria-label="Toggle colour theme">
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-ocean-700" />}
          </button>
        </Tooltip>

        <OverflowMenu items={[...utilities, { label: 'How SPHEREx works', icon: Orbit, href: 'story.html' }, { label: 'Presentation slides', icon: Presentation, href: 'presentation.html' }]} />
      </div>
    </header>
  );
}
