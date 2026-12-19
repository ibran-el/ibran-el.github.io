/*
  Room depth. A small WebGL layer that makes the workspace picture feel like a room.
  assets/workspace-depth.webp is a hand-made depth map (white is near, black is far).
  It drives four things: the room shifts as the pointer moves, focus follows the cursor
  from near to far, the room leans toward an object you hover, and it dollies into the
  object you pick before the page scrolls.
  It draws only while something is moving. Without WebGL, with reduced motion or with
  Save-Data on, the plain picture and plain links stay exactly as they were.
*/
(() => {
  'use strict';
  const scene = document.querySelector('.room-scene');
  const img = scene && scene.querySelector('.room-render');
  if (!scene || !img || !scene.dataset.depth) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const saver = navigator.connection && navigator.connection.saveData;
  if (reduce.matches || saver) return;

  const ZFAR = 3, ZNEAR = 1.4;     // distance of the farthest and nearest thing in the room
  const LEAN = 0.17;               // how far a hover leans in, as a share of a full dive
  const DIVE_MS = 720, GO_AT = 0.78, HOLD_MS = 700;

  const canvas = document.createElement('canvas');
  canvas.className = 'room-gl';
  canvas.setAttribute('aria-hidden', 'true');
  img.after(canvas);

  const gl = canvas.getContext('webgl', {
    alpha: false, antialias: false, depth: false, stencil: false,
    powerPreference: 'low-power', failIfMajorPerformanceCaveat: true
  });
  if (!gl) { canvas.remove(); return; }

  const VERT = `
    attribute vec2 aPos; varying vec2 vUv;
    void main(){ vUv = vec2(aPos.x*.5+.5, .5-aPos.y*.5); gl_Position = vec4(aPos,0.,1.); }`;

  const FRAG = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uTex, uDepth;
    uniform vec2  uC, uPan, uRes;
    uniform float uZ, uDz, uZf, uDf, uRack, uSeed, uDpr;
    const float ZFAR = ${ZFAR.toFixed(1)}, ZNEAR = ${ZNEAR.toFixed(1)}, BASE = 1.035, AMP = .03, PULL = .9;

    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float depthAt(vec2 s){ return texture2D(uDepth, clamp(s, 0., 1.)).r; }

    void main(){
      // Undo, per pixel, what the camera does: find which spot of the picture lands here.
      // Near things move and grow more than far things, which is the whole illusion.
      vec2 q = vec2(.5) + (vUv - vec2(.5)) / BASE;
      vec2 s = q;
      float d = depthAt(s);
      float dz = uZ * uDz;
      for (int i = 0; i < 4; i++) {
        float Z  = ZFAR - d * (ZFAR - ZNEAR);
        float sc = min(Z / max(Z - dz, .25), 2.8);
        vec2  T  = (vec2(.5) - uC) * uZ * PULL * uZf / Z;
        vec2  O  = uPan * (d - .45) * AMP;
        s = uC + (q - uC - T + O) / sc;
        d = depthAt(s);
      }
      s = clamp(s, 0., 1.);
      vec3 col = texture2D(uTex, s).rgb;

      // Focus pull: whatever is not at the depth you chose goes soft. A random turn per
      // pixel trades banding for a little grain.
      float coc = abs(d - uDf) * (uZ * .035 + uRack * .006);
      if (coc > .0004) {
        float turn = hash(gl_FragCoord.xy + uSeed) * 6.2832;
        vec3 acc = col;
        for (int i = 0; i < 8; i++) {
          float a = float(i) * 2.39996 + turn;
          float r = sqrt((float(i) + .5) / 8.);
          vec2 off = vec2(cos(a), sin(a)) * r * coc * vec2(1., uRes.x / uRes.y);
          acc += texture2D(uTex, clamp(s + off, 0., 1.)).rgb;
        }
        col = acc / 9.;
      }

      // Ink dots creep in as the camera dives, so the room prints like the rest of the page.
      float dots = uZ * uZ * .5;
      if (dots > .002) {
        vec2 p = mat2(.7071, -.7071, .7071, .7071) * gl_FragCoord.xy / (4.5 * uDpr);
        float r = length(fract(p) - .5);
        float lum = dot(col, vec3(.299, .587, .114));
        float rad = .64 * sqrt(clamp(lum * 1.7, 0., 1.));
        float hole = 1. - smoothstep(rad - .13, rad + .13, r);
        col = mix(col, col * (.3 + .95 * hole), dots);
      }

      // Tunnel in a little and let a little grain through.
      vec2 v = (vUv - .5) * vec2(1., .8);
      col *= 1. - uZ * .4 * smoothstep(.2, .85, length(v) * 1.6);
      col += (hash(gl_FragCoord.xy * 1.7 + uSeed) - .5) * uZ * .07;
      gl_FragColor = vec4(col, 1.);
    }`;

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src); gl.compileShader(sh);
    return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
  };
  const vs = compile(gl.VERTEX_SHADER, VERT), fs = compile(gl.FRAGMENT_SHADER, FRAG);
  const prog = gl.createProgram();
  if (!vs || !fs) { canvas.remove(); return; }
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { canvas.remove(); return; }
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  ['uTex', 'uDepth', 'uC', 'uPan', 'uRes', 'uZ', 'uDz', 'uZf', 'uDf', 'uRack', 'uSeed', 'uDpr']
    .forEach(n => { U[n] = gl.getUniformLocation(prog, n); });

  const texture = (unit, source) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };

  // State the camera is in, and where it is heading. Everything eases toward its target.
  const st = { px: 0, py: 0, z: 0, rack: 0, cx: .5, cy: .5, df: .5, dz: .9 };
  const tg = { px: 0, py: 0, z: 0, rack: 0, cx: .5, cy: .5, df: .5, dz: .9 };
  let off = false, visible = true, raf = 0, last = 0, seed = 0;
  let timeline = null, diving = false, bypass = false, holdTimer = 0, goTimer = 0, hovered = null;
  let depthData = null, dw = 0, dh = 0;
  const hot = [];

  const inOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const outCubic = t => 1 - Math.pow(1 - t, 3);

  const draw = () => {
    const zf = ZFAR - st.df * (ZFAR - ZNEAR);
    gl.uniform2f(U.uC, st.cx, st.cy);
    gl.uniform2f(U.uPan, st.px, st.py);
    gl.uniform1f(U.uZ, st.z);
    gl.uniform1f(U.uDz, st.dz);
    gl.uniform1f(U.uZf, zf);
    gl.uniform1f(U.uDf, st.df);
    gl.uniform1f(U.uRack, st.rack);
    seed = (seed + 1) % 89;
    gl.uniform1f(U.uSeed, seed * .37);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  const frame = now => {
    raf = 0;
    if (off) return;
    const dt = Math.min(.05, Math.max(.001, (now - last) / 1000 || .016));
    last = now;
    let busy = false;
    if (timeline) {
      if (timeline.t0 === null) timeline.t0 = now;
      const t = Math.min(1, (now - timeline.t0) / timeline.ms);
      st.z = timeline.from + (timeline.to - timeline.from) * timeline.ease(t);
      if (t >= 1) { const done = timeline.done; timeline = null; tg.z = st.z; if (done) done(); }
      else busy = true;
    } else {
      st.z += (tg.z - st.z) * (1 - Math.exp(-dt * 7));
      if (Math.abs(tg.z - st.z) < .0015) st.z = tg.z; else busy = true;
    }
    const kp = 1 - Math.exp(-dt * 8), kc = 1 - Math.exp(-dt * 10), kf = 1 - Math.exp(-dt * 6);
    st.px += (tg.px - st.px) * kp; st.py += (tg.py - st.py) * kp;
    if (Math.abs(tg.px - st.px) < .0008 && Math.abs(tg.py - st.py) < .0008) { st.px = tg.px; st.py = tg.py; }
    else busy = true;
    st.rack += (tg.rack - st.rack) * kf;
    if (Math.abs(tg.rack - st.rack) < .004) st.rack = tg.rack; else busy = true;
    st.df += (tg.df - st.df) * kf;
    if (Math.abs(tg.df - st.df) > .002) { if (st.rack > .01 || st.z > .002) busy = true; } else st.df = tg.df;
    if (st.z > .002 || tg.z > .002) {
      ['cx', 'cy', 'dz'].forEach(k => {
        st[k] += (tg[k] - st[k]) * kc;
        if (Math.abs(tg[k] - st[k]) > .001) busy = true; else st[k] = tg[k];
      });
    } else { st.cx = tg.cx; st.cy = tg.cy; st.dz = tg.dz; }
    draw();
    if (busy || timeline) request();
  };
  const request = () => {
    if (!raf && !off && visible && !document.hidden) raf = requestAnimationFrame(frame);
  };

  const resize = () => {
    const w = scene.clientWidth, h = scene.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const cw = Math.min(Math.round(w * dpr), 1536), ch = Math.round(cw * h / w);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    gl.viewport(0, 0, cw, ch);
    gl.uniform2f(U.uRes, cw, ch);
    gl.uniform1f(U.uDpr, cw / w);
    request();
  };

  // Read the depth map once so each object knows how far away it is.
  const depthAtPoint = (x, y) => {
    const px = Math.round(x * (dw - 1)), py = Math.round(y * (dh - 1));
    let sum = 0, n = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const xx = Math.min(dw - 1, Math.max(0, px + i)), yy = Math.min(dh - 1, Math.max(0, py + j));
      sum += depthData[(yy * dw + xx) * 4]; n++;
    }
    return sum / n / 255;
  };
  const shotFor = (cx, cy, hitW) => {
    const df = depthAtPoint(cx, cy);
    const scale = Math.min(2.1, Math.max(1.5, .6 / hitW));       // how big the object gets
    const zf = ZFAR - df * (ZFAR - ZNEAR);
    return { cx, cy, df, dz: zf * (1 - 1 / scale) };
  };
  const percent = (el, name) => parseFloat(el.style.getPropertyValue(name)) / 100;

  const lean = h => {
    if (diving) return;
    hovered = h;
    Object.assign(tg, { cx: h.cx, cy: h.cy, df: h.df, dz: h.dz, z: LEAN });
    request();
  };
  const settle = () => { hovered = null; if (!diving) { tg.z = 0; request(); } };

  const resetNow = () => {
    clearTimeout(holdTimer); clearTimeout(goTimer);
    timeline = null; diving = false; hovered = null; scene.classList.remove('waking'); tg.z = st.z = 0; tg.rack = st.rack = 0;
    scene.classList.remove('diving');
    if (!off) draw();
  };

  const dive = (h, go) => {
    if (diving) return;
    diving = true;
    scene.classList.add('diving');
    Object.assign(st, { cx: h.cx, cy: h.cy, df: h.df, dz: h.dz });
    Object.assign(tg, { cx: h.cx, cy: h.cy, df: h.df, dz: h.dz, rack: 0 });
    timeline = { t0: null, ms: DIVE_MS, from: st.z, to: 1, ease: inOut, done: () => {
      // Still here after the scroll? Then glide back out.
      holdTimer = setTimeout(() => {
        if (!diving) return;
        timeline = { t0: null, ms: 800, from: 1, to: 0, ease: inOut, done: () => { diving = false; scene.classList.remove('diving'); } };
        request();
      }, HOLD_MS);
    } };
    goTimer = setTimeout(() => { bypass = true; try { go(); } finally { bypass = false; } }, DIVE_MS * GO_AT);
    request();
  };

  const wire = () => {
    scene.querySelectorAll('.room-link').forEach(el => {
      const hitW = percent(el, '--hit-w') || .2;
      const h = Object.assign(shotFor(percent(el, '--x'), percent(el, '--y'), hitW), { el, href: el.getAttribute('href') });
      hot.push(h);
      ['pointerenter', 'focus'].forEach(ev => el.addEventListener(ev, () => lean(h)));
      ['pointerleave', 'blur'].forEach(ev => el.addEventListener(ev, settle));
    });
    const byHref = href => hot.find(h => h.href === href && !h.el.classList.contains('lamp-link'));
    const onClick = e => {
      if (bypass || off || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.currentTarget;
      if (a.target && a.target !== '_self') return;
      const h = a.classList.contains('room-link') ? hot.find(x => x.el === a) : byHref(a.getAttribute('href'));
      if (!h || h.el.classList.contains('lamp-link') || !visible) return;
      e.preventDefault();
      dive(h, () => a.click());
    };
    document.querySelectorAll('.room-link:not(.lamp-link), .room-index a').forEach(a => a.addEventListener('click', onClick));

    scene.addEventListener('pointermove', e => {
      if (off) return;
      const r = scene.getBoundingClientRect();
      const u = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      const v = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
      tg.px = (u - .5) * 2; tg.py = (v - .5) * 2;
      if (!diving && !hovered && depthData) { tg.df = depthAtPoint(u, v); tg.rack = 1; }
      request();
    }, { passive: true });
    const level = () => { tg.px = tg.py = 0; if (!diving) tg.rack = 0; request(); };
    scene.addEventListener('pointerleave', level);
    scene.addEventListener('pointercancel', level);
  };

  const disable = () => {
    off = true; resetNow();
    scene.classList.remove('gl-on', 'gl-ready');
  };

  const load = src => new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im); im.onerror = reject;
    im.src = src;
  });

  const start = async () => {
    const depthImg = await load(new URL(scene.dataset.depth, document.baseURI).href);
    if (!(img.complete && img.naturalWidth)) await new Promise((ok, no) => { img.addEventListener('load', ok, { once: true }); img.addEventListener('error', no, { once: true }); });
    try { await img.decode(); } catch (_) { /* a decoded picture is a bonus, not a need */ }

    const probe = document.createElement('canvas');
    dw = probe.width = depthImg.naturalWidth; dh = probe.height = depthImg.naturalHeight;
    const ctx = probe.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(depthImg, 0, 0);
    depthData = ctx.getImageData(0, 0, dw, dh).data;

    gl.uniform1i(U.uTex, 0); gl.uniform1i(U.uDepth, 1);
    texture(0, img); texture(1, depthImg);
    wire();
    resize();

    // First visit this session: wake up zoomed in on the laptop, then pull back out.
    let played = false;
    try { played = sessionStorage.getItem('nic-intro') === '1'; } catch (_) {}
    const r = scene.getBoundingClientRect();
    const inView = r.top < innerHeight * .6 && r.bottom > innerHeight * .3 && !location.hash;
    if (!played && inView) {
      const laptop = hot.find(h => h.href === '#work');
      if (laptop) {
        Object.assign(st, { cx: laptop.cx, cy: laptop.cy, df: laptop.df, dz: laptop.dz });
        Object.assign(tg, { cx: laptop.cx, cy: laptop.cy, df: laptop.df, dz: laptop.dz });
        st.z = .5;
        scene.classList.add('waking');
        timeline = { t0: null, ms: 2100, from: .5, to: 0, ease: outCubic, done: () => scene.classList.remove('waking') };
      }
      try { sessionStorage.setItem('nic-intro', '1'); } catch (_) {}
    }
    draw();
    scene.classList.add('gl-on');
    setTimeout(() => { if (!off) scene.classList.add('gl-ready'); }, 450);
    request();
  };

  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); disable(); });
  new ResizeObserver(resize).observe(scene);
  new IntersectionObserver(entries => {
    visible = entries[entries.length - 1].isIntersecting;
    if (visible) request(); else if (diving) resetNow();
  }, { threshold: 0 }).observe(scene);
  document.addEventListener('visibilitychange', request);
  window.addEventListener('pageshow', e => { if (e.persisted) resetNow(); });
  reduce.addEventListener('change', () => { if (reduce.matches) disable(); });

  start().catch(() => { canvas.remove(); off = true; });
})();
