(function () {
  'use strict';
  /* Reduce Motion softens the motion here instead of switching it off. These rooms are made of motion. */
  var RM = false;
  var CALM = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var SP = CALM ? 0.5 : 1;

  /* ---------- shared audio ---------- */
  function ac() {
    if (window.__rfSound === false) return null;
    var c = window.__rfCtx;
    if (!c) {
      try { var A = window.AudioContext || window.webkitAudioContext; if (A) { c = new A(); window.__rfCtx = c; } } catch (e) {}
    }
    if (c && c.state === 'suspended') { try { c.resume(); } catch (e) {} }
    return c || null;
  }
  function forceAc() {
    var c = window.__rfCtx;
    if (!c) { try { var A = window.AudioContext || window.webkitAudioContext; if (A) { c = new A(); window.__rfCtx = c; } } catch (e) {} }
    if (c && c.state === 'suspended') { try { c.resume(); } catch (e) {} }
    return c || null;
  }
  var bufs = {};
  function noiseBuf(c, kind, secs) {
    var key = kind + c.sampleRate;
    if (bufs[key]) return bufs[key];
    var n = Math.floor(c.sampleRate * secs), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), last = 0;
    for (var i = 0; i < n; i++) {
      var w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    bufs[key] = b;
    return b;
  }
  function burst(c, t, dur, vol, freq, type, q, dest) {
    var s = c.createBufferSource(); s.buffer = noiseBuf(c, 'white', 1);
    var f = c.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1;
    var g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || c.destination);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  function tone(c, t, f0, f1, dur, vol, type, dest) {
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.03, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || c.destination); o.start(t); o.stop(t + dur + 0.03);
  }
  function buzz() { try { if (navigator.vibrate) navigator.vibrate(10); } catch (e) {} }

  var BLOB = 'M43 77 C25 53 48 31 73 40 C90 18 121 13 133 42 C148 55 156 78 135 94 C114 111 93 94 77 103 C51 114 28 94 43 77Z';

  /* ================= LET IT GO: paper ================= */
  function Paper(root) {
    var cv = root.querySelector('canvas'), ctx = cv.getContext('2d');
    var input = root.querySelector('input'), msg = root.querySelector('[data-msg]');
    var btnGo = root.querySelector('[data-act="release"]'), btnNew = root.querySelector('[data-act="new"]'), after = root.querySelector('[data-after]');
    var LW = 520, LH = 380, S = 2, W = 360, H = 250;
    var tex = document.createElement('canvas'); tex.width = W * S; tex.height = H * S;
    var tctx = tex.getContext('2d');
    var grain = null, pieces = [], drag = null, running = false, released = false, torn = false;

    function mat(a, b, c, d, e, f) { return [a, b, c, d, e, f]; }
    function mul(m, n) { return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]; }
    function inv(m) { var det = m[0] * m[3] - m[1] * m[2]; return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det]; }
    function ap(m, p) { return { x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] }; }
    function apv(m, v) { return { x: m[0] * v.x + m[2] * v.y, y: m[1] * v.x + m[3] * v.y }; }
    function rotAbout(m, px, py, th, tx, ty) {
      var c = Math.cos(th), s = Math.sin(th);
      var M = mul(mat(1, 0, 0, 1, px + tx, py + ty), mul(mat(c, s, -s, c, 0, 0), mat(1, 0, 0, 1, -px, -py)));
      return mul(M, m);
    }
    function area(p) { var a = 0; for (var i = 0; i < p.length; i++) { var q = p[(i + 1) % p.length]; a += p[i].x * q.y - q.x * p[i].y; } return Math.abs(a / 2); }
    function cent(p) { var x = 0, y = 0; p.forEach(function (q) { x += q.x; y += q.y; }); return { x: x / p.length, y: y / p.length }; }
    function inside(p, pt) {
      var c = false;
      for (var i = 0, j = p.length - 1; i < p.length; j = i++) {
        if (((p[i].y > pt.y) !== (p[j].y > pt.y)) && (pt.x < (p[j].x - p[i].x) * (pt.y - p[i].y) / (p[j].y - p[i].y) + p[i].x)) c = !c;
      }
      return c;
    }

    function makeGrain() {
      grain = document.createElement('canvas'); grain.width = W * S; grain.height = H * S;
      var g = grain.getContext('2d'), id = g.createImageData(grain.width, grain.height), d = id.data;
      for (var i = 0; i < d.length; i += 4) {
        var v = (Math.random() - 0.5) * 22;
        d[i] = 251 + v; d[i + 1] = 246 + v; d[i + 2] = 234 + v * 0.9; d[i + 3] = 255;
      }
      g.putImageData(id, 0, 0);
      g.scale(S, S);
      for (var k = 0; k < 90; k++) {
        var x = Math.random() * W, y = Math.random() * H, a = Math.random() * Math.PI, l = 6 + Math.random() * 18;
        g.strokeStyle = 'rgba(150,128,96,' + (0.05 + Math.random() * 0.08) + ')'; g.lineWidth = 0.5 + Math.random() * 0.6;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l / 2 + 2, y + Math.sin(a) * l / 2 - 2, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      }
      var rg = g.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, W * 0.75);
      rg.addColorStop(0, 'rgba(255,255,255,0)'); rg.addColorStop(1, 'rgba(160,130,90,0.10)');
      g.fillStyle = rg; g.fillRect(0, 0, W, H);
    }
    function drawTex() {
      if (!grain) makeGrain();
      tctx.setTransform(1, 0, 0, 1, 0, 0);
      tctx.drawImage(grain, 0, 0);
      tctx.setTransform(S, 0, 0, S, 0, 0);
      tctx.strokeStyle = 'rgba(127,181,245,0.55)'; tctx.lineWidth = 1;
      for (var y = 64; y < H - 12; y += 30) { tctx.beginPath(); tctx.moveTo(14, y + 0.5); tctx.lineTo(W - 14, y + 0.5); tctx.stroke(); }
      tctx.strokeStyle = 'rgba(229,117,152,0.6)'; tctx.beginPath(); tctx.moveTo(46.5, 10); tctx.lineTo(46.5, H - 10); tctx.stroke();
      var text = (input.value || '').trim();
      tctx.fillStyle = text ? '#292D43' : 'rgba(41,45,67,0.35)';
      tctx.font = '600 21px Gabarito, system-ui, sans-serif';
      var words = (text || 'Write your thought below.').split(/\s+/), line = '', ly = 58, lines = [];
      words.forEach(function (w) {
        var t = line ? line + ' ' + w : w;
        if (tctx.measureText(t).width > W - 80 && line) { lines.push(line); line = w; } else line = t;
      });
      if (line) lines.push(line);
      lines.slice(0, 6).forEach(function (l, i) { tctx.fillText(l, 58, ly + i * 30); });
    }

    function reset() {
      released = false; torn = false;
      var m = mul(mat(1, 0, 0, 1, (LW - W) / 2, (LH - H) / 2 - 6), mul(mat(1, 0, 0, 1, W / 2, H / 2), mul(mat(Math.cos(-0.025), Math.sin(-0.025), -Math.sin(-0.025), Math.cos(-0.025), 0, 0), mat(1, 0, 0, 1, -W / 2, -H / 2))));
      pieces = [{ poly: [{ x: 0, y: 0, t: false }, { x: W, y: 0, t: false }, { x: W, y: H, t: false }, { x: 0, y: H, t: false }], m: m, vx: 0, vy: 0, vr: 0, alpha: 1, life: 0 }];
      input.disabled = false; btnGo.hidden = true; btnNew.hidden = true; msg.textContent = ''; after.hidden = true;
      cv.setAttribute('aria-label', 'A sheet of paper with your thought on it. Press Enter to tear it.');
      drawTex(); draw();
    }

    function hs(k, s) { var x = Math.sin(k * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); }

    function clip(poly, P, n, keepPos) {
      var out = [], L = poly.length;
      function sd(p) { var v = (p.x - P.x) * n.x + (p.y - P.y) * n.y; return keepPos ? v : -v; }
      for (var i = 0; i < L; i++) {
        var A = poly[i], B = poly[(i + 1) % L], a = sd(A), b = sd(B);
        if (a >= 0) out.push({ x: A.x, y: A.y, t: A.t });
        if ((a >= 0) !== (b >= 0)) {
          var r = a / (a - b);
          out.push({ x: A.x + (B.x - A.x) * r, y: A.y + (B.y - A.y) * r, t: a >= 0 ? 'cut' : A.t });
        }
      }
      return out;
    }
    function jag(poly, P, d, n, seed, step, amp) {
      var out = [];
      for (var i = 0; i < poly.length; i++) {
        var U = poly[i], V = poly[(i + 1) % poly.length];
        if (U.t !== 'cut') { out.push(U); continue; }
        out.push({ x: U.x, y: U.y, t: true });
        var tu = (U.x - P.x) * d.x + (U.y - P.y) * d.y, tv = (V.x - P.x) * d.x + (V.y - P.y) * d.y;
        var k0, k1, dir = tv > tu ? 1 : -1;
        if (dir > 0) { k0 = Math.ceil(tu / step + 0.2); k1 = Math.floor(tv / step - 0.2); } else { k0 = Math.floor(tu / step - 0.2); k1 = Math.ceil(tv / step + 0.2); }
        for (var k = k0; dir > 0 ? k <= k1 : k >= k1; k += dir) {
          var off = (hs(k, seed) - 0.5) * 2 * amp + Math.sin(k * 0.55 + seed) * amp * 0.7;
          out.push({ x: P.x + d.x * k * step + n.x * off, y: P.y + d.y * k * step + n.y * off, t: true });
        }
      }
      return out;
    }

    function tear(pc, Pw, dw) {
      var im = inv(pc.m), P = ap(im, Pw), dv = apv(im, dw), dl = Math.hypot(dv.x, dv.y);
      if (dl < 1e-6) return false;
      var d = { x: dv.x / dl, y: dv.y / dl }, n = { x: -d.y, y: d.x };
      var A = clip(pc.poly, P, n, true), B = clip(pc.poly, P, n, false);
      if (A.length < 3 || B.length < 3 || area(A) < 90 || area(B) < 90) return false;
      var seed = Math.random() * 1000;
      A = jag(A, P, d, n, seed, 5, 2.6); B = jag(B, P, d, n, seed, 5, 2.6);
      var nw = apv(pc.m, n), nl = Math.hypot(nw.x, nw.y); nw = { x: nw.x / nl, y: nw.y / nl };
      var idx = pieces.indexOf(pc);
      var mk = function (poly, sgn) {
        var cw = ap(pc.m, cent(poly)), cross = (cw.x - Pw.x) * dw.y - (cw.y - Pw.y) * dw.x;
        return { poly: poly, m: pc.m.slice(), vx: nw.x * sgn * (RM ? 0 : 2.4), vy: nw.y * sgn * (RM ? 0 : 2.4), vr: RM ? 0 : (cross > 0 ? 1 : -1) * (0.008 + Math.random() * 0.01), alpha: 1, life: 0 };
      };
      pieces.splice(idx, 1, mk(A, 1), mk(B, -1));
      if (RM) { pieces[idx].m = mul(mat(1, 0, 0, 1, nw.x * 6, nw.y * 6), pieces[idx].m); pieces[idx + 1].m = mul(mat(1, 0, 0, 1, -nw.x * 6, -nw.y * 6), pieces[idx + 1].m); }
      return true;
    }

    function ripSound(len) {
      var c = ac(); if (!c) return;
      var t = c.currentTime, dur = Math.min(0.45, 0.12 + len / 900), n = Math.round(dur * 70);
      for (var i = 0; i < n; i++) {
        var tt = t + (i / n) * dur + Math.random() * 0.004;
        burst(c, tt, 0.012 + Math.random() * 0.02, 0.12 + Math.random() * 0.22, 1800 + Math.random() * 3200, 'bandpass', 1.4);
      }
      burst(c, t, dur, 0.06, 900, 'lowpass', 0.7);
    }
    function whoosh() {
      var c = ac(); if (!c) return;
      var t = c.currentTime, s = c.createBufferSource(); s.buffer = noiseBuf(c, 'white', 1);
      var f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(220, t + 0.7);
      var g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
      s.connect(f); f.connect(g); g.connect(c.destination); s.start(t); s.stop(t + 0.8);
    }

    function draw() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      pieces.forEach(function (pc) {
        if (pc.alpha <= 0) return;
        var m = pc.m;
        ctx.save();
        ctx.globalAlpha = pc.alpha;
        ctx.setTransform(S * m[0], S * m[1], S * m[2], S * m[3], S * m[4], S * m[5]);
        ctx.beginPath();
        pc.poly.forEach(function (p, i) { if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
        ctx.closePath();
        ctx.shadowColor = 'rgba(41,45,67,0.28)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 8;
        ctx.fillStyle = '#FBF6EA'; ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.clip();
        ctx.drawImage(tex, 0, 0, W, H);
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        var L = pc.poly.length;
        ctx.beginPath();
        for (var i = 0; i < L; i++) { var a = pc.poly[i], b = pc.poly[(i + 1) % L]; if (a.t === true) { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); } }
        ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 5; ctx.stroke();
        ctx.strokeStyle = 'rgba(150,128,96,0.35)'; ctx.lineWidth = 0.8; ctx.stroke();
        ctx.restore();
      });
      if (drag && drag.moved) {
        ctx.setTransform(S, 0, 0, S, 0, 0);
        ctx.strokeStyle = 'rgba(41,45,67,0.35)'; ctx.setLineDash([3, 5]); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(drag.x, drag.y); ctx.lineTo(drag.cx, drag.cy); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    function loop() {
      var active = false;
      pieces.forEach(function (pc) {
        if (released) {
          pc.vy += 0.42; pc.life++;
          if (pc.life > 18) pc.alpha = Math.max(0, pc.alpha - 0.025);
        } else { pc.vx *= 0.86; pc.vy *= 0.86; pc.vr *= 0.86; }
        if (Math.abs(pc.vx) + Math.abs(pc.vy) + Math.abs(pc.vr) * 40 > 0.03 && pc.alpha > 0) {
          var c = ap(pc.m, cent(pc.poly));
          pc.m = rotAbout(pc.m, c.x, c.y, pc.vr, pc.vx, pc.vy);
          active = true;
        }
      });
      draw();
      if (released && pieces.every(function (p) { return p.alpha <= 0; })) {
        running = false;
        msg.textContent = '';
        var lines = ['That thought feels a little lighter now.', 'You made some room for something new.', 'You do not have to carry it right now.', 'Breathe out. That was a kind thing to do for yourself.', 'It is okay to let things go.', 'Whatever it was, you showed up for yourself today.'];
        after.querySelector('[data-after-msg]').textContent = lines[Math.floor(Math.random() * lines.length)];
        after.hidden = false;
        btnNew.hidden = false; btnNew.focus({ preventScroll: true });
        return;
      }
      if (active) requestAnimationFrame(loop); else running = false;
    }
    function kick() { if (!running) { running = true; requestAnimationFrame(loop); } }

    function pt(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * LW / r.width, y: (e.clientY - r.top) * LH / r.height }; }
    function hit(p) { for (var i = pieces.length - 1; i >= 0; i--) { if (inside(pieces[i].poly, ap(inv(pieces[i].m), p))) return pieces[i]; } return null; }
    function afterTear(len) {
      if (!torn) { torn = true; input.disabled = true; }
      btnGo.hidden = false;
      ripSound(len); buzz(); kick();
      msg.textContent = pieces.length + ' pieces';
    }
    function shake(pc) { pc.vr = (Math.random() - 0.5) * 0.03; kick(); }

    cv.addEventListener('pointerdown', function (e) {
      if (released) return;
      var p = pt(e), pc = hit(p);
      forceAc();
      if (!pc) return;
      e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch (x) {}
      drag = { id: e.pointerId, x: p.x, y: p.y, cx: p.x, cy: p.y, pc: pc, moved: false };
    });
    cv.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var p = pt(e); drag.cx = p.x; drag.cy = p.y;
      if (Math.hypot(p.x - drag.x, p.y - drag.y) > 12) drag.moved = true;
      draw();
    });
    function up(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var g = drag; drag = null;
      var dx = g.cx - g.x, dy = g.cy - g.y, len = Math.hypot(dx, dy), ok;
      if (len > 12) {
        var mid = { x: g.x + dx / 2, y: g.y + dy / 2 };
        ok = tear(g.pc, pieces.indexOf(g.pc) >= 0 && inside(g.pc.poly, ap(inv(g.pc.m), mid)) ? mid : { x: g.x, y: g.y }, { x: dx, y: dy });
      } else {
        var c = ap(g.pc.m, cent(g.pc.poly)), rx = g.x - c.x, ry = g.y - c.y, rl = Math.hypot(rx, ry);
        var ang = rl < 18 ? Math.random() * Math.PI : Math.atan2(ry, rx) + Math.PI / 2 + (Math.random() - 0.5) * 0.9;
        ok = tear(g.pc, { x: g.x, y: g.y }, { x: Math.cos(ang), y: Math.sin(ang) });
        len = 160;
      }
      if (ok) afterTear(len); else shake(g.pc);
      draw();
    }
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', function () { drag = null; draw(); });
    cv.addEventListener('keydown', function (e) {
      if (released || (e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      var pc = pieces.slice().sort(function (a, b) { return area(b.poly) - area(a.poly); })[0];
      var c = ap(pc.m, cent(pc.poly)), ang = Math.random() * Math.PI;
      if (tear(pc, { x: c.x + (Math.random() - 0.5) * 30, y: c.y + (Math.random() - 0.5) * 30 }, { x: Math.cos(ang), y: Math.sin(ang) })) afterTear(200); else shake(pc);
    });
    input.addEventListener('input', function () { if (!torn) { drawTex(); draw(); } });
    btnGo.addEventListener('click', function () {
      released = true; btnGo.hidden = true; msg.textContent = '';
      pieces.forEach(function (pc) { pc.vx = (Math.random() - 0.5) * 4; pc.vy = -2 - Math.random() * 3; pc.vr = (Math.random() - 0.5) * 0.08; });
      if (RM) pieces.forEach(function (pc) { pc.alpha = 0; });
      whoosh(); kick();
    });
    btnNew.addEventListener('click', function () { input.value = ''; reset(); input.focus(); });

    cv.width = LW * S; cv.height = LH * S;
    reset();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!torn) { drawTex(); draw(); } });
  }

  /* ================= TRYING SOMETHING NEW: dice ================= */
  var FOOD = [
    { cat: 'Something sweet', color: '#E57598', items: [
      ['🍪', 'A warm chocolate chip cookie', 'Eat it slowly. Let the chips melt a little.'],
      ['🍫', 'Two squares of dark chocolate', 'Let one melt on your tongue before you chew.'],
      ['🍯', 'Toast with honey', 'Golden and sticky in the best way.'],
      ['🧋', 'Brown sugar boba', 'Chewy pearls make everything better.']] },
    { cat: 'Something sour', color: '#FFD94F', items: [
      ['🍋', 'Lemon sorbet', 'Bright and cold. A tiny wake up call for your mouth.'],
      ['🍏', 'A crisp green apple', 'Listen for the crunch on the first bite.'],
      ['🍬', 'Sour gummy worms', 'Pucker first. Smile after.'],
      ['🍊', 'Clementine slices', 'Try to peel it in one long spiral.']] },
    { cat: 'Something salty', color: '#7FB5F5', items: [
      ['🥨', 'A soft pretzel', 'Warm and salty with a little chew.'],
      ['🍟', 'Hot fries', 'The crispy edges are the best part.'],
      ['🍿', 'Buttery popcorn', 'One kernel at a time or by the handful.'],
      ['🍙', 'A rice ball with seaweed', 'Small and salty and very comforting.']] },
    { cat: 'Something spicy', color: '#FF9F8B', items: [
      ['🌶️', 'Tteokbokki', 'Chewy rice cakes in sweet heat.'],
      ['🍜', 'Spicy ramen', 'Slurp loudly. Nobody is judging.'],
      ['🌮', 'Tacos with extra salsa', 'Let the heat do the talking.']] },
    { cat: 'Something cozy', color: '#7AE1CB', items: [
      ['🍵', 'A cup of warm tea', 'Hold the mug with both hands.'],
      ['🍲', 'A bowl of warm soup', 'Breathe in the steam first.'],
      ['☕', 'Hot cocoa with marshmallows', 'Watch the marshmallows melt.']] },
    { cat: 'Something crunchy', color: '#A992F0', items: [
      ['🥒', 'A crunchy pickle', 'Loud and sour and oddly satisfying.'],
      ['🍘', 'Rice crackers', 'Snap one in half just to hear it.'],
      ['🥕', 'Carrot sticks with dip', 'Crunch away the day.']] }
  ];
  var LUCKY = [
    ['Fresh Cherry', '#E57598', 'Spot something pink today and smile at it.'],
    ['Sunshine', '#FFD94F', 'Look for one yellow thing on your way.'],
    ['Sky Blue', '#7FB5F5', 'Look up at the sky once today.'],
    ['Fresh Mint', '#7AE1CB', 'Something fresh and green is your sign.'],
    ['Lavender', '#A992F0', 'Soft and calm suits you today.'],
    ['Fresh Coral', '#FF9F8B', 'Warm and friendly is your vibe today.'],
    ['Ink Navy', '#292D43', 'Deep and steady. You have got this.'],
    ['Soft Ivory', '#FAF9F5', 'A quiet and gentle kind of day.']
  ];
  var PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function blobSvg(fill, size) {
    var eye = fill === '#292D43' ? '#FAF9F5' : '#292D43';
    return '<svg aria-hidden="true" viewBox="20 8 135 112" style="width:' + size + 'px;height:auto;display:block"><path d="' + BLOB + '" fill="' + fill + '"/><ellipse cx="88" cy="62" rx="4" ry="6.5" fill="' + eye + '"/><ellipse cx="106" cy="62" rx="4" ry="6.5" fill="' + eye + '"/></svg>';
  }
  function Dice(root) {
    var die = root.querySelector('[data-die]'), out = root.querySelector('[data-result]'), title = root.querySelector('[data-title]');
    var roll = root.querySelector('[data-act="roll"]'), tabs = [].slice.call(root.querySelectorAll('[data-mode]'));
    var mode = 'food', busy = false, lastF = -1, lastC = -1;
    function face(n) {
      var h = '';
      for (var i = 0; i < 9; i++) h += '<span style="width:14px;height:14px;border-radius:50%;background:' + (PIPS[n].indexOf(i) >= 0 ? '#292D43' : 'transparent') + '"></span>';
      die.innerHTML = h;
    }
    function setMode(m) {
      mode = m;
      tabs.forEach(function (t) { t.setAttribute('aria-pressed', t.dataset.mode === m ? 'true' : 'false'); });
      title.textContent = m === 'food' ? "Today's stress relief foodie moment" : "Today's lucky color";
      out.innerHTML = '<p style="margin:0;color:#292D43">' + (m === 'food' ? 'Roll to see what your taste buds want today.' : 'Roll to find the color that is on your side today.') + '</p>';
    }
    function clatter() {
      var c = ac(); if (!c) return;
      var t = c.currentTime;
      for (var i = 0; i < 7; i++) burst(c, t + i * 0.08 + Math.random() * 0.04, 0.03, 0.3, 1500 + Math.random() * 1800, 'bandpass', 2.2);
      tone(c, t + 0.6, 160, 80, 0.12, 0.12, 'triangle');
    }
    function chime() { var c = ac(); if (!c) return; var t = c.currentTime; tone(c, t, 660, 660, 0.25, 0.1); tone(c, t + 0.1, 990, 990, 0.35, 0.08); }
    function pick(n, last) { var i; do { i = Math.floor(Math.random() * n); } while (n > 1 && i === last); return i; }
    function show() {
      var h;
      if (mode === 'food') {
        lastF = pick(FOOD.length, lastF);
        var g = FOOD[lastF], it = g.items[Math.floor(Math.random() * g.items.length)];
        h = '<div class="rf-pop" style="display:flex;gap:18px;align-items:center;flex-wrap:wrap">' +
          '<div aria-hidden="true" style="font-size:64px;line-height:1;width:96px;height:96px;border-radius:28px;background:' + g.color + ';display:flex;align-items:center;justify-content:center">' + it[0] + '</div>' +
          '<div style="flex:1 1 200px;min-width:0"><div style="display:inline-block;font-size:14px;font-weight:600;letter-spacing:1px;text-transform:uppercase;border:2px solid #292D43;border-radius:999px;padding:2px 12px">' + g.cat + '</div>' +
          '<div style="font-weight:700;font-size:24px;line-height:1.25;margin-top:8px">' + it[1] + '</div><div style="color:#292D43">' + it[2] + '</div></div></div>';
      } else {
        lastC = pick(LUCKY.length, lastC);
        var L = LUCKY[lastC], dark = L[1] === '#FAF9F5';
        h = '<div class="rf-pop" style="display:flex;gap:18px;align-items:center;flex-wrap:wrap">' +
          '<div style="width:96px;height:96px;border-radius:28px;background:' + (dark ? '#292D43' : '#FFFFFF') + ';display:flex;align-items:center;justify-content:center">' + blobSvg(L[1], 76) + '</div>' +
          '<div style="flex:1 1 200px;min-width:0"><div style="font-weight:700;font-size:24px;line-height:1.25">' + L[0] + '</div><div style="font-size:15px;font-weight:600">' + L[1] + '</div><div style="color:#292D43">' + L[2] + '</div></div></div>';
      }
      out.innerHTML = h;
    }
    roll.addEventListener('click', function () {
      if (busy) return; busy = true; forceAc(); clatter();
      if (RM) { face(1 + Math.floor(Math.random() * 6)); show(); chime(); busy = false; return; }
      die.classList.remove('rf-rolling'); void die.offsetWidth; die.classList.add('rf-rolling');
      var n = 0, iv = setInterval(function () { face(1 + Math.floor(Math.random() * 6)); if (++n > 8) { clearInterval(iv); } }, 85);
      setTimeout(function () { die.classList.remove('rf-rolling'); show(); chime(); buzz(); busy = false; }, 900);
    });
    tabs.forEach(function (t) { t.addEventListener('click', function () { setMode(t.dataset.mode); }); });
    face(5); setMode('food');
  }

  /* ================= ZONE OUT: aquarium + breathe ================= */
  function Aquarium(root) {
    var cv = root.querySelector('canvas'), ctx = cv.getContext('2d');
    var sbtn = root.querySelector('[data-act="water"]'), tabs = [].slice.call(root.querySelectorAll('[data-mode]'));
    var tank = root.querySelector('[data-panel="tank"]'), br = root.querySelector('[data-panel="breathe"]');
    var LW = 560, LH = 340, S = 2, blob = new Path2D(BLOB), visible = false, raf = 0, T0 = performance.now();
    cv.width = LW * S; cv.height = LH * S;
    var fish = [['#E57598', 0.42], ['#FFD94F', 0.32], ['#FF9F8B', 0.36], ['#FAF9F5', 0.26], ['#A992F0', 0.3]].map(function (f, i) {
      return { c: f[0], s: f[1], x: Math.random() * LW, y: 70 + i * 42 + Math.random() * 10, v: (0.25 + Math.random() * 0.35) * (Math.random() < 0.5 ? -1 : 1), ph: Math.random() * 6, tx: null, ty: null, until: 0, blink: 0 };
    });
    var jelly = [{ x: 120, y: 200, c: '#A992F0', s: 1, ph: 0 }, { x: 420, y: 120, c: '#E57598', s: 0.75, ph: 2 }];
    var bubbles = [], weeds = [40, 78, 470, 505, 532].map(function (x, i) { return { x: x, h: 70 + (i % 3) * 25, ph: i }; });

    function spawnBubble(x, y, r) { bubbles.push({ x: x, y: y, r: r || 2 + Math.random() * 4, ph: Math.random() * 6, v: 0.4 + Math.random() * 0.6 }); }

    function drawFish(f, t) {
      ctx.save();
      var bob = Math.sin(t * 1.3 + f.ph) * 5;
      ctx.translate(f.x, f.y + bob);
      ctx.scale((f.v < 0 ? -1 : 1) * f.s, f.s);
      ctx.translate(-90, -68);
      var w = Math.sin(t * 6 + f.ph) * 7;
      ctx.fillStyle = f.c;
      ctx.beginPath(); ctx.moveTo(40, 72); ctx.lineTo(8, 50 + w); ctx.quadraticCurveTo(16, 72, 8, 96 + w); ctx.closePath(); ctx.fill();
      ctx.fill(blob);
      var eye = '#292D43', ry = f.blink > 0 ? 1 : 6.5;
      ctx.fillStyle = eye;
      ctx.beginPath(); ctx.ellipse(104, 62, 4, ry, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(122, 62, 4, ry, 0, 0, 7); ctx.fill();
      ctx.restore();
    }
    function drawJelly(j, t) {
      var p = (Math.sin(t * 1.6 + j.ph) + 1) / 2, sx = 1 + p * 0.12, sy = 1 - p * 0.14;
      ctx.save(); ctx.translate(j.x, j.y); ctx.scale(j.s, j.s);
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = j.c; ctx.lineWidth = 4; ctx.lineCap = 'round';
      for (var k = 0; k < 4; k++) {
        var bx = -24 + k * 16; ctx.beginPath(); ctx.moveTo(bx, 8);
        for (var s = 1; s <= 6; s++) ctx.lineTo(bx + Math.sin(t * 2.2 + k + s * 0.9) * 5, 8 + s * 11);
        ctx.stroke();
      }
      ctx.scale(sx, sy);
      ctx.fillStyle = j.c;
      ctx.beginPath(); ctx.moveTo(-40, 10);
      ctx.bezierCurveTo(-42, -40, 42, -40, 40, 10);
      for (var q = 0; q < 5; q++) ctx.quadraticCurveTo(32 - q * 16, 18, 24 - q * 16, 10);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1; ctx.fillStyle = '#292D43';
      ctx.beginPath(); ctx.ellipse(-8, -8, 3, 5, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(8, -8, 3, 5, 0, 0, 7); ctx.fill();
      ctx.restore();
      if (!RM) { j.y -= (0.18 + p * 0.25) * SP; j.x += Math.sin(t * 0.3 + j.ph) * 0.15 * SP; if (j.y < -70) { j.y = LH + 60; j.x = 60 + Math.random() * (LW - 120); } }
    }
    function frame(now) {
      raf = 0;
      var t = (now - T0) / 1000;
      ctx.setTransform(S, 0, 0, S, 0, 0);
      var g = ctx.createLinearGradient(0, 0, 0, LH);
      g.addColorStop(0, '#7FB5F5'); g.addColorStop(0.55, '#4C6FA8'); g.addColorStop(1, '#292D43');
      ctx.fillStyle = g; ctx.fillRect(0, 0, LW, LH);
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      for (var r = 0; r < 4; r++) {
        var x = 60 + r * 140 + Math.sin(t * 0.4 + r) * 30;
        ctx.beginPath(); ctx.moveTo(x - 18, 0); ctx.lineTo(x + 18, 0); ctx.lineTo(x + 70, LH); ctx.lineTo(x - 10, LH); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#FAF9F5'; ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.moveTo(0, LH);
      for (var sx = 0; sx <= LW; sx += 20) ctx.lineTo(sx, LH - 22 - Math.sin(sx * 0.03) * 6);
      ctx.lineTo(LW, LH); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
      weeds.forEach(function (w) {
        ctx.strokeStyle = '#7AE1CB'; ctx.lineWidth = 9; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(w.x, LH - 18);
        var sw = Math.sin(t * 0.9 + w.ph) * 16;
        ctx.bezierCurveTo(w.x - 14, LH - 18 - w.h * 0.4, w.x + 14 + sw * 0.5, LH - 18 - w.h * 0.7, w.x + sw, LH - 18 - w.h);
        ctx.stroke();
      });
      jelly.forEach(function (j) { drawJelly(j, t); });
      fish.forEach(function (f) {
        if (!RM) {
          if (f.tx !== null && now < f.until) {
            var dx = f.tx - f.x, dy = f.ty - f.y;
            if (Math.abs(dx) > 6) f.v = Math.sign(dx) * Math.max(Math.abs(f.v), 1.4);
            f.y += dy * 0.02;
          } else if (f.tx !== null) { f.tx = null; f.v = Math.sign(f.v) * (0.25 + Math.random() * 0.35); }
          f.x += f.v * SP;
          if (f.x > LW + 70) f.x = -70; if (f.x < -70) f.x = LW + 70;
          if (f.blink > 0) f.blink--; else if (Math.random() < 0.004) f.blink = 8;
        }
        drawFish(f, RM ? 0 : t);
      });
      if (!RM && Math.random() < 0.06) spawnBubble(Math.random() * LW, LH - 20);
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.4;
      bubbles = bubbles.filter(function (b) {
        if (!RM) { b.y -= b.v * SP; b.x += Math.sin(t * 3 + b.ph) * 0.3; }
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.stroke();
        return b.y > -10;
      });
      if (visible && !RM) raf = requestAnimationFrame(frame);
    }
    function start() { if (!raf) raf = requestAnimationFrame(frame); }

    /* water sound */
    var amb = null;
    function startWater() {
      var c = forceAc(); if (!c) return;
      var t = c.currentTime, master = c.createGain(); master.gain.setValueAtTime(0.0001, t); master.gain.exponentialRampToValueAtTime(0.9, t + 1.2); master.connect(c.destination);
      var s = c.createBufferSource(); s.buffer = noiseBuf(c, 'brown', 4); s.loop = true;
      var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
      var g = c.createGain(); g.gain.value = 0.22;
      var lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.09; lg.gain.value = 0.09; lfo.connect(lg); lg.connect(g.gain);
      s.connect(lp); lp.connect(g); g.connect(master);
      var hum = c.createOscillator(), hg = c.createGain(); hum.frequency.value = 62; hg.gain.value = 0.025; hum.connect(hg); hg.connect(master);
      s.start(); lfo.start(); hum.start();
      amb = { master: master, nodes: [s, lfo, hum], timer: 0 };
      (function bloop() {
        if (!amb) return;
        var cc = window.__rfCtx, tt = cc.currentTime, f = 280 + Math.random() * 420;
        tone(cc, tt, f, f * 2.2, 0.09, 0.05 + Math.random() * 0.04, 'sine', master);
        if (Math.random() < 0.4) tone(cc, tt + 0.12, f * 1.3, f * 2.6, 0.07, 0.03, 'sine', master);
        amb.timer = setTimeout(bloop, 700 + Math.random() * 2200);
      })();
      sbtn.textContent = 'Stop water sounds'; sbtn.setAttribute('aria-pressed', 'true');
    }
    function stopWater() {
      if (!amb) return;
      var c = window.__rfCtx, a = amb; amb = null; clearTimeout(a.timer);
      a.master.gain.cancelScheduledValues(c.currentTime); a.master.gain.setValueAtTime(a.master.gain.value, c.currentTime); a.master.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.6);
      setTimeout(function () { a.nodes.forEach(function (n) { try { n.stop(); } catch (e) {} }); a.master.disconnect(); }, 700);
      sbtn.textContent = 'Play water sounds'; sbtn.setAttribute('aria-pressed', 'false');
    }
    sbtn.addEventListener('click', function () { if (amb) stopWater(); else startWater(); });

    cv.addEventListener('pointerdown', function (e) {
      var r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * LW / r.width, y = (e.clientY - r.top) * LH / r.height;
      for (var i = 0; i < 9; i++) spawnBubble(x + (Math.random() - 0.5) * 20, y + (Math.random() - 0.5) * 10, 2 + Math.random() * 5);
      fish.forEach(function (f) { if (Math.abs(f.y - y) < 120) { f.tx = x; f.ty = y; f.until = performance.now() + 2200; } });
      var c = ac(); if (c) { var t = c.currentTime; for (var k = 0; k < 3; k++) tone(c, t + k * 0.07, 300 + Math.random() * 300, 900 + Math.random() * 300, 0.08, 0.08, 'sine'); }
      if (RM) start();
    });

    /* breathe */
    var bb = br.querySelector('[data-breath]'), bt = br.querySelector('[data-cue]'), bbtn = br.querySelector('[data-act="breathe"]'), btimer = 0, bOn = false;
    function cue(text, scale, ms, f0, f1) {
      bt.textContent = text;
      if (!RM) { bb.style.transitionDuration = ms + 'ms'; bb.style.transform = 'scale(' + scale + ')'; }
      var c = ac(); if (c && f0) tone(c, c.currentTime, f0, f1, ms / 1000, 0.05, 'sine');
    }
    function cycle() {
      if (!bOn) return;
      cue('Breathe in', 1.18, 4000, 220, 330);
      btimer = setTimeout(function () {
        cue('Hold', 1.18, 2000);
        btimer = setTimeout(function () {
          cue('Breathe out', 0.78, 6000, 330, 196);
          btimer = setTimeout(cycle, 6000);
        }, 2000);
      }, 4000);
    }
    bbtn.addEventListener('click', function () {
      bOn = !bOn; clearTimeout(btimer);
      bbtn.textContent = bOn ? 'Stop' : 'Start breathing'; bbtn.setAttribute('aria-pressed', bOn ? 'true' : 'false');
      if (bOn) { forceAc(); cycle(); } else { bt.textContent = 'Press start when you are ready.'; bb.style.transitionDuration = '800ms'; bb.style.transform = 'scale(0.9)'; }
    });

    tabs.forEach(function (t) {
      t.addEventListener('click', function () {
        var m = t.dataset.mode;
        tabs.forEach(function (x) { x.setAttribute('aria-pressed', x === t ? 'true' : 'false'); });
        tank.hidden = m !== 'tank'; br.hidden = m !== 'breathe';
        if (m !== 'tank') stopWater(); else start();
        if (m !== 'breathe' && bOn) bbtn.click();
      });
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        visible = es[0].isIntersecting;
        if (visible) start(); else { stopWater(); if (bOn) bbtn.click(); }
      }).observe(root);
    } else { visible = true; }
    visible = visible || !('IntersectionObserver' in window);
    frame(performance.now());
  }


  /* ================= SENSORY PLAYGROUND: slime ================= */
  var SL = {
    squish: { desc: 'Soft and cozy. A slow and heavy squish.', k: 0.1, damp: 0.8, reach: 1, max: 34, words: ['Squish!', 'Mmmush.', 'Boop.'] },
    crunch: { desc: 'Crisp and lively. Tiny beads crackle inside.', k: 0.2, damp: 0.7, reach: 0.8, max: 26, words: ['Crunch!', 'Crrrk!', 'Crk.'] },
    pop: { desc: 'Light and bouncy. Little bubbles pop as you press.', k: 0.22, damp: 0.66, reach: 0.9, max: 28, words: ['Pop!', 'Pop pop!', 'Boing.'] },
    stretch: { desc: 'Thick and gooey. Pull it as far as you can.', k: 0.05, damp: 0.84, reach: 2.2, max: 95, words: ['Stretch...', 'Stretchhh!', 'Thwap!'] },
    splash: { desc: 'Wet and wobbly. It jiggles for a while.', k: 0.15, damp: 0.9, reach: 1.2, max: 40, words: ['Splash!', 'Slosh slosh!', 'Blub.'] }
  };
  var SWATCH = [['Fresh Cherry', '#E57598'], ['Lavender', '#A992F0'], ['Fresh Coral', '#FF9F8B'], ['Fresh Mint', '#7AE1CB'], ['Sky Blue', '#7FB5F5'], ['Sunshine', '#FFD94F'], ['Ink Navy', '#292D43']];
  function Slime(root) {
    var NS = 'http://www.w3.org/2000/svg', stage = root.querySelector('[data-stage]'), desc = root.querySelector('[data-desc]');
    var type = 'squish', size = 'big', color = '#E57598';
    var nums = BLOB.match(/-?\d+(?:\.\d+)?/g).map(Number);
    var P = []; for (var i = 0; i < nums.length; i += 2) P.push({ x: (nums[i] - 90) * 1.25 + 130, y: (nums[i + 1] - 68) * 1.25 + 105 });
    function pathFrom(pts) { var i = 0; return BLOB.replace(/-?\d+(?:\.\d+)?/g, function () { var j = i++, p = pts[j >> 1]; return (j % 2 ? p.y : p.x).toFixed(2); }); }
    var baseD = pathFrom(P), basePath = new Path2D(baseD), tctx = document.createElement('canvas').getContext('2d');
    function el(n, a, p) { var e = document.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; }
    var svg = el('svg', { viewBox: '36 26 188 152', style: 'width:100%;max-width:min(100%, 560px);height:auto;overflow:visible;transition:max-width .3s ease' });
    var defs = el('defs', {}, svg), cid = 'rfclip' + Math.floor(Math.random() * 1e6), cp = el('clipPath', { id: cid }, defs), cpath = el('path', {}, cp);
    var shadow = el('ellipse', { cx: 130, cy: 172, rx: 92, ry: 9, fill: 'rgba(41,45,67,0.12)' }, svg);
    var drops = el('g', {}, svg);
    var g = el('g', { tabindex: '0', role: 'button', 'aria-label': 'Slime. Press Space or Enter, or press and drag to stretch it.', style: 'cursor:grab;touch-action:none;outline:none;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none' }, svg);
    var body = el('path', {}, g), inner = el('g', { 'clip-path': 'url(#' + cid + ')' }, g);
    var shine = el('ellipse', { rx: 20, ry: 9, fill: '#FFFFFF', opacity: 0.35 }, inner);
    var e1 = el('ellipse', { rx: 5, ry: 8 }, g), e2 = el('ellipse', { rx: 5, ry: 8 }, g);
    var say = document.createElement('p'); say.setAttribute('aria-hidden', 'true');
    say.style.cssText = 'margin:4px 0 0;height:26px;font-weight:700;font-size:20px;color:#292D43;transition:opacity .2s';
    stage.appendChild(svg); stage.appendChild(say);

    var st = { gx: 130, gy: 100, dx: 0, dy: 0, sq: 0, vdx: 0, vdy: 0, vsq: 0, tdx: 0, tdy: 0, tsq: 0 }, grab = null, raf = 0, items = [], dropList = [], lastMove = 0, held = false;
    function T() { return SL[type]; }
    function pitch() { return size === 'mini' ? 1.5 : 1; }
    function def(x, y) {
      var s = 52 * Math.sqrt(T().reach), w = Math.exp(-((x - st.gx) * (x - st.gx) + (y - st.gy) * (y - st.gy)) / (2 * s * s));
      return { x: x + st.dx * w + st.sq * (x - 130) * 0.45, y: y + st.dy * w + st.sq * (165 - y) * 0.5 };
    }
    function insideBase(x, y) { return tctx.isPointInPath(basePath, x, y); }
    function rnd(a, b) { return a + Math.random() * (b - a); }
    function makeItems() {
      items.forEach(function (it) { if (it.el.parentNode) it.el.parentNode.removeChild(it.el); }); items = [];
      var n = type === 'crunch' ? 34 : type === 'pop' ? 11 : 0, tries = 0;
      while (items.length < n && tries++ < 2000) {
        var x = rnd(50, 210), y = rnd(40, 160); if (!insideBase(x, y)) continue;
        if (type === 'crunch') {
          var cols = ['#FFFFFF', '#FFD94F', '#7AE1CB', '#7FB5F5', '#FAF9F5'];
          items.push({ x: x, y: y, j: 0, el: el('circle', { r: rnd(2.5, 5), fill: cols[items.length % cols.length], opacity: 0.85 }, inner) });
        } else {
          items.push({ x: x, y: y, r: rnd(5, 11), alive: true, el: el('circle', { fill: 'rgba(255,255,255,0.35)', stroke: '#FFFFFF', 'stroke-width': 1.6 }, inner) });
        }
      }
    }
    function render() {
      var pts = P.map(function (p) { return def(p.x, p.y); }), d = pathFrom(pts);
      body.setAttribute('d', d); cpath.setAttribute('d', d); body.setAttribute('fill', color);
      var eye = color === '#292D43' ? '#FAF9F5' : '#292D43', a = def(127.5, 97.5), b = def(150, 97.5), ry = held ? 3 : 8;
      e1.setAttribute('cx', a.x); e1.setAttribute('cy', a.y); e2.setAttribute('cx', b.x); e2.setAttribute('cy', b.y);
      [e1, e2].forEach(function (e) { e.setAttribute('ry', ry); e.setAttribute('fill', eye); });
      var sh = def(112, 76); shine.setAttribute('cx', sh.x); shine.setAttribute('cy', sh.y); shine.setAttribute('transform', 'rotate(-25 ' + sh.x + ' ' + sh.y + ')');
      shine.setAttribute('opacity', type === 'stretch' || type === 'splash' ? 0.5 : type === 'squish' ? 0.22 : 0.3);
      shadow.setAttribute('rx', 92 + st.sq * 40);
      items.forEach(function (it) {
        var p = def(it.x, it.y);
        if (type === 'crunch') { it.el.setAttribute('cx', p.x + it.j * rnd(-1, 1)); it.el.setAttribute('cy', p.y + it.j * rnd(-1, 1)); it.j *= 0.85; }
        else { it.el.setAttribute('cx', p.x); it.el.setAttribute('cy', p.y); it.el.setAttribute('r', it.alive ? it.r : 0); }
      });
      dropList = dropList.filter(function (dp) {
        dp.vy += 0.35; dp.x += dp.vx; dp.y += dp.vy; dp.life--;
        dp.el.setAttribute('cx', dp.x); dp.el.setAttribute('cy', dp.y); dp.el.setAttribute('opacity', Math.max(0, dp.life / 40));
        if (dp.life <= 0) { drops.removeChild(dp.el); return false; } return true;
      });
    }
    function tick() {
      raf = 0;
      var t = T(), act = false;
      [['dx', 'vdx', 'tdx'], ['dy', 'vdy', 'tdy'], ['sq', 'vsq', 'tsq']].forEach(function (k) {
        st[k[1]] = (st[k[1]] + (st[k[2]] - st[k[0]]) * t.k) * t.damp; st[k[0]] += st[k[1]];
        if (Math.abs(st[k[2]] - st[k[0]]) + Math.abs(st[k[1]]) > 0.01) act = true; else { st[k[0]] = st[k[2]]; st[k[1]] = 0; }
      });
      if (dropList.length || items.some(function (i) { return i.j > 0.05; })) act = true;
      render();
      if (act) raf = requestAnimationFrame(tick);
    }
    function kick() { if (RM) { st.dx = st.tdx; st.dy = st.tdy; st.sq = st.tsq; render(); return; } if (!raf) raf = requestAnimationFrame(tick); }
    var sayT = 0;
    function speak(w) { clearTimeout(sayT); say.textContent = w; say.style.opacity = 1; sayT = setTimeout(function () { say.style.opacity = 0; }, 900); }

    /* sounds */
    var drone = null;
    function snd(phase, amt) {
      var c = ac(); if (!c) return;
      var t = c.currentTime, k = pitch(), r = Math.random();
      if (type === 'squish') {
        if (phase === 'press') { tone(c, t, 170 * k, 80 * k, 0.28, 0.22, 'sine'); burst(c, t, 0.2, 0.08, 400 * k, 'lowpass', 0.7); }
        else if (phase === 'move') { tone(c, t, (200 + r * 60) * k, (260 + r * 80) * k, 0.18, 0.06, 'sine'); burst(c, t, 0.12, 0.04, 500, 'lowpass', 0.7); }
        else { tone(c, t, 150 * k, 340 * k, 0.22, 0.16, 'sine'); }
      } else if (type === 'crunch') {
        var n = phase === 'press' ? 10 : phase === 'move' ? 4 : 5;
        for (var i = 0; i < n; i++) burst(c, t + i * rnd(0.012, 0.03), rnd(0.01, 0.03), rnd(0.15, 0.35), rnd(2200, 5200) * Math.sqrt(k), 'bandpass', 1.6);
        if (phase === 'press') tone(c, t, 180 * k, 90 * k, 0.08, 0.08, 'triangle');
      } else if (type === 'pop') {
        var m = phase === 'move' ? 1 : phase === 'press' ? 2 : 1;
        for (var q = 0; q < m; q++) { var f = rnd(500, 900) * k; tone(c, t + q * 0.07, f * 1.8, f * 0.6, 0.06, 0.22, 'sine'); burst(c, t + q * 0.07, 0.015, 0.25, 3500, 'highpass', 0.8); }
        if (phase === 'up') tone(c, t, 220 * k, 520 * k, 0.16, 0.12, 'sine');
      } else if (type === 'stretch') {
        if (phase === 'press') {
          burst(c, t, 0.12, 0.12, 350, 'lowpass', 1);
          var o = c.createOscillator(), lp = c.createBiquadFilter(), gg = c.createGain(), v = c.createOscillator(), vg = c.createGain();
          o.type = 'sawtooth'; o.frequency.value = 70 * k; lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = 6; gg.gain.value = 0.0001;
          v.frequency.value = 7; vg.gain.value = 6; v.connect(vg); vg.connect(o.frequency);
          o.connect(lp); lp.connect(gg); gg.connect(c.destination); o.start(); v.start();
          drone = { o: o, g: gg, lp: lp, v: v };
        } else if (phase === 'move' && drone) {
          drone.o.frequency.setTargetAtTime((70 + amt * 1.4) * k, t, 0.05);
          drone.lp.frequency.setTargetAtTime(300 + amt * 6, t, 0.05);
          drone.g.gain.setTargetAtTime(Math.min(0.13, 0.02 + amt / 700), t, 0.05);
          if (r < 0.35) burst(c, t, 0.04, 0.05, 900 + r * 900, 'bandpass', 3);
        } else if (phase === 'up') {
          if (drone) { var d0 = drone; drone = null; d0.g.gain.setTargetAtTime(0.0001, t, 0.03); setTimeout(function () { try { d0.o.stop(); d0.v.stop(); } catch (e) {} }, 300); }
          burst(c, t, 0.06, 0.35, 1200, 'bandpass', 0.9); tone(c, t, 320 * k, 70 * k, 0.16, 0.22, 'sine');
        }
      } else {
        if (phase === 'press') {
          var s = c.createBufferSource(); s.buffer = noiseBuf(c, 'white', 1);
          var bf = c.createBiquadFilter(); bf.type = 'bandpass'; bf.Q.value = 3; bf.frequency.setValueAtTime(350, t); bf.frequency.exponentialRampToValueAtTime(1400, t + 0.22);
          var ng = c.createGain(); ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(0.35, t + 0.02); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
          s.connect(bf); bf.connect(ng); ng.connect(c.destination); s.start(t); s.stop(t + 0.32);
          tone(c, t + 0.05, 140 * k, 230 * k, 0.12, 0.1, 'sine');
        } else if (phase === 'move') { burst(c, t, 0.08, 0.18, rnd(500, 1500), 'bandpass', 4); if (r < 0.5) tone(c, t, rnd(120, 220) * k, rnd(240, 360) * k, 0.08, 0.06, 'sine'); }
        else { burst(c, t, 0.18, 0.25, 2500, 'highpass', 0.7); for (var z = 0; z < 3; z++) tone(c, t + 0.05 + z * 0.06, rnd(600, 1000) * k, rnd(1200, 1800) * k, 0.05, 0.06, 'sine'); }
      }
    }
    function popNear(x, y) {
      var best = null, bd = 1e9;
      items.forEach(function (it) { if (!it.alive) return; var p = def(it.x, it.y), dd = Math.hypot(p.x - x, p.y - y); if (dd < bd) { bd = dd; best = it; } });
      if (!best) return;
      best.alive = false;
      var p = def(best.x, best.y), ring = el('circle', { cx: p.x, cy: p.y, r: best.r, fill: 'none', stroke: '#FFFFFF', 'stroke-width': 2 }, svg);
      if (!RM && ring.animate) ring.animate([{ r: best.r, opacity: 1 }, { r: best.r * 2.4, opacity: 0 }], { duration: 300 }).onfinish = function () { ring.remove(); }; else setTimeout(function () { ring.remove(); }, 200);
      setTimeout(function () { best.alive = true; render(); }, 1600);
    }
    function splashDrops(x, y, n) {
      if (RM) return;
      for (var i = 0; i < n; i++) dropList.push({ x: x, y: y, vx: rnd(-3.5, 3.5), vy: rnd(-6, -2), life: 40, el: el('circle', { r: rnd(3, 6), fill: color }, drops) });
    }
    function local(e) { var m = svg.getScreenCTM(); return new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); }
    function press(x, y) {
      held = true; st.gx = x; st.gy = y; st.tsq = type === 'stretch' ? 0.1 : 0.24; st.tdx = 0; st.tdy = 0;
      if (type === 'crunch') items.forEach(function (it) { it.j = 3; });
      if (type === 'pop') popNear(x, y);
      if (type === 'splash') splashDrops(x, y - 10, 4);
      speak(T().words[0]); snd('press'); buzz(); kick();
    }
    function release() {
      held = false; st.tdx = 0; st.tdy = 0; st.tsq = 0;
      if (type === 'crunch') items.forEach(function (it) { it.j = 1.5; });
      if (type === 'splash') splashDrops(st.gx + st.dx, st.gy + st.dy, 7);
      if (type === 'splash' || type === 'stretch') { st.vsq = -0.08; }
      speak(T().words[2]); snd('up'); kick();
    }
    g.addEventListener('pointerdown', function (e) {
      if (grab) return; e.preventDefault(); forceAc();
      var p = local(e); grab = { id: e.pointerId, x: p.x, y: p.y };
      try { g.setPointerCapture(e.pointerId); } catch (x) {}
      g.style.cursor = 'grabbing'; press(p.x, p.y);
    });
    g.addEventListener('pointermove', function (e) {
      if (!grab || e.pointerId !== grab.id) return;
      var p = local(e), M = T().max, dx = p.x - grab.x, dy = p.y - grab.y, L = Math.hypot(dx, dy), f = L > M ? M / L : 1;
      if (type !== 'stretch' && L > M) f = (M + (L - M) * 0.15) / L;
      st.tdx = dx * f; st.tdy = dy * f;
      st.tsq = Math.max(0, (type === 'stretch' ? 0.1 : 0.24) * (1 - L / 30));
      kick();
      var now = Date.now(), gap = type === 'stretch' ? 50 : type === 'squish' ? 260 : type === 'splash' ? 140 : 90;
      if (L > 6 && now - lastMove > gap) {
        lastMove = now; speak(T().words[1]); snd('move', Math.hypot(st.tdx, st.tdy));
        if (type === 'crunch') items.forEach(function (it) { it.j = 2; });
        if (type === 'pop' && Math.random() < 0.5) popNear(p.x, p.y);
      }
    });
    function end(e) { if (!grab || (e && e.pointerId !== grab.id)) return; grab = null; g.style.cursor = 'grab'; release(); }
    g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
    g.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); forceAc(); press(130, 100); } });
    g.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') release(); });

    function group(name, fn) {
      var bs = [].slice.call(root.querySelectorAll('[data-group="' + name + '"] button'));
      bs.forEach(function (b) { b.addEventListener('click', function () { bs.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); fn(b.dataset.v, b); }); });
    }
    var cg = root.querySelector('[data-group="color"]');
    SWATCH.forEach(function (s, i) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'rf-sw'; b.dataset.v = s[1];
      b.style.background = s[1]; b.setAttribute('aria-label', s[0]); b.setAttribute('aria-pressed', i === 0 ? 'true' : 'false'); cg.appendChild(b);
    });
    group('type', function (v) { type = v; desc.textContent = SL[v].desc; makeItems(); render(); forceAc(); snd('press'); speak(SL[v].words[0]); });
    group('size', function (v) { size = v; svg.style.maxWidth = v === 'mini' ? '45%' : 'min(100%, 560px)'; });
    group('color', function (v) { color = v; render(); });
    desc.textContent = SL[type].desc; makeItems(); render();
  }

  function go() {
    var p = document.querySelector('[data-try="paper"]'); if (p) Paper(p);
    var sl = document.querySelector('[data-try="slime"]'); if (sl) Slime(sl);
    var d = document.querySelector('[data-try="dice"]'); if (d) Dice(d);
    var a = document.querySelector('[data-try="aqua"]'); if (a) Aquarium(a);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
