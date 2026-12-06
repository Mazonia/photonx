/**
 * PhotonX global state (Zustand).
 *
 * Persisted to localStorage: theme, view toggles, observer location and the
 * citizen-science discovery log. Sky position is shareable through the URL
 * hash instead (see lib/urlState.js), so links reopen the same field.
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { DEFAULT_CHANNEL, clampChannel } from '../lib/spherex';
import { readUrlState } from '../lib/urlState';

export const FOV_MIN = 0.05;
export const FOV_MAX = 95;
const DEFAULT_TARGET = { ra: 269.4521, dec: 4.6933, targetName: "Barnard's Star", fov: 1.2 };

// Example log entries so the Hunt console is not empty on first visit.
const INITIAL_FLAGGED = [
  {
    id: 'det-01',
    name: 'WISE 0855-0714 (known Y dwarf)',
    ra: 133.7933,
    dec: -7.2451,
    epochA: '2025-W18',
    epochB: '2025-W44',
    shiftArcsec: 4.06,
    tag: 'Brown dwarf benchmark',
    notes: 'Large near-infrared proper motion between six-month passes; no optical counterpart. Example entry.',
    timestamp: '2026-11-06T14:20:00Z',
    confidence: 'Confirmed',
  },
  {
    id: 'det-02',
    name: "Barnard's Star proper motion",
    ra: 269.4521,
    dec: 4.6933,
    epochA: '2025-W18',
    epochB: '2025-W44',
    shiftArcsec: 5.15,
    tag: 'High proper-motion star',
    notes: 'Benchmark mover: 10.3″/yr total proper motion. Example entry.',
    timestamp: '2026-11-06T15:10:00Z',
    confidence: 'Confirmed',
  },
];

const clampFov = (fov) => (Number.isFinite(fov) ? Math.max(FOV_MIN, Math.min(FOV_MAX, fov)) : 1.2);
const formatCoordName = (ra, dec) => `Field ${ra.toFixed(4)}°, ${dec >= 0 ? '+' : ''}${dec.toFixed(4)}°`;

const fromUrl = readUrlState();
const initialTarget = fromUrl
  ? {
      ra: fromUrl.ra,
      dec: fromUrl.dec,
      targetName: fromUrl.name || formatCoordName(fromUrl.ra, fromUrl.dec),
      fov: clampFov(fromUrl.fov ?? DEFAULT_TARGET.fov),
    }
  : DEFAULT_TARGET;

const applyThemeClass = (theme) => {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0B1E26' : '#FAF6F0');
};

const legacyTheme = () => {
  try {
    return localStorage.getItem('photonx-theme');
  } catch {
    return null;
  }
};

let toastSeq = 0;

const useStore = create(
  persist(
    (set, get) => ({
      theme: legacyTheme() === 'light' ? 'light' : 'dark',

      // Sky position
      ra: initialTarget.ra,
      dec: initialTarget.dec,
      targetName: initialTarget.targetName,
      fov: initialTarget.fov,

      // Optical and survey settings
      surveyLayer: 'spherex',
      isBlinking: false,
      blinkSpeedMs: 600,
      showGrid: true,
      showConstellations: true,
      showMoversOverlay: true,

      // Epochs and channel
      epochs: ['2025-W18', '2025-W44', '2026-W18', '2026-W44'],
      activeEpoch: '2025-W18',
      compareEpoch: '2025-W44',
      activeChannel: DEFAULT_CHANNEL,

      // Interface
      mode: 'explore', // 'explore' | 'investigate' | 'hunt'
      isTourOpen: false,
      isTutorialOpen: false,
      isNavigatorOpen: false,
      isShortcutsOpen: false,
      isPanelOpen: true, // desktop side panel
      mobileView: 'sky', // 'sky' | 'data' on narrow screens
      selectedObject: null,
      showObservability: false,
      toasts: [],

      // Observer location for the observability widget (Cape Canaveral)
      observerLat: 28.57,
      observerLon: -80.65,

      // Citizen science
      flaggedCandidates: INITIAL_FLAGGED,

      // ── Actions ──
      toggleTheme: () => {
        const theme = get().theme === 'dark' ? 'light' : 'dark';
        applyThemeClass(theme);
        set({ theme });
      },

      setSurveyLayer: (surveyLayer) => set({ surveyLayer }),
      setIsBlinking: (val) => set({ isBlinking: typeof val === 'boolean' ? val : !get().isBlinking }),
      setBlinkSpeedMs: (blinkSpeedMs) => set({ blinkSpeedMs }),
      setFov: (fov) => set({ fov: clampFov(fov) }),
      zoomBy: (factor) => set((s) => ({ fov: clampFov(s.fov * factor) })),
      toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),
      toggleConstellations: () => set((s) => ({ showConstellations: !s.showConstellations })),
      toggleMoversOverlay: () => set((s) => ({ showMoversOverlay: !s.showMoversOverlay })),

      setPosition: (ra, dec, name) => {
        const validRa = Number.isFinite(ra) ? ((ra % 360) + 360) % 360 : DEFAULT_TARGET.ra;
        const validDec = Number.isFinite(dec) ? Math.max(-90, Math.min(90, dec)) : DEFAULT_TARGET.dec;
        set({ ra: validRa, dec: validDec, targetName: name || formatCoordName(validRa, validDec) });
      },
      /** Pan by an offset in degrees; keeps the current target name only if we stay on it. */
      panBy: (dRa, dDec) => {
        const { ra, dec } = get();
        get().setPosition(ra + dRa, dec + dDec, null);
      },

      setActiveEpoch: (activeEpoch) => set({ activeEpoch }),
      setCompareEpoch: (compareEpoch) => set({ compareEpoch }),
      setActiveChannel: (channel) => set({ activeChannel: clampChannel(channel) }),
      setMode: (mode) => set({ mode }),
      setSelectedObject: (obj) =>
        set((state) => ({
          selectedObject: obj,
          mode: state.mode === 'hunt' ? 'hunt' : obj ? 'investigate' : 'explore',
        })),
      toggleObservability: () => set((s) => ({ showObservability: !s.showObservability, mobileView: 'data', isPanelOpen: true })),

      openTour: () => set({ isTourOpen: true, isTutorialOpen: false, isNavigatorOpen: false }),
      closeTour: () => set({ isTourOpen: false }),
      toggleTour: () => set((s) => ({ isTourOpen: !s.isTourOpen, isTutorialOpen: false, isNavigatorOpen: false })),
      openTutorial: () => set({ isTutorialOpen: true, isTourOpen: false, isNavigatorOpen: false }),
      closeTutorial: () => set({ isTutorialOpen: false }),
      toggleTutorial: () => set((s) => ({ isTutorialOpen: !s.isTutorialOpen, isTourOpen: false, isNavigatorOpen: false })),
      openNavigator: () => set({ isNavigatorOpen: true, isTourOpen: false, isTutorialOpen: false }),
      closeNavigator: () => set({ isNavigatorOpen: false }),
      toggleNavigator: () => set((s) => ({ isNavigatorOpen: !s.isNavigatorOpen, isTourOpen: false, isTutorialOpen: false })),
      setShortcutsOpen: (isShortcutsOpen) => set({ isShortcutsOpen }),
      closeAllOverlays: () =>
        set({ isTourOpen: false, isTutorialOpen: false, isNavigatorOpen: false, isShortcutsOpen: false }),
      togglePanel: () => set((s) => ({ isPanelOpen: !s.isPanelOpen })),
      setMobileView: (mobileView) => set({ mobileView }),

      setObserverLocation: (observerLat, observerLon) => set({ observerLat, observerLon }),
      setEpochs: (epochs) => set({ epochs }),

      // Toasts
      notify: (message, tone = 'info') => {
        const id = ++toastSeq;
        set((s) => ({ toasts: [...s.toasts.slice(-2), { id, message, tone }] }));
        setTimeout(() => get().dismissToast(id), 3200);
      },
      dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

      // Citizen science
      flagCandidate: (candidate) => {
        const exists = get().flaggedCandidates.some(
          (c) => Math.abs(c.ra - candidate.ra) < 1e-4 && Math.abs(c.dec - candidate.dec) < 1e-4 && c.epochB === candidate.epochB
        );
        if (exists) {
          get().notify('That candidate is already in your discovery log.', 'warn');
          return false;
        }
        set((state) => ({
          flaggedCandidates: [
            {
              id: `det-${Date.now().toString(36)}`,
              timestamp: new Date().toISOString(),
              confidence: candidate.confidence || 'Medium',
              ...candidate,
            },
            ...state.flaggedCandidates,
          ],
        }));
        get().notify(`Flagged ${candidate.name} to your discovery log.`, 'success');
        return true;
      },
      removeFlaggedCandidate: (id) =>
        set((state) => ({ flaggedCandidates: state.flaggedCandidates.filter((c) => c.id !== id) })),
      clearFlaggedCandidates: () => set({ flaggedCandidates: [] }),
    }),
    {
      name: 'photonx-state',
      version: 2,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        theme: s.theme,
        surveyLayer: s.surveyLayer,
        showGrid: s.showGrid,
        showConstellations: s.showConstellations,
        showMoversOverlay: s.showMoversOverlay,
        activeChannel: s.activeChannel,
        isPanelOpen: s.isPanelOpen,
        observerLat: s.observerLat,
        observerLon: s.observerLon,
        flaggedCandidates: s.flaggedCandidates,
      }),
      // v1 kept only the theme under its own key; carry it over.
      migrate: (persisted) => ({
        ...(persisted || {}),
        theme: persisted?.theme || legacyTheme() || 'dark',
        activeChannel: DEFAULT_CHANNEL,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) applyThemeClass(state.theme);
      },
    }
  )
);

export default useStore;
