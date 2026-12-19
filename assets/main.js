/*
  Draws the hero (a name that resolves out of noise) and the five project artworks, runs the project carousel and paints the page background.
  Plain JavaScript on <canvas>, no libraries. Colours come from the CSS variables in style.css.
  Animations pause when off screen, and stop entirely if the visitor prefers reduced motion.
*/
(() => {
  'use strict';

  const root = document.documentElement;
  const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');
  const mqDark = matchMedia('(prefers-color-scheme: dark)');
  const cssVar = (name) => getComputedStyle(root).getPropertyValue(name).trim();
  const readPalette = () => ({
    paper: cssVar('--paper'),
    plate: cssVar('--plate'),
    ink: cssVar('--ink'),
    muted: cssVar('--muted'),
    c: cssVar('--cyan'),
    m: cssVar('--magenta'),
    y: cssVar('--yellow'),
    blend: cssVar('--blend') || 'multiply'
  });

  let P = readPalette();
  const repaints = [];
  mqDark.addEventListener('change', () => {
    P = readPalette();
    repaints.forEach((fn) => fn());
  });

  window.addEventListener('nic:theme', () => {
    P = readPalette();
    repaints.forEach((fn) => fn());
  });

  const TAU = Math.PI * 2;
  const FONT_D = '"Syne","Helvetica Neue",Arial,sans-serif';
  const FONT_T = '"Newsreader",Georgia,serif';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  // Small seeded random generator so every artwork looks the same on every visit
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function circle(ctx, x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
  }

  /* ---------------------------------------------------------------
     Plate runner: sizing, pointer, visibility and the animation loop
     --------------------------------------------------------------- */
  function makePlate(canvas, impl) {
    const ctx = canvas.getContext('2d');
    const s = {
      w: 0,
      h: 0,
      dpr: 1,
      time: 0,
      visible: false,
      raf: 0,
      last: 0,
      state: null,
      ptr: { x: 0, y: 0, active: false }
    };
    let pending = false;

    const paint = () => {
      if (!s.w) return;
      ctx.save();
      ctx.clearRect(0, 0, s.w, s.h);
      ctx.fillStyle = P.plate;
      ctx.fillRect(0, 0, s.w, s.h);
      impl.draw(ctx, s, P);
      ctx.restore();
    };

    const repaintOnce = () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        if (impl.update) impl.update(s, 0.016);
        paint();
      });
    };

    const frame = (now) => {
      s.raf = 0;
      if (!s.visible) return;
      const dt = s.last ? Math.min((now - s.last) / 1000, 0.05) : 0.016;
      s.last = now;
      s.time += dt;
      if (impl.update) impl.update(s, dt);
      paint();
      s.raf = requestAnimationFrame(frame);
    };

    const run = () => {
      if (!s.visible) return;
      if (mqReduce.matches) {
        repaintOnce();
      } else if (!s.raf) {
        s.last = 0;
        s.raf = requestAnimationFrame(frame);
      }
    };

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      if (!r.width) return;
      s.dpr = Math.min(window.devicePixelRatio || 1, 2);
      s.w = r.width;
      s.h = r.height;
      canvas.width = Math.round(s.w * s.dpr);
      canvas.height = Math.round(s.h * s.dpr);
      ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
      s.state = impl.setup ? impl.setup(s) : null;
      paint();
    };

    if (impl.pointer) {
      const setPtr = (e) => {
        const r = canvas.getBoundingClientRect();
        s.ptr.x = e.clientX - r.left;
        s.ptr.y = e.clientY - r.top;
        s.ptr.active = true;
        if (mqReduce.matches) repaintOnce();
      };
      const clear = () => {
        s.ptr.active = false;
        if (mqReduce.matches) repaintOnce();
      };
      canvas.addEventListener('pointermove', setPtr);
      canvas.addEventListener('pointerdown', setPtr);
      canvas.addEventListener('pointerleave', clear);
      canvas.addEventListener('pointercancel', clear);
    }

    new IntersectionObserver(
      ([entry]) => {
        s.visible = entry.isIntersecting;
        if (s.visible) {
          run();
        } else {
          cancelAnimationFrame(s.raf);
          s.raf = 0;
        }
      },
      { rootMargin: '60px' }
    ).observe(canvas);

    new ResizeObserver(resize).observe(canvas);
    repaints.push(paint);
    return { s, paint, kick: run };
  }

  /* ---------------------------------------------------------------
     1. Spot the Mask: the real log-loss results, with a halftone area
     --------------------------------------------------------------- */
  const LOSS = [0.04, 0.039, 0.036, 0.014];
  const LOSS_NOTE = [
    'EfficientNet-B0 baseline',
    'Fine-tuning and test-time augmentation',
    'Ensemble with ResNet50',
    'Weighted ensemble of both models'
  ];

  function lossGeom(s) {
    const padX = s.w * 0.1;
    const top = s.h * 0.26;
    const bottom = s.h * 0.8;
    const xs = [];
    const ys = [];
    for (let i = 0; i < 4; i++) {
      xs.push(padX + (i * (s.w - 2 * padX)) / 3);
      ys.push(bottom - (LOSS[i] / 0.045) * (bottom - top));
    }
    return { padX, top, bottom, xs, ys };
  }

  function curveY(g, x) {
    for (let i = 0; i < 3; i++) {
      if (x <= g.xs[i + 1] || i === 2) {
        const t = clamp((x - g.xs[i]) / (g.xs[i + 1] - g.xs[i]), 0, 1);
        return lerp(g.ys[i], g.ys[i + 1], t);
      }
    }
    return g.ys[3];
  }

  function initLoss(canvas) {
    makePlate(canvas, {
      pointer: true,
      setup(s) {
        const prev = s.state;
        return { reveal: prev ? prev.reveal : mqReduce.matches ? 1 : 0, hover: -1 };
      },
      update(s, dt) {
        const st = s.state;
        st.reveal = Math.min(1, st.reveal + dt / 2);
        if (s.ptr.active) {
          const g = lossGeom(s);
          let best = 0;
          let bestD = Infinity;
          g.xs.forEach((x, i) => {
            const d = Math.abs(x - s.ptr.x);
            if (d < bestD) {
              bestD = d;
              best = i;
            }
          });
          st.hover = best;
        } else {
          st.hover = -1;
        }
      },
      draw(ctx, s, p) {
        const g = lossGeom(s);
        const st = s.state;
        const rev = easeOut(clamp(st.reveal, 0, 1));
        const xr = g.xs[0] + (g.xs[3] - g.xs[0]) * rev;
        const gap = Math.max(8, s.w / 46);

        // Halftone dots fill the area under the curve and fade out with depth
        ctx.fillStyle = p.c;
        for (let x = g.xs[0]; x <= xr + 0.01; x += gap) {
          const cy = curveY(g, x);
          const depth = g.bottom - cy;
          for (let y = cy + gap * 0.7; y < g.bottom - gap * 0.35; y += gap) {
            const r = gap * 0.47 * Math.pow(1 - (y - cy) / depth, 0.85);
            if (r < 0.6) continue;
            circle(ctx, x, y, r);
            ctx.fill();
          }
        }

        ctx.strokeStyle = p.ink;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(g.padX - gap, g.bottom);
        ctx.lineTo(s.w - g.padX + gap, g.bottom);
        ctx.stroke();

        // The curve itself
        ctx.lineWidth = Math.max(3, s.w / 190);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(g.xs[0], g.ys[0]);
        for (let i = 0; i < 3; i++) {
          if (xr >= g.xs[i + 1]) {
            ctx.lineTo(g.xs[i + 1], g.ys[i + 1]);
          } else {
            if (xr > g.xs[i]) ctx.lineTo(xr, curveY(g, xr));
            break;
          }
        }
        ctx.stroke();

        // Version labels
        const fs = Math.max(12, s.w / 46);
        ctx.font = `600 ${fs}px ${FONT_D}`;
        ctx.textAlign = 'center';
        ctx.fillStyle = p.ink;
        for (let i = 0; i < 4; i++) ctx.fillText(`v0.${i + 1}`, g.xs[i], g.bottom + fs * 1.8);

        // Hover guide
        if (st.hover >= 0) {
          ctx.save();
          ctx.setLineDash([3, 5]);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(g.xs[st.hover], g.ys[st.hover]);
          ctx.lineTo(g.xs[st.hover], g.bottom);
          ctx.stroke();
          ctx.restore();
        }

        // Points
        const pr = Math.max(6, s.w / 100);
        for (let i = 0; i < 4; i++) {
          if (g.xs[i] > xr + 1) continue;
          const x = g.xs[i];
          const y = g.ys[i];
          if (i === 3) {
            // Final point: a yellow ink layer slightly out of register behind the magenta
            ctx.fillStyle = p.y;
            circle(ctx, x + pr * 0.45, y + pr * 0.4, pr * 1.9);
            ctx.fill();
            ctx.fillStyle = p.m;
            circle(ctx, x - pr * 0.15, y, pr * 1.9);
            ctx.fill();
            ctx.lineWidth = 3;
            circle(ctx, x, y, pr * 1.9);
            ctx.stroke();
          } else {
            ctx.fillStyle = p.plate;
            ctx.lineWidth = 3;
            circle(ctx, x, y, pr);
            ctx.fill();
            ctx.stroke();
          }
          if (st.hover === i) {
            ctx.lineWidth = 1.5;
            circle(ctx, x, y, pr * 3);
            ctx.stroke();
          }
        }

        // Readout of the selected version (the final score by default)
        if (rev > 0.97 || st.hover >= 0) {
          const k = st.hover >= 0 ? st.hover : 3;
          const big = clamp(s.w * 0.1, 36, 84);
          ctx.textAlign = 'left';
          ctx.fillStyle = p.ink;
          ctx.font = `800 ${big}px ${FONT_D}`;
          ctx.fillText(LOSS[k].toFixed(3), g.padX - gap * 0.5, big + s.h * 0.035);
          ctx.fillStyle = p.muted;
          ctx.font = `italic 400 ${Math.max(13, s.w / 42)}px ${FONT_T}`;
          ctx.fillText(`v0.${k + 1}, ${LOSS_NOTE[k]}`, g.padX - gap * 0.5, big + s.h * 0.035 + Math.max(13, s.w / 42) * 1.5);
        }
      }
    });
  }

  /* ---------------------------------------------------------------
     2. Bundesliga Wrapped: a passing network that builds up on a pitch
     --------------------------------------------------------------- */
  const PLAYERS = [
    [6, 34], [24, 9], [22, 25], [22, 43], [24, 59], [42, 24],
    [42, 44], [64, 11], [66, 34], [64, 57], [84, 34]
  ];
  const LINKS = [
    [0, 2], [0, 3], [1, 2], [2, 3], [3, 4], [2, 5], [3, 6], [5, 6], [1, 5], [4, 6], [5, 8],
    [6, 8], [5, 7], [6, 9], [7, 8], [8, 9], [8, 10], [7, 10], [9, 10], [1, 7], [4, 9]
  ];

  function initPitch(canvas) {
    const place = (s, i) => {
      const m = s.w * 0.04;
      const pw = s.w - 2 * m;
      const ph = (pw * 68) / 105;
      const y0 = (s.h - ph) / 2;
      const t = s.time;
      const dx = Math.sin(t * 0.7 + i * 1.7) * 0.9;
      const dy = Math.cos(t * 0.6 + i * 2.3) * 0.9;
      return [m + ((PLAYERS[i][0] + dx) / 105) * pw, y0 + ((PLAYERS[i][1] + dy) / 68) * ph];
    };

    makePlate(canvas, {
      pointer: true,
      setup(s) {
        const prev = s.state;
        return (
          prev || {
            counts: LINKS.map(() => 0),
            node: 0,
            link: -1,
            from: 0,
            t: 0,
            r: rng(7),
            hover: -1
          }
        );
      },
      update(s, dt) {
        const st = s.state;
        for (let i = 0; i < st.counts.length; i++) st.counts[i] *= 1 - dt * 0.04;

        // The ball travels along one link at a time
        if (st.link < 0) {
          const options = [];
          LINKS.forEach((l, i) => {
            if (l[0] === st.node || l[1] === st.node) options.push(i);
          });
          st.link = options[Math.floor(st.r() * options.length)];
          st.from = st.node;
          st.t = 0;
        }
        st.t += dt * 1.1;
        if (st.t >= 1) {
          const l = LINKS[st.link];
          st.counts[st.link] += 1;
          st.node = l[0] === st.from ? l[1] : l[0];
          st.link = -1;
        }

        // Find the player nearest to the pointer
        st.hover = -1;
        if (s.ptr.active) {
          let bestD = Math.pow(Math.max(40, s.w * 0.07), 2);
          for (let i = 0; i < PLAYERS.length; i++) {
            const [x, y] = place(s, i);
            const d = (x - s.ptr.x) ** 2 + (y - s.ptr.y) ** 2;
            if (d < bestD) {
              bestD = d;
              st.hover = i;
            }
          }
        }
      },
      draw(ctx, s, p) {
        const st = s.state;
        const m = s.w * 0.04;
        const pw = s.w - 2 * m;
        const ph = (pw * 68) / 105;
        const y0 = (s.h - ph) / 2;
        const X = (mx) => m + (mx / 105) * pw;
        const Y = (my) => y0 + (my / 68) * ph;

        // Pitch markings
        ctx.strokeStyle = p.ink;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(X(0), Y(0), X(105) - X(0), Y(68) - Y(0));
        ctx.beginPath();
        ctx.moveTo(X(52.5), Y(0));
        ctx.lineTo(X(52.5), Y(68));
        ctx.stroke();
        circle(ctx, X(52.5), Y(34), (9.15 / 105) * pw);
        ctx.stroke();
        [0, 1].forEach((side) => {
          const dir = side ? -1 : 1;
          const x0 = side ? 105 : 0;
          ctx.strokeRect(X(x0), Y(34 - 20.16), X(x0 + dir * 16.5) - X(x0), Y(34 + 20.16) - Y(34 - 20.16));
          ctx.strokeRect(X(x0), Y(34 - 9.16), X(x0 + dir * 5.5) - X(x0), Y(34 + 9.16) - Y(34 - 9.16));
        });
        ctx.globalAlpha = 1;

        const pos = PLAYERS.map((_, i) => place(s, i));
        const near = new Set();
        if (st.hover >= 0) {
          near.add(st.hover);
          LINKS.forEach((l) => {
            if (l[0] === st.hover) near.add(l[1]);
            if (l[1] === st.hover) near.add(l[0]);
          });
        }

        // Passing links get thicker the more the ball has used them
        ctx.lineCap = 'round';
        LINKS.forEach((l, i) => {
          const hot = st.hover >= 0 && (l[0] === st.hover || l[1] === st.hover);
          ctx.lineWidth = 1.5 + Math.min(st.counts[i], 10) * 0.6;
          ctx.strokeStyle = hot ? p.m : p.c;
          ctx.globalAlpha = hot ? 1 : st.hover >= 0 ? 0.15 : 0.7;
          ctx.beginPath();
          ctx.moveTo(pos[l[0]][0], pos[l[0]][1]);
          ctx.lineTo(pos[l[1]][0], pos[l[1]][1]);
          ctx.stroke();
        });
        ctx.globalAlpha = 1;

        // Players
        const r = Math.max(6, s.w / 75);
        pos.forEach(([x, y], i) => {
          const dim = st.hover >= 0 && !near.has(i);
          ctx.globalAlpha = dim ? 0.35 : 1;
          ctx.fillStyle = p.plate;
          ctx.strokeStyle = p.ink;
          ctx.lineWidth = 2.5;
          circle(ctx, x, y, r);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = st.hover === i ? p.m : p.c;
          circle(ctx, x, y, r * 0.5);
          ctx.fill();
        });
        ctx.globalAlpha = 1;

        // The ball
        if (st.link >= 0) {
          const l = LINKS[st.link];
          const a = pos[st.from];
          const b = pos[l[0] === st.from ? l[1] : l[0]];
          const t = easeOut(clamp(st.t, 0, 1));
          ctx.fillStyle = p.y;
          ctx.strokeStyle = p.ink;
          ctx.lineWidth = 2;
          circle(ctx, lerp(a[0], b[0], t), lerp(a[1], b[1], t), r * 0.75);
          ctx.fill();
          ctx.stroke();
        }
      }
    });
  }

  /* ---------------------------------------------------------------
     3. Dyslexia screening: two groups' scores, with and without mitigation
     --------------------------------------------------------------- */
  const biasCtl = { target: 0, plate: null };

  function initBias(canvas) {
    biasCtl.plate = makePlate(canvas, {
      setup(s) {
        return { m: s.state ? s.state.m : biasCtl.target };
      },
      update(s, dt) {
        const k = mqReduce.matches ? 1 : 1 - Math.exp(-dt * 5);
        s.state.m += (biasCtl.target - s.state.m) * k;
      },
      draw(ctx, s, p) {
        const m = s.state.m;
        const left = s.w * 0.08;
        const right = s.w * 0.92;
        const base = s.h * 0.72;
        const peak = s.h * 0.4;
        const sg = 0.11;
        const muA = 0.64;
        const muB = lerp(0.34, 0.62, m);
        const gauss = (u, mu) => Math.exp(-0.5 * Math.pow((u - mu) / sg, 2));
        const X = (u) => left + u * (right - left);

        const fillArea = (mu, color) => {
          ctx.beginPath();
          ctx.moveTo(left, base);
          for (let i = 0; i <= 120; i++) ctx.lineTo(X(i / 120), base - gauss(i / 120, mu) * peak);
          ctx.lineTo(right, base);
          ctx.closePath();
          ctx.fillStyle = color;
          ctx.fill();
        };
        const outline = (mu) => {
          ctx.beginPath();
          for (let i = 0; i <= 120; i++) {
            const x = X(i / 120);
            const y = base - gauss(i / 120, mu) * peak;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        };

        ctx.globalCompositeOperation = p.blend;
        fillArea(muA, p.c);
        fillArea(muB, p.m);
        ctx.globalCompositeOperation = 'source-over';

        ctx.strokeStyle = p.ink;
        ctx.lineWidth = 2;
        outline(muA);
        outline(muB);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(left - 8, base);
        ctx.lineTo(right + 8, base);
        ctx.stroke();

        // Bracket showing the gap between the groups
        const gapPx = Math.abs(X(muA) - X(muB));
        if (gapPx > 16) {
          const yb = base + s.h * 0.07;
          const x1 = X(Math.min(muA, muB));
          const x2 = X(Math.max(muA, muB));
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x1, yb);
          ctx.lineTo(x2, yb);
          ctx.moveTo(x1, yb - 6);
          ctx.lineTo(x1, yb + 6);
          ctx.moveTo(x2, yb - 6);
          ctx.lineTo(x2, yb + 6);
          ctx.stroke();
        }

        // Legend and state
        const fs = Math.max(12, s.w / 46);
        ctx.font = `600 ${fs}px ${FONT_D}`;
        ctx.textAlign = 'left';
        ctx.fillStyle = p.c;
        circle(ctx, left + fs * 0.4, s.h * 0.1, fs * 0.4);
        ctx.fill();
        ctx.fillStyle = p.m;
        circle(ctx, left + fs * 0.4, s.h * 0.1 + fs * 1.6, fs * 0.4);
        ctx.fill();
        ctx.fillStyle = p.ink;
        ctx.fillText('Ages up to 12', left + fs * 1.3, s.h * 0.1 + fs * 0.35);
        ctx.fillText('Ages over 12', left + fs * 1.3, s.h * 0.1 + fs * 1.95);

        ctx.textAlign = 'center';
        ctx.font = `800 ${clamp(s.w * 0.05, 16, 34)}px ${FONT_D}`;
        ctx.fillText(m < 0.5 ? 'Unmitigated model' : 'Mitigated model', s.w / 2, s.h * 0.93);
      }
    });

    const btn = document.querySelector('[data-bias-toggle]');
    if (btn) {
      btn.addEventListener('click', () => {
        const on = btn.getAttribute('aria-pressed') !== 'true';
        btn.setAttribute('aria-pressed', String(on));
        biasCtl.target = on ? 1 : 0;
        if (biasCtl.plate) biasCtl.plate.kick();
      });
    }
  }

  /* ---------------------------------------------------------------
     4. Univisor: your pointer is the question, the nearest passages light up
     --------------------------------------------------------------- */
  function initEmbed(canvas) {
    const CENTERS = [[0.22, 0.3], [0.7, 0.24], [0.45, 0.62], [0.8, 0.68], [0.18, 0.78]];

    makePlate(canvas, {
      pointer: true,
      setup(s) {
        if (s.state) return s.state;
        const r = rng(5);
        const pts = [];
        CENTERS.forEach((c, ci) => {
          for (let k = 0; k < 26; k++) {
            const a = r() * TAU;
            const d = Math.sqrt(-2 * Math.log(1 - r())) * 0.05;
            pts.push({ fx: c[0] + Math.cos(a) * d, fy: c[1] + Math.sin(a) * d * 1.3, ci });
          }
        });
        return { pts, qx: null, qy: null, near: [] };
      },
      update(s, dt) {
        const st = s.state;
        const t = s.time;
        const tx = s.ptr.active ? s.ptr.x : s.w * (0.5 + 0.32 * Math.sin(t * 0.5));
        const ty = s.ptr.active ? s.ptr.y : s.h * (0.5 + 0.28 * Math.sin(t * 0.37 + 1));
        if (st.qx === null) {
          st.qx = tx;
          st.qy = ty;
        }
        const k = mqReduce.matches ? 1 : 1 - Math.exp(-dt * 6);
        st.qx += (tx - st.qx) * k;
        st.qy += (ty - st.qy) * k;
        st.near = st.pts
          .map((q, i) => ({ i, d: (q.fx * s.w - st.qx) ** 2 + (q.fy * s.h - st.qy) ** 2 }))
          .sort((a, b) => a.d - b.d)
          .slice(0, 5)
          .map((o) => o.i);
      },
      draw(ctx, s, p) {
        const st = s.state;
        const r0 = Math.max(3.5, s.w / 150);
        const nearSet = new Set(st.near);
        const qx = st.qx === null ? s.w / 2 : st.qx;
        const qy = st.qy === null ? s.h / 2 : st.qy;

        // Lines from the question to its nearest passages
        ctx.strokeStyle = p.m;
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        st.near.forEach((i) => {
          ctx.beginPath();
          ctx.moveTo(qx, qy);
          ctx.lineTo(st.pts[i].fx * s.w, st.pts[i].fy * s.h);
          ctx.stroke();
        });

        st.pts.forEach((q, i) => {
          const x = q.fx * s.w;
          const y = q.fy * s.h;
          const hot = nearSet.has(i);
          const r = hot ? r0 * 1.6 : r0;
          ctx.globalAlpha = hot ? 1 : 0.55;
          ctx.lineWidth = hot ? 2.5 : 2;
          ctx.strokeStyle = p.ink;
          if (q.ci === 3 || q.ci === 4) {
            ctx.strokeStyle = q.ci === 3 ? p.c : p.ink;
            circle(ctx, x, y, r);
            ctx.stroke();
          } else {
            ctx.fillStyle = q.ci === 0 ? p.c : q.ci === 1 ? p.y : p.ink;
            circle(ctx, x, y, r);
            ctx.fill();
            if (q.ci === 1) ctx.stroke();
          }
        });
        ctx.globalAlpha = 1;

        // The question
        const qr = Math.max(11, s.w / 55);
        ctx.fillStyle = p.y;
        circle(ctx, qx + qr * 0.3, qy + qr * 0.3, qr);
        ctx.fill();
        ctx.strokeStyle = p.m;
        ctx.lineWidth = 3;
        circle(ctx, qx, qy, qr);
        ctx.stroke();
        ctx.fillStyle = p.m;
        circle(ctx, qx, qy, qr * 0.3);
        ctx.fill();
        const fs = Math.max(13, s.w / 44);
        ctx.font = `italic 500 ${fs}px ${FONT_T}`;
        ctx.fillStyle = p.ink;
        ctx.textAlign = qx > s.w * 0.75 ? 'right' : 'left';
        ctx.fillText('question', qx + (qx > s.w * 0.75 ? -qr - 6 : qr + 6), qy - qr - 2);
      }
    });
  }

  /* ---------------------------------------------------------------
     5. QR attendance: a code is scanned, then stamped Present
     --------------------------------------------------------------- */
  function initQr(canvas) {
    const N = 25;
    const buildMatrix = () => {
      const r = rng(99);
      const mx = [];
      for (let y = 0; y < N; y++) {
        mx.push([]);
        for (let x = 0; x < N; x++) mx[y].push(r() < 0.48);
      }
      [[0, 0], [N - 7, 0], [0, N - 7]].forEach(([ox, oy]) => {
        for (let dy = -1; dy <= 7; dy++) {
          for (let dx = -1; dx <= 7; dx++) {
            const x = ox + dx;
            const y = oy + dy;
            if (x < 0 || y < 0 || x >= N || y >= N) continue;
            const inside = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6;
            const ring = dx === 0 || dx === 6 || dy === 0 || dy === 6;
            const core = dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4;
            mx[y][x] = inside && (ring || core);
          }
        }
      });
      return mx;
    };

    makePlate(canvas, {
      setup(s) {
        if (s.state) return s.state;
        return { mx: buildMatrix(), p: mqReduce.matches ? 1 : 0, hold: mqReduce.matches ? 1 : 0 };
      },
      update(s, dt) {
        const st = s.state;
        if (st.p < 1) {
          st.p = Math.min(1, st.p + dt / 3.2);
          st.hold = 0;
        } else {
          st.hold += dt;
          if (st.hold > 2.6) {
            st.p = 0;
            st.hold = 0;
          }
        }
      },
      draw(ctx, s, p) {
        const st = s.state;
        const cell = (Math.min(s.w, s.h) * 0.74) / N;
        const ox = (s.w - N * cell) / 2;
        const oy = (s.h - N * cell) / 2;
        const scanY = st.p * N;
        for (let y = 0; y < N; y++) {
          for (let x = 0; x < N; x++) {
            if (!st.mx[y][x]) continue;
            ctx.fillStyle = y + 0.5 < scanY ? p.c : p.ink;
            ctx.fillRect(ox + x * cell + cell * 0.06, oy + y * cell + cell * 0.06, cell * 0.88, cell * 0.88);
          }
        }

        // Scan line
        if (st.p < 1) {
          const y = oy + scanY * cell;
          ctx.fillStyle = p.y;
          ctx.fillRect(ox - cell, y + 2, N * cell + cell * 2, 4);
          ctx.fillStyle = p.m;
          ctx.fillRect(ox - cell, y - 1, N * cell + cell * 2, 3.5);
        }

        // Stamp
        if (st.p >= 1) {
          const k = easeOut(clamp(st.hold / 0.3, 0, 1));
          const fs = cell * 3.2;
          ctx.save();
          ctx.translate(s.w / 2, s.h / 2);
          ctx.rotate(-0.13);
          ctx.scale(0.8 + 0.2 * k, 0.8 + 0.2 * k);
          ctx.globalAlpha = k;
          ctx.font = `800 ${fs}px ${FONT_D}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const tw = ctx.measureText('Present').width;
          const padX = fs * 0.5;
          const padY = fs * 0.4;
          ctx.fillStyle = p.plate;
          ctx.fillRect(-tw / 2 - padX, -fs / 2 - padY, tw + padX * 2, fs + padY * 2);
          ctx.strokeStyle = p.ink;
          ctx.lineWidth = Math.max(3, cell * 0.3);
          ctx.strokeRect(-tw / 2 - padX, -fs / 2 - padY, tw + padX * 2, fs + padY * 2);
          ctx.fillStyle = p.y;
          ctx.fillText('Present', fs * 0.05, fs * 0.05);
          ctx.fillStyle = p.m;
          ctx.fillText('Present', 0, 0);
          ctx.restore();
        }
      }
    });
  }

  /* ---------------------------------------------------------------
     Hero: thousands of specks settle into the name; the pointer scatters them
     --------------------------------------------------------------- */
  function initHero() {
    const canvas = document.getElementById('hero-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const LINES = ['Nicholaus'];
    const heroFont = (px) => `800 ${px}px ${FONT_D}`;
    const ptr = { x: -9999, y: -9999, active: false };

    let W = 0;
    let H = 0;
    let N = 0;
    let size = 2;
    let px, py, vx, vy, tx, ty, delay;
    let amb = [];
    let elapsed = 0;
    let maxDelay = 1.4;
    let last = 0;
    let raf = 0;
    let visible = true;
    let idle = 0;

    function build(settled) {
      const box = canvas.parentElement.getBoundingClientRect();
      W = Math.floor(box.width);
      if (W < 50) return false;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      const probe = document.createElement('canvas').getContext('2d');
      probe.font = heroFont(100);
      const widest = Math.max(...LINES.map((l) => probe.measureText(l).width));
      const S = Math.min((W / widest) * 100 * 0.985, 260);
      const lineH = S * 0.96;
      H = Math.ceil(lineH * LINES.length + S * 0.3);

      canvas.style.height = `${H}px`;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Sample the pixels of the name; each speck will settle on one of them
      const off = document.createElement('canvas');
      off.width = W;
      off.height = H;
      const o = off.getContext('2d');
      o.fillStyle = '#000';
      o.font = heroFont(S);
      o.textBaseline = 'alphabetic';
      LINES.forEach((line, i) => o.fillText(line, 0, S * 0.16 + lineH * (i + 0.82)));
      const data = o.getImageData(0, 0, W, H).data;
      const step = S < 90 ? 1 : 2;
      const pts = [];
      for (let y = 0; y < H; y += step) {
        for (let x = 0; x < W; x += step) {
          if (data[(y * W + x) * 4 + 3] > 140) pts.push(x, y);
        }
      }
      const total = pts.length / 2;
      if (!total) return false;

      size = Math.max(1.5, S / 72);
      const cap = W < 640 ? 9000 : 17000;
      N = Math.min(total, cap, Math.round((total * step * step * 0.72) / (size * size)));

      // Pick N random target pixels
      const idx = new Uint32Array(total);
      for (let i = 0; i < total; i++) idx[i] = i;
      for (let i = 0; i < N; i++) {
        const j = i + Math.floor(Math.random() * (total - i));
        const tmp = idx[i];
        idx[i] = idx[j];
        idx[j] = tmp;
      }

      px = new Float32Array(N);
      py = new Float32Array(N);
      vx = new Float32Array(N);
      vy = new Float32Array(N);
      tx = new Float32Array(N);
      ty = new Float32Array(N);
      delay = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        tx[i] = pts[idx[i] * 2];
        ty[i] = pts[idx[i] * 2 + 1];
        px[i] = settled ? tx[i] : Math.random() * W;
        py[i] = settled ? ty[i] : Math.random() * H;
        delay[i] = Math.random() * 0.8 + (tx[i] / W) * 0.6;
      }
      maxDelay = 1.4;

      // A little noise that never settles, so the page keeps a trace of where it started
      const ambN = W < 640 ? 90 : 260;
      amb = [];
      for (let i = 0; i < ambN; i++) {
        amb.push({
          x: Math.random() * W,
          y: Math.random() * H,
          vx: (Math.random() - 0.5) * 14,
          vy: (Math.random() - 0.5) * 14,
          k: 1 + Math.floor(Math.random() * 3)
        });
      }
      elapsed = settled ? maxDelay + 4 : 0;
      return true;
    }

    function step(dt) {
      elapsed += dt;
      const R = Math.min(110, Math.max(48, W * 0.19));
      const R2 = R * R;
      const act = ptr.active;
      const damp = Math.exp(-6 * dt);
      const drift = Math.exp(-2.5 * dt);
      for (let i = 0; i < N; i++) {
        if (elapsed < delay[i]) {
          vx[i] += (Math.random() - 0.5) * 900 * dt;
          vy[i] += (Math.random() - 0.5) * 900 * dt;
          vx[i] *= drift;
          vy[i] *= drift;
        } else {
          vx[i] += (tx[i] - px[i]) * 42 * dt;
          vy[i] += (ty[i] - py[i]) * 42 * dt;
          vx[i] *= damp;
          vy[i] *= damp;
        }
        if (act) {
          const dx = px[i] - ptr.x;
          const dy = py[i] - ptr.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < R2 && d2 > 0.01) {
            const d = Math.sqrt(d2);
            const f = 1 - d / R;
            const a = f * f * 4200 * dt;
            vx[i] += (dx / d) * a;
            vy[i] += (dy / d) * a;
          }
        }
        px[i] += vx[i] * dt;
        py[i] += vy[i] * dt;
        if (px[i] < 0) { px[i] = 0; vx[i] = Math.abs(vx[i]); }
        else if (px[i] > W) { px[i] = W; vx[i] = -Math.abs(vx[i]); }
        if (py[i] < 0) { py[i] = 0; vy[i] = Math.abs(vy[i]); }
        else if (py[i] > H) { py[i] = H; vy[i] = -Math.abs(vy[i]); }
      }
      for (const a of amb) {
        a.x += a.vx * dt;
        a.y += a.vy * dt;
        if (a.x < 0) a.x += W; else if (a.x > W) a.x -= W;
        if (a.y < 0) a.y += H; else if (a.y > H) a.y -= H;
        if (act) {
          const dx = a.x - ptr.x;
          const dy = a.y - ptr.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < R2 && d2 > 0.01) {
            const d = Math.sqrt(d2);
            a.x += (dx / d) * (1 - d / R) * 90 * dt;
            a.y += (dy / d) * (1 - d / R) * 90 * dt;
          }
        }
      }
    }

    function draw() {
      if (!N) return;
      ctx.clearRect(0, 0, W, H);
      // The name always sits on the night study, so in day mode keep its main ink light.
      const colors = [root.dataset.theme === 'day' ? '#fff6ea' : P.ink, P.c, P.m, P.y];
      const offs = [[0, 0], [-1.1, 0.6], [1.1, -0.6], [0.4, 1.2]];
      const b = [0, Math.floor(N * 0.58), Math.floor(N * 0.76), Math.floor(N * 0.94), N];
      const h = size / 2;
      for (let k = 0; k < 4; k++) {
        ctx.fillStyle = colors[k];
        const ox = offs[k][0] - h;
        const oy = offs[k][1] - h;
        for (let i = b[k]; i < b[k + 1]; i++) {
          let jx = 0;
          let jy = 0;
          const t = elapsed - delay[i];
          if (t > 0 && t < 1.5) {
            const j = (1 - t / 1.5) * 3;
            jx = (Math.random() - 0.5) * j;
            jy = (Math.random() - 0.5) * j;
          }
          ctx.fillRect(px[i] + ox + jx, py[i] + oy + jy, size, size);
        }
      }
      ctx.globalAlpha = 0.6;
      for (const a of amb) {
        ctx.fillStyle = colors[a.k];
        ctx.fillRect(a.x - h, a.y - h, size, size);
      }
      ctx.globalAlpha = 1;
    }

    function loop(now) {
      raf = 0;
      if (!visible || mqReduce.matches || document.hidden) return;
      const dt = last ? clamp((now - last) / 1000, 0, 0.033) : 0.016;
      last = now;
      step(dt);
      draw();
      if (elapsed > maxDelay + 2.5 && !ptr.active) idle += dt;
      else idle = 0;
      if (idle < 2) raf = requestAnimationFrame(loop);
    }

    function wake() {
      if (mqReduce.matches || document.hidden || raf || !visible || !N) return;
      last = 0;
      idle = 0;
      raf = requestAnimationFrame(loop);
    }

    const setPtr = (e) => {
      const r = canvas.getBoundingClientRect();
      ptr.x = e.clientX - r.left;
      ptr.y = e.clientY - r.top;
      ptr.active = true;
      wake();
    };
    const clearPtr = () => {
      ptr.active = false;
      wake();
    };
    canvas.addEventListener('pointermove', setPtr);
    canvas.addEventListener('pointerdown', setPtr);
    canvas.addEventListener('pointerleave', clearPtr);
    canvas.addEventListener('pointercancel', clearPtr);
    canvas.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') clearPtr(); });
    const replay = document.querySelector('.name-replay');
    if (replay) replay.addEventListener('click', () => {
      if (mqReduce.matches) return;
      ptr.active = false;
      if (build(false)) { draw(); wake(); }
    });
    mqReduce.addEventListener('change', () => {
      cancelAnimationFrame(raf); raf = 0; ptr.active = false;
      if (!mqReduce.matches) requestAnimationFrame(() => { if (build(true)) { draw(); wake(); } });
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { cancelAnimationFrame(raf); raf = 0; ptr.active = false; }
      else wake();
    });

    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) wake();
      else {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    }).observe(canvas);

    let resizeTimer = 0;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const wasW = W;
        if (Math.floor(canvas.parentElement.getBoundingClientRect().width) === wasW) return;
        if (build(true)) {
          draw();
          wake();
        }
      }, 150);
    });
    new ResizeObserver(() => {
      const width = Math.floor(canvas.parentElement.getBoundingClientRect().width);
      if (!mqReduce.matches && width >= 50 && width !== W && build(W > 0)) {root.classList.remove('canvas-failed');draw();wake();}
    }).observe(canvas.parentElement);
    repaints.push(draw);

    const fontReady = Promise.race([
      document.fonts.load('800 100px "Syne"'),
      new Promise((resolve) => setTimeout(resolve, 1800))
    ]).catch(() => {});

    fontReady.then(() => {
      if (mqReduce.matches) return;
      if (!build(false)) {
        // A deep-linked section may initially hide the home scene. Build when it becomes visible.
        if (canvas.parentElement.getBoundingClientRect().width >= 50) root.classList.add('canvas-failed');
        return;
      }
      root.classList.remove('canvas-failed');
      draw();
      wake();
    });
  }


  /* ---------------------------------------------------------------
     Carousel: native scroll-snap does the sliding. This adds the
     tabs, arrows, keyboard keys and a status line for screen readers.
     --------------------------------------------------------------- */
  function initCarousel(box) {
    const track = box.querySelector('.cx-track');
    const slides = track ? Array.from(track.children) : [];
    const n = slides.length;
    if (n < 2) return;

    const make = (tag, cls, text) => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text) e.textContent = text;
      return e;
    };
    const chevron = (d) =>
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + d + '"/></svg>';

    const names = slides.map((sl) => sl.dataset.tab || sl.querySelector('h3').textContent.trim());
    const titles = slides.map((sl) => sl.querySelector('h3').textContent.trim());

    box.setAttribute('role', 'group');
    box.setAttribute('aria-roledescription', 'carousel');
    box.setAttribute('aria-label', 'Projects');
    track.setAttribute('role', 'group');
    track.setAttribute('aria-label', 'Project slides');
    track.tabIndex = 0;
    slides.forEach((sl, i) => {
      sl.setAttribute('role', 'group');
      sl.setAttribute('aria-roledescription', 'slide');
      sl.setAttribute('aria-label', (i + 1) + ' of ' + n + ': ' + titles[i]);
    });

    const bar = make('div', 'cx-bar');
    const list = make('ol', 'cx-tabs');
    const mark = make('span', 'cx-mark');
    list.setAttribute('aria-label', 'Choose a project');
    const tabs = names.map((name, i) => {
      const li = make('li');
      const b = make('button', 'cx-tab', name);
      b.type = 'button';
      b.addEventListener('click', () => goTo(i));
      li.appendChild(b);
      list.appendChild(li);
      return b;
    });
    list.appendChild(mark);

    const controls = make('div', 'cx-controls');
    const count = make('span', 'cx-count');
    const prev = make('button', 'cx-btn');
    const next = make('button', 'cx-btn');
    prev.type = next.type = 'button';
    prev.setAttribute('aria-label', 'Previous project');
    next.setAttribute('aria-label', 'Next project');
    prev.innerHTML = chevron('M15 5l-7 7 7 7');
    next.innerHTML = chevron('M9 5l7 7-7 7');
    prev.addEventListener('click', () => goTo(index - 1));
    next.addEventListener('click', () => goTo(index + 1));
    controls.append(count, prev, next);

    const status = make('p', 'sr-only');
    status.setAttribute('role', 'status');

    bar.append(list, controls);
    box.insertBefore(bar, track);
    box.appendChild(status);

    let index = 0;
    let ready = false;
    const smooth = () => (mqReduce.matches ? 'auto' : 'smooth');

    function place(animate) {
      const t = tabs[index];
      mark.style.transition = animate ? '' : 'none';
      mark.style.width = t.offsetWidth + 'px';
      mark.style.transform = 'translateX(' + t.offsetLeft + 'px)';
      const want = t.offsetLeft - (list.clientWidth - t.offsetWidth) / 2;
      list.scrollTo({ left: Math.max(0, want), behavior: animate ? smooth() : 'auto' });
    }

    function show(i, animate) {
      index = i;
      tabs.forEach((t, k) => {
        if (k === i) t.setAttribute('aria-current', 'true');
        else t.removeAttribute('aria-current');
      });
      prev.disabled = i === 0;
      next.disabled = i === n - 1;
      count.textContent = i + 1 + ' / ' + n;
      place(animate);
      if (ready) status.textContent = 'Project ' + (i + 1) + ' of ' + n + ': ' + titles[i];
    }

    function goTo(i) {
      const k = clamp(i, 0, n - 1);
      track.scrollTo({ left: k * track.clientWidth, behavior: smooth() });
    }

    let ticking = false;
    let lastW = track.clientWidth;
    track.addEventListener(
      'scroll',
      () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
          ticking = false;
          // While the width is changing the position means nothing yet; the observer below realigns
          if (track.clientWidth !== lastW) return;
          const i = clamp(Math.round(track.scrollLeft / (track.clientWidth || 1)), 0, n - 1);
          if (i !== index) show(i, true);
        });
      },
      { passive: true }
    );

    track.addEventListener('keydown', (e) => {
      if (e.target !== track || e.altKey || e.ctrlKey || e.metaKey) return;
      const to = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: n - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      goTo(to);
    });

    // Keep the current slide in place when the width changes
    new ResizeObserver(() => {
      const w = track.clientWidth;
      if (!w) return;
      if (w !== lastW) {
        lastW = w;
        track.scrollTo({ left: index * w, behavior: 'auto' });
      }
      place(false);
    }).observe(track);

    show(0, false);
    // Fonts change the tab widths, so place the marker again once they load
    document.fonts.ready.then(() => place(false)).catch(() => {});
    ready = true;
  }


  /* ---------------------------------------------------------------
     Backdrop: overprinted ink ribbons and a few clear soap bubbles.
     The ribbons are drawn on a small canvas that the browser stretches
     to fit, so they come out soft and cost almost nothing. The bubbles
     are drawn crisp on a second canvas on top. Everything stays close to
     the paper colour, and the text sits on frosted glass (.glass in
     style.css), so the background never competes with the words.
     The ribbons bend towards the pointer, the bubbles drift away from it,
     and a click pops a bubble or blows a few new ones.
     --------------------------------------------------------------- */
  function initBackdrop(canvas, bubbleCanvas) {
    const rctx = canvas.getContext('2d'); // ribbons, small
    const bctx = bubbleCanvas && bubbleCanvas.getContext('2d'); // bubbles, full size
    if (!rctx || !bctx) return;

    const LO = 6; // page pixels per ribbon pixel
    const BUSY_MS = 33; // about 30 frames a second while something is moving
    const IDLE_MS = 66; // everything drifts slowly, so 15 is plenty at rest
    const REACH = 235; // how far the pointer reaches
    const MARGIN = 90; // bubbles live a little beyond the edges so they never pop in
    const MAX_BUBBLES = 30;
    const RIBBONS = [
      { key: 'c', y: 0.3, amp: 0.13, k: 1.15, sp: 0.1, ph: 0.4, wid: 0.2, kw: 1.7, wsp: 0.07, tilt: 0.16 },
      { key: 'm', y: 0.56, amp: 0.15, k: 0.9, sp: -0.08, ph: 2.3, wid: 0.23, kw: 1.3, wsp: -0.06, tilt: -0.12 },
      { key: 'y', y: 0.8, amp: 0.12, k: 1.4, sp: 0.12, ph: 4.1, wid: 0.19, kw: 2.1, wsp: 0.05, tilt: 0.1 }
    ];
    const LAYERS = [1, 0.72, 0.46, 0.24]; // each ribbon is four nested bands, so its edges fade out

    // Text that is not on a glass sheet (the name and the headings). Bubbles fade out as they reach it.
    const clearEls = Array.from(document.querySelectorAll('.hero-title, #hero-canvas, main h1, main h2, .welcome-story p, .section-lede, .plate-label, .ledger, .study-intro, .open-folio, .letter-paper, .sub, .big-links, .blog-intro, .blog-tags, .blog-feed'));
    let clearRects = [];

    const ptr = { x: -999, y: -999, tx: -999, ty: -999, s: 0, ts: 0, moved: -1e9 };
    let w = 0;
    let h = 0;
    let dpr = 1;
    let t = 4;
    let raf = 0;
    let last = 0;
    let running = false;
    let lastScroll = window.scrollY;
    let scrollUntil = 0;
    let bubbles = [];
    let slow = 0;
    let drawn = 0;
    let throttle = 1; // 1, then 2 or 3 if drawing keeps taking too long
    let rgbKey = '';
    let RGB = {};

    const toRGB = (hex) => {
      const n = parseInt((hex || '').replace('#', ''), 16);
      return Number.isNaN(n) ? [128, 128, 128] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    };
    const rgba = (c, a) => 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a.toFixed(3) + ')';
    function colours() {
      const key = [P.paper, P.c, P.m, P.y].join('|');
      if (key === rgbKey) return;
      rgbKey = key;
      RGB = { paper: toRGB(P.paper), c: toRGB(P.c), m: toRGB(P.m), y: toRGB(P.y) };
    }

    function makeBubbles() {
      const rand = rng(7);
      const small = w < 700;
      const n = small ? 7 : 13;
      const rmax = small ? 40 : 62;
      bubbles = [];
      for (let i = 0; i < n; i++) {
        const q = Math.pow(rand(), 1.7);
        const r = (small ? 9 : 11) + q * (rmax - (small ? 9 : 11));
        const z = 0.45 + 0.55 * (r / rmax);
        bubbles.push({
          x: rand() * w,
          y: rand() * h,
          r,
          z,
          vy: 5 + 13 * z + rand() * 3,
          sw: 0.25 + rand() * 0.35, // sway speed
          sa: 4 + rand() * 9, // sway reach, px per second
          ph: rand() * TAU,
          ux: 0,
          uy: 0,
          dx: -999,
          dy: -999,
          pop: -1,
          wait: 0,
          seen: 1, // how visible it is, 0 to 1 (it fades near unglassed text)
          life: 0 // 0 means it lives forever, otherwise seconds left (bubbles blown by a click)
        });
      }
    }

    function size() {
      const nw = window.innerWidth;
      // On phones the address bar changes the height while scrolling; only grow, so no gap opens up.
      const nh = nw === w ? Math.max(h, window.innerHeight) : window.innerHeight;
      const widthChanged = nw !== w;
      w = nw;
      h = nh;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.ceil(w / LO);
      canvas.height = Math.ceil(h / LO);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      bubbleCanvas.width = Math.round(w * dpr);
      bubbleCanvas.height = Math.round(h * dpr);
      bubbleCanvas.style.width = w + 'px';
      bubbleCanvas.style.height = h + 'px';
      if (widthChanged || !bubbles.length) makeBubbles();
    }

    // --- ribbons -----------------------------------------------------------
    function drawRibbons(sy) {
      const sx = canvas.width / w;
      const sc = canvas.height / h;
      rctx.setTransform(sx, 0, 0, sc, 0, 0);
      rctx.globalCompositeOperation = 'source-over';
      rctx.fillStyle = P.paper;
      rctx.fillRect(0, 0, w, h);
      rctx.globalCompositeOperation = P.blend === 'screen' ? 'screen' : 'multiply';
      const dark = root.dataset.theme ? root.dataset.theme === 'night' : mqDark.matches;
      const layerAlpha = dark ? 0.069 : 0.032; // keeps the brightest fold close to the paper colour
      const steps = Math.max(18, Math.round(w / 48));
      const reach2 = 2 * REACH * REACH;
      RIBBONS.forEach((rb, i) => {
        const top = [];
        const bot = [];
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const x = -40 + u * (w + 80);
          let c =
            h *
            (rb.y +
              rb.tilt * (u - 0.5) +
              rb.amp * Math.sin(u * TAU * rb.k * 0.6 + t * rb.sp + rb.ph) +
              rb.amp * 0.4 * Math.sin(u * TAU * rb.k * 1.3 - t * rb.sp * 1.4) +
              0.17 * Math.sin(sy / 1500 + i * 1.7));
          const hw = h * rb.wid * 0.5 * (0.22 + 0.78 * Math.abs(Math.sin(u * rb.kw * Math.PI + t * rb.wsp + rb.ph)));
          if (ptr.s > 0.01) {
            const dx = x - ptr.x;
            c += (ptr.y - c) * 0.68 * ptr.s * Math.exp(-(dx * dx) / reach2);
          }
          top.push(x, c - hw);
          bot.push(x, c + hw);
        }
        const col = RGB[rb.key];
        LAYERS.forEach((k) => {
          rctx.beginPath();
          // The band narrows to k of its width around the centre line, so mix top and bottom towards the middle
          for (let s = 0; s <= steps; s++) {
            const mid = (top[s * 2 + 1] + bot[s * 2 + 1]) / 2;
            const y = mid + (top[s * 2 + 1] - mid) * k;
            if (s === 0) rctx.moveTo(top[0], y);
            else rctx.lineTo(top[s * 2], y);
          }
          for (let s = steps; s >= 0; s--) {
            const mid = (top[s * 2 + 1] + bot[s * 2 + 1]) / 2;
            rctx.lineTo(bot[s * 2], mid + (bot[s * 2 + 1] - mid) * k);
          }
          rctx.closePath();
          rctx.fillStyle = rgba(col, layerAlpha);
          rctx.fill();
        });
      });
      rctx.globalCompositeOperation = 'source-over';
    }

    // --- bubbles -----------------------------------------------------------
    const wrapY = (b, sy) => {
      const span = h + 2 * MARGIN;
      return ((((b.y - sy * b.z * 0.35 + MARGIN) % span) + span) % span) - MARGIN;
    };

    function drawBubble(b, x, y, fade) {
      const dark = root.dataset.theme ? root.dataset.theme === 'night' : mqDark.matches;
      const a = (dark ? 0.52 : 0.36) * b.z * fade;
      const r = b.r;
      const lw = Math.max(1, r * 0.035);
      // The face is nearly clear: a faint cool tint that thickens towards the edge
      const g = bctx.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.1, x, y, r);
      g.addColorStop(0, rgba(RGB.c, 0));
      g.addColorStop(0.8, rgba(RGB.c, 0.012 * fade));
      g.addColorStop(1, rgba(RGB.m, 0.075 * fade));
      bctx.fillStyle = g;
      circle(bctx, x, y, r);
      bctx.fill();
      // Edge: cyan and magenta slightly out of register, like misregistered print
      bctx.lineWidth = lw;
      bctx.lineCap = 'round';
      bctx.strokeStyle = rgba(RGB.c, a);
      bctx.beginPath();
      bctx.arc(x, y, r - lw / 2, -2.5, -0.9);
      bctx.stroke();
      bctx.strokeStyle = rgba(RGB.m, a);
      bctx.beginPath();
      bctx.arc(x, y, r - lw / 2, 0.6, 2.2);
      bctx.stroke();
      bctx.lineWidth = Math.max(0.8, lw * 0.7);
      bctx.strokeStyle = rgba(RGB.y, a * 0.55);
      bctx.beginPath();
      bctx.arc(x, y, r - lw * 1.4, 2.6, 4.2);
      bctx.stroke();
      // A small glint
      bctx.lineWidth = Math.max(1, r * 0.05);
      bctx.strokeStyle = 'rgba(255,255,255,' + ((dark ? 0.45 : 0.9) * fade * b.z).toFixed(3) + ')';
      bctx.beginPath();
      bctx.arc(x, y, r * 0.74, -2.35, -1.8);
      bctx.stroke();
    }

    function drawPop(b, x, y) {
      const e = clamp(b.pop / 0.5, 0, 1);
      const a = (1 - e) * (1 - e);
      bctx.lineWidth = Math.max(0.8, b.r * 0.035 * (1 - e));
      bctx.strokeStyle = rgba(RGB.c, 0.4 * a);
      circle(bctx, x - 1, y, b.r * (1 + 0.5 * e));
      bctx.stroke();
      bctx.strokeStyle = rgba(RGB.m, 0.4 * a);
      circle(bctx, x + 1, y, b.r * (1 + 0.5 * e));
      bctx.stroke();
      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * TAU + b.ph;
        const d = b.r * (0.9 + 1.5 * easeOut(e));
        bctx.fillStyle = rgba(RGB[i % 3 === 0 ? 'c' : i % 3 === 1 ? 'm' : 'y'], 0.55 * a);
        circle(bctx, x + Math.cos(ang) * d, y + Math.sin(ang) * d, 1.2 + 1.6 * (1 - e));
        bctx.fill();
      }
    }

    // 1 well away from the text, down to 0.08 when a bubble would sit on it
    function clearFade(x, y, r) {
      let f = 1;
      for (let i = 0; i < clearRects.length; i++) {
        const q = clearRects[i];
        const dx = Math.max(q.left - 6 - x, 0, x - (q.right + 6));
        const dy = Math.max(q.top - 6 - y, 0, y - (q.bottom + 6));
        const k = clamp(Math.sqrt(dx * dx + dy * dy) / (r + 26), 0, 1);
        f = Math.min(f, 0.08 + 0.92 * k * k);
      }
      return f;
    }

    function drawBubbles(sy) {
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bctx.clearRect(0, 0, w, h);
      clearRects = [];
      for (let i = 0; i < clearEls.length; i++) {
        const q = clearEls[i].getBoundingClientRect();
        if (q.bottom > -100 && q.top < h + 100 && q.width > 0) clearRects.push(q);
      }
      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i];
        const y = wrapY(b, sy);
        const x = b.x;
        b.dx = x;
        b.dy = y;
        if (y < -b.r * 2 || y > h + b.r * 2) continue;
        if (b.pop >= 0) {
          if (b.pop < 0.5) drawPop(b, x, y);
          continue;
        }
        const near = clearFade(x, y, b.r);
        b.seen = near;
        const fade = (b.life > 0 ? clamp(b.life / 1.2, 0, 1) : 1) * near;
        if (fade > 0.01) drawBubble(b, x, y, fade);
      }
    }

    function draw() {
      const t0 = performance.now();
      colours();
      const sy = mqReduce.matches ? 0 : window.scrollY;
      drawRibbons(sy);
      drawBubbles(sy);
      return performance.now() - t0;
    }

    // --- motion ------------------------------------------------------------
    function step(dt) {
      t += dt;
      const ease = 1 - Math.exp(-dt * 12);
      ptr.x += (ptr.tx - ptr.x) * ease;
      ptr.y += (ptr.ty - ptr.y) * ease;
      ptr.s += (ptr.ts - ptr.s) * (1 - Math.exp(-dt * 7));
      const damp = Math.exp(-dt * 1.8);
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        if (b.pop >= 0) {
          b.pop += dt;
          if (b.pop > 0.5 && b.life > 0) {
            bubbles.splice(i, 1);
            continue;
          }
          if (b.pop > 0.5) {
            b.wait -= dt;
            if (b.wait <= 0) respawn(b);
          }
          continue;
        }
        if (b.life > 0) {
          b.life -= dt;
          if (b.life <= 0) {
            bubbles.splice(i, 1);
            continue;
          }
        }
        // Drift away from the pointer
        if (ptr.s > 0.05) {
          const dx = b.dx - ptr.x;
          const dy = b.dy - ptr.y;
          const d = Math.sqrt(dx * dx + dy * dy) || 1;
          const range = b.r + REACH * 0.7;
          if (d < range) {
            const f = Math.pow(1 - d / range, 2) * 520 * ptr.s;
            b.ux += (dx / d) * f * dt;
            b.uy += (dy / d) * f * dt;
          }
        }
        b.ux *= damp;
        b.uy *= damp;
        b.x += (Math.sin(t * b.sw + b.ph) * b.sa + b.ux) * dt;
        b.y += (-b.vy + b.uy) * dt;
        if (b.x < -b.r) b.x = w + b.r;
        else if (b.x > w + b.r) b.x = -b.r;
      }
    }

    function respawn(b) {
      b.pop = -1;
      b.x = Math.random() * w;
      b.y = h + MARGIN * 0.6;
      b.ux = b.uy = 0;
    }

    const GLASS = '.glass, .plate-label, .ledger, .hero-foot, .cx-bar, .top-inner, .foot .wrap';
    function onClick(e) {
      if (mqReduce.matches) return;
      const el = e.target;
      if (!el || !el.closest || el.closest('a, button, input, textarea, select, summary, .plate-art, #hero-canvas, p, h1, h2, h3, .signature-controls')) return;
      // A bubble behind a glass sheet is blurred away, so it cannot be popped
      const behindGlass = document.elementsFromPoint(e.clientX, e.clientY).some((n) => n.closest && n.closest(GLASS));
      if (behindGlass) return;
      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i];
        if (b.pop >= 0 || b.seen < 0.3) continue;
        const dx = e.clientX - b.dx;
        const dy = e.clientY - b.dy;
        if (dx * dx + dy * dy < (b.r + 10) * (b.r + 10)) {
          b.pop = 0;
          b.wait = 1.5 + Math.random() * 2;
          ptr.moved = performance.now();
          return;
        }
      }
      // Only empty space blows new bubbles, so selecting text or using the page never does
      if (!/^(MAIN|SECTION|DIV|BODY|HTML|HEADER|FOOTER|IMG)$/.test(el.tagName)) return;
      // Nothing there: blow a few small bubbles from the spot
      const sy = window.scrollY;
      for (let i = 0; i < 3; i++) {
        if (bubbles.length >= MAX_BUBBLES) break;
        const r = 7 + Math.random() * 9;
        const z = 0.5 + Math.random() * 0.3;
        bubbles.push({
          x: e.clientX + (Math.random() - 0.5) * 30,
          y: e.clientY + sy * z * 0.35 + (Math.random() - 0.5) * 20,
          r,
          z,
          vy: 22 + Math.random() * 16,
          sw: 0.4 + Math.random() * 0.4,
          sa: 6 + Math.random() * 8,
          ph: Math.random() * TAU,
          ux: (Math.random() - 0.5) * 60,
          uy: 0,
          dx: e.clientX,
          dy: e.clientY,
          pop: -1,
          wait: 0,
          seen: 1,
          life: 5 + Math.random() * 3
        });
      }
      ptr.moved = performance.now();
    }

    // If drawing keeps taking too long, redraw less often rather than stutter
    function govern(ms) {
      drawn++;
      if (drawn < 12) return;
      slow = ms > 14 ? slow + 1 : Math.max(0, slow - 1);
      if (slow >= 12 && throttle < 3) {
        slow = 0;
        throttle += 1;
      }
    }

    function frame(now) {
      raf = 0;
      if (!running) return;
      if (window.scrollY !== lastScroll) {
        lastScroll = window.scrollY;
        scrollUntil = now + 300;
      }
      const popping = bubbles.some((b) => b.pop >= 0 && b.pop < 0.5);
      const busy = popping || now < scrollUntil || now - ptr.moved < 1500 || Math.abs(ptr.ts - ptr.s) > 0.02;
      if (now - last >= (busy ? BUSY_MS : IDLE_MS) * throttle) {
        const dt = Math.min((now - last) / 1000, 0.25);
        last = now;
        step(dt);
        govern(draw());
      }
      raf = requestAnimationFrame(frame);
    }

    function start() {
      if (running || mqReduce.matches || document.hidden) return;
      running = true;
      last = 0;
      raf = requestAnimationFrame(frame);
    }

    function stop() {
      running = false;
      cancelAnimationFrame(raf);
      raf = 0;
    }

    function sync() {
      if (mqReduce.matches) {
        stop();
        ptr.s = 0;
        draw();
      } else {
        start();
      }
    }

    window.addEventListener(
      'pointermove',
      (e) => {
        if (mqReduce.matches) return;
        if (ptr.s < 0.05) {
          ptr.x = e.clientX;
          ptr.y = e.clientY;
        }
        ptr.tx = e.clientX;
        ptr.ty = e.clientY;
        ptr.ts = 1;
        ptr.moved = performance.now();
      },
      { passive: true }
    );
    window.addEventListener(
      'pointerdown',
      (e) => {
        if (mqReduce.matches || e.pointerType === 'mouse') return;
        ptr.x = ptr.tx = e.clientX;
        ptr.y = ptr.ty = e.clientY;
        ptr.ts = 1;
        ptr.moved = performance.now();
      },
      { passive: true }
    );
    const release = (e) => {
      if (e.pointerType !== 'mouse') ptr.ts = 0;
    };
    window.addEventListener('pointerup', release, { passive: true });
    window.addEventListener('pointercancel', release, { passive: true });
    window.addEventListener('click', onClick);
    root.addEventListener('mouseleave', () => {
      ptr.ts = 0;
    });

    let resizeTimer = 0;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        size();
        draw();
      }, 120);
    });
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : sync()));
    mqReduce.addEventListener('change', sync);
    repaints.push(draw);

    size();
    colours();
    draw();
    sync();
  }

  /* --------------------------------------------------------------- */
  const safely = (fn, ...args) => {
    try {
      fn(...args);
    } catch (err) {
      console.error(err);
    }
  };

  try {
    initHero();
  } catch (err) {
    console.error(err);
    root.classList.add('canvas-failed');
  }

  const plates = {
    'plate-loss': initLoss,
    'plate-pitch': initPitch,
    'plate-bias': initBias,
    'plate-embed': initEmbed,
    'plate-qr': initQr
  };
  Object.keys(plates).forEach((id) => {
    const el = document.getElementById(id);
    if (el) safely(plates[id], el);
  });

  const carousel = document.querySelector('[data-carousel]');
  if (carousel && !carousel.closest(".pc-desktop")) safely(initCarousel, carousel);

  const backdrop = document.getElementById('backdrop');
  if (backdrop) safely(initBackdrop, backdrop, document.getElementById('bubbles'));
})();
