import { useEffect, useRef, useState } from 'react';
import { asset } from './asset.js';
import { BillCard, Pipeline } from './BillSnag.jsx';

// Imgur transcodes any animated gif to mp4 for the .mp4 direct link — that's
// the version that actually plays. Fall back to the static image chain only
// if the video never loads (e.g. the source wasn't animated to begin with).
const IMG_EXTS = ['gif', 'jpg', 'png', 'webp'];

function SanguineMedia({ id, alt }) {
  const [useVideo, setUseVideo] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const vid = useRef(null);

  // Low Power Mode blocks autoplay; the GIF version still animates.
  useEffect(() => {
    const v = vid.current;
    if (!useVideo || !v) return;
    v.muted = true;
    v.play()?.catch((err) => err?.name === 'NotAllowedError' && setUseVideo(false));
  }, [useVideo]);

  if (useVideo) {
    return (
      <video
        ref={vid}
        className="sanguine__media-img"
        src={`https://i.imgur.com/${id}.mp4`}
        autoPlay
        loop
        muted
        playsInline
        onError={() => setUseVideo(false)}
      />
    );
  }

  if (failed) return null;
  return (
    <img
      className="sanguine__media-img"
      src={`https://i.imgur.com/${id}.${IMG_EXTS[attempt]}`}
      alt={alt}
      loading="lazy"
      onError={() => {
        setAttempt((a) => {
          if (a + 1 >= IMG_EXTS.length) {
            setFailed(true);
            return a;
          }
          return a + 1;
        });
      }}
    />
  );
}

// Real screenshots dropped into a MacBook frame cut from the community mockup
// asset — see public/platforms/macframe.svg for the bezel piece.
function MacFrame({ id, alt }) {
  return (
    <div className="sanguine__macframe">
      <img className="sanguine__macframe-bezel" src={asset('/platforms/macframe.svg')} alt="" aria-hidden="true" />
      <div className="sanguine__macframe-screen">
        <SanguineMedia id={id} alt={alt} />
      </div>
    </div>
  );
}

const PLATFORMS = [
  { name: 'Windows', icon: asset('/platforms/windows.svg') },
  { name: 'Mac', icon: asset('/platforms/mac.svg') },
  { name: 'Linux', icon: asset('/platforms/linux.svg') },
  { name: 'Android', icon: asset('/platforms/android.svg') },
  { name: 'iOS', icon: asset('/platforms/ios.svg') },
];

function PlatformRow() {
  const [flagged, setFlagged] = useState(null);

  useEffect(() => {
    if (flagged === null) return;
    const t = setTimeout(() => setFlagged(null), 1600);
    return () => clearTimeout(t);
  }, [flagged]);

  return (
    <div className="sanguine__platforms">
      <p className="sanguine__platforms-title">Planned availability: est. 2027</p>
      <ul className="sanguine__platform-list">
        {PLATFORMS.map((p, i) => (
          <li key={p.name}>
            <button
              type="button"
              className={`sanguine__platform${flagged === i ? ' is-flagged' : ''}`}
              onClick={() => setFlagged(i)}
            >
              <img src={p.icon} alt="" aria-hidden="true" className="sanguine__platform-icon" />
            </button>
            <span className="sanguine__platform-name">{flagged === i ? 'Not available' : p.name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Sanguine's official cover, rebuilt from its own layers (paper, sleeve,
// flower). The flower slides out of the sleeve like a record and settles
// where it sits on the real cover. `out` holds it out; `play` lets touch
// screens (no hover) slide it out once the card is on screen.
export function SanguineCover({ play = false, out = false }) {
  return (
    <span className={`sgcover${play ? ' is-playing' : ''}${out ? ' is-out' : ''}`} role="img" aria-label="Sanguine cover: a flower sliding out of a record sleeve">
      <img className="sgcover__bg" src={asset('/projects/sanguine/bg.webp')} alt="" draggable="false" />
      <img className="sgcover__flower" src={asset('/projects/sanguine/flower.webp')} alt="" draggable="false" />
      <img className="sgcover__sleeve" src={asset('/projects/sanguine/sleeve.webp')} alt="" draggable="false" />
    </span>
  );
}

// BillSnag's mark as billsnag.com shows it: the app icon (a receipt with one
// line highlighted and circled in pen) and the "Bill" + highlighted "Snag" wordmark.
export function BillSnagLogo({ size = 28 }) {
  return (
    <span className="bslogo">
      <img className="bslogo__icon" src={asset('/projects/billsnag-icon.svg')} width={size} height={size} alt="" aria-hidden="true" />
      <span className="bslogo__word">
        Bill<span className="bslogo__mark">Snag</span>
      </span>
    </span>
  );
}

// Plays the modal's entrance animations one frame after mount.
function useArrived() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    // Two frames, so the start state is painted before the change.
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => setOn(true));
    });
    return () => cancelAnimationFrame(id);
  }, []);
  return on;
}

function useTween(run, duration = 1600) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!run) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setV(1);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      setV(1 - Math.pow(1 - t, 3));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run, duration]);
  return v;
}

export function BillSnagHero() {
  const on = useArrived();
  return (
    <div className={`xhero xhero--billsnag bs-stage${on ? ' is-active' : ''}`}>
      <BillCard />
    </div>
  );
}

export function SanguineHero() {
  const on = useArrived();
  return (
    <div className="xhero xhero--sanguine">
      <SanguineCover out={on} />
    </div>
  );
}

export function BillSnagNotes() {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { threshold: 0.3 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  const progress = useTween(seen);
  return (
    <div className="xnotes">
      <p>
        BillSnag reads a hospital bill line by line against your insurance statement (EOB) and flags the charges you may
        not owe. If it finds money, a real person on our team calls the billing office.
      </p>
      <p>
        I co-founded it and built the web app in Next.js, TypeScript, and Supabase. It's live now in an invite-only test in
        Los Angeles and Dallas–Fort Worth.
      </p>
      <h3 className="xnotes__h">Three steps. You only do the first.</h3>
      <div className="bs-stage is-active" ref={ref}>
        <Pipeline progress={progress} />
      </div>
      <p>
        The part I built sits behind step 2. Claude Haiku copies each printed line into a validated schema and rejects
        uploads it can't read. Then a TypeScript rules engine runs 8 billing-error checks: EOB mismatches, charges billed
        before insurance paid, duplicate and unbundled CPT codes, facility fees, preventive care billed to you,
        provider-fault denials, and follow-up visits billed inside a procedure's global period. All 8 checks are covered
        by 19 unit tests.
      </p>
      <a className="link cert-view" href="https://billsnag.com" target="_blank" rel="noreferrer">
        Visit billsnag.com <span className="cert-view__arrow">→</span>
      </a>
    </div>
  );
}

const FEATURES = [
  ['A smarter shuffle', "Spotify plays it safe with tracks it already knows you like. Sanguine uses machine learning to pick what you'd want next based on what's actually playing."],
  ['Advanced playlists', 'Playlists that evolve on their own: daily refreshes and rules-based lists that change with you.'],
  ['Ambient soundscapes', 'Handpicked tracks from smaller artists, or describe a vibe like "tennis in Monaco" and get a soundscape back.'],
  ['Podcasts', 'A minimal, beautiful player built just for podcasts.'],
  ['Autonaming your library', 'Drop in a folder of messy files and audio fingerprinting fills in track, artist, and album art.'],
  ['Autogenerated playlists', 'Built straight from the music you already have, no manual curation required.'],
  ['Crossfade', 'Transition from one track to the next like a DJ would, with no dead air.'],
  ['Radio stations', 'Stations from all over the world, including a selection handpicked by us.'],
  ['Automix a folder', 'Point it at a "2010s" folder of yearly playlists and it pulls from every one into a new mix.'],
  ['And many more', "There's plenty more under the hood; this is just what's ready to show."],
];

export function SanguineNotes() {
  return (
    <div className="xnotes">
      <p className="xnotes__credit">By Mahir Abdullah and Ajmain Zahin</p>
      <p>
        Sanguine is, in simple terms, a music app made for the future. It's built to fix the things the big platforms get
        wrong. It starts as a music player first: give it your files and it just plays, built around ambient soundscapes,
        podcasts, and every integration Sanguine offers. Eventually it brings the smaller music apps and sites into one
        place, with the best features of each.
      </p>
      <div className="xnotes__mac">
        <MacFrame id="BX3WFzL" alt="Sanguine homepage" />
      </div>
      <h3 className="xnotes__h">Every feature, rebuilt from scratch.</h3>
      <ul className="xnotes__features">
        {FEATURES.map(([t, d]) => (
          <li key={t}>
            <strong>{t}</strong>
            <span>{d}</span>
          </li>
        ))}
      </ul>
      <PlatformRow />
    </div>
  );
}
