import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Shot } from './Media.jsx';

// A macOS Finder window (Tahoe, liquid glass) holding the projects as files.
// The sidebar switches between the picker's matches, everything, the best six
// and the Sanguine stack; tags filter by category. Clicking a file opens it.

const TAGS = [
  { id: 'ai', label: 'AI and ML', color: '#bf5af2' },
  { id: 'analytics', label: 'Analytics and BI', color: '#0a84ff' },
  { id: 'engineering', label: 'Data engineering', color: '#ff9f0a' },
];
const tagOf = Object.fromEntries(TAGS.map((t) => [t.id, t]));

const KIND = { ai: 'AI project', analytics: 'Analytics project', engineering: 'Engineering project' };

export const fileName = (p) => p.short || p.title.replace(/^Sanguine /, '').replace(/\s*\(.*\)$/, '');

const Icon = {
  matches: (
    <svg viewBox="0 0 20 20">
      <circle cx="8.5" cy="8.5" r="5" />
      <path d="m12.3 12.3 4.2 4.2" />
    </svg>
  ),
  all: (
    <svg viewBox="0 0 20 20">
      <path d="M2.5 5.5a1.5 1.5 0 0 1 1.5-1.5h3.6l1.6 1.8H16a1.5 1.5 0 0 1 1.5 1.5v7.7A1.5 1.5 0 0 1 16 16.5H4A1.5 1.5 0 0 1 2.5 15z" />
    </svg>
  ),
  best: (
    <svg viewBox="0 0 20 20">
      <path d="m10 2.8 2.2 4.6 5 .6-3.7 3.4 1 5-4.5-2.5-4.5 2.5 1-5L2.8 8l5-.6z" />
    </svg>
  ),
  sanguine: (
    <svg viewBox="0 0 20 20">
      <rect x="3" y="3" width="14" height="4" rx="1.2" />
      <rect x="3" y="8" width="14" height="4" rx="1.2" />
      <rect x="3" y="13" width="14" height="4" rx="1.2" />
    </svg>
  ),
};

function DocIcon({ ext }) {
  return (
    <svg className="fdr__doc" viewBox="0 0 64 80" aria-hidden="true">
      <path d="M8 2h34l18 18v54a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z" fill="#f4f4f6" />
      <path d="M42 2v14a4 4 0 0 0 4 4h14z" fill="#d6d6dc" />
      <text x="32" y="62" textAnchor="middle" fontSize="11" fontWeight="700" fill="#8a8a92" fontFamily="-apple-system, system-ui, sans-serif">
        {ext}
      </text>
    </svg>
  );
}

function Thumb({ p }) {
  if (p.media?.images?.length) return <Shot src={p.media.images[0]} alt="" />;
  return <DocIcon ext={p.repo?.includes('Performativity') ? 'IPYNB' : 'MD'} />;
}

const CELL_W = 136;
const CELL_H = 132;

// Morphs between two DOM states with the View Transitions API where the
// browser has it (Chrome, Edge, Safari 18+); elsewhere it just switches.
export function morph(update) {
  if (document.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    // A newer transition skips the running one; that rejection is expected.
    const t = document.startViewTransition(() => flushSync(update));
    t.ready.catch(() => {});
    t.finished.catch(() => {});
  } else update();
}

function Lights({ onClose, onMin, onFull, full }) {
  return (
    <div className="fdr__lights">
      <button type="button" className="fdr__light fdr__light--close" onClick={onClose} aria-label="Close Finder">
        <svg viewBox="0 0 12 12"><path d="M3.5 3.5l5 5M8.5 3.5l-5 5" /></svg>
      </button>
      <button type="button" className="fdr__light fdr__light--min" onClick={onMin} aria-label="Minimize Finder">
        <svg viewBox="0 0 12 12"><path d="M3 6h6" /></svg>
      </button>
      <button type="button" className="fdr__light fdr__light--full" onClick={onFull} aria-label={full ? 'Exit full screen' : 'Enter full screen'}>
        <svg viewBox="0 0 12 12">{full ? <path d="M7 2.5V5h2.5M5 9.5V7H2.5" /> : <path d="M3 6.5V9h2.5M9 5.5V3H6.5" />}</svg>
      </button>
    </div>
  );
}

export default function Finder({ projects, matches, label, bestTitles, onOpen, onClose }) {
  const [place, setPlace] = useState(label ? 'matches' : 'all');
  const [history, setHistory] = useState({ back: [], fwd: [] });
  const [view, setView] = useState(() => (window.matchMedia('(max-width: 700px)').matches ? 'list' : 'icons'));
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [win, setWin] = useState({ x: 0, y: 0 });
  const [mode, setMode] = useState('normal'); // normal | min | full
  const [spots, setSpots] = useState({}); // file title -> {x, y} after a drag
  const [gridW, setGridW] = useState(600);
  const stageRef = useRef(null);
  const winRef = useRef(null);
  const gridRef = useRef(null);
  const lastPointer = useRef('mouse');

  useEffect(() => {
    setPlace(label ? 'matches' : 'all');
    setHistory({ back: [], fwd: [] });
  }, [label]);

  // Esc leaves full screen.
  useEffect(() => {
    if (mode !== 'full') return;
    document.documentElement.classList.add('has-modal');
    const onKey = (e) => e.key === 'Escape' && morph(() => setMode('normal'));
    window.addEventListener('keydown', onKey);
    return () => {
      document.documentElement.classList.remove('has-modal');
      window.removeEventListener('keydown', onKey);
    };
  }, [mode]);

  // The wheel scrolls the page whenever the file area has nothing left to
  // scroll that way (or only a sliver of a few pixels), so the window never
  // swallows a scroll and the page visibly moves under the cursor.
  useEffect(() => {
    const el = winRef.current;
    if (!el || mode !== 'normal') return;
    const onWheel = (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const box = e.target.closest('.fdr__content');
      if (box) {
        const room = e.deltaY > 0 ? box.scrollHeight - box.clientHeight - box.scrollTop : box.scrollTop;
        if (room > 24) return; // real files left to scroll to: let Finder have it
      }
      e.preventDefault();
      window.scrollBy({ top: e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY, behavior: 'instant' });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [mode]);

  useLayoutEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setGridW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  });

  const places = [
    ...(label ? [{ id: 'matches', label: 'Matches', icon: Icon.matches, title: label }] : []),
    { id: 'all', label: 'All Projects', icon: Icon.all },
    { id: 'best', label: 'Best work', icon: Icon.best },
    { id: 'sanguine', label: 'Sanguine stack', icon: Icon.sanguine },
  ];
  const current = places.find((x) => x.id === place) || TAGS.find((t) => `tag:${t.id}` === place);

  const items = useMemo(() => {
    let list;
    if (place === 'matches') list = matches;
    else if (place === 'best') list = projects.filter((p) => bestTitles.includes(p.title));
    else if (place === 'sanguine') list = projects.filter((p) => p.series === 'sanguine');
    else if (place.startsWith('tag:')) list = projects.filter((p) => p.category === place.slice(4));
    else list = projects;
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((p) => [p.title, ...(p.skills || []), ...(p.tools || []), ...(p.tags || [])].join(' ').toLowerCase().includes(q));
  }, [place, matches, projects, bestTitles, query]);

  const go = (id) => {
    if (id === place) return;
    setHistory((h) => ({ back: [...h.back, place], fwd: [] }));
    setPlace(id);
    setSelected(null);
  };
  const back = () =>
    history.back.length &&
    (setHistory((h) => ({ back: h.back.slice(0, -1), fwd: [place, ...h.fwd] })), setPlace(history.back.at(-1)));
  const fwd = () =>
    history.fwd.length &&
    (setHistory((h) => ({ back: [...h.back, place], fwd: h.fwd.slice(1) })), setPlace(history.fwd[0]));

  const open = (p) => {
    setSelected(p.title);
    onOpen(p);
  };

  // ----- window chrome -----
  // Keep the desktop's height while minimized so the page below doesn't jump.
  const [stageH, setStageH] = useState(0);
  const minimize = () => {
    setStageH(stageRef.current.offsetHeight);
    morph(() => setMode('min'));
  };
  const restore = () => morph(() => setMode('normal'));
  const toggleFull = () => morph(() => setMode((m) => (m === 'full' ? 'normal' : 'full')));

  // Drag the window by its toolbar or sidebar anywhere on the page (on touch,
  // by the title bar). It
  // stays inside the document, and the page scrolls when the pointer nears
  // the top or bottom of the screen so it can travel to other sections.
  const startWinDrag = (e) => {
    if (mode !== 'normal' || e.button !== 0) return;
    if (e.target.closest('button, input, label, .fdr__content, .fdr__resize')) return;
    // A finger drags by the title bar only; elsewhere it scrolls as usual.
    if (e.pointerType !== 'mouse' && !e.target.closest('.fdr__bar')) return;
    const box = winRef.current.getBoundingClientRect();
    const docW = document.documentElement.scrollWidth;
    const docH = document.documentElement.scrollHeight;
    const start = { ...win };
    const sx = e.clientX + window.scrollX;
    const sy = e.clientY + window.scrollY;
    const minX = start.x - (box.left + window.scrollX);
    const maxX = start.x + (docW - (box.right + window.scrollX));
    const minY = start.y - (box.top + window.scrollY) + 72; // below the nav
    const maxY = start.y + (docH - (box.bottom + window.scrollY));
    let cx = e.clientX;
    let cy = e.clientY;
    let raf = 0;
    const place = () =>
      setWin({
        x: Math.min(maxX, Math.max(minX, start.x + cx + window.scrollX - sx)),
        y: Math.min(maxY, Math.max(minY, start.y + cy + window.scrollY - sy)),
      });
    const edge = () => {
      const v = cy < 80 ? -14 : cy > window.innerHeight - 60 ? 14 : 0;
      if (v) {
        window.scrollBy(0, v);
        place();
      }
      raf = requestAnimationFrame(edge);
    };
    const move = (ev) => {
      cx = ev.clientX;
      cy = ev.clientY;
      place();
    };
    const up = () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('scroll', place);
      document.body.classList.remove('is-dragging');
    };
    document.body.classList.add('is-dragging');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('scroll', place, { passive: true });
    raf = requestAnimationFrame(edge);
  };

  // Resize from any edge or corner (n, s, e, w and the four corners).
  // Pulling the top or left edge moves the window too, so the opposite edge
  // stays put. On phones the window can't be pulled past the screen.
  const [size, setSize] = useState(null); // {w, h} once resized
  const RESIZE_CURSOR = { n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', ne: 'nesw-resize', sw: 'nesw-resize', nw: 'nwse-resize', se: 'nwse-resize' };
  const startResize = (e, dir) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* the pointer is already gone */
    }
    const box = winRef.current.getBoundingClientRect();
    const sx = e.clientX;
    const sy = e.clientY;
    const start = { ...win };
    const phone = window.innerWidth <= 700;
    const gap = phone ? 8 : 0;
    const vw = document.documentElement.clientWidth;
    const minW = phone ? 240 : 460;
    const minH = phone ? 260 : 320;
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
    let raf = 0;
    let last = null;
    const apply = () => {
      raf = 0;
      const dx = last.clientX - sx;
      const dy = last.clientY - sy;
      let { width: w, height: h } = box;
      let { x, y } = start;
      if (dir.includes('e')) w = clamp(box.width + dx, minW, vw - gap - box.left);
      if (dir.includes('w')) {
        w = clamp(box.width - dx, minW, box.right - gap);
        x = start.x + box.width - w;
      }
      if (dir.includes('s')) h = phone ? clamp(box.height + dy, minH, window.innerHeight - gap - box.top) : Math.max(minH, box.height + dy);
      if (dir.includes('n')) {
        h = clamp(box.height - dy, minH, box.bottom - 72); // stays below the nav
        y = start.y + box.height - h;
      }
      setSize({ w, h });
      setWin({ x, y });
    };
    const move = (ev) => {
      last = ev;
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const up = () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      document.body.classList.remove('is-dragging', 'fdr-resizing');
      document.body.style.removeProperty('--rz-cursor');
    };
    document.body.classList.add('is-dragging', 'fdr-resizing');
    document.body.style.setProperty('--rz-cursor', RESIZE_CURSOR[dir]);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  // Phones: press and hold near the window's edge to get crop-style handles
  // (like the iPhone screenshot editor, in the page's accent). Drag any
  // corner or side; tap Done or anywhere outside the window to finish.
  const [crop, setCrop] = useState(false);
  const cropHold = useRef(null);
  const holdEdge = (e) => {
    if (mode !== 'normal' || e.pointerType === 'mouse' || crop) return;
    // File rows reach the window's sides, so a hold on a row counts too.
    if (e.target.closest('input, .fdr__bar, .fdr__resize, .fdr__done')) return;
    const r = winRef.current.getBoundingClientRect();
    const near = Math.min(e.clientX - r.left, r.right - e.clientX, e.clientY - r.top, r.bottom - e.clientY);
    if (near > 30) return;
    const sx = e.clientX;
    const sy = e.clientY;
    const stop = () => {
      clearTimeout(cropHold.current?.t);
      cropHold.current = null;
      window.removeEventListener('pointermove', moved);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
    const moved = (ev) => Math.hypot(ev.clientX - sx, ev.clientY - sy) > 8 && stop();
    cropHold.current = {
      t: setTimeout(() => {
        stop();
        setCrop(true);
        navigator.vibrate?.(10);
        // Lifting the finger mustn't then open the file it was resting on.
        const eat = (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
        };
        window.addEventListener('click', eat, { capture: true, once: true });
        setTimeout(() => window.removeEventListener('click', eat, { capture: true }), 800);
      }, 450),
    };
    window.addEventListener('pointermove', moved);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  };
  useEffect(() => {
    if (!crop) return;
    const out = (e) => !winRef.current?.contains(e.target) && setCrop(false);
    document.addEventListener('pointerdown', out);
    return () => document.removeEventListener('pointerdown', out);
  }, [crop]);
  useEffect(() => {
    if (mode !== 'normal') setCrop(false);
  }, [mode]);

  // ----- icon view: files sit on a grid until you drag them somewhere -----
  const cols = Math.max(1, Math.floor(gridW / CELL_W));
  const homeOf = (i) => ({ x: (i % cols) * CELL_W + Math.max(0, (gridW - cols * CELL_W) / 2), y: Math.floor(i / cols) * CELL_H });
  const posOf = (p, i) => spots[p.title] || homeOf(i);
  const gridH = items.reduce((h, p, i) => Math.max(h, posOf(p, i).y + CELL_H), CELL_H);

  const fileDown = (e, p, i) => {
    if (e.button !== 0) return;
    setSelected(p.title);
    lastPointer.current = e.pointerType;
    if (e.pointerType !== 'mouse') return; // touch: the click opens it
    e.preventDefault();
    const sx = e.clientX;
    const sy = e.clientY;
    const start = posOf(p, i);
    let moved = false;
    const move = (ev) => {
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      moved = true;
      document.body.classList.add('is-dragging');
      setSpots((s) => ({
        ...s,
        [p.title]: { x: Math.max(0, Math.min(gridW - CELL_W + 20, start.x + dx)), y: Math.max(0, start.y + dy) },
      }));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('is-dragging');
      if (!moved) open(p);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const title = current?.title || current?.label || 'Projects';
  const lights = <Lights onClose={onClose} onMin={minimize} onFull={toggleFull} full={mode === 'full'} />;

  return (
    <div className="fdr-stage" ref={stageRef} style={mode === 'min' ? { minHeight: stageH } : undefined}>
      {mode !== 'min' && (
        <div
          ref={winRef}
          className={`fdr${mode === 'full' ? ' fdr--full' : ''}${crop ? ' is-cropping' : ''}`}
          style={
            mode === 'normal'
              ? {
                  transform: `translate(${win.x}px, ${win.y}px)`,
                  ...(size ? { width: size.w, height: size.h, minHeight: 0, maxHeight: 'none', maxWidth: 'none' } : null),
                }
              : undefined
          }
          role="region"
          aria-label="Projects, in a Finder window"
          onPointerDown={(e) => {
            holdEdge(e);
            startWinDrag(e);
          }}
          onContextMenu={(e) => cropHold.current && e.preventDefault()}
        >
          <aside className="fdr__side">
            {lights}
            <p className="fdr__group">Favorites</p>
            {places.map((x) => (
              <button key={x.id} type="button" className={`fdr__place${place === x.id ? ' is-on' : ''}`} onClick={() => go(x.id)}>
                <span className="fdr__picon">{x.icon}</span>
                {x.label}
              </button>
            ))}
            <p className="fdr__group">Tags</p>
            {TAGS.map((t) => (
              <button key={t.id} type="button" className={`fdr__place${place === `tag:${t.id}` ? ' is-on' : ''}`} onClick={() => go(`tag:${t.id}`)}>
                <span className="fdr__dot" style={{ background: t.color }} />
                {t.label}
              </button>
            ))}
          </aside>

          <div className="fdr__main">
            <div className="fdr__bar">
              <div className="fdr__barlights">{lights}</div>
              <div className="fdr__glass fdr__nav">
                <button type="button" onClick={back} disabled={!history.back.length} aria-label="Back">
                  <svg viewBox="0 0 16 16">
                    <path d="M10 3.5 5.5 8l4.5 4.5" />
                  </svg>
                </button>
                <button type="button" onClick={fwd} disabled={!history.fwd.length} aria-label="Forward">
                  <svg viewBox="0 0 16 16">
                    <path d="M6 3.5 10.5 8 6 12.5" />
                  </svg>
                </button>
              </div>
              <h3 className="fdr__title" title={title}>
                {title}
              </h3>
              <div className="fdr__glass fdr__views" role="group" aria-label="View">
                <button type="button" className={view === 'icons' ? 'is-on' : ''} onClick={() => setView('icons')} aria-label="Icon view" aria-pressed={view === 'icons'}>
                  <svg viewBox="0 0 16 16">
                    <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" />
                    <rect x="9" y="2.5" width="4.5" height="4.5" rx="1" />
                    <rect x="2.5" y="9" width="4.5" height="4.5" rx="1" />
                    <rect x="9" y="9" width="4.5" height="4.5" rx="1" />
                  </svg>
                </button>
                <button type="button" className={view === 'list' ? 'is-on' : ''} onClick={() => setView('list')} aria-label="List view" aria-pressed={view === 'list'}>
                  <svg viewBox="0 0 16 16">
                    <path d="M5.5 4h8M5.5 8h8M5.5 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01" />
                  </svg>
                </button>
              </div>
              <label className="fdr__glass fdr__search">
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <circle cx="7" cy="7" r="4.2" />
                  <path d="m10.2 10.2 3.3 3.3" />
                </svg>
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search projects" />
              </label>
            </div>

            <div className="fdr__chips">
              {[...places, ...TAGS.map((t) => ({ ...t, id: `tag:${t.id}` }))].map((x) => (
                <button key={x.id} type="button" className={`fdr__chip${place === x.id ? ' is-on' : ''}`} onClick={() => go(x.id)}>
                  {x.color && <span className="fdr__dot" style={{ background: x.color }} />}
                  {x.label}
                </button>
              ))}
            </div>

            <div className={`fdr__content fdr__content--${view}`} key={place + view} onPointerDown={() => setSelected(null)}>
              {items.length === 0 && <p className="fdr__empty">No items</p>}
              {view === 'icons' ? (
                <div className="fdr__grid" ref={gridRef} style={{ height: gridH }}>
                  {items.map((p, i) => {
                    const pos = posOf(p, i);
                    return (
                      <button
                        type="button"
                        key={p.title}
                        className={`fdr__file${selected === p.title ? ' is-sel' : ''}`}
                        style={{ '--i': Math.min(i, 14), left: pos.x, top: pos.y }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          fileDown(e, p, i);
                        }}
                        onClick={(e) => {
                          // Keyboard (detail 0) and touch taps open here; mouse opens on pointerup.
                          if (e.detail === 0 || lastPointer.current !== 'mouse') open(p);
                        }}
                        title={p.title}
                      >
                        <span className="fdr__thumb">
                          <Thumb p={p} />
                        </span>
                        <span className="fdr__name">
                          {fileName(p)}
                          <span className="fdr__dot fdr__dot--sm" style={{ background: tagOf[p.category].color }} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="fdr__list" role="table" aria-label={title}>
                  <div className="fdr__row fdr__row--head" role="row">
                    <span role="columnheader">Name</span>
                    <span role="columnheader">Result</span>
                    <span role="columnheader">Kind</span>
                  </div>
                  {items.map((p, i) => (
                    <button
                      type="button"
                      role="row"
                      key={p.title}
                      className={`fdr__row${selected === p.title ? ' is-sel' : ''}`}
                      style={{ '--i': Math.min(i, 14) }}
                      onClick={() => open(p)}
                    >
                      <span className="fdr__cell fdr__cell--name" role="cell">
                        <span className="fdr__mini">
                          <Thumb p={p} />
                        </span>
                        <span className="fdr__ellip">{fileName(p)}</span>
                      </span>
                      <span className="fdr__cell fdr__cell--res" role="cell">
                        {p.metric.value}
                      </span>
                      <span className="fdr__cell fdr__cell--kind" role="cell">
                        {KIND[p.category]}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="fdr__status">
              <span className="fdr__path">Mahir › Projects › {current?.label || 'All Projects'}</span>
              <span>
                {items.length} item{items.length === 1 ? '' : 's'}
              </span>
            </div>
          </div>
          {mode === 'normal' && (
            <div className="fdr__frame" aria-hidden="true">
              {['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map((d) => (
                <span key={d} className={`fdr__resize fdr__resize--${d}`} onPointerDown={(e) => startResize(e, d)} />
              ))}
            </div>
          )}
          {crop && (
            <button type="button" className="fdr__done" onClick={() => setCrop(false)}>
              Done
            </button>
          )}
        </div>
      )}

      {/* The Dock only appears while the window is minimized, holding it. */}
      {mode === 'min' && (
        <div className="fdr-dock" aria-label="Dock">
          <button type="button" className="fdr-dock__thumb" onClick={restore} aria-label="Restore minimized Finder window">
            <span className="fdr-dock__mini" />
          </button>
        </div>
      )}
    </div>
  );
}
