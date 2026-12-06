import React from 'react';
import useStore from '../store/useStore';
import Tooltip from './Tooltip';
import { CHANNEL_PRESETS, CHANNEL_COUNT, channelToBand, channelToWavelength } from '../lib/spherex';
import { ArrowLeftRight, Clock } from 'lucide-react';

const shortEpoch = (ep) => ep.replace(/^20(\d\d)-W/, "'$1 W");

export default function EpochScrubber() {
  const epochs = useStore((s) => s.epochs);
  const activeEpoch = useStore((s) => s.activeEpoch);
  const setActiveEpoch = useStore((s) => s.setActiveEpoch);
  const compareEpoch = useStore((s) => s.compareEpoch);
  const setCompareEpoch = useStore((s) => s.setCompareEpoch);
  const activeChannel = useStore((s) => s.activeChannel);
  const setActiveChannel = useStore((s) => s.setActiveChannel);

  const band = channelToBand(activeChannel);

  const onTimelineKey = (e) => {
    const i = epochs.indexOf(activeEpoch);
    let next = null;
    if (e.key === 'ArrowRight') next = Math.min(epochs.length - 1, i + 1);
    else if (e.key === 'ArrowLeft') next = Math.max(0, i - 1);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = epochs.length - 1;
    if (next !== null) {
      e.preventDefault();
      e.stopPropagation(); // don't also pan the sky
      setActiveEpoch(epochs[next]);
    }
  };

  const swap = () => {
    setActiveEpoch(compareEpoch);
    setCompareEpoch(activeEpoch);
  };

  return (
    <footer
      data-tour="epoch-scrubber"
      className="relative z-20 flex items-center gap-x-4 gap-y-2 px-3 py-2 bg-sand-50/95 dark:bg-space-950/90 border-t border-sand-300 dark:border-white/10 backdrop-blur-xl select-none scroll-x lg:overflow-visible"
      aria-label="Survey epoch and spectral channel"
    >
      {/* Epochs */}
      <div data-tour="epoch-timeline" className="flex items-center gap-2 shrink-0">
        <Tooltip content="SPHEREx maps the whole sky every six months. Compare two passes to find anything that moved." tag="SURVEY CADENCE">
          <span className="hidden xl:inline-flex items-center gap-1.5 eyebrow">
            <Clock className="w-3.5 h-3.5" /> Epoch
          </span>
        </Tooltip>

        <div className="seg" role="radiogroup" aria-label="Active epoch (A)" onKeyDown={onTimelineKey}>
          {epochs.map((ep) => {
            const isA = ep === activeEpoch;
            const isB = ep === compareEpoch;
            return (
              <button
                key={ep}
                type="button"
                role="radio"
                aria-checked={isA}
                aria-selected={isA}
                tabIndex={isA ? 0 : -1}
                onClick={() => setActiveEpoch(ep)}
                className="seg-btn relative font-mono !px-2"
                title={`${ep}${isB ? ' (comparison epoch B)' : ''}`}
              >
                {shortEpoch(ep)}
                {isA && <span className="text-[9px] font-sans font-bold opacity-70">A</span>}
                {isB && !isA && <span className="absolute -top-1 -right-0.5 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-sand-50 dark:ring-space-950" aria-hidden="true" />}
              </button>
            );
          })}
        </div>

        <Tooltip content="Swap epochs A and B" tag="SWAP">
          <button type="button" onClick={swap} className="icon-btn" aria-label="Swap epochs A and B">
            <ArrowLeftRight className="w-3.5 h-3.5" />
          </button>
        </Tooltip>

        <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-semibold text-amber-600 dark:text-amber-400">B</span>
          <select
            value={compareEpoch}
            onChange={(e) => setCompareEpoch(e.target.value)}
            className="font-mono text-xs rounded-lg px-1.5 py-1 bg-white dark:bg-space-900 border border-amber-500/40 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            aria-label="Comparison epoch (B)"
          >
            {epochs.map((ep) => (
              <option key={ep} value={ep}>
                {ep}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="hidden md:block w-px h-6 bg-sand-300 dark:bg-white/10 shrink-0" />

      {/* Channel */}
      <div data-tour="spectral-bands" className="flex items-center gap-2 ml-auto shrink-0">
        <span className="eyebrow hidden xl:inline">Channel</span>
        <div className="hidden lg:flex items-center gap-2">
          <input
            type="range"
            min="0"
            max={CHANNEL_COUNT - 1}
            value={activeChannel}
            onChange={(e) => setActiveChannel(e.target.value)}
            className="w-28 xl:w-36 cursor-pointer"
            aria-label="SPHEREx channel"
            aria-valuetext={`Channel ${activeChannel}, ${channelToWavelength(activeChannel).toFixed(2)} microns`}
          />
          <span className="font-mono text-xs text-slate-700 dark:text-slate-200 whitespace-nowrap min-w-[150px]">
            CH {String(activeChannel).padStart(3, ' ')} · {channelToWavelength(activeChannel).toFixed(2)} µm
            <span className="text-slate-400"> · B{band.band}</span>
          </span>
        </div>
        <div className="flex items-center gap-1">
          {CHANNEL_PRESETS.map((p) => (
            <Tooltip key={p.ch} content={p.desc} tag={`CH ${p.ch} · ${p.label}`} position="top-left">
              <button type="button" onClick={() => setActiveChannel(p.ch)} aria-pressed={activeChannel === p.ch} className="chip font-mono whitespace-nowrap">
                {p.wavelength.toFixed(2)}
              </button>
            </Tooltip>
          ))}
        </div>
      </div>
    </footer>
  );
}
