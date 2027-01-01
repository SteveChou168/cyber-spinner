/* Cyber Spinner official site: the spinner that lights the workshop, the music, and the picture switches. */
(function () {
  'use strict';
  var CS = window.CS, doc = document, UP = CS.root + 'assets/';
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function $(id) { return doc.getElementById(id); }
  function all(sel, from) { return Array.prototype.slice.call((from || doc).querySelectorAll(sel)); }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function picture(name, done) { var im = new Image(); im.onload = function () { done(im); }; im.src = UP + name; return im; }

  /* ---------- sound: off until asked for, and nothing is fetched before that ---------- */
  var sound = { on: false, song: 0, el: null, ctx: null, buf: {}, rotor: null, gain: null };
  function paintSound() {
    $('sound').setAttribute('aria-pressed', String(sound.on));
    $('next').hidden = !sound.on;
  }
  function playSong() {
    sound.el.src = UP + 'audio/' + CS.songs[sound.song].file + '.m4a';
    resume();
  }
  function resume() {
    var p = sound.el.play();
    if (p) p.catch(function (err) { if (err.name !== 'AbortError') setSound(false); });
  }
  function nextSong() { sound.song = (sound.song + 1) % CS.songs.length; playSong(); }
  function fetchSound(name) {
    return fetch(UP + 'audio/' + name + '.m4a').then(function (r) { if (!r.ok) throw new Error(name); return r.arrayBuffer(); })
      .then(function (data) { return new Promise(function (ok, no) { sound.ctx.decodeAudioData(data, ok, no); }); })
      .then(function (buf) { sound.buf[name] = buf; }).catch(function () { /* the music plays without this one */ });
  }
  function startEffects() {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    sound.ctx = new Ctx();
    fetchSound('boom'); fetchSound('overclock');
    fetchSound('rotor').then(function () {
      if (!sound.buf.rotor) return;
      var src = sound.ctx.createBufferSource(), pass = sound.buf.rotor.duration / 2;
      src.buffer = sound.buf.rotor;
      src.loop = true; src.loopStart = pass / 2; src.loopEnd = pass * 1.5;
      sound.gain = sound.ctx.createGain();
      sound.gain.gain.value = 0;
      src.connect(sound.gain); sound.gain.connect(sound.ctx.destination);
      src.start(0, pass / 2);
      sound.rotor = src;
    });
  }
  function setSound(on) {
    sound.on = on;
    if (on) {
      if (!sound.el) { sound.el = new Audio(); sound.el.volume = 0.8; sound.el.addEventListener('ended', nextSong); }
      if (!sound.ctx) startEffects(); else sound.ctx.resume();
      if (sound.el.src) resume(); else playSong();
    } else {
      if (sound.el) sound.el.pause();
      if (sound.ctx) sound.ctx.suspend();
    }
    paintSound();
  }
  CS.hit = function (name, level, rate) {
    if (!sound.on || !sound.buf[name]) return;
    var src = sound.ctx.createBufferSource(), g = sound.ctx.createGain();
    src.buffer = sound.buf[name]; src.playbackRate.value = rate || 1; g.gain.value = level;
    src.connect(g); g.connect(sound.ctx.destination); src.start();
  };
  function rotorSound(rpm) {
    if (!sound.on || !sound.rotor) return;
    var k = clamp(rpm / MAX_RPM, 0, 1), now = sound.ctx.currentTime;
    sound.rotor.playbackRate.setTargetAtTime(0.55 + 1.05 * k, now, 0.06);
    sound.gain.gain.setTargetAtTime(rig.seen && rpm > 60 ? 0.1 + 0.55 * k : 0, now, 0.08);
  }
  $('sound').addEventListener('click', function () { setSound(!sound.on); });
  $('next').addEventListener('click', nextSong);
  doc.addEventListener('visibilitychange', function () {
    if (!sound.on) return;
    if (doc.hidden) { sound.el.pause(); if (sound.ctx) sound.ctx.suspend(); } else { resume(); if (sound.ctx) sound.ctx.resume(); }
  });

  /* ---------- the spinner ---------- */
  var RPM_PER_RAD = 200, MAX_W = 60, MAX_RPM = MAX_W * RPM_PER_RAD, REDLINE = 9000;
  /* The picture never turns faster than this, in rad/s: it repeats every 120 degrees, and much faster it would seem
     to stutter. Past here speed is told by the blur and the streaks. */
  var EYE_W = 19;
  /* Turning, in radians, after which the spinner takes its next form. */
  var GROW = [320, 1000];
  var rig = { a: 0, w: 0, dir: 1, turned: 0, form: 0, lit: 0, floor: 0, haul: 0, seen: true, running: false, last: 0, down: false, pa: 0, pt: 0, due: 0, text: '', over: false, px: 0 };
  var box = $('rig'), rotor = $('rotor'), panel = $('panel'), lit = $('hall-lit');
  var forms = [null, null, null], layers = null, arcs = [];

  function buildDial() {
    var svg = $('dial'), NS = 'http://www.w3.org/2000/svg', R = 196;
    function add(tag, attrs) {
      var n = doc.createElementNS(NS, tag);
      Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
      svg.appendChild(n); return n;
    }
    add('circle', { 'class': 'dial__rail', cx: 200, cy: 200, r: R });
    /* The speed climbs both sides at once, from the bottom to the top; the last quarter is past the red line. */
    for (var i = 0; i < 72; i++) {
      var deg = i * 5, up = Math.abs(((deg + 270) % 360) - 180) / 180, a = deg * Math.PI / 180, long = i % 6 === 0;
      add('line', { 'class': 'dial__tick' + (1 - up > REDLINE / MAX_RPM ? ' dial__tick--red' : ''), x1: 200 + 190 * Math.cos(a), y1: 200 + 190 * Math.sin(a), x2: 200 + (long ? 179 : 184) * Math.cos(a), y2: 200 + (long ? 179 : 184) * Math.sin(a) });
    }
    [0, 1].forEach(function (way) {
      arcs.push(add('path', { 'class': 'dial__fill', d: 'M200 ' + (200 + R) + ' A' + R + ' ' + R + ' 0 0 ' + way + ' 200 ' + (200 - R), pathLength: 100, 'stroke-dasharray': '100 200', 'stroke-dashoffset': 100 }));
    });
  }

  function blank(px) { var c = doc.createElement('canvas'); c.width = c.height = px; return c; }
  /* The picture averaged over an arc: every pass lays a turned copy of the last over it, which doubles the arc. */
  function smear(im, px, arc) {
    var out = blank(px), g = out.getContext('2d'), h = px / 2, passes = 5, step = arc / 32;
    g.translate(h, h); g.rotate(-arc / 2); g.drawImage(im, -h, -h, px, px);
    for (var i = 0; arc && i < passes; i++) {
      var next = blank(px), n = next.getContext('2d');
      n.globalAlpha = 0.5; n.globalCompositeOperation = 'lighter';
      n.drawImage(out, 0, 0);
      n.translate(h, h); n.rotate(step * Math.pow(2, i)); n.drawImage(out, -h, -h);
      out = next;
    }
    return out;
  }
  /* Light dragged off the three tips and the three gold rings. */
  function streaks(px, colour, core) {
    var out = blank(px), g = out.getContext('2d'), h = px / 2;
    if (!g.createConicGradient) return out;
    g.translate(h, h); g.globalCompositeOperation = 'lighter';
    [[0.418, 1.75, 0.008], [0.34, 1.15, 0.005]].forEach(function (ring) {
      for (var n = 0; n < 3; n++) {
        g.save(); g.rotate(-Math.PI / 2 + n * 2 * Math.PI / 3 - ring[1]);
        [[6, 0.09, colour], [3, 0.22, colour], [1, 1, core]].forEach(function (pass) {
          /* One arc, brightening and thickening towards its head; a stack of ever shorter ones would show its joints. */
          var fade = g.createConicGradient(0, 0, 0), span = ring[1] / (2 * Math.PI);
          for (var i = 0; i <= 8; i++) fade.addColorStop(span * i / 8, 'rgba(' + pass[2] + ',' + (pass[1] * Math.pow(i / 8, 1.6)).toFixed(3) + ')');
          fade.addColorStop(Math.min(span + 0.001, 1), 'rgba(' + pass[2] + ',0)');
          var mid = ring[0] * px, half = ring[2] * px * pass[0] / 2;
          g.fillStyle = fade;
          g.beginPath(); g.arc(0, 0, mid + half, 0, ring[1]); g.arc(0, 0, mid - half, ring[1], 0, true); g.fill();
        });
        g.restore();
      }
    });
    return out;
  }
  function buildForm(n, done) {
    if (forms[n]) { if (done) done(); return; }
    var px = rig.px, got = {};
    function ready() {
      if (!got.base || !got.spin || forms[n]) return;
      var disc = blank(px); disc.getContext('2d').drawImage(got.spin, 0, 0, px, px);
      forms[n] = { disc: disc, soft: smear(got.base, px, 0.42), crisp: smear(got.base, px, 0), cool: streaks(px, '28,200,238', '214,250,255'), hot: streaks(px, '255,106,34', '255,232,170') };
      if (done) done();
    }
    picture('gear/mk' + (n + 1) + (px > 600 ? '' : '_m') + '.webp', function (im) { got.base = im; ready(); });
    picture('gear/mk' + (n + 1) + '_spin.webp', function (im) { got.spin = im; ready(); });
  }
  function wear(n) {
    layers = forms[n]; rig.form = n;
    rotor.textContent = '';
    ['disc', 'soft', 'crisp', 'cool', 'hot'].forEach(function (k) { rotor.appendChild(layers[k]); });
    $('mark').textContent = 'Mk ' + 'III'.slice(0, n + 1);
    draw();
  }
  function grow() {
    var n = rig.form + 1;
    if (n > 2 || rig.turned < GROW[n - 1] || !forms[n]) return;
    wear(n);
    $('flash').classList.remove('is-on'); void $('flash').offsetWidth; $('flash').classList.add('is-on');
    CS.hit('boom', 0.5);
    burst(14);
    if (n < 2) buildForm(n + 1);
  }

  function draw() {
    var w = Math.abs(rig.w), rpm = w * RPM_PER_RAD;
    if (layers) {
      if (w > 0.05) rig.dir = rig.w < 0 ? -1 : 1;
      rotor.style.transform = 'rotate(' + (rig.a % (2 * Math.PI)).toFixed(4) + 'rad)';
      var flip = rig.dir < 0 ? 'scaleX(-1)' : 'none';
      layers.cool.style.transform = layers.hot.style.transform = flip;
      var fast = clamp((w - 5) / 22, 0, 1), light = clamp((w - 7) / 18, 0, 1), over = clamp((rpm - REDLINE + 700) / 900, 0, 1);
      layers.disc.style.opacity = fast.toFixed(3);
      layers.soft.style.opacity = (clamp((w - 2) / 8, 0, 1) * (1 - 0.45 * fast)).toFixed(3);
      layers.crisp.style.opacity = (1 - 0.86 * clamp((w - 3) / 15, 0, 1)).toFixed(3);
      layers.cool.style.opacity = (light * (1 - over)).toFixed(3);
      layers.hot.style.opacity = (light * over).toFixed(3);
    }
    var k = 100 - 100 * clamp(rpm / MAX_RPM, 0, 1);
    arcs.forEach(function (p) { p.setAttribute('stroke-dashoffset', k.toFixed(2)); });
    var text = String(Math.round(rpm / 10) * 10);
    if (text !== rig.text) $('rpm-n').textContent = rig.text = text;
    if ((rpm > REDLINE) !== rig.over) {
      rig.over = rpm > REDLINE;
      box.classList.toggle('is-over', rig.over); panel.classList.toggle('is-over', rig.over);
      if (rig.over) { CS.hit('overclock', 0.35); burst(10); }
    }
  }
  /* The angle the picture gains: true at a gentle spin, easing towards EYE_W above it. */
  function eye(w) {
    var s = Math.abs(w), half = EYE_W / 2;
    if (s > half) s = half + half * (1 - Math.exp(-(s - half) / half));
    return w < 0 ? -s : s;
  }

  /* ---------- loot ---------- */
  var KINDS = ['bolt', 'battery', 'gear', 'gem', 'bolt', 'gem', 'chest', 'crown'];
  var loot = [], art = {}, field = $('loot'), pen = field.getContext('2d'), scale = 1, mid = { x: 0, y: 0, r: 0 };
  function measure() {
    var hero = $('hero').getBoundingClientRect(), b = box.getBoundingClientRect();
    scale = Math.min(window.devicePixelRatio || 1, 1.5);
    field.width = Math.round(hero.width * scale); field.height = Math.round(hero.height * scale);
    mid = { x: b.left - hero.left + b.width / 2, y: b.top - hero.top + b.height / 2, r: b.width / 2, w: hero.width, h: hero.height };
  }
  /* Everything starts outside the dial, so nothing ever lies across it. */
  function toss() {
    if (loot.length > 46) return;
    var a = Math.random() * Math.PI * 2, size = clamp(mid.w * 0.045, 34, 58) * (0.8 + Math.random() * 0.5), v = 240 + Math.random() * 300;
    loot.push({ k: KINDS[Math.floor(Math.random() * KINDS.length)], x: mid.x + Math.cos(a) * (mid.r + size * 0.6), y: mid.y + Math.sin(a) * (mid.r + size * 0.6), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, t: 0, r: Math.random() * 6, s: (Math.random() - 0.5) * 7, size: size });
    rig.haul++;
    $('haul-n').textContent = rig.haul;
  }
  function burst(n) { if (!still) while (n--) toss(); }
  function drawLoot(dt) {
    pen.clearRect(0, 0, field.width, field.height);
    for (var i = loot.length - 1; i >= 0; i--) {
      var o = loot[i], im = art[o.k];
      o.t += dt; o.vy += 420 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.r += o.s * dt;
      if (o.t > 1.9 || o.y > mid.h + 60) { loot.splice(i, 1); continue; }
      if (!im) continue;
      var h = o.size * im.height / im.width, c = Math.cos(o.r) * scale, s = Math.sin(o.r) * scale;
      pen.globalAlpha = clamp(o.t * 8, 0, 1) * clamp((1.9 - o.t) * 2.4, 0, 1);
      pen.setTransform(c, s, -s, c, o.x * scale, o.y * scale);
      pen.drawImage(im, -o.size / 2, -h / 2, o.size, h);
    }
    pen.setTransform(1, 0, 0, 1, 0, 0);
  }

  function tick(now) {
    var dt = Math.min((now - rig.last) / 1000 || 0.016, 0.05);
    rig.last = now;
    if (rig.down && now - rig.pt > 90) rig.w *= Math.exp(-5 * dt);
    rig.w *= Math.exp(-(Math.abs(rig.w) > 45 ? 0.34 : 0.2) * dt);
    if (Math.abs(rig.w) < 0.25) rig.w *= Math.exp(-3 * dt);
    rig.a += eye(rig.w) * dt;
    var w = Math.abs(rig.w), rpm = w * RPM_PER_RAD;
    rig.turned += w * dt;
    if (!still && rpm > 1800) {
      rig.due += dt * (1 + 9 * rpm / MAX_RPM);
      while (rig.due > 1) { rig.due--; toss(); }
    }
    grow();
    /* The workshop lights up with the speed, and stays half lit once it has been woken. */
    var want = Math.max(rig.floor, clamp(rpm / 7000, 0, 1));
    rig.lit += (want - rig.lit) * (1 - Math.exp(-3.2 * dt));
    if (rig.lit > 0.85 && !rig.floor) rig.floor = 0.5;
    lit.style.opacity = rig.lit.toFixed(3);
    draw(); drawLoot(dt); rotorSound(rpm);
    if (rig.seen && (w > 0.02 || rig.down || loot.length || Math.abs(want - rig.lit) > 0.004)) requestAnimationFrame(tick);
    else { rig.running = false; rotorSound(0); }
  }
  function wake() {
    if (rig.running) return;
    rig.running = true; rig.last = performance.now(); requestAnimationFrame(tick);
  }
  function first() {
    if (!box.classList.contains('is-still')) return;
    box.classList.remove('is-still');
    $('call').hidden = true; $('rpm').hidden = false;
    KINDS.forEach(function (k) { if (!art[k]) art[k] = picture('loot/' + k + '.webp', function () {}); });
    lit.src = lit.currentSrc || lit.src;
    buildForm(1);
  }
  function push(dw) { first(); rig.w = clamp(rig.w + dw, -MAX_W, MAX_W); wake(); }

  function angle(e) { var b = box.getBoundingClientRect(); return Math.atan2(e.clientY - b.top - b.height / 2, e.clientX - b.left - b.width / 2); }
  box.addEventListener('pointerdown', function (e) {
    if (e.button) return;
    first();
    rig.down = true; rig.pa = angle(e); rig.pt = performance.now(); rig.gave = 0; rig.t0 = rig.pt;
    try { box.setPointerCapture(e.pointerId); } catch (err) { /* a made-up pointer */ }
    wake();
  });
  box.addEventListener('pointermove', function (e) {
    if (!rig.down) return;
    var a = angle(e), da = a - rig.pa, now = performance.now(), dt = Math.max((now - rig.pt) / 1000, 0.004);
    if (da > Math.PI) da -= 2 * Math.PI; else if (da < -Math.PI) da += 2 * Math.PI;
    rig.pa = a; rig.pt = now;
    if (Math.abs(da) > 1.2) return;   /* straight across the middle */
    rig.gave += Math.abs(da);
    var v = clamp(da / dt, -30, 30);
    if (v * rig.w < 0) rig.w += da * 9;                       /* against the turn: a brake */
    else if (Math.abs(v) > 2.5) rig.w += da * 5.2;            /* with it: every swipe adds */
    rig.w = clamp(rig.w, -MAX_W, MAX_W);
  });
  function up(e) {
    if (!rig.down) return;
    rig.down = false;
    /* A tap is a flick too. */
    if (e.type === 'pointerup' && rig.gave < 0.12 && performance.now() - rig.t0 < 260) push(rig.dir * 11);
  }
  box.addEventListener('pointerup', up);
  box.addEventListener('pointercancel', up);
  panel.addEventListener('click', function () { push(rig.dir * 12); });

  function size() {
    rig.px = Math.round(clamp(rotor.offsetWidth * Math.min(window.devicePixelRatio || 1, 2), 240, 900));
    measure();
  }
  buildDial();
  box.classList.add('is-still');
  size();
  buildForm(0, function () { wear(0); });
  window.addEventListener('resize', size);
  if (doc.fonts) doc.fonts.ready.then(measure);
  new IntersectionObserver(function (seen) {
    rig.seen = seen[0].isIntersecting;
    if (rig.seen && Math.abs(rig.w) > 0.02) wake();
  }).observe(box);
  CS.rig = rig;

  /* ---------- films ---------- */
  var film = $('trailer'), play = $('trailer-play'), hadSound = false;
  play.addEventListener('click', function () {
    film.controls = true; play.hidden = true;
    hadSound = sound.on; if (hadSound) setSound(false);
    film.play();
  });
  film.addEventListener('ended', function () {
    film.controls = false; play.hidden = false; film.load();
    if (hadSound) setSound(true);
  });
  var clips = new IntersectionObserver(function (seen) {
    seen.forEach(function (s) {
      if (!s.isIntersecting) { s.target.pause(); return; }
      var p = s.target.play(); if (p) p.catch(function () { s.target.controls = true; });
    });
  }, { threshold: 0.35 });
  all('[data-clip]').forEach(function (v) { if (still) v.controls = true; else clips.observe(v); });

  /* ---------- the night of the blackout ---------- */
  var story = $('story'), scenes = all('.scene'), marks = all('.story__ticks i'), at = -1;
  function turnPage() {
    var b = story.getBoundingClientRect(), way = b.height - window.innerHeight;
    var n = clamp(Math.floor(-b.top / way * scenes.length), 0, scenes.length - 1);
    if (n === at) return;
    at = n;
    scenes.forEach(function (s, i) { s.classList.toggle('is-on', i === n); });
    marks.forEach(function (m, i) { m.classList.toggle('is-on', i <= n); });
  }
  turnPage();
  window.addEventListener('scroll', turnPage, { passive: true });

  /* ---------- bosses ---------- */
  var foe = $('foe'), zone = 'rust';
  function press(group, chosen) { group.forEach(function (b) { b.setAttribute('aria-pressed', String(b === chosen)); }); }
  function showFoe() {
    var want = zone;
    picture('boss/' + zone + '.webp', function (im) {
      if (want !== zone) return;
      /* The first boss has a face and a name here; the others are for the game to show. */
      var name = zone === 'rust' ? CS.boss : CS.unknown;
      var pic = $('foe-art');
      foe.setAttribute('data-zone', zone);
      $('foe-bg').style.backgroundImage = 'url(' + UP + 'boss/' + zone + '_bg.webp)';
      pic.src = im.src; pic.alt = name;
      $('foe-zone').textContent = CS.zones[zone]; $('foe-title').textContent = name;
      pic.classList.remove('is-in'); void pic.offsetWidth; pic.classList.add('is-in');
    });
  }
  var zones = all('.zone');
  zones.forEach(function (b) { b.addEventListener('click', function () { zone = b.getAttribute('data-zone'); press(zones, b); showFoe(); }); });

  /* ---------- finishes ---------- */
  var finishes = all('.finish'), dress = $('dress');
  finishes.forEach(function (b) {
    b.addEventListener('click', function () {
      press(finishes, b);
      picture('gear/' + b.getAttribute('data-finish') + '.webp', function (im) {
        dress.src = im.src; dress.alt = b.textContent;
        dress.classList.remove('is-in'); void dress.offsetWidth; dress.classList.add('is-in');
      });
    });
  });

  /* ---------- menus close when the page is used ---------- */
  doc.addEventListener('click', function (e) {
    all('.drop[open]').forEach(function (d) { if (!d.contains(e.target) || e.target.closest('.drop__list a')) d.open = false; });
  });
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') all('.drop[open]').forEach(function (d) { d.open = false; }); });
})();
