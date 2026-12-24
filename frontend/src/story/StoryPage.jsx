import React, { useEffect, useRef } from 'react';
import { ArrowRight, Pause, Play, Telescope } from 'lucide-react';
import { SpherexFilm, CHAPTERS } from './film/spherex';
import { mountFilm } from './film/player';

const DARK = { bg: [11, 30, 38], paper: [17, 44, 56], ink: [222, 233, 234], accent: [77, 174, 162], accent2: [240, 178, 64], dark: true };
const LIGHT = { bg: [250, 246, 240], paper: [255, 252, 247], ink: [24, 44, 50], accent: [32, 101, 94], accent2: [176, 104, 8], dark: false };
const FONT = '"Plus Jakarta Sans", system-ui, sans-serif';
const fx = (a, b, c = 2, d = 2) => `${a},${b},${c},${d}`;

const COPY = {
  labels: {
    sun: 'Sunlight',
    orbit: 'Polar orbit over the day-night line',
    craft: 'SPHEREx',
    shields: 'Three nested cone shields',
    telescope: 'Telescope',
    panel: 'Solar panel',
    arrays: 'Six detector arrays',
    star: 'One star, a new channel at each step',
    water: 'Water ice',
    co2: 'CO₂ ice',
    co: 'CO ice',
    axis: 'Wavelength, microns',
    strip: 'This orbit’s strip',
    map: 'The whole sky, every six months',
  },
};

export default function StoryPage() {
  const rootRef = useRef(null);
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const paperRef = useRef(null);

  useEffect(() => {
    const isDark = () => document.documentElement.classList.contains('dark');
    const film = new SpherexFilm(canvasRef.current, paperRef.current, isDark() ? DARK : LIGHT, FONT, COPY);
    let last = -1;
    const unmount = mountFilm({
      root: rootRef.current,
      stage: stageRef.current,
      chapters: CHAPTERS.map((c) => c.p),
      seconds: 56,
      hooks: {
        resize: (w, h, dpr) => film.resize(w, h, dpr),
        draw: (p) => {
          last = p;
          film.draw(p);
        },
      },
    });
    const mo = new MutationObserver(() => {
      film.sheet.setPalette(isDark() ? DARK : LIGHT);
      if (last >= 0) film.draw(last);
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => {
      unmount();
      mo.disconnect();
    };
  }, []);

  const side = 'absolute inset-x-4 sm:inset-x-6 lg:inset-x-auto lg:left-[max(24px,calc((100vw-1200px)/2+24px))] lg:w-[400px]';
  const cap = `${side} bottom-[84px] lg:bottom-auto lg:top-1/2 lg:-translate-y-1/2`;
  const card = 'rounded-2xl bg-sand-50/85 dark:bg-space-950/80 backdrop-blur-md p-5 lg:bg-transparent lg:dark:bg-transparent lg:backdrop-blur-none lg:p-0';
  const kicker = 'text-sm font-semibold text-ocean-600 dark:text-ocean-300';
  const h2 = 'mt-1.5 font-display text-[26px] sm:text-[34px] font-bold leading-[1.1] tracking-tight text-slate-900 dark:text-white';
  const body = 'mt-3 text-[15px] leading-relaxed text-slate-600 dark:text-slate-300';
  const btn = 'inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm sm:text-base font-semibold transition-colors';

  return (
    <div className="min-h-screen bg-sand-50 text-slate-900 dark:bg-space-950 dark:text-white">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-sand-300 bg-sand-50/90 px-4 backdrop-blur-xl dark:border-white/10 dark:bg-space-950/90 sm:px-6">
        <a href="./" className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-ocean-500/30 bg-ocean-500/15 text-ocean-600 dark:text-ocean-300">
            <Telescope className="h-4 w-4" />
          </span>
          <span className="font-display text-[17px] font-extrabold">PhotonX</span>
        </a>
        <a href="./" className="inline-flex items-center gap-1.5 rounded-lg bg-ocean-500 px-3 py-1.5 text-sm font-semibold text-white hover:bg-ocean-600 dark:bg-ocean-400 dark:text-space-950">
          Open the observatory <ArrowRight className="h-4 w-4" />
        </a>
      </header>

      <section ref={rootRef} className="relative h-[820vh]" aria-label="How SPHEREx maps the sky, as you scroll">
        <div ref={stageRef} className="sticky top-14 h-[calc(100svh-3.5rem)] overflow-hidden">
          <canvas ref={paperRef} className="absolute inset-0 h-full w-full" aria-hidden />
          <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden />
          <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 hidden w-[44%] bg-gradient-to-r from-sand-50 via-sand-50/85 to-transparent dark:from-space-950 dark:via-space-950/85 lg:block" />

          <div data-fx={fx(-1, -1, 0.06, 0.1)} className={`${side} top-[6%] lg:top-1/2 lg:w-[520px] lg:-translate-y-1/2`}>
            <p className={kicker}>NASA SPHEREx, launched March 2025</p>
            <h1 className="mt-3 font-display text-[34px] font-bold leading-[1.05] tracking-tight sm:text-[48px] lg:text-[54px]" style={{ textWrap: 'balance' }}>
              How SPHEREx maps the sky in 102 infrared colours
            </h1>
            <p className="mt-4 max-w-[460px] text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg">
              Scroll to follow the telescope from its orbit to the finished all-sky map. Then open the data yourself in PhotonX.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a href="./" className={`${btn} bg-ocean-500 text-white hover:bg-ocean-600 dark:bg-ocean-400 dark:text-space-950 dark:hover:bg-ocean-300`}>
                Open the observatory <ArrowRight className="h-4 w-4" />
              </a>
              <button type="button" data-play data-label="the story" className={`${btn} border border-sand-300 bg-white text-slate-800 hover:border-ocean-400 dark:border-white/15 dark:bg-space-900 dark:text-white`}>
                <span className="fk-off inline-flex items-center gap-2">
                  <Play className="h-4 w-4" /> Play
                </span>
                <span className="fk-on inline-flex items-center gap-2">
                  <Pause className="h-4 w-4" /> Pause
                </span>
              </button>
            </div>
          </div>

          <div data-fx={fx(0.165, 0.19, 0.3, 0.33)} className={cap}>
            <div className={card}>
              <p className={kicker}>Telescope</p>
              <h2 className={h2}>A small telescope kept very cold.</h2>
              <p className={body}>
                Infrared light is heat, so the telescope has to be colder than anything it looks at. Three nested cone-shaped shields block the warmth of the Sun and Earth, and the spacecraft always points away from Earth.
              </p>
            </div>
          </div>

          <div data-fx={fx(0.335, 0.36, 0.465, 0.49)} className={cap}>
            <div className={card}>
              <p className={kicker}>Filters</p>
              <h2 className={h2}>Each detector sees a rainbow of filters.</h2>
              <p className={body}>
                Six detector arrays sit behind filters whose colour changes from one edge to the other, 17 steps each. As the telescope steps across the sky, a star lands on a new step every time.
              </p>
            </div>
          </div>

          <div data-fx={fx(0.495, 0.52, 0.61, 0.635)} className={cap}>
            <div className={card}>
              <p className={kicker}>102 colours</p>
              <h2 className={h2}>Every point on the sky gets a spectrum.</h2>
              <p className={body}>
                Six arrays times 17 steps gives 102 channels from 0.75 to 5 microns. Dips in a spectrum show what the light passed through: water, carbon dioxide and carbon monoxide ice in cold clouds.
              </p>
            </div>
          </div>

          <div data-fx={fx(0.64, 0.665, 0.77, 0.795)} className={cap}>
            <div className={card}>
              <p className={kicker}>Scanning</p>
              <h2 className={h2}>One strip of sky per orbit.</h2>
              <p className={body}>
                The orbit runs over the poles, along the line between day and night. Each pass sweeps a ring of sky, and as Earth travels round the Sun the ring turns a little every day.
              </p>
            </div>
          </div>

          <div data-fx={fx(0.8, 0.825, 0.935, 0.955)} className={cap}>
            <div className={card}>
              <p className={kicker}>The map</p>
              <h2 className={h2}>The whole sky, every six months.</h2>
              <p className={body}>
                After half a year the strips join into a complete map in all 102 colours. Comparing one map with the next shows what has moved or changed, which is how PhotonX looks for nearby moving objects.
              </p>
            </div>
          </div>

          <div data-fx={fx(0.955, 0.975)} className={cap}>
            <div className={card}>
              <p className={kicker}>Explore</p>
              <h2 className={h2}>Look through it yourself.</h2>
              <p className={body}>
                PhotonX opens the sky in the browser. Pick a target, step through the 102 channels, read its spectrum and blink two survey passes to spot motion.
              </p>
              <div className="mt-5">
                <a href="./" className={`${btn} bg-ocean-500 text-white hover:bg-ocean-600 dark:bg-ocean-400 dark:text-space-950`}>
                  Open the observatory <ArrowRight className="h-4 w-4" />
                </a>
              </div>
            </div>
          </div>

          <div className="absolute inset-x-0 bottom-0">
            <div className="mx-auto flex max-w-[1200px] items-center gap-4 px-4 pb-4 sm:px-6 sm:pb-5">
              <button
                type="button"
                data-play
                data-label="the story"
                className="grid h-8 w-8 flex-none place-items-center rounded-full border border-sand-300 bg-white/80 text-slate-800 hover:border-ocean-400 aria-pressed:text-ocean-600 dark:border-white/15 dark:bg-space-900/80 dark:text-white"
              >
                <Play className="fk-off h-3.5 w-3.5" />
                <Pause className="fk-on h-3.5 w-3.5" />
              </button>
              <div className="relative flex-1">
                <div className="relative h-[3px] overflow-hidden rounded-full bg-sand-300/80 dark:bg-white/15">
                  <div data-bar className="absolute inset-0 origin-left scale-x-0 bg-ocean-500 dark:bg-ocean-300" />
                </div>
                <span data-head aria-hidden className="absolute left-0 top-1/2 -ml-[5px] -mt-[5px] h-[10px] w-[10px] rounded-full bg-ocean-500 ring-4 ring-ocean-500/20 dark:bg-ocean-300" />
                <div className="absolute inset-x-0 -top-[26px]">
                  {CHAPTERS.map((c, i) => (
                    <button
                      key={c.t}
                      type="button"
                      data-chap
                      data-seek={c.p + 0.004}
                      className="sx-chap absolute -translate-x-1/2 whitespace-nowrap px-1 text-[12px] font-semibold"
                      style={{ left: `${c.p * 100}%` }}
                      aria-label={`Jump to ${c.t}`}
                    >
                      <span className={i === 0 || i === CHAPTERS.length - 1 ? '' : 'max-md:hidden'}>{c.t}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-sand-300 px-4 py-8 text-sm text-slate-500 dark:border-white/10 dark:text-slate-400 sm:px-6">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3">
          <span>PhotonX, built for the NASA Space Apps Challenge 2026. SPHEREx data courtesy of NASA/JPL-Caltech and IRSA.</span>
          <a href="./" className="font-semibold text-ocean-600 hover:underline dark:text-ocean-300">
            Open the observatory
          </a>
        </div>
      </footer>
    </div>
  );
}
