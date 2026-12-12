// Shared helpers for Tosco's application pages.
// Tegaki handwriting (gkurt/tegaki, MIT): SVGs made with the tegaki CLI, replayed on demand.
(function () {
  const base = document.currentScript.src.replace(/apply\.js.*$/, '');
  const cache = {};
  let uid = 0;

  async function load(key) {
    if (!cache[key]) cache[key] = fetch(base + 'tegaki/' + key + '.svg').then(r => r.text());
    return cache[key];
  }

  // Put a handwriting note into el and draw it now.
  async function write(el, key) {
    const raw = await load(key);
    const p = 'n' + (uid++) + '-';
    const txt = raw.replace(/id="tk-/g, 'id="' + p + 'tk-').replace(/url\(#tk-/g, 'url(#' + p + 'tk-')
      .replace(/href="#tk-/g, 'href="#' + p + 'tk-');
    el.innerHTML = txt;
    const svg = el.querySelector('svg');
    if (!svg) return;
    svg.removeAttribute('width'); svg.removeAttribute('height');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', el.dataset.label || key);
    try { svg.setCurrentTime(0); svg.unpauseAnimations(); } catch (e) {}
  }
  window.tegakiWrite = write;

  // Any [data-tegaki] writes itself the first time it scrolls into view.
  function initScroll() {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { write(e.target, e.target.dataset.tegaki); io.unobserve(e.target); }
    }), { threshold: 0.4 });
    document.querySelectorAll('[data-tegaki]').forEach(el => io.observe(el));
  }

  // Ad anatomy players: a video, a beat bar under it, and a handwritten note for the live beat.
  function initPlayers() {
    document.querySelectorAll('.anatomy').forEach(box => {
      const v = box.querySelector('video');
      const beats = JSON.parse(box.dataset.beats);
      const bar = box.querySelector('.beats');
      const note = box.querySelector('.note');
      const say = box.querySelector('.say');
      const total = parseFloat(box.dataset.len);
      let cur = -1;
      beats.forEach((b, i) => {
        const s = document.createElement('button');
        s.className = 'beat';
        s.style.flex = (b[1] - b[0]) / total;
        s.innerHTML = '<span>' + b[3] + '</span>';
        s.title = b[4];
        s.onclick = () => { v.currentTime = b[0] + 0.05; v.play().catch(() => {}); };
        bar.appendChild(s);
      });
      const head = document.createElement('i'); head.className = 'head'; bar.appendChild(head);
      function tick() {
        const t = v.currentTime;
        head.style.left = (100 * t / total) + '%';
        const i = beats.findIndex(b => t >= b[0] && t < b[1]);
        if (i !== cur && i >= 0) {
          cur = i;
          bar.querySelectorAll('.beat').forEach((x, j) => x.classList.toggle('on', j === i));
          write(note, beats[i][2]);
          say.textContent = beats[i][4];
        }
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
      const io = new IntersectionObserver(es => es.forEach(e => {
        if (e.isIntersecting) v.play().catch(() => {}); else v.pause();
      }), { threshold: 0.5 });
      io.observe(v);
    });
  }

  document.addEventListener('DOMContentLoaded', () => { initScroll(); initPlayers(); });
})();
