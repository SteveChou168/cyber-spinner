/* Cyber Spinner official site: language switch, the flickable rotor, and the data-driven sections. */
(function () {
  'use strict';

  var SITE = window.CS_SITE || {};
  var COPY = window.CS_COPY || {};
  var DATA = window.CS_DATA || null;
  var doc = document;
  var root = doc.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function $(sel, scope) { return (scope || doc).querySelector(sel); }
  function $$(sel, scope) { return Array.prototype.slice.call((scope || doc).querySelectorAll(sel)); }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function el(tag, attrs, kids) {
    var node = doc.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null || v === false) return;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'style') node.setAttribute('style', v);
        else node.setAttribute(k, v === true ? '' : v);
      });
    }
    (kids || []).forEach(function (kid) { if (kid) node.appendChild(typeof kid === 'string' ? doc.createTextNode(kid) : kid); });
    return node;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  /* ---------- language ---------- */
  var LANGS = SITE.langs || ['zh', 'en', 'ja'];
  var lang = pickLang();

  function pickLang() {
    var q = /[?&]lang=([a-z]{2})/.exec(location.search);
    if (q && LANGS.indexOf(q[1]) >= 0) return q[1];
    try {
      var saved = localStorage.getItem('cs-lang');
      if (saved && LANGS.indexOf(saved) >= 0) return saved;
    } catch (e) { /* storage unavailable */ }
    var nav = (navigator.language || 'zh').toLowerCase();
    if (nav.indexOf('zh') === 0) return 'zh';
    if (nav.indexOf('ja') === 0) return 'ja';
    return 'en';
  }
  function t(key, vars) {
    var v = (COPY[lang] || {})[key];
    if (v == null) v = (COPY.zh || {})[key];
    if (typeof v === 'string' && vars) {
      Object.keys(vars).forEach(function (k) { v = v.replace('{' + k + '}', vars[k]); });
    }
    return v == null ? '' : v;
  }
  function L(obj) {
    if (!obj) return '';
    if (obj[lang] != null && obj[lang] !== '') return obj[lang];
    return obj.en || obj.zh || '';
  }
  function applyStatic() {
    root.lang = (SITE.htmlLang || {})[lang] || lang;
    doc.title = t('meta.title');
    var desc = $('meta[name="description"]');
    if (desc) desc.setAttribute('content', t('meta.desc'));
    $$('[data-i18n]').forEach(function (node) { node.textContent = t(node.getAttribute('data-i18n')); });
    $$('[data-i18n-attr]').forEach(function (node) {
      node.getAttribute('data-i18n-attr').split(';').forEach(function (pair) {
        var bits = pair.split(':');
        if (bits.length === 2) node.setAttribute(bits[0].trim(), t(bits[1].trim()));
      });
    });
    $$('[data-lang]').forEach(function (btn) { btn.setAttribute('aria-pressed', String(btn.getAttribute('data-lang') === lang)); });
  }
  function setLang(next) {
    if (next === lang || LANGS.indexOf(next) < 0) return;
    lang = next;
    try { localStorage.setItem('cs-lang', lang); } catch (e) { /* storage unavailable */ }
    /* Keep a ?lang= in the address in step, or a reload would undo the choice. */
    try {
      if (/[?&]lang=/.test(location.search)) {
        history.replaceState(null, '', location.pathname + location.search.replace(/([?&]lang=)[a-z]{2}/, '$1' + lang) + location.hash);
      }
    } catch (e) { /* address stays as it was */ }
    renderAll();
  }

  /* ---------- art that may or may not be present ---------- */
  function hasArt(name) { return (SITE.art || []).indexOf(name) >= 0; }
  function artImg(name, opts) {
    var img = el('img', { src: 'assets/art/' + name + '.webp', alt: '', loading: opts && opts.eager ? 'eager' : 'lazy', decoding: 'async' });
    if (!(opts && opts.single)) {
      img.setAttribute('srcset', 'assets/art/' + name + '_m.webp 900w, assets/art/' + name + '.webp 1536w');
      img.setAttribute('sizes', (opts && opts.sizes) || '100vw');
    }
    img.addEventListener('load', function () { img.classList.add('is-loaded'); });
    if (img.complete) img.classList.add('is-loaded');
    return img;
  }
  function placeBackdrops() {
    var hero = $('#hero-bg');
    if (hero && !hero.firstChild && hasArt('hero_bench')) {
      var pic = el('picture');
      if (hasArt('hero_bench_portrait')) pic.appendChild(el('source', { media: '(max-width: 900px)', srcset: 'assets/art/hero_bench_portrait_m.webp 640w, assets/art/hero_bench_portrait.webp 1024w', sizes: '100vw' }));
      pic.appendChild(artImg('hero_bench', { eager: true }));
      hero.appendChild(pic);
    }
    var shelf = $('#machines-bg');
    if (shelf && !shelf.firstChild && hasArt('bg_shelf')) shelf.appendChild(artImg('bg_shelf'));
    var hall = $('#bosses-bg');
    if (hall && !hall.firstChild && hasArt('bg_hall')) hall.appendChild(artImg('bg_hall'));
  }

  /* ---------- sound: off until asked for, and nothing is fetched before that ---------- */
  var sound = { on: false, song: 0, el: null, ctx: null, buf: {}, rotor: null, gain: null, over: false };
  function paintSound() {
    var song = (SITE.songs || [])[sound.song] || {};
    $$('.sound').forEach(function (box) { box.classList.toggle('is-on', sound.on); });
    $$('[data-sound="toggle"]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(sound.on));
      /* The name stays put for screen readers; aria-pressed carries the state. */
      btn.setAttribute('aria-label', t('sound.name'));
      btn.title = t(sound.on ? 'sound.on' : 'sound.off');
    });
    $$('[data-sound="label"]').forEach(function (label) {
      label.textContent = t(sound.on ? 'sound.on' : 'sound.off');
    });
    $$('[data-sound="next"]').forEach(function (btn) { btn.hidden = !sound.on; btn.title = '♪ ' + song.title; });
  }
  function playSong() {
    var song = SITE.songs[sound.song];
    sound.el.src = 'assets/audio/' + song.file + '.m4a';
    var started = sound.el.play();
    if (started) started.catch(function (err) { if (err.name !== 'AbortError') setSound(false); });
    paintSound();
  }
  function nextSong() { sound.song = (sound.song + 1) % SITE.songs.length; playSong(); }
  function loadSound(name) {
    return fetch('assets/audio/' + name + '.m4a')
      .then(function (res) { if (!res.ok) throw new Error(name); return res.arrayBuffer(); })
      .then(function (data) { return new Promise(function (ok, no) { sound.ctx.decodeAudioData(data, ok, no); }); })
      .then(function (buf) { sound.buf[name] = buf; })
      .catch(function () { /* the music still plays without this effect */ });
  }
  function startEffects() {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    sound.ctx = new Ctx();
    loadSound('boom'); loadSound('overclock');
    loadSound('rotor').then(function () {
      if (!sound.buf.rotor) return;
      var src = sound.ctx.createBufferSource(), pass = sound.buf.rotor.duration / 2;
      src.buffer = sound.buf.rotor;
      src.loop = true; src.loopStart = pass / 2; src.loopEnd = pass * 1.5;
      sound.gain = sound.ctx.createGain();
      sound.gain.gain.value = 0;
      src.connect(sound.gain); sound.gain.connect(sound.ctx.destination);
      src.start(0, pass / 2);
      sound.rotor = src;
      wake();
    });
  }
  function setSound(on) {
    sound.on = on;
    if (on) {
      if (!sound.el) { sound.el = new Audio(); sound.el.addEventListener('ended', nextSong); }
      if (!sound.ctx) startEffects(); else sound.ctx.resume();
      if (sound.el.src) { sound.el.play().catch(function () { setSound(false); }); } else playSong();
    } else {
      if (sound.el) sound.el.pause();
      if (sound.ctx) sound.ctx.suspend();
    }
    paintSound();
  }
  function hit(name, level) {
    if (!sound.on || !sound.buf[name] || !rig.visible) return;
    var src = sound.ctx.createBufferSource(), g = sound.ctx.createGain();
    src.buffer = sound.buf[name]; g.gain.value = level;
    src.connect(g); g.connect(sound.ctx.destination); src.start();
  }
  /* Pitch and level follow the rotor; off screen it goes quiet. */
  function rotorSound(rpm) {
    var over = rpm > REDLINE && rig.lock <= 0;
    if (over && !sound.over) hit('overclock', 0.3);
    sound.over = over;
    if (!sound.on || !sound.rotor) return;
    var k = clamp(rpm / MAX_RPM, 0, 1), now = sound.ctx.currentTime;
    if (now - (sound.setAt || 0) < 0.05 && rig.running && rpm > 20) return;
    sound.setAt = now;
    sound.rotor.playbackRate.setTargetAtTime(0.55 + 1.05 * k, now, 0.06);
    sound.gain.gain.setTargetAtTime(rig.visible && rpm > 20 ? 0.12 + 0.7 * k : 0, now, 0.08);
  }
  function bindSound() {
    $$('[data-sound="toggle"]').forEach(function (btn) { btn.addEventListener('click', function () { setSound(!sound.on); }); });
    $$('[data-sound="next"]').forEach(function (btn) { btn.addEventListener('click', nextSong); });
    doc.addEventListener('visibilitychange', function () {
      if (!sound.on) return;
      if (doc.hidden) { sound.el.pause(); if (sound.ctx) sound.ctx.suspend(); }
      else { sound.el.play().catch(function () { setSound(false); }); if (sound.ctx) sound.ctx.resume(); }
    });
  }

  /* ---------- the rotor ---------- */
  var RPM_PER_RAD = 150;      /* shown RPM per rad/s of the picture */
  var MAX_W = 60;             /* rad/s, 9000 on the dial */
  var MAX_RPM = MAX_W * RPM_PER_RAD;
  var REDLINE = 6000;
  var LOCK_CAP = 0.97 * REDLINE / RPM_PER_RAD;   /* rad/s, just under the red line */
  /* The picture never turns faster than this, in rad/s. The rotor repeats every 60 degrees, so any faster and
     it would seem to stutter or run backwards; past here speed is told by the trails instead. */
  var EYE_W = 11;
  var rig = {
    a: 0, w: 0, dir: 1, heat: 0, lock: 0, peak: 0, intro: 0,
    down: false, braking: false, pa: 0, moveT: 0,
    running: false, lastT: 0, lastRpm: 0, state: '', rpmText: '', peakText: '',
    img: null, ready: false, size: 0
  };
  var stage = $('#rig-stage');
  var rotor = $('#rig-rotor');
  var layers = null;          /* tail, soft, crisp, cool, hot: see buildRotor */
  var rigBox = $('#rig');

  function buildGauge() {
    var svg = $('#rig-gauge');
    if (!svg) return;
    var NS = 'http://www.w3.org/2000/svg';
    var cx = 200, cy = 200, r = 190;
    function pt(deg, rad) { var a = deg * Math.PI / 180; return [(cx + rad * Math.cos(a)).toFixed(2), (cy + rad * Math.sin(a)).toFixed(2)]; }
    function arc(from, to) {
      var p0 = pt(from, r), p1 = pt(to, r);
      return 'M' + p0[0] + ' ' + p0[1] + ' A' + r + ' ' + r + ' 0 ' + (to - from > 180 ? 1 : 0) + ' 1 ' + p1[0] + ' ' + p1[1];
    }
    function add(tag, attrs) {
      var node = doc.createElementNS(NS, tag);
      Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
      svg.appendChild(node);
      return node;
    }
    var start = 135, sweep = 270;
    var redFrom = start + sweep * (REDLINE / MAX_RPM);
    add('path', { 'class': 'gauge__track', d: arc(start, start + sweep) });
    add('path', { 'class': 'gauge__red', d: arc(redFrom, start + sweep) });
    add('path', { 'class': 'gauge__fill', id: 'rig-fill', d: arc(start, start + sweep), pathLength: 100, 'stroke-dasharray': '100 100', 'stroke-dashoffset': 100 });
    for (var k = 0; k <= 9; k++) {
      var deg = start + sweep * (k / 9);
      var a = pt(deg, 180), b = pt(deg, 197), n = pt(deg, 167);
      add('line', { 'class': 'gauge__tick', x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
      var label = add('text', { 'class': 'gauge__num' + (k * 1000 >= REDLINE ? ' gauge__num--red' : ''), x: n[0], y: n[1] });
      label.textContent = String(k);
    }
  }

  function rotorPx() {
    return Math.round(clamp(rotor.offsetWidth * Math.min(window.devicePixelRatio || 1, 2), 240, 900));
  }
  /* The pictures are painted once; after that a frame only turns and fades them, which the compositor does.
     Bottom to top: the glow the arms drag behind them, a slightly smeared rotor, the crisp one, and light
     streaks off the rims and the lamps, cool below the red line and hot above it. */
  function buildRotor() {
    if (!rotor || !rig.ready) return;
    var px = rotorPx();
    if (px === rig.size) return;
    rig.size = px;
    clear(rotor);
    layers = {
      tail: tail(px),
      soft: smear(px, 7 * Math.PI / 180),
      crisp: smear(px, 0),
      cool: streaks(px, '0,229,255', '190,250,255'),
      hot: streaks(px, '255,110,20', '255,226,150')
    };
    Object.keys(layers).forEach(function (name) {
      layers[name].className = 'rig__canvas';
      rotor.appendChild(layers[name]);
    });
    drawRotor();
  }
  /* Copies of the rotor falling behind it, each fainter: added together they stay bright where an average goes muddy. */
  function tail(px) {
    var out = blank(px), g = out.getContext('2d'), h = px / 2, n = 60;
    g.globalCompositeOperation = 'lighter';
    for (var i = 1; i <= n; i++) {
      g.setTransform(1, 0, 0, 1, h, h);
      g.rotate(-i * 0.8 * Math.PI / 180);
      g.globalAlpha = 0.075 * Math.pow(1 - i / (n + 1), 1.2);
      g.drawImage(rig.img, -h, -h, px, px);
    }
    return out;
  }
  /* Six tapering arcs behind the rims of the arms and six behind the lamps. */
  function streaks(px, colour, core) {
    var out = blank(px), g = out.getContext('2d'), h = px / 2, steps = 44;
    g.translate(h, h);
    g.globalCompositeOperation = 'lighter';
    function arc(radius, at, length, width) {
      for (var i = 0; i < steps; i++) {
        var k = 1 - i / steps, to = at - length * i / steps, from = to - length / steps;
        [[7, 0.07, colour], [4, 0.12, colour], [2, 0.4, colour], [0.8, 1, core]].forEach(function (pass) {
          g.beginPath();
          g.arc(0, 0, radius * px, from, to);
          g.lineWidth = Math.max(0.5, width * px * pass[0] * (0.25 + 0.75 * k));
          g.strokeStyle = 'rgba(' + pass[2] + ',' + (pass[1] * Math.pow(k, 1.4)).toFixed(3) + ')';
          g.stroke();
        });
      }
    }
    for (var n = 0; n < 6; n++) {
      var turn = n * Math.PI / 3;
      arc(0.417, turn - Math.PI / 6, 1, 0.0085);      arc(0.147, turn, 0.85, 0.0065);
    }
    return out;
  }
  function blank(px) { var c = doc.createElement('canvas'); c.width = c.height = px; return c; }
  /* Average the picture over an arc: each pass adds a turned copy of the last, doubling the arc covered. */
  function smear(px, arc) {
    var out = blank(px), g = out.getContext('2d'), h = px / 2, passes = 6;
    var step = arc / Math.pow(2, passes);
    g.translate(h, h); g.rotate(-arc / 2); g.drawImage(rig.img, -h, -h, px, px);
    if (!arc) return out;
    for (var i = 0; i < passes; i++) {
      var next = blank(px), n = next.getContext('2d');
      n.globalAlpha = 0.5;
      n.globalCompositeOperation = 'lighter';
      n.drawImage(out, 0, 0);
      n.translate(h, h); n.rotate(step * Math.pow(2, i)); n.drawImage(out, -h, -h);
      out = next;
    }
    return out;
  }
  function loadRotor() {
    if (!rotor) return;
    var img = new Image();
    img.onload = function () { rig.img = img; rig.ready = true; buildRotor(); introSpin(); };
    /* Same pixel-ratio cap as the canvases, so a phone never fetches more than they can show. */
    img.src = rotorPx() > 760 ? 'assets/game/hero_gear.webp' : 'assets/game/hero_gear_m.webp';
  }
  /* Turn the stack and set how much of each picture this speed shows. */
  function drawRotor() {
    if (!layers) return;
    var w = Math.abs(rig.w);
    if (w > 0.05) rig.dir = rig.w < 0 ? -1 : 1;
    rotor.style.transform = 'rotate(' + (rig.a % (2 * Math.PI)).toFixed(4) + 'rad)';
    /* Spinning the other way, whatever trails has to trail on the other side. */
    var flip = rig.dir < 0 ? 'scaleX(-1)' : 'none';
    layers.tail.style.transform = layers.cool.style.transform = layers.hot.style.transform = flip;
    var fast = clamp((w - 2) / 16, 0, 1), full = clamp(w / MAX_W, 0, 1);
    var over = clamp((w * RPM_PER_RAD - REDLINE + 500) / 900, 0, 1);
    var light = clamp((w - 4) / 16, 0, 1);
    fade('tail', fast * (0.75 + 0.25 * full));
    fade('soft', fast > 0 ? 1 : 0);
    fade('crisp', 1 - 0.35 * fast);
    fade('cool', light * (0.65 + 0.35 * full) * (1 - over));
    fade('hot', light * over);
  }
  function fade(name, o) { layers[name].style.opacity = o.toFixed(3); }
  /* The angle the picture gains: true at a gentle spin, easing towards EYE_W as the dial climbs. */
  function eyeSpeed(w) {
    var s = Math.abs(w), half = EYE_W / 2;
    return (w < 0 ? -1 : 1) * (s <= half ? s : half + half * (1 - Math.exp(-(s - half) / 14)));
  }
  function boom() {
    var ring = $('#rig-boom');
    if (!ring || reduceMotion) return;
    ring.classList.remove('is-on');
    void ring.offsetWidth;
    ring.classList.add('is-on');
  }
  function paintReadout(rpm) {
    var over = rpm > REDLINE;
    var state = rig.lock > 0 ? 'lock' : over ? 'over' : rpm > 4 ? 'spin' : 'idle';
    var stateText = t('rig.' + state);
    if (state === 'over') stateText += ' ×' + (1 + 2 * clamp((rpm - REDLINE) / (MAX_RPM - REDLINE), 0, 1)).toFixed(1);
    if (stateText !== rig.state) {
      rig.state = stateText;
      $('#rig-state').textContent = stateText;
      rigBox.classList.toggle('is-over', state === 'over');
      rigBox.classList.toggle('is-locked', state === 'lock');
    }
    /* Digits changing sixty times a second cannot be read and cost a repaint each; fifteen is plenty. */
    var now = performance.now();
    if (rpm > 0 && now - rig.paintT < 66) return;
    rig.paintT = now;
    var text = ('000' + Math.round(rpm)).slice(-4);
    if (text !== rig.rpmText) {
      rig.rpmText = text;
      /* Leading zeros are dimmed so the readout reads as a four-digit counter. */
      var lead = /^0*/.exec(text)[0];
      var box = $('#rig-rpm');
      clear(box);
      if (lead) box.appendChild(el('span', { 'class': 'readout__lead', text: lead }));
      if (lead.length < text.length) box.appendChild(doc.createTextNode(text.slice(lead.length)));
    }
    var peak = String(Math.round(rig.peak));
    if (peak !== rig.peakText) { rig.peakText = peak; $('#rig-peak').textContent = peak; }
    var fill = $('#rig-fill');
    if (fill) fill.setAttribute('stroke-dashoffset', (100 - 100 * clamp(rpm / MAX_RPM, 0, 1)).toFixed(2));
    $('#rig-heat').style.transform = 'scaleX(' + rig.heat.toFixed(3) + ')';
    $('#rig-glow').style.opacity = (0.3 + 0.7 * clamp(rpm / MAX_RPM, 0, 1)).toFixed(3);
    $('#rig-glow-hot').style.opacity = rig.heat.toFixed(3);
  }
  function frame(now) {
    var dt = Math.min((now - rig.lastT) / 1000, 0.05);
    rig.lastT = now;

    if (rig.intro > 0) { rig.intro -= dt; rig.w += 12 * dt; }
    /* Overheated: overclock is locked out, as in the game. The rotor bleeds back under the red line and can still be spun below it. */
    var locked = rig.lock > 0;
    if (locked) rig.lock -= dt;
    if (rig.braking || now < rig.brakeUntil || (rig.down && now - rig.moveT > 140)) {
      rig.w *= Math.exp(-7 * dt);
    } else if (locked && Math.abs(rig.w) > LOCK_CAP) {
      rig.w *= Math.exp(-2.4 * dt);
    } else {
      rig.w *= Math.exp(-0.11 * dt);
      var drag = 0.22 * dt;
      rig.w = Math.abs(rig.w) <= drag ? 0 : rig.w - (rig.w > 0 ? drag : -drag);
    }
    rig.w = clamp(rig.w, -MAX_W, MAX_W);
    rig.a += eyeSpeed(rig.w) * dt;

    var rpm = Math.abs(rig.w) * RPM_PER_RAD;
    if (rpm > REDLINE && rig.lock <= 0) {
      rig.heat += dt * (0.1 + 0.26 * (rpm - REDLINE) / (MAX_RPM - REDLINE));
      if (rig.heat >= 1) { rig.heat = 1; rig.lock = 3.5; }
    } else {
      rig.heat = Math.max(0, rig.heat - dt * 0.28);
    }
    if (Math.floor(rpm / 1000) > Math.floor(rig.lastRpm / 1000)) { boom(); hit('boom', 0.2); }
    rig.lastRpm = rpm;
    if (rpm > rig.peak) rig.peak = rpm;

    rotorSound(rpm);
    /* Off screen the physics carries on, the painting does not. */
    if (rig.visible) { drawRotor(); paintReadout(rpm); }

    if (Math.abs(rig.w) > 0.004 || rig.down || rig.braking || now < rig.brakeUntil || rig.heat > 0.001 || rig.lock > 0 || rig.intro > 0) {
      requestAnimationFrame(frame);
    } else {
      rig.running = false;
    }
  }
  function wake() {
    if (rig.running) return;
    rig.running = true;
    rig.lastT = performance.now();
    requestAnimationFrame(frame);
  }
  function introSpin() {
    if (reduceMotion) return;
    setTimeout(function () { if (!rig.down && rig.w === 0) { rig.intro = 0.9; wake(); } }, 450);
  }
  /* Add spin. While overheated nothing can push the rotor past the lock ceiling. */
  function push(dw) {
    if (rig.lock > 0) {
      if (Math.abs(rig.w) >= LOCK_CAP) return;
      rig.w = clamp(rig.w + dw, -LOCK_CAP, LOCK_CAP);
    } else {
      rig.w += dw;
    }
  }
  function pointerAngle(e) {
    var box = stage.getBoundingClientRect();
    var dx = e.clientX - (box.left + box.width / 2), dy = e.clientY - (box.top + box.height / 2);
    return { a: Math.atan2(dy, dx), r: Math.sqrt(dx * dx + dy * dy), size: box.width };
  }
  function hideHint() { var hint = $('#rig-hint'); if (hint) hint.classList.add('is-gone'); }
  function bindRotor() {
    if (!stage) return;
    rig.visible = true;
    rig.brakeUntil = 0;
    rig.paintT = 0;
    rig.pid = null;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        rig.visible = entries[entries.length - 1].isIntersecting;
        if (rig.visible) { drawRotor(); paintReadout(Math.abs(rig.w) * RPM_PER_RAD); }
      }).observe(rigBox);
    }
    stage.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      /* One finger drives the rotor; a second one landing is ignored. */
      if (rig.down && e.isPrimary === false) return;
      rig.pid = e.pointerId;
      try { stage.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
      rig.down = true;
      rig.intro = 0;
      rig.pa = pointerAngle(e).a;
      rig.moveT = performance.now();
      hideHint();
      wake();
      e.preventDefault();
    });
    stage.addEventListener('pointermove', function (e) {
      if (!rig.down || e.pointerId !== rig.pid) return;
      var p = pointerAngle(e);
      var d = p.a - rig.pa;
      if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
      rig.pa = p.a;
      if (Math.abs(d) < 0.003) return;
      rig.moveT = performance.now();
      /* A swipe near the hub covers a big angle with little travel, so weigh it by distance from the centre. */
      push(d * 3.1 * clamp(p.r / (p.size * 0.3), 0.25, 1.15));
    });
    function release(e) { if (e.pointerId === rig.pid) rig.down = false; }
    stage.addEventListener('pointerup', release);
    stage.addEventListener('pointercancel', release);
    stage.addEventListener('lostpointercapture', release);

    var flick = $('#rig-flick');
    if (flick) flick.addEventListener('click', function () {
      hideHint();
      rig.intro = 0;
      push((rig.w < 0 ? -1 : 1) * 7);
      wake();
    });
    var brake = $('#rig-brake');
    if (brake) {
      var heldAt = 0;
      var hold = function () { rig.braking = true; heldAt = performance.now(); wake(); };
      var letGo = function () { rig.braking = false; };
      brake.addEventListener('pointerdown', function (e) {
        try { brake.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
        hold();
      });
      brake.addEventListener('pointerup', letGo);
      brake.addEventListener('pointercancel', letGo);
      brake.addEventListener('lostpointercapture', letGo);
      brake.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      brake.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) hold(); });
      brake.addEventListener('keyup', letGo);
      brake.addEventListener('blur', letGo);
      /* A bare click (a screen reader's double tap, or a quick tap) has no hold to measure, so brake for a moment. */
      brake.addEventListener('click', function () {
        if (!heldAt || performance.now() - heldAt < 250) { rig.brakeUntil = performance.now() + 600; wake(); }
        heldAt = 0;
      });
    }
    var resizing = 0;
    window.addEventListener('resize', function () { clearTimeout(resizing); resizing = setTimeout(buildRotor, 200); });
  }

  /* ---------- story ---------- */
  function splitStamp(body) {
    var m = /^(.{2,40}?[。.])\s*/.exec(body || '');
    if (m && /[#\d]/.test(m[1])) return { stamp: m[1].replace(/[。.]$/, ''), text: body.slice(m[0].length) };
    return { stamp: '', text: body || '' };
  }
  function loreById(id) {
    var found = null;
    (DATA.lore || []).forEach(function (entry) { if (entry.id === id) found = entry; });
    return found;
  }
  function zoneById(id) {
    var found = null;
    (DATA.zones || []).forEach(function (zone) { if (zone.id === id) found = zone; });
    return found;
  }
  function renderStory() {
    var box = $('#chapters');
    if (!box || !DATA) return;
    clear(box);
    (SITE.chapters || []).forEach(function (ch) {
      var entry = ch.lore ? loreById(ch.lore) : (zoneById(ch.zone) || {}).lore;
      if (!entry) return;
      var parts = splitStamp(L(entry.body));
      var code = /#\d+|[A-Z]{2}-\d+/.exec(parts.stamp);
      var art = el('div', { 'class': 'chapter__art' });
      if (hasArt(ch.art)) {
        var pic = artImg(ch.art, { sizes: '(max-width: 900px) 100vw, 58vw' });
        if (ch.focus) pic.style.objectPosition = ch.focus;
        art.appendChild(pic);
      }
      else art.appendChild(el('div', { 'class': 'chapter__ghost', 'aria-hidden': 'true', text: code ? code[0] : '' }));
      box.appendChild(el('article', { 'class': 'chapter' }, [
        art,
        el('div', { 'class': 'chapter__text' }, [el('div', null, [
          parts.stamp ? el('div', { 'class': 'stamp', text: parts.stamp }) : null,
          el('h3', { text: L(entry.title) }),
          el('p', { text: parts.text })
        ])])
      ]));
    });
  }

  /* ---------- machines ---------- */
  var current = 0;
  function dimById(id) {
    var found = null;
    (DATA.dimensions || []).forEach(function (d) { if (d.id === id) found = d; });
    return found || {};
  }
  function rarityById(id) {
    var found = null;
    (DATA.rarities || []).forEach(function (r) { if (r.id === id) found = r; });
    return found || {};
  }
  function showSpinner(index, moveFocus) {
    var list = DATA.spinners;
    current = (index + list.length) % list.length;
    var sp = list[current];
    var dim = dimById(sp.dimension), rar = rarityById(sp.rarity);
    var viewer = $('#viewer');
    $('#machines').style.setProperty('--dim', dim.primary || '');
    /* The buttons are rebuilt with the rest, so remember which one had the focus. */
    var active = doc.activeElement;
    var held = active && viewer.contains(active) ? active.getAttribute('data-nav') : null;
    clear(viewer);

    var img = el('img', { 'class': 'viewer__img', src: sp.img, alt: '', width: 720, height: 720, decoding: 'async' });
    var prev = el('button', { 'class': 'roundbtn', type: 'button', 'data-nav': 'prev', text: t('machines.prev') });
    var next = el('button', { 'class': 'roundbtn', type: 'button', 'data-nav': 'next', text: t('machines.next') });
    prev.addEventListener('click', function () { showSpinner(current - 1); });
    next.addEventListener('click', function () { showSpinner(current + 1); });

    /* One that is still a silhouette has no name or story in the data at all. */
    var known = !!sp.name;
    var dossier = el('div', { 'class': 'dossier' });
    ((sp.dossier || {})[lang] || (sp.dossier || {}).en || []).forEach(function (part) {
      dossier.appendChild(el('h4', { text: part.heading }));
      dossier.appendChild(el('p', { text: part.text }));
    });
    var pad = function (n) { return n < 10 ? '0' + n : String(n); };
    viewer.appendChild(el('div', { 'class': 'viewer__stage' }, [img, el('div', { 'class': 'viewer__nav' }, [prev, next])]));
    viewer.appendChild(el('div', { 'class': 'viewer__text' }, [
      el('div', { 'class': 'viewer__no', text: 'No. ' + pad(sp.no) + ' / ' + pad(list.length) }),
      el('h3', { 'class': 'viewer__name', text: known ? L(sp.name) : '???' }),
      known ? el('div', { 'class': 'viewer__latin', lang: 'en', text: sp.name.en }) : null,
      el('div', { 'class': 'tags' }, [
        el('span', { 'class': 'tag', style: '--c:' + (rar.color || ''), text: L(rar.name) }),
        el('span', { 'class': 'tag', style: '--c:' + (dim.primary || ''), text: L(dim.name) })
      ]),
      el('p', { 'class': 'viewer__intro', text: known ? L(sp.intro) : t('machines.hidden') }),
      known ? dossier : null
    ]));
    if (held === 'prev') prev.focus(); else if (held === 'next') next.focus();

    $$('#shelf .thumb').forEach(function (btn, i) {
      var on = Number(btn.getAttribute('data-index')) === current;
      btn.setAttribute('aria-current', String(on));
      if (on && moveFocus) btn.focus();
    });
  }
  function renderMachines() {
    if (!DATA) return;
    var list = DATA.spinners || [];
    $('#machines-lede').textContent = t('machines.lede', { n: list.length });
    var quote = $('#machines-quote');
    clear(quote);
    var shelfLog = loreById('shelf');
    if (shelfLog) {
      var parts = splitStamp(L(shelfLog.body));
      if (parts.stamp) quote.appendChild(el('div', { 'class': 'stamp', text: parts.stamp }));
      quote.appendChild(el('p', { text: parts.text }));
    }
    var shelf = $('#shelf');
    clear(shelf);
    (DATA.dimensions || []).forEach(function (dim) {
      var row = el('div', { 'class': 'shelf__row' });
      list.forEach(function (sp, i) {
        if (sp.dimension !== dim.id) return;
        var name = sp.name ? L(sp.name) : t('machines.unknown', { n: sp.no });
        var btn = el('button', { 'class': 'thumb', type: 'button', 'data-index': i, 'aria-label': name, title: name }, [
          el('img', { src: sp.thumb, alt: '', width: 200, height: 200, loading: 'lazy', decoding: 'async' })
        ]);
        btn.addEventListener('click', function () { showSpinner(i); });
        btn.addEventListener('keydown', function (e) {
          if (e.key === 'ArrowRight') { showSpinner(i + 1, true); e.preventDefault(); }
          if (e.key === 'ArrowLeft') { showSpinner(i - 1, true); e.preventDefault(); }
        });
        row.appendChild(btn);
      });
      if (!row.firstChild) return;
      shelf.appendChild(el('div', { 'class': 'shelf__group', style: '--dim:' + dim.primary }, [
        el('div', { 'class': 'shelf__label', text: L(dim.name) }),
        row
      ]));
    });
    shelf.setAttribute('aria-label', t('machines.pick'));
    showSpinner(current);
  }

  /* ---------- bosses ---------- */
  var zoneIndex = 0;
  function showZone(index, moveFocus) {
    var zones = DATA.zones || [];
    zoneIndex = (index + zones.length) % zones.length;
    var zone = zones[zoneIndex];
    var color = (SITE.zoneColors || {})[zone.id] || '';
    $('#bosses').style.setProperty('--zone', color);
    $$('#zones button').forEach(function (btn, i) {
      var on = i === zoneIndex;
      btn.setAttribute('aria-selected', String(on));
      btn.setAttribute('tabindex', on ? '0' : '-1');
      if (on && moveFocus) btn.focus();
    });
    var panel = $('#zonepanel');
    panel.setAttribute('aria-labelledby', 'zone-tab-' + zone.id);
    clear(panel);
    var lineup = el('div', { 'class': 'lineup' });
    (zone.bosses || []).forEach(function (boss, i) {
      /* Only the flagship is ever shown large enough to need the full-size file. */
      var small = boss.thumb || boss.img;
      var flagship = i === zone.bosses.length - 1;
      lineup.appendChild(el('figure', null, [
        el('div', { 'class': 'lineup__art' }, [el('img', { src: small, srcset: flagship ? small + ' 1x, ' + boss.img + ' 2x' : null, alt: L(boss.name), loading: 'lazy', decoding: 'async' })]),
        el('figcaption', null, [
          el('small', { text: t('bosses.stage', { n: boss.stage }) }),
          el('b', { text: L(boss.name) })
        ])
      ]));
    });
    panel.appendChild(lineup);
    if (zone.lore) {
      var parts = splitStamp(L(zone.lore.body));
      panel.appendChild(el('div', { 'class': 'zonefile' }, [
        parts.stamp ? el('div', { 'class': 'stamp', text: parts.stamp }) : null,
        el('h3', { text: L(zone.lore.title) }),
        el('p', { text: parts.text })
      ]));
    }
  }
  function renderBosses() {
    if (!DATA) return;
    var tabs = $('#zones');
    clear(tabs);
    tabs.setAttribute('aria-label', t('bosses.zones'));
    (DATA.zones || []).forEach(function (zone, i) {
      var btn = el('button', { type: 'button', role: 'tab', id: 'zone-tab-' + zone.id, 'aria-controls': 'zonepanel', style: '--zone:' + ((SITE.zoneColors || {})[zone.id] || ''), text: L(zone.name) });
      btn.addEventListener('click', function () { showZone(i); });
      btn.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight') { showZone(zoneIndex + 1, true); e.preventDefault(); }
        if (e.key === 'ArrowLeft') { showZone(zoneIndex - 1, true); e.preventDefault(); }
      });
      tabs.appendChild(btn);
    });
    showZone(zoneIndex);
  }

  /* ---------- play, news, spec ---------- */
  function renderPlay() {
    var rail = $('#rail');
    clear(rail);
    (SITE.modes || []).forEach(function (mode) {
      var heading = t('mode.' + mode.id + '.h');
      rail.appendChild(el('article', { 'class': 'mode' }, [
        el('figure', { 'class': 'shot' }, [el('img', { src: 'assets/game/screens/' + mode.shot + '.webp', alt: heading, loading: 'lazy', decoding: 'async' })]),
        el('h3', { text: heading }),
        el('div', { 'class': 'mode__sub', text: t('mode.' + mode.id + '.s') }),
        el('p', { text: t('mode.' + mode.id + '.p') })
      ]));
    });
  }
  function renderNews() {
    var list = $('#newslist');
    clear(list);
    (SITE.news || []).forEach(function (item) {
      list.appendChild(el('li', null, [
        el('time', { datetime: item.date, text: item.date.replace(/-/g, '.') }),
        el('span', { 'class': 'tag', text: L(item.tag) }),
        el('div', null, [el('h3', { text: L(item.title) }), el('p', { text: L(item.body) })])
      ]));
    });
  }
  function renderSpec() {
    var list = $('#speclist');
    clear(list);
    (t('spec.rows') || []).forEach(function (row) {
      list.appendChild(el('div', null, [el('dt', { text: row[0] }), el('dd', { text: row[1] })]));
    });
  }

  /* Where to go next: the store page and the channel once they exist, and the other games. */
  function renderLinks() {
    $$('[data-play]').forEach(function (a) { a.hidden = !SITE.playUrl; if (SITE.playUrl) a.href = SITE.playUrl; });
    $('#hero-status').hidden = !!SITE.playUrl;
    var follow = $('#foot-follow');
    follow.hidden = !SITE.followUrl;
    if (SITE.followUrl) follow.href = SITE.followUrl;
    $('#foot-go').hidden = !SITE.playUrl && !SITE.followUrl;
    var list = $('#morelist');
    clear(list);
    (SITE.more || []).forEach(function (game) {
      list.appendChild(el('li', null, [
        el('a', { href: 'https://play.google.com/store/apps/details?id=' + game.id, text: L(game.name) }),
        el('p', { text: L(game.note) })
      ]));
    });
  }

  function renderAll() {
    applyStatic();
    paintSound();
    rig.state = '';
    paintReadout(Math.abs(rig.w) * RPM_PER_RAD);
    if (DATA) { renderStory(); renderMachines(); renderBosses(); }
    renderPlay();
    renderNews();
    renderSpec();
    renderLinks();
  }

  /* ---------- header ---------- */
  function bindHeader() {
    var top = $('#top');
    var onScroll = function () { top.classList.toggle('is-solid', window.scrollY > 24); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    var menu = $('#menu-btn'), nav = $('#nav');
    menu.addEventListener('click', function () {
      var open = !nav.classList.contains('is-open');
      nav.classList.toggle('is-open', open);
      menu.setAttribute('aria-expanded', String(open));
    });
    nav.addEventListener('click', function (e) {
      if (e.target.tagName === 'A') { nav.classList.remove('is-open'); menu.setAttribute('aria-expanded', 'false'); }
    });
    $$('[data-lang]').forEach(function (btn) {
      btn.addEventListener('click', function () { setLang(btn.getAttribute('data-lang')); });
    });
  }

  buildGauge();
  placeBackdrops();
  bindHeader();
  bindRotor();
  bindSound();
  renderAll();
  loadRotor();
})();
