/* ==========================================================================
   BriefReady — Studio Edition runtime (v1.3.8)
   Additive experience layer: 3D ambience, text revelation, scroll choreography,
   pointer tilt and parallax. Never touches application state or API calls.
   ========================================================================== */
(function () {
  'use strict';

  if (window.__briefStudio) return;
  window.__briefStudio = true;

  var doc = document;
  var root = doc.documentElement;
  var body = doc.body;
  if (!root || !body) return;

  root.classList.add('studio-ready');

  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $$(sel, ctx) {
    try { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
    catch (e) { return []; }
  }
  function on(target, type, fn, opts) {
    if (!target) return;
    try { target.addEventListener(type, fn, opts); } catch (e) { target.addEventListener(type, fn, !!opts); }
  }
  var raf = window.requestAnimationFrame ? window.requestAnimationFrame.bind(window) : function (cb) { return setTimeout(function () { cb(Date.now()); }, 16); };
  var motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reduced() {
    return (motionQuery && motionQuery.matches) || root.classList.contains('motion-off');
  }
  function isDark() { return root.getAttribute('data-theme') === 'dark'; }
  var darkTheme = isDark();

  /* ---------- Global layer elements --------------------------------------- */
  function singleLayer(id, cls) {
    var el = doc.getElementById(id);
    if (!el) {
      el = doc.createElement('div');
      el.id = id;
      if (cls) el.className = cls;
      el.setAttribute('aria-hidden', 'true');
      body.appendChild(el);
    }
    return el;
  }
  var progressEl = singleLayer('studio-progress', '');
  var spotlightEl = singleLayer('studio-spotlight', '');

  /* ---------- Snowfall on dark surfaces only ------------------------------ */
  var SNOW_HOST_SELECTOR = [
    '.app-header',
    '#auth-gate',
    '.auth-showcase',
    '.auth-card',
    '.home-hero',
    '.stat-card',
    '.home-grid .panel',
    '.home-side .panel',
    '.project-card',
    '.ws-input-card',
    '.ws-clarity',
    '#view-workspace .brief-card',
    '#active-toolbar',
    '#share-panel',
    '#client-review-panel',
    '#saved-projects',
    '.revision-panel',
    '#revision-summary-panel',
    '#revision-guardrail',
    '#empty-state',
    '#client-mode-panel',
    '.scope-summary',
    '.scope-builder',
    '.scope-phases-panel',
    '.phase-card',
    '#view-projects .panel',
    '#view-profile .panel',
    '.profile-top',
    '.settings-card'
  ].join(',');

  function parseSnowColor(token) {
    if (!token) return null;
    token = String(token).trim().toLowerCase();
    if (token === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
    var m;
    if ((m = token.match(/^#([0-9a-f]{3,8})$/))) {
      var h = m[1];
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      else if (h.length === 4) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
      if (h.length !== 6 && h.length !== 8) return null;
      return {
        r: parseInt(h.slice(0, 2), 16),
        g: parseInt(h.slice(2, 4), 16),
        b: parseInt(h.slice(4, 6), 16),
        a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1
      };
    }
    if ((m = token.match(/^rgba?\(([^)]+)\)$/))) {
      var body = m[1].replace(/\//g, ' ').split(/[\s,]+/).filter(Boolean);
      if (body.length < 3) return null;
      return {
        r: parseFloat(body[0]),
        g: parseFloat(body[1]),
        b: parseFloat(body[2]),
        a: body.length > 3 ? parseFloat(body[3]) : 1
      };
    }
    if ((m = token.match(/^color\(srgb\s+([^)]+)\)$/))) {
      var p = m[1].replace(/\//g, ' ').split(/\s+/).filter(Boolean);
      if (p.length < 3) return null;
      return {
        r: parseFloat(p[0]) * 255,
        g: parseFloat(p[1]) * 255,
        b: parseFloat(p[2]) * 255,
        a: p.length > 3 ? parseFloat(p[3]) : 1
      };
    }
    return null;
  }
  function extractSnowColors(str) {
    var out = [];
    if (!str) return out;
    var re = /rgba?\([^)]*\)|color\(srgb[^)]*\)|#[0-9a-fA-F]{3,8}\b/g;
    var m;
    while ((m = re.exec(str))) {
      var c = parseSnowColor(m[0]);
      if (c && isFinite(c.r) && isFinite(c.g) && isFinite(c.b)) out.push(c);
    }
    return out;
  }
  function snowRelLum(c) {
    function f(v) {
      v = Math.max(0, Math.min(255, v)) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    }
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  function surfaceIsDark(el) {
    var cs;
    try { cs = window.getComputedStyle(el); } catch (e) { return false; }
    if (!cs) return false;
    var colors = extractSnowColors(cs.backgroundColor).concat(extractSnowColors(cs.backgroundImage));
    var solid = colors.filter(function (c) { return c.a >= 0.55; });
    if (!solid.length) solid = colors.filter(function (c) { return c.a >= 0.15; });
    if (!solid.length) return false;
    var total = 0;
    for (var i = 0; i < solid.length; i++) total += snowRelLum(solid[i]);
    return total / solid.length < 0.2;
  }
  function snowNoise(i, salt) {
    var x = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453;
    return x - Math.floor(x);
  }
  function fillSnowLayer(layer, w, h, density, min, max) {
    var count = Math.max(min, Math.min(max, Math.round((w * h) / density)));
    var frag = doc.createDocumentFragment();
    for (var i = 0; i < count; i++) {
      var f = doc.createElement('i');
      var size = 1.6 + snowNoise(i, 1) * 2.8;
      var dur = 9 + snowNoise(i, 2) * 13;
      var delay = -snowNoise(i, 3) * dur;
      f.style.setProperty('--x', (snowNoise(i, 4) * 100).toFixed(2) + '%');
      f.style.setProperty('--s', size.toFixed(2) + 'px');
      f.style.setProperty('--o', (0.45 + snowNoise(i, 5) * 0.45).toFixed(2));
      f.style.setProperty('--d', dur.toFixed(2) + 's');
      f.style.setProperty('--dl', delay.toFixed(2) + 's');
      f.style.setProperty('--drift', ((snowNoise(i, 6) - 0.5) * 44).toFixed(1) + 'px');
      f.style.top = (-6 - snowNoise(i, 7) * 12).toFixed(1) + 'px';
      frag.appendChild(f);
    }
    layer.appendChild(frag);
    layer.style.setProperty('--fall', Math.ceil(h + 28) + 'px');
  }
  function directSnowLayer(host) {
    if (!host || !host.children) return null;
    for (var i = 0; i < host.children.length; i++) {
      var c = host.children[i];
      if (c.classList && c.classList.contains('br-snow') && !c.classList.contains('br-snow-sky')) return c;
    }
    return null;
  }
  function removeSnowFrom(host) {
    if (!host) return;
    var layer = directSnowLayer(host);
    if (layer) {
      if (layer.__brRo) { try { layer.__brRo.disconnect(); } catch (e) { /* ignore */ } layer.__brRo = null; }
      if (layer.parentNode) layer.parentNode.removeChild(layer);
    }
    host.classList.remove('br-snow-host');
    host.classList.remove('br-snow-host-rel');
  }
  function attachSnow(host, rect) {
    var layer = directSnowLayer(host);
    if (!layer) {
      layer = doc.createElement('div');
      layer.className = 'br-snow';
      layer.setAttribute('aria-hidden', 'true');
      fillSnowLayer(layer, rect.width, rect.height, 16000, 5, 30);
      host.appendChild(layer);
      host.classList.add('br-snow-host');
      var cs = window.getComputedStyle(host);
      if (cs && cs.position === 'static') host.classList.add('br-snow-host-rel');
      if ('ResizeObserver' in window) {
        var ro = new ResizeObserver(function () {
          var r = host.getBoundingClientRect();
          if (r.width < 2 || r.height < 2) return;
          layer.style.setProperty('--fall', Math.ceil(r.height + 28) + 'px');
        });
        ro.observe(host);
        layer.__brRo = ro;
      }
    } else {
      layer.style.setProperty('--fall', Math.ceil(rect.height + 28) + 'px');
    }
  }
  function updateSnowSky() {
    var sky = doc.getElementById('br-snow-sky');
    if (!sky) return;
    var h = window.innerHeight || 800;
    sky.style.setProperty('--fall', Math.ceil(h + 28) + 'px');
  }
  function pageIsDark() {
    // Painted page backdrop: dark-theme Home/Projects/Profile use the dark
    // --bg canvas, while Workspace and Scope keep warm paper in dark theme.
    // (Computed body background can also be mid-transition right after a
    // theme switch, so the theme/view check is the reliable signal.)
    var view = body.getAttribute('data-view') || '';
    if (doc.documentElement.getAttribute('data-theme') === 'dark') {
      if (view !== 'workspace' && view !== 'scope') return true;
    }
    return surfaceIsDark(body);
  }
  function ensureSnowSky() {
    var shell = doc.getElementById('app-shell');
    if (!shell) return;
    var sky = doc.getElementById('br-snow-sky');
    var darkPage = pageIsDark();
    if (!darkPage) {
      if (sky) {
        if (sky.__brRo) { try { sky.__brRo.disconnect(); } catch (e) { /* ignore */ } sky.__brRo = null; }
        if (sky.parentNode) sky.parentNode.removeChild(sky);
      }
      return;
    }
    if (!sky) {
      sky = doc.createElement('div');
      sky.id = 'br-snow-sky';
      sky.className = 'br-snow br-snow-sky';
      sky.setAttribute('aria-hidden', 'true');
      fillSnowLayer(sky, window.innerWidth || 1280, window.innerHeight || 800, 24000, 10, 40);
      shell.appendChild(sky);
      if ('ResizeObserver' in window) {
        var ro = new ResizeObserver(updateSnowSky);
        ro.observe(shell);
        sky.__brRo = ro;
      }
    }
    updateSnowSky();
  }
  function removeAllSnow() {
    $$('.br-snow', doc).forEach(function (layer) {
      if (layer.__brRo) { try { layer.__brRo.disconnect(); } catch (e) { /* ignore */ } layer.__brRo = null; }
      if (layer.parentNode) layer.parentNode.removeChild(layer);
    });
    $$('.br-snow-host', doc).forEach(function (host) {
      host.classList.remove('br-snow-host');
      host.classList.remove('br-snow-host-rel');
    });
  }
  function ensureSnow() {
    if (!body) return;
    if (reduced()) { removeAllSnow(); return; }
    var hosts = $$(SNOW_HOST_SELECTOR, doc);
    for (var i = 0; i < hosts.length; i++) {
      var host = hosts[i];
      var rect = host.getBoundingClientRect();
      if (rect.width < 80 || rect.height < 44 || !surfaceIsDark(host)) {
        if (directSnowLayer(host) || host.classList.contains('br-snow-host')) removeSnowFrom(host);
        continue;
      }
      attachSnow(host, rect);
    }
    ensureSnowSky();
  }
  var snowRecheckTimer = 0;
  function scheduleSnowRecheck() {
    if (snowRecheckTimer) clearTimeout(snowRecheckTimer);
    snowRecheckTimer = setTimeout(function () {
      snowRecheckTimer = 0;
      ensureSnow();
      if (!reduced()) refreshScenes();
    }, 420);
  }

  /* ---------- Word-by-word text revelation -------------------------------- */
  var HEADING_SELECTOR = [
    '.view-head h1',
    '.panel-head h2',
    '.ws-block-head h2',
    '.settings-card-head h2',
    '.brief-card h3',
    '.hero-create h2'
  ].join(',');
  var headingObserver = null;
  if ('IntersectionObserver' in window) {
    headingObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var el = entry.target;
        el.classList.add('is-text-revealed');
        headingObserver.unobserve(el);
      });
    }, { threshold: 0.18, rootMargin: '0px 0px -5% 0px' });
  }

  function splitHeading(el) {
    if (!el || el.getAttribute('data-sr-split') === '1') return false;
    if (el.id || el.querySelector('[id]') || el.closest('.modal')) return false;
    if (el.classList.contains('sr-split')) return false;

    var tokens = [];
    var ok = true;
    var seed = Array.prototype.slice.call(el.childNodes);
    function collect(node) {
      if (!ok) return;
      if (node.nodeType === 3) {
        var parts = String(node.textContent || '').split(/(\s+)/);
        for (var i = 0; i < parts.length; i++) {
          var part = parts[i];
          if (!part || !part.trim()) continue;
          tokens.push({ type: 'text', text: part });
        }
        return;
      }
      if (node.nodeType !== 1) return;
      var tag = node.tagName;
      var plain = node.children.length === 0 && !node.id && !node.classList.contains('wave');
      if (plain && (tag === 'EM' || tag === 'STRONG' || tag === 'SPAN')) {
        if (String(node.textContent || '').trim()) tokens.push({ type: 'el', node: node });
        return;
      }
      ok = false;
    }
    for (var s = 0; s < seed.length; s++) collect(seed[s]);
    if (!ok || tokens.length === 0) return false;

    var label = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim();
    try { el.setAttribute('aria-label', label); } catch (e) { /* ignore */ }

    var frag = doc.createDocumentFragment();
    for (var t = 0; t < tokens.length; t++) {
      var token = tokens[t];
      var wrap = doc.createElement('span');
      wrap.className = 'sr-word';
      wrap.style.setProperty('--w', String(Math.min(t, 16)));
      if (token.type === 'text') {
        var inner = doc.createElement('span');
        inner.className = 'sr-word-i';
        inner.textContent = token.text;
        wrap.appendChild(inner);
      } else {
        token.node.classList.add('sr-word-i');
        wrap.appendChild(token.node);
      }
      frag.appendChild(wrap);
    }

    el.classList.add('sr-split');
    el.textContent = '';
    el.appendChild(frag);
    el.setAttribute('data-sr-split', '1');
    return true;
  }

  function scanHeadings(ctx) {
    $$(HEADING_SELECTOR, ctx).forEach(function (el) {
      if (el.getAttribute('data-sr-split') === '1') return;
      if (!splitHeading(el)) return;
      if (headingObserver) headingObserver.observe(el);
      else el.classList.add('is-text-revealed');
    });
  }

  function replayHeadings(scope, delay) {
    if (!scope) return;
    var heads = $$('.sr-split', scope);
    heads.forEach(function (el, i) {
      el.classList.remove('is-text-revealed');
      setTimeout(function () { el.classList.add('is-text-revealed'); }, (delay || 90) + i * 45);
    });
  }

  /* ---------- Scroll reveal choreography ---------------------------------- */
  var REVEAL_SELECTOR = [
    '.stat-card',
    '.panel',
    '.project-card',
    '.brief-card',
    '.settings-card',
    '.summary-card',
    '.scope-estimate',
    '.scope-controls',
    '.scope-phases > *',
    '.profile-top',
    '.profile-mini',
    '.revision-panel',
    '#share-panel',
    '.editor-shell',
    '.ws-clarity',
    '.hero-create',
    '.auth-score-card',
    '.auth-latest',
    '.auth-trust'
  ].join(',');
  var revealObserver = null;
  if ('IntersectionObserver' in window) {
    revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        revealObserver.unobserve(entry.target);
      });
    }, { threshold: 0.06, rootMargin: '0px 0px -4% 0px' });
  }

  function scanReveal(ctx) {
    $$(REVEAL_SELECTOR, ctx).forEach(function (el) {
      if (el.getAttribute('data-sr-reveal') === '1') return;
      if (el.closest('.modal')) return;
      el.setAttribute('data-sr-reveal', '1');
      var parent = el.parentElement;
      var index = 0;
      if (parent) {
        var sibs = Array.prototype.slice.call(parent.children).filter(function (c) {
          try { return c.matches(REVEAL_SELECTOR); } catch (e) { return false; }
        });
        index = Math.max(0, sibs.indexOf(el));
      }
      try { el.style.setProperty('--sr-delay', (Math.min(index, 5) * 65) + 'ms'); } catch (e) { /* ignore */ }
      el.classList.add('studio-reveal');
      if (revealObserver) revealObserver.observe(el);
      else el.classList.add('is-visible');
    });
  }

  function revealWithin(scope, baseDelay, step) {
    if (!scope) return;
    var nodes = $$('.studio-reveal', scope);
    nodes.forEach(function (el, i) {
      el.classList.remove('is-visible');
      setTimeout(function () { el.classList.add('is-visible'); }, (baseDelay || 60) + Math.min(i, 8) * (step || 70));
    });
  }

  /* ---------- 3D decor injection ------------------------------------------ */
  var CUBE_FACES = '<i></i><i></i><i></i><i></i><i></i><i></i>';
  function ensureDecor(scope) {
    var host = scope || doc;
    if (!host.querySelector) return;
    var hero = host.querySelector('.home-hero');
    if (hero && !$('.studio-decor', hero)) {
      var d = doc.createElement('div');
      d.className = 'studio-decor studio-decor-home';
      d.setAttribute('aria-hidden', 'true');
      d.innerHTML =
        '<span class="s-ring ring-a"></span>' +
        '<span class="s-ring ring-b"></span>' +
        '<span class="s-cube cube-a">' + CUBE_FACES + '</span>' +
        '<span class="s-sphere sphere-a"></span>' +
        '<span class="s-sphere sphere-b"></span>';
      hero.insertBefore(d, hero.firstChild);
    }
    if (hero && !$('.studio-marquee', hero)) {
      var words = ['Raw requests', 'Scoped briefs', 'Live clarity', 'Client sign-off', 'Voice to brief', 'Instant handoff'];
      var group = '<span class="studio-marquee-group">' + words.map(function (w) {
        return '<b>' + w + '</b><i>\u2726</i>';
      }).join('') + '</span>';
      var m = doc.createElement('div');
      m.className = 'studio-marquee';
      m.setAttribute('aria-hidden', 'true');
      m.innerHTML = '<div class="studio-marquee-track">' + group + group + '</div>';
      hero.appendChild(m);
    }
    $$('.view-head', host).forEach(function (head) {
      if ($('.studio-decor', head)) return;
      var dv = doc.createElement('div');
      dv.className = 'studio-decor studio-decor-view';
      dv.setAttribute('aria-hidden', 'true');
      dv.innerHTML =
        '<span class="s-ring ring-v"></span>' +
        '<span class="s-ring ring-v2"></span>' +
        '<span class="s-cube cube-v">' + CUBE_FACES + '</span>' +
        '<span class="s-sphere sphere-v"></span>';
      head.insertBefore(dv, head.firstChild);
    });
  }

  /* ---------- Ambient 3D canvas scenes ------------------------------------ */
  var scenes = [];
  var PALETTE = {
    light: ['#4f46e5', '#0ea5e9', '#14b8a6', '#ec4899', '#f59e0b'],
    dark: ['#a5b4fc', '#7dd3fc', '#5eead4', '#f0abfc', '#fcd34d']
  };
  var RGB = {};
  Object.keys(PALETTE).forEach(function (mode) {
    RGB[mode] = PALETTE[mode].map(hexToRgb);
  });
  function hexToRgb(hex) {
    var h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (!isFinite(n)) return [99, 102, 241];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgba(rgb, a) {
    return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + a.toFixed(3) + ')';
  }

  function buildParticles(count) {
    var pts = [];
    var golden = Math.PI * (3 - Math.sqrt(5));
    for (var i = 0; i < count; i++) {
      var y = 1 - (i / Math.max(1, count - 1)) * 2;
      var radius = Math.sqrt(Math.max(0, 1 - y * y));
      var theta = golden * i;
      var jitter = 0.82 + 0.18 * Math.sin(i * 12.9898);
      pts.push({
        x: Math.cos(theta) * radius * jitter,
        y: y * jitter,
        z: Math.sin(theta) * radius * jitter,
        color: i % 5,
        size: 0.9 + 0.7 * ((i * 37) % 11) / 10
      });
    }
    var links = [];
    for (var a = 0; a < count; a++) {
      var deg = 0;
      for (var b = a + 1; b < count; b++) {
        var dx = pts[a].x - pts[b].x;
        var dy = pts[a].y - pts[b].y;
        var dz = pts[a].z - pts[b].z;
        var dist = dx * dx + dy * dy + dz * dz;
        if (dist < 0.2) {
          links.push([a, b]);
          deg++;
          if (deg > 3) break;
        }
      }
    }
    return { pts: pts, links: links };
  }

  function attachScene(container, kind) {
    if (!container) return null;
    var existing = $$('.studio-orb-canvas', container)[0];
    if (existing) {
      for (var i = 0; i < scenes.length; i++) if (scenes[i].container === container) return scenes[i];
    }
    var narrow = (window.innerWidth || 1200) < 700;
    var count = narrow ? 30 : 46;
    var canvas = doc.createElement('canvas');
    canvas.className = 'studio-orb-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.setAttribute('data-scene', kind);
    container.insertBefore(canvas, container.firstChild);

    var mesh = buildParticles(count);
    var proj = [];
    for (var p = 0; p < mesh.pts.length; p++) proj.push({ x: 0, y: 0, z: 0, depth: 0, persp: 0 });
    var scene = {
      kind: kind,
      container: container,
      canvas: canvas,
      ctx: canvas.getContext ? canvas.getContext('2d') : null,
      w: 0,
      h: 0,
      active: false,
      time: kind === 'auth' ? 2.4 : 0.6,
      px: 0,
      py: 0,
      tpx: 0,
      tpy: 0,
      mesh: mesh,
      proj: proj
    };
    if (!scene.ctx) { canvas.parentNode && canvas.parentNode.removeChild(canvas); return null; }
    scenes.push(scene);

    function onMove(e) {
      if (reduced() || e.pointerType === 'touch') return;
      var r = container.getBoundingClientRect();
      if (!r.width || !r.height) return;
      scene.tpx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
      scene.tpy = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2));
      ensureLoop();
    }
    function onLeave() { scene.tpx = 0; scene.tpy = 0; }
    on(container, 'pointermove', onMove, { passive: true });
    on(container, 'pointerleave', onLeave, { passive: true });

    if ('ResizeObserver' in window) {
      var ro = new ResizeObserver(function () { resizeScene(scene); });
      ro.observe(container);
      scene.ro = ro;
    }
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          scene.active = entry.isIntersecting;
          if (scene.active) {
            resizeScene(scene);
            if (reduced()) drawScene(scene, 0);
            else ensureLoop();
          }
        });
      }, { threshold: 0.01 });
      io.observe(container);
      scene.io = io;
    } else {
      scene.active = true;
    }
    resizeScene(scene);
    return scene;
  }

  function resizeScene(scene) {
    if (!scene || !scene.canvas) return;
    var rect = scene.container.getBoundingClientRect();
    var w = Math.round(rect.width);
    var h = Math.round(rect.height);
    if (w < 2 || h < 2) { scene.w = 0; scene.h = 0; return; }
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    scene.w = w;
    scene.h = h;
    if (scene.canvas.width !== Math.round(w * dpr) || scene.canvas.height !== Math.round(h * dpr)) {
      scene.canvas.width = Math.round(w * dpr);
      scene.canvas.height = Math.round(h * dpr);
    }
    var ctx = scene.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawScene(scene, 0);
  }

  function drawScene(scene, dt) {
    if (!scene || !scene.ctx || !scene.w || !scene.h) return;
    var ctx = scene.ctx;
    var w = scene.w;
    var h = scene.h;
    ctx.clearRect(0, 0, w, h);

    if (dt > 0) {
      scene.px += (scene.tpx - scene.px) * Math.min(1, dt * 3.2);
      scene.py += (scene.tpy - scene.py) * Math.min(1, dt * 3.2);
    }

    var mode = darkTheme ? 'dark' : 'light';
    var rgbList = RGB[mode];
    var t = scene.time;
    var isAuth = scene.kind === 'auth';
    var cx = isAuth ? w * 0.78 : w * 0.70;
    var cy = isAuth ? h * 0.25 : h * 0.44;
    var R = isAuth
      ? Math.min(w * 0.30, h * 0.34, 150)
      : Math.min(w * 0.20, h * 0.60, 168);
    if (R < 20) return;

    var yaw = t * 0.16 + scene.px * 0.55;
    var pitch = Math.sin(t * 0.23) * 0.28 + scene.py * 0.42;
    var cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    var cosP = Math.cos(pitch), sinP = Math.sin(pitch);
    var fov = 2.9;
    var pts = scene.mesh.pts;
    var proj = scene.proj;

    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      // rotate around Y then X
      var x1 = p.x * cosY + p.z * sinY;
      var z1 = -p.x * sinY + p.z * cosY;
      var y1 = p.y * cosP - z1 * sinP;
      var z2 = p.y * sinP + z1 * cosP;
      var persp = fov / (fov + z2);
      var sx = cx + x1 * R * persp;
      var sy = cy + y1 * R * persp;
      var depth = Math.max(0, Math.min(1, (z2 + 1) / 2));
      var q = proj[i] || (proj[i] = { x: 0, y: 0, z: 0, depth: 0, persp: 0 });
      q.x = sx;
      q.y = sy;
      q.z = z2;
      q.depth = depth;
      q.persp = persp;
    }

    // links
    ctx.lineWidth = 1;
    var links = scene.mesh.links;
    var baseLine = rgbList[0];
    for (var l = 0; l < links.length; l++) {
      var A = proj[links[l][0]];
      var B = proj[links[l][1]];
      if (!A || !B) continue;
      var dx = A.x - B.x, dy = A.y - B.y;
      if (dx * dx + dy * dy > R * R * 0.55) continue;
      var fade = (1 - Math.abs(A.z + B.z) / 2);
      var alpha = (mode === 'dark' ? 0.2 : 0.15) * fade * fade;
      if (alpha < 0.015) continue;
      ctx.strokeStyle = rgba(baseLine, alpha);
      ctx.beginPath();
      ctx.moveTo(A.x, A.y);
      ctx.lineTo(B.x, B.y);
      ctx.stroke();
    }

    // nodes
    for (var j = 0; j < pts.length; j++) {
      var pp = pts[j];
      var q = proj[j];
      if (!q) continue;
      var alpha2 = (0.22 + q.depth * 0.62) * (mode === 'dark' ? 0.95 : 0.85);
      var size = pp.size * (0.75 + q.depth * 0.9) * (isAuth ? 1.05 : 1.2);
      var col = rgbList[pp.color % rgbList.length];
      ctx.fillStyle = rgba(col, alpha2);
      ctx.beginPath();
      ctx.arc(q.x, q.y, Math.max(0.6, size), 0, Math.PI * 2);
      ctx.fill();
      if (pp.size > 1.45 && q.depth > 0.45) {
        ctx.strokeStyle = rgba(col, alpha2 * 0.34);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(q.x, q.y, size * 2.6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  var loopRunning = false;
  var lastTs = 0;
  var FRAME_MS = 33;
  function ensureLoop() {
    if (loopRunning || reduced() || doc.hidden) return;
    var anyActive = scenes.some(function (s) { return s.active && s.w && s.h; });
    if (!anyActive) return;
    loopRunning = true;
    lastTs = 0;
    raf(step);
  }
  function step(ts) {
    if (doc.hidden || reduced()) { loopRunning = false; lastTs = 0; return; }
    if (!lastTs) lastTs = ts;
    var elapsed = ts - lastTs;
    if (elapsed < FRAME_MS) { raf(step); return; }
    var dt = Math.min(66, elapsed) / 1000;
    lastTs = ts;
    var any = false;
    for (var i = 0; i < scenes.length; i++) {
      var scene = scenes[i];
      if (!scene.active || !scene.w || !scene.h) continue;
      any = true;
      scene.time += dt;
      drawScene(scene, dt);
    }
    if (any) raf(step);
    else { loopRunning = false; lastTs = 0; }
  }
  function refreshScenes() {
    scenes.forEach(function (scene) {
      if (scene.active) resizeScene(scene);
    });
    if (!reduced()) ensureLoop();
  }

  /* ---------- Tilt + glare ------------------------------------------------- */
  var TILT_SELECTOR = [
    '.stat-card',
    '.project-card',
    '.summary-card',
    '.hero-create',
    '.auth-score-card',
    '.scope-estimate',
    '.profile-top'
  ].join(',');
  var activeTilt = null;

  function scanTilt(ctx) {
    if (reduced()) return;
    if (window.innerWidth < 1024) return;
    if (!window.matchMedia || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    $$(TILT_SELECTOR, ctx).forEach(function (el) {
      if (el.classList.contains('studio-tilt')) return;
      if (el.closest('.modal')) return;
      el.classList.add('studio-tilt');
      if (el.classList.contains('auth-score-card')) el.setAttribute('data-tilt-max', '4');
      else if (el.classList.contains('hero-create')) el.setAttribute('data-tilt-max', '3.4');
      else el.setAttribute('data-tilt-max', '2.8');
      var hasGlare = false;
      for (var i = 0; i < el.children.length; i++) {
        if (el.children[i].classList && el.children[i].classList.contains('studio-glare')) { hasGlare = true; break; }
      }
      if (!hasGlare) {
        var g = doc.createElement('span');
        g.className = 'studio-glare';
        g.setAttribute('aria-hidden', 'true');
        el.appendChild(g);
      }
    });
  }
  function resetTilt(el) {
    if (!el) return;
    el.style.removeProperty('--srx');
    el.style.removeProperty('--sry');
    el.style.removeProperty('--smx');
    el.style.removeProperty('--smy');
    el.classList.remove('is-tilting');
    if (activeTilt === el) activeTilt = null;
  }

  /* Pointer tracking: spotlight + tilt, throttled to one rAF */
  var pointer = { x: 0, y: 0, has: false, queued: false, target: null };
  var tiltRect = null;
  var tiltRectEl = null;
  function invalidateTiltRect() { tiltRect = null; tiltRectEl = null; }
  function hideSpotlight() { spotlightEl.style.transform = ''; }
  function flushPointer() {
    pointer.queued = false;
    if (reduced()) { if (activeTilt) resetTilt(activeTilt); hideSpotlight(); return; }
    if (!pointer.has) return;
    spotlightEl.style.transform = 'translate3d(' + pointer.x + 'px,' + pointer.y + 'px,0)';

    if (window.innerWidth < 1024) { if (activeTilt) resetTilt(activeTilt); return; }
    var el = pointer.target && pointer.target.closest ? pointer.target.closest('.studio-tilt') : null;
    if (activeTilt && activeTilt !== el) resetTilt(activeTilt);
    if (!el) return;
    var r;
    if (tiltRectEl === el && tiltRect) r = tiltRect;
    else { r = el.getBoundingClientRect(); tiltRectEl = el; tiltRect = r; }
    if (!r.width || !r.height) return;
    var nx = ((pointer.x - r.left) / r.width - 0.5) * 2;
    var ny = ((pointer.y - r.top) / r.height - 0.5) * 2;
    nx = Math.max(-1.15, Math.min(1.15, nx));
    ny = Math.max(-1.15, Math.min(1.15, ny));
    var maxDeg = parseFloat(el.getAttribute('data-tilt-max') || '3');
    el.style.setProperty('--sry', (nx * maxDeg).toFixed(3) + 'deg');
    el.style.setProperty('--srx', (-ny * maxDeg).toFixed(3) + 'deg');
    el.style.setProperty('--smx', ((nx * 0.5 + 0.5) * 100).toFixed(1) + '%');
    el.style.setProperty('--smy', ((ny * 0.5 + 0.5) * 100).toFixed(1) + '%');
    el.classList.add('is-tilting');
    activeTilt = el;
  }
  on(window, 'pointermove', function (e) {
    if (e.pointerType === 'touch') return;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.has = true;
    pointer.target = e.target;
    if (!pointer.queued) { pointer.queued = true; raf(flushPointer); }
  }, { passive: true });
  on(doc, 'pointerleave', function () {
    if (activeTilt) resetTilt(activeTilt);
    hideSpotlight();
  }, { passive: true });
  on(doc, 'mouseout', function (e) {
    if (e.relatedTarget) return;
    if (activeTilt) resetTilt(activeTilt);
  }, { passive: true });

  /* ---------- Scroll: progress bar + parallax ------------------------------ */
  var scrollQueued = false;
  function updateScroll() {
    var top = window.pageYOffset || root.scrollTop || doc.documentElement.scrollTop || 0;
    var max = Math.max(1, (doc.documentElement.scrollHeight || 0) - (window.innerHeight || 0));
    var ratio = Math.max(0, Math.min(1, top / max));
    progressEl.style.setProperty('--sp', ratio.toFixed(4));

    if (!reduced()) {
      var hero = $('.home-hero');
      if (hero && hero.getClientRects().length) {
        var rect = hero.getBoundingClientRect();
        var vh = window.innerHeight || 800;
        if (rect.bottom > -120 && rect.top < vh + 120) {
          var p = Math.max(-1, Math.min(1, (rect.top + rect.height / 2 - vh / 2) / vh));
          var decor = $('.studio-decor-home', hero);
          if (decor) decor.style.translate = '0 ' + (p * -34).toFixed(1) + 'px';
          var glow = $('.hero-glow', hero);
          if (glow) glow.style.translate = '0 ' + (p * 46).toFixed(1) + 'px';
        }
      }
    }
  }
  on(window, 'scroll', function () {
    invalidateTiltRect();
    if (scrollQueued) return;
    scrollQueued = true;
    raf(function () { scrollQueued = false; updateScroll(); });
  }, { passive: true });

  /* ---------- Auth gate choreography --------------------------------------- */
  function gateIsOpen() {
    var gate = doc.getElementById('auth-gate');
    // `hidden` is the single source of truth toggled by app.js; reading
    // computed styles here forced a synchronous style flush on every scan.
    return !!(gate && !gate.hidden);
  }
  function onGateOpen() {
    scanAll();
    var gate = doc.getElementById('auth-gate');
    if (!gate) return;
    setTimeout(function () {
      replayHeadings(gate, 140);
      revealWithin(gate, 90, 85);
      refreshScenes();
    }, 40);
  }
  var gateEl = doc.getElementById('auth-gate');
  if (gateEl) {
    if ('MutationObserver' in window) {
      var gateObserver = new MutationObserver(function () {
        if (gateIsOpen()) onGateOpen();
        else { scheduleScan(); refreshScenes(); }
      });
      gateObserver.observe(gateEl, { attributes: true, attributeFilter: ['hidden', 'style', 'class'] });
    }
  }

  /* ---------- Body view changes -------------------------------------------- */
  if ('MutationObserver' in window) {
    var viewObserver = new MutationObserver(function () {
      var active = activeView();
      if (!active) return;
      scanAll();
      var headings = $$('.sr-split', active);
      if (headings.length) replayHeadings(active, 80);
      refreshScenes();
    });
    viewObserver.observe(body, { attributes: true, attributeFilter: ['data-view'] });
  }

  /* ---------- Theme / motion preference changes ----------------------------- */
  if ('MutationObserver' in window) {
    var rootObserver = new MutationObserver(function () {
      darkTheme = isDark();
      ensureSnow();
      scheduleSnowRecheck();
      refreshScenes();
      if (reduced()) {
        if (activeTilt) resetTilt(activeTilt);
        hideSpotlight();
      } else {
        scanTilt();
        ensureLoop();
      }
    });
    rootObserver.observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-accent', 'class'] });
  }
  if (motionQuery) {
    var onMotionPreferenceChange = function () { ensureSnow(); };
    if (motionQuery.addEventListener) motionQuery.addEventListener('change', onMotionPreferenceChange);
    else if (motionQuery.addListener) motionQuery.addListener(onMotionPreferenceChange);
  }

  /* ---------- Dynamic content watcher -------------------------------------- */
  var scanTimer = 0;
  var scanning = false;
  var canvasReady = false;
  var contentObserver = null;
  function activeView() {
    return doc.querySelector('.view:not(.hidden)');
  }
  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(function () { scanTimer = 0; scanAll(); }, 80);
  }
  function scanAll() {
    if (scanning) return;
    scanning = true;
    if (contentObserver) contentObserver.disconnect();
    try {
      var gate = doc.getElementById('auth-gate');
      if (gate && gateIsOpen()) {
        // While the auth gate is open, only scan it; the hidden app views do
        // not need heading splitting, reveals or canvases yet.
        scanHeadings(gate);
        scanReveal(gate);
        scanTilt(gate);
        $$('.studio-reveal', gate).forEach(function (el) {
          if (!el.classList.contains('is-visible')) {
            setTimeout(function () { el.classList.add('is-visible'); }, 520);
          }
        });
      } else {
        var active = activeView();
        if (active) {
          ensureDecor(active);
          scanHeadings(active);
          scanReveal(active);
          scanTilt(active);
          if (canvasReady) {
            var hero = active.querySelector('.home-hero');
            if (hero && !$('.studio-orb-canvas', hero)) attachScene(hero, 'home');
          }
        }
      }
      ensureSnow();
    } finally {
      if (contentObserver) contentObserver.observe(body, { childList: true, subtree: true });
      scanning = false;
    }
  }
  var IGNORED_MUTATION_CLASSES = {
    'toast': 1, 'studio-decor': 1, 'studio-marquee': 1, 'studio-glare': 1,
    'sr-word': 1, 'scan-overlay': 1, 'toast-msg': 1, 'br-snow': 1
  };
  function mutationRelevant(mutations) {
    for (var i = 0; i < mutations.length; i++) {
      var added = mutations[i].addedNodes;
      if (!added) continue;
      for (var j = 0; j < added.length; j++) {
        var node = added[j];
        if (node.nodeType !== 1) continue;
        if (node.classList) {
          var skip = false;
          for (var k = 0; k < node.classList.length; k++) {
            if (IGNORED_MUTATION_CLASSES[node.classList[k]]) { skip = true; break; }
          }
          if (skip) continue;
        }
        if (node.closest && (node.closest('.toast') || node.closest('.studio-decor'))) continue;
        return true;
      }
    }
    return false;
  }
  if ('MutationObserver' in window) {
    contentObserver = new MutationObserver(function (mutations) {
      if (scanTimer || !mutationRelevant(mutations)) return;
      scanTimer = setTimeout(function () { scanTimer = 0; scanAll(); }, 180);
    });
    contentObserver.observe(body, { childList: true, subtree: true });
  }

  /* ---------- Boot --------------------------------------------------------- */
  function scheduleIdle(fn) {
    if (window.requestIdleCallback) {
      window.requestIdleCallback(function () { fn(); }, { timeout: 900 });
    } else {
      setTimeout(fn, 80);
    }
  }
  function bootHeavy() {
    canvasReady = true;
    scanAll();
    refreshScenes();
    updateScroll();
    on(window, 'resize', function () {
      invalidateTiltRect();
      if (activeTilt) resetTilt(activeTilt);
      ensureSnow();
      refreshScenes();
      updateScroll();
    }, { passive: true });
    on(doc, 'visibilitychange', function () {
      if (!doc.hidden) { refreshScenes(); updateScroll(); }
    });
    if (doc.fonts && doc.fonts.ready && doc.fonts.ready.then) {
      doc.fonts.ready.then(function () { updateScroll(); refreshScenes(); }).catch(function () {});
    }
  }
  // Lightweight first pass: only the visible view (or the open auth gate) is
  // scanned before first paint; ambient canvas work waits for load + idle.
  scanAll();
  updateScroll();
  if (gateIsOpen()) onGateOpen();
  if (doc.readyState === 'complete') scheduleIdle(bootHeavy);
  else on(window, 'load', function () { scheduleIdle(bootHeavy); }, { once: true });
  // Safety net: never leave a split heading hidden.
  setTimeout(function () {
    if (reduced()) {
      $$('.sr-split').forEach(function (el) { el.classList.add('is-text-revealed'); });
      return;
    }
    $$('.view:not(.hidden) .sr-split, #auth-gate:not([hidden]) .sr-split').forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top < (window.innerHeight || 800) && r.bottom > 0 && r.width > 0) el.classList.add('is-text-revealed');
    });
  }, 1100);
})();
