/* Jiro sample kit: one diagram and three outputs, all drawn from tokens.css.
   All copy below is taken from jirohealth.com (Dec 2026). */
(function () {
  var LOGO = 'assets/jiro-logo.png';

  var LANES = [
    { key: 'ANALYTICS', l1: 'Practice insights that reveal', l2: 'financial opportunities.',
      short: 'Practice insights', sub: 'that reveal financial opportunities',
      who: 'Healthcare organizations' },
    { key: 'RESEARCH', l1: 'Research that moves from', l2: 'question to manuscript in days.',
      short: 'Research', sub: 'from question to manuscript in days',
      who: 'Researchers, institutions, specialty societies' },
    { key: 'CLINICAL', l1: 'Clinical decisions informed by', l2: 'evidence and real-world context.',
      short: 'Clinical decisions', sub: 'informed by evidence and real-world context',
      who: 'Clinicians' }
  ];

  function rnd(i, j) { var v = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return v - Math.floor(v); }

  function field(x0, y0, cols, rows, step, r) {
    var s = '';
    for (var j = 0; j < rows; j++) for (var i = 0; i < cols; i++) {
      var h = rnd(i + 1, j + 1), edge = i / (cols - 1);
      if (h < 0.10 * (1 - edge)) continue;                 /* a few gaps on the raw side */
      var cls = 'dg-dot';
      if (rnd(j + 3, i + 7) < 0.06 + edge * edge * 0.5) cls += ' dg-dot--on';
      else if (h > 0.72) cls += ' dg-dot--soft';
      var tw = rnd(i + 11, j + 5) > 0.8 ? ' dg-tw" style="--d:' + (rnd(i, j + 9) * 4).toFixed(2) + 's' : '';
      s += '<circle class="' + cls + tw + '" cx="' + (x0 + i * step) + '" cy="' + (y0 + j * step) + '" r="' + r + '"/>';
    }
    return s;
  }

  function mark(cx, cy, size) {
    return '<svg x="' + (cx - size / 2) + '" y="' + (cy - size / 2) + '" width="' + size + '" height="' + size +
      '" viewBox="20 0 653 693"><image href="' + LOGO + '" width="1666" height="693"/></svg>';
  }

  function diagram(o) {
    o = o || {};
    var c = o.variant === 'compact', s = '', i;
    var W = c ? 1000 : 860, H = c ? 600 : 412;
    var mid = c ? 300 : 222, ys = c ? [120, 300, 480] : [100, 222, 344];
    var fx = c ? 10 : 8, cols = c ? 7 : 9, step = c ? 26 : 20, rows = c ? 15 : 11, r = c ? 6.4 : 5;
    var fy = mid - ((rows - 1) * step) / 2, fr = fx + (cols - 1) * step + r + 8;
    var nx = c ? 318 : 318, nr = c ? 54 : 42, tx = c ? 448 : 452, txt = c ? 478 : 476;
    var cls = 'dg' + (c ? ' dg--compact' : '') + (o.live ? ' dg--live' : '');

    s += '<svg class="' + cls + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="National healthcare data flows into Jiro and comes out as practice insights, research and clinical decisions for those who deliver care.">';
    if (c) {
      s += '<text class="dg-label" x="' + fx + '" y="46">NATIONAL HEALTHCARE DATA</text>';
    } else {
      s += '<text class="dg-label" x="' + (fx - r) + '" y="16">NATIONAL HEALTHCARE DATA</text>';
      s += '<text class="dg-label" x="' + txt + '" y="16">TURNED INTO</text>';
      s += '<line class="dg-rule" x1="' + (fx - r) + '" y1="32" x2="' + W + '" y2="32"/>';
      s += '<line class="dg-rule" x1="' + txt + '" y1="161" x2="' + W + '" y2="161"/><line class="dg-rule" x1="' + txt + '" y1="283" x2="' + W + '" y2="283"/>';
    }
    s += field(fx, fy, cols, rows, step, r);
    if (!c) {
      s += '<text class="dg-cap" x="' + (fx - r) + '" y="' + (fy + (rows - 1) * step + 32) + '">Claims data, medical literature,</text>';
      s += '<text class="dg-cap" x="' + (fx - r) + '" y="' + (fy + (rows - 1) * step + 50) + '">practice guidelines</text>';
    }
    /* in: five threads gather into Jiro */
    var span = c ? 52 : 40;
    for (i = -2; i <= 2; i++) {
      var y = mid + i * span, m = (fr + nx - nr) / 2;
      s += '<path class="dg-flow dg-flow--in" d="M' + fr + ',' + y + ' C' + m + ',' + y + ' ' + m + ',' + mid + ' ' + (nx - nr - 6) + ',' + mid + '"/>';
    }
    /* out: three answers */
    for (i = 0; i < 3; i++) {
      var L = LANES[i], ly = ys[i], x1 = nx + nr + 6, mm = (x1 + tx) / 2;
      var dim = (o.focus != null && o.focus !== i) ? ' dg-dim' : '';
      s += '<g class="dg-lane' + dim + '">';
      s += '<path class="dg-flow dg-flow--out" d="M' + x1 + ',' + mid + ' C' + mm + ',' + mid + ' ' + mm + ',' + ly + ' ' + (tx - 12) + ',' + ly + '"/>';
      s += '<circle class="dg-end" cx="' + tx + '" cy="' + ly + '" r="' + (c ? 9 : 6.5) + '"/>';
      if (c) {
        s += '<text class="dg-key" x="' + txt + '" y="' + (ly - 42) + '">' + L.key + '</text>';
        s += '<text class="dg-say" x="' + (txt - 2) + '" y="' + (ly + 12) + '">' + L.short + '</text>';
        s += '<text class="dg-sub" x="' + txt + '" y="' + (ly + 54) + '">' + L.sub + '</text>';
      } else {
        s += '<text class="dg-key" x="' + txt + '" y="' + (ly - 36) + '">' + L.key + '</text>';
        s += '<text class="dg-say" x="' + (txt - 1) + '" y="' + (ly - 7) + '">' + L.l1 + '</text>';
        s += '<text class="dg-say" x="' + (txt - 1) + '" y="' + (ly + 21) + '">' + L.l2 + '</text>';
        s += '<path class="dg-arrow" d="M' + txt + ',' + (ly + 43) + ' h14 m-5,-4.5 l5,4.5 l-5,4.5"/>';
        s += '<text class="dg-who" x="' + (txt + 24) + '" y="' + (ly + 48) + '">' + L.who + '</text>';
      }
      s += '</g>';
    }
    /* Jiro */
    s += '<circle class="dg-node-halo" cx="' + nx + '" cy="' + mid + '" r="' + (nr + (c ? 12 : 9)) + '"/>';
    s += '<circle class="dg-node" cx="' + nx + '" cy="' + mid + '" r="' + nr + '"/>';
    s += mark(nx, mid, nr * 1.08);
    s += '</svg>';
    return s;
  }

  var ICON = {
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    check: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/><path d="M10 9H8"/>',
    shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
    arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'
  };
  function icon(n) { return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + ICON[n] + '</svg>'; }

  function logo(extra) { return '<span class="logo ' + (extra || '') + '" role="img" aria-label="Jiro"><i></i><b></b></span>'; }

  /* A. Sales one-pager, US Letter, 816 x 1056 px at 96 dpi */
  function onepager() {
    return '' +
    '<article class="ab ab-letter">' +
      '<header class="op-top">' + logo() + '<span class="t-mono">PLATFORM OVERVIEW</span></header>' +
      '<p class="t-label op-eyebrow">A public benefit corporation</p>' +
      '<h1 class="t-h1">Put the power of healthcare data <em>back in the hands of those who deliver care.</em></h1>' +
      '<p class="t-body op-lead">Jiro turns healthcare data into practice insights, research, and clinical decisions.</p>' +
      '<div class="op-diagram">' + diagram() + '</div>' +
      '<section class="op-points">' +
        '<div><p class="t-mono pt-k">01 ANALYTICS</p><h3 class="t-h3">Know your business like never before.</h3>' +
          '<ul><li>Unlock financial opportunities across reimbursement, denials, coding, and referrals.</li><li>Benchmark your performance against peers using national claims data.</li></ul></div>' +
        '<div><p class="t-mono pt-k">02 RESEARCH</p><h3 class="t-h3">One platform, from question to manuscript.</h3>' +
          '<ul><li>Accelerated timelines and reduced costs.</li><li>Independent validation at every stage.</li><li>Full control over scientific decisions.</li></ul></div>' +
        '<div><p class="t-mono pt-k">03 CLINICAL</p><h3 class="t-h3">A more complete picture of clinical care.</h3>' +
          '<ul><li>Trusted medical literature, practice guidelines, and real-world treatment data together.</li><li>Free for every verified clinician in the U.S.</li></ul></div>' +
      '</section>' +
      '<section class="op-proof">' +
        '<div class="stat"><b>800,000+</b><span>practices to browse and search by name</span></div>' +
        '<div class="stat"><b>10+ years</b><span>of national healthcare data</span></div>' +
        '<div class="stat"><b>40M+</b><span>publications, plus NEJM, ASCO, and AHA</span></div>' +
        '<div class="stat stat--slot"><b>[customer result]</b><span>Slot for one named, approved outcome</span></div>' +
      '</section>' +
      '<p class="op-trust"><span class="t-label">Partners</span><span>NEJM · AHA Journals · ASCO · ACG · ASDS · AAOS</span><i></i>' + icon('shield') + '<span>HIPAA compliant</span>' + icon('shield') + '<span>SOC 2 compliant</span></p>' +
      '<footer class="op-cta">' +
        '<h2 class="t-h2">Discover what’s possible with Jiro.</h2>' +
        '<div class="op-cta-r"><span class="btn">Request a Demo ' + icon('arrow') + '</span><span class="t-mono">jirohealth.com/contact</span></div>' +
      '</footer>' +
      '<p class="op-note">Sample by Tosco for Jiro Health. Built from public materials; not official Jiro collateral. All figures as published on jirohealth.com, December 2026.</p>' +
    '</article>';
  }

  /* B. Deck slide, 16:9, 1280 x 720 */
  function slide() {
    return '' +
    '<article class="ab ab-slide">' +
      '<p class="t-label">What Jiro does</p>' +
      '<h1 class="t-h2">Healthcare data, <em>back in the hands of those who deliver care.</em></h1>' +
      '<div class="sl-diagram">' + diagram() + '</div>' +
      '<footer class="sl-foot">' + logo() +
        '<span class="sl-stats"><b>800,000+</b> practices <i></i> <b>10+ years</b> of national healthcare data <i></i> <b>40M+</b> publications</span>' +
        '<span class="t-mono">02</span></footer>' +
    '</article>';
  }

  /* C1. LinkedIn post, 1:1, 1080 x 1080 */
  function post() {
    return '' +
    '<article class="ab ab-post">' +
      '<header class="so-top">' + logo() + '<span class="t-mono">A PUBLIC BENEFIT CORPORATION</span></header>' +
      '<h1 class="t-h1">It’s time healthcare data <em>worked for you.</em></h1>' +
      '<div class="so-diagram">' + diagram({ variant: 'compact' }) + '</div>' +
      '<footer class="so-foot"><span>Analytics, research and clinical decision support</span><span class="t-mono">jirohealth.com</span></footer>' +
    '</article>';
  }

  /* C2. Paid ad, 4:5, 1080 x 1350, dark surface, Analytics lane in focus */
  function ad() {
    return '' +
    '<article class="ab ab-ad on-ink">' +
      '<header class="so-top">' + logo('logo--dark') + '<span class="t-mono">JIRO ANALYTICS</span></header>' +
      '<h1 class="t-h1">Turn healthcare data into <em>practice insights that reveal financial opportunities.</em></h1>' +
      '<div class="so-diagram">' + diagram({ variant: 'compact', focus: 0 }) + '</div>' +
      '<footer class="so-foot"><span class="btn">Request a Demo ' + icon('arrow') + '</span><span>Browse 800,000+ practices<br>and search by name.</span></footer>' +
    '</article>';
  }

  /* scale artboards to their frames */
  function fit() {
    document.querySelectorAll('.frame').forEach(function (f) {
      var ab = f.querySelector('.ab'); if (!ab) return;
      f.style.setProperty('--s', f.clientWidth / ab.offsetWidth);
    });
  }
  window.addEventListener('resize', fit);

  window.JiroKit = { diagram: diagram, onepager: onepager, slide: slide, post: post, ad: ad, icon: icon, logo: logo, fit: fit };
})();
