import React from 'react';
import useStore from '../store/useStore';
import { Telescope, LineChart, Target } from 'lucide-react';

/** Bottom navigation for narrow screens: the sky and the data panel take turns. */
export default function MobileViewSwitcher() {
  const mobileView = useStore((s) => s.mobileView);
  const setMobileView = useStore((s) => s.setMobileView);
  const mode = useStore((s) => s.mode);
  const setMode = useStore((s) => s.setMode);

  const items = [
    { id: 'sky', label: 'Sky', icon: Telescope, onClick: () => setMobileView('sky'), active: mobileView === 'sky' },
    {
      id: 'data',
      label: 'Data',
      icon: LineChart,
      onClick: () => {
        if (mode === 'hunt') setMode('investigate');
        setMobileView('data');
      },
      active: mobileView === 'data' && mode !== 'hunt',
    },
    {
      id: 'hunt',
      label: 'Hunt',
      icon: Target,
      onClick: () => {
        setMode('hunt');
        setMobileView('data');
      },
      active: mobileView === 'data' && mode === 'hunt',
    },
  ];

  return (
    <nav
      className="lg:hidden relative z-30 grid grid-cols-3 border-t border-sand-300 dark:border-white/10 bg-sand-50/95 dark:bg-space-950/95 backdrop-blur-xl pb-[env(safe-area-inset-bottom)]"
      aria-label="Switch view"
    >
      {items.map(({ id, label, icon: Icon, onClick, active }) => (
        <button
          key={id}
          type="button"
          onClick={onClick}
          aria-pressed={active}
          className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold transition-colors ${
            active ? 'text-ocean-600 dark:text-ocean-300' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Icon className="w-5 h-5" />
          {label}
        </button>
      ))}
    </nav>
  );
}
