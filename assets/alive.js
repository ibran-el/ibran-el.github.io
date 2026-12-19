/* The room, alive. Runs after study.js.
   1. Clicking outside an open object, or pressing Escape, goes back to the room.
   2. The room moves on its own: the camera sways, the window aurora ripples, the lamp and candle flicker,
      and fireflies drift through the lamplight and hide behind nearer objects. The mouse looks around. */
(() => {
  'use strict';
  const body = document.body, root = document.documentElement;
  if (!body.classList.contains('living-study')) return;

  /* ---------- 1. Go back when you click out of an open object ---------- */
  const FRAMES = '.pc-shell,.research-notebook,.sketch-folio,.feed-sheet,.mail-rig,.about-folio';
  const KEEP = 'a,button,input,textarea,select,summary,label,header,nav,[role="dialog"],[contenteditable]';
  const open = () => body.dataset.view && body.dataset.view !== 'top' && !body.dataset.transition;
  const goHome = () => {
    const home = document.querySelector('#primary-nav a[href="#top"]');
    if (home) home.click(); else location.hash = '#top';
  };
  let downInside = false;
  document.addEventListener('pointerdown', e => {
    const t = e.target;
    downInside = !(t instanceof Element) || !!t.closest(FRAMES + ',' + KEEP);
  }, true);
  document.addEventListener('click', e => {
    if (!open() || e.detail === 0 || e.button !== 0 || downInside) return;
    const t = e.target;
    if (!(t instanceof Element) || !t.isConnected || t.closest(FRAMES + ',' + KEEP)) return;
    const sel = getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim()) return;
    goHome();
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented || !open()) return;
    const menu = document.querySelector('.menu-toggle');
    if (menu && menu.getAttribute('aria-expanded') === 'true') return;
    const a = document.activeElement;
    if (a && a.matches && a.matches('input,textarea,select,[contenteditable]')) return;
    goHome();
  }, true);

  /* ---------- 2. The living room ---------- */
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const world = document.querySelector('.scene-world');
  const base = world && world.querySelector('.scene-base');
  const lampProp = world && world.querySelector('.prop-lamp');
  if (reduced.matches || !world || !base || !lampProp) return;

  const el = (tag, cls, style) => {
    const n = document.createElement(tag);
    n.className = cls;
    if (style) n.setAttribute('style', style);
    return n;
  };
  const glow = cls => { const g = el('div', 'alive-glow ' + cls); g.appendChild(document.createElement('i')); return g; };

  const sky = el('canvas', 'alive-layer alive-sky');
  const far = el('canvas', 'alive-layer alive-dust alive-far', '--d:.3');
  const mid = el('canvas', 'alive-layer alive-dust alive-mid', '--d:.85');
  const near = el('canvas', 'alive-layer alive-dust alive-near', '--d:1.7');
  [sky, far, mid, near].forEach(c => c.setAttribute('aria-hidden', 'true'));
  base.after(sky, far, glow('alive-spill'), glow('alive-jar'), glow('alive-dial'));
  lampProp.after(glow('alive-lamp'));
  world.append(mid, near);

  /* The lamp bulb, the quiet light the dust drifts through. */
  const LAMP = { x: .8595, y: .3388 };
  const phone = matchMedia('(max-width: 720px)');
  const rnd = (a, b) => a + Math.random() * (b - a);

  /* ---- fireflies ---- */
  const sprite = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,250,1)');
    g.addColorStop(.2, 'rgba(255,250,226,1)');
    g.addColorStop(.34, 'rgba(255,228,164,.62)');
    g.addColorStop(.6, 'rgba(255,184,92,.17)');
    g.addColorStop(1, 'rgba(255,150,50,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    return c;
  })();

  function spawn(p, anywhere) {
    const lit = Math.random() < .6;
    p.x = lit ? LAMP.x + (Math.random() + Math.random() + Math.random() - 1.5) * .22 : rnd(.03, .97);
    p.y = anywhere ? (lit ? LAMP.y + (Math.random() + Math.random() - 1) * .34 : rnd(.04, .92)) : rnd(.55, .95);
    p.y = Math.min(.97, Math.max(.03, p.y));
    p.x = Math.min(.98, Math.max(.02, p.x));
    p.a = rnd(0, 6.28); p.b = rnd(0, 6.28); p.ph = rnd(0, 6.28);
    p.f1 = rnd(.18, .6); p.f2 = rnd(.15, .5); p.tf = rnd(.7, 2.1);
    p.dx = rnd(-.0016, .0016); p.rise = rnd(.003, .0085);
    p.s = rnd(.7, 1.25);
    return p;
  }
  function field(canvas, n, size, alpha) {
    const ps = Array.from({ length: n }, () => spawn({}, true));
    return { canvas, ctx: canvas.getContext('2d'), ps, size, alpha, n };
  }
  const layers = [
    field(far, 38, 21, 1),
    field(mid, 24, 25, 1),
    field(near, 7, 46, .6)
  ];
  const fewer = () => phone.matches ? .55 : 1;
  const k = () => Math.min(window.devicePixelRatio || 1, 1.25);
  function resize() {
    const w = world.clientWidth, h = world.clientHeight;
    if (!w || !h) return;
    layers.forEach(l => {
      const cw = Math.round(w * k()), ch = Math.round(h * k());
      if (l.canvas.width !== cw || l.canvas.height !== ch) { l.canvas.width = cw; l.canvas.height = ch; }
    });
  }
  new ResizeObserver(resize).observe(world);
  resize();

  function drawField(l, t, dt) {
    const c = l.canvas, ctx = l.ctx, cw = c.width, ch = c.height;
    if (!cw) return;
    ctx.clearRect(0, 0, cw, ch);
    ctx.globalCompositeOperation = 'lighter';
    const scale = Math.min(1.35, Math.max(.7, cw / k() / 1440)) * k();
    const shown = Math.round(l.n * fewer());
    for (let i = 0; i < shown; i++) {
      const p = l.ps[i];
      p.x += (Math.sin(t * p.f1 + p.a) * .0055 + p.dx) * dt;
      p.y += (Math.cos(t * p.f2 + p.b) * .0038 - p.rise) * dt;
      if (p.y < .02 || p.x < .01 || p.x > .99) spawn(p, false);
      const edge = Math.min(1, p.y / .08, (1 - p.y) / .08, p.x / .05, (1 - p.x) / .05);
      const dx = p.x - LAMP.x, dy = (p.y - LAMP.y) * .514;
      const lit = Math.exp(-(dx * dx + dy * dy) / .07);
      const tw = .5 + .5 * Math.sin(t * p.tf + p.ph);
      const a = l.alpha * edge * (.5 + .5 * lit) * (.4 + .6 * tw);
      if (a < .02) continue;
      const d = l.size * p.s * scale * (.8 + .5 * tw);
      ctx.globalAlpha = Math.min(1, a);
      ctx.drawImage(sprite, p.x * cw - d / 2, p.y * ch - d / 2, d, d);
    }
    ctx.globalAlpha = 1;
  }

  /* ---- aurora ripple, keyed on the aurora pixels of the room picture so nothing else shimmers ---- */
  const SKY_W = 256, SKY_H = 128;
  const skyCtx = sky.getContext('2d');
  sky.width = SKY_W; sky.height = SKY_H;
  let skyData = null, skyIdx = null, skyCol = null, skyPhase = null, skyOut = null;
  function buildSky() {
    try {
      const off = document.createElement('canvas');
      off.width = SKY_W; off.height = SKY_H;
      const o = off.getContext('2d', { willReadFrequently: true });
      o.drawImage(base, 0, 0, 900, 450, 0, 0, SKY_W, SKY_H);
      const px = o.getImageData(0, 0, SKY_W, SKY_H).data;
      const sm = v => { v = v < 0 ? 0 : v > 1 ? 1 : v; return v * v * (3 - 2 * v); };
      const idx = [], col = [], ph = [];
      for (let y = 0; y < SKY_H; y++) for (let x = 0; x < SKY_W; x++) {
        const i = (y * SKY_W + x) * 4, r = px[i], g = px[i + 1], b = px[i + 2];
        const mx = Math.max(g, b), mn = Math.min(r, g, b);
        const m = sm((mx - 100) / 80) * sm((mx - mn - 50) / 50) * sm((b / Math.max(g, 1) - .6) / .3) * (1 - sm((mn - 120) / 50));
        if (m < .03) continue;
        const top = mx || 1, fall = .4 + .6 * (1 - y / SKY_H * .7);
        idx.push(i);
        col.push(m * fall, r / top, g / top, b / top);
        ph.push(x / SKY_W, y / SKY_H);
      }
      skyIdx = Int32Array.from(idx); skyCol = Float32Array.from(col); skyPhase = Float32Array.from(ph);
      skyOut = skyCtx.createImageData(SKY_W, SKY_H);
      for (let i = 3; i < skyOut.data.length; i += 4) skyOut.data[i] = 255;
    } catch (e) { skyIdx = null; }
  }
  if (base.complete && base.naturalWidth) buildSky(); else base.addEventListener('load', buildSky, { once: true });

  function drawSky(t) {
    if (!skyIdx) return;
    const out = skyOut.data, n = skyIdx.length, breathe = .85 + .15 * Math.sin(t * .23);
    for (let j = 0; j < n; j++) {
      const x = skyPhase[j * 2], y = skyPhase[j * 2 + 1];
      const w1 = .5 + .5 * Math.sin(x * 9 + 1.7 * Math.sin(y * 3 + t * .31) + t * .55);
      const w2 = .5 + .5 * Math.sin(x * 23 - t * .8 + y * 4);
      const v = skyCol[j * 4] * (.1 + .9 * w1 * (.45 + .55 * w2)) * breathe * .62 * 255;
      const i = skyIdx[j];
      out[i] = skyCol[j * 4 + 1] * v;
      out[i + 1] = skyCol[j * 4 + 2] * v;
      out[i + 2] = skyCol[j * 4 + 3] * v;
    }
    skyCtx.putImageData(skyOut, 0, 0);
  }

  /* ---- camera sway and mouse look ---- */
  let lookX = 0, lookY = 0, tgtX = 0, tgtY = 0, clock = 0, last = 0, raf = 0, poll = 0, lastDust = 0, lastSky = 0;
  document.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    tgtX = -(e.clientX / innerWidth - .5) * 2;
    tgtY = -(e.clientY / innerHeight - .5) * 2;
  }, { passive: true });
  root.addEventListener('mouseleave', () => { tgtX = tgtY = 0; });
  const px = n => n.toFixed(2) + 'px';
  const active = () => body.dataset.view === 'top' && !body.dataset.transition && !document.hidden && root.classList.contains('layered-ready');

  function frame(now) {
    raf = 0;
    if (!active()) {
      world.classList.add('alive-off');
      if (!poll) poll = setTimeout(() => { poll = 0; last = 0; if (!raf) raf = requestAnimationFrame(frame); }, 350);
      return;
    }
    world.classList.remove('alive-off');
    const W = world.clientWidth || 1;
    const ax = W * .0042, ay = W * .0024, lx = W * .0065, ly = W * .004;
    /* The sway is slow, so while the mouse is still it only needs about 30 frames a second. */
    if (last && now - last < 30 && Math.abs(tgtX * lx - lookX) + Math.abs(tgtY * ly - lookY) < .08) { raf = requestAnimationFrame(frame); return; }
    const dt = last ? Math.min(.1, (now - last) / 1000) : 0;
    last = now;
    clock += dt;
    lookX += (tgtX * lx - lookX) * Math.min(1, dt * 3.2);
    lookY += (tgtY * ly - lookY) * Math.min(1, dt * 3.2);
    const t = clock;
    const sx = ax * (Math.sin(t * .37) + .4 * Math.sin(t * .113 + 2)) / 1.4;
    const sy = ay * (Math.sin(t * .29 + 1) + .3 * Math.sin(t * .171)) / 1.3;
    const s = world.style;
    s.setProperty('--sway-x', px(sx)); s.setProperty('--sway-y', px(sy));
    s.setProperty('--look-x', px(lookX)); s.setProperty('--look-y', px(lookY));
    if (now - lastDust > 30) {
      const step = lastDust ? Math.min(.1, (now - lastDust) / 1000) : .033;
      lastDust = now;
      layers.forEach(l => drawField(l, t, step));
    }
    if (now - lastSky > 62) { lastSky = now; drawSky(t); }
    raf = requestAnimationFrame(frame);
  }
  const start = () => { if (!raf) raf = requestAnimationFrame(frame); };
  document.addEventListener('visibilitychange', () => { last = 0; if (!document.hidden) start(); });
  new MutationObserver(() => { last = 0; start(); }).observe(body, { attributes: true, attributeFilter: ['data-view', 'data-transition'] });
  new MutationObserver(() => start()).observe(root, { attributes: true, attributeFilter: ['class'] });
  start();
})();
