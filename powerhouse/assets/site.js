/* Powerhouse Casting concept. All credits below are taken from the titles on
   Powerhouse Casting's own Vimeo uploads, linked from powerhousecasting.com/home/work/. */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  root.classList.remove('no-js'); root.classList.add('js');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  // id, brand, spot title, director, company, company role, length, hero still, hero scale
  var FILMS = [
    ['254730699', 'Avocados From Mexico', 'Super Bowl', 'David Shane', 'O Positive', '', '1:00', 1, 1],
    ['392542126', 'Coca-Cola', '', 'Steve Rogers', 'Somesuch', '', '1:30', 1, 1.34],
    ['94417876', 'Toronto Raptors', 'We The North', 'Stuart McIntyre', 'Steam Films', '', '1:02', 0, 1],
    ['262058360', 'Far Cry 5', '', 'Martin De Thurah', 'Epoch', '', '2:18', 0, 1],
    ['392559685', 'Star Wars Xbox', '', 'Garth Davis', 'Academy Films', '', '1:40', 1, 1.34],
    ['255419863', 'Wall Street Journal', '', 'Ellen Kuras', 'The Corner Shop', '', '1:00', 1, 1],
    ['88386823', 'Tim Hortons', 'Crosby', 'Mark Zibert', 'Skin & Bones', '', '1:01', 1, 1],
    ['306567654', 'JBL', '', 'Randy Krallman', 'Smuggler', '', '0:30', 1, 1],
    ['373184444', "Macy's", 'Santa Girl', 'Garth Davis', 'Circle Films', '', '2:00', 0, 1],
    ['112099770', 'Sears', '', 'Bryan Buckley', 'Hungry Man', '', '1:02', 0, 1],
    ['254731480', 'Kia Soul Turbo', '', 'Matthijs Van Heijningen', 'MJZ', '', '1:41', 0, 1],
    ['254730040', 'Southwest Airlines', '', 'Tim Godsall', 'Anonymous', '', '1:00', 0, 1],
    ['94058448', 'NABS', '', 'Neil Tardio Jr.', 'Zulu Alpha Kilo', 'Agency', '1:08', 1, 1],
    ['80906391', 'Jose Cuervo', 'Have A Story', 'Dante Ariola', '', '', '1:00', 0, 1],
    ['130472141', 'Pan Am', '', 'Mark Zibert', 'The Hive', 'Agency', '1:01', 0, 1],
    ['80489302', 'Tim Hortons', '', 'John Mastromonaco', 'JWT', 'Agency', '1:31', 0, 1],
    ['87200906', 'RGC', '', 'Stuart McIntyre', 'Steam Films', '', '0:31', 0, 1],
    ['373182240', 'EBOX', '', 'Pierre Dalpé', 'Nova Films', '', '0:34', 0, 1],
    ['80489303', 'ALS PSA', '', 'John Mastromonaco', 'Untitled', '', '1:01', 0, 1]
  ].map(function (f) {
    return { id: f[0], brand: f[1], spot: f[2], dir: f[3], co: f[4], role: f[5], len: f[6], hero: f[7], scale: f[8] };
  });
  var LB = { '130472141': 1, '254731480': 1, '262058360': 1, '392542126': 1, '392559685': 1, '80906391': 1, '373184444': 1, '80489303': 1 };
  var zoom = function (f) { return LB[f.id] ? ' style="transform:scale(1.36)"' : ''; };
  var byId = {}; FILMS.forEach(function (f) { byId[f.id] = f; });
  var thumb = function (f) { return 'assets/work/' + f.id + '.jpg'; };
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); };
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var $ = function (s, c) { return (c || doc).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); };

  /* hero title: split into letters so it can rise in, staggered */
  if (!reduce) {
    var ci = 0;
    $$('.hero h1 .fit > span').forEach(function (w) {
      var t = w.textContent; w.setAttribute('aria-label', t);
      w.innerHTML = t.split('').map(function (c) { return '<span class="ch" aria-hidden="true" style="--i:' + (ci++) + '">' + c + '</span>'; }).join('');
    });
  }

  /* fit one line of display type to its container width */
  function fit() {
    $$('.fit').forEach(function (el) {
      var box = el.parentNode, cs = getComputedStyle(box);
      var w = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      el.style.fontSize = '100px';
      var widest = 0;
      var kids = $$(':scope > span', el);
      if (kids.length && getComputedStyle(kids[0]).display === 'block') {
        kids.forEach(function (k) { k.style.display = 'inline-block'; widest = Math.max(widest, k.getBoundingClientRect().width); k.style.display = ''; });
      } else {
        var r = doc.createRange(); r.selectNodeContents(el); widest = r.getBoundingClientRect().width;
      }
      if (widest > 0) el.style.fontSize = (100 * w / widest * 0.995) + 'px';
      el.classList.add('ready');
    });
  }
  fit(); window.addEventListener('resize', fit);
  if (doc.fonts) { if (doc.fonts.ready) doc.fonts.ready.then(fit); if (doc.fonts.addEventListener) doc.fonts.addEventListener('loadingdone', fit); }
  [200, 800, 2000, 4000].forEach(function (t) { setTimeout(fit, t); });
  window.addEventListener('load', fit);

  /* mobile menu */
  var menu = $('.menu'), mbtn = $('.menu-btn');
  if (menu && mbtn) {
    var setMenu = function (open) { menu.classList.toggle('open', open); mbtn.textContent = open ? 'Close' : 'Menu'; mbtn.setAttribute('aria-expanded', open); };
    mbtn.addEventListener('click', function () { setMenu(!menu.classList.contains('open')); });
    $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
  }

  /* header steps aside on the way down, returns on the way up */
  var top = $('.top'), lastY = window.scrollY;
  window.addEventListener('scroll', function () {
    var y = window.scrollY;
    if (Math.abs(y - lastY) < 6) return;
    top.classList.toggle('up', y > lastY && y > window.innerHeight * 0.5 && !(menu && menu.classList.contains('open')));
    lastY = y;
  }, { passive: true });

  /* player: opens the real Vimeo film on the page */
  var box = doc.createElement('div');
  box.className = 'box'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Film player');
  box.innerHTML = '<button class="box-close" type="button">Close</button><div class="box-frame"></div><div class="box-cap label"><span class="box-t"></span><span class="box-c mute"></span></div>';
  doc.body.appendChild(box);
  var lastFocus = null;
  function creditLine(f) {
    return 'Dir. ' + f.dir + (f.co ? ' / ' + (f.role ? f.role + ' ' : '') + f.co : '');
  }
  function openFilm(id) {
    var f = byId[id]; if (!f) return;
    lastFocus = doc.activeElement;
    $('.box-frame', box).innerHTML = '<iframe src="https://player.vimeo.com/video/' + f.id + '?autoplay=1&title=0&byline=0&portrait=0&dnt=1" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="' + esc(f.brand) + '"></iframe>';
    $('.box-frame', box).style.backgroundImage = 'url(' + thumb(f) + ')';
    $('.box-t', box).textContent = f.brand + (f.spot ? ', ' + f.spot : '');
    $('.box-c', box).textContent = creditLine(f) + ' / Casting: Powerhouse';
    box.classList.add('open'); doc.body.style.overflow = 'hidden';
    $('.box-close', box).focus();
    hidePeek();
  }
  function closeFilm() {
    if (!box.classList.contains('open')) return;
    box.classList.remove('open'); $('.box-frame', box).innerHTML = ''; doc.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  $('.box-close', box).addEventListener('click', closeFilm);
  box.addEventListener('click', function (e) { if (e.target === box) closeFilm(); });
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeFilm(); });

  /* hover preview and cursor label */
  var peek = doc.createElement('div'); peek.className = 'peek'; peek.innerHTML = '<img alt="">';
  var cur = doc.createElement('div'); cur.className = 'cur'; cur.textContent = 'Play';
  doc.body.appendChild(peek); doc.body.appendChild(cur);
  var mx = 0, my = 0, px = 0, py = 0, raf = 0, peekOn = false, below = !!$('.names'), rot = 0;
  function loop() {
    px += (mx - px) * (reduce ? 1 : 0.14); py += (my - py) * (reduce ? 1 : 0.14);
    var w = peek.offsetWidth, h = peek.offsetHeight;
    var x = Math.min(Math.max(px + 46, 12), window.innerWidth - w - 12);
    var y = Math.min(Math.max(below ? py + 56 : py - h / 2, 12), window.innerHeight - h - 40);
    if (below && y < py + 40) y = Math.max(py - h - 56, 12);
    // the still arrives askew and straightens, leaning a little into fast moves
    var lean = reduce ? 0 : Math.max(-5, Math.min(5, (mx - px) * 0.045));
    rot += (lean - rot) * (reduce ? 1 : 0.1);
    peek.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) rotate(' + rot.toFixed(2) + 'deg)';
    cur.style.transform = 'translate3d(' + mx + 'px,' + my + 'px,0)';
    raf = peekOn ? requestAnimationFrame(loop) : 0;
  }
  function showPeek(id, e, noCur) {
    if (!fine) return;
    var f = byId[id]; if (!f) return;
    var pi = $('img', peek); pi.src = thumb(f); pi.style.transform = LB[f.id] ? 'scale(1.36)' : '';
    mx = e.clientX; my = e.clientY;
    if (!peekOn) { px = mx; py = my; rot = reduce ? 0 : -3.5; }
    peekOn = true; peek.classList.add('on'); cur.classList.toggle('on', !noCur);
    if (!raf) raf = requestAnimationFrame(loop);
  }
  function hidePeek() { peekOn = false; peek.classList.remove('on'); cur.classList.remove('on'); }
  doc.addEventListener('mousemove', function (e) { mx = e.clientX; my = e.clientY; }, { passive: true });
  function peekAt(el, id) {
    var r = el.getBoundingClientRect();
    showPeek(id, { clientX: r.left + r.width * 0.36, clientY: r.top + r.height / 2 }, true);
  }
  function bindPeek(el, id) {
    el.addEventListener('mouseenter', function (e) { showPeek(id, e); });
    el.addEventListener('mouseleave', hidePeek);
  }

  /* work rows */
  var rows = $('.rows');
  if (rows) {
    var SHOW = 10;
    rows.innerHTML = FILMS.map(function (f, i) {
      var tilt = [-1.6, 1.2, -0.8, 1.7, -1.3, 0.9, -1.9, 1.4][i % 8];
      return '<button type="button" class="row rv' + (i >= SHOW ? ' hidden' : '') + '" id="film-' + f.id + '" data-id="' + f.id + '" style="--k:' + (i % SHOW) + ';--r:' + tilt + 'deg" aria-label="Play ' + esc(f.brand) + ', directed by ' + esc(f.dir) + (f.co ? ', ' + esc(f.co) : '') + '">' +
        '<span class="label mute">' + pad(i + 1) + '</span>' +
        '<span class="th"><img loading="lazy" src="' + thumb(f) + '" alt=""' + zoom(f) + '></span>' +
        '<span class="t"><span class="d">' + esc(f.brand) + '</span>' + (f.spot ? '<i class="label">' + esc(f.spot) + '</i>' : '') + '</span>' +
        '<span class="label">Dir. ' + esc(f.dir) + '</span>' +
        '<span class="label mute">' + (f.co ? (f.role ? f.role + ': ' : '') + esc(f.co) : '') + '</span>' +
        '<span class="label mute">' + f.len + '</span></button>';
    }).join('');
    $$('.row', rows).forEach(function (r) {
      r.addEventListener('click', function () { openFilm(r.dataset.id); });
      bindPeek(r, r.dataset.id);
    });
    var more = $('.more'), expanded = false;
    var expand = function () {
      expanded = true;
      $$('.row.hidden', rows).forEach(function (r) { r.classList.remove('hidden'); r.style.setProperty('--k', 0); io && io.observe(r); });
      if (more) { more.remove(); more = null; }
    };
    if (more) more.addEventListener('click', expand);

    /* filter by director, production company or brand */
    var filt = $('.filt'), fin = filt && $('input', filt), chipsBox = filt && $('.chips', filt), fc = filt && $('.fc', filt), empty = $('.work .empty');
    var norm = function (t) { return String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, 'and'); };
    var counts = {};
    FILMS.forEach(function (f) { [['dir', f.dir], ['co', f.co]].forEach(function (k) { if (!k[1]) return; var key = k[0] + ':' + k[1]; counts[key] = (counts[key] || 0) + 1; }); });
    var chipKeys = Object.keys(counts).filter(function (k) { return counts[k] > 1; }).sort(function (a, b) { return a.slice(0, 3) === b.slice(0, 3) ? 0 : a.indexOf('dir:') === 0 ? -1 : 1; });
    var active = '';
    if (chipsBox) {
      chipsBox.innerHTML = '<button type="button" class="chip" data-k="" aria-pressed="true">All</button>' + chipKeys.map(function (k) {
        var v = k.slice(k.indexOf(':') + 1);
        return '<button type="button" class="chip" data-k="' + esc(k) + '" aria-pressed="false" title="' + (k.indexOf('dir:') === 0 ? 'Director' : 'Production company') + '">' + esc(v) + '<sup>' + counts[k] + '</sup></button>';
      }).join('');
    }
    var applyFilter = function () {
      var q = fin ? norm(fin.value.trim()) : '', n = 0;
      $$('.chip', chipsBox || doc).forEach(function (c) { c.setAttribute('aria-pressed', c.dataset.k === active ? 'true' : 'false'); });
      var any = q || active;
      if (any && !expanded) $$('.row.hidden', rows).forEach(function (r) { r.classList.remove('hidden'); r.classList.add('was-hidden'); io && io.observe(r); });
      if (!any && !expanded) $$('.row.was-hidden', rows).forEach(function (r) { r.classList.add('hidden'); r.classList.remove('was-hidden'); });
      $$('.row', rows).forEach(function (r) {
        var f = byId[r.dataset.id];
        var ok = (!active || active === 'dir:' + f.dir || active === 'co:' + f.co) &&
          (!q || norm([f.brand, f.spot, f.dir, f.co].join(' ')).indexOf(q) > -1);
        r.classList.toggle('out', !ok);
        if (ok && !r.classList.contains('hidden')) { n++; if (any) r.classList.add('in'); }
      });
      if (more) more.style.display = any ? 'none' : '';
      if (fc) fc.textContent = any ? n + ' of ' + FILMS.length + ' films' : '';
      if (empty) empty.hidden = n > 0;
    };
    if (fin) fin.addEventListener('input', function () { active = ''; applyFilter(); });
    if (chipsBox) chipsBox.addEventListener('click', function (e) {
      var c = e.target.closest('.chip'); if (!c) return;
      active = c.dataset.k === active ? '' : c.dataset.k; if (fin) fin.value = ''; applyFilter();
    });
    $$('.clear').forEach(function (b) { if (rows.parentNode.contains(b)) b.addEventListener('click', function () { active = ''; if (fin) { fin.value = ''; fin.focus(); } applyFilter(); }); });
    if (fin) fin.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { var v = visibleRows(); if (v[0]) { e.preventDefault(); v[0].focus(); } }
      if (e.key === 'Escape' && fin.value) { e.stopPropagation(); fin.value = ''; applyFilter(); }
    });

    /* keyboard: arrows move through the films, Enter plays, / jumps to the filter */
    var visibleRows = function () { return $$('.row', rows).filter(function (r) { return r.offsetParent !== null; }); };
    rows.addEventListener('keydown', function (e) {
      var v = visibleRows(), i = v.indexOf(doc.activeElement), to = -1;
      if (i < 0) return;
      if (e.key === 'ArrowDown' || e.key === 'j') to = Math.min(v.length - 1, i + 1);
      else if (e.key === 'ArrowUp' || e.key === 'k') to = i - 1;
      else if (e.key === 'Home') to = 0;
      else if (e.key === 'End') to = v.length - 1;
      else return;
      e.preventDefault();
      if (to < 0) { if (fin) fin.focus(); return; }
      v[to].focus({ preventScroll: true });
      v[to].scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    });
    $$('.row', rows).forEach(function (r) {
      r.addEventListener('focus', function () { if (r.matches(':focus-visible')) { rows.classList.add('kbd'); peekAt(r, r.dataset.id); } });
      r.addEventListener('blur', function () { rows.classList.remove('kbd'); hidePeek(); });
    });
    doc.addEventListener('keydown', function (e) {
      if (e.key !== '/' || !fin || /input|textarea/i.test((doc.activeElement || {}).tagName) || box.classList.contains('open')) return;
      e.preventDefault(); fin.focus({ preventScroll: true }); fin.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    });

    /* touch screens: the askew stills straighten as they reach the middle of the screen */
    if ('IntersectionObserver' in window && !reduce) {
      var lv = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle('level', e.isIntersecting); }); }, { rootMargin: '-38% 0px -38% 0px' });
      $$('.row', rows).forEach(function (r) { lv.observe(r); });
    }
    $$('[data-count]').forEach(function (el) { el.textContent = FILMS.length; });
  }

  /* directors: mark names that have a film in the reel */
  var names = $('.names');
  if (names) {
    var map = {};
    FILMS.forEach(function (f) { (map[f.dir] = map[f.dir] || []).push(f); });
    var last = '';
    $$('.n', names).forEach(function (n) {
      var name = n.textContent.trim(), films = map[name];
      var L = name.replace(/^The /, '').charAt(0).toUpperCase();
      if (films) {
        n.innerHTML = '<a href="index.html#film-' + films[0].id + '" title="' + esc(films.map(function (f) { return f.brand; }).join(', ')) + '">' + esc(name) + '</a>' + (films.length > 1 ? '<sup>' + films.length + '</sup>' : '');
        bindPeek($('a', n), films[0].id);
      }
      if (L !== last) { last = L; }
    });
    var c = $('[data-names]'); if (c) c.textContent = $$('.n', names).length;

    /* search the list, optionally only names with a film */
    var df = $('.dfind'), din = df && $('input', df), tog = df && $('.tog', df), dfc = df && $('.fc', df), dempty = $('.dempty');
    var dn = function (t) { return String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
    var all = $$('.n', names);
    all.forEach(function (n) { n.dataset.name = ($('a', n) || n).textContent.trim(); n.dataset.film = $('a', n) ? '1' : ''; });
    var onlyFilm = false;
    var mark = function (n, q) {
      var label = $('a', n) || n, t = n.dataset.name, at = q ? dn(t).indexOf(q) : -1;
      var html = at > -1 ? esc(t.slice(0, at)) + '<mark>' + esc(t.slice(at, at + q.length)) + '</mark>' + esc(t.slice(at + q.length)) : esc(t);
      if (label.innerHTML !== html) label.innerHTML = html;
    };
    var applyDir = function () {
      var q = din ? dn(din.value.trim()) : '', k = 0;
      all.forEach(function (n) {
        var ok = (!q || dn(n.dataset.name).indexOf(q) > -1) && (!onlyFilm || n.dataset.film);
        n.classList.toggle('out', !ok); if (ok) k++;
        mark(n, ok ? q : '');
      });
      if (dfc) dfc.textContent = (q || onlyFilm) ? k + ' of ' + all.length + ' names' : '';
      if (dempty) dempty.hidden = k > 0;
    };
    if (din) {
      din.addEventListener('input', applyDir);
      din.addEventListener('keydown', function (e) { if (e.key === 'Escape' && din.value) { e.stopPropagation(); din.value = ''; applyDir(); } });
      doc.addEventListener('keydown', function (e) {
        if (e.key !== '/' || /input|textarea/i.test((doc.activeElement || {}).tagName) || box.classList.contains('open')) return;
        e.preventDefault(); din.focus();
      });
    }
    if (tog) tog.addEventListener('click', function () { onlyFilm = !onlyFilm; tog.setAttribute('aria-pressed', onlyFilm); applyDir(); });
    $$('.dempty .clear').forEach(function (b) { b.addEventListener('click', function () { if (din) { din.value = ''; din.focus(); } onlyFilm = false; if (tog) tog.setAttribute('aria-pressed', 'false'); applyDir(); }); });
  }

  /* hero: stills from their own films, cross-fading, with the real credit */
  var hero = $('.hero');
  if (hero) {
    var set = FILMS.filter(function (f) { return f.hero; });
    var wrap = $('.slides', hero), cr = $('.credit', hero), cnt = $('.count', hero), tc = $('.tcv', hero);
    wrap.innerHTML = set.map(function (f, i) {
      return '<div class="slide' + (i ? '' : ' on') + '" style="--s:' + f.scale + '"><img src="assets/work/' + f.id + '-hero.jpg" alt="Still from ' + esc(f.brand) + ', directed by ' + esc(f.dir) + '"' + (i ? ' loading="lazy"' : '') + '></div>';
    }).join('');
    var slides = $$('.slide', wrap), at = 0, timer = 0, locked = false;
    var paint = function () {
      var f = set[at];
      cr.innerHTML = '<b>' + esc(f.brand) + (f.spot ? ', ' + esc(f.spot) : '') + '</b><span>' + esc(creditLine(f)) + '</span><button type="button" class="credit-play label mag" data-id="' + f.id + '">Play film</button>';
      cnt.textContent = pad(at + 1) + ' / ' + pad(set.length);
      $('.credit-play', cr).addEventListener('click', function () { openFilm(f.id); });
    };
    var go = function (i) {
      slides[at].classList.remove('on'); at = (i + set.length) % set.length; slides[at].classList.add('on'); paint();
    };
    paint();
    if (!reduce) timer = setInterval(function () { if (!locked && !doc.hidden) go(at + 1); }, 5200);

    // running timecode, 24 fps
    var t0 = performance.now();
    var tick = function () {
      var fr = Math.floor((performance.now() - t0) / 1000 * 24);
      var s = Math.floor(fr / 24), m = Math.floor(s / 60), h = Math.floor(m / 60);
      tc.textContent = pad(h) + ':' + pad(m % 60) + ':' + pad(s % 60) + ':' + pad(fr % 24);
      requestAnimationFrame(tick);
    };
    if (!reduce) requestAnimationFrame(tick);

    // Try the real film as a muted background. It is only shown once Vimeo
    // reports that it is actually playing, so a blocked embed never shows.
    var vid = $('.hero-video', hero);
    if (vid && !reduce && navigator.onLine !== false) {
      var first = set[0];
      var ifr = doc.createElement('iframe');
      ifr.src = 'https://player.vimeo.com/video/' + first.id + '?background=1&autoplay=1&muted=1&loop=1&autopause=0&controls=0&title=0&byline=0&portrait=0&dnt=1&api=1&player_id=herofilm';
      ifr.id = 'herofilm'; ifr.allow = 'autoplay; fullscreen'; ifr.title = ''; ifr.setAttribute('aria-hidden', 'true'); ifr.tabIndex = -1;
      vid.appendChild(ifr);
      var post = function (o) { try { ifr.contentWindow.postMessage(JSON.stringify(o), 'https://player.vimeo.com'); } catch (e) {} };
      window.addEventListener('message', function (e) {
        if (!/^https:\/\/player\.vimeo\.com$/.test(e.origin) || e.source !== ifr.contentWindow) return;
        var d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (x) { return; }
        if (!d) return;
        if (d.event === 'ready') { post({ method: 'addEventListener', value: 'playProgress' }); post({ method: 'setVolume', value: 0 }); post({ method: 'play' }); }
        if (d.event === 'playProgress' && d.data && d.data.seconds > 0.4 && !locked) {
          locked = true; if (at !== 0) go(0); vid.classList.add('on');
        }
      });
    }
  }

  /* reveal on scroll */
  var io = null;
  if ('IntersectionObserver' in window && !reduce) {
    io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -6% 0px' });
    $$('.rv').forEach(function (el) { io.observe(el); });
  } else { $$('.rv').forEach(function (el) { el.classList.add('in'); }); }

  /* ink: tegaki SVGs, paused and driven by our own clock (hero) or by scroll (the rest) */
  var INK = [];
  $$('.ink').forEach(function (el) {
    var sv = $('svg', el); if (!sv) return;
    try { sv.pauseAnimations(); sv.setCurrentTime(0); } catch (e) {}
    INK.push({ el: el, sv: sv, end: +el.dataset.end || 1, k: -1, time: el.dataset.drive === 'time' });
  });
  var setInk = function (o, k) {
    k = reduce ? 1 : Math.min(1, Math.max(o.k, k, 0)); // never un-writes
    if (k - o.k < 0.002) return;
    o.k = k;
    try { o.sv.setCurrentTime(o.end * k + 0.001); } catch (e) {}
    if (o.time) o.el.style.setProperty('--u', Math.min(1, Math.max(0, (k - 0.75) / 0.25)));
  };
  var inkScroll = function () {
    var vh = window.innerHeight, atEnd = window.scrollY >= doc.documentElement.scrollHeight - vh - 4;
    INK.forEach(function (o) {
      if (o.time) return;
      var r = o.el.getBoundingClientRect(); if (!r.height) return;
      setInk(o, atEnd && r.top < vh ? 1 : (vh * 0.95 - r.top) / (vh * 0.38));
    });
  };
  var t00 = performance.now();
  var inkTime = function () {
    var t = (performance.now() - t00) / 1000, busy = false;
    INK.forEach(function (o) { if (o.time) { setInk(o, (t - 1.1) / 1.9); if (o.k < 1) busy = true; } });
    if (busy) requestAnimationFrame(inkTime);
  };
  if (INK.length) {
    requestAnimationFrame(inkTime);
    window.addEventListener('scroll', inkScroll, { passive: true });
    window.addEventListener('resize', inkScroll);
    inkScroll(); setTimeout(inkScroll, 500);
  }

  /* circular badges turn slowly with time, faster with scroll */
  var badges = $$('.badge svg');
  if (badges.length && !reduce) {
    var seen = new Set();
    var bio = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target); }); }) : null;
    badges.forEach(function (b, i) { b.dataset.dir = i % 2 ? -1 : 1; if (bio) bio.observe(b); else seen.add(b); });
    var spin = function (now) {
      seen.forEach(function (b) { b.style.transform = 'rotate(' + ((now / 1000 * 9 + window.scrollY * 0.12) * b.dataset.dir).toFixed(2) + 'deg)'; });
      requestAnimationFrame(spin);
    };
    requestAnimationFrame(spin);
  }

  /* magnetic small buttons (fine pointers only) */
  if (fine && !reduce) {
    var magOff = function (el) { el.style.transform = ''; };
    doc.addEventListener('mousemove', function (e) {
      $$('.mag').forEach(function (el) {
        var r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        var dx = e.clientX - cx, dy = e.clientY - cy, d = Math.hypot(dx, dy), reach = Math.max(r.width, r.height) * 0.5 + 50;
        if (d < reach) el.style.transform = 'translate(' + (dx * 0.28).toFixed(1) + 'px,' + (dy * 0.38).toFixed(1) + 'px)';
        else if (el.style.transform) magOff(el);
      });
    }, { passive: true });
  }

  /* deep link: index.html#film-<id> opens that film */
  var m = /^#film-(\d+)$/.exec(location.hash);
  if (m && byId[m[1]] && rows) { var w = $('#work'); if (w) w.scrollIntoView(); openFilm(m[1]); }
})();
