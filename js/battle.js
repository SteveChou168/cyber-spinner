/* One round of Battle Tops against the first boss. Lengths are in a 1000 by 1000 square. */
(function () {
  'use strict';
  var CS = window.CS, T = CS.fight, doc = document, UP = CS.root + 'assets/';
  function $(id) { return doc.getElementById(id); }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  var canvas = $('bowl'), g = canvas.getContext('2d'), ring = $('ring');
  var WALL = 440, GAP = 0.42;            /* the rim's inner edge; half the width of each way out, in radians */
  var AIM = 0.9, GUARD = 0.9, FULL = 0.95, STUN = 2.6;
  var art = {}, wanted = { bowl: 'battle/bowl.webp', rim: 'battle/rim.webp', foe: 'battle/rust.webp', foeSpin: 'battle/rust_spin.webp', you: 'gear/mk1_m.webp', youSpin: 'gear/mk1_spin.webp' };
  var you, foe, mode = 'wait', time = 0, freeze = 0, shake = 0, sparks = [], rings = [], hand = null, seen = false, running = false, last = 0, cueText = '', after = 0;

  function top(x, y, r) { return { x: x, y: y, vx: 0, vy: 0, r: r, hp: 4, a: 0, state: 'roam', t: 1.3, size: 1, gone: 0, hurt: 0 }; }
  function reset() { you = top(330, 620, 84); foe = top(660, 380, 100); sparks = []; rings = []; hand = null; paintHp(); }
  function paintHp() {
    [['you-hp', you.hp], ['foe-hp', foe.hp]].forEach(function (p) {
      Array.prototype.forEach.call($(p[0]).children, function (cell, n) { cell.style.setProperty('--f', clamp(p[1] - n, 0, 1).toFixed(2)); });
    });
  }
  function cue(text) { if (text !== cueText) { cueText = text; $('cue').textContent = text; } }
  function shout(text) { var s = $('shout'); s.textContent = text; s.classList.remove('is-on'); void s.offsetWidth; s.classList.add('is-on'); }
  function spray(x, y, n, colour, speed) {
    for (var i = 0; i < n; i++) { var a = Math.random() * 6.283, v = speed * (0.3 + Math.random()); sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.25 + Math.random() * 0.35, c: colour }); }
  }
  function blow(x, y, power) {
    freeze = 0.05 + 0.05 * power; shake = 10 + 16 * power;
    spray(x, y, Math.round(14 + 26 * power), '255,214,120', 700); spray(x, y, 12, '140,240,255', 600);
    rings.push({ x: x, y: y, t: 0 });
    CS.hit('boom', 0.25 + 0.5 * power, 1.25 - 0.3 * power);
  }

  function launch(dx, dy) {
    if (mode !== 'fight' || you.dash > 0.12) return;
    var len = Math.hypot(dx, dy); if (!len) return;
    dx /= len; dy /= len;
    /* Near enough at the boss is at the boss. */
    var bx = foe.x - you.x, by = foe.y - you.y, bl = Math.hypot(bx, by);
    if ((dx * bx + dy * by) / bl > 0.84) { dx = bx / bl; dy = by / bl; }
    var charge = hand ? clamp((hand.t - 0.2) / (FULL - 0.2), 0, 1) : 0;
    var v = 1050 + 650 * charge;
    you.vx = dx * v; you.vy = dy * v; you.dash = 0.5; you.power = charge;
    hand = null;
  }
  function hold(x, y) { if (mode === 'fight') hand = { t: 0, trail: [[performance.now(), x, y]] }; }

  function finish(won) {
    mode = 'over'; after = 1.15; hand = null;
    ring.classList.remove('is-live');
    cue(''); shout(won ? T.out : T.hurt);
    CS.hit('boom', 0.9, 0.8);
  }
  function card() {
    var won = foe.hp <= 0 || foe.gone;
    mode = 'wait';
    $('card-t').textContent = won ? T.win : T.lose; $('card-p').textContent = won ? T.winSub : T.loseSub;
    $('card-t').hidden = $('card-p').hidden = false;
    $('fight').textContent = T.again; $('card').hidden = false;
  }
  function begin() {
    reset(); mode = 'fight'; $('card').hidden = true; ring.classList.add('is-live');
    foe.t = 1.6; cue(T.idle); wake();
    canvas.focus({ preventScroll: true });
    var b = $('arena').getBoundingClientRect();
    if (b.top < 60 || b.bottom > window.innerHeight) window.scrollBy({ top: b.height < window.innerHeight - 60 ? b.top - 60 - (window.innerHeight - 60 - b.height) / 2 : b.top - 64, behavior: 'smooth' });
  }

  function slide(o, dt, drag) {
    o.x += o.vx * dt; o.y += o.vy * dt;
    var k = Math.exp(-drag * dt); o.vx *= k; o.vy *= k;
    /* The bowl leans everything back to its middle. */
    o.vx += (500 - o.x) * 1.1 * dt; o.vy += (500 - o.y) * 1.1 * dt;
  }
  function wayOut(x) { return x < 500 ? Math.PI : 0; }
  function wall(o, isFoe) {
    var dx = o.x - 500, dy = o.y - 500, d = Math.hypot(dx, dy), lim = WALL - o.r;
    if (d <= lim) return;
    var nx = dx / d, ny = dy / d, out = o.vx * nx + o.vy * ny;
    if (isFoe && o.state === 'fly' && o.loose && out > 420 && Math.abs(Math.atan2(dy, Math.abs(dx))) < GAP) { o.gone = 0.001; finish(true); return; }
    o.x = 500 + nx * lim; o.y = 500 + ny * lim;
    if (out > 0) { o.vx -= 1.55 * out * nx; o.vy -= 1.55 * out * ny; }
    if (out > 500) { spray(500 + nx * WALL, 500 + ny * WALL, 12, '255,190,90', 500); shake = Math.max(shake, 7); if (isFoe && o.state === 'fly') { o.hp -= 0.4; paintHp(); } }
  }
  function foeMind(dt) {
    foe.t -= dt;
    var dx = you.x - foe.x, dy = you.y - foe.y, d = Math.hypot(dx, dy) || 1;
    if (foe.state === 'roam') {
      /* Circles the player at arm's length. */
      var pull = (d - 430) * 1.6;
      foe.vx += (dx / d * pull - dy / d * 420) * dt; foe.vy += (dy / d * pull + dx / d * 420) * dt;
      if (foe.t <= 0) { foe.state = 'aim'; foe.t = AIM; cue(T.incoming); }
    } else if (foe.state === 'aim') {
      foe.vx *= Math.exp(-7 * dt); foe.vy *= Math.exp(-7 * dt);
      foe.dx = dx / d; foe.dy = dy / d;
      if (foe.t <= 0) { foe.state = 'ram'; foe.t = 0.62; foe.vx = foe.dx * 1350; foe.vy = foe.dy * 1350; }
    } else if (foe.state === 'ram') {
      if (foe.t <= 0) { foe.state = 'roam'; foe.t = 1.1 + Math.random() * 0.8; cue(T.idle); }
    } else if (foe.state === 'stun' || foe.state === 'fly') {
      if (foe.state === 'fly' && Math.hypot(foe.vx, foe.vy) < 330) foe.state = 'stun';
      if (foe.t <= 0) { foe.state = 'roam'; foe.t = 1.2; cue(T.idle); }
    }
  }
  function meet() {
    var dx = foe.x - you.x, dy = foe.y - you.y, d = Math.hypot(dx, dy) || 1, gap = d - you.r - foe.r;
    if (gap > 0) return;
    var nx = dx / d, ny = dy / d, mx = you.x + nx * you.r, my = you.y + ny * you.r;
    foe.x -= nx * gap / 2; foe.y -= ny * gap / 2; you.x += nx * gap / 2; you.y += ny * gap / 2;
    if (foe.state === 'ram') {
      if (hand && hand.t > 0.09 && hand.t <= GUARD) {   /* a hand passing in a swipe is no guard */
        foe.vx = nx * 950; foe.vy = ny * 950; foe.state = 'stun'; foe.t = STUN; foe.hp -= 0.5;
        you.vx = -nx * 160; you.vy = -ny * 160; hand = null;
        shout(T.counter); cue(T.open); blow(mx, my, 0.6);
      } else {
        you.hp -= hand ? 0.5 : 1; you.hurt = 0.35; hand = null;
        you.vx = -nx * 820; you.vy = -ny * 820; foe.vx = nx * 260; foe.vy = ny * 260; foe.state = 'roam'; foe.t = 1.5;
        shout(T.hurt); cue(T.idle); blow(mx, my, 0.5);
        if (you.hp <= 0) { you.gone = 0.001; you.vx *= 1.6; you.vy *= 1.6; finish(false); }
      }
      paintHp(); return;
    }
    if (you.dash > 0) {
      var p = you.power || 0, open = foe.state === 'stun' || foe.state === 'fly', v = open ? 1150 + 650 * p : 420 + 380 * p, hx = nx, hy = ny;
      if (open) {
        /* A blow that is roughly towards a way out goes all the way, if it is a heavy one or the boss is worn down. */
        var a = wayOut(foe.x + nx * 200), gx = 500 + Math.cos(a) * WALL - foe.x, gy = 500 - foe.y, gl = Math.hypot(gx, gy);
        if ((gx * nx + gy * ny) / gl > 0.45 - 0.5 * p) { hx = gx / gl; hy = gy / gl; }
        foe.loose = p > 0.6 || foe.hp <= 2.3; foe.state = 'fly'; foe.t = 0.8;
      }
      foe.vx = hx * v; foe.vy = hy * v; foe.hp -= open ? 0.8 + 0.5 * p : 0.08 + 0.22 * p;
      you.vx = -nx * 260; you.vy = -ny * 260; you.dash = 0;
      if (p > 0.95) shout(T.heavy);
      blow(mx, my, open ? 0.7 + 0.3 * p : 0.25 + 0.5 * p); paintHp();
      if (foe.hp <= 0) { foe.gone = 0.001; foe.vx *= 1.5; foe.vy *= 1.5; finish(true); }
      return;
    }
    foe.vx += nx * 120; foe.vy += ny * 120; you.vx -= nx * 120; you.vy -= ny * 120;
  }

  function step(dt) {
    if (mode === 'wait') {
      /* Before the round the two circle each other. */
      var a = time * 0.5;
      if (!you.gone && !foe.gone) { you.x = 500 - Math.cos(a) * 225; you.y = 500 - Math.sin(a) * 225; foe.x = 500 + Math.cos(a) * 225; foe.y = 500 + Math.sin(a) * 225; }
      return;
    }
    [you, foe].forEach(function (o) {
      if (o.gone) { o.gone += dt; o.x += o.vx * dt; o.y += o.vy * dt; o.size = Math.max(0, 1 - o.gone * 1.1); }
      o.hurt = Math.max(0, o.hurt - dt);
    });
    if (mode === 'over') { after -= dt; if (after <= 0) card(); return; }
    you.dash = Math.max(0, (you.dash || 0) - dt);
    if (hand) {
      hand.t += dt;
      if (foe.state !== 'aim' && foe.state !== 'ram') cue(foe.state === 'roam' || hand.t >= FULL ? (hand.t >= FULL ? T.full : T.charging) : T.open);
    } else if (foe.state === 'roam') cue(T.idle);
    foeMind(dt);
    slide(you, dt, you.dash > 0 ? 1.1 : 2.6);
    slide(foe, dt, foe.state === 'ram' ? 0.2 : foe.state === 'fly' ? 0.9 : 2.2);
    meet();
    if (!you.gone) wall(you, false);
    if (!foe.gone) wall(foe, true);
  }

  function disc(o, base, spin, colour) {
    if (o.size <= 0) return;
    var r = o.r * o.size;
    g.save(); g.translate(o.x, o.y);
    g.globalAlpha = o.size;
    var s = g.createRadialGradient(0, r * 0.25, r * 0.5, 0, r * 0.25, r * 1.35);
    s.addColorStop(0, 'rgba(0,0,0,.75)'); s.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = s; g.beginPath(); g.arc(0, r * 0.25, r * 1.35, 0, 7); g.fill();
    if (spin) g.drawImage(spin, -r * 1.12, -r * 1.12, r * 2.24, r * 2.24);
    if (base) { g.rotate(o.a); g.globalAlpha = o.size * (o === foe && foe.state === 'stun' ? 0.85 : 0.5); g.drawImage(base, -r * 1.12, -r * 1.12, r * 2.24, r * 2.24); g.rotate(-o.a); }
    g.globalAlpha = o.size; g.lineWidth = 7; g.strokeStyle = o.hurt ? '#fff' : colour;
    g.beginPath(); g.arc(0, 0, r * 1.04, 0, 7); g.stroke();
    g.restore();
  }
  function loop(x, y, r, width, colour, part) { g.lineWidth = width; g.strokeStyle = colour; g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (part == null ? 1 : part)); g.stroke(); }
  function paint() {
    g.setTransform(canvas.width / 1000, 0, 0, canvas.width / 1000, 0, 0);
    g.clearRect(0, 0, 1000, 1000);
    g.save();
    if (shake > 0.4) g.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    if (art.bowl) g.drawImage(art.bowl, 38, 38, 924, 924);
    var open = mode === 'fight' && (foe.state === 'stun' || foe.state === 'fly');
    if (open) {
      /* The way out: a gold beam from the boss to the nearer gap. */
      var a = wayOut(foe.x), ex = 500 + Math.cos(a) * 455, grad = g.createLinearGradient(foe.x, foe.y, ex, 500);
      grad.addColorStop(0, 'rgba(255,196,60,0)'); grad.addColorStop(1, 'rgba(255,196,60,.55)');
      g.fillStyle = grad; g.beginPath(); g.moveTo(foe.x, foe.y - 30); g.lineTo(ex, 500 - 150); g.lineTo(ex, 500 + 150); g.lineTo(foe.x, foe.y + 30); g.fill();
      g.strokeStyle = '#ffd25a'; g.lineWidth = 12; g.lineJoin = 'miter';
      for (var c = 0; c < 2; c++) { var q = 390 - c * 44 + Math.sin(time * 9) * 8, dir = Math.cos(a); g.beginPath(); g.moveTo(500 + dir * (q - 22), 466); g.lineTo(500 + dir * q, 500); g.lineTo(500 + dir * (q - 22), 534); g.stroke(); }
    }
    if (mode === 'fight' && foe.state === 'aim') {
      g.strokeStyle = 'rgba(255,74,58,' + (0.35 + 0.4 * (1 - foe.t / AIM)).toFixed(2) + ')'; g.lineWidth = 2 * foe.r * (1 - 0.65 * foe.t / AIM); g.lineCap = 'round';
      g.beginPath(); g.moveTo(foe.x, foe.y); g.lineTo(you.x, you.y); g.stroke(); g.lineCap = 'butt';
    }
    disc(foe, art.foe, art.foeSpin, open ? '#ffd25a' : '#ff5546');
    disc(you, art.you, art.youSpin, '#3fe2ff');
    if (mode === 'fight') {
      if (foe.state === 'aim' || foe.state === 'ram') { var k = foe.state === 'aim' ? 1 + 1.3 * foe.t / AIM : 1; loop(you.x, you.y, you.r * 1.2 * k, 6, '#ff6a58'); }
      if (foe.state === 'stun') loop(foe.x, foe.y, foe.r * 1.25, 10, '#ffd25a', clamp(foe.t / STUN, 0, 1));
      if (hand) { var h = clamp((hand.t - 0.2) / (FULL - 0.2), 0, 1); if (hand.t <= GUARD) loop(you.x, you.y, you.r * 1.3, 5, 'rgba(190,250,255,.9)'); loop(you.x, you.y, you.r * 1.48, 14, h >= 1 ? '#fff' : '#28c8ff', h); }
    }
    rings.forEach(function (o) { g.globalAlpha = 1 - o.t / 0.4; loop(o.x, o.y, 60 + o.t * 700, 10 * (1 - o.t / 0.4), '#ffe6a0'); });
    g.globalAlpha = 1; g.lineWidth = 5;
    sparks.forEach(function (o) { g.strokeStyle = 'rgba(' + o.c + ',' + (1 - o.t / o.life).toFixed(2) + ')'; g.beginPath(); g.moveTo(o.x, o.y); g.lineTo(o.x - o.vx * 0.045, o.y - o.vy * 0.045); g.stroke(); });
    if (art.rim) g.drawImage(art.rim, 0, 0, 1000, 1000);
    g.restore();
  }
  function tick(now) {
    if (!seen || doc.hidden) { running = false; return; }
    var dt = Math.min((now - last) / 1000, 0.034); last = now; time += dt;
    shake *= Math.exp(-11 * dt);
    sparks = sparks.filter(function (o) { o.t += dt; o.x += o.vx * dt; o.y += o.vy * dt; return o.t < o.life; });
    rings = rings.filter(function (o) { o.t += dt; return o.t < 0.4; });
    if (freeze > 0) freeze -= dt; else step(dt);
    you.a += (hand ? 24 : 17) * dt; foe.a -= (foe.state === 'stun' ? 4 : 16) * dt;
    paint();
    requestAnimationFrame(tick);
  }
  function wake() { if (running || !seen) return; running = true; last = performance.now(); requestAnimationFrame(tick); }

  function spot(e) { var b = canvas.getBoundingClientRect(), k = 1000 / b.width; return [(e.clientX - b.left) * k, (e.clientY - b.top) * k]; }
  canvas.addEventListener('pointerdown', function (e) {
    if (mode !== 'fight' || e.button) return;
    e.preventDefault(); canvas.focus({ preventScroll: true });
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* a made-up pointer */ }
    var p = spot(e); hold(p[0], p[1]);
  });
  function swept(e) {
    var p = spot(e), now = performance.now();
    hand.trail.push([now, p[0], p[1]]);
    while (hand.trail.length > 2 && now - hand.trail[0][0] > 170) hand.trail.shift();
    return [p[0] - hand.trail[0][1], p[1] - hand.trail[0][2]];
  }
  canvas.addEventListener('pointermove', function (e) { if (!hand || hand.key) return; var d = swept(e); if (Math.hypot(d[0], d[1]) > 130) launch(d[0], d[1]); });
  canvas.addEventListener('pointerup', function (e) { if (!hand) return; var d = swept(e); if (Math.hypot(d[0], d[1]) > 36) launch(d[0], d[1]); hand = null; });
  canvas.addEventListener('pointercancel', function () { hand = null; });
  canvas.addEventListener('keydown', function (e) {
    var way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (mode !== 'fight' || (!way && e.key !== ' ')) return;
    e.preventDefault();
    if (way) launch(way[0], way[1]); else if (!hand) { hold(you.x, you.y); hand.key = true; }
  });
  canvas.addEventListener('keyup', function (e) { if (e.key === ' ' && hand && hand.key) hand = null; });
  $('fight').addEventListener('click', begin);

  reset();
  function size() { var px = Math.round(Math.min(canvas.clientWidth * Math.min(window.devicePixelRatio || 1, 2), 1000)) || 1000; if (px !== canvas.width) { canvas.width = canvas.height = px; paint(); } }
  size(); window.addEventListener('resize', size);
  new IntersectionObserver(function (s) {
    seen = s[0].isIntersecting;
    if (!seen) return;
    Object.keys(wanted).forEach(function (k) { var im = new Image(); im.onload = function () { art[k] = im; paint(); }; im.src = UP + wanted[k]; });
    wanted = {};
    wake();
  }, { rootMargin: '200px' }).observe(ring);
  doc.addEventListener('visibilitychange', wake);
  CS.battle = { get you() { return you; }, get foe() { return foe; }, get mode() { return mode; }, get hand() { return hand; } };
})();
