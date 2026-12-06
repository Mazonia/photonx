import React, { useMemo, useState } from 'react';
import {
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  ReferenceLine,
  ReferenceArea,
} from 'recharts';
import useStore from '../store/useStore';
import { SPHEREX_BANDS } from '../lib/spherex';
import { downloadFile, slugify } from './ui';
import { Download, Table2 } from 'lucide-react';

// Diagnostic features SPHEREx resolves (microns).
const FEATURES = [
  { wl: 1.4, name: 'H₂O 1.4', desc: 'Water vapour / ice overtone band' },
  { wl: 1.66, name: 'CH₄ 1.66', desc: 'Methane overtone: deep in T and Y brown dwarfs and giant planets' },
  { wl: 2.3, name: 'CO 2.3', desc: 'CO first-overtone bandhead in cool stars' },
  { wl: 3.05, name: 'H₂O ice', desc: '3.05 µm water-ice stretch, the strongest interstellar ice feature' },
  { wl: 3.3, name: 'PAH / CH₄', desc: '3.3 µm aromatic C-H stretch (PAH) and methane fundamental' },
  { wl: 4.27, name: 'CO₂ ice', desc: 'CO₂ asymmetric stretch in ice mantles and planetary atmospheres' },
  { wl: 4.67, name: 'CO 4.67', desc: 'CO fundamental: ice in clouds, gas in brown dwarf atmospheres' },
];

function useChartTheme() {
  const theme = useStore((s) => s.theme);
  return theme === 'dark'
    ? { grid: 'rgba(255,255,255,0.06)', axis: '#94a3b8', a: '#4DAEA2', b: '#E2BD82', band: 'rgba(255,255,255,0.025)', marker: '#E2BD82', cursor: 'rgba(77,174,162,0.6)' }
    : { grid: 'rgba(15,23,42,0.08)', axis: '#64748b', a: '#20655E', b: '#B88746', band: 'rgba(110,86,62,0.05)', marker: '#B88746', cursor: 'rgba(32,101,94,0.6)' };
}

function ChartTooltip({ active, payload, label, epochA, epochB, unit }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  return (
    <div className="px-3 py-2 rounded-xl surface-raised text-xs font-mono">
      <div className="font-bold text-slate-900 dark:text-white mb-1">
        λ {Number(label).toFixed(3)} µm <span className="font-normal text-slate-500">· CH {row?.channel}</span>
      </div>
      <div className="text-ocean-700 dark:text-ocean-300">
        {epochA}: {row?.flux} {row?.fluxErr ? `± ${row.fluxErr}` : ''} {unit}
      </div>
      {row?.fluxB !== undefined && (
        <div className="text-amber-700 dark:text-amber-300">
          {epochB}: {row.fluxB} {unit}
        </div>
      )}
    </div>
  );
}

export default function SpectrumPlot({ data, compareData, epochA, epochB, targetName, activeChannel, onSelectChannel, unit = 'MJy/sr' }) {
  const [feature, setFeature] = useState(null);
  const [showTable, setShowTable] = useState(false);
  const c = useChartTheme();

  const chartData = useMemo(
    () =>
      (data || []).map((p, i) => {
        const err = Number.isFinite(p.flux_err) ? p.flux_err : 0;
        const row = {
          channel: p.channel ?? i,
          wavelength: Number(p.wavelength_um.toFixed(4)),
          flux: Number(p.flux.toFixed(4)),
          fluxErr: err ? Number(err.toFixed(4)) : null,
          errBand: [Number((p.flux - err).toFixed(4)), Number((p.flux + err).toFixed(4))],
        };
        if (compareData && compareData[i]) row.fluxB = Number(compareData[i].flux.toFixed(4));
        return row;
      }),
    [data, compareData]
  );

  if (!chartData.length) return null;

  const activeWl = chartData.find((r) => r.channel === activeChannel)?.wavelength;

  const exportCSV = () => {
    const header = ['channel', 'wavelength_um', `flux_${epochA}`, 'flux_err', ...(compareData ? [`flux_${epochB}`] : [])];
    const rows = chartData.map((r) => [r.channel, r.wavelength, r.flux, r.fluxErr ?? '', ...(compareData ? [r.fluxB ?? ''] : [])]);
    const csv = [`# PhotonX spectrum: ${targetName || 'target'} (${unit})`, header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    downloadFile(`photonx-spectrum-${slugify(targetName)}.csv`, csv, 'text/csv;charset=utf-8');
  };

  return (
    <div className="w-full">
      <div className="h-56 w-full -ml-2">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={chartData}
            margin={{ top: 14, right: 8, bottom: 4, left: 0 }}
            onClick={(e) => {
              const ch = e?.activePayload?.[0]?.payload?.channel;
              if (onSelectChannel && Number.isInteger(ch)) onSelectChannel(ch);
            }}
          >
            {/* Alternate shading marks the six detector bands. */}
            {SPHEREX_BANDS.map((b, i) =>
              i % 2 === 0 ? <ReferenceArea key={b.band} x1={b.min} x2={b.max} fill={c.band} strokeOpacity={0} ifOverflow="hidden" /> : null
            )}
            <CartesianGrid strokeDasharray="3 3" stroke={c.grid} vertical={false} />
            <XAxis
              dataKey="wavelength"
              type="number"
              scale="log"
              domain={[0.74, 5.05]}
              ticks={[0.75, 1, 1.5, 2, 3, 4, 5]}
              tick={{ fontSize: 10, fill: c.axis, fontFamily: '"JetBrains Mono", monospace' }}
              tickFormatter={(v) => `${v}`}
              stroke={c.grid}
              label={{ value: 'wavelength (µm)', position: 'insideBottomRight', offset: 0, fontSize: 10, fill: c.axis }}
              height={34}
            />
            <YAxis
              tick={{ fontSize: 10, fill: c.axis, fontFamily: '"JetBrains Mono", monospace' }}
              tickFormatter={(v) => (v >= 10 ? v.toFixed(0) : v.toFixed(1))}
              width={34}
              stroke={c.grid}
            />
            <RechartsTooltip content={<ChartTooltip epochA={epochA} epochB={epochB} unit={unit} />} cursor={{ stroke: c.cursor, strokeDasharray: '3 3' }} />

            {feature && (
              <ReferenceLine x={feature} stroke={c.marker} strokeWidth={1.5} strokeDasharray="4 3" label={{ value: `${feature} µm`, fill: c.marker, fontSize: 10, position: 'top' }} />
            )}
            {activeWl && <ReferenceLine x={activeWl} stroke={c.a} strokeOpacity={0.5} label={{ value: `CH ${activeChannel}`, fill: c.a, fontSize: 9, position: 'insideTopRight' }} />}

            <Area type="monotone" dataKey="errBand" stroke="none" fill={c.a} fillOpacity={0.15} isAnimationActive={false} activeDot={false} legendType="none" />
            <Line type="monotone" dataKey="flux" name={epochA} stroke={c.a} strokeWidth={1.8} dot={false} isAnimationActive={false} activeDot={{ r: 3.5 }} />
            {compareData && (
              <Line type="monotone" dataKey="fluxB" name={epochB} stroke={c.b} strokeWidth={1.4} strokeDasharray="4 3" dot={false} isAnimationActive={false} activeDot={{ r: 3 }} />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
        <span className="flex items-center gap-1.5 whitespace-nowrap font-mono">
          <span className="w-4 h-0.5 rounded" style={{ background: c.a }} /> {epochA}
        </span>
        {compareData && (
          <span className="flex items-center gap-1.5 whitespace-nowrap font-mono">
            <span className="w-4 border-t-2 border-dashed" style={{ borderColor: c.b }} /> {epochB}
          </span>
        )}
        <span className="text-slate-400">shading = detector bands · click to set channel</span>
      </div>

      <div className="mt-3">
        <div className="stat-label mb-1.5">Diagnostic features</div>
        <div className="flex flex-wrap gap-1.5">
          {FEATURES.map((f) => (
            <button key={f.name} type="button" title={f.desc} aria-pressed={feature === f.wl} onClick={() => setFeature(feature === f.wl ? null : f.wl)} className="chip">
              {f.name}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 pt-3 flex items-center justify-between border-t border-sand-200 dark:border-white/[0.07]">
        <button type="button" className="btn-ghost !px-2" onClick={() => setShowTable((v) => !v)} aria-expanded={showTable}>
          <Table2 className="w-3.5 h-3.5" />
          {showTable ? 'Hide data table' : 'Show data table'}
        </button>
        <button type="button" className="btn-outline" onClick={exportCSV}>
          <Download className="w-3.5 h-3.5" /> CSV
        </button>
      </div>

      {showTable && (
        <div className="mt-2 max-h-56 overflow-auto rounded-xl border border-sand-200 dark:border-white/10">
          <table className="w-full text-[11px] font-mono">
            <caption className="sr-only">Spectrum values for {targetName}</caption>
            <thead className="sticky top-0 bg-sand-100 dark:bg-space-900 text-slate-500 dark:text-slate-400">
              <tr>
                <th scope="col" className="py-1.5 px-2 text-left font-semibold">CH</th>
                <th scope="col" className="py-1.5 px-2 text-left font-semibold">λ (µm)</th>
                <th scope="col" className="py-1.5 px-2 text-right font-semibold">{epochA}</th>
                {compareData && <th scope="col" className="py-1.5 px-2 text-right font-semibold">{epochB}</th>}
              </tr>
            </thead>
            <tbody className="text-slate-700 dark:text-slate-200">
              {chartData.map((r) => (
                <tr key={r.channel} className={`border-t border-sand-200/70 dark:border-white/5 ${r.channel === activeChannel ? 'bg-ocean-500/10' : ''}`}>
                  <td className="py-1 px-2 text-slate-400">{r.channel}</td>
                  <td className="py-1 px-2">{r.wavelength.toFixed(3)}</td>
                  <td className="py-1 px-2 text-right">{r.flux}</td>
                  {compareData && <td className="py-1 px-2 text-right">{r.fluxB ?? '—'}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
