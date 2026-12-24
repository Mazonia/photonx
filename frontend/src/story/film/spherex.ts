/**
 * How SPHEREx maps the sky, as a scroll film: the orbit over the day-night line, the spacecraft
 * and its cone shields, the six filtered detector arrays, a 102-channel spectrum with ice
 * absorption, the strip-by-strip scan, and the all-sky map that results every six months.
 * Each scene sits at the origin at its own scale; the camera moves while scenes dissolve.
 */
import { Sheet, type CameraKey, type Palette, type RGB, type V3, add, bump, clamp, cross, dot, ease, hash, lerp, mix, mul, norm, rgba, seg, smooth, sub } from './sheet';

export const CHAPTERS = [
  { p: 0.02, t: 'Orbit' },
  { p: 0.2, t: 'Telescope' },
  { p: 0.37, t: 'Filters' },
  { p: 0.53, t: '102 colours' },
  { p: 0.68, t: 'Scanning' },
  { p: 0.83, t: 'The map' },
  { p: 0.975, t: 'Explore' },
];

const KEYS: [number, CameraKey][] = [
  [0, { target: [0, 0, 0], yaw: -38, pitch: 16, dist: 17, fov: 40, ox: 0.16, oyN: 0.16 }],
  [0.12, { target: [0, 0, 0], yaw: -26, pitch: 12, dist: 15, fov: 40, ox: 0.16 }],
  [0.19, { target: [0, 1.25, 0], yaw: 30, pitch: 14, dist: 7.6, fov: 40, ox: 0.16 }],
  [0.3, { target: [0, 1.25, 0], yaw: 62, pitch: 22, dist: 7.0, fov: 40, ox: 0.16 }],
  [0.37, { target: [0, 0, 0.1], yaw: 0, pitch: 52, dist: 6.6, fov: 40, ox: 0.16 }],
  [0.46, { target: [0, 0, 0.1], yaw: 8, pitch: 58, dist: 6.3, fov: 40, ox: 0.16 }],
  [0.53, { target: [0, 1.2, 0], yaw: 0, pitch: 4, dist: 8.2, fov: 40, ox: 0.16 }],
  [0.61, { target: [0, 1.2, 0], yaw: -6, pitch: 6, dist: 8.0, fov: 40, ox: 0.16 }],
  [0.68, { target: [0, 0, 0], yaw: 24, pitch: 20, dist: 15, fov: 40, ox: 0.16 }],
  [0.775, { target: [0, 0, 0], yaw: 64, pitch: 26, dist: 15, fov: 40, ox: 0.16 }],
  [0.835, { target: [0, 0, 0], yaw: 0, pitch: 0, dist: 8.6, fov: 40, ox: 0.16 }],
  [1, { target: [0, 0, 0], yaw: 0, pitch: 0, dist: 9.4, fov: 40, ox: 0.16 }],
];

/** Scene visibility: fade in over [a,b], out over [c,d]. */
const V = {
  earth: [-1, -1, 0.13, 0.165],
  craft: [0.15, 0.18, 0.31, 0.34],
  focal: [0.33, 0.36, 0.47, 0.5],
  spec: [0.49, 0.52, 0.615, 0.64],
  scan: [0.63, 0.66, 0.775, 0.8],
  map: [0.79, 0.82, 2, 2],
} as const;

const SUN: V3 = [-1, 0, 0];
const BANDS: [number, number][] = [
  [0.75, 1.09],
  [1.1, 1.62],
  [1.63, 2.41],
  [2.42, 3.82],
  [3.83, 4.41],
  [4.42, 5.0],
];

/** False colour for an infrared wavelength in microns (blue at 0.75, red at 5). */
function wlColour(um: number, pal: Palette): RGB {
  const t = clamp((Math.log(um) - Math.log(0.75)) / (Math.log(5) - Math.log(0.75)));
  const stops: RGB[] = pal.dark
    ? [
        [96, 165, 250],
        [77, 174, 162],
        [234, 196, 84],
        [240, 120, 80],
      ]
    : [
        [37, 99, 200],
        [32, 128, 118],
        [196, 140, 20],
        [200, 70, 40],
      ];
  const x = t * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  return mix(stops[i], stops[i + 1], x - i);
}

/** Smooth 3D value noise in 0..1. */
function noise3(x: number, y: number, z: number) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    zi = Math.floor(z);
  const xf = x - xi,
    yf = y - yi,
    zf = z - zi;
  const u = xf * xf * (3 - 2 * xf),
    v = yf * yf * (3 - 2 * yf),
    w = zf * zf * (3 - 2 * zf);
  const h = (a: number, b: number, c: number) => hash(a * 127.1 + b * 311.7 + c * 74.7);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(
    l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v),
    w,
  );
}

/** Ice-absorbed starlight: a falling continuum with water, CO2 and CO ice bands. */
function flux(um: number) {
  const cont = 1.65 * Math.pow(um / 0.75, -0.55) + 0.15;
  const g = (c: number, w: number, d: number) => d * Math.exp(-0.5 * ((um - c) / w) ** 2);
  return cont * (1 - g(3.05, 0.17, 0.62) - g(4.27, 0.035, 0.55) - g(4.67, 0.03, 0.4) - g(2.0, 0.05, 0.08));
}

/** The 102 channel centres (17 per band, log-spaced), matching src/lib/spherex.js. */
const CHANNELS: number[] = BANDS.flatMap(([a, b]) => Array.from({ length: 17 }, (_, i) => a * Math.pow(b / a, (i + 0.5) / 17)));

export interface StoryCopy {
  labels: {
    sun: string;
    orbit: string;
    craft: string;
    shields: string;
    telescope: string;
    panel: string;
    arrays: string;
    star: string;
    water: string;
    co2: string;
    co: string;
    axis: string;
    strip: string;
    map: string;
  };
}

export class SpherexFilm {
  sheet: Sheet;
  private tex = document.createElement('canvas');

  constructor(
    canvas: HTMLCanvasElement,
    paper: HTMLCanvasElement,
    pal: Palette,
    font: string,
    private copy: StoryCopy,
  ) {
    this.sheet = new Sheet(canvas, paper, pal, { font, light: [-0.6, 0.6, 0.5] });
  }

  resize(w: number, h: number, dpr: number) {
    this.sheet.resize(w, h, dpr);
  }

  draw(p: number) {
    const s = this.sheet;
    s.begin();
    s.camera(Sheet.camAt(KEYS, p));
    const vis = (k: keyof typeof V) => bump(p, ...V[k]);
    const e = vis('earth'),
      c = vis('craft'),
      f = vis('focal'),
      sp = vis('spec'),
      sc = vis('scan'),
      m = vis('map');
    if (e > 0.01) this.orbitScene(p, e);
    if (c > 0.01) this.craftScene(p, c);
    if (f > 0.01) this.focalScene(p, f);
    if (sp > 0.01) this.spectrumScene(p, sp);
    if (sc > 0.01) this.scanScene(p, sc);
    if (m > 0.01) this.mapScene(p, m);
  }

  /* ── helpers ── */

  /** Camera basis vectors in world space (right, up, forward). */
  private basis() {
    const s = this.sheet;
    const E = s.eye;
    const c = [s.toCam(add(E, [1, 0, 0])), s.toCam(add(E, [0, 1, 0])), s.toCam(add(E, [0, 0, 1]))];
    const r: V3 = [c[0][0], c[1][0], c[2][0]];
    const u: V3 = [c[0][1], c[1][1], c[2][1]];
    const f: V3 = [c[0][2], c[1][2], c[2][2]];
    return { r, u, f };
  }

  /** A shaded globe with procedural land, lit from SUN, turned by `spin` radians. */
  private globe(c: V3, R: number, alpha: number, spin: number, land = true) {
    const s = this.sheet;
    const q = s.P(c);
    if (!q || alpha <= 0.01) return;
    const r = s.scaleAt(c, R);
    if (r < 2) return;
    const N = Math.max(48, Math.min(220, Math.round(r * 0.9)));
    const t = this.tex;
    if (t.width !== N) {
      t.width = N;
      t.height = N;
    }
    const g = t.getContext('2d')!;
    const img = g.createImageData(N, N);
    const d = img.data;
    const { r: rx, u: ux, f: fx } = this.basis();
    const pal = s.pal;
    const ocean = pal.dark ? mix(pal.paper, pal.accent, 0.35) : mix(pal.paper, pal.accent, 0.22);
    const ground = pal.dark ? mix(pal.paper, pal.ink, 0.28) : mix(pal.paper, pal.ink, 0.3);
    const night = pal.dark ? mix(pal.bg, pal.paper, 0.4) : mix(pal.paper, pal.ink, 0.55);
    const cs = Math.cos(spin),
      sn = Math.sin(spin);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = (i + 0.5) / N * 2 - 1,
          y = 1 - (j + 0.5) / N * 2;
        const rr = x * x + y * y;
        const k = (j * N + i) * 4;
        if (rr > 1) {
          d[k + 3] = 0;
          continue;
        }
        const z = Math.sqrt(1 - rr);
        const n: V3 = [rx[0] * x + ux[0] * y - fx[0] * z, rx[1] * x + ux[1] * y - fx[1] * z, rx[2] * x + ux[2] * y - fx[2] * z];
        const lit = clamp(dot(n, SUN) * 3 + 0.5);
        let col: RGB = ocean;
        if (land) {
          const nx = n[0] * cs - n[2] * sn,
            nz = n[0] * sn + n[2] * cs;
          const v = noise3(nx * 1.9 + 3, n[1] * 1.9, nz * 1.9) * 0.7 + noise3(nx * 5 + 9, n[1] * 5, nz * 5) * 0.3;
          if (v > 0.54) col = ground;
          if (Math.abs(n[1]) > 0.9) col = mix(col, pal.paper, 0.6);
        }
        const limb = 0.75 + 0.25 * z;
        const cc = mix(night, col, lit);
        d[k] = cc[0] * (pal.dark ? 1 : limb + 0.25 * (1 - limb) * 1);
        d[k + 1] = cc[1] * (pal.dark ? 1 : limb + 0.25 * (1 - limb));
        d[k + 2] = cc[2] * (pal.dark ? 1 : limb + 0.25 * (1 - limb));
        d[k + 3] = 255 * clamp((1 - Math.sqrt(rr)) * N * 0.5);
      }
    }
    g.putImageData(img, 0, 0);
    const ctx = s.ctx;
    ctx.globalAlpha = alpha;
    ctx.drawImage(t, q[0] - r, q[1] - r, r * 2, r * 2);
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = rgba(pal.ink);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(q[0], q[1], r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /** Polyline with the parts hidden behind a sphere (centre c, radius R) left out or faint. */
  private aroundSphere(pts: V3[], c: V3, R: number, o: { alpha: number; width?: number; color?: RGB; back?: number; dash?: number[]; t?: number }) {
    const s = this.sheet;
    const v = norm(sub(s.eye, c));
    const hidden = (P: V3) => {
      const d = sub(P, c);
      const along = dot(d, v);
      const perp = sub(d, mul(v, along));
      return along < 0 && Math.hypot(perp[0], perp[1], perp[2]) < R;
    };
    let run: V3[] = [];
    let state: boolean | null = null;
    const n = Math.max(2, Math.round(pts.length * (o.t ?? 1)));
    const flushRun = () => {
      if (run.length > 1) s.line(run, { alpha: state ? o.alpha * (o.back ?? 0) : o.alpha, width: o.width, color: o.color, dash: state ? [3, 5] : o.dash });
    };
    for (let i = 0; i < n; i++) {
      const h = hidden(pts[i]);
      if (state === null) state = h;
      if (h !== state) {
        run.push(pts[i]);
        flushRun();
        run = [pts[i]];
        state = h;
      } else run.push(pts[i]);
    }
    flushRun();
  }

  /** Lines of latitude and longitude on a sphere, front side firm, back side faint. */
  private graticule(c: V3, R: number, alpha: number, lat = 6, lon = 12) {
    const s = this.sheet;
    const v = norm(sub(s.eye, c));
    const draw = (pts: V3[]) => {
      let run: V3[] = [];
      let front: boolean | null = null;
      const out = (fr: boolean) => run.length > 1 && s.line(run, { alpha: alpha * (fr ? 0.35 : 0.1), width: 0.7 });
      for (const P of pts) {
        const fr = dot(sub(P, c), v) > 0;
        if (front === null) front = fr;
        if (fr !== front) {
          run.push(P);
          out(front);
          run = [P];
          front = fr;
        } else run.push(P);
      }
      if (front !== null) out(front);
    };
    for (let i = 1; i < lat; i++) {
      const a = -Math.PI / 2 + (Math.PI * i) / lat;
      const y = Math.sin(a) * R,
        rr = Math.cos(a) * R;
      draw(Sheet.ring(add(c, [0, y, 0]), [rr, 0, 0], [0, 0, rr], 72));
    }
    for (let j = 0; j < lon; j++) {
      const b = (Math.PI * j) / lon;
      draw(Sheet.ring(c, [Math.cos(b) * R, 0, Math.sin(b) * R], [0, R, 0], 72));
    }
  }

  private onQuad(o: V3, ux: V3, uy: V3, w: number, h: number, alpha: number, fn: (ctx: CanvasRenderingContext2D) => void) {
    const s = this.sheet;
    if (alpha <= 0.01) return;
    const a = s.P(o),
      b = s.P(add(o, ux)),
      c = s.P(add(o, uy));
    if (!a || !b || !c) return;
    const ctx = s.ctx;
    const d = s.dpr;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.setTransform((d * (b[0] - a[0])) / w, (d * (b[1] - a[1])) / w, (d * (c[0] - a[0])) / h, (d * (c[1] - a[1])) / h, d * a[0], d * a[1]);
    fn(ctx);
    ctx.restore();
    ctx.setTransform(d, 0, 0, d, 0, 0);
  }

  /* ── 1. Earth and the orbit over the day-night line ── */

  private orbitScene(p: number, a: number) {
    const s = this.sheet;
    const R = 4;
    const L = this.copy.labels;
    // Sunlight from the left
    const sunA = a * smooth(seg(p, -0.02, 0.05));
    for (let k = -3; k <= 3; k++) {
      const y = k * 1.6;
      s.seg([-16, y, -2], [-6.5, y, -2], { alpha: 0.35 * sunA, width: 0.9, color: s.pal.accent2 });
      s.line([add([-7.1, y, -2], [0, 0.25, 0]), [-6.5, y, -2], add([-7.1, y, -2], [0, -0.25, 0])], { alpha: 0.5 * sunA, width: 0.9, color: s.pal.accent2 });
    }
    const sq = s.P([-12, 5.6, -2]);
    if (sq) s.note(L.sun, sq[0], sq[1], sunA, 13, 'center', s.pal.accent2, 600);

    this.globe([0, 0, 0], R, a, p * 9);
    // Polar orbit in the plane of the day-night line (y-z plane)
    const Ro = 4.55;
    const ring = Sheet.ring([0, 0, 0], [0, 0, Ro], [0, Ro, 0], 140);
    const to = ease(seg(p, 0.0, 0.06));
    this.aroundSphere(ring, [0, 0, 0], R, { alpha: 0.9 * a, width: 1.3, color: s.pal.accent, back: 0.35, t: lerp(0.08, 1, to) });
    // The spacecraft running round it
    const th = 0.6 + p * 26;
    const P: V3 = [0, Math.sin(th) * Ro, Math.cos(th) * Ro];
    s.dot(P, 4, s.pal.accent, a);
    const q = s.P(P);
    if (q) {
      const ctx = s.ctx;
      ctx.globalAlpha = a;
      ctx.fillStyle = rgba(s.pal.paper);
      ctx.strokeStyle = rgba(s.pal.ink);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(q[0], q[1], 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    const la = a * smooth(seg(p, 0.03, 0.07));
    s.callout(P, L.craft, 46, -34, la, s.pal.accent);
    s.callout([0, Ro * Math.sin(2.3), Ro * Math.cos(2.3)], L.orbit, -60, 40, la * smooth(seg(p, 0.05, 0.09)));
  }

  /* ── 2. The spacecraft ── */

  private frustum(base: V3, r0: number, r1: number, h: number, o: { alpha: number; tone?: number; t?: number }) {
    const s = this.sheet;
    const n = 28;
    const b = Sheet.ring(base, [r0, 0, 0], [0, 0, r0], n);
    const top = Sheet.ring(add(base, [0, h, 0]), [r1, 0, 0], [0, 0, r1], n);
    for (let i = 0; i < n; i++) s.face([b[i], b[i + 1], top[i + 1], top[i]], { alpha: o.alpha * 0.55, tone: o.tone ?? 0.85, edges: false, t: o.t });
    s.later(() => {
      s.line(top, { alpha: o.alpha * 0.9, width: 1, t: o.t });
      s.line(b, { alpha: o.alpha * 0.5, width: 0.8, t: o.t });
      const v = norm(sub(s.eye, base));
      const side = norm(cross([0, 1, 0], v));
      for (const k of [1, -1]) s.seg(add(base, mul(side, r0 * k)), add(base, add([0, h, 0], mul(side, r1 * k))), { alpha: o.alpha * 0.9, width: 1, t: o.t });
    });
  }

  private craftScene(p: number, a: number) {
    const s = this.sheet;
    const L = this.copy.labels;
    const t = ease(seg(p, 0.15, 0.24));
    // Bus
    s.cylinder([0, 0, 0], [0, 0.5, 0], 0.62, { sides: 6, tone: 0.6, alpha: a, t });
    // Solar panel on a short arm
    s.box([0.6, 0.16, -0.05], [0.9, 0.22, 0.05], { tone: 0.55, alpha: a, t });
    const panel = smooth(seg(p, 0.19, 0.24)) * a;
    s.box([0.9, 0.12, -0.8], [2.6, 0.17, 0.8], { tone: 0.42, alpha: panel, t: panel });
    s.later(() => {
      for (let k = 1; k < 6; k++) {
        const x = 0.9 + (1.7 * k) / 6;
        s.seg([x, 0.175, -0.8], [x, 0.175, 0.8], { alpha: panel * 0.5, width: 0.6, over: 0 });
      }
      for (let k = 1; k < 4; k++) {
        const z = -0.8 + (1.6 * k) / 4;
        s.seg([0.9, 0.175, z], [2.6, 0.175, z], { alpha: panel * 0.5, width: 0.6, over: 0 });
      }
    });
    // Telescope inside the shields
    s.cylinder([0, 0.5, 0], [0, 1.2, 0], 0.3, { tone: 0.5, alpha: a, t, sides: 14 });
    // Three nested cone shields
    const sh = [
      [0.68, 1.1, 1.55],
      [0.82, 1.38, 1.8],
      [0.96, 1.66, 2.05],
    ];
    sh.forEach(([r0, r1, h], i) => {
      const ti = ease(seg(p, 0.17 + i * 0.02, 0.23 + i * 0.02));
      this.frustum([0, 0.5, 0], r0, r1, h, { alpha: a * ti, tone: 0.9 - i * 0.04, t: ti });
    });
    s.flush();
    const la = a * smooth(seg(p, 0.21, 0.25));
    s.callout([1.66 * 0.71, 2.55, 1.66 * 0.71], L.shields, 60, -40, la, s.pal.accent);
    s.callout([0, 1.7, 0.3], L.telescope, -70, -20, la);
    s.callout([2.3, 0.17, 0.7], L.panel, 40, 40, la * panel);
    // Starlight coming in
    const inA = a * smooth(seg(p, 0.24, 0.28));
    for (let k = -1; k <= 1; k++) s.seg([k * 0.18, 6, 0], [k * 0.18, 1.75, 0], { alpha: inA * 0.7, color: s.pal.accent2, width: 1, dash: [6, 5], dashOffset: -p * 900 });
  }

  /* ── 3. Six detector arrays behind graded filters ── */

  private focalScene(p: number, a: number) {
    const s = this.sheet;
    const pal = s.pal;
    const L = this.copy.labels;
    // Mounting plate
    s.box([-2.4, -0.12, -1.8], [2.4, 0, 1.9], { tone: 0.55, alpha: a });
    const W = 1.3,
      gap = 0.2;
    const cells: { o: V3; band: number }[] = [];
    for (let row = 0; row < 2; row++)
      for (let col = 0; col < 3; col++) {
        const x = -((3 * W + 2 * gap) / 2) + col * (W + gap);
        const z = row === 0 ? -1.62 : 0.25;
        cells.push({ o: [x, 0.04, z], band: row * 3 + col });
      }
    for (const c of cells) s.box([c.o[0], 0, c.o[2]], [c.o[0] + W, 0.04, c.o[2] + W], { tone: 0.35, alpha: a });
    s.flush();
    const fill = seg(p, 0.35, 0.44);
    cells.forEach(({ o, band }) => {
      const [lo, hi] = BANDS[band];
      const k = clamp(fill * 6 - band);
      this.onQuad(o, [W, 0, 0], [0, 0, W], 170, 170, a * k, (ctx) => {
        for (let i = 0; i < 17; i++) {
          const wl = lo * Math.pow(hi / lo, (i + 0.5) / 17);
          ctx.fillStyle = rgba(wlColour(wl, pal), pal.dark ? 0.75 : 0.7);
          ctx.fillRect(0, (170 / 17) * i, 170, 170 / 17 + 0.5);
          ctx.fillStyle = rgba(pal.dark ? [0, 0, 0] : [255, 255, 255], 0.18);
          ctx.fillRect(0, (170 / 17) * (i + 1) - 1, 170, 1);
        }
      });
      const lab = s.P([o[0] + W / 2, 0.04, o[2] + W + 0.15]);
      if (lab) s.note(`${lo.toFixed(2)}–${hi.toFixed(2)} µm`, lab[0], lab[1], a * k, 12, 'center', undefined, 600);
    });
    // A star stepping across the filter of the first array: a new channel at every pointing
    const st = seg(p, 0.4, 0.47);
    if (st > 0) {
      const o = cells[1].o;
      const step = Math.min(16, Math.floor(st * 17));
      const P: V3 = [o[0] + W * 0.55, 0.06, o[2] + (W / 17) * (step + 0.5)];
      s.dot(P, 5, pal.dark ? [255, 255, 255] : pal.ink, a);
      s.callout(P, L.star, 70, -30, a * smooth(seg(st, 0, 0.15)), pal.accent);
    }
    s.callout([cells[2].o[0] + W, 0.04, cells[2].o[2]], L.arrays, 50, -40, a * smooth(seg(p, 0.37, 0.4)));
  }

  /* ── 4. The spectrum ── */

  private spectrumScene(p: number, a: number) {
    const s = this.sheet;
    const pal = s.pal;
    const L = this.copy.labels;
    const X = (um: number) => -3.2 + ((um - 0.75) / (5 - 0.75)) * 6.4;
    const Y = (f: number) => f * 1.15;
    // Axes
    s.seg([-3.3, 0, 0], [3.4, 0, 0], { alpha: a * 0.85, width: 1 });
    s.seg([-3.3, 0, 0], [-3.3, 2.6, 0], { alpha: a * 0.6, width: 0.9 });
    for (let um = 1; um <= 5; um++) {
      s.seg([X(um), 0, 0], [X(um), -0.08, 0], { alpha: a * 0.8, width: 0.9, over: 0 });
      const q = s.P([X(um), -0.28, 0]);
      if (q) s.small(`${um}`, q[0], q[1], a, 12, 'center');
    }
    const ax = s.P([0, -0.62, 0]);
    if (ax) s.small(L.axis, ax[0], ax[1], a * 0.8, 12, 'center');
    // Band shading behind the points
    BANDS.forEach(([lo, hi], i) => {
      s.wash(
        [
          [X(lo), 0, -0.01],
          [X(hi), 0, -0.01],
          [X(hi), 2.5, -0.01],
          [X(lo), 2.5, -0.01],
        ],
        wlColour((lo + hi) / 2, pal),
        a * (i % 2 ? 0.05 : 0.09),
      );
    });
    // 102 measurements arriving left to right
    const k = seg(p, 0.5, 0.6);
    const n = Math.round(k * CHANNELS.length);
    const pts: V3[] = CHANNELS.slice(0, n).map((um) => [X(um), Y(flux(um)), 0]);
    if (pts.length > 1) s.line(pts, { alpha: a * 0.55, width: 0.9 });
    pts.forEach((P, i) => {
      const q = s.P(P);
      if (!q) return;
      const ctx = s.ctx;
      ctx.globalAlpha = a;
      ctx.fillStyle = rgba(wlColour(CHANNELS[i], pal));
      ctx.beginPath();
      ctx.arc(q[0], q[1], 3.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    });
    const lab = (um: number, text: string, dy: number) => {
      const shown = n > CHANNELS.findIndex((c) => c >= um) + 2;
      if (!shown) return;
      s.callout([X(um), Y(flux(um)) - 0.04, 0], text, 0.0001, dy, a * smooth(seg(p, 0.55, 0.58)), pal.accent);
    };
    lab(3.05, L.water, 46);
    lab(4.27, L.co2, 64);
    lab(4.67, L.co, 38);
  }

  /* ── 5. Scanning the sky, strip by strip ── */

  private scanScene(p: number, a: number) {
    const s = this.sheet;
    const pal = s.pal;
    const SR = 4.4;
    const k = seg(p, 0.65, 0.77);
    this.graticule([0, 0, 0], SR, a, 6, 12);
    // Painted strips: great circles through the poles, turning as Earth goes round the Sun
    const strips = 36;
    const done = k * strips;
    for (let i = 0; i < Math.ceil(done); i++) {
      const lon = (Math.PI * i) / strips;
      const w = (Math.PI / strips) * 0.55;
      const al = a * clamp(done - i) * (pal.dark ? 0.085 : 0.075);
      for (const side of [0, Math.PI]) {
        const m1: V3[] = [],
          m2: V3[] = [];
        for (let j = 0; j <= 24; j++) {
          const lat = -Math.PI / 2 + (Math.PI * j) / 24;
          const at = (l: number): V3 => [Math.cos(lat) * Math.cos(l + side) * SR, Math.sin(lat) * SR, Math.cos(lat) * Math.sin(l + side) * SR];
          m1.push(at(lon - w));
          m2.push(at(lon + w));
        }
        s.wash([...m1, ...m2.reverse()], wlColour(0.8 + (i / strips) * 4, pal), al);
      }
    }
    // Earth in the middle and the current scan circle
    this.globe([0, 0, 0], 1.05, a, p * 30);
    const lon = (Math.PI * Math.min(done, strips - 0.01)) / strips;
    const circ = Sheet.ring([0, 0, 0], [Math.cos(lon) * SR, 0, Math.sin(lon) * SR], [0, SR, 0], 120);
    s.line(circ, { alpha: a * 0.9, color: pal.accent, width: 1.4 });
    const Ro = 1.35;
    const orb = Sheet.ring([0, 0, 0], [Math.cos(lon) * Ro, 0, Math.sin(lon) * Ro], [0, Ro, 0], 80);
    this.aroundSphere(orb, [0, 0, 0], 1.05, { alpha: a * 0.8, color: pal.accent, width: 1, back: 0.3 });
    const th = p * 140;
    const P: V3 = [Math.cos(lon) * Math.cos(th) * Ro, Math.sin(th) * Ro, Math.sin(lon) * Math.cos(th) * Ro];
    const look = add(P, mul(norm(P), SR - Ro));
    s.seg(P, look, { alpha: a * 0.6, color: pal.accent2, width: 1, dash: [4, 4] });
    s.dot(look, 5, pal.accent2, a);
    s.callout(add([0, 0, 0], [Math.cos(lon) * SR * 0.7, SR * 0.71, Math.sin(lon) * SR * 0.7]), this.copy.labels.strip, 50, -40, a * smooth(seg(p, 0.67, 0.7)), pal.accent);
  }

  /* ── 6. The all-sky map ── */

  private mapScene(p: number, a: number) {
    const s = this.sheet;
    const pal = s.pal;
    const Wm = 6.4,
      Hm = 3.2;
    const reveal = ease(seg(p, 0.8, 0.9));
    this.onQuad([-Wm / 2, Hm / 2, 0], [Wm, 0, 0], [0, -Hm, 0], 640, 320, a, (ctx) => {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(320, 160, 318, 158, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = rgba(pal.dark ? mix(pal.bg, pal.paper, 0.5) : mix(pal.paper, pal.ink, 0.06));
      ctx.fillRect(0, 0, 640, 320);
      // Reveal in vertical strips, as the scan fills it in
      ctx.beginPath();
      const n = 36;
      for (let i = 0; i < n; i++) {
        const kk = clamp(reveal * n - i);
        if (kk <= 0) break;
        const x = (640 / n) * i;
        ctx.rect(x, 160 - 160 * kk, 640 / n + 0.6, 320 * kk);
      }
      ctx.clip();
      // The Milky Way as it falls across an equatorial all-sky map
      for (let w = 0; w < 3; w++) {
        ctx.beginPath();
        for (let x = 0; x <= 640; x += 8) {
          const y = 160 + Math.sin(((x - 120) / 640) * Math.PI * 2) * 105;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = rgba(wlColour([1.2, 2.5, 4.2][w], pal), pal.dark ? 0.22 : 0.2);
        ctx.lineWidth = [46, 26, 12][w];
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      // Sources, coloured by their brightest channel
      for (let i = 0; i < 900; i++) {
        const x = hash(i * 1.7) * 640,
          gy = 160 + Math.sin(((x - 120) / 640) * Math.PI * 2) * 105;
        const near = hash(i * 9.1) < 0.55;
        const y = near ? gy + (hash(i * 3.3) - 0.5) * 70 : hash(i * 5.5) * 320;
        const r = 0.6 + hash(i * 2.2) ** 3 * 2.4;
        ctx.fillStyle = rgba(wlColour(0.8 + hash(i * 4.4) * 4.1, pal), 0.55 + hash(i) * 0.4);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      // Outline and grid
      ctx.strokeStyle = rgba(pal.ink, 0.75);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(320, 160, 318, 158, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = rgba(pal.ink, 0.14);
      ctx.lineWidth = 1;
      for (let i = 1; i < 6; i++) {
        const y = (320 / 6) * i;
        const half = 318 * Math.sqrt(1 - ((y - 160) / 158) ** 2);
        ctx.beginPath();
        ctx.moveTo(320 - half, y);
        ctx.lineTo(320 + half, y);
        ctx.stroke();
      }
      for (let i = 1; i < 6; i++) {
        const k = (i / 6) * 2 - 1;
        ctx.beginPath();
        ctx.ellipse(320, 160, Math.abs(k) * 318, 158, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    });
    const q = s.P([0, -Hm / 2 - 0.4, 0]);
    if (q) s.note(this.copy.labels.map, q[0], q[1], a * smooth(seg(p, 0.86, 0.9)), 13, 'center', pal.accent, 600);
  }
}
