/* Living Study v4: an independently composited room, physical object portals,
   and a functional desktop. The original Canvas physics remain in main.js. */
(() => {
  'use strict';
  const root=document.documentElement, body=document.body;
  const sections=[...document.querySelectorAll('main > section[id]')];
  if(!sections.length)return;
  const ids=new Set(sections.map(s=>s.id)),nav=[...document.querySelectorAll('#primary-nav a')];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)'),compact=matchMedia('(max-width:780px)');
  const room=document.querySelector('.study-room'),world=document.querySelector('.scene-world');
  const geometry=JSON.parse(document.getElementById('scene-geometry').textContent);
  const props=Object.fromEntries([...world.querySelectorAll('[data-prop]')].map(el=>[el.dataset.prop,el]));
  const menu=document.querySelector('.menu-toggle');
  const wrapFor=id=>document.querySelector(`#${id}>.portal-wrap`);
  let current=null,pending=null,epoch=0,animations=[],roomFrame=null;
  // Page-turn keyframes are perspective matrices. Letting the browser blend two of them by decomposition makes a page
  // jump to the wrong shape for a frame or two (that was the flicker), so the matrices are blended entry by entry
  // on many fine steps instead and each step is held, never interpolated.
  const IDENT=new DOMMatrix(),isMat=v=>v==='none'||(typeof v==='string'&&v.startsWith('matrix3d('));
  function steady(frames,duration){
    if(!Array.isArray(frames))return frames;
    const timed=frames.filter(f=>f.transform!==undefined);
    if(!timed.some(f=>typeof f.transform==='string'&&f.transform.startsWith('matrix3d('))||!timed.every(f=>isMat(f.transform)))return frames;
    const n=frames.length,at=(f,i)=>f.offset===undefined?i/(n-1):f.offset;
    const pts=frames.map((f,i)=>({f,o:at(f,i)})).filter(({f})=>f.transform!==undefined)
      .map(({f,o})=>({o,m:(f.transform==='none'?IDENT:new DOMMatrix(f.transform)).toFloat64Array()})).sort((a,b)=>a.o-b.o);
    const N=Math.min(300,Math.max(120,Math.round((duration||1000)/6))),out=[];let k=0;
    for(let j=0;j<=N;j++){
      const t=j/N;while(k<pts.length-2&&t>pts[k+1].o)k++;
      const a=pts[k],b=pts[k+1]||a,span=b.o-a.o,u=span>1e-9?Math.min(1,Math.max(0,(t-a.o)/span)):1;
      out.push({offset:t,transform:`matrix3d(${a.m.map((v,i)=>v+(b.m[i]-v)*u).join(',')})`,easing:'steps(1, jump-end)'});
    }
    const rest=frames.map((f,i)=>{const {transform,...r}=f;return {r,o:at(f,i)};})
      .filter(({r})=>Object.keys(r).some(key=>key!=='offset'&&key!=='easing')).map(({r,o})=>({...r,offset:o}));
    return [...out,...rest].sort((x,y)=>x.offset-y.offset);
  }
  const animate=(el,frames,opts)=>{if(!el)return Promise.resolve();const a=el.animate(steady(frames,opts&&opts.duration),{...opts,fill:'both'});animations.push(a);return a.finished.catch(()=>{});};
  function stop(){epoch++;pending=null;for(const a of animations)a.cancel();animations=[];delete body.dataset.transition;}
  function highlight(id,on){props[id]?.classList.toggle('is-highlighted',on);}
  room.querySelectorAll('[data-object]').forEach(link=>{
    const id=link.dataset.object;
    link.addEventListener('pointerenter',()=>highlight(id,true));link.addEventListener('pointerleave',()=>highlight(id,false));
    link.addEventListener('focus',()=>highlight(id,true));link.addEventListener('blur',()=>highlight(id,false));
  });
  // The room is retained behind all routes, so its lighting, layers and camera do not reset.
  function syncScene(){
    if(current==='top'||current===null){const r=room.getBoundingClientRect();if(r.width&&r.height)roomFrame={left:r.left,top:r.top,width:r.width,height:r.height};}
    if(!roomFrame)return;
    Object.assign(world.style,{left:`${roomFrame.left}px`,top:`${roomFrame.top}px`,width:`${roomFrame.width}px`,height:`${roomFrame.height}px`});
    mapScreen(props.work,props.work.querySelector('.screen-plane'));
    const pc=wrapFor('work');if(pc&&!pc.closest('[hidden]'))mapScreen(pc,pc.querySelector('.screen-plane'));
  }
  // Projective homography: both the miniature screen and the expanded live screen
  // use the same four image corners. There is no replacement laptop at the end.
  // Homography for an arbitrary four-corner plane. Use one matrix for the
  // display and bezel, and a second for the keyboard so their hinge stays joined.
  function quadMatrix(q,W,H){
    const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q;
    const dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3;
    const det=dx1*dy2-dx2*dy1;if(Math.abs(det)<1e-7)return new DOMMatrix();
    const g=(dx3*dy2-dx2*dy3)/det,k=(dx1*dy3-dx3*dy1)/det;
    const a=x1-x0+g*x1,b=x3-x0+k*x3,d=y1-y0+g*y1,e=y3-y0+k*y3;
    return new DOMMatrix([a/W,d/W,0,g/W,b/H,e/H,0,k/H,0,0,1,0,x0,y0,0,1]);
  }
  // Keep the native perspective of the photographed laptop. Only the live display
  // is mapped to its original four corners; the chassis never warps or splits.
  function mapScreen(shell,plane){
    if(!shell||!plane)return;
    const w=shell.offsetWidth,h=shell.offsetHeight;if(!w||!h)return;
    if(shell.classList.contains('pc-shell')){plane.style.transform='none';plane.style.width='';plane.style.height='';return;}
    const q=geometry.work.screen.map(([x,y])=>[x*w,y*h]);
    const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q;
    const W=Math.max(1,(Math.hypot(x1-x0,y1-y0)+Math.hypot(x2-x3,y2-y3))/2);
    const H=Math.max(1,(Math.hypot(x3-x0,y3-y0)+Math.hypot(x2-x1,y2-y1))/2);
    plane.style.width=`${W}px`;plane.style.height=`${H}px`;plane.style.transform=quadMatrix(q,W,H).toString();
  }
  const refreshAway=()=>Object.entries(props).forEach(([id,el])=>el.classList.toggle('is-away',id===current&&id!=='top'&&id!=='work'&&id!=='writing'));
  function swap(id){
    current=id;body.dataset.view=id;
    sections.forEach(s=>s.hidden=s.id!==id);
    nav.forEach(a=>{if(a.hash==='#'+id)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
    const heading=document.getElementById(id).querySelector('h1,h2');
    document.title=id==='top'?'Nicholaus Ladislaus':`${heading?.textContent||id} | Nicholaus Ladislaus`;
    window.scrollTo({top:0,left:0,behavior:'instant'});
    refreshAway();syncScene();return heading;
  }
  function focusHeading(heading){if(!heading)return;heading.setAttribute('tabindex','-1');heading.focus({preventScroll:true});}
  function rect(el){const r=el?.getBoundingClientRect();return r?{left:r.left,top:r.top,width:r.width,height:r.height}:null;}
  function pose(from,to){return `translate3d(${from.left-to.left}px,${from.top-to.top}px,0) scale(${from.width/to.width},${from.height/to.height})`;}
  function usable(r){return r&&r.width>18&&r.height>18&&r.bottom!==0&&r.top<innerHeight&&r.left<innerWidth&&r.top+r.height>0&&r.left+r.width>0;}
  const timing={duration:860,easing:'cubic-bezier(.42,.08,.24,1)'};
  // Only the selected prop moves forward. Its live HTML surface grows from the
  // exact source box. Notebook leaves articulate independently about their spine.
  async function travel(id,opening){
    const wrap=wrapFor(id);if(!wrap)return;
    const source=rect(props[id]),target=rect(wrap),bridge=wrap.querySelector('.object-bridge');
    const surfaces=[...wrap.querySelectorAll('.portal-surface')];
    if(id==='research' && usable(source) && !compact.matches){
      const book=wrap.querySelector('.research-notebook'),left=book.querySelector('.folio-left'),right=book.querySelector('.folio-right');
      const cover=left.querySelector('.research-cover-face');
      const lb=rect(left),rb=rect(right),lw=left.offsetWidth,lh=left.offsetHeight,rw=right.offsetWidth,rh=right.offsetHeight;
      // At rest the cover lies exactly on the right page. Lift it closed, then
      // articulate around a fixed spine. The cover's reverse is the actual notes.
      const initial=[[44,36],[293,13],[475,137],[131,170]].map(([x,y])=>[source.left+x/527*source.width,source.top+y/197*source.height]);
      const finalRight=[[rb.left,rb.top],[rb.left+rw,rb.top],[rb.left+rw,rb.top+rh],[rb.left,rb.top+rh]];
      const finalLeft=[[lb.left,lb.top],[lb.left+lw,lb.top],[lb.left+lw,lb.top+lh],[lb.left,lb.top+lh]];
      const smooth=t=>t*t*(3-2*t),mix=(a,b,u)=>a.map((v,i)=>v+(b[i]-v)*u),qmix=(a,b,u)=>a.map((p,i)=>mix(p,b[i],u));
      const duration=1450,opts={duration,easing:'linear'},rev=f=>opening?f:[...f].reverse().map(x=>({...x,offset:1-x.offset}));
      const rightFrames=[],leftFrames=[],coverFrames=[];
      for(let j=0;j<=80;j++){
        const t=j/80,u=smooth(Math.min(1,t/.45)),open=smooth(Math.max(0,(t-.45)/.55));
        const rq=qmix(initial,finalRight,u);
        // Both covers share the right page's spine while lifting. At the final
        // pose the left leaf meets the left page's own spine (subpixel seam).
        const angle=Math.PI*open,c=Math.cos(angle),z=Math.sin(angle);
        const hingeTop=mix(rq[0],finalLeft[1],open),hingeBottom=mix(rq[3],finalLeft[2],open);
        const closedTop=rq[1],closedBottom=rq[2];
        const openTop=finalLeft[0],openBottom=finalLeft[3];
        const outer=(h,closed,opened)=>{const width=c>=0?closed[0]-h[0]:h[0]-opened[0];return [h[0]+(Math.abs(c)<.002?.002:c)*width,h[1]+(c>=0?closed[1]-h[1]:opened[1]-h[1])*Math.abs(c)-z*Math.min(100,lh*.18)];};
        const lq=[outer(hingeTop,closedTop,openTop),hingeTop,hingeBottom,outer(hingeBottom,closedBottom,openBottom)];
        if(t===0){lq[0]=rq[1];lq[3]=rq[2];}if(t===1)for(let k=0;k<4;k++)lq[k]=finalLeft[k];
        rightFrames.push({offset:t,transform:quadMatrix(rq.map(([x,y])=>[x-rb.left,y-rb.top]),rw,rh).toString()});
        leftFrames.push({offset:t,transform:quadMatrix(lq.map(([x,y])=>[x-lb.left,y-lb.top]),lw,lh).toString()});
        coverFrames.push({offset:t,opacity:open<.5?1:0});
      }
      await Promise.all([
        animate(book,rev([{'--v8-book-edge':0,offset:0},{'--v8-book-edge':0,offset:.94},{'--v8-book-edge':1,offset:1}]),opts),
        animate(right,rev(rightFrames),opts),animate(left,rev(leftFrames),opts),animate(cover,rev(coverFrames),opts)
      ]);return;
    }
    if(id==='writing'&&usable(source)){
      const sheet=wrap.querySelector('.feed-sheet'),box=rect(sheet),w=sheet.offsetWidth,h=sheet.offsetHeight;
      if(!w||!h)return;
      const initial=[[40,8],[161,4],[193,71],[58,78]].map(([x,y])=>[source.left+x/351*source.width,source.top+y/223*source.height]);
      // The paper travels through the stationary roller first, then comes forward
      // as one sheet. No duplicate typewriter or floating second page.
      const end=[[box.left,box.top],[box.left+w,box.top],[box.left+w,box.top+h],[box.left,box.top+h]];
      const lift=Math.min(110,innerHeight*.13),fed=initial.map(([x,y],k)=>[x,y-(k<2?lift:0)]);
      const ease=t=>t*t*(3-2*t),duration=compact.matches?820:1150,opts={duration,easing:'linear'};
      const rev=frames=>opening?frames:[...frames].reverse().map(f=>({...f,offset:1-f.offset}));
      const motion=Array.from({length:61},(_,j)=>{const t=j/60,a=t<.31?initial:fed,b=t<.31?fed:end,u=ease(t<.31?t/.31:(t-.31)/.69);return {transform:quadMatrix(a.map(([x,y],k)=>[x+(b[k][0]-x)*u-box.left,y+(b[k][1]-y)*u-box.top]),w,h).toString(),offset:t};});
      await Promise.all([animate(sheet,rev(motion),opts),animate(sheet.querySelector('.feed-impression'),rev([{opacity:1,offset:0},{opacity:1,offset:.26},{opacity:.62,offset:.43},{opacity:0,offset:.72},{opacity:0,offset:1}]),opts),animate(sheet.querySelector('.feed-copy'),rev([{opacity:0,offset:0},{opacity:0,offset:.30},{opacity:1,offset:.72},{opacity:1,offset:1}]),opts),animate(sheet.querySelector('h2'),rev([{clipPath:'inset(0 100% 0 0)',offset:0},{clipPath:'inset(0 100% 0 0)',offset:.50},{clipPath:'inset(0 75% 0 0)',offset:.58},{clipPath:'inset(0 50% 0 0)',offset:.65},{clipPath:'inset(0 25% 0 0)',offset:.72},{clipPath:'inset(0 0 0 0)',offset:.79},{clipPath:'inset(0 0 0 0)',offset:1}]),opts)]);return;
    }
    if(id==='contact'){
      const rig=wrap.querySelector('.mail-rig'),face=rig.querySelector('.mail-face'),flap=rig.querySelector('.mail-flap'),letter=rig.querySelector('.mail-letter'),wax=rig.querySelector('.mail-wax');
      const box=rect(rig);if(!usable(source)||!usable(box)){await animate(wrap,opening?[{opacity:0},{opacity:1}]:[{opacity:1},{opacity:0}],{duration:180});return;}
      const w=rig.offsetWidth,h=rig.offsetHeight;
      const q=[[53/254,3/121],[250/254,29/121],[216/254,105/121],[7/254,76/121]].map(([x,y])=>[x*w,y*h]);
      const angled=quadMatrix(q,w,h).toString(),from=pose(source,box),duration=compact.matches?850:1280;
      const reverse=frames=>opening?frames:[...frames].reverse().map(f=>({...f,offset:1-f.offset}));
      const opts={duration,easing:'linear'};
      await Promise.all([
        animate(rig,reverse([{transform:from,offset:0},{transform:'none',offset:.46,easing:'ease-out'},{transform:'none',offset:1}]),opts),
        animate(face,reverse([{transform:angled,offset:0},{transform:'none',offset:.46},{transform:'none',offset:1}]),opts),
        animate(wax,reverse([{opacity:1,offset:0},{opacity:1,offset:.43},{opacity:0,offset:.53},{opacity:0,offset:1}]),opts),
        animate(flap,reverse([{transform:'rotateX(0deg)',offset:0},{transform:'rotateX(0deg)',offset:.43},{transform:'rotateX(-180deg)',offset:.74,easing:'ease-out'},{transform:'rotateX(-180deg)',offset:1}]),opts),
        animate(letter,reverse([{transform:'translateY(84%) rotate(0deg)',clipPath:'inset(0 0 100% 0)',opacity:0,offset:0},{transform:'translateY(84%) rotate(0deg)',clipPath:'inset(0 0 100% 0)',opacity:0,offset:.62},{transform:'translateY(48%) rotate(0deg)',clipPath:'inset(0 0 45% 0)',opacity:1,offset:.79},{transform:compact.matches?'none':'rotate(-1.3deg)',clipPath:'inset(0 0 0 0)',opacity:1,offset:1}]),opts)
      ]);return;
    }
    if(!usable(source)||!usable(target)){
      await animate(wrap,opening?[{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}]:[{opacity:1},{opacity:0}],{duration:220,easing:'ease-out'});return;
    }
    // The mobile laptop has a touch-friendly, unskewed display. It still grows from the desk object.
    const duration=compact.matches?520:timing.duration,opts={...timing,duration};
    const start=pose(source,target),base=[{transform:start},{transform:'translate3d(0,0,0) scale(1,1)'}];
    const reverse=a=>opening?a:[...a].reverse().map((f,i)=>({...f,offset:f.offset===undefined?undefined:1-f.offset}));
    // The live display grows directly from the four corners of the desk screen.
    // The keyboard and physical laptop remain on the desk.
    let motion=base;
    if(id==='work'){
      const q=geometry.work.screen.map(([x,y])=>[source.left+x*source.width-target.left,source.top+y*source.height-target.top]);
      const end=[[0,0],[target.width,0],[target.width,target.height],[0,target.height]];
      motion=Array.from({length:25},(_,i)=>{
        const t=i/24,points=q.map(([x,y],j)=>[x+(end[j][0]-x)*t,y+(end[j][1]-y)*t]);
        return {transform:quadMatrix(points,target.width,target.height).toString(),offset:t};
      });
    }
    const jobs=[animate(wrap,reverse(motion),opts)];
    if(id==='work'){
      const win=wrap.querySelector('.pc-window');
      // Start on the same visible desktop that was already on the desk. Only
      // after the laptop is in reach does its Explorer window unfold.
      if(opening)setWindow(true);
      if(!win.hidden){
        const frames=[{opacity:0,transform:'translate(-35%,-23%) scale(.12)',offset:0},{opacity:0,transform:'translate(-35%,-23%) scale(.12)',offset:.54},{opacity:.95,transform:'translate(0,0) scale(.96)',offset:.89},{opacity:1,transform:'none',offset:1}];
        jobs.push(animate(win,reverse(frames),{...opts,easing:'linear'}));
      }
    }
    if(id==='research'&&compact.matches){await Promise.all(jobs);return;}
    if(bridge){
      jobs.push(animate(bridge,reverse([{opacity:1,offset:0},{opacity:1,offset:.37},{opacity:.7,offset:.57},{opacity:0,offset:.84},{opacity:0,offset:1}]),opts));
      for(const surface of surfaces){
        const frames=[{opacity:0,offset:0},{opacity:0,offset:.35},{opacity:1,offset:.6},{opacity:1,offset:1}];
        if(id==='research'){
          const silhouette='polygon(0 24%,22% 3%,45% 7%,70% 0,100% 77%,78% 93%,42% 100%,12% 98%)';
          const flat='polygon(0 0,22% 0,45% 0,100% 0,100% 100%,78% 100%,42% 100%,0 100%)';
          frames[0].clipPath=silhouette;frames[1].clipPath=silhouette;frames[2].clipPath=flat;frames[3].clipPath=flat;
        }
        jobs.push(animate(surface,reverse(frames),opts));
      }
      if(id==='research')for(const side of ['left','right']){
        const leaf=bridge.querySelector('.bridge-'+side);
        jobs.push(animate(leaf,reverse([{transform:'rotateY(0deg)',offset:0},{transform:`rotateY(${side==='left'?14:-14}deg)`,offset:.68},{transform:'rotateY(0deg)',offset:1}]),opts));
      }
      if(id==='research'||id==='art'||id==='background'){
        for(const side of ['left','right']){
          const page=wrap.querySelector('.folio-'+side);
          const angle=side==='left'?22:-19;
          jobs.push(animate(page,reverse([{transform:`perspective(1100px) rotateY(${angle}deg)`,offset:0},{transform:'perspective(1100px) rotateY(0deg)',offset:1}]),opts));
        }
      }else if(id==='contact'){
        const letter=wrap.querySelector('.contact-letter');jobs.push(animate(letter,reverse([{transform:'translateY(32%) rotate(-4deg)'},{transform:'translateY(0) rotate(1deg)'}]),opts));
      }else if(id==='writing'){
        const paper=wrap.querySelector('.typewriter-note');jobs.push(animate(paper,reverse([{transform:'translateY(48%) rotate(-2deg)'},{transform:'translateY(0) rotate(-2deg)'}]),opts));
      }
    }
    await Promise.all(jobs);
  }
  async function show(id,doAnimate=false,focus=false){
    if(!ids.has(id))id='top';if(id===pending||(id===current&&!pending))return;
    stop();const token=epoch;
    if(menu?.getAttribute('aria-expanded')==='true')menu.setAttribute('aria-expanded','false');
    if(id===current){if(focus)focusHeading(document.getElementById(id).querySelector('h1,h2'));return;}
    if(!doAnimate||reduced.matches||!Element.prototype.animate||!root.classList.contains('layered-ready')){const h=swap(id);if(focus)focusHeading(h);return;}
    pending=id;body.dataset.transition='true';let heading;
    // Returning an object to its own place before picking up another is a single
    // physical action sequence, not an overlay of a screenshot of the room.
    if(current!=='top'&&current!==null){
      const previous=current;
      await travel(previous,false);if(token!==epoch)return;
      for(const a of animations)a.cancel();animations=[];
      heading=swap('top');
    }
    if(id!=='top'){
      if(current==='top')syncScene();
      heading=swap(id);
      await travel(id,true);if(token!==epoch)return;
    }
    stop();if(id==='top'&&!reduced.matches){for(const el of document.querySelectorAll('.study-name,.room-hint,.home-caption'))el.animate([{opacity:0},{opacity:1}],{duration:210,easing:'ease-out'});}if(focus)focusHeading(heading);
  }
  const route=()=>show(location.hash.slice(1)||'top',current!==null);
  document.addEventListener('click',e=>{
    const a=e.target.closest('a[href^="#"]');if(!a||e.defaultPrevented||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;
    const id=a.hash.slice(1);if(!ids.has(id))return;e.preventDefault();
    if(id===pending||(id===current&&!pending))return;
    if(location.hash!=='#'+id){try{history.pushState(null,'','#'+id);}catch(_){location.hash=id;}}
    show(id,true,true);
  });
  window.addEventListener('popstate',route);window.addEventListener('hashchange',route);
  window.addEventListener('resize',()=>{if(body.dataset.transition){const id=location.hash.slice(1)||'top';stop();swap(ids.has(id)?id:'top');}if(current!=='top'){
      // Recompute the hidden room's proportions on viewport changes.
      const width=innerWidth;const height=width*859/1672;roomFrame={left:0,top:compact.matches?Math.min(innerHeight*.35,210):Math.max(0,(innerHeight-height)/2),width,height};
    }syncScene();},{passive:true});
  window.addEventListener('scroll',()=>{if(current==='top')syncScene();},{passive:true});
  new ResizeObserver(()=>{if(current==='top')syncScene();else if(current==='work')mapScreen(wrapFor('work'),wrapFor('work').querySelector('.screen-plane'));}).observe(room);
  reduced.addEventListener('change',()=>{const id=location.hash.slice(1)||'top';stop();swap(ids.has(id)?id:'top');});
  // Pointer-responsive depth is per object, not a translation of a flattened image.
  let px=0,py=0,tx=0,ty=0,frame=0;
  function step(){frame=0;px+=(tx-px)*.15;py+=(ty-py)*.15;world.style.setProperty('--parallax-x',`${px.toFixed(2)}px`);world.style.setProperty('--parallax-y',`${py.toFixed(2)}px`);if(Math.abs(tx-px)+Math.abs(ty-py)>.05&&!document.hidden&&!reduced.matches)frame=requestAnimationFrame(step);}
  function resetParallax(){tx=ty=0;if(!frame)frame=requestAnimationFrame(step);}
  document.addEventListener('pointermove',e=>{if(reduced.matches||e.pointerType!=='mouse'||body.dataset.transition)return;tx=(e.clientX/innerWidth-.5)*-4;ty=(e.clientY/innerHeight-.5)*-3;if(!frame)frame=requestAnimationFrame(step);},{passive:true});
  document.addEventListener('pointerleave',resetParallax);document.addEventListener('visibilitychange',resetParallax);
  // Establish exact room geometry before routing to a deep link.
  root.classList.add('study-routed');swap('top');
  const imgs=[...world.querySelectorAll('img')];Promise.all(imgs.map(img=>img.complete?Promise.resolve():new Promise(res=>{img.addEventListener('load',res,{once:true});img.addEventListener('error',res,{once:true});}))).then(()=>{
    if(imgs.every(img=>img.naturalWidth>0)){root.classList.add('layered-ready');syncScene();}
  });
  route();
  // Actual PC windows: minimize/restore, maximize, close, search and open files.
  const desktop=document.querySelector('.pc-desktop'),pcWindow=desktop.querySelector('.pc-window'),task=desktop.querySelector('.pc-task-app'),max=desktop.querySelector('[data-pc-action="maximize"]');
  const overview=document.querySelector('.project-overview'),detail=document.querySelector('.project-detail'),back=document.querySelector('.project-back'),search=desktop.querySelector('.pc-search input');
  let selected=null;detail.hidden=true;
  function setWindow(open){pcWindow.hidden=!open;task.setAttribute('aria-pressed',String(open));}
  setWindow(true);
  desktop.querySelectorAll('[data-pc-open]').forEach(el=>el.addEventListener('click',()=>setWindow(true)));
  desktop.querySelectorAll('[data-pc-action]').forEach(el=>el.addEventListener('click',()=>{
    const action=el.dataset.pcAction;
    if(action==='task')setWindow(pcWindow.hidden);
    else if(action==='maximize'){const value=pcWindow.classList.toggle('is-maximized');max.setAttribute('aria-pressed',String(value));max.textContent=value?'❐':'□';max.setAttribute('aria-label',value?'Restore Projects window':'Maximize Projects');}
    else {setWindow(false);task.focus({preventScroll:true});}
  }));
  const sidebar=desktop.querySelector('.pc-sidebar'),sideToggle=desktop.querySelector('.pc-sidebar-toggle'),windowBody=desktop.querySelector('.pc-window-body'),explorer=desktop.querySelector('.pc-explorer'),address=desktop.querySelector('.pc-address-current'),extraDetail=desktop.querySelector('.pc-extra-detail'),more=desktop.querySelector('.more-projects');
  const rows=[...sidebar.querySelectorAll('[data-explorer]')],cards=[...overview.querySelectorAll('[data-project]')],extras=[...more.querySelectorAll('[data-extra]')];
  const projectSlides=[...detail.querySelectorAll('.cx-track > .plate')],intro=desktop.querySelector('.pc-lede');
  let activeFile='all';
  function toggleSidebar(open){windowBody.classList.toggle('sidebar-open',open);sideToggle.setAttribute('aria-expanded',String(open));}
  sideToggle.addEventListener('click',()=>toggleSidebar(!windowBody.classList.contains('sidebar-open')));
  function selectFile(id,focus=false){
    const row=rows.find(r=>r.dataset.explorer===id);if(!row)return;
    activeFile=id;rows.forEach(r=>{if(r===row)r.setAttribute('aria-current','true');else r.removeAttribute('aria-current');});
    address.textContent=id==='all'?'Projects':row.textContent.trim();address.title=address.textContent;
    overview.hidden=id!=='all';detail.hidden=id==='all'||id.startsWith('extra-');extraDetail.hidden=!id.startsWith('extra-');more.hidden=id!=='all';
    intro.hidden=id!=='all';toggleSidebar(false);explorer.scrollTop=0;
    if(id.startsWith('extra-')){
      const item=extras[Number(id.split('-')[1])],target=extraDetail.querySelector('.pc-extra-content');
      target.replaceChildren();if(item){const year=document.createElement('p');year.className='extra-year';year.textContent=item.querySelector('dt').textContent;const title=document.createElement('h3');title.textContent=item.querySelector('.title').textContent;target.append(year,title);for(const p of item.querySelectorAll('dd p:not(.title)'))target.append(p.cloneNode(true));}
      if(focus)extraDetail.querySelector('.extra-back').focus({preventScroll:true});
    }else if(id!=='all'){
      projectSlides.forEach((slide,i)=>slide.hidden=i!==Number(id));
      if(focus)back.focus({preventScroll:true});
    }else if(focus){(selected||rows[0]).focus({preventScroll:true});}
  }
  rows.forEach(row=>row.addEventListener('click',()=>{selected=null;selectFile(row.dataset.explorer,compact.matches); }));
  cards.forEach(card=>card.addEventListener('click',()=>{selected=card;selectFile(card.dataset.project,true);}));
  back.addEventListener('click',()=>selectFile('all',true));extraDetail.querySelector('.extra-back').addEventListener('click',()=>selectFile('all',true));desktop.querySelector('.pc-nav-back').addEventListener('click',()=>selectFile('all',false));
  search.addEventListener('input',()=>{
    const q=search.value.trim().toLowerCase();if(activeFile!=='all')selectFile('all');
    cards.forEach(card=>card.hidden=Boolean(q&&!card.textContent.toLowerCase().includes(q)));
    extras.forEach(item=>item.hidden=Boolean(q&&!item.textContent.toLowerCase().includes(q)));
    rows.forEach(row=>row.hidden=row.dataset.explorer!=='all'&&Boolean(q&&!row.textContent.toLowerCase().includes(q)));
    if(q)more.open=extras.some(item=>!item.hidden);else more.open=false;
  });
  // Mirror the original live aurora and bubbles into the physical laptop screen.
  // Reuse the existing canvases rather than running another particle simulation.
  const backdrop=document.getElementById('backdrop'),bubbles=document.getElementById('bubbles'),wallpapers=[...document.querySelectorAll('.pc-wallpaper')];
  function mirror(){
    if(document.hidden||!(current==='work'||current==='top'))return;
    for(const canvas of wallpapers){
      if(!canvas.offsetWidth||!canvas.offsetHeight)continue;
      const w=Math.min(600,Math.max(32,Math.round(canvas.offsetWidth*.75))),h=Math.max(20,Math.round(w*canvas.offsetHeight/canvas.offsetWidth));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      const ctx=canvas.getContext('2d');ctx.clearRect(0,0,w,h);ctx.fillStyle='#10101b';ctx.fillRect(0,0,w,h);
      if(backdrop.width&&backdrop.height){ctx.drawImage(backdrop,0,0,w,h);}
      if(!reduced.matches&&bubbles.width&&bubbles.height){ctx.globalAlpha=.85;ctx.drawImage(bubbles,0,0,w,h);ctx.globalAlpha=1;}
    }
  }
  mirror();setInterval(mirror,80);window.addEventListener('nic:theme',mirror);
})();
