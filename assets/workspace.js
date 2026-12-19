/* Navigation, theme and low-cost workspace interactions. No dependencies. */
(() => {
  'use strict';
  const root = document.documentElement;
  const buttons = [...document.querySelectorAll('[data-theme-toggle]')];
  const applyTheme = (theme, persist = true) => {
    root.dataset.theme = theme;
    const day = theme === 'day';
    buttons.forEach(button => {
      button.setAttribute('aria-pressed', String(day));
      button.setAttribute('aria-label', day ? 'Switch to night mode' : 'Switch to day mode');
      const label = button.querySelector('.theme-label');
      const icon = button.querySelector('.theme-icon');
      if (label) label.textContent = day ? 'Day' : 'Night';
      if (icon) icon.textContent = day ? '☀' : '☾';
    });
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = day ? '#f5ead8' : '#151e27';
    if (persist) try { localStorage.setItem('nic-theme', theme); } catch (_) {}
    window.dispatchEvent(new Event('nic:theme'));
  };
  applyTheme(root.dataset.theme === 'day' ? 'day' : 'night', false);
  buttons.forEach(button => button.addEventListener('click', () => {
    applyTheme(root.dataset.theme === 'day' ? 'night' : 'day');
  }));
  const menu = document.querySelector('.menu-toggle');
  const menuNav = document.getElementById('primary-nav');
  if (menu && menuNav) {
    const close = () => menu.setAttribute('aria-expanded','false');
    menu.addEventListener('click', () => menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') !== 'true')));
    menuNav.addEventListener('click', e => {if (e.target.closest('a')) close();});
    document.addEventListener('keydown', e => {if(e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {close();menu.focus();}});
    document.addEventListener('click', e => {if(!e.target.closest('.study-top')) close();});
  }
  const nav = [...document.querySelectorAll('.top nav a[href^="#"]')];
  const sections = nav.map(link => ({ link, section: document.getElementById(link.hash.slice(1)) }))
    .filter(item => item.section);
  if (!document.body.classList.contains('living-study') && sections.length && 'IntersectionObserver' in window) {
    const active = id => nav.forEach(link => {
      if (link.hash === '#' + id) link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    });
    active('top');
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => { if (entry.isIntersecting) active(entry.target.id); });
    }, { rootMargin: '-18% 0px -52% 0px', threshold: 0 });
    sections.forEach(({section}) => observer.observe(section));
  }
})();

/* Gentle room depth and cursor lighting; object labels remain fixed and usable. */
(() => {
  const room = document.querySelector('.room-scene');
  if (!room) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let x = 0, y = 0, tx = 0, ty = 0, raf = 0;
  const frame = () => {
    raf = 0;
    x += (tx-x)*.16; y += (ty-y)*.16;
    room.style.setProperty('--room-dx', `${x.toFixed(2)}px`);
    room.style.setProperty('--room-dy', `${y.toFixed(2)}px`);
    if (Math.abs(tx-x)+Math.abs(ty-y)>.12 && !document.hidden && !reduced.matches) raf = requestAnimationFrame(frame);
  };
  const move = e => {
    if (reduced.matches || e.pointerType !== 'mouse') return;
    const r = room.getBoundingClientRect();
    const u = Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));
    const v = Math.max(0,Math.min(1,(e.clientY-r.top)/r.height));
    tx = (u-.5)*-8; ty = (v-.5)*-6;
    room.style.setProperty('--room-x',`${u*100}%`);
    room.style.setProperty('--room-y',`${v*100}%`);
    room.style.setProperty('--room-active','1');
    if (!raf) raf=requestAnimationFrame(frame);
  };
  const reset = () => {
    tx=ty=0;
    room.style.setProperty('--room-active','0');
    if (reduced.matches) {cancelAnimationFrame(raf);raf=0;x=y=0;room.style.setProperty('--room-dx','0px');room.style.setProperty('--room-dy','0px');}
    else if (!raf && !document.hidden) raf=requestAnimationFrame(frame);
  };
  room.addEventListener('pointermove',move,{passive:true});
  room.addEventListener('pointerleave',reset);
  room.addEventListener('pointercancel',reset);
  reduced.addEventListener('change',reset);
  document.addEventListener('visibilitychange',reset);
})();
