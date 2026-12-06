import React, { useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { api } from '../../api/client';
import useStore from '../../store/useStore';
import { channelToWavelength } from '../../lib/spherex';
import { Card, EmptyState, SourceBadge, Skeleton, ErrorNote } from '../ui';
import { ArrowLeftRight, Crosshair, Flag, Pause, Play, Target } from 'lucide-react';

const sigmaTone = (s) => (s >= 6 ? 'badge-amber' : s >= 4 ? 'badge-ocean' : 'badge-muted');

export default function MoversTab({ pos }) {
  const activeEpoch = useStore((s) => s.activeEpoch);
  const compareEpoch = useStore((s) => s.compareEpoch);
  const setActiveEpoch = useStore((s) => s.setActiveEpoch);
  const setCompareEpoch = useStore((s) => s.setCompareEpoch);
  const activeChannel = useStore((s) => s.activeChannel);
  const isBlinking = useStore((s) => s.isBlinking);
  const setIsBlinking = useStore((s) => s.setIsBlinking);
  const setPosition = useStore((s) => s.setPosition);
  const flagCandidate = useStore((s) => s.flagCandidate);
  const [threshold, setThreshold] = useState(3);

  const diff = useQuery({
    queryKey: ['diff', pos.ra.toFixed(4), pos.dec.toFixed(4), activeEpoch, compareEpoch, activeChannel, threshold],
    queryFn: () => api.diff(pos.ra, pos.dec, activeEpoch, compareEpoch, activeChannel, threshold),
    placeholderData: keepPreviousData,
  });

  const d = diff.data;
  const candidates = d?.candidates || [];
  const same = activeEpoch === compareEpoch;

  return (
    <Card
      title="Epoch differencing"
      icon={Target}
      actions={
        <>
          <SourceBadge source={d?._source} />
          <button type="button" onClick={() => setIsBlinking(!isBlinking)} aria-pressed={isBlinking} className={isBlinking ? 'btn-amber !py-1' : 'btn-outline !py-1'}>
            {isBlinking ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            Blink
          </button>
        </>
      }
    >
      <p className="text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-300">
        Subtracting epoch A from epoch B cancels everything that stayed put. What remains is a pair of residuals for each source that moved: dark where it was, bright where it went.
      </p>

      {/* Controls */}
      <div className="mt-3 inset p-3 space-y-3">
        <div className="flex items-center justify-between gap-2 font-mono text-xs">
          <span className="text-slate-500 dark:text-slate-400 font-sans font-semibold">Baseline</span>
          <span className="flex items-center gap-2">
            <span className="text-ocean-700 dark:text-ocean-300">A {activeEpoch}</span>
            <button
              type="button"
              className="icon-btn !p-1"
              aria-label="Swap epochs"
              title="Swap epochs"
              onClick={() => {
                setActiveEpoch(compareEpoch);
                setCompareEpoch(activeEpoch);
              }}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
            </button>
            <span className="text-amber-700 dark:text-amber-300">B {compareEpoch}</span>
            {d && <span className="text-slate-400">· {d.baseline_months ?? 0} mo</span>}
          </span>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="diff-threshold" className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Detection threshold
            </label>
            <span className="font-mono text-xs font-bold text-amber-700 dark:text-amber-300">{threshold.toFixed(1)}σ</span>
          </div>
          <input id="diff-threshold" type="range" min="1.5" max="8" step="0.5" value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} className="w-full cursor-pointer" />
          <div className="flex justify-between text-[10.5px] text-slate-400">
            <span>more candidates</span>
            <span>fewer false alarms</span>
          </div>
        </div>

        <div className="text-[11.5px] text-slate-500 dark:text-slate-400">
          Channel {activeChannel} · {channelToWavelength(activeChannel).toFixed(2)} µm (change it in the bottom bar)
        </div>

        {same && (
          <div className="px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-900 dark:text-amber-100">
            Epochs A and B are the same, so the difference is empty. Pick another epoch for B.
          </div>
        )}
      </div>

      {/* Difference image */}
      <div className="mt-3">
        {diff.isError ? (
          <ErrorNote error={diff.error} onRetry={diff.refetch} />
        ) : !d ? (
          <Skeleton className="w-full aspect-square" />
        ) : (
          <figure className={`relative rounded-xl overflow-hidden border border-sand-200 dark:border-white/10 bg-black transition-opacity ${diff.isFetching ? 'opacity-70' : ''}`}>
            <img src={`data:image/png;base64,${d.diff_image_base64}`} alt={`Difference image ${compareEpoch} minus ${activeEpoch}`} className="w-full aspect-square object-contain" />
          </figure>
        )}
      </div>

      {/* Candidates */}
      {d && (
        <div className="mt-4">
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-[13px] font-semibold text-slate-900 dark:text-white">
              Candidates <span className="text-slate-400 font-normal">({candidates.length})</span>
            </h4>
            <span className="text-[11px] text-slate-400">strongest first</span>
          </div>

          {candidates.length === 0 ? (
            <EmptyState>
              {same ? 'No baseline, no movers.' : `Nothing above ${threshold.toFixed(1)}σ here. Lower the threshold or try another channel.`}
            </EmptyState>
          ) : (
            <ul className="space-y-2">
              {candidates.map((c, i) => {
                const name = c.name || `Candidate ${i + 1}`;
                return (
                  <li key={c.id || i} className="inset p-2.5 flex items-center gap-3">
                    <span className="shrink-0 w-6 h-6 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-bold flex items-center justify-center">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">{name}</span>
                        {Number.isFinite(c.sigma) && <span className={sigmaTone(c.sigma)}>{c.sigma.toFixed(1)}σ</span>}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        Δ {c.shift_arcsec}″ · PA {c.shift_angle_deg ?? 0}° · {c.ra.toFixed(4)}, {c.dec >= 0 ? '+' : ''}{c.dec.toFixed(4)}
                      </div>
                      {c.classification && <div className="text-[11.5px] text-slate-600 dark:text-slate-300 truncate">{c.classification}</div>}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button type="button" className="icon-btn" title="Centre the sky on this candidate" aria-label={`Centre on ${name}`} onClick={() => setPosition(c.ra, c.dec, name)}>
                        <Crosshair className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn hover:!text-amber-600"
                        title="Add to your discovery log"
                        aria-label={`Flag ${name}`}
                        onClick={() =>
                          flagCandidate({
                            name,
                            ra: c.ra,
                            dec: c.dec,
                            epochA: activeEpoch,
                            epochB: compareEpoch,
                            shiftArcsec: c.shift_arcsec,
                            tag: c.classification || 'Automated mover detection',
                            notes: `Detected at ${c.sigma ?? '?'}σ in channel ${activeChannel} (${channelToWavelength(activeChannel).toFixed(2)} µm) over ${d.baseline_months} months.`,
                            confidence: c.sigma >= 6 ? 'High' : c.sigma >= 4 ? 'Medium' : 'Speculative',
                          })
                        }
                      >
                        <Flag className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}
