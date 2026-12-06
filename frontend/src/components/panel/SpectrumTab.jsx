import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import useStore from '../../store/useStore';
import SpectrumPlot from '../SpectrumPlot';
import { Card, SourceBadge, Skeleton, ErrorNote } from '../ui';
import { Sparkles } from 'lucide-react';

export default function SpectrumTab({ pos }) {
  const activeEpoch = useStore((s) => s.activeEpoch);
  const compareEpoch = useStore((s) => s.compareEpoch);
  const activeChannel = useStore((s) => s.activeChannel);
  const setActiveChannel = useStore((s) => s.setActiveChannel);

  const key = [pos.targetName, pos.ra.toFixed(4), pos.dec.toFixed(4)];
  const a = useQuery({
    queryKey: ['spectra', ...key, activeEpoch],
    queryFn: () => api.spectra(pos.ra, pos.dec, activeEpoch, pos.targetName),
  });
  const b = useQuery({
    queryKey: ['spectra', ...key, compareEpoch],
    queryFn: () => api.spectra(pos.ra, pos.dec, compareEpoch, pos.targetName),
    enabled: compareEpoch !== activeEpoch,
  });

  const d = a.data;

  return (
    <Card title="102-channel spectrum" icon={Sparkles} actions={<SourceBadge source={d?._source} />}>
      {d && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          {d.spectral_classification && <span className="badge-ocean">{d.spectral_classification}</span>}
          {Number.isFinite(d.effective_temp_k) && (
            <span className="badge-muted font-mono">
              T<sub className="text-[8px]">eff</sub> ≈ {Math.round(d.effective_temp_k).toLocaleString()} K
            </span>
          )}
          {d.source_model && <span className="text-[11px] text-slate-500 dark:text-slate-400">{d.source_model}</span>}
        </div>
      )}

      {a.isError ? (
        <ErrorNote error={a.error} onRetry={a.refetch} />
      ) : a.isLoading || !d ? (
        <Skeleton className="h-56" />
      ) : (
        <SpectrumPlot
          data={d.spectrum}
          compareData={compareEpoch !== activeEpoch ? b.data?.spectrum : null}
          epochA={activeEpoch}
          epochB={compareEpoch}
          targetName={pos.targetName}
          activeChannel={activeChannel}
          onSelectChannel={setActiveChannel}
          unit={d.unit}
        />
      )}
    </Card>
  );
}
