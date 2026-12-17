import { useEffect, useRef, useState } from 'react';

// Load intro: concentric rings on cream paper warp like liquid, swell past the
// edges of the screen, and leave bare paper. The overlay then fades while the
// page underneath fades in. Plays once per browser session; skipped under
// reduced motion; a click or key skips it.

const SEEN_KEY = 'intro-seen';
const DURATION = 2300; // ms, rings + wipe
const FADE = 550; // ms, overlay out / page in

// Each group is a ring stack drawn from the outside in.
const GROUPS = [
  { cx: 50, cy: 50, rings: ['#1b1b1b', '#f1ece0', '#2c4a9a', '#f1ece0', '#8d8a83', '#f1ece0', '#1b1b1b', '#f1ece0', '#d9472b', '#f1ece0', '#1b1b1b', '#f1ece0'], r: 34 },
  { cx: 14, cy: 16, rings: ['#1b1b1b', '#f1ece0', '#8d8a83', '#f1ece0', '#2c4a9a'], r: 13 },
  { cx: 87, cy: 14, rings: ['#1b1b1b', '#f1ece0', '#2c4a9a'], r: 11 },
  { cx: 12, cy: 86, rings: ['#1b1b1b', '#f1ece0', '#8d8a83', '#f1ece0', '#2c4a9a'], r: 14 },
  { cx: 88, cy: 85, rings: ['#1b1b1b', '#f1ece0', '#1b1b1b', '#f1ece0'], r: 12 },
];

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function shouldPlayIntro() {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  try {
    return !sessionStorage.getItem(SEEN_KEY);
  } catch {
    return true;
  }
}

export default function Intro({ onReveal, onDone }) {
  const turbRef = useRef(null);
  const dispRef = useRef(null);
  const groupRef = useRef(null);
  const [phase, setPhase] = useState('rings'); // rings → fading → gone
  const skipRef = useRef(false);

  useEffect(() => {
    try {
      sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      /* private mode: fine, it just replays */
    }
    let raf = 0;
    const start = performance.now();

    const tick = (now) => {
      const elapsed = skipRef.current ? DURATION : now - start;
      const t = Math.min(1, elapsed / DURATION);
      // Warp grows, then calms as the rings leave the screen.
      const warp = Math.sin(Math.min(1, t * 1.25) * Math.PI) * 26;
      turbRef.current?.setAttribute('baseFrequency', `${0.012 + Math.sin(now / 900) * 0.003} ${0.016 + Math.cos(now / 1100) * 0.003}`);
      turbRef.current?.setAttribute('seed', String(Math.floor(now / 1400) % 3));
      dispRef.current?.setAttribute('scale', warp.toFixed(2));
      // Rings hold, then the center stack swells until its cream core fills the
      // screen, which leaves bare paper behind.
      const grow = t < 0.3 ? 0 : ease((t - 0.3) / 0.7);
      groupRef.current?.setAttribute('transform', `translate(50 50) scale(${Math.pow(22, grow).toFixed(3)}) translate(-50 -50)`);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setPhase('fading');
        onReveal?.();
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [onReveal]);

  useEffect(() => {
    if (phase !== 'fading') return;
    const t = setTimeout(() => {
      setPhase('gone');
      onDone?.();
    }, FADE);
    return () => clearTimeout(t);
  }, [phase, onDone]);

  useEffect(() => {
    const skip = () => (skipRef.current = true);
    window.addEventListener('keydown', skip);
    return () => window.removeEventListener('keydown', skip);
  }, []);

  if (phase === 'gone') return null;

  return (
    <div
      className={`intro${phase === 'fading' ? ' is-fading' : ''}`}
      style={{ '--intro-fade': `${FADE}ms` }}
      onClick={() => (skipRef.current = true)}
      aria-hidden="true"
    >
      <svg className="intro__svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">
        <defs>
          <filter id="intro-warp" x="-20%" y="-20%" width="140%" height="140%">
            <feTurbulence ref={turbRef} type="fractalNoise" baseFrequency="0.012 0.016" numOctaves="2" seed="0" result="noise" />
            <feDisplacementMap ref={dispRef} in="SourceGraphic" in2="noise" scale="0" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
        <g filter="url(#intro-warp)">
          <g ref={groupRef}>
            {GROUPS.map((g, gi) =>
              g.rings.map((color, i) => (
                <circle key={`${gi}-${i}`} cx={g.cx} cy={g.cy} r={g.r * (1 - i / (g.rings.length + 0.6))} fill={color} />
              )),
            )}
          </g>
        </g>
      </svg>
    </div>
  );
}
