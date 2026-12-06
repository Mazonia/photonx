import React, { Suspense, lazy, useEffect } from 'react';
import useStore from './store/useStore';
import Header from './components/Header';
import InteractiveSkyEngine from './components/InteractiveSkyEngine';
import DetailPanel from './components/DetailPanel';
import EpochScrubber from './components/EpochScrubber';
import StarField from './components/StarField';
import Toasts from './components/Toasts';
import MobileViewSwitcher from './components/MobileViewSwitcher';
import { readUrlState, writeUrlState } from './lib/urlState';
import { CHANNEL_PRESETS } from './lib/spherex';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';

// Heavy overlays load on demand so the observatory paints first.
const AppTutorialModal = lazy(() => import('./components/AppTutorialModal'));
const CosmicExplorerTour = lazy(() => import('./components/CosmicExplorerTour'));
const CosmicNavigatorModal = lazy(() => import('./components/CosmicNavigatorModal'));
const ShortcutsModal = lazy(() => import('./components/ShortcutsModal'));

const isTypingTarget = (el) =>
  el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable);

function useGlobalShortcuts() {
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const s = useStore.getState();

      if (e.key === 'Escape') {
        if (s.isTourOpen || s.isTutorialOpen || s.isNavigatorOpen || s.isShortcutsOpen) {
          s.closeAllOverlays();
        }
        return;
      }
      if (isTypingTarget(e.target)) return;
      // Leave keyboard to an open dialog.
      if (s.isTourOpen || s.isTutorialOpen || s.isNavigatorOpen) return;

      const panStep = s.fov * 0.1;
      const cosDec = Math.max(0.05, Math.cos((s.dec * Math.PI) / 180));

      switch (e.key) {
        case '?':
          e.preventDefault();
          s.setShortcutsOpen(!s.isShortcutsOpen);
          break;
        case 't':
        case 'T':
          s.toggleTheme();
          break;
        case ' ':
          if (e.target?.tagName === 'BUTTON') return; // let Space activate buttons
          e.preventDefault();
          s.setIsBlinking(!s.isBlinking);
          break;
        case '+':
        case '=':
          s.zoomBy(0.75);
          break;
        case '-':
        case '_':
          s.zoomBy(1.33);
          break;
        case 'g':
        case 'G':
          s.toggleGrid();
          break;
        case 'c':
        case 'C':
          s.toggleConstellations();
          break;
        case 'm':
        case 'M':
          s.toggleMoversOverlay();
          break;
        case 'f':
        case 'F':
          s.togglePanel();
          break;
        case 'p':
        case 'P':
          window.open('presentation.html', '_blank', 'noopener');
          break;
        case '[':
        case ']': {
          const idx = CHANNEL_PRESETS.findIndex((p) => p.ch === s.activeChannel);
          const step = e.key === ']' ? 1 : -1;
          const next = idx === -1 ? 0 : (idx + step + CHANNEL_PRESETS.length) % CHANNEL_PRESETS.length;
          s.setActiveChannel(CHANNEL_PRESETS[next].ch);
          break;
        }
        case 'ArrowLeft':
        case 'ArrowRight':
        case 'ArrowUp':
        case 'ArrowDown': {
          // Arrow keys pan the sky unless a control has focus.
          if (e.target && e.target !== document.body && e.target.tagName !== 'CANVAS') return;
          e.preventDefault();
          if (e.key === 'ArrowLeft') s.panBy(panStep / cosDec, 0); // east is left
          if (e.key === 'ArrowRight') s.panBy(-panStep / cosDec, 0);
          if (e.key === 'ArrowUp') s.panBy(0, panStep);
          if (e.key === 'ArrowDown') s.panBy(0, -panStep);
          break;
        }
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}

/** Mirror the sky position into the URL hash, and follow hash edits. */
function useUrlSync() {
  useEffect(() => {
    let timer;
    const unsubscribe = useStore.subscribe((state, prev) => {
      if (state.ra === prev.ra && state.dec === prev.dec && state.fov === prev.fov && state.targetName === prev.targetName) return;
      clearTimeout(timer);
      timer = setTimeout(() => writeUrlState(state), 400);
    });
    const onHashChange = () => {
      const next = readUrlState();
      if (!next) return;
      const s = useStore.getState();
      s.setPosition(next.ra, next.dec, next.name);
      if (next.fov) s.setFov(next.fov);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      clearTimeout(timer);
      unsubscribe();
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);
}

export default function App() {
  const isTourOpen = useStore((s) => s.isTourOpen);
  const closeTour = useStore((s) => s.closeTour);
  const isTutorialOpen = useStore((s) => s.isTutorialOpen);
  const closeTutorial = useStore((s) => s.closeTutorial);
  const isNavigatorOpen = useStore((s) => s.isNavigatorOpen);
  const closeNavigator = useStore((s) => s.closeNavigator);
  const isShortcutsOpen = useStore((s) => s.isShortcutsOpen);
  const setShortcutsOpen = useStore((s) => s.setShortcutsOpen);
  const isPanelOpen = useStore((s) => s.isPanelOpen);
  const togglePanel = useStore((s) => s.togglePanel);
  const mobileView = useStore((s) => s.mobileView);

  useGlobalShortcuts();
  useUrlSync();

  return (
    <div className="relative flex flex-col h-[100dvh] w-full overflow-hidden bg-sand-50 dark:bg-space-950 text-slate-800 dark:text-sand-50 font-sans">
      <a href="#main-sky" className="skip-link">
        Skip to sky viewer
      </a>
      <StarField />
      <Header />

      <main className="relative z-10 flex flex-1 min-h-0 overflow-hidden">
        <section
          id="main-sky"
          className={`relative flex-1 min-w-0 h-full ${mobileView === 'data' ? 'hidden lg:block' : 'block'}`}
          aria-label="Interactive sky viewer"
        >
          <InteractiveSkyEngine />

          {/* Desktop: collapse or restore the data panel */}
          <button
            type="button"
            onClick={togglePanel}
            className="hidden lg:flex absolute top-1/2 -translate-y-1/2 right-0 z-20 items-center justify-center w-5 h-14 rounded-l-lg border border-r-0 border-sand-300 dark:border-white/10 bg-white/90 dark:bg-space-900/90 text-slate-500 dark:text-slate-400 hover:text-ocean-600 dark:hover:text-ocean-300 backdrop-blur-md shadow-md"
            aria-label={isPanelOpen ? 'Hide data panel (F)' : 'Show data panel (F)'}
            title={isPanelOpen ? 'Hide data panel (F)' : 'Show data panel (F)'}
          >
            {isPanelOpen ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
          </button>
        </section>

        <aside
          className={`h-full min-h-0 ${mobileView === 'data' ? 'flex' : 'hidden'} w-full lg:w-[400px] xl:w-[440px] 2xl:w-[480px] lg:shrink-0 ${
            isPanelOpen ? 'lg:flex' : 'lg:hidden'
          }`}
          aria-label="Target data and analysis"
        >
          <DetailPanel />
        </aside>
      </main>

      <EpochScrubber />
      <MobileViewSwitcher />
      <Toasts />

      <Suspense fallback={null}>
        {isTutorialOpen && <AppTutorialModal isOpen onClose={closeTutorial} />}
        {isTourOpen && <CosmicExplorerTour isOpen onClose={closeTour} />}
        {isNavigatorOpen && <CosmicNavigatorModal isOpen onClose={closeNavigator} />}
        {isShortcutsOpen && <ShortcutsModal isOpen onClose={() => setShortcutsOpen(false)} />}
      </Suspense>
    </div>
  );
}
