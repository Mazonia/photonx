import React, { useState } from 'react';
import useStore from '../store/useStore';
import { Card, EmptyState, downloadFile } from './ui';
import { formatDec, formatRA } from '../lib/astro';
import { Award, Crosshair, Download, FileText, Plus, Target, Trash2 } from 'lucide-react';

const TAGS = [
  'Planet X / TNO candidate',
  'Cold brown dwarf analogue',
  'High proper-motion star',
  'Asteroid or comet',
  'Infrared transient / flare',
];

const RANKS = [
  { min: 10, title: 'Deep Space Pioneer', badge: 'Master investigator' },
  { min: 5, title: 'Kuiper Belt Scout', badge: 'Advanced surveyor' },
  { min: 1, title: 'Infrared Tracker', badge: 'Citizen observer' },
  { min: 0, title: 'New Hunter', badge: 'Getting started' },
];

const fieldCls =
  'w-full px-3 py-2 text-[13px] rounded-xl bg-white dark:bg-space-950/70 border border-sand-300 dark:border-white/10 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-ocean-500/40 focus:border-ocean-500';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export default function HuntMode() {
  const ra = useStore((s) => s.ra);
  const dec = useStore((s) => s.dec);
  const targetName = useStore((s) => s.targetName);
  const activeEpoch = useStore((s) => s.activeEpoch);
  const compareEpoch = useStore((s) => s.compareEpoch);
  const flagged = useStore((s) => s.flaggedCandidates);
  const flagCandidate = useStore((s) => s.flagCandidate);
  const removeFlaggedCandidate = useStore((s) => s.removeFlaggedCandidate);
  const clearFlaggedCandidates = useStore((s) => s.clearFlaggedCandidates);
  const setPosition = useStore((s) => s.setPosition);
  const notify = useStore((s) => s.notify);

  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [tag, setTag] = useState(TAGS[0]);
  const [confidence, setConfidence] = useState('Medium');
  const [shift, setShift] = useState('');

  const rank = RANKS.find((r) => flagged.length >= r.min);
  const nextRank = [...RANKS].reverse().find((r) => r.min > flagged.length);

  const submit = (e) => {
    e.preventDefault();
    const shiftNum = Number.parseFloat(shift);
    const ok = flagCandidate({
      name: name.trim() || `Candidate near ${targetName}`,
      ra: Number(ra.toFixed(5)),
      dec: Number(dec.toFixed(5)),
      epochA: activeEpoch,
      epochB: compareEpoch,
      // Only record a shift the observer actually measured.
      shiftArcsec: Number.isFinite(shiftNum) ? shiftNum : null,
      tag,
      notes: notes.trim() || 'Flagged during blink-comparator review.',
      confidence,
    });
    if (ok) {
      setName('');
      setNotes('');
      setShift('');
    }
  };

  const stamp = new Date().toISOString().slice(0, 10);

  const exportMarkdown = () => {
    const lines = [
      '# PhotonX citizen-science discovery report',
      '',
      `Generated: ${new Date().toUTCString()}`,
      'Data: NASA/IPAC IRSA SPHEREx Quick Release 2 (DOI 10.26131/IRSA629)',
      `Observer rank: ${rank.title} (${plural(flagged.length, 'candidate', 'candidates')})`,
      '',
      '> Candidates flagged in PhotonX are leads, not discoveries. Confirm each one against the',
      '> IRSA SPHEREx images and the Minor Planet Center before reporting it.',
      '',
      ...flagged.flatMap((c, i) => [
        `## ${i + 1}. ${c.name}`,
        '',
        `- Position (J2000): RA ${formatRA(c.ra)} (${c.ra}°), Dec ${formatDec(c.dec)} (${c.dec}°)`,
        `- Epochs: ${c.epochA} vs ${c.epochB}`,
        `- Measured shift: ${Number.isFinite(c.shiftArcsec) ? `${c.shiftArcsec}″` : 'not measured'}`,
        `- Classification: ${c.tag}`,
        `- Confidence: ${c.confidence}`,
        `- Notes: ${c.notes}`,
        `- Logged: ${c.timestamp}`,
        '',
      ]),
      '---',
      'IRSA SPHEREx image search: https://irsa.ipac.caltech.edu/applications/spherex/',
    ];
    downloadFile(`photonx-discoveries-${stamp}.md`, lines.join('\n'), 'text/markdown;charset=utf-8');
    notify('Report downloaded (Markdown).', 'success');
  };

  const exportCsv = () => {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['name', 'ra_deg', 'dec_deg', 'epoch_a', 'epoch_b', 'shift_arcsec', 'classification', 'confidence', 'notes', 'logged_utc'];
    const rows = flagged.map((c) => [c.name, c.ra, c.dec, c.epochA, c.epochB, c.shiftArcsec ?? '', c.tag, c.confidence, c.notes, c.timestamp].map(esc).join(','));
    downloadFile(`photonx-discoveries-${stamp}.csv`, [header.join(','), ...rows].join('\n'), 'text/csv;charset=utf-8');
    notify('Discovery log downloaded (CSV).', 'success');
  };

  return (
    <div className="p-3 space-y-3">
      <Card>
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300">
            <Award className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="eyebrow">Hunter rank</div>
            <div className="font-display font-bold text-base text-slate-900 dark:text-white">{rank.title}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {plural(flagged.length, 'candidate', 'candidates')} logged
              {nextRank && ` · ${nextRank.min - flagged.length} more to ${nextRank.title}`}
            </div>
          </div>
        </div>
        {nextRank && (
          <div className="mt-3 h-1.5 rounded-full bg-sand-200 dark:bg-white/[0.07] overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={nextRank.min} aria-valuenow={flagged.length} aria-label="Progress to next rank">
            <div className="h-full bg-amber-500 rounded-full transition-all" style={{ width: `${Math.min(100, (flagged.length / nextRank.min) * 100)}%` }} />
          </div>
        )}
      </Card>

      <Card title="Flag the centred position" icon={Target}>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
          Blink the epochs (Space). If something jumps, log it here. Position:{' '}
          <span className="font-mono text-slate-700 dark:text-slate-200">
            {ra.toFixed(4)}°, {dec >= 0 ? '+' : ''}
            {dec.toFixed(4)}°
          </span>
        </p>
        <form onSubmit={submit} className="space-y-2.5">
          <div>
            <label htmlFor="hunt-name" className="stat-label block mb-1">Label</label>
            <input id="hunt-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={`Candidate near ${targetName}`} className={fieldCls} maxLength={80} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="hunt-tag" className="stat-label block mb-1">Classification</label>
              <select id="hunt-tag" value={tag} onChange={(e) => setTag(e.target.value)} className={fieldCls}>
                {TAGS.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="hunt-conf" className="stat-label block mb-1">Confidence</label>
              <select id="hunt-conf" value={confidence} onChange={(e) => setConfidence(e.target.value)} className={fieldCls}>
                <option>High</option>
                <option>Medium</option>
                <option>Speculative</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="hunt-shift" className="stat-label block mb-1">Shift (arcsec, optional)</label>
              <input id="hunt-shift" type="number" min="0" step="0.01" inputMode="decimal" value={shift} onChange={(e) => setShift(e.target.value)} placeholder="e.g. 5.2" className={fieldCls} />
            </div>
            <div>
              <span className="stat-label block mb-1">Epochs</span>
              <div className={`${fieldCls} font-mono !text-xs text-slate-600 dark:text-slate-300 truncate`}>
                {activeEpoch} → {compareEpoch}
              </div>
            </div>
          </div>
          <div>
            <label htmlFor="hunt-notes" className="stat-label block mb-1">Notes</label>
            <textarea id="hunt-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What did you see? e.g. shifts north-east between passes, brightest at 4.6 µm" className={`${fieldCls} resize-none`} maxLength={500} />
          </div>
          <button type="submit" className="btn-primary w-full !py-2">
            <Plus className="w-4 h-4" /> Add to discovery log
          </button>
        </form>
      </Card>

      <Card
        title={`Discovery log (${flagged.length})`}
        icon={FileText}
        actions={
          flagged.length > 0 && (
            <>
              <button type="button" className="btn-outline !py-1" onClick={exportMarkdown} title="Download a Markdown report">
                <Download className="w-3.5 h-3.5" /> Report
              </button>
              <button type="button" className="btn-ghost !py-1 !px-2" onClick={exportCsv} title="Download as CSV">
                CSV
              </button>
            </>
          )
        }
      >
        {flagged.length === 0 ? (
          <EmptyState>Your log is empty. Open the Movers tab, or blink the epochs and flag what moves.</EmptyState>
        ) : (
          <ul className="space-y-2">
            {flagged.map((c) => (
              <li key={c.id} className="inset p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">{c.name}</div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <span className="badge-amber">{c.tag}</span>
                      <span className="badge-muted">{c.confidence}</span>
                      {Number.isFinite(c.shiftArcsec) && <span className="badge-muted font-mono">Δ {c.shiftArcsec}″</span>}
                    </div>
                  </div>
                  <div className="flex items-center shrink-0 -mr-1">
                    <button type="button" className="icon-btn" title="Centre on this position" aria-label={`Centre on ${c.name}`} onClick={() => setPosition(c.ra, c.dec, c.name)}>
                      <Crosshair className="w-4 h-4" />
                    </button>
                    <button type="button" className="icon-btn hover:!text-red-500" title="Remove" aria-label={`Remove ${c.name}`} onClick={() => removeFlaggedCandidate(c.id)}>
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {c.notes && <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{c.notes}</p>}
                <div className="mt-1.5 font-mono text-[11px] text-slate-500">
                  {c.ra}°, {c.dec >= 0 ? '+' : ''}
                  {c.dec}° · {c.epochA} → {c.epochB}
                </div>
              </li>
            ))}
          </ul>
        )}
        {flagged.length > 0 && (
          <button
            type="button"
            className="mt-3 text-[11px] text-slate-400 hover:text-red-500 underline decoration-dotted"
            onClick={() => {
              if (window.confirm('Remove every entry from your discovery log?')) clearFlaggedCandidates();
            }}
          >
            Clear log
          </button>
        )}
      </Card>
    </div>
  );
}
