import { useEffect, useRef, useState } from 'react';
import { CardMedia } from './Media.jsx';
import { SanguineCover, BillSnagLogo } from './Sanguine.jsx';

const finePointer = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

function Scene({ project, visible }) {
  if (project.scene === 'sanguine') return <SanguineCover play={visible} />;
  if (project.scene === 'billsnag') {
    return (
      <span className="slab__brand">
        <BillSnagLogo size={44} />
      </span>
    );
  }
  return <CardMedia media={project.media} paused={!visible} />;
}

// One graded slab. Cards overlap in a row on desktop; hover or focus lifts a
// card to the front. The foil follows the cursor; nothing tilts.
function Slab({ project, onOpen, up }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  const g = project.graded;

  useEffect(() => {
    const el = ref.current;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.1 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const onMove = (e) => {
    if (!finePointer()) return;
    const el = ref.current;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--fx', `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
    el.style.setProperty('--fy', `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
  };

  return (
    <button
      type="button"
      ref={ref}
      className={`slab${up ? ' is-up' : ''}${visible ? '' : ' is-offscreen'}${g.light ? ' slab--light' : ''}`}
      onPointerMove={onMove}
      onClick={() => onOpen(project)}
      aria-label={`${project.short}: ${g.grade}. Open field notes`}
    >
      <span className="slab__grade">
        <span className="slab__event">{g.event}</span>
        <span className="slab__mark">{g.grade}</span>
      </span>
      <span className="slab__face" style={{ '--tone': g.tone }}>
        <span className="slab__foil" aria-hidden="true" />
        <span className="slab__top">
          <span className="slab__no">No. {g.no}</span>
          {g.logo && <img className="slab__logo" src={g.logo} alt="" aria-hidden="true" />}
        </span>
        <span className={`slab__scene${project.scene ? ` slab__scene--${project.scene}` : ''}`}>
          <Scene project={project} visible={visible} />
        </span>
        <span className="slab__name">{project.short}</span>
        <span className="slab__metric">
          <strong>{project.metric.value}</strong> {project.metric.label}
        </span>
      </span>
    </button>
  );
}

// Width of one card, in columns: the others peek out from under it.
const SPREAD = 3.2;

// The hand of best-work cards that sits beside About Me. The pulled card's
// column opens to a full card's width and the rest close to strips, so the
// cards either side of it stay in view instead of hiding underneath.
export default function BestHand({ items, onOpen }) {
  const n = items.length;
  const [up, setUp] = useState(-1);
  const wide = up >= 0 ? up : n - 1; // at rest the last card lies open
  // Pick by position in the layout the hand is heading to: the open column
  // is SPREAD strips wide. Moving off either side of it opens the neighbour
  // under the pointer, so a sweep left or right never stalls or flickers.
  const pick = (e) => {
    if (e.pointerType !== 'mouse' || !finePointer() || window.innerWidth <= 960) return;
    const r = e.currentTarget.getBoundingClientRect();
    const col = r.width / (n - 1 + SPREAD);
    let x = e.clientX - r.left;
    let i = 0;
    for (; i < n - 1; i++) {
      const w = i === wide ? SPREAD * col : col;
      if (x < w) break;
      x -= w;
    }
    if (i !== up) setUp(i);
  };
  const cols = items.map((_, i) => (i === wide ? `minmax(0, ${SPREAD}fr)` : 'minmax(0, 1fr)')).join(' ');
  return (
    <div className="best" id="best-work">
      <div className="best__head">
        <h3 className="best__title">Best work</h3>
        <p className="best__sub">
          <span className="best__hint--hover">Hover to pull one out</span>
          <span className="best__hint--touch">Swipe, tap one to open</span>
        </p>
      </div>
      <div
        className="best__grid"
        onPointerMove={pick}
        onPointerLeave={() => setUp(-1)}
        style={{ '--spread': SPREAD, '--n': n, gridTemplateColumns: cols }}
      >
        {items.map((p, i) => (
          <Slab project={p} onOpen={onOpen} up={i === up} key={p.title} />
        ))}
      </div>
    </div>
  );
}
