import { useEffect, useRef, useState } from 'react';
import { asset } from './asset.js';
import { pokemon } from './data.js';

// My Pokémon Unbound team, rebuilt from pieces recorded in the game itself.
// The party screen is composed from the real panels (normal, cursor, switch
// states), so the cursor follows the mouse at once and Switch really reorders
// the team with the game's slide. Summaries, page turns and fades are frames
// recorded from the game. Field moves and Item are greyed out.

const BASE = '/hobbies/pokemon/game/';
const STEP_MS = 1000 / 60;
const PAGES = ['Info', 'Stats', 'Moves'];

const slotPos = (i) => (i % 2 === 0 ? [0, (i >> 1) * 40] : [120, 8 + (i >> 1) * 40]);
function slotAt(x, y) {
  if (y >= 128) return -1;
  const col = x < 120 ? 0 : 1;
  const row = Math.floor((y - (col ? 8 : 0)) / 40);
  return row >= 0 && row <= 2 ? row * 2 + col : -1;
}
// Menu entries: 5-item menus have a field move at 1; Item is always second to last.
const menuKind = (n, m) => (m === 0 ? 'summary' : m === n - 1 ? 'cancel' : m === n - 2 ? 'item' : n === 5 && m === 1 ? 'field' : 'switch');
const disabled = (k) => k === 'item' || k === 'field';

export default function PokemonGame() {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const [visible, setVisible] = useState(false);
  const [label, setLabel] = useState('Party screen');
  const R = useRef({
    meta: null, atlas: null, bg: null, sheets: [], ready: false, tick: 0,
    order: [0, 1, 2, 3, 4, 5], cursor: 0, mode: 'party', menu: 0, from: -1,
    mon: 0, page: 0, anim: null,
  });

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '300px' });
    io.observe(wrapRef.current);
    return () => io.disconnect();
  }, []);

  // Load assets the first time the card nears the screen.
  useEffect(() => {
    const s = R.current;
    if (!visible || s.meta) return;
    const img = (name) => {
      const i = new Image();
      i.decoding = 'async';
      i.src = asset(BASE + name);
      return i;
    };
    fetch(asset(`${BASE}game.json`))
      .then((r) => r.json())
      .then((meta) => {
        s.meta = meta;
        s.atlas = img('party.png');
        s.bg = img('bg.png');
        Promise.all([s.atlas.decode(), s.bg.decode()]).then(() => {
          s.ready = true;
          s.sheets = meta.sheets.map(img);
          announce();
        });
      });
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  // 60fps loop while visible.
  useEffect(() => {
    if (!visible) return;
    let raf = 0;
    let acc = 0;
    let last = performance.now();
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      acc += now - last;
      last = now;
      if (acc > 250) acc = STEP_MS;
      while (acc >= STEP_MS) {
        acc -= STEP_MS;
        step();
      }
      render();
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- drawing ----------
  const ctx = () => canvasRef.current.getContext('2d');

  function sprite(name, x, y) {
    const s = R.current;
    const sp = s.meta.sprites[name];
    if (!sp) return;
    const [ax, ay, w, h, hx, hy] = sp;
    ctx().drawImage(s.atlas, ax, ay, w, h, x ?? hx, y ?? hy, w, h);
  }

  function drawParty(offsets = {}) {
    const s = R.current;
    const c = ctx();
    c.drawImage(s.bg, 0, 0);
    const bob = Math.floor(s.tick / 7.5) % 2;
    s.order.forEach((mon, slot) => {
      if (s.carry && slot === s.carry.slot) return; // lifted out: its slot is empty
      let v = 'n';
      if (s.mode === 'switch' || s.mode === 'swapping') {
        if (slot === s.from) v = slot === s.cursor ? `ws${bob}` : 'w0';
        else if (slot === s.cursor) v = `s${bob}`;
      } else if (slot === s.cursor) v = `s${bob}`;
      const [x, y] = slotPos(slot);
      const off = offsets[slot] || 0;
      const show = offsets.swapped && (slot === s.from || slot === s.cursor) ? s.order[slot === s.from ? s.cursor : s.from] : mon;
      sprite(`p${show}_${v}`, x + off, y);
    });
    if (s.mode === 'switch' || s.mode === 'swapping') sprite('msg_move');
    if (s.mode === 'menu' || s.mode === 'fadeout') {
      const mon = s.order[s.cursor];
      const menu = s.meta.menus[mon];
      sprite(`mm${mon}_${s.menu}`);
      sprite(`m${mon}_${s.menu}`);
      const [bx, , bw] = menu.box;
      const top = menu.rows[0];
      // Disabled rows: repaint the text in the game's grey (dark core, light
      // shadow) and leave the white menu paper alone.
      for (let m = 0; m < menu.n; m++) {
        if (!disabled(menuKind(menu.n, m))) continue;
        const rx = bx + 14;
        const ry = top + 16 * m;
        const img = c.getImageData(rx, ry, bw - 20, 15);
        const d = img.data;
        for (let i = 0; i < d.length; i += 4) {
          const lum = (d[i] + d[i + 1] + d[i + 2]) / 3;
          if (lum >= 225) continue;
          const g = lum < 150 ? 160 : 210;
          d[i] = d[i + 1] = d[i + 2] = g;
        }
        c.putImageData(img, rx, ry);
      }
    }
  }

  function drawFrame(f) {
    const s = R.current;
    const { per, cols } = s.meta;
    const sheet = s.sheets[Math.floor(f / per)];
    if (!sheet?.complete || !sheet.naturalWidth) return false;
    const k = f % per;
    ctx().drawImage(sheet, (k % cols) * 240, Math.floor(k / cols) * 160, 240, 160, 0, 0, 240, 160);
    return true;
  }

  function render() {
    const s = R.current;
    if (!s.ready) return;
    const a = s.anim;
    if (a?.kind === 'frames') {
      drawFrame(a.frames[Math.min(a.i, a.frames.length - 1)]);
      return;
    }
    if (s.mode === 'summary') {
      const idle = s.meta.timeline[`idle_${s.mon}_${s.page}`];
      drawFrame(idle[0][0]);
      return;
    }
    if (a?.kind === 'swap') {
      const { phase, k } = a;
      const out = phase === 'out' ? Math.min(120, k * 8) : phase === 'hold' ? 120 : Math.max(0, 120 - k * 8);
      const offsets = {};
      [s.from, s.cursor].forEach((slot) => (offsets[slot] = slot % 2 === 0 ? -out : out));
      if (phase === 'in') offsets.swapped = true;
      drawParty(offsets);
      return;
    }
    drawParty();
    if (a?.kind === 'fade') {
      const c = ctx();
      c.fillStyle = `rgba(0,0,0,${a.alphas[Math.min(a.i, a.alphas.length - 1)]})`;
      c.fillRect(0, 0, 240, 160);
    }
  }

  // ---------- animation steps ----------
  function framesOf(name) {
    const out = [];
    (R.current.meta.timeline[name] || []).forEach(([f, n]) => {
      for (let k = 0; k < n; k++) out.push(f);
    });
    return out;
  }

  function step() {
    const s = R.current;
    s.tick += 1;
    const a = s.anim;
    if (!a) return;
    if (a.kind === 'frames' || a.kind === 'fade') {
      a.i += 1;
      const len = a.kind === 'frames' ? a.frames.length : a.alphas.length;
      if (a.i >= len) {
        s.anim = null;
        a.done?.();
      }
    } else if (a.kind === 'swap') {
      a.k += 1;
      if (a.phase === 'out' && a.k >= 15) Object.assign(a, { phase: 'hold', k: 0 });
      else if (a.phase === 'hold' && a.k >= 16) Object.assign(a, { phase: 'in', k: 0 });
      else if (a.phase === 'in' && a.k >= 15) {
        const o = s.order;
        [o[s.from], o[s.cursor]] = [o[s.cursor], o[s.from]];
        s.anim = null;
        s.mode = 'party';
        s.from = -1;
        announce();
      }
    }
  }

  const play = (name, done) => (R.current.anim = { kind: 'frames', frames: framesOf(name), i: 0, done });
  const fade = (alphas, done) => (R.current.anim = { kind: 'fade', alphas, i: 0, done });

  function announce() {
    const s = R.current;
    const p = pokemon[s.mode === 'summary' ? s.mon : s.order[s.cursor]];
    const text =
      s.mode === 'summary'
        ? `${p.name} the ${p.species}, level ${p.level}: ${PAGES[s.page]}`
        : s.mode === 'menu'
          ? `Menu for ${p.name}`
          : s.mode === 'switch'
            ? `Switch: move ${pokemon[s.order[s.from]].name} to where?`
            : `Party screen, cursor on ${p.name}`;
    setLabel(text);
  }

  // ---------- actions ----------
  const busy = () => !R.current.ready || !!R.current.anim || !!R.current.carry;

  function setCursor(slot) {
    const s = R.current;
    if (slot < 0 || slot === s.cursor) return;
    s.cursor = slot;
    announce();
  }

  function openMenu() {
    const s = R.current;
    s.mode = 'menu';
    s.menu = 0;
    announce();
  }

  function closeMenu() {
    R.current.mode = 'party';
    announce();
  }

  function choose(m) {
    const s = R.current;
    const menu = s.meta.menus[s.order[s.cursor]];
    s.menu = m;
    const kind = menuKind(menu.n, m);
    if (kind === 'cancel') return closeMenu();
    if (kind === 'switch') {
      s.mode = 'switch';
      s.from = s.cursor;
      return announce();
    }
    if (kind === 'summary') {
      const mon = s.order[s.cursor];
      if (!s.sheets.every((im) => im.complete)) return;
      s.mode = 'fadeout';
      fade(s.meta.fadeOut, () => {
        s.mode = 'summary';
        s.mon = mon;
        s.page = 0;
        play(`in_${mon}`, announce);
      });
    }
  }

  function swapTo(slot) {
    const s = R.current;
    if (slot === s.from) {
      s.mode = 'party';
      s.from = -1;
      return announce();
    }
    s.cursor = slot;
    s.mode = 'swapping';
    s.anim = { kind: 'swap', phase: 'out', k: 0 };
  }

  function turn(dir) {
    const s = R.current;
    const to = s.page + dir;
    if (to < 0 || to > 2) return;
    play(`page_${s.mon}_${s.page}_${to}`, () => {
      s.page = to;
      announce();
    });
  }

  function back() {
    const s = R.current;
    play(`out_${s.mon}_${s.page}`, () => {
      s.mode = 'party';
      s.cursor = s.order.indexOf(s.mon);
      fade(s.meta.fadeIn, announce);
    });
  }

  // ---------- input ----------
  const point = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 240, ((e.clientY - r.top) / r.height) * 160];
  };

  function menuRowAt(x, y) {
    const s = R.current;
    const menu = s.meta.menus[s.order[s.cursor]];
    const [bx, by, bw, bh] = menu.box;
    if (x < bx || x > bx + bw || y < by || y > by + bh) return -2; // outside the window
    const m = Math.floor((y - menu.rows[0] + 1) / 16);
    return m >= 0 && m < menu.n ? m : -1;
  }

  const onMove = (e) => {
    const s = R.current;
    if (e.pointerType !== 'mouse' || busy()) return;
    const [x, y] = point(e);
    const el = canvasRef.current;
    if (s.mode === 'party' || s.mode === 'switch') {
      const slot = slotAt(x, y);
      el.style.cursor = slot >= 0 ? 'pointer' : 'default';
      setCursor(slot);
    } else if (s.mode === 'menu') {
      const m = menuRowAt(x, y);
      const menu = s.meta.menus[s.order[s.cursor]];
      el.style.cursor = m >= 0 ? (disabled(menuKind(menu.n, m)) ? 'not-allowed' : 'pointer') : 'default';
      if (m >= 0 && m !== s.menu) s.menu = m;
    } else if (s.mode === 'summary') {
      el.style.cursor = x > 190 && y < 14 ? 'pointer' : x >= 120 ? (s.page < 2 ? 'e-resize' : 'default') : s.page > 0 ? 'w-resize' : 'default';
    }
  };

  // ---------- hold to carry ----------
  // Press and hold a Pokémon (or press and drag) to lift its panel out of
  // the screen. It follows the pointer anywhere on the page. Drop it on
  // another slot to swap at once; drop it anywhere else and it flies home.
  // On touch it takes a still hold (a finger that moves first is scrolling),
  // and once lifted the page stops scrolling so the finger carries it.
  const hold = useRef(null);
  const skipClick = useRef(false);

  function slotRect(slot) {
    const s = R.current;
    const r = canvasRef.current.getBoundingClientRect();
    const k = r.width / 240;
    const [, , w, h] = s.meta.sprites[`p${s.order[slot]}_n`];
    const [x, y] = slotPos(slot);
    return { left: r.left + x * k, top: r.top + y * k, width: w * k, height: h * k, k };
  }

  function lift(slot, e) {
    const s = R.current;
    const mon = s.order[slot];
    const [ax, ay, w, h] = s.meta.sprites[`p${mon}_n`];
    const rect = slotRect(slot);
    const el = document.createElement('canvas');
    el.width = w;
    el.height = h;
    el.getContext('2d').drawImage(s.atlas, ax, ay, w, h, 0, 0, w, h);
    el.className = 'pkcarry';
    el.setAttribute('aria-hidden', 'true');
    Object.assign(el.style, { width: `${rect.width}px`, height: `${rect.height}px`, left: `${rect.left}px`, top: `${rect.top}px` });
    document.body.appendChild(el);
    s.carry = { slot, el, dx: e.clientX - rect.left, dy: e.clientY - rect.top };
    s.mode = 'party';
    document.body.classList.add('is-dragging');
    // Settle into the lifted look on the next frame so the scale animates.
    requestAnimationFrame(() => el.classList.add('is-up'));
  }

  function carryTo(x, y) {
    const c = R.current.carry;
    if (!c) return;
    c.el.style.left = `${x - c.dx}px`;
    c.el.style.top = `${y - c.dy}px`;
  }

  function drop(e) {
    const s = R.current;
    const c = s.carry;
    if (!c) return;
    document.body.classList.remove('is-dragging');
    const r = canvasRef.current.getBoundingClientRect();
    const inside = e && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    const target = inside ? slotAt(...point(e)) : -1;
    const home = target >= 0 && target !== c.slot ? target : c.slot;
    const to = slotRect(home);
    c.el.classList.remove('is-up');
    c.el.classList.add(home === c.slot ? 'is-home' : 'is-drop');
    Object.assign(c.el.style, { left: `${to.left}px`, top: `${to.top}px` });
    const done = () => {
      if (home !== c.slot) {
        const o = s.order;
        [o[c.slot], o[home]] = [o[home], o[c.slot]];
      }
      s.cursor = home;
      s.carry = null;
      c.el.remove();
      announce();
    };
    c.el.addEventListener('transitionend', done, { once: true });
    setTimeout(() => s.carry === c && done(), 700); // in case no transition runs
  }

  const onDown = (e) => {
    const s = R.current;
    if (e.button !== 0 || busy() || s.mode !== 'party') return;
    const [x, y] = point(e);
    const slot = slotAt(x, y);
    if (slot < 0) return;
    const el = canvasRef.current;
    el.setPointerCapture(e.pointerId);
    const start = { x: e.clientX, y: e.clientY, last: e };
    const touch = e.pointerType !== 'mouse' && e.pointerType !== 'pen';
    const go = () => {
      clearTimeout(hold.current?.t);
      if (!hold.current) return;
      hold.current = null;
      skipClick.current = true;
      lift(slot, start.last);
      carryTo(start.last.clientX, start.last.clientY);
      if (touch) navigator.vibrate?.(8);
    };
    hold.current = { t: setTimeout(go, touch ? 380 : 260), start, go, touch };
  };

  const onDragMove = (e) => {
    const h = hold.current;
    if (h) {
      h.start.last = e;
      const moved = Math.hypot(e.clientX - h.start.x, e.clientY - h.start.y);
      if (h.touch && moved > 10) {
        clearTimeout(h.t); // the finger is scrolling the page, not holding
        hold.current = null;
      } else if (!h.touch && moved > 6) h.go();
    }
    if (R.current.carry) carryTo(e.clientX, e.clientY);
  };

  const onUp = (e) => {
    if (hold.current) {
      clearTimeout(hold.current.t);
      hold.current = null;
    }
    if (R.current.carry) drop(e);
  };

  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && R.current.carry && drop(null);
    window.addEventListener('keydown', esc);
    // While a Pokémon is lifted by a finger, hold the page still. This has to
    // be a non-passive touch listener: pointer events alone can't stop scroll.
    const el = canvasRef.current;
    const still = (e) => R.current.carry && e.cancelable && e.preventDefault();
    const noMenu = (e) => (hold.current || R.current.carry) && e.preventDefault();
    el.addEventListener('touchmove', still, { passive: false });
    el.addEventListener('contextmenu', noMenu);
    return () => {
      window.removeEventListener('keydown', esc);
      el.removeEventListener('touchmove', still);
      el.removeEventListener('contextmenu', noMenu);
      R.current.carry?.el.remove();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onClick = (e) => {
    const s = R.current;
    if (skipClick.current) {
      skipClick.current = false;
      return;
    }
    if (busy()) return;
    const [x, y] = point(e);
    if (s.mode === 'party') {
      const slot = slotAt(x, y);
      if (slot < 0) return;
      setCursor(slot);
      openMenu();
    } else if (s.mode === 'menu') {
      const m = menuRowAt(x, y);
      if (m === -2) return closeMenu();
      const menu = s.meta.menus[s.order[s.cursor]];
      if (m >= 0 && !disabled(menuKind(menu.n, m))) choose(m);
      else if (m >= 0) s.menu = m;
    } else if (s.mode === 'switch') {
      const slot = slotAt(x, y);
      if (slot >= 0) swapTo(slot);
    } else if (s.mode === 'summary') {
      if (x > 190 && y < 14) back();
      else turn(x >= 120 ? 1 : -1);
    }
  };

  const onKey = (e) => {
    const s = R.current;
    const k = e.key;
    const keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', ' ', 'x', 'z', 'Escape', 'Backspace'];
    if (!keys.includes(k)) return;
    e.preventDefault();
    if (busy()) return;
    const ok = k === 'Enter' || k === ' ' || k === 'x';
    const cancel = k === 'Escape' || k === 'Backspace' || k === 'z';
    if (s.mode === 'party' || s.mode === 'switch') {
      const c = s.cursor;
      if (k === 'ArrowLeft' && c % 2) setCursor(c - 1);
      else if (k === 'ArrowRight' && !(c % 2)) setCursor(c + 1);
      else if (k === 'ArrowUp' && c > 1) setCursor(c - 2);
      else if (k === 'ArrowDown' && c < 4) setCursor(c + 2);
      else if (ok) s.mode === 'party' ? openMenu() : swapTo(c);
      else if (cancel && s.mode === 'switch') swapTo(s.from);
    } else if (s.mode === 'menu') {
      const menu = s.meta.menus[s.order[s.cursor]];
      if (k === 'ArrowDown') s.menu = (s.menu + 1) % menu.n;
      else if (k === 'ArrowUp') s.menu = (s.menu - 1 + menu.n) % menu.n;
      else if (ok && !disabled(menuKind(menu.n, s.menu))) choose(s.menu);
      else if (cancel) closeMenu();
    } else if (s.mode === 'summary') {
      if (k === 'ArrowRight') turn(1);
      else if (k === 'ArrowLeft') turn(-1);
      else if (cancel) back();
    }
  };

  return (
    <div className="pkgame" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className="pkgame__screen"
        width="240"
        height="160"
        tabIndex={0}
        role="application"
        aria-roledescription="game screen"
        aria-label={`My Pokémon Unbound team. ${label}. Arrow keys move, Enter selects, Escape goes back.`}
        onPointerMove={(e) => {
          onDragMove(e);
          onMove(e);
        }}
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onClick={onClick}
        onKeyDown={onKey}
      />
      <p className="pkgame__live" aria-live="polite">
        {label}
      </p>
    </div>
  );
}
