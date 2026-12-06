import React, { useEffect, useState } from 'react';
import useStore from '../store/useStore';
import { CheckCircle2, AlertTriangle, Info, X, GraduationCap } from 'lucide-react';

const TONES = {
  success: { icon: CheckCircle2, cls: 'text-emerald-500' },
  warn: { icon: AlertTriangle, cls: 'text-amber-500' },
  info: { icon: Info, cls: 'text-ocean-500' },
};

const TUTORIAL_KEY = 'photonx_tutorial_completed';

function WelcomeCard() {
  const openTutorial = useStore((s) => s.openTutorial);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let seen = true;
    try {
      seen = !!localStorage.getItem(TUTORIAL_KEY);
    } catch {
      /* private mode */
    }
    if (seen) return undefined;
    const t = setTimeout(() => setVisible(true), 1200);
    return () => clearTimeout(t);
  }, []);

  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(TUTORIAL_KEY, 'dismissed');
    } catch {
      /* ignore */
    }
  };

  if (!visible) return null;

  return (
    <div className="pointer-events-auto w-[min(92vw,340px)] p-4 rounded-2xl surface-raised animate-slide-up" role="dialog" aria-label="Welcome to PhotonX">
      <div className="flex items-start gap-3">
        <div className="shrink-0 p-2 rounded-xl bg-ocean-500/15 text-ocean-600 dark:text-ocean-300">
          <GraduationCap className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="font-display font-semibold text-sm text-slate-900 dark:text-white">New to PhotonX?</p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Take a two-minute walkthrough of the sky viewer, the blink comparator and the spectrum tools.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                dismiss();
                openTutorial();
              }}
            >
              Start tour
            </button>
            <button type="button" className="btn-ghost" onClick={dismiss}>
              Not now
            </button>
          </div>
        </div>
        <button type="button" onClick={dismiss} className="icon-btn -mr-1 -mt-1" aria-label="Dismiss welcome message">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export default function Toasts() {
  const toasts = useStore((s) => s.toasts);
  const dismiss = useStore((s) => s.dismissToast);

  return (
    <div className="pointer-events-none fixed z-[60] bottom-20 lg:bottom-16 left-1/2 -translate-x-1/2 lg:left-4 lg:translate-x-0 flex flex-col items-center lg:items-start gap-2">
      <WelcomeCard />
      <div role="status" aria-live="polite" className="flex flex-col gap-2">
        {toasts.map((t) => {
          const tone = TONES[t.tone] || TONES.info;
          const Icon = tone.icon;
          return (
            <div key={t.id} className="pointer-events-auto flex items-center gap-2.5 pl-3 pr-1.5 py-2 rounded-xl surface-raised text-xs text-slate-800 dark:text-slate-100 animate-slide-up max-w-[92vw]">
              <Icon className={`w-4 h-4 shrink-0 ${tone.cls}`} />
              <span className="leading-snug">{t.message}</span>
              <button type="button" onClick={() => dismiss(t.id)} className="icon-btn" aria-label="Dismiss notification">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
