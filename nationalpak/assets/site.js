/* NATPAK concept: shared motion layer (header, reveals, ink, badge rotation, tilt, magnetic buttons, toast) */
(function(){
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine=matchMedia('(pointer:fine)').matches;
const cl=x=>Math.max(0,Math.min(1,x));
window.NP={$, $$, reduce, cl};

/* header */
const hdr=$('header.top');
const onScroll=()=>{hdr&&hdr.classList.toggle('scrolled',scrollY>8)};
addEventListener('scroll',onScroll,{passive:true});onScroll();
const burger=$('.burger');burger&&burger.addEventListener('click',()=>{hdr.classList.toggle('open');burger.setAttribute('aria-expanded',hdr.classList.contains('open'))});
$$('nav.main a').forEach(a=>a.addEventListener('click',()=>hdr.classList.remove('open')));

/* reveals */
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.12,rootMargin:'0px 0px -6% 0px'});
$$('.rv').forEach(el=>reduce?el.classList.add('in'):io.observe(el));
NP.observe=el=>reduce?el.classList.add('in'):io.observe(el);

/* ink: tegaki SVGs paused and driven by scroll (or time for data-mode="time") */
const INK=[];
$$('.ink').forEach(el=>{const sv=el.querySelector('svg');if(!sv)return;try{sv.pauseAnimations();sv.setCurrentTime(0)}catch(e){}
  INK.push({el,sv,end:+el.dataset.end||2,k:-1,mode:el.dataset.mode||'scroll',t0:null,delay:+(el.dataset.delay||0)})});
function setInk(o,k){k=reduce?(k>0?1:0):cl(k);if(Math.abs(k-o.k)<.002)return;o.k=k;try{o.sv.setCurrentTime(o.end*k+.001)}catch(e){}}
NP.inkAll=()=>INK.forEach(o=>setInk(o,1));

/* rotating badges + tilt */
const rings=$$('.badge .ring');
function frame(t){
  const vh=innerHeight;
  INK.forEach(o=>{
    if(o.mode==='time'){
      const r=o.el.getBoundingClientRect();
      if(o.t0===null&&r.top<vh&&r.bottom>0)o.t0=t;
      if(o.t0!==null)setInk(o,(t-o.t0)/1000/(o.end)-o.delay/o.end);
    }else{
      const r=o.el.getBoundingClientRect();
      // starts writing when the note enters the lower 85% of the viewport, done by ~45%
      let k=(vh*.9-r.top)/(vh*.42);
      // always finishable at the bottom of the page
      if(innerHeight+scrollY>=document.documentElement.scrollHeight-4&&r.top<vh)k=1;
      if(o.k>=1)k=1; // keep once written
      setInk(o,k);
    }
  });
  if(!reduce)rings.forEach(r=>{r.style.transform=`rotate(${(t/90+scrollY*.12)%360}deg)`});
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if(fine&&!reduce){
  $$('[data-tilt]').forEach(c=>{
    c.addEventListener('pointermove',e=>{const r=c.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;
      c.style.transform=`perspective(900px) rotateY(${x*9}deg) rotateX(${-y*7}deg) translateY(-6px)`});
    c.addEventListener('pointerleave',()=>c.style.transform='');
  });
  $$('.btn.mag').forEach(b=>{
    b.addEventListener('pointermove',e=>{const r=b.getBoundingClientRect();b.style.transform=`translate(${(e.clientX-r.left-r.width/2)*.16}px,${(e.clientY-r.top-r.height/2)*.26}px)`});
    b.addEventListener('pointerleave',()=>b.style.transform='');
  });
}

/* toast */
let tt;NP.toast=msg=>{let el=$('.toast');if(!el){el=document.createElement('div');el.className='toast';el.setAttribute('role','status');document.body.appendChild(el)}
  el.textContent=msg;el.classList.add('show');clearTimeout(tt);tt=setTimeout(()=>el.classList.remove('show'),3200)};

/* mock links: anything with data-mock just explains itself */
document.addEventListener('click',e=>{const a=e.target.closest('[data-mock]');if(!a)return;e.preventDefault();NP.toast(a.dataset.mock||'Mock link in this concept.')});
})();
