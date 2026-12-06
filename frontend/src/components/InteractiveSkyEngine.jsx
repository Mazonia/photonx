import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import useStore from '../store/useStore';
import { useShallow } from 'zustand/react/shallow';
import { channelToWavelength } from '../lib/spherex';
import { formatAngle } from '../lib/astro';
import Tooltip from './Tooltip';
import { api } from '../api/client';
import { CONSTELLATIONS } from '../data/constellations';
import { MASTER_CELESTIAL_TARGETS, COSMIC_TOUR_DESTINATIONS } from '../data/celestialCatalog';
import {
  drawJupiter,
  drawSaturn,
  drawMars,
  drawVenus,
  drawMercury,
  drawSun,
  drawEarth,
  drawMoon,
  drawUranus,
  drawNeptune,
  drawPluto,
  drawCeres,
  drawTitan,
  drawEuropa,
  drawGanymede,
  drawCallisto,
  drawEnceladus,
  drawComet,
  drawExoplanetWorld,
  drawPlanetNine,
  drawAndromedaGalaxy,
  drawOrionNebula,
  drawPleiadesCluster,
  drawSagittariusA,
  drawTelescopeEyepieceMask,
  drawPrecisionReticle,
} from './CelestialRenderers';
import {
  ZoomIn,
  ZoomOut,
  Grid,
  Sparkles,
  Layers,
  Compass,
  Crosshair,
  Play,
  Pause,
  Scan,
  Eye,
  Camera,
  Orbit,
  Telescope,
} from 'lucide-react';

// Curated bright anchor stars & famous benchmarks with astrophysics metadata
const CATALOG_STARS = [
  // High proper motion / SPHEREx discovery benchmarks
  {
    name: "Barnard's Star",
    bayer: "V2500 Oph",
    ra: 269.4521,
    dec: 4.6933,
    mag: 9.54,
    type: 'M',
    mover: true,
    pmRa: -802.8, // proper motion, mas/yr (Gaia DR3)
    pmDec: 10362.5,
    notes: 'Largest proper motion of any star (10.4″/yr, almost due north). Red dwarf benchmark.',
  },
  {
    name: "WISE 0855-0714",
    bayer: "Cold Brown Dwarf",
    ra: 133.7933,
    dec: -7.2451,
    mag: 14.2,
    type: 'Y',
    mover: true,
    pmRa: -8118, // Luhman & Esplin 2016
    pmDec: 680,
    notes: 'Coldest known brown dwarf (about 285 K), 2.3 pc away. Planet X analogue.',
  },
  {
    name: "Proxima Centauri",
    bayer: "α Cen C",
    ra: 217.4289,
    dec: -62.6795,
    mag: 11.13,
    type: 'M',
    mover: true,
    pmRa: -3781.3, // Gaia DR3
    pmDec: 769.8,
    notes: 'Closest star to the Sun (4.25 ly). Flare star.',
  },
  // Solar System Worlds
  {
    name: "Mars",
    bayer: "Red Planet",
    ra: 75.4,
    dec: 24.1,
    mag: -1.2,
    type: 'Planet',
    isPlanet: true,
    notes: 'Terrestrial planet. Iron oxide regolith, Olympus Mons, seasonal polar frost.',
  },
  {
    name: "Jupiter",
    bayer: "Gas Giant",
    ra: 52.8,
    dec: 17.2,
    mag: -2.7,
    type: 'Planet',
    isPlanet: true,
    notes: 'Largest planet in Solar System. Great Red Spot & 95 known moons.',
  },
  {
    name: "Saturn",
    bayer: "Ringed World",
    ra: 347.1,
    dec: -8.4,
    mag: 0.6,
    type: 'Planet',
    isPlanet: true,
    notes: 'Jeweled gas giant with spectacular water-ice ring system & Titan.',
  },
  {
    name: "Neptune",
    bayer: "Ice Giant",
    ra: 358.5,
    dec: -2.3,
    mag: 7.8,
    type: 'Planet',
    isPlanet: true,
    notes: 'Outermost major planet with deep azure methane clouds & supersonic winds.',
  },
  {
    name: "Pluto",
    bayer: "Kuiper Belt",
    ra: 301.2,
    dec: -22.8,
    mag: 15.1,
    type: 'Planet',
    isPlanet: true,
    notes: 'Kuiper Belt dwarf planet with nitrogen-ice glaciers (Tombaugh Regio).',
  },
  {
    name: "Planet Nine (Hypothetical)",
    bayer: "Planet X Candidate",
    ra: 75.0,
    dec: 15.0,
    mag: 22.5,
    type: 'Planet',
    isPlanet: true,
    mover: true,
    shiftRa: 0.0035,
    shiftDec: 0.0021,
    notes: 'Hypothetical 5-10 M⊕ super-Earth in ~400-800 AU orbit. Prime SPHEREx mover target.',
  },
  {
    name: "Europa",
    bayer: "Jupiter II",
    ra: 52.8,
    dec: 17.2,
    mag: 5.3,
    type: 'Planet',
    isPlanet: true,
    notes: 'Global subsurface liquid water ocean (100 km deep) beneath 20-km ice shell.',
  },
  {
    name: "Titan",
    bayer: "Saturn VI",
    ra: 347.1,
    dec: -8.4,
    mag: 8.4,
    type: 'Planet',
    isPlanet: true,
    notes: '1.5-bar dense nitrogen atmosphere with liquid methane and ethane seas.',
  },
  {
    name: "Proxima b",
    bayer: "α Cen Cb",
    ra: 217.4289,
    dec: -62.6795,
    mag: 11.13,
    type: 'Exoplanet',
    isExoplanet: true,
    notes: 'Habitable-zone rocky exoplanet around closest star (4.25 ly).',
  },
  {
    name: "Kepler-186f",
    bayer: "KOI-571.05",
    ra: 298.6521,
    dec: 43.9550,
    mag: 14.6,
    type: 'Exoplanet',
    isExoplanet: true,
    notes: 'First validated Earth-sized planet in stellar habitable zone.',
  },
  {
    name: "Kepler-452b",
    bayer: "Earth 2.0",
    ra: 296.0250,
    dec: 44.2778,
    mag: 13.4,
    type: 'Exoplanet',
    isExoplanet: true,
    notes: "Earth's Older Cousin orbiting G2V solar twin star in 385-day orbit.",
  },
  {
    name: "TRAPPIST-1",
    bayer: "2MASS J23062928-0502285",
    ra: 346.6223,
    dec: -5.0413,
    mag: 18.8,
    type: 'M',
    mover: false,
    notes: 'Ultra-cool red dwarf with 7 temperate Earth-sized exoplanets.',
  },

  // Primary Navigational Anchor Stars (Diffraction Spike Standards)
  {
    name: "Sirius (Dog Star)",
    bayer: "α CMa",
    ra: 101.287,
    dec: -16.716,
    mag: -1.46,
    type: 'A',
    notes: 'Brightest star in night sky. Binary system with white dwarf companion.',
  },
  {
    name: "Canopus",
    bayer: "α Car",
    ra: 95.988,
    dec: -52.696,
    mag: -0.74,
    type: 'F',
    notes: 'Second-brightest star in sky. Bright F-type supergiant.',
  },
  {
    name: "Arcturus",
    bayer: "α Boo",
    ra: 213.915,
    dec: 19.182,
    mag: -0.05,
    type: 'K',
    notes: 'Orange giant star. Fastest-moving bright optical star.',
  },
  {
    name: "Vega",
    bayer: "α Lyr",
    ra: 279.234,
    dec: 38.784,
    mag: 0.03,
    type: 'A',
    notes: 'Photometric calibration standard (0.00 mag baseline). Pure white anchor.',
  },
  {
    name: "Capella",
    bayer: "α Aur",
    ra: 79.172,
    dec: 45.998,
    mag: 0.08,
    type: 'G',
    notes: 'Quadruple star system composed of two bright giant binary pairs.',
  },
  {
    name: "Rigel",
    bayer: "β Ori",
    ra: 78.634,
    dec: -8.202,
    mag: 0.13,
    type: 'B',
    notes: 'Luminous blue supergiant in Orion. 40,000x solar luminosity.',
  },
  {
    name: "Procyon",
    bayer: "α CMi",
    ra: 114.825,
    dec: 5.225,
    mag: 0.38,
    type: 'F',
    notes: 'Bright yellow-white subgiant star at 11.5 light-years.',
  },
  {
    name: "Betelgeuse",
    bayer: "α Ori",
    ra: 88.793,
    dec: 7.407,
    mag: 0.50,
    type: 'M',
    notes: 'Pulsating red supergiant. Near end-of-life supernova candidate.',
  },
  {
    name: "Altair",
    bayer: "α Aql",
    ra: 297.696,
    dec: 8.868,
    mag: 0.77,
    type: 'A',
    notes: 'Rapidly rotating white star flattened at poles by centrifugal force.',
  },
  {
    name: "Aldebaran",
    bayer: "α Tau",
    ra: 68.980,
    dec: 16.509,
    mag: 0.85,
    type: 'K',
    notes: 'Orange giant star, the fiery eye of Taurus the Bull.',
  },
  {
    name: "Spica",
    bayer: "α Vir",
    ra: 201.298,
    dec: -11.161,
    mag: 0.98,
    type: 'B',
    notes: 'Close spectroscopic binary star and rotating ellipsoidal variable.',
  },
  {
    name: "Antares",
    bayer: "α Sco",
    ra: 247.352,
    dec: -26.432,
    mag: 1.06,
    type: 'M',
    notes: 'Heart of the Scorpion. Huge red supergiant (700x solar radius).',
  },
  {
    name: "Pollux",
    bayer: "β Gem",
    ra: 116.329,
    dec: 28.026,
    mag: 1.14,
    type: 'K',
    notes: 'Evolved orange giant star in Gemini with confirmed exoplanet.',
  },
  {
    name: "Fomalhaut",
    bayer: "α PsA",
    ra: 344.413,
    dec: -29.622,
    mag: 1.16,
    type: 'A',
    notes: 'Young star with prominent circumstellar debris / dust ring.',
  },
  {
    name: "Deneb",
    bayer: "α Cyg",
    ra: 310.358,
    dec: 45.280,
    mag: 1.25,
    type: 'A',
    notes: 'Luminous blue-white supergiant at head of the Northern Cross.',
  },
  {
    name: "Polaris (North Star)",
    bayer: "α UMi",
    ra: 37.954,
    dec: 89.264,
    mag: 1.98,
    type: 'F',
    notes: 'Northern celestial pole anchor. Classical Cepheid variable star.',
  },

  // Deep Sky benchmark targets
  {
    name: "Messier 31 (Andromeda)",
    bayer: "NGC 224",
    ra: 10.6847,
    dec: 41.2687,
    mag: 3.44,
    type: 'Galaxy',
    notes: 'Nearest large spiral galaxy at 2.5 Mly. Pierced by SPHEREx infrared.',
  },
  {
    name: "Orion Nebula (M42)",
    bayer: "NGC 1976",
    ra: 83.8221,
    dec: -5.3911,
    mag: 4.0,
    type: 'Nebula',
    notes: 'Massive stellar nursery glowing in polycyclic aromatic hydrocarbons (PAH).',
  },
  {
    name: "Pleiades (M45)",
    bayer: "Seven Sisters",
    ra: 56.6011,
    dec: 24.1141,
    mag: 1.6,
    type: 'Cluster',
    notes: 'Open star cluster enveloped in reflective interstellar dust.',
  },
  {
    name: "Sagittarius A* (MW Core)",
    bayer: "Galactic Center",
    ra: 266.4168,
    dec: -29.0078,
    mag: 12.0,
    type: 'BlackHole',
    notes: 'Supermassive black hole at Milky Way core (4.3 million solar masses).',
  },
];

// Spectral type colors for authentic astrophysics
// Real six-month motions are a few arcseconds: invisible at most zooms. The sky view
// draws them MOTION_EXAGGERATION times larger and labels the true value.
const MOTION_EXAGGERATION = 12;
CATALOG_STARS.forEach((star) => {
  if (star.pmRa === undefined) return;
  const halfYearDeg = 0.5 / 3.6e6; // mas/yr over six months, in degrees
  const cosDec = Math.max(0.05, Math.cos((star.dec * Math.PI) / 180));
  star.shiftDec = star.pmDec * halfYearDeg * MOTION_EXAGGERATION;
  star.shiftRa = (star.pmRa * halfYearDeg * MOTION_EXAGGERATION) / cosDec;
  star.realShiftArcsec = Math.hypot(star.pmRa, star.pmDec) / 2000;
});

const SPECTRAL_COLORS = {
  O: { dark: '#93C5FD', light: '#1D4ED8', glow: 'rgba(147, 197, 253, 0.4)' },
  B: { dark: '#BAE6FD', light: '#0284C7', glow: 'rgba(186, 230, 253, 0.4)' },
  A: { dark: '#F8FAFC', light: '#0F172A', glow: 'rgba(248, 250, 252, 0.4)' },
  F: { dark: '#FEF9C3', light: '#854D0E', glow: 'rgba(254, 249, 195, 0.35)' },
  G: { dark: '#FDE047', light: '#CA8A04', glow: 'rgba(253, 224, 71, 0.4)' },
  K: { dark: '#FB923C', light: '#C2410C', glow: 'rgba(251, 146, 60, 0.45)' },
  M: { dark: '#F87171', light: '#B91C1C', glow: 'rgba(248, 113, 113, 0.45)' },
  Y: { dark: '#D97706', light: '#9A3412', glow: 'rgba(217, 119, 6, 0.5)' },
  Galaxy: { dark: '#C084FC', light: '#7E22CE', glow: 'rgba(192, 132, 252, 0.3)' },
  Nebula: { dark: '#2DD4BF', light: '#0F766E', glow: 'rgba(45, 212, 191, 0.3)' },
  Cluster: { dark: '#FDE047', light: '#B45309', glow: 'rgba(253, 224, 71, 0.3)' },
  BlackHole: { dark: '#E879F9', light: '#86198F', glow: 'rgba(232, 121, 249, 0.3)' },
  Planet: { dark: '#F59E0B', light: '#D97706', glow: 'rgba(245, 158, 11, 0.5)' },
  Exoplanet: { dark: '#2DD4BF', light: '#0D9488', glow: 'rgba(45, 212, 191, 0.5)' },
};

// Height reserved at the bottom of the viewport for the HTML HUD bar.
const HUD_BOTTOM_PX = 64;

function normalizeAngleDiff(delta) {
  return ((((delta + 180) % 360) + 360) % 360) - 180;
}

function pseudoRandom(seed) {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

function drawDiffractionSpikes(ctx, x, y, length, color, alpha) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 1;

  ctx.beginPath();
  ctx.moveTo(x - length, y);
  ctx.lineTo(x + length, y);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x, y - length);
  ctx.lineTo(x, y + length);
  ctx.stroke();

  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - length * 0.35, y);
  ctx.lineTo(x + length * 0.35, y);
  ctx.moveTo(x, y - length * 0.35);
  ctx.lineTo(x, y + length * 0.35);
  ctx.stroke();

  ctx.restore();
}

function getPlanetarySymbol(name) {
  const n = (name || '').toLowerCase();
  if (n.includes('sun') || n.includes('sol')) return '☉';
  if (n.includes('mercury')) return '☿';
  if (n.includes('venus')) return '♀';
  if (n.includes('earth')) return '♁';
  if (n.includes('moon') || n.includes('luna')) return '☾';
  if (n.includes('mars')) return '♂';
  if (n.includes('ceres')) return '⚳';
  if (n.includes('vesta')) return '⚴';
  if (n.includes('jupiter')) return '♃';
  if (n.includes('saturn')) return '♄';
  if (n.includes('uranus')) return '♅';
  if (n.includes('neptune')) return '♆';
  if (n.includes('pluto')) return '♇';
  if (n.includes('planet nine') || n.includes('planet 9') || n.includes('planet x')) return '⯓';
  return '●';
}

function drawTargetBadge(ctx, x, y, radius, target, theme, isBlinking, blinkEpoch, activeEpoch, reserve) {
  ctx.save();
  const gap = Math.max(radius + 16, 40);
  let tx = Math.round(x + gap);
  const ty1 = Math.round(y - 6);
  const ty2 = Math.round(y + 7);
  const ty3 = Math.round(y + 19);

  ctx.textBaseline = 'alphabetic';

  const magText = target.mag !== undefined
    ? `Mag ${target.mag.toFixed(1)}${target.bayer ? ` · ${target.bayer}` : target.orbit ? ` · ${target.orbit}` : ''}`
    : target.type || 'Celestial Object';

  const shiftCore = Number.isFinite(target.realShiftArcsec)
    ? `Δ ${target.realShiftArcsec.toFixed(1)}″ /6 mo (×${MOTION_EXAGGERATION})`
    : `Δ ${(Math.hypot(target.shiftRa || 0, target.shiftDec || 0) * 3600).toFixed(1)}″ (illustrative)`;
  let shiftLine = target.mover ? `${shiftCore} · ${isBlinking ? `Epoch ${blinkEpoch}` : activeEpoch}` : '';

  // Skip the label when it would collide with one already drawn this frame.
  if (reserve) {
    ctx.font = '700 12px "Plus Jakarta Sans", system-ui, sans-serif';
    const nameW = ctx.measureText(target.name).width;
    ctx.font = '500 11px "JetBrains Mono", monospace';
    const magW = ctx.measureText(magText).width;
    ctx.font = '600 10px "JetBrains Mono", monospace';
    const canvasW = ctx.canvas.clientWidth || ctx.canvas.width;
    const widthOf = () => Math.max(nameW, magW, shiftLine ? ctx.measureText(shiftLine).width : 0);
    let width = widthOf();
    // Too wide for either side (narrow phones): drop the epoch, shown in the bottom bar anyway.
    if (shiftLine && tx + width > canvasW - 6 && x - gap - width <= 6) {
      shiftLine = shiftCore;
      width = widthOf();
    }
    // Flip to the left of the object when the label would run off the canvas.
    if (tx + width > canvasW - 6 && x - gap - width > 6) tx = Math.round(x - gap - width);
    if (!reserve(tx - 2, ty1 - 12, tx + width + 2, (target.mover ? ty3 : ty2) + 4, target.name)) {
      ctx.restore();
      return;
    }
  }

  ctx.fillStyle = target.mover
    ? theme === 'dark' ? '#F59E0B' : '#D97706'
    : target.isPlanet
      ? theme === 'dark' ? '#38BDF8' : '#0284C7'
      : theme === 'dark' ? '#F8FAFC' : '#0F172A';
  ctx.font = '700 12px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(target.name, tx, ty1);

  ctx.fillStyle = theme === 'dark' ? '#94A3B8' : '#64748B';
  ctx.font = '500 11px "JetBrains Mono", monospace';
  ctx.fillText(magText, tx, ty2);

  if (target.mover) {
    ctx.fillStyle = theme === 'dark' ? '#38BDF8' : '#0284C7';
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.fillText(shiftLine, tx, ty3);
  }
  ctx.restore();
}

export default function InteractiveSkyEngine() {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);

  const {
    ra,
    dec,
    setPosition,
    targetName,
    fov,
    setFov,
    showGrid,
    toggleGrid,
    showConstellations,
    toggleConstellations,
    surveyLayer,
    setSurveyLayer,
    isBlinking,
    setIsBlinking,
    activeEpoch,
    activeChannel,
    theme,
    showMoversOverlay,
    toggleMoversOverlay,
    setSelectedObject,
    openNavigator,
  } = useStore(
    useShallow((s) => ({
      ra: s.ra,
      dec: s.dec,
      setPosition: s.setPosition,
      targetName: s.targetName,
      fov: s.fov,
      setFov: s.setFov,
      showGrid: s.showGrid,
      toggleGrid: s.toggleGrid,
      showConstellations: s.showConstellations,
      toggleConstellations: s.toggleConstellations,
      surveyLayer: s.surveyLayer,
      setSurveyLayer: s.setSurveyLayer,
      isBlinking: s.isBlinking,
      setIsBlinking: s.setIsBlinking,
      activeEpoch: s.activeEpoch,
      activeChannel: s.activeChannel,
      theme: s.theme,
      showMoversOverlay: s.showMoversOverlay,
      toggleMoversOverlay: s.toggleMoversOverlay,
      setSelectedObject: s.setSelectedObject,
      openNavigator: s.openNavigator,
    }))
  );

  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0, ra: 0, dec: 0 });
  const [blinkEpoch, setBlinkEpoch] = useState('A');
  const [hoveredStar, setHoveredStar] = useState(null);
  const [showRealImagery, setShowRealImagery] = useState(false);
  const [nasaImage, setNasaImage] = useState(null);
  const [isImageryLoading, setIsImageryLoading] = useState(false);
  const [showEyepieceFrame, setShowEyepieceFrame] = useState(false);
  const cursorDisplayRef = useRef(null);
  const pointersRef = useRef(new Map());
  const pinchRef = useRef(null);
  const [viewSize, setViewSize] = useState({ w: 0, h: 0 });
  const dragInfoRef = useRef({ startX: 0, startY: 0, startTime: 0 });
  const dragRafRef = useRef(null);
  const starCacheRef = useRef({
    ra: null,
    dec: null,
    fov: null,
    stars: [],
  });

  // Unified master celestial targets pool combining catalog anchors and solar system / deep space worlds
  const allCelestialTargets = useMemo(() => {
    const map = new Map();
    CATALOG_STARS.forEach((s) => map.set(s.name.toLowerCase(), s));
    MASTER_CELESTIAL_TARGETS.forEach((t) => {
      const key = t.name.toLowerCase();
      const existing = map.get(key);
      const isPlanet =
        (t.category && (t.category.includes('Planet') || t.category === 'Moon')) ||
        t.category === 'Solar System Star' ||
        t.category === 'Asteroid' ||
        t.category === 'Comet';
      const isExo = (t.category && t.category.includes('Exoplanet')) || (t.type && t.type.includes('Exoplanet'));
      map.set(key, {
        ...existing,
        ...t,
        isPlanet: existing?.isPlanet || isPlanet,
        isExoplanet: existing?.isExoplanet || isExo,
        type: t.category === 'Solar System Star' ? 'Sun' : existing?.type || t.type || 'Star',
      });
    });

    // Ensure all curated cosmic tour destinations are registered as valid targets
    if (COSMIC_TOUR_DESTINATIONS) {
      COSMIC_TOUR_DESTINATIONS.forEach((group) => {
        group.items.forEach((item) => {
          const key = item.name.toLowerCase();
          if (!map.has(key)) {
            const isSolar = group.category === 'Solar System Worlds';
            const isExo = group.category === 'Exoplanetary Systems';
            map.set(key, {
              name: item.name,
              ra: item.ra,
              dec: item.dec,
              mag: isSolar ? 1.0 : isExo ? 8.5 : 4.0,
              type: isSolar ? 'Planet' : isExo ? 'Exoplanet' : 'Star',
              category: group.category,
              desc: item.desc,
              isPlanet: isSolar,
              isExoplanet: isExo,
            });
          }
        });
      });
    }

    return Array.from(map.values());
  }, []);

  useEffect(() => {
    if (!isBlinking) return;
    const interval = setInterval(() => {
      setBlinkEpoch((prev) => (prev === 'A' ? 'B' : 'A'));
    }, 600);
    return () => clearInterval(interval);
  }, [isBlinking]);

  useEffect(() => {
    if (!showRealImagery) return;
    let isCurrent = true;
    setIsImageryLoading(true);

    const timer = setTimeout(async () => {
      try {
        const queryFov = Math.max(0.1, Math.min(2.5, fov));
        const res = await api.skyview(ra, dec, surveyLayer, 500, queryFov);
        if (isCurrent && res && res.image_base64) {
          const img = new Image();
          img.src = res.image_base64.startsWith('data:')
            ? res.image_base64
            : `data:image/png;base64,${res.image_base64}`;
          img.onload = () => {
            if (isCurrent) {
              setNasaImage(img);
              setIsImageryLoading(false);
            }
          };
          img.onerror = () => {
            if (isCurrent) {
              setNasaImage(null);
              setIsImageryLoading(false);
            }
          };
        } else if (isCurrent) {
          setNasaImage(null);
          setIsImageryLoading(false);
        }
      } catch (err) {
        if (isCurrent) {
          setNasaImage(null);
          setIsImageryLoading(false);
        }
      }
    }, 250);

    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [ra, dec, surveyLayer, fov, showRealImagery]);

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const dpr = window.devicePixelRatio || 1;
    const width = Math.round(container.clientWidth);
    const height = Math.round(container.clientHeight);
    setViewSize((prev) => (prev.w === width && prev.h === height ? prev : { w: width, h: height }));
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }
  }, []);

  useEffect(() => {
    resizeCanvas();
    const container = containerRef.current;
    let observer;
    if (container && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        resizeCanvas();
      });
      observer.observe(container);
    }
    window.addEventListener('resize', resizeCanvas);
    return () => {
      if (observer) observer.disconnect();
      window.removeEventListener('resize', resizeCanvas);
    };
  }, [resizeCanvas]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.18 : 0.85;
      setFov(Math.max(0.05, Math.min(95.0, fov * factor)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [fov, setFov]);

  const limitingMag = useMemo(() => {
    return Math.min(18.5, Math.max(7.8, 8.0 + Math.log2(50.0 / Math.max(0.04, fov)) * 1.6));
  }, [fov]);

  // Hierarchical Multi-Resolution Starfield with Spatial Grid Cache for Silky 60FPS Panning
  const backgroundStars = useMemo(() => {
    const cached = starCacheRef.current;
    const cosDec = Math.cos((dec * Math.PI) / 180);
    const safeCosDec = Math.max(0.01, Math.abs(cosDec));

    // High-performance spatial caching: reuse starfield while camera is within generous viewport margins
    if (
      cached.stars.length > 0 &&
      cached.fov !== null &&
      Math.abs(fov - cached.fov) / cached.fov < 0.12 &&
      Math.abs(normalizeAngleDiff(ra - cached.ra)) < fov * 0.35 &&
      Math.abs(dec - cached.dec) < fov * 0.35
    ) {
      return cached.stars;
    }

    const stars = [];
    const spectralTypes = ['O', 'B', 'A', 'F', 'G', 'K', 'M'];
    const maxVisibleMag = limitingMag + 0.5;

    // Cover the full canvas viewport with generous margin (including widescreen 16:9 / 21:9 aspect ratios)
    const patchRadiusDec = Math.min(90, Math.max(3.0, fov * 1.15));
    const patchRadiusRa = Math.min(180, Math.max(3.0, (fov * 1.75) / safeCosDec));

    // Dynamic grid step size for optimal performance & visual richness
    let stepDeg = 0.5;
    if (fov > 50.0) {
      stepDeg = 6.0;
    } else if (fov > 25.0) {
      stepDeg = 3.0;
    } else if (fov > 10.0) {
      stepDeg = 1.8;
    } else if (fov > 3.0) {
      stepDeg = 1.0;
    } else if (fov > 1.0) {
      stepDeg = 0.4;
    } else {
      stepDeg = 0.15;
    }

    const minRa = Math.floor((ra - patchRadiusRa) / stepDeg) * stepDeg;
    const maxRa = Math.ceil((ra + patchRadiusRa) / stepDeg) * stepDeg;
    const minDec = Math.max(-90, Math.floor((dec - patchRadiusDec) / stepDeg) * stepDeg);
    const maxDec = Math.min(90, Math.ceil((dec + patchRadiusDec) / stepDeg) * stepDeg);

    const numRSteps = Math.max(1, Math.round((maxRa - minRa) / stepDeg) + 1);
    const numDSteps = Math.max(1, Math.round((maxDec - minDec) / stepDeg) + 1);
    const totalCells = numRSteps * numDSteps;

    // Distribute star budget evenly across all cells so every quadrant of the viewport is fully populated
    const targetBudget = fov > 50.0 ? 2200 : fov > 20.0 ? 1900 : fov > 5.0 ? 1500 : 1200;
    const basePerCell = Math.max(1, Math.min(10, Math.round(targetBudget / totalCells)));

    for (let r = minRa; r <= maxRa; r += stepDeg) {
      for (let d = minDec; d <= maxDec; d += stepDeg) {
        const normR = (((Math.round(r * 10) / 10 % 360) + 360) % 360);
        const normD = Math.round(d * 10) / 10;
        const cellSeed = (normR * 1000 + (normD + 90)) * 17;
        const count = Math.max(1, Math.floor(basePerCell * (0.75 + pseudoRandom(cellSeed) * 0.5)));

        for (let i = 0; i < count; i++) {
          const starSeed = cellSeed + i * 137.5;
          const p = pseudoRandom(starSeed + 2);
          // Realistic astronomical power-law magnitude distribution
          const magPow = fov > 50.0 ? 0.75 : fov > 20.0 ? 0.65 : 0.45;
          const mag = 1.5 + Math.pow(p, magPow) * (maxVisibleMag - 1.5);

          const sRa = (((normR + pseudoRandom(starSeed) * stepDeg) % 360) + 360) % 360;
          const sDec = Math.max(-90, Math.min(90, normD + pseudoRandom(starSeed + 1) * stepDeg));

          const typeIdx = Math.floor(pseudoRandom(starSeed + 3) * spectralTypes.length);
          const type = spectralTypes[typeIdx];

          stars.push({
            ra: sRa,
            dec: sDec,
            mag,
            type,
            id: `star-${normR}-${normD}-${i}`,
          });
        }
      }
    }

    // 2. High-Density Deep-Field Sub-Arcminute Infrared Point Sources (when FOV < 3.0°)
    if (fov < 3.0) {
      const deepCount = Math.floor(Math.min(90, 35 + (3.0 - fov) * 25));
      const deepSeed = (Math.floor(ra * 10) * 31337 + Math.floor(dec * 10) * 1337) % 100000;
      const fovRadius = fov * 0.92;

      for (let j = 0; j < deepCount; j++) {
        const sSeed = deepSeed + j * 97.31;
        const angle = pseudoRandom(sSeed) * Math.PI * 2;
        const dist = Math.sqrt(pseudoRandom(sSeed + 1)) * fovRadius;

        const deltaRa = (Math.cos(angle) * dist) / safeCosDec;
        const sRa = (((ra + deltaRa) % 360) + 360) % 360;
        const sDec = Math.max(-90, Math.min(90, dec + Math.sin(angle) * dist));

        const p = pseudoRandom(sSeed + 2);
        const mag = 10.5 + Math.pow(p, 0.5) * 7.5;
        const isGalaxy = pseudoRandom(sSeed + 3) > 0.88;
        const typeIdx = Math.floor(pseudoRandom(sSeed + 4) * spectralTypes.length);

        stars.push({
          ra: sRa,
          dec: sDec,
          mag,
          type: isGalaxy ? 'Galaxy' : spectralTypes[typeIdx],
          isDeepField: true,
          id: `deep-${j}`,
        });
      }
    }

    // Cache current patch
    starCacheRef.current = {
      ra,
      dec,
      fov,
      stars,
    };

    return stars;
  }, [ra, dec, fov, limitingMag]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId;

    const render = () => {
      const width = canvas.width;
      const height = canvas.height;
      const dpr = window.devicePixelRatio || 1;

      // Cleanly clear full pixel buffer before scaling to prevent ghosting and accumulated antialiasing blur
      ctx.clearRect(0, 0, width, height);

      ctx.save();
      ctx.scale(dpr, dpr);
      const w = width / dpr;
      const h = height / dpr;
      const centerX = Math.round(w / 2);
      const centerY = Math.round(h / 2);
      const pixelsPerDegree = Math.min(w, h) / fov;
      const decRad = (dec * Math.PI) / 180;
      const cosDec = Math.cos(decRad);

      // Label registry for this frame: a label is drawn only if its box is free,
      // and each name is drawn once. Targets nearest the centre claim space first.
      const labelBoxes = [];
      const labelNames = new Set();
      const reserveLabel = (x0, y0, x1, y1, name) => {
        const key = name ? name.toLowerCase() : null;
        if (key && labelNames.has(key)) return false;
        if (labelBoxes.some((b) => x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1])) return false;
        labelBoxes.push([x0, y0, x1, y1]);
        if (key) labelNames.add(key);
        return true;
      };
      // Keep the reticle (ring, compass, "[ TRACKING: … ]" tag) clear, and skip
      // labels that would sit under the HUD controls.
      labelBoxes.push([centerX - 140, centerY - 62, centerX + 140, centerY - 30]);
      labelBoxes.push([centerX - 38, centerY - 38, centerX + 38, centerY + 38]);
      labelBoxes.push([centerX - 80, centerY - 10, centerX - 38, centerY + 10]); // "E" compass mark
      if (w < 640) {
        labelBoxes.push([0, 0, w, 240]);
      } else {
        labelBoxes.push([0, 0, Math.min(540, w), 165]);
        labelBoxes.push([w - 360, 0, w, 100]);
      }
      labelBoxes.push([0, h - 90, w, h]);
      const deferredLabels = [];

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if ('textRendering' in ctx) {
        ctx.textRendering = 'geometricPrecision';
      }

      // 1. Background Void Fill
      if (theme === 'dark') {
        const bgGrad = ctx.createRadialGradient(centerX, centerY, 40, centerX, centerY, Math.max(w, h) * 0.85);
        if (surveyLayer === 'spherex') {
          bgGrad.addColorStop(0, '#040916');
          bgGrad.addColorStop(0.5, '#020610');
          bgGrad.addColorStop(1, '#010206');
        } else if (surveyLayer === 'wise') {
          bgGrad.addColorStop(0, '#10061A');
          bgGrad.addColorStop(0.6, '#06020A');
          bgGrad.addColorStop(1, '#020104');
        } else if (surveyLayer === '2mass') {
          bgGrad.addColorStop(0, '#140A04');
          bgGrad.addColorStop(0.6, '#080402');
          bgGrad.addColorStop(1, '#020100');
        } else {
          bgGrad.addColorStop(0, '#03050C');
          bgGrad.addColorStop(1, '#010205');
        }
        ctx.fillStyle = bgGrad;
      } else {
        const bgGrad = ctx.createLinearGradient(0, 0, w, h);
        bgGrad.addColorStop(0, '#F8FAFC');
        bgGrad.addColorStop(1, '#EDF2F7');
        ctx.fillStyle = bgGrad;
      }
      ctx.fillRect(0, 0, w, h);

      // 2. Real NASA Survey Imagery Layer (Framed Circular Optical Lens)
      if (showRealImagery && nasaImage) {
        ctx.save();
        const imgSizePx = pixelsPerDegree * Math.max(0.1, Math.min(2.5, fov));
        const radius = imgSizePx * 0.48;

        // Circular aperture mask to prevent harsh rectangular edge noise
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
        ctx.clip();

        if (theme === 'dark') {
          ctx.globalAlpha = 0.65;
          ctx.globalCompositeOperation = 'screen';
        } else {
          ctx.globalAlpha = 0.35;
          ctx.globalCompositeOperation = 'multiply';
        }

        ctx.drawImage(nasaImage, centerX - imgSizePx / 2, centerY - imgSizePx / 2, imgSizePx, imgSizePx);
        ctx.restore();

        // Subtle glowing aperture ring
        ctx.save();
        ctx.strokeStyle = theme === 'dark' ? 'rgba(56, 189, 248, 0.45)' : 'rgba(2, 132, 199, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 3. Coordinate Gridlines (Equatorial RA/Dec)
      if (showGrid) {
        ctx.save();
        ctx.strokeStyle = theme === 'dark' ? 'rgba(6, 182, 212, 0.14)' : 'rgba(15, 23, 42, 0.1)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 4]);

        const raStep = fov > 20 ? 15 : fov > 5 ? 2 : fov > 1 ? 0.5 : 0.1;
        const decStep = fov > 20 ? 10 : fov > 5 ? 2 : fov > 1 ? 0.5 : 0.1;

        const safeCosDec = Math.max(0.01, Math.abs(cosDec));
        const halfFovDec = fov * 0.65;
        const minDec = Math.max(-90, dec - halfFovDec);
        const maxDec = Math.min(90, dec + halfFovDec);

        const startDecStep = Math.floor(minDec / decStep);
        const endDecStep = Math.ceil(maxDec / decStep);
        for (let s = startDecStep; s <= endDecStep; s++) {
          const d = s * decStep;
          if (d < -90 || d > 90) continue;
          const y = centerY - (d - dec) * pixelsPerDegree;
          if (y >= 0 && y <= h) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();

            ctx.fillStyle = theme === 'dark' ? 'rgba(6, 182, 212, 0.75)' : 'rgba(15, 23, 42, 0.65)';
            ctx.font = '600 11px "JetBrains Mono", monospace';
            ctx.fillText(`${d >= 0 ? '+' : ''}${d.toFixed(d < 1 && d > -1 ? 2 : 1)}°`, 8, Math.round(y - 4));
          }
        }

        const halfFovRa = Math.min(180, (w / (pixelsPerDegree * safeCosDec)) * 0.65);
        const startRaStep = Math.floor((ra - halfFovRa) / raStep);
        const endRaStep = Math.ceil((ra + halfFovRa) / raStep);

        for (let s = startRaStep; s <= endRaStep; s++) {
          const r = s * raStep;
          const normR = ((r % 360) + 360) % 360;
          const deltaRa = normalizeAngleDiff(normR - ra);

          const x = centerX - deltaRa * pixelsPerDegree * cosDec;
          if (x >= 0 && x <= w) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, h);
            ctx.stroke();

            ctx.fillStyle = theme === 'dark' ? 'rgba(6, 182, 212, 0.75)' : 'rgba(15, 23, 42, 0.65)';
            ctx.font = '600 11px "JetBrains Mono", monospace';
            const hours = (normR / 15).toFixed(1);
            ctx.fillText(`${hours}h`, Math.round(x + 4), Math.round(h - HUD_BOTTOM_PX));
          }
        }
        ctx.restore();
      }

      // 3.5. Constellations & Asterisms (Ursa Major, Orion, Cassiopeia, Ophiuchus, Canis Major, Taurus, Scorpius, etc.)
      if (showConstellations && fov >= 3.5) {
        const constAlpha = Math.min(1.0, (fov - 3.5) / 2.5);
        ctx.save();
        ctx.globalAlpha = constAlpha * (theme === 'dark' ? 0.75 : 0.55);
        ctx.strokeStyle = theme === 'dark' ? '#38BDF8' : '#0284C7';
        ctx.lineWidth = fov > 45 ? 1.6 : 1.4;
        ctx.setLineDash([5, 4]);

        CONSTELLATIONS.forEach((c) => {
          let visibleLineCount = 0;
          let sumX = 0;
          let sumY = 0;

          c.lines.forEach((line) => {
            const deltaRa1 = normalizeAngleDiff(line.from.ra - ra);
            const deltaRa2 = normalizeAngleDiff(line.to.ra - ra);

            // Prevent lines connecting across the 180° meridian in reverse
            if (Math.abs(deltaRa1 - deltaRa2) > 90) return;

            const x1 = centerX - deltaRa1 * pixelsPerDegree * cosDec;
            const y1 = centerY - (line.from.dec - dec) * pixelsPerDegree;

            const x2 = centerX - deltaRa2 * pixelsPerDegree * cosDec;
            const y2 = centerY - (line.to.dec - dec) * pixelsPerDegree;

            if (
              (x1 >= -100 && x1 <= w + 100 && y1 >= -100 && y1 <= h + 100) ||
              (x2 >= -100 && x2 <= w + 100 && y2 >= -100 && y2 <= h + 100)
            ) {
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();

              // Anchor nodes with star names
              ctx.beginPath();
              ctx.arc(x1, y1, fov > 45 ? 2.0 : 2.5, 0, Math.PI * 2);
              ctx.arc(x2, y2, fov > 45 ? 2.0 : 2.5, 0, Math.PI * 2);
              ctx.fillStyle = theme === 'dark' ? '#38BDF8' : '#0284C7';
              ctx.fill();

              if (line.from.name && fov < 40) {
                deferredLabels.push({
                  text: line.from.name,
                  x: Math.round(x1 + 4),
                  y: Math.round(y1 - 4),
                  font: '600 10px "Plus Jakarta Sans", sans-serif',
                  color: theme === 'dark' ? 'rgba(224, 242, 254, 0.85)' : 'rgba(3, 105, 161, 0.85)',
                  alpha: ctx.globalAlpha,
                  key: line.from.name,
                });
              }

              sumX += (x1 + x2) / 2;
              sumY += (y1 + y2) / 2;
              visibleLineCount++;
            }
          });

          // Draw constellation title tag
          if (visibleLineCount > 0) {
            const labelX = sumX / visibleLineCount;
            const labelY = sumY / visibleLineCount;
            if (labelX >= 25 && labelX <= w - 25 && labelY >= 25 && labelY <= h - 25) {
              deferredLabels.push({
                text: c.name.toUpperCase(),
                x: Math.round(labelX),
                y: Math.round(labelY - 10),
                font: fov > 45 ? '700 11px "Plus Jakarta Sans", sans-serif' : '700 12px "Plus Jakarta Sans", sans-serif',
                color: theme === 'dark' ? 'rgba(125, 211, 252, 0.95)' : 'rgba(3, 105, 161, 0.95)',
                alpha: ctx.globalAlpha,
                align: 'center',
                shadow: theme === 'dark' ? '#020617' : '#FFFFFF',
                key: `constellation:${c.name}`,
              });
            }
          }
        });
        ctx.restore();
      }

      // 3.8. SPHEREx Infrared Detector Pixel Grid (When FOV < 0.4°)
      if (fov < 0.4) {
        ctx.save();
        ctx.strokeStyle = theme === 'dark' ? 'rgba(56, 189, 248, 0.12)' : 'rgba(15, 23, 42, 0.08)';
        ctx.lineWidth = 0.8;
        const pixelPitchDeg = 6.2 / 3600; // 6.2 arcsec per pixel
        const pixelPx = pixelPitchDeg * pixelsPerDegree;
        if (pixelPx > 8) {
          const startX = (centerX % pixelPx);
          const startY = (centerY % pixelPx);
          for (let px = startX; px < w; px += pixelPx) {
            ctx.beginPath();
            ctx.moveTo(px, 0);
            ctx.lineTo(px, h);
            ctx.stroke();
          }
          for (let py = startY; py < h; py += pixelPx) {
            ctx.beginPath();
            ctx.moveTo(0, py);
            ctx.lineTo(w, py);
            ctx.stroke();
          }
          ctx.fillStyle = theme === 'dark' ? 'rgba(56, 189, 248, 0.65)' : 'rgba(15, 23, 42, 0.6)';
          ctx.font = '500 10px "JetBrains Mono", monospace';
          ctx.fillText(`SPHEREx detector pixels: 6.2″ (${pixelPx.toFixed(0)} screen px each)`, 14, Math.round(h - HUD_BOTTOM_PX - 16));
        }
        ctx.restore();
      }

      // 4. Render Deterministic Astronomical Starfield
      backgroundStars.forEach((star) => {
        if (star.mag > limitingMag + 0.5) return;

        const deltaRa = normalizeAngleDiff(star.ra - ra);

        const sx = centerX - deltaRa * pixelsPerDegree * cosDec;
        const sy = centerY - (star.dec - dec) * pixelsPerDegree;

        if (sx >= -25 && sx <= w + 25 && sy >= -25 && sy <= h + 25) {
          const depthFade = Math.max(0.1, Math.min(1.0, limitingMag - star.mag));
          const colorDef = SPECTRAL_COLORS[star.type] || SPECTRAL_COLORS.A;
          const starColor = theme === 'dark' ? colorDef.dark : colorDef.light;

          const baseRadius = Math.max(0.8, Math.min(4.8, 5.0 - star.mag * 0.28));

          ctx.beginPath();
          ctx.arc(sx, sy, baseRadius, 0, Math.PI * 2);
          ctx.fillStyle = starColor;
          ctx.globalAlpha = depthFade * (theme === 'dark' ? 0.95 : 0.85);
          ctx.fill();

          if (star.mag < 4.5) {
            const haloGrad = ctx.createRadialGradient(sx, sy, baseRadius, sx, sy, baseRadius * 4.5);
            haloGrad.addColorStop(0, colorDef.glow);
            haloGrad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = haloGrad;
            ctx.globalAlpha = depthFade * 0.7;
            ctx.beginPath();
            ctx.arc(sx, sy, baseRadius * 4.5, 0, Math.PI * 2);
            ctx.fill();

            const spikeLength = Math.max(6, (5.0 - star.mag) * 9 * (fov < 2 ? 1.4 : 1.0));
            drawDiffractionSpikes(ctx, sx, sy, spikeLength, starColor, depthFade * 0.75);
          }
        }
      });
      ctx.globalAlpha = 1.0;

      // 5. Render Curated Catalog Targets, Photorealistic Planets & Benchmark Sources
      let closestTargetToCenter = null;

      const byDistance = allCelestialTargets
        .map((t) => [t, Math.hypot(normalizeAngleDiff(t.ra - ra) * cosDec, t.dec - dec)])
        .sort((a, b) => a[1] - b[1])
        .map(([t]) => t);

      byDistance.forEach((target) => {
        const deltaRa = normalizeAngleDiff(target.ra - ra);

        let currentDeltaRa = deltaRa;
        let currentDec = target.dec;
        const isCurrentlyMover = target.mover && showMoversOverlay;

        if (isCurrentlyMover && isBlinking && blinkEpoch === 'B') {
          currentDeltaRa += target.shiftRa || 0;
          currentDec += target.shiftDec || 0;
        }

        const x = centerX - currentDeltaRa * pixelsPerDegree * cosDec;
        const y = centerY - (currentDec - dec) * pixelsPerDegree;

        if (x >= -120 && x <= w + 120 && y >= -120 && y <= h + 120) {
          // Check proximity to optical center for reticle target lock-on
          const distToCenter = Math.hypot(x - centerX, y - centerY);
          if (distToCenter < 40 && (!closestTargetToCenter || distToCenter < closestTargetToCenter.dist)) {
            closestTargetToCenter = { target, dist: distToCenter, x, y };
          }

          const lowerName = target.name.toLowerCase();
          const isSolar = target.isPlanet || (target.category && (target.category.includes('Solar') || target.category === 'Moon' || target.category === 'Dwarf Planet' || target.category === 'Asteroid' || target.category === 'Comet'));

          // HIGH-MAGNIFICATION TELESCOPIC RESOLVED DISK RENDERING (FOV < 1.8°)
          if (fov < 1.8) {
            if (lowerName.includes('mercury')) {
              const mercR = Math.max(8, Math.min(65, 14 / fov));
              drawMercury(ctx, x, y, mercR, fov, theme);
              drawTargetBadge(ctx, x, y, mercR, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('jupiter')) {
              const jupR = Math.max(14, Math.min(110, 26 / fov));
              drawJupiter(ctx, x, y, jupR, fov, theme);
              drawTargetBadge(ctx, x, y, jupR, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('saturn')) {
              const satR = Math.max(12, Math.min(90, 22 / fov));
              drawSaturn(ctx, x, y, satR, fov, theme);
              drawTargetBadge(ctx, x, y, satR * 1.6, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('mars')) {
              const marsR = Math.max(8, Math.min(75, 15 / fov));
              drawMars(ctx, x, y, marsR, fov, theme);
              drawTargetBadge(ctx, x, y, marsR, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('venus')) {
              const venR = Math.max(9, Math.min(80, 16 / fov));
              drawVenus(ctx, x, y, venR, fov, theme);
              drawTargetBadge(ctx, x, y, venR, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('sun') || lowerName.includes('sol')) {
              const sunR = Math.max(16, Math.min(125, 30 / fov));
              drawSun(ctx, x, y, sunR, fov, theme);
              drawTargetBadge(ctx, x, y, sunR * 1.2, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('earth') && !lowerName.includes('2.0') && !lowerName.includes('cousin')) {
              const earthR = Math.max(10, Math.min(85, 18 / fov));
              drawEarth(ctx, x, y, earthR, fov, theme);
              drawTargetBadge(ctx, x, y, earthR, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('moon') || lowerName.includes('luna')) {
              const moonR = Math.max(12, Math.min(95, 24 / fov));
              drawMoon(ctx, x, y, moonR, fov, theme);
              drawTargetBadge(ctx, x, y, moonR, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('uranus')) {
              const uraR = Math.max(8, Math.min(65, 14 / fov));
              drawUranus(ctx, x, y, uraR, fov, theme);
              drawTargetBadge(ctx, x, y, uraR, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('neptune')) {
              const nepR = Math.max(8, Math.min(65, 14 / fov));
              drawNeptune(ctx, x, y, nepR, fov, theme);
              drawTargetBadge(ctx, x, y, nepR, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('pluto')) {
              const pluR = Math.max(6, Math.min(48, 10 / fov));
              drawPluto(ctx, x, y, pluR, fov, theme);
              drawTargetBadge(ctx, x, y, pluR, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('ceres')) {
              const ceresR = Math.max(7, Math.min(55, 12 / fov));
              drawCeres(ctx, x, y, ceresR, fov, theme);
              drawTargetBadge(ctx, x, y, ceresR, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('titan')) {
              const titanR = Math.max(8, Math.min(65, 14 / fov));
              drawTitan(ctx, x, y, titanR, fov, theme);
              drawTargetBadge(ctx, x, y, titanR, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('europa')) {
              const europaR = Math.max(7, Math.min(55, 12 / fov));
              drawEuropa(ctx, x, y, europaR, fov, theme);
              drawTargetBadge(ctx, x, y, europaR, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('ganymede')) {
              const ganyR = Math.max(8, Math.min(65, 14 / fov));
              drawGanymede(ctx, x, y, ganyR, fov, theme);
              drawTargetBadge(ctx, x, y, ganyR, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('callisto')) {
              const calliR = Math.max(8, Math.min(65, 14 / fov));
              drawCallisto(ctx, x, y, calliR, fov, theme);
              drawTargetBadge(ctx, x, y, calliR, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('enceladus')) {
              const enceR = Math.max(6, Math.min(50, 10 / fov));
              drawEnceladus(ctx, x, y, enceR, fov, theme);
              drawTargetBadge(ctx, x, y, enceR, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('comet') || lowerName.includes('halley')) {
              const cometR = Math.max(8, Math.min(60, 14 / fov));
              drawComet(ctx, x, y, cometR, fov, theme);
              drawTargetBadge(ctx, x, y, cometR, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('planet nine') || lowerName.includes('planet 9') || lowerName.includes('planet x')) {
              const p9R = Math.max(8, Math.min(60, 13 / fov));
              drawPlanetNine(ctx, x, y, p9R, fov, theme);
              drawTargetBadge(ctx, x, y, p9R, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (target.isExoplanet || (target.category && target.category.includes('Exoplanet')) || (target.type && target.type.includes('Exoplanet'))) {
              const exoR = Math.max(10, Math.min(75, 16 / fov));
              drawExoplanetWorld(ctx, x, y, exoR, target, fov, theme);
              drawTargetBadge(ctx, x, y, exoR, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('andromeda') || lowerName.includes('m31')) {
              const m31R = Math.max(18, Math.min(145, 36 / fov));
              drawAndromedaGalaxy(ctx, x, y, m31R, fov, theme);
              drawTargetBadge(ctx, x, y, m31R, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('orion nebula') || lowerName.includes('m42')) {
              const m42R = Math.max(18, Math.min(135, 34 / fov));
              drawOrionNebula(ctx, x, y, m42R, fov, theme);
              drawTargetBadge(ctx, x, y, m42R, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('pleiades') || lowerName.includes('m45')) {
              const pleiR = Math.max(18, Math.min(140, 35 / fov));
              drawPleiadesCluster(ctx, x, y, pleiR, fov, theme);
              drawTargetBadge(ctx, x, y, pleiR, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
            if (lowerName.includes('sagittarius a*') || lowerName.includes('sgr a*')) {
              const sgrR = Math.max(12, Math.min(80, 20 / fov));
              drawSagittariusA(ctx, x, y, sgrR, fov, theme);
              drawTargetBadge(ctx, x, y, sgrR, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
              return;
            }
          }

          // STANDARD OBSERVATORY ALL-SKY / INTERMEDIATE RENDERING
          const colorDef = SPECTRAL_COLORS[target.type] || (isSolar ? SPECTRAL_COLORS.Planet : SPECTRAL_COLORS.A);
          const targetColor = target.mover
            ? theme === 'dark' ? '#F59E0B' : '#D97706'
            : isSolar
              ? theme === 'dark' ? '#38BDF8' : '#0284C7'
              : theme === 'dark' ? colorDef.dark : colorDef.light;

          const baseSize = isSolar
            ? Math.max(4.5, Math.min(9.0, 7.5 - (target.mag || 5) * 0.2))
            : Math.max(2.5, Math.min(6.5, 6.0 - (target.mag || 9) * 0.3));

          // Draw object disk
          ctx.beginPath();
          ctx.arc(x, y, baseSize, 0, Math.PI * 2);
          ctx.fillStyle = targetColor;
          ctx.fill();

          // Planet steady indicator ring (planets do not twinkle)
          if (isSolar) {
            ctx.save();
            ctx.strokeStyle = targetColor;
            ctx.globalAlpha = 0.45;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(x, y, baseSize + 4, 0, Math.PI * 2);
            ctx.stroke();

            // Draw planetary symbol
            const sym = getPlanetarySymbol(target.name);
            ctx.fillStyle = targetColor;
            ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(sym, Math.round(x), Math.round(y - baseSize - 5));
            ctx.restore();
          } else if (target.mag < 3.5) {
            // Bright optical stars get diffraction spikes
            const spikeLen = Math.max(12, (4.5 - target.mag) * 16);
            drawDiffractionSpikes(ctx, x, y, spikeLen, targetColor, 0.85);
          }

          if (isCurrentlyMover) {
            ctx.save();
            ctx.strokeStyle = '#F59E0B';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([3, 2]);

            const pulse = (Math.sin(Date.now() / 180) * 0.5 + 0.5) * 5;
            ctx.beginPath();
            ctx.arc(x, y, baseSize + 7 + pulse, 0, Math.PI * 2);
            ctx.stroke();

            if (target.shiftRa || target.shiftDec) {
              const vectorLengthMult = Math.min(250, pixelsPerDegree * 8);
              const vectorX = x - (target.shiftRa || 0) * vectorLengthMult;
              const vectorY = y - (target.shiftDec || 0) * vectorLengthMult;
              ctx.setLineDash([]);
              ctx.strokeStyle = '#F59E0B';
              ctx.lineWidth = 1.8;
              ctx.beginPath();
              ctx.moveTo(x, y);
              ctx.lineTo(vectorX, vectorY);
              ctx.stroke();

              const angle = Math.atan2(vectorY - y, vectorX - x);
              ctx.fillStyle = '#F59E0B';
              ctx.beginPath();
              ctx.moveTo(vectorX, vectorY);
              ctx.lineTo(vectorX - 6 * Math.cos(angle - Math.PI / 6), vectorY - 6 * Math.sin(angle - Math.PI / 6));
              ctx.lineTo(vectorX - 6 * Math.cos(angle + Math.PI / 6), vectorY - 6 * Math.sin(angle + Math.PI / 6));
              ctx.closePath();
              ctx.fill();
            }
            ctx.restore();
          }

          // Target name and magnitude badge
          drawTargetBadge(ctx, x, y, baseSize, target, theme, isBlinking, blinkEpoch, activeEpoch, reserveLabel);
        }
      });

      // 5.5. Constellation names, drawn last so catalog labels win any collision
      deferredLabels.forEach((l) => {
        ctx.save();
        ctx.font = l.font;
        const tw = ctx.measureText(l.text).width;
        const x0 = l.align === 'center' ? l.x - tw / 2 : l.x;
        if (reserveLabel(x0 - 2, l.y - 11, x0 + tw + 2, l.y + 3, l.key)) {
          ctx.globalAlpha = l.alpha;
          ctx.fillStyle = l.color;
          ctx.textAlign = l.align || 'left';
          if (l.shadow) {
            ctx.shadowColor = l.shadow;
            ctx.shadowBlur = 6;
          }
          ctx.fillText(l.text, l.x, l.y);
        }
        ctx.restore();
      });

      // 6. High-Precision Reticle with Celestial Compass & Target Lock
      const targetLockInfo = closestTargetToCenter
        ? {
          name: closestTargetToCenter.target.name,
          radius: closestTargetToCenter.target.isPlanet ? 26 : 16,
          angularDia:
            closestTargetToCenter.target.name.includes('Mercury')
              ? '11.2″ (Cratered Iron World)'
              : closestTargetToCenter.target.name.includes('Jupiter')
                ? '46.8″ (Giant Oblate Disk)'
                : closestTargetToCenter.target.name.includes('Saturn')
                  ? '18.4″ (Rings 42.1″)'
                  : closestTargetToCenter.target.name.includes('Mars')
                    ? '14.2″ (Terrestrial Disk)'
                    : closestTargetToCenter.target.name.includes('Venus')
                      ? '24.5″ (Cloud Deck)'
                      : closestTargetToCenter.target.name.includes('Sun')
                        ? '32.1′ (Solar Disk)'
                        : closestTargetToCenter.target.name.includes('Moon')
                          ? '31.2′ (Lunar Surface)'
                          : closestTargetToCenter.target.name.includes('Titan')
                            ? '0.8″ (Hazy Orange Atmosphere)'
                            : closestTargetToCenter.target.name.includes('Ceres')
                              ? '0.7″ (Occator Faculae)'
                              : closestTargetToCenter.target.name.includes('Europa')
                                ? '1.0″ (Ice Shell & Lineae)'
                                : closestTargetToCenter.target.isPlanet
                                  ? 'Resolved Disc'
                                  : null,
        }
        : targetName && !targetName.startsWith('Target (')
          ? {
            name: targetName,
            radius: 20,
            angularDia:
              targetName.includes('Mercury')
                ? '11.2″ (Cratered Iron World)'
                : targetName.includes('Jupiter')
                  ? '46.8″ (Giant Oblate Disk)'
                  : targetName.includes('Saturn')
                    ? '18.4″ (Rings 42.1″)'
                    : targetName.includes('Mars')
                      ? '14.2″ (Terrestrial Disk)'
                      : targetName.includes('Venus')
                        ? '24.5″ (Cloud Deck)'
                        : targetName.includes('Sun')
                          ? '32.1′ (Solar Disk)'
                          : targetName.includes('Moon')
                            ? '31.2′ (Lunar Surface)'
                            : null,
          }
          : null;

      drawPrecisionReticle(ctx, centerX, centerY, w, h, fov, theme, targetLockInfo);

      // 7. Telescope Eyepiece Frame Vignette (if toggled)
      if (showEyepieceFrame) {
        const eyepieceRadius = Math.min(w, h) * 0.46;
        drawTelescopeEyepieceMask(ctx, w, h, centerX, centerY, eyepieceRadius, theme);
      }

      ctx.restore();

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [
    ra,
    dec,
    fov,
    showGrid,
    showConstellations,
    surveyLayer,
    isBlinking,
    blinkEpoch,
    theme,
    showMoversOverlay,
    backgroundStars,
    limitingMag,
    activeEpoch,
    showRealImagery,
    nasaImage,
    allCelestialTargets,
    showEyepieceFrame,
  ]);

  // ── Pointer interaction (mouse, pen and touch) ──
  const screenToSky = (x, y, w, h) => {
    const ppd = Math.min(w, h) / fov;
    const safeCosDec = Math.max(0.01, Math.abs(Math.cos((dec * Math.PI) / 180)));
    return {
      ra: (((ra - (x - w / 2) / (ppd * safeCosDec)) % 360) + 360) % 360,
      dec: Math.max(-90, Math.min(90, dec - (y - h / 2) / ppd)),
    };
  };

  const hitTest = (x, y, w, h) => {
    const ppd = Math.min(w, h) / fov;
    const cosDec = Math.cos((dec * Math.PI) / 180);
    for (const target of allCelestialTargets) {
      const sx = w / 2 - normalizeAngleDiff(target.ra - ra) * ppd * cosDec;
      const sy = h / 2 - (target.dec - dec) * ppd;
      if (Math.hypot(x - sx, y - sy) < (target.isPlanet ? 26 : 18)) {
        return { ...target, screenX: x, screenY: y, isBrightAnchor: target.mag < 4.5 };
      }
    }
    for (const star of backgroundStars) {
      if (star.mag > limitingMag + 0.5) continue;
      const sx = w / 2 - normalizeAngleDiff(star.ra - ra) * ppd * cosDec;
      const sy = h / 2 - (star.dec - dec) * ppd;
      if (Math.hypot(x - sx, y - sy) < 12) {
        const id = `J${star.ra.toFixed(2)}${star.dec >= 0 ? '+' : ''}${star.dec.toFixed(2)}`;
        return {
          name: star.isDeepField ? `Infrared source ${id}` : `Field star ${id}`,
          ra: star.ra,
          dec: star.dec,
          mag: star.mag,
          type: star.isDeepField ? 'Infrared source' : `${star.type}-type star`,
          notes: 'Procedurally generated background source (illustrative, not a catalog entry).',
          screenX: x,
          screenY: y,
          isBrightAnchor: star.mag < 4.5,
        };
      }
    }
    return null;
  };

  const localPoint = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top, w: rect.width, h: rect.height };
  };

  const handlePointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!canvasRef.current) return;
    canvasRef.current.setPointerCapture?.(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const [p1, p2] = [...pointersRef.current.values()];
      pinchRef.current = { dist: Math.hypot(p1.x - p2.x, p1.y - p2.y) || 1, fov };
      setIsDragging(false);
      return;
    }
    setIsDragging(true);
    dragInfoRef.current = { startX: e.clientX, startY: e.clientY, startTime: Date.now() };
    setDragStart({ x: e.clientX, y: e.clientY, ra, dec });
  };

  const handlePointerMove = (e) => {
    if (!canvasRef.current) return;
    const { x, y, w, h } = localPoint(e);
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (e.pointerType === 'mouse' && cursorDisplayRef.current) {
      const c = screenToSky(x, y, w, h);
      cursorDisplayRef.current.textContent = `${c.ra.toFixed(4)}°, ${c.dec >= 0 ? '+' : ''}${c.dec.toFixed(4)}°`;
    }

    // Two-finger pinch zoom
    if (pinchRef.current && pointersRef.current.size >= 2) {
      const [p1, p2] = [...pointersRef.current.values()];
      const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y) || 1;
      setFov(pinchRef.current.fov * (pinchRef.current.dist / dist));
      return;
    }

    if (isDragging) {
      const ppd = Math.min(w, h) / fov;
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      const dragCosDec = Math.max(0.01, Math.abs(Math.cos((dragStart.dec * Math.PI) / 180)));
      const newDec = Math.max(-90, Math.min(90, dragStart.dec + dy / ppd));
      const newRa = (dragStart.ra + dx / ppd / dragCosDec + 360) % 360;
      if (Math.hypot(dx, dy) > 4 && !dragRafRef.current) {
        dragRafRef.current = requestAnimationFrame(() => {
          dragRafRef.current = null;
          setPosition(newRa, newDec, targetName);
        });
      }
      if (hoveredStar) setHoveredStar(null);
      return;
    }

    if (e.pointerType === 'mouse') setHoveredStar(hitTest(x, y, w, h));
  };

  const endPointer = (e, cancelled = false) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    if (pointersRef.current.size > 0) return; // still pinching or panning with another finger

    const wasDragging = isDragging;
    setIsDragging(false);
    if (dragRafRef.current) {
      cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }
    if (cancelled || !wasDragging || !canvasRef.current) return;

    const moved = Math.hypot(e.clientX - dragInfoRef.current.startX, e.clientY - dragInfoRef.current.startY);
    const elapsed = Date.now() - dragInfoRef.current.startTime;
    if (moved < 6 && elapsed < 400) {
      // A tap or click: select what is under the pointer, or recentre on empty sky.
      const { x, y, w, h } = localPoint(e);
      const hit = hitTest(x, y, w, h);
      if (hit) {
        setPosition(hit.ra, hit.dec, hit.name);
        setSelectedObject(hit);
        if (e.pointerType !== 'mouse') setHoveredStar(hit);
      } else {
        const c = screenToSky(x, y, w, h);
        setPosition(c.ra, c.dec, null);
        setHoveredStar(null);
      }
    }
  };

  const handleDoubleClick = (e) => {
    if (!canvasRef.current) return;
    const { x, y, w, h } = localPoint(e);
    const hit = hitTest(x, y, w, h);
    setFov(Math.max(0.05, fov * 0.45));
    if (hit) {
      setPosition(hit.ra, hit.dec, hit.name);
      setSelectedObject(hit);
    } else {
      const c = screenToSky(x, y, w, h);
      setPosition(c.ra, c.dec, null);
    }
  };

  // Scale bar: the largest "round" angle that fits in ~22% of the width.
  const scaleBar = useMemo(() => {
    if (!viewSize.w) return null;
    const ppd = Math.min(viewSize.w, viewSize.h) / fov;
    const maxPx = Math.max(60, viewSize.w * 0.22);
    const steps = [1, 2, 5, 10, 20, 30, 60, 120, 300, 600, 1200, 1800, 3600, 7200, 18000, 36000, 72000, 108000];
    let pick = steps[0];
    for (const s of steps) if ((s / 3600) * ppd <= maxPx) pick = s;
    return { px: (pick / 3600) * ppd, label: formatAngle(pick) };
  }, [viewSize, fov]);

  const hoverPos = hoveredStar
    ? {
        left: Math.min(Math.max(8, viewSize.w - 300), Math.max(8, hoveredStar.screenX + 16)),
        top: Math.min(Math.max(8, viewSize.h - 210), Math.max(8, hoveredStar.screenY - 16)),
      }
    : null;

  const surveys = [
    { id: 'spherex', label: 'SPHEREx', desc: 'SPHEREx near-infrared, 102 channels (0.75–5.0 µm)' },
    { id: 'wise', label: 'WISE', desc: 'Wide-field Infrared Survey Explorer (3.4–22 µm)' },
    { id: '2mass', label: '2MASS', desc: 'Two Micron All Sky Survey (J, H, Ks)' },
    { id: 'dss', label: 'DSS', desc: 'Digitized Sky Survey (visible light)' },
  ];

  const fovPresets = [
    { label: '90°', value: 90, tip: 'All-sky dome' },
    { label: '35°', value: 35, tip: 'Whole constellations' },
    { label: '10°', value: 10, tip: 'Wide field' },
    { label: '1.2°', value: 1.2, tip: 'Deep-sky framing' },
    { label: '0.25°', value: 0.25, tip: 'Planetary disks and moons' },
    { label: '0.05°', value: 0.05, tip: 'Highest magnification' },
  ];

  const toggles = [
    { on: showMoversOverlay, onClick: toggleMoversOverlay, icon: Scan, label: 'Mover markers', key: 'M', tip: 'Rings and motion vectors on candidate moving sources.' },
    { on: showGrid, onClick: toggleGrid, icon: Grid, label: 'Coordinate grid', key: 'G', tip: 'J2000 right ascension and declination grid.' },
    { on: showConstellations, onClick: toggleConstellations, icon: Sparkles, label: 'Constellations', key: 'C', tip: 'Constellation figures (shown when the field is wider than 3.5°).' },
    { on: showEyepieceFrame, onClick: () => setShowEyepieceFrame(!showEyepieceFrame), icon: Eye, label: 'Eyepiece mask', tip: 'Circular telescope eyepiece vignette.' },
  ];

  return (
    <div
      data-tour="sky-canvas"
      ref={containerRef}
      className="relative w-full h-full select-none overflow-hidden bg-lab-50 dark:bg-space-950 font-sans"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => endPointer(e)}
        onPointerCancel={(e) => endPointer(e, true)}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') setHoveredStar(null);
        }}
        onDoubleClick={handleDoubleClick}
        tabIndex={0}
        role="img"
        aria-label={`Sky view centred on ${targetName}, field of view ${fov.toFixed(2)} degrees. Drag or use arrow keys to pan, scroll or plus and minus to zoom.`}
        className={`block w-full h-full touch-none outline-none ${isDragging ? 'cursor-grabbing' : 'cursor-crosshair'}`}
      />

      {/* Hover / tap card */}
      {hoveredStar && !isDragging && hoverPos && (
        <div style={hoverPos} className="absolute pointer-events-none z-30 w-[280px] p-3 rounded-2xl surface-raised text-xs animate-in">
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <span className="font-semibold text-[13px] text-slate-900 dark:text-white leading-tight">{hoveredStar.name}</span>
            <span className="badge-ocean shrink-0">{hoveredStar.category || hoveredStar.type || 'Object'}</span>
          </div>
          <div className="space-y-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
            <div>
              {hoveredStar.ra.toFixed(4)}°, {hoveredStar.dec >= 0 ? '+' : ''}
              {hoveredStar.dec.toFixed(4)}°
            </div>
            {Number.isFinite(hoveredStar.mag) && <div>mag {hoveredStar.mag.toFixed(1)}</div>}
            {hoveredStar.diameter_km && <div>Ø {Number(hoveredStar.diameter_km).toLocaleString()} km</div>}
          </div>
          {(hoveredStar.notes || hoveredStar.desc) && (
            <p className="mt-1.5 pt-1.5 border-t border-sand-200 dark:border-white/10 text-[11.5px] leading-snug text-slate-600 dark:text-slate-300 line-clamp-3">
              {hoveredStar.notes || hoveredStar.desc}
            </p>
          )}
          <div className="mt-1.5 text-[11px] font-semibold text-ocean-700 dark:text-ocean-300">Click to centre · double-click to zoom</div>
        </div>
      )}

      {/* ── Top HUD ── */}
      <div className="absolute inset-x-3 top-3 z-10 flex flex-wrap items-start justify-between gap-2 pointer-events-none">
        <div className="flex flex-col items-start gap-2 min-w-0">
          <div data-tour="survey-switcher" className="seg hud pointer-events-auto !bg-white/90 dark:!bg-space-950/75" role="group" aria-label="Survey layer">
            {surveys.map((sv) => (
              <Tooltip key={sv.id} content={sv.desc} tag="SURVEY" position="bottom-right">
                <button type="button" onClick={() => setSurveyLayer(sv.id)} aria-pressed={surveyLayer === sv.id} className="seg-btn !px-2 !py-1 !text-[11.5px]">
                  {sv.label}
                </button>
              </Tooltip>
            ))}
          </div>

          <div className="hud hidden md:flex items-center gap-2.5 px-3 py-1.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
            <span>FOV {fov < 1 ? fov.toFixed(3) : fov.toFixed(2)}°</span>
            <span className="text-slate-300 dark:text-slate-600">|</span>
            <span title="Faintest stars drawn at this zoom">lim {limitingMag.toFixed(1)} mag</span>
            <span className="text-slate-300 dark:text-slate-600">|</span>
            <span className="text-amber-700 dark:text-amber-300">
              CH {activeChannel} · {channelToWavelength(activeChannel).toFixed(2)} µm
            </span>
            {showConstellations && fov < 3.5 && <span className="hidden xl:inline text-slate-400">· zoom out for constellations</span>}
          </div>

          <button type="button" onClick={openNavigator} className="pointer-events-auto hud inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-200 hover:border-amber-500/50">
            <Orbit className="w-3.5 h-3.5 text-amber-500" />
            Planets &amp; systems
          </button>
        </div>

        <div data-tour="sky-controls" className="hud pointer-events-auto ml-auto flex items-center gap-0.5 p-1">
          <Tooltip content="Overlay real survey imagery from NASA SkyView (needs the backend)." tag="REAL SKY" position="bottom-left">
            <button type="button" onClick={() => setShowRealImagery(!showRealImagery)} aria-pressed={showRealImagery} className="seg-btn !px-2 !py-1 !text-[11.5px]">
              <Camera className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isImageryLoading ? 'Loading…' : 'Real sky'}</span>
            </button>
          </Tooltip>
          <Tooltip content="Blink comparator: flip between epoch A and B so moving sources jump while stars stay still." tag="BLINK" shortcut="Space" position="bottom-left">
            <button type="button" onClick={() => setIsBlinking(!isBlinking)} aria-pressed={isBlinking} className="seg-btn seg-btn-amber !px-2 !py-1 !text-[11.5px]">
              {isBlinking ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Blink</span>
              {isBlinking && <span className="font-mono">{blinkEpoch}</span>}
            </button>
          </Tooltip>
          <span className="w-px h-5 mx-0.5 bg-sand-300 dark:bg-white/10" />
          {toggles.map(({ on, onClick, icon: Icon, label, key, tip }) => (
            <Tooltip key={label} content={tip} tag={label.toUpperCase()} shortcut={key} position="bottom-left">
              <button type="button" onClick={onClick} aria-pressed={on} aria-label={label} className="icon-btn">
                <Icon className="w-4 h-4" />
              </button>
            </Tooltip>
          ))}
          <span className="w-px h-5 mx-0.5 bg-sand-300 dark:bg-white/10" />
          <Tooltip content="Zoom in" tag="ZOOM" shortcut="+" position="bottom-left">
            <button type="button" onClick={() => setFov(fov * 0.75)} className="icon-btn" aria-label="Zoom in">
              <ZoomIn className="w-4 h-4" />
            </button>
          </Tooltip>
          <Tooltip content="Zoom out" tag="ZOOM" shortcut="−" position="bottom-left">
            <button type="button" onClick={() => setFov(fov * 1.33)} className="icon-btn" aria-label="Zoom out">
              <ZoomOut className="w-4 h-4" />
            </button>
          </Tooltip>
          <Tooltip content="Reset to the standard 1.2° field" tag="RESET" position="bottom-left">
            <button type="button" onClick={() => setFov(1.2)} className="icon-btn" aria-label="Reset zoom">
              <Crosshair className="w-4 h-4" />
            </button>
          </Tooltip>
        </div>
      </div>

      {/* ── Bottom HUD ── */}
      <div className="absolute inset-x-3 bottom-3 z-10 flex items-end justify-between gap-2 pointer-events-none">
        <div className="hud px-3 py-2 min-w-0 max-w-[40%] hidden sm:block">
          {scaleBar && (
            <div className="flex items-center gap-2 font-mono text-[11px] text-slate-700 dark:text-slate-200">
              <span className="relative h-2 border-x-2 border-b-2 border-ocean-600 dark:border-ocean-300" style={{ width: `${scaleBar.px}px` }} aria-hidden="true" />
              <span>{scaleBar.label}</span>
            </div>
          )}
          <div className="mt-1 text-[11.5px] font-semibold text-slate-900 dark:text-white truncate hidden md:block">{targetName}</div>
        </div>

        <div className="seg hud pointer-events-auto !bg-white/90 dark:!bg-space-950/75 mx-auto sm:mx-0" role="group" aria-label="Field of view presets">
          {fovPresets.map((p) => (
            <button key={p.label} type="button" title={p.tip} onClick={() => setFov(p.value)} aria-pressed={Math.abs(fov - p.value) / p.value < 0.03} className="seg-btn !px-2 !py-1 font-mono !text-[11.5px]">
              {p.label}
            </button>
          ))}
        </div>

        <div className="hud px-3 py-2 font-mono text-[11px] text-slate-500 dark:text-slate-400 hidden lg:block">
          <span className="text-slate-400">cursor </span>
          <span ref={cursorDisplayRef} className="text-slate-700 dark:text-slate-200">
            {ra.toFixed(4)}°, {dec >= 0 ? '+' : ''}
            {dec.toFixed(4)}°
          </span>
        </div>
      </div>
    </div>
  );
}
