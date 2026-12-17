import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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
function Slab({ project, onOpen, up, i, carried }) {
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
      data-i={i}
      className={`slab${up ? ' is-up' : ''}${carried ? ' is-carried' : ''}${visible ? '' : ' is-offscreen'}${g.light ? ' slab--light' : ''}`}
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
// How long a card takes to slide one place while the hand reorders.
const SLIDE_MS = 420;

// The hand of best-work cards that sits beside About Me. The pulled card's
// column opens to a full card's width and the rest close to strips, so the
// cards either side of it stay in view instead of hiding underneath.
export default function BestHand({ items, onOpen }) {
  const n = items.length;
  const [up, setUp] = useState(-1);
  // Hold a card to pick it up (mouse or finger), carry it anywhere, and
  // drop it on another card's place to reorder the hand. Elsewhere it
  // flies back to its slot.
  const [order, setOrder] = useState(() => items.map((_, i) => i));
  const [carry, setCarry] = useState(-1); // item index being carried
  const gridRef = useRef(null);
  const drag = useRef(null);
  const carriedPos = carry >= 0 ? order.indexOf(carry) : -1;
  // The open column: the carried card's empty slot, else the hovered card,
  // else (at rest) the last card.
  const wide = carriedPos >= 0 ? carriedPos : up >= 0 ? up : n - 1;

  // Pick by position in the layout the hand is heading to: the open column
  // is SPREAD strips wide. Moving off either side of it opens the neighbour
  // under the pointer, so a sweep left or right never stalls or flickers.
  const pick = (e) => {
    if (carry >= 0 || e.pointerType !== 'mouse' || !finePointer() || window.innerWidth <= 960) return;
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

  // Cards slide to their new places when the order changes, instead of
  // jumping: remember where each was, then play the move from there.
  const before = useRef(null);
  const snapshot = () => {
    const m = new Map();
    gridRef.current?.querySelectorAll('.slab').forEach((el) => m.set(el.dataset.i, el.getBoundingClientRect()));
    before.current = m;
  };
  useLayoutEffect(() => {
    const m = before.current;
    before.current = null;
    if (!m || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gridRef.current?.querySelectorAll('.slab').forEach((el) => {
      const a = m.get(el.dataset.i);
      if (!a) return;
      const b = el.getBoundingClientRect();
      const dx = a.left - b.left;
      const dy = a.top - b.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }], {
        duration: SLIDE_MS,
        easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
      });
    });
  }, [order]);

  const lift = (el, idx, x, y) => {
    const r = el.getBoundingClientRect();
    const clone = el.cloneNode(true);
    clone.classList.remove('is-up', 'is-carried');
    clone.classList.add('slab-carry');
    clone.setAttribute('aria-hidden', 'true');
    clone.removeAttribute('data-i');
    Object.assign(clone.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    document.body.appendChild(clone);
    requestAnimationFrame(() => clone.classList.add('is-lifted'));
    drag.current = { clone, idx, gx: x - r.left, gy: y - r.top, before: order, x, y, raf: 0 };
    // On phones the hand is a scrolling row: near either side of the screen
    // it scrolls along so cards off screen can be reached.
    const edge = () => {
      const d = drag.current;
      if (!d) return;
      const g = gridRef.current;
      const v = d.x < 44 ? -6 : d.x > window.innerWidth - 44 ? 6 : 0;
      if (v && g && g.scrollWidth > g.clientWidth) {
        g.scrollLeft += v;
        carryTo(d.x, d.y);
      }
      d.raf = requestAnimationFrame(edge);
    };
    drag.current.raf = requestAnimationFrame(edge);
    document.body.classList.add('is-dragging');
    setCarry(idx);
    // Letting go mustn't also open the card.
    const eat = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    };
    drag.current.eat = eat;
    window.addEventListener('click', eat, true);
  };

  const carryTo = (x, y) => {
    const d = drag.current;
    if (!d) return;
    d.x = x;
    d.y = y;
    d.clone.style.left = `${x - d.gx}px`;
    d.clone.style.top = `${y - d.gy}px`;
    // Where the card should go. Desktop: the hand's width split into equal
    // places, so every place, the last included, is reachable without
    // leaving the hand (the open layout shifts as cards move, so hit-testing
    // the narrow strips left the far end out of reach). Phones: the card
    // under the finger, with the row scrolling at the screen's edges.
    const g = gridRef.current;
    if (!g) return;
    const gr = g.getBoundingClientRect();
    let toPos = -1;
    if (getComputedStyle(g).display === 'grid') {
      if (y < gr.top - 120 || y > gr.bottom + 120) return;
      toPos = Math.max(0, Math.min(n - 1, Math.floor(((x - gr.left) / gr.width) * n)));
    } else {
      for (const el of document.elementsFromPoint(x, y)) {
        const s = el.closest?.('.slab');
        if (s && g.contains(s)) {
          toPos = [...g.querySelectorAll('.slab')].indexOf(s);
          break;
        }
      }
    }
    const fromPos = [...g.querySelectorAll('.slab')].findIndex((el) => Number(el.dataset.i) === d.idx);
    if (toPos < 0 || toPos === fromPos) return;
    // One place at a time, and only once the last slide has finished, so
    // the hand shuffles over visibly instead of jumping several cards.
    const now = performance.now();
    if (now < (d.lockUntil || 0)) return;
    d.lockUntil = now + SLIDE_MS;
    snapshot();
    setOrder((o) => {
      const from = o.indexOf(d.idx);
      const step = toPos > from ? 1 : -1;
      const next = [...o];
      [next[from], next[from + step]] = [next[from + step], next[from]];
      return next;
    });
  };

  const drop = (cancel) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    cancelAnimationFrame(d.raf);
    document.body.classList.remove('is-dragging');
    if (cancel) {
      snapshot();
      setOrder(d.before);
    }
    setTimeout(() => window.removeEventListener('click', d.eat, true), 0);
    // Fly into the slot once the hand has settled around it.
    requestAnimationFrame(() => {
      const home = gridRef.current?.querySelector(`[data-i="${d.idx}"]`);
      const r = home?.getBoundingClientRect();
      d.clone.classList.add('is-dropping');
      if (r) Object.assign(d.clone.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      const done = () => {
        d.clone.remove();
        setCarry(-1);
      };
      d.clone.addEventListener('transitionend', done, { once: true });
      setTimeout(done, 450);
    });
  };

  const onDown = (e) => {
    if (e.button !== 0 || drag.current) return;
    const el = e.target.closest('.slab');
    if (!el) return;
    const idx = Number(el.dataset.i);
    const touch = e.pointerType !== 'mouse';
    const sx = e.clientX;
    const sy = e.clientY;
    let last = e;
    let t = 0;
    const clear = () => {
      clearTimeout(t);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('touchmove', still);
    };
    const go = () => {
      clearTimeout(t);
      t = 0;
      lift(el, idx, last.clientX, last.clientY);
      carryTo(last.clientX, last.clientY);
      if (touch) navigator.vibrate?.(8);
    };
    const move = (ev) => {
      last = ev;
      if (drag.current) return carryTo(ev.clientX, ev.clientY);
      const moved = Math.hypot(ev.clientX - sx, ev.clientY - sy);
      if (touch && moved > 10) clear(); // a swipe through the row, not a hold
      else if (!touch && moved > 6) go();
    };
    const end = (ev) => {
      clear();
      if (drag.current) drop(ev.type === 'pointercancel');
    };
    // Once a finger has lifted a card the page holds still under it.
    const still = (ev) => drag.current && ev.cancelable && ev.preventDefault();
    t = setTimeout(go, touch ? 380 : 260);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('touchmove', still, { passive: false });
  };

  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && drag.current && drop(true);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('keydown', esc);
      drag.current?.clone.remove();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const cols = order.map((_, i) => (i === wide ? `minmax(0, ${SPREAD}fr)` : 'minmax(0, 1fr)')).join(' ');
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
        ref={gridRef}
        onPointerMove={pick}
        onPointerLeave={() => setUp(-1)}
        onPointerDown={onDown}
        onContextMenu={(e) => drag.current && e.preventDefault()}
        onDragStart={(e) => e.preventDefault()}
        style={{ '--spread': SPREAD, '--n': n, gridTemplateColumns: cols }}
      >
        {order.map((k, pos) => (
          <Slab project={items[k]} onOpen={onOpen} up={carry < 0 && pos === up} i={k} carried={k === carry} key={items[k].title} />
        ))}
      </div>
    </div>
  );
}
