/*
 * Animated Code Monster, drawn from i/monster2.svg.
 *
 *   var monster = CodeMonsterAnimator.mount(element, { idle: 'breathing', blinks: true });
 *   monster.play('bounce').then(function () { ... });   // one-shot, then back to idle
 *   monster.play('thinking', { duration: 4 });           // seconds; Infinity keeps it going
 *   monster.setIdle('sleepy');                           // what it does when nothing else plays
 *   monster.blink();
 *   monster.set({ speed: 1.2, intensity: 0.8, blinks: false });
 *   monster.destroy();
 *
 * Animations: breathing, blinking, thinking, looking, sleepy, bounce, fidget.
 * Switching between them blends the pose, so nothing snaps.
 */
(function (global) {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';

  var ANIMATIONS = [
    { id: 'breathing', name: 'Breathing', once: 3.6 },
    { id: 'blinking', name: 'Blinking', once: 3 },
    { id: 'thinking', name: 'Thinking', once: 7.9 },
    { id: 'looking', name: 'Looking around', once: 6 },
    { id: 'sleepy', name: 'Sleepy', once: 7.5 },
    { id: 'bounce', name: 'Happy bounce', once: 2.3 },
    { id: 'fidget', name: 'Ear wiggle', once: 3 },
  ];
  var ONCE = {};
  ANIMATIONS.forEach(function (a) { ONCE[a.id] = a.once; });

  var BLEND = 0.35;
  var reducedQuery = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  // ---------- easing ----------
  var clamp01 = function (u) { return Math.max(0, Math.min(1, u)); };
  var eio = function (u) { return 0.5 - 0.5 * Math.cos(Math.PI * clamp01(u)); };
  var eOutCubic = function (u) { return 1 - Math.pow(1 - clamp01(u), 3); };
  var eOutBack = function (u) { u = clamp01(u); var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); };
  var lerp = function (a, b, u) { return a + (b - a) * u; };
  var rand = function (a, b) { return a + Math.random() * (b - a); };
  var wave = function (t, period, phase) { return (1 - Math.cos(2 * Math.PI * (t / period - (phase || 0)))) / 2; };

  // ---------- art ----------
  var artCache = {};
  function loadArt(src) {
    if (!artCache[src]) {
      artCache[src] = fetch(src).then(function (r) { return r.text(); }).then(function (text) {
        var root = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
        var defs = root.querySelector('defs');
        var els = Array.prototype.filter.call(root.children, function (e) { return e.tagName !== 'defs'; });
        return { defs: defs, els: els };
      });
    }
    return artCache[src];
  }

  var SKELETON =
    '<defs>' +
      '<clipPath id="bigClip"><circle cx="98.13" cy="60.25" r="12.99"/></clipPath>' +
      '<clipPath id="smallClip"><circle cx="69.65" cy="68.4" r="4.9"/></clipPath>' +
      '<clipPath id="smallLidClip"><circle cx="69" cy="68.4" r="5.45"/><circle cx="70.3" cy="68.2" r="5.25"/></clipPath>' +
      '<linearGradient id="lidBig" gradientUnits="userSpaceOnUse" x1="0" y1="44" x2="0" y2="74"><stop offset="0" stop-color="#4db8de"/><stop offset="1" stop-color="#3a9fd0"/></linearGradient>' +
      '<linearGradient id="lidSmall" gradientUnits="userSpaceOnUse" x1="0" y1="62" x2="0" y2="74"><stop offset="0" stop-color="#3fa7d5"/><stop offset="1" stop-color="#3393c9"/></linearGradient>' +
    '</defs>' +
    '<g data-p="shadow"></g>' +
    '<g data-p="all">' +
      '<g data-p="legs"></g>' +
      '<g data-p="upper">' +
        '<g data-p="armL"></g>' +
        '<g data-p="armR"></g>' +
        '<g data-p="head">' +
          '<g data-p="earL"></g>' +
          '<g data-p="earR"></g>' +
          '<g data-p="body"></g>' +
          '<g data-p="face">' +
            '<g data-p="socket"></g>' +
            '<g data-p="brow"></g>' +
            '<g data-p="eyeBig"></g>' +
            '<g clip-path="url(#bigClip)"><g data-p="lookBig"></g></g>' +
            '<g clip-path="url(#bigClip)">' +
              '<g data-p="lidBigLo"><path fill="url(#lidBig)" d="M83 90 H113.5 V64.5 Q98.13 69 83 64.5 Z"/></g>' +
              '<g data-p="lidBigUp">' +
                '<path fill="url(#lidBig)" d="M83 10 H113.5 V64.5 Q98.13 69 83 64.5 Z"/>' +
                '<path fill="none" stroke="#1266b2" stroke-width="1.1" stroke-linecap="round" d="M84 64.6 Q98.13 69 112.5 64.6"/>' +
              '</g>' +
            '</g>' +
            '<g data-p="eyeSmall"></g>' +
            '<g clip-path="url(#smallClip)"><g data-p="lookSmall"></g></g>' +
            '<g clip-path="url(#smallLidClip)">' +
              '<g data-p="lidSmallLo"><path fill="url(#lidSmall)" d="M62 80 H77.5 V68.6 Q69.65 71.4 62 68.6 Z"/></g>' +
              '<g data-p="lidSmallUp">' +
                '<path fill="url(#lidSmall)" d="M62 50 H77.5 V68.6 Q69.65 71.4 62 68.6 Z"/>' +
                '<path fill="none" stroke="#1266b2" stroke-width="0.75" stroke-linecap="round" d="M63 68.7 Q69.65 71.4 76.5 68.7"/>' +
              '</g>' +
            '</g>' +
            '<g data-p="mouth"></g>' +
          '</g>' +
        '</g>' +
      '</g>' +
      '<g data-p="dots" fill="#ffffff" stroke="#1d78bc" stroke-width="1.1">' +
        '<g data-d="0"><circle cx="149" cy="-5" r="2.3"/></g>' +
        '<g data-d="1"><circle cx="159" cy="-16" r="3.3"/></g>' +
        '<g data-d="2"><circle cx="171" cy="-30" r="4.6"/></g>' +
      '</g>' +
      '<g data-p="zs" fill="#1d78bc" font-family="Arial, sans-serif" font-weight="700" text-anchor="middle">' +
        '<g data-z="0"><text font-size="12">z</text></g>' +
        '<g data-z="1"><text font-size="12">z</text></g>' +
      '</g>' +
    '</g>';

  // Element order in monster2.svg (defs and comments skipped).
  var SLOTS = {
    shadow: [0],
    legs: [1, 2, 3, 4, 5, 6, 7, 8],
    armL: [9],
    armR: [10],
    earL: [11, 12],
    earR: [13, 14],
    body: [15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26],
    socket: [27],
    brow: [28, 29],
    eyeBig: [30],
    lookBig: [31, 32, 33, 34],
    eyeSmall: [35, 36, 37],
    lookSmall: [38, 39, 40],
    mouth: [41, 42, 43],
  };

  var uid = 0;
  function createSvg() {
    var svg = document.createElementNS(NS, 'svg');
    // Wider than the art so the thought dots and "z"s have room.
    svg.setAttribute('viewBox', '-22 -44 217 228');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.overflow = 'visible';
    return svg;
  }

  function fillSvg(svg, art) {
    var prefix = 'cm' + (uid++) + '-';
    svg.innerHTML = SKELETON;
    var defs = svg.querySelector('defs');
    Array.prototype.forEach.call(art.defs.children, function (child) { defs.appendChild(document.importNode(child, true)); });
    Object.keys(SLOTS).forEach(function (slot) {
      var g = svg.querySelector('[data-p="' + slot + '"]');
      SLOTS[slot].forEach(function (i) { g.appendChild(document.importNode(art.els[i], true)); });
    });
    // Every id gets its own prefix so several monsters can share a page.
    Array.prototype.forEach.call(svg.querySelectorAll('*'), function (el) {
      if (el.id) el.id = prefix + el.id;
      ['fill', 'stroke', 'clip-path', 'mask'].forEach(function (attr) {
        var v = el.getAttribute(attr);
        if (v && v.indexOf('url(#') !== -1) el.setAttribute(attr, v.replace(/url\(#([^)]+)\)/g, 'url(#' + prefix + '$1)'));
      });
      var href = el.getAttribute('href');
      if (href && href.charAt(0) === '#') el.setAttribute('href', '#' + prefix + href.slice(1));
    });
    var parts = {};
    Array.prototype.forEach.call(svg.querySelectorAll('[data-p]'), function (g) { parts[g.getAttribute('data-p')] = g; });
    parts.dots = Array.prototype.slice.call(svg.querySelectorAll('[data-d]'));
    parts.zs = Array.prototype.slice.call(svg.querySelectorAll('[data-z]'));
    return parts;
  }

  // ---------- pose ----------
  function neutral() {
    return {
      shX: 0, shS: 1, shO: 1,
      allX: 0, allY: 0, allR: 0, allSX: 1, allSY: 1,
      upX: 0, upY: 0, upR: 0, upSX: 1, upSY: 1,
      armL: 0, armR: 0, armRY: 0,
      headX: 0, headY: 0, headR: 0,
      earL: 0, earR: 0,
      faceX: 0, faceY: 0,
      browY: 0, browR: 0,
      lookX: 0, lookY: 0,
      lidB: 0, lidS: 0,
      dots: null, zs: null,
    };
  }

  function fadeDots(dots, k) {
    return dots && dots.map(function (d) { return { s: d.s * k, bob: d.bob }; });
  }
  function fadeZs(zs, k) {
    return zs && zs.map(function (z) { return { x: z.x, y: z.y, s: z.s, o: z.o * k }; });
  }
  function mixPose(a, b, k) {
    var out = {};
    for (var key in b) if (typeof b[key] === 'number') out[key] = lerp(a[key], b[key], k);
    out.dots = b.dots ? (a.dots ? b.dots.map(function (d, i) { return { s: lerp(a.dots[i].s, d.s, k), bob: d.bob }; }) : fadeDots(b.dots, k)) : fadeDots(a.dots, 1 - k);
    out.zs = b.zs ? (a.zs ? b.zs : fadeZs(b.zs, k)) : fadeZs(a.zs, 1 - k);
    return out;
  }

  var sc = function (sx, sy, cx, cy) { return 'translate(' + cx + ' ' + cy + ') scale(' + sx + ' ' + sy + ') translate(' + -cx + ' ' + -cy + ')'; };

  function breathe(p, t, A, period, depth) {
    period = period || 3.6;
    var d = A * (depth == null ? 1 : depth);
    var br = wave(t, period);
    var lag = wave(t, period, 0.07);
    var earLag = wave(t, period, 0.12);
    p.upY -= 1.4 * br * d;
    p.upSY *= 1 + 0.014 * br * d;
    p.upSX *= 1 - 0.005 * br * d;
    p.armL += 1.6 * lag * d;
    p.armR -= 1.6 * lag * d;
    p.earL -= 2 * earLag * d;
    p.earR += 2 * earLag * d;
    p.shS *= 1 - 0.025 * br * d;
  }

  // ---------- animations ----------
  // Each one writes the pose for time t (seconds since it started) into p.
  var ANIMATION_FNS = {
    breathing: function (I, p, t, A) {
      breathe(p, t, A);
    },

    blinking: function (I, p, t, A) {
      breathe(p, t, A);
    },

    thinking: function (I, p, t, A, Ac) {
      breathe(p, t, A, 4.4, 0.8);
      var C = 9;
      var c = t % C;
      var k = c < 1.4 ? eio(c / 1.4) : c < 6.4 ? 1 : c < 7.8 ? 1 - eio((c - 6.4) / 1.4) : 0;
      if (I.crossed(C, 0.9)) I.blink(0.18);
      if (I.crossed(C, 7.0)) I.blink(0.17);
      var wander = Math.sin(t * 1.3) * 0.4 * k;
      p.lookX += (3.1 * k + wander) * Ac;
      p.lookY += (-3.3 * k + Math.cos(t * 0.9) * 0.25 * k) * Ac;
      p.browY += -1.7 * k * A;
      p.browR += -3.5 * k * A;
      p.headR += (2.6 * k + Math.sin((2 * Math.PI * t) / 4.5) * 0.6 * k) * A;
      p.armR += 7 * k * A;
      p.armRY += -2.6 * k * A;
      p.dots = [0, 1, 2].map(function (i) {
        var a = 1.5 + 0.45 * i;
        var s = 0;
        if (c >= a && c < a + 0.45) s = eOutBack((c - a) / 0.45);
        else if (c >= a + 0.45 && c < 6.4) s = 1;
        else if (c >= 6.4 && c < 6.9) s = 1 - eio((c - 6.4) / 0.5);
        return { s: s, bob: Math.sin(t * 2.2 + i * 1.1) * 0.9 };
      });
    },

    looking: function (I, p, t, A, Ac, dts) {
      breathe(p, t, A);
      if (t >= I.nextGlance) {
        var targets = [[-1, 0], [1, 0], [-0.75, -0.75], [0.8, -0.7], [0, -1], [0, 0], [0, 0], [-1, 0.25], [1, 0.2]];
        var next;
        do { next = targets[Math.floor(Math.random() * targets.length)]; } while (next[0] === I.gx && next[1] === I.gy);
        if (Math.hypot(next[0] - I.gx, next[1] - I.gy) > 1.1 && Math.random() < 0.4) I.blink(0.16);
        I.gx = next[0]; I.gy = next[1];
        I.nextGlance = t + (next[0] === 0 && next[1] === 0 ? rand(1.4, 2.6) : rand(0.9, 2));
      }
      var fe = 1 - Math.exp(-dts * 18);
      var fh = 1 - Math.exp(-dts * 3.2);
      I.ex += (I.gx - I.ex) * fe; I.ey += (I.gy - I.ey) * fe;
      I.hx += (I.gx - I.hx) * fh; I.hy += (I.gy - I.hy) * fh;
      p.lookX += I.ex * 3.4 * Ac;
      p.lookY += I.ey * 3.2 * Ac;
      p.faceX += I.hx * 1.9 * A;
      p.faceY += I.hy * 0.8 * A;
      p.headR += I.hx * 2.2 * A;
      p.headX += I.hx * 0.6 * A;
      p.browY += Math.min(0, I.hy) * 1.3 * A;
      p.armL += I.hx * 1.2 * A;
      p.armR += I.hx * 1.2 * A;
    },

    sleepy: function (I, p, t, A, Ac) {
      breathe(p, t, A, 5.2, 1.3);
      var base = 0.46 + 0.05 * Math.sin(t * 0.7);
      if (t >= I.nextDroop) {
        I.droops.push({ start: t, dur: rand(1.4, 2.2) });
        I.nextDroop = t + rand(3, 5.5);
      }
      I.droops = I.droops.filter(function (d) { return t < d.start + d.dur; });
      var droop = 0;
      I.droops.forEach(function (d) {
        var u = (t - d.start) / d.dur;
        droop = Math.max(droop, u < 0.4 ? eio(u / 0.4) : u < 0.6 ? 1 : 1 - eio((u - 0.6) / 0.4));
      });
      // a slow nod off, then a little jolt awake
      var C = 11;
      var c = t % C;
      var n = 0;
      if (c >= 4 && c < 6.3) n = eio((c - 4) / 2.3);
      else if (c >= 6.3 && c < 6.9) n = 1 - eOutBack((c - 6.3) / 0.6);
      var lid = Math.max(base + (1 - base) * droop, base + 0.5 * Math.max(0, n));
      p.lidB = lid;
      p.lidS = lid;
      p.upY += 2.2 * n * A;
      p.upSY *= 1 - 0.01 * n * A;
      p.headY += 1.4 * n * A;
      p.headR += -1.6 * n * A;
      p.earL += -(4 + 3 * n) * A;
      p.earR += (4 + 3 * n) * A;
      p.armL += -0.8 * n * A;
      p.armR += 0.8 * n * A;
      p.lookX += -0.6 * Ac;
      p.lookY += (1.6 + 0.8 * n) * Ac;
      p.browY += 1.2 * A;
      p.zs = [0, 1].map(function (j) {
        var u = ((t + j * 1.7) % 3.4) / 3.4;
        return {
          x: 136 + 22 * u + 3 * Math.sin(u * 6),
          y: 10 - 40 * u,
          s: 0.6 + 0.7 * u,
          o: Math.pow(Math.sin(Math.PI * u), 0.8),
        };
      });
    },

    bounce: function (I, p, t, A, Ac, dts) {
      breathe(p, t, A, 3, 0.5);
      var P = 1.15;
      var slot = Math.floor(t / P) % 3;
      var u = (t % P) / P;
      var h = 0, sq = 0, st = 0;
      if (slot < 2) {
        if (u < 0.14) sq = Math.sin((Math.PI * u) / 0.14) * 0.055;
        else if (u < 0.62) {
          var a = (u - 0.14) / 0.48;
          h = 4 * a * (1 - a);
          if (a < 0.3) st = Math.sin((Math.PI * a) / 0.3) * 0.04;
          else if (a > 0.7) st = Math.sin((Math.PI * (a - 0.7)) / 0.3) * 0.04;
        } else if (u < 0.8) sq = Math.sin((Math.PI * (u - 0.62)) / 0.18) * 0.075;
        else sq = -Math.sin((Math.PI * (u - 0.8)) / 0.2) * 0.015;
      }
      if (I.crossed(P, 0.64 * P) && Math.floor((t - 0.64 * P) / P) % 3 < 2) I.blink(0.13);
      var H = 9 * A;
      var y = h * H;
      var vy = dts > 0 ? (y - I.prevH) / dts : 0;
      I.prevH = y;
      var flap = I.stepSpring(Math.max(-14, Math.min(14, vy * 0.32)), dts);
      p.allY -= y;
      p.allSY *= 1 - sq * A + st * A;
      p.allSX *= 1 + sq * 0.9 * A - st * 0.6 * A;
      p.shS *= 1 - h * 0.22 * Ac;
      p.shO *= 1 - h * 0.35;
      p.earL += -flap;
      p.earR += flap;
      p.armL += flap * 0.35;
      p.armR -= flap * 0.35;
      p.lookY += -1.2 * Ac;
      p.browY += -1 * A;
    },

    fidget: function (I, p, t, A) {
      breathe(p, t, A, 3.8);
      var ws = Math.sin((2 * Math.PI * t) / 5.5);
      p.upX += 1.0 * ws * A;
      p.upR += 1.2 * ws * A;
      p.shX += 0.6 * ws * A;
      p.armL += 2.2 * Math.sin((2 * Math.PI * t) / 2.4) * A;
      p.armR += 2.2 * Math.sin((2 * Math.PI * t) / 2.4 + 0.9) * A;
      p.headR += 0.6 * ws * A;
      if (t >= I.nextTwitch) {
        var both = Math.random() < 0.15;
        var side = both ? 'b' : (Math.random() < 0.7 ? (I.lastSide === 'l' ? 'r' : 'l') : I.lastSide);
        I.lastSide = side === 'b' ? I.lastSide : side;
        I.twitches.push({ start: t, side: side, amp: rand(7, 11) });
        if (Math.random() < 0.25) I.blink(0.15);
        I.nextTwitch = t + rand(0.9, 2.6);
      }
      I.twitches = I.twitches.filter(function (w) { return t < w.start + 1.3; });
      I.twitches.forEach(function (w) {
        var tau = t - w.start;
        var ang = w.amp * A * Math.exp(-6 * tau) * Math.sin(2 * Math.PI * 5.5 * tau);
        if (w.side !== 'r') p.earL -= ang;
        if (w.side !== 'l') p.earR += ang;
      });
    },
  };

  // ---------- one shared frame loop ----------
  var live = [];
  var rafId = 0;
  var last = 0;
  function frame(now) {
    var dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    live.slice().forEach(function (m) { m._update(dt); });
    rafId = live.length ? requestAnimationFrame(frame) : 0;
  }
  function track(m) {
    live.push(m);
    if (!rafId) { last = performance.now(); rafId = requestAnimationFrame(frame); }
  }
  function untrack(m) {
    var i = live.indexOf(m);
    if (i !== -1) live.splice(i, 1);
  }

  // ---------- one monster ----------
  function Monster(container, options) {
    options = options || {};
    this.idle = ANIMATION_FNS[options.idle] ? options.idle : 'breathing';
    this.speed = options.speed == null ? 1 : options.speed;
    this.intensity = options.intensity == null ? 1 : options.intensity;
    this.blinks = options.blinks == null ? true : !!options.blinks;
    this.ignoreReducedMotion = !!options.ignoreReducedMotion;
    this.svg = createSvg();
    if (options.className) this.svg.setAttribute('class', options.className);
    container.appendChild(this.svg);
    this.parts = null;
    this.current = this.idle;
    this.once = null;
    this.lastPose = neutral();
    this.blendFrom = null;
    this._resetState();
    var self = this;
    this.ready = loadArt(options.src || 'i/monster2.svg').then(function (art) {
      if (self.destroyed) return self;
      self.parts = fillSvg(self.svg, art);
      self._apply(neutral());
      track(self);
      return self;
    });
  }

  Monster.prototype._resetState = function () {
    this.t = 0; this.prevT = 0;
    this.blinkList = []; this.nextBlink = rand(1, 3);
    this.droops = []; this.nextDroop = rand(1.5, 3);
    this.twitches = []; this.nextTwitch = rand(0.6, 1.4);
    this.gx = 0; this.gy = 0; this.ex = 0; this.ey = 0; this.hx = 0; this.hy = 0; this.nextGlance = 0.8;
    this.spring = { x: 0, v: 0 }; this.prevH = 0;
    this.lastSide = 'r';
  };

  Monster.prototype._switchTo = function (id) {
    this.blendFrom = this.lastPose;
    this.blendT = 0;
    this.current = id;
    this._resetState();
  };

  Monster.prototype._finishOnce = function (completed) {
    var once = this.once;
    if (!once) return;
    this.once = null;
    once.resolve(completed);
  };

  // Plays one animation, then returns to the idle one. Resolves true when it ran
  // to the end, false when something else interrupted it.
  Monster.prototype.play = function (id, opts) {
    if (!ANIMATION_FNS[id]) return Promise.reject(new Error('Unknown monster animation: ' + id));
    opts = opts || {};
    this._finishOnce(false);
    var self = this;
    var promise = new Promise(function (resolve) {
      self.once = { id: id, duration: opts.duration == null ? ONCE[id] : opts.duration, resolve: resolve };
    });
    this._switchTo(id);
    return promise;
  };

  Monster.prototype.setIdle = function (id) {
    if (!ANIMATION_FNS[id]) return this;
    this.idle = id;
    if (!this.once) this._switchTo(id);
    return this;
  };

  // Stops whatever one-shot is playing and goes back to idle.
  Monster.prototype.stop = function () {
    if (this.once) { this._finishOnce(false); this._switchTo(this.idle); }
    return this;
  };

  Monster.prototype.replay = function () {
    this._resetState();
    return this;
  };

  Monster.prototype.blink = function (dur) {
    this.blinkList.push({ start: this.t, dur: dur || rand(0.15, 0.21) });
    return this;
  };

  Monster.prototype.set = function (opts) {
    if (!opts) return this;
    if (opts.speed != null) this.speed = Number(opts.speed) || 1;
    if (opts.intensity != null) this.intensity = Number(opts.intensity);
    if (opts.blinks != null) this.blinks = !!opts.blinks;
    if (opts.ignoreReducedMotion != null) this.ignoreReducedMotion = !!opts.ignoreReducedMotion;
    if (opts.idle) this.setIdle(opts.idle);
    return this;
  };

  Monster.prototype.destroy = function () {
    this.destroyed = true;
    this._finishOnce(false);
    untrack(this);
    if (this.svg.parentNode) this.svg.parentNode.removeChild(this.svg);
  };

  // used by the animations
  Monster.prototype.crossed = function (period, at) {
    return Math.floor((this.prevT - at) / period) !== Math.floor((this.t - at) / period);
  };
  Monster.prototype._scheduleBlinks = function () {
    if (this.t >= this.nextBlink) {
      var dur = rand(0.15, 0.21);
      this.blink(dur);
      if (Math.random() < 0.22) this.blinkList.push({ start: this.t + dur + rand(0.07, 0.12), dur: rand(0.13, 0.17) });
      this.nextBlink = this.t + (Math.random() < 0.15 ? rand(0.7, 1.4) : rand(2.2, 5.6));
    }
  };
  Monster.prototype._blinkValue = function (t) {
    var v = 0;
    this.blinkList.forEach(function (b) {
      var u = (t - b.start) / b.dur;
      if (u <= 0 || u >= 1) return;
      v = Math.max(v, u < 0.38 ? eio(u / 0.38) : 1 - eOutCubic((u - 0.38) / 0.62));
    });
    return v;
  };
  Monster.prototype.stepSpring = function (target, dts, k, c) {
    k = k || 180; c = c || 10;
    var n = Math.max(1, Math.ceil(dts / 0.008));
    var h = dts / n;
    var s = this.spring;
    for (var i = 0; i < n; i++) {
      s.v += (-k * (s.x - target) - c * s.v) * h;
      s.x += s.v * h;
    }
    return s.x;
  };

  Monster.prototype._update = function (dt) {
    if (reducedQuery.matches && !this.ignoreReducedMotion) {
      this._finishOnce(true);
      this.lastPose = neutral();
      this._apply(this.lastPose);
      return;
    }
    var dts = dt * this.speed;
    this.prevT = this.t;
    this.t += dts;
    var t = this.t;
    var A = this.intensity;
    var p = neutral();
    ANIMATION_FNS[this.current](this, p, t, A, Math.min(A, 1.5), dts);

    if (this.blinks || this.current === 'blinking') this._scheduleBlinks();
    this.blinkList = this.blinkList.filter(function (b) { return t < b.start + b.dur + 0.1; });
    p.lidB = Math.max(p.lidB, this._blinkValue(t));
    p.lidS = Math.max(p.lidS, this._blinkValue(t - 0.04));

    if (this.blendFrom) {
      this.blendT += dt;
      var k = eio(this.blendT / BLEND);
      p = mixPose(this.blendFrom, p, k);
      if (k >= 1) this.blendFrom = null;
    }
    this.lastPose = p;
    this._apply(p);

    if (this.once && t >= this.once.duration) {
      this._finishOnce(true);
      this._switchTo(this.idle);
    }
  };

  Monster.prototype._apply = function (p) {
    var P = this.parts;
    if (!P) return;
    P.shadow.setAttribute('transform', 'translate(' + p.shX + ' 0) ' + sc(p.shS, 1 - (1 - p.shS) * 0.5, 86.5, 173.37));
    P.shadow.setAttribute('opacity', p.shO.toFixed(3));
    P.all.setAttribute('transform', 'translate(' + p.allX + ' ' + p.allY + ') rotate(' + p.allR + ' 86.5 178) ' + sc(p.allSX, p.allSY, 86.5, 178));
    P.upper.setAttribute('transform', 'translate(' + p.upX + ' ' + p.upY + ') rotate(' + p.upR + ' 86 140) ' + sc(p.upSX, p.upSY, 86, 140));
    P.armL.setAttribute('transform', 'rotate(' + p.armL + ' 43 52)');
    P.armR.setAttribute('transform', 'translate(0 ' + p.armRY + ') rotate(' + p.armR + ' 127 50)');
    P.head.setAttribute('transform', 'translate(' + p.headX + ' ' + p.headY + ') rotate(' + p.headR + ' 86 125)');
    P.earL.setAttribute('transform', 'rotate(' + p.earL + ' 45 45)');
    P.earR.setAttribute('transform', 'rotate(' + p.earR + ' 125 45)');
    P.face.setAttribute('transform', 'translate(' + p.faceX + ' ' + p.faceY + ')');
    P.brow.setAttribute('transform', 'translate(0 ' + p.browY + ') rotate(' + p.browR + ' 88 42)');
    P.lookBig.setAttribute('transform', 'translate(' + p.lookX + ' ' + p.lookY + ')');
    P.lookSmall.setAttribute('transform', 'translate(' + p.lookX * 0.38 + ' ' + p.lookY * 0.38 + ')');
    var lb = clamp01(p.lidB), ls = clamp01(p.lidS);
    P.lidBigUp.setAttribute('transform', 'translate(0 ' + lerp(-21.5, 0, lb) + ')');
    P.lidBigLo.setAttribute('transform', 'translate(0 ' + lerp(10, 0, lb) + ')');
    P.lidSmallUp.setAttribute('transform', 'translate(0 ' + lerp(-8, 0, ls) + ')');
    P.lidSmallLo.setAttribute('transform', 'translate(0 ' + lerp(5.5, 0, ls) + ')');
    var DOTS = [[149, -5], [159, -16], [171, -30]];
    P.dots.forEach(function (g, i) {
      var d = p.dots ? p.dots[i] : null;
      if (!d || d.s <= 0.001) { g.setAttribute('opacity', '0'); return; }
      g.setAttribute('opacity', clamp01(d.s).toFixed(3));
      g.setAttribute('transform', 'translate(0 ' + d.bob + ') ' + sc(d.s, d.s, DOTS[i][0], DOTS[i][1]));
    });
    P.zs.forEach(function (g, i) {
      var z = p.zs ? p.zs[i] : null;
      if (!z || z.o <= 0.001) { g.setAttribute('opacity', '0'); return; }
      g.setAttribute('opacity', z.o.toFixed(3));
      g.setAttribute('transform', 'translate(' + z.x + ' ' + z.y + ') scale(' + z.s + ')');
    });
  };

  global.CodeMonsterAnimator = {
    animations: ANIMATIONS.map(function (a) { return { id: a.id, name: a.name }; }),
    mount: function (container, options) { return new Monster(container, options); },
  };
})(window);
