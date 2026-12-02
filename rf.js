(function(){
  function unlock(){
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    if (window.__rfSound === false) return;
    var A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    try {
      var c = window.__rfCtx; if (!c) { c = new A(); window.__rfCtx = c; }
      if (c.state !== 'running') {
        c.resume();
        var b = c.createBuffer(1, 1, 22050), s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0);
      }
    } catch (e) {}
  }
  ['touchend', 'pointerup', 'click', 'keydown'].forEach(function (ev) { document.addEventListener(ev, unlock, true); });
})();
(function(){
class DCLogic{
  constructor(props){this.props=props||{};this.state={};this._r=null;}
  setState(s){Object.assign(this.state,s);if(this._r)this._r();}
}


class BlobLogic extends DCLogic {
  get K() {
    if (!this._k) this._k = { target: [0,0,0,0], vel: [0,0,0,0], cur: [0,0,0,0], grab: null, frame: 0, hover: false, timer: 0, last: 0 };
    return this._k;
  }
  kind() { return this.props.kind || 'squishy'; }
  words() {
    const w = {
      squishy: { hover: "Psst... I'm squishy.", press: 'Squish!', move: 'Wheee!', up: 'Boop.' },
      crunch: { hover: 'Crunchy.', press: 'Crunch!', move: 'Crrrk!', up: 'Pop.' },
      bubble: { hover: 'Bubbly.', press: 'Blub!', move: 'Bloop!', up: 'Pop.' },
      clay: { hover: 'Mushy.', press: 'Mush.', move: 'Mmm.', up: 'Plop.' }
    };
    return w[this.kind()] || w.squishy;
  }
  ac() {
    if (window.__rfSound === false) return null;
    let c = window.__rfCtx;
    if (!c) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) { c = new AC(); window.__rfCtx = c; }
      } catch (x) {}
    }
    if (!c) return null;
    if (c.state === 'suspended') { try { c.resume(); } catch (x) {} }
    return c;
  }
  tone(c, t, f0, f1, dur, vol, type, lp) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.015, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    if (lp) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = lp;
      g.connect(f); f.connect(c.destination);
    } else g.connect(c.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  noise(c, t, dur, vol, freq, type, q) {
    if (!window.__rfNoise || window.__rfNoise.sampleRate !== c.sampleRate) {
      const n = Math.floor(c.sampleRate * 0.4);
      const b = c.createBuffer(1, n, c.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      window.__rfNoise = b;
    }
    const s = c.createBufferSource();
    s.buffer = window.__rfNoise;
    const f = c.createBiquadFilter();
    f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(c.destination);
    s.start(t); s.stop(t + dur + 0.02);
  }
  sound(phase) {
    try {
      const c = this.ac();
      if (!c) return;
      const t = c.currentTime, kind = this.kind(), r = Math.random();
      if (kind === 'crunch') {
        if (phase === 'press') {
          for (let n = 0; n < 5; n++) this.noise(c, t + n * 0.022, 0.03, 0.35, 2500 + n * 400, 'bandpass', 1.2);
          this.tone(c, t, 200, 90, 0.1, 0.08, 'triangle', 800);
        } else if (phase === 'move') {
          this.noise(c, t, 0.03, 0.22, 2000 + r * 2500, 'bandpass', 1.2);
        } else {
          this.noise(c, t, 0.05, 0.4, 3500, 'bandpass', 1);
          this.tone(c, t, 160, 70, 0.1, 0.1, 'triangle', 700);
        }
      } else if (kind === 'bubble') {
        if (phase === 'press') {
          this.tone(c, t, 260, 720, 0.14, 0.2, 'sine');
          this.tone(c, t + 0.05, 420, 900, 0.1, 0.1, 'sine');
        } else if (phase === 'move') {
          const f = 350 + r * 500;
          this.tone(c, t, f, f * 1.8, 0.09, 0.14, 'sine');
        } else {
          this.tone(c, t, 900, 260, 0.09, 0.2, 'sine');
          this.noise(c, t, 0.03, 0.1, 4000, 'highpass', 0.7);
        }
      } else if (kind === 'clay') {
        if (phase === 'press') {
          this.tone(c, t, 130, 65, 0.2, 0.28, 'sine', 420);
          this.noise(c, t, 0.12, 0.18, 300, 'lowpass', 0.7);
        } else if (phase === 'move') {
          this.tone(c, t, 95 + r * 20, 80, 0.12, 0.1, 'sine', 350);
        } else {
          this.tone(c, t, 170, 85, 0.14, 0.22, 'sine', 500);
        }
      } else {
        if (phase === 'press') this.tone(c, t, 380, 140, 0.18, 0.18, 'sine');
        else if (phase === 'move') this.tone(c, t, 260, 420, 0.12, 0.1, 'sine');
        else this.tone(c, t, 180, 520, 0.2, 0.2, 'sine');
      }
    } catch (x) {}
  }
  reduced() {
    return false;
  }
  set(v) {
    const k = this.K;
    k.target = this.reduced() ? [0,0,0,0] : v;
    if (!k.frame) k.frame = requestAnimationFrame(() => this.tick());
  }
  tick() {
    const k = this.K;
    k.frame = 0;
    let active = false;
    for (let i = 0; i < 4; i++) {
      k.vel[i] = (k.vel[i] + (k.target[i] - k.cur[i]) * 0.19) * 0.70;
      k.cur[i] += k.vel[i];
      if (Math.abs(k.target[i] - k.cur[i]) + Math.abs(k.vel[i]) > 0.015) active = true;
      else { k.cur[i] = k.target[i]; k.vel[i] = 0; }
    }
    this.setState({ cur: k.cur.slice() });
    if (active) k.frame = requestAnimationFrame(() => this.tick());
  }
  say(t) {
    clearTimeout(this.K.timer);
    this.setState({ say: t });
  }
  local(e) {
    const m = e.currentTarget.getScreenCTM();
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  }
  reset() {
    this.K.grab = null;
    this.set([0,0,0,0]);
  }
  componentWillUnmount() {
    const k = this.K;
    if (k.frame) cancelAnimationFrame(k.frame);
    clearTimeout(k.timer);
  }
  renderVals() {
    const base = 'M43 77 C25 53 48 31 73 40 C90 18 121 13 133 42 C148 55 156 78 135 94 C114 111 93 94 77 103 C51 114 28 94 43 77Z';
    const re = /-?\d+(?:\.\d+)?/g;
    const nums = base.match(re).map(Number);
    const cur = (this.state && this.state.cur) || [0,0,0,0];
    const [l, r, dy, sq] = cur;
    let i = 0;
    const blobD = base.replace(re, () => {
      const j = i++;
      const x = nums[j - j % 2], y = nums[j - j % 2 + 1];
      const wl = Math.exp(-((x - 35) ** 2 / 900 + (y - 75) ** 2 / 1500));
      const wr = Math.exp(-((x - 145) ** 2 / 900 + (y - 75) ** 2 / 1500));
      return (j % 2 ? y + dy * (wl + wr) + sq * (105 - y) : x + l * wl + r * wr + sq * (x - 95) * 0.53).toFixed(3);
    });
    const text = (this.state && this.state.say) || '';
    const clamp = (v, a, z) => Math.max(a, Math.min(z, v));
    const k = this.K;
    const W = this.words();
    const framed = this.props.framed === true || this.props.framed === 'true';
    return {
      vb: framed ? '0 0 180 140' : '16 6 140 116',
      frameOp: framed ? 1 : 0,
      focusOp: this.state && this.state.focus ? 1 : 0,
      fill: this.props.fill || '#E57598',
      label: 'Squish the blob. Press Space or Enter, or drag with a pointer.',
      blobD,
      eye1x: (88 + (l + r) * 0.08).toFixed(3),
      eye2x: (106 + (l + r) * 0.08).toFixed(3),
      eyeY: (62 + dy * 0.12 + sq * 43).toFixed(3),
      say: text,
      sayOpacity: text ? 1 : 0,
      onFocus: (e) => { try { if (e.currentTarget.matches(':focus-visible')) this.setState({ focus: true }); } catch (x) {} },
      onEnter: (e) => {
        k.hover = true;
        if (!k.grab && e.pointerType === 'mouse') { this.set([0,0,0,0.045]); this.say(W.hover); }
      },
      onDown: (e) => {
        if (k.grab) return;
        e.preventDefault();
        const t = e.currentTarget;
        try { t.focus({ preventScroll: true }); } catch (x) {}
        this.setState({ focus: false });
        const p = this.local(e);
        k.grab = { id: e.pointerId, x: p.x, y: p.y, side: p.x < 80 ? -1 : p.x > 110 ? 1 : 0 };
        try { t.setPointerCapture(e.pointerId); } catch (x) {}
        t.style.cursor = 'grabbing';
        this.set([0,0,0,0.28]);
        this.say(W.press);
        this.sound('press');
        try { if (navigator.vibrate) navigator.vibrate(8); } catch (x) {}
      },
      onMove: (e) => {
        const g = k.grab;
        if (!g || e.pointerId !== g.id) return;
        const p = this.local(e);
        const dx = clamp((p.x - g.x) * 0.85, -23, 23);
        const dY = clamp((p.y - g.y) * 0.55, -18, 18);
        const side = g.side || (Math.abs(dx) > 4 ? Math.sign(dx) : 0);
        this.set([side < 0 ? dx : 0, side > 0 ? dx : 0, dY, clamp(0.28 * (1 - Math.min(1, Math.hypot(dx, dY) / 14)) + dY * 0.009, -0.18, 0.36)]);
        if (Math.hypot(p.x - g.x, p.y - g.y) > 5) {
          this.say(W.move);
          const now = Date.now();
          if (now - k.last > (this.kind() === 'squishy' ? 400 : 90)) { k.last = now; this.sound('move'); }
        }
      },
      onUp: (e) => {
        e.currentTarget.style.cursor = 'grab';
        this.reset();
        this.say(W.up);
        this.sound('up');
        k.timer = setTimeout(() => this.say(e.pointerType === 'mouse' && k.hover ? W.hover : ''), 650);
      },
      onCancel: (e) => { e.currentTarget.style.cursor = 'grab'; this.reset(); this.say(''); },
      onLeave: () => { k.hover = false; if (!k.grab) { this.reset(); this.say(''); } },
      onKeyDown: (e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          if (!e.repeat) { this.set([0,0,0,0.28]); this.say(W.press); this.sound('press'); }
        }
      },
      onKeyUp: (e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          this.reset();
          this.say(W.up);
          this.sound('up');
          k.timer = setTimeout(() => this.say(''), 650);
        }
      },
      onBlur: () => { this.reset(); this.say(''); this.setState({ focus: false }); }
    };
  }
}

class PageLogic extends DCLogic {
  renderVals() {
    const on = !(this.state && this.state.sound === false);
    return {
      soundPressed: on ? 'true' : 'false',
      soundLabel: on ? 'Sound on' : 'Sound off',
      onToggleSound: () => {
        const next = !on;
        window.__rfSound = next;
        if (next) {
          try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (AC && !window.__rfCtx) window.__rfCtx = new AC();
            const c = window.__rfCtx;
            if (c) {
              if (c.state === 'suspended') c.resume();
              const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
              o.frequency.setValueAtTime(180, t);
              o.frequency.exponentialRampToValueAtTime(520, t + 0.12);
              g.gain.setValueAtTime(0.0001, t);
              g.gain.exponentialRampToValueAtTime(0.18, t + 0.015);
              g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
              o.connect(g); g.connect(c.destination);
              o.start(t); o.stop(t + 0.22);
            }
          } catch (x) {}
        }
        this.setState({ sound: next });
      }
    };
  }
}

var NS='http://www.w3.org/2000/svg';
function el(n,a,p){var e=document.createElementNS(NS,n);for(var k in a)e.setAttribute(k,a[k]);if(p)p.appendChild(e);return e;}
function mountBlob(host){
  var L=new BlobLogic({fill:host.dataset.fill,kind:host.dataset.kind,framed:host.dataset.framed==='true'});
  host.style.cssText='width:100%;display:flex;flex-direction:column;align-items:center;color:#292D43';
  var svg=el('svg',{style:'width:100%;height:auto;overflow:visible'});
  var fr=el('path',{d:'M29 18 H12 V119 H29 M151 18 H168 V119 H151',stroke:'#7AE1CB','stroke-width':'7','stroke-linecap':'round',fill:'none'},svg);
  var fo=el('rect',{x:21,y:9,width:130,height:110,rx:26,fill:'none',stroke:'#292D43','stroke-width':'2.5','stroke-dasharray':'6 6'},svg);
  var g=el('g',{tabindex:'0',role:'button',style:'cursor:grab;touch-action:none;outline:none;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none'},svg);
  var path=el('path',{},g),e1=el('ellipse',{rx:4,ry:6.5,fill:'#292D43'},g),e2=el('ellipse',{rx:4,ry:6.5,fill:'#292D43'},g);
  host.appendChild(svg);
  var p=document.createElement('p');p.setAttribute('aria-hidden','true');
  p.style.cssText='margin:6px 0 0;height:22px;font-size:15px;font-weight:600;line-height:22px';
  host.appendChild(p);
  var V;
  function render(){
    V=L.renderVals();
    svg.setAttribute('viewBox',V.vb);
    fr.setAttribute('stroke-opacity',V.frameOp);fo.setAttribute('stroke-opacity',V.focusOp);
    g.setAttribute('aria-label',V.label);
    path.setAttribute('d',V.blobD);path.setAttribute('fill',V.fill);
    e1.setAttribute('cx',V.eye1x);e2.setAttribute('cx',V.eye2x);e1.setAttribute('cy',V.eyeY);e2.setAttribute('cy',V.eyeY);
    p.textContent=V.say;p.style.opacity=V.sayOpacity;
  }
  L._r=render;
  var map={focus:'onFocus',pointerenter:'onEnter',pointerdown:'onDown',pointermove:'onMove',pointerup:'onUp',pointercancel:'onCancel',pointerleave:'onLeave',keydown:'onKeyDown',keyup:'onKeyUp',blur:'onBlur'};
  Object.keys(map).forEach(function(ev){g.addEventListener(ev,function(e){V[map[ev]](e);},{passive:false});});
  render();
}
function mountPage(){
  var L=new PageLogic({});
  var btns=[].slice.call(document.querySelectorAll('[data-sound-toggle]'));
  function render(){
    var V=L.renderVals();
    btns.forEach(function(b){b.setAttribute('aria-pressed',V.soundPressed);b.textContent=V.soundLabel;b._h=V.onToggleSound;});
  }
  L._r=render;
  btns.forEach(function(b){b.addEventListener('click',function(){b._h();});});
  render();
}
function go(){
  [].slice.call(document.querySelectorAll('.rf-blob')).forEach(mountBlob);
  mountPage();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go();
})();
