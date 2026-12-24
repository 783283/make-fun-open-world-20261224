/* main.js — engine of Salt & Signal: Atlas of the Drowned Post.
 *
 * One canvas, one continuous world. This file owns the loop, input,
 * actor rendering (rider, brass strider, sailboat, keepers, gloom-
 * mites, the Bell Guardian), landmarks and props, weather and the
 * day/night cycle, lantern-flare combat, and the title / pause /
 * atlas / win screens. Geography lives in worldMap.js, the task
 * chain in questLedger.js, travel rules in mountAndSail.js, the
 * gold route in routeRibbon.js and the HUD in minimapHud.js.
 *
 * Demo staging for screenshots: ?scene=cover|route|quest|boss
 * places the rider, quest step, weather and clock deterministically
 * so each shot is a real render of the game's own code.
 */
(function () {
  'use strict';
  var TP = window.TP;
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var W = 1280, H = 720;

  function fitCanvas() {
    var scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    canvas.style.width = Math.floor(W * scale) + 'px';
    canvas.style.height = Math.floor(H * scale) + 'px';
  }
  window.addEventListener('resize', fitCanvas); fitCanvas();

  /* ---------------- State ---------------- */
  var params = new URLSearchParams(window.location.search);
  var scene = params.get('scene') || '';
  TP.buildProps();

  var state = {
    mode: 'title',            // title | play | pause | map | win
    time: 0, dayT: 0.38,      // dayT 0..1, 0.38 ≈ mid-morning
    questStep: 0,
    ledger: TP.newLedger(),
    collectibles: TP.buildCollectibles(),
    travel: TP.newTravel(),
    player: {
      x: 620, y: 1840, dir: -Math.PI / 2, moving: false, walkPhase: 0,
      hearts: 5, maxHearts: 5, stamina: 100, flareCd: 0, hurtCd: 0
    },
    cam: { x: 0, y: 0 }, camOffset: { x: 0, y: 0 },
    keys: {}, mouse: { x: W / 2, y: H / 2, down: false },
    prompt: null, toast: '', toastUntil: 0,
    banner: '', bannerUntil: 0, arrival: '', arrivalUntil: 0,
    dialogue: null,           // {npc, line}
    districtId: 'gullhaven',
    weather: { kind: 'sun', label: 'Fair wind', until: 50 },
    flares: [], particles: [], mites: [],
    guardian: { x: 2900, y: 585, hp: 12, maxHp: 12, tollCd: 3, tollR: -1, phase: 0, calmed: false },
    demo: !!scene
  };
  state.ledger.startedAt = 0;

  /* Gloom-mites nest around unlit shrines and dark corners. */
  (function seedMites() {
    var rand = TP.rng(4242);
    TP.LANDMARKS.forEach(function (lm) {
      if (lm.kind !== 'shrine') return;
      for (var i = 0; i < 3; i++) {
        state.mites.push({
          x: lm.x + (rand() - 0.5) * 320, y: lm.y + (rand() - 0.5) * 320,
          hp: 2, phase: rand() * 6.28, homeX: lm.x, homeY: lm.y, flash: 0
        });
      }
    });
  })();

  function toast(msg, secs) {
    state.toast = msg; state.toastUntil = state.time + (secs || 3.4);
  }
  state.toast = ''; /* ledger writes state.toast directly; sync timer below */
  var lastToast = '';
  function showBanner(msg) {
    state.banner = msg; state.bannerUntil = state.time + 4.2;
    TP.sfx.delivery();
  }

  /* ---------------- Demo staging (screenshots) ---------------- */
  function stageScene(name) {
    var p = state.player;
    if (name === 'cover') {
      state.mode = 'title'; state.dayT = 0.72;      // golden dusk
      state.weather = { kind: 'sun', label: 'Golden dusk', until: 999 };
      p.x = 940; p.y = 1760; p.dir = -0.6;
      state.travel.strider.x = 896; state.travel.strider.y = 1804;
      state.travel.boat.x = 1080; state.travel.boat.y = 2030;
      state.ledger.shrinesLit = [true, false, false, false, false];
    } else if (name === 'route') {
      state.mode = 'play'; state.dayT = 0.42;
      state.questStep = 3; state.ledger.step = 3;
      state.ledger.done = ['wren', 'marsh', 'glass'];
      state.ledger.shrinesLit = [true, false, false, false, false];
      state.ledger.tideGlass = 3;
      state.districtId = 'cinderfall';
      p.x = 1460; p.y = 1876; p.dir = 0.06; p.moving = true; p.walkPhase = 2.2;
      state.travel.mode = 'strider';
      state.travel.strider.x = p.x; state.travel.strider.y = p.y;
      state.travel.strider.dir = p.dir; state.travel.strider.legPhase = 2.2;
      toast('Riding the brass strider — roads are fastest.', 999);
    } else if (name === 'quest') {
      state.mode = 'play'; state.dayT = 0.66;
      state.weather = { kind: 'rain', label: 'Marsh rain', until: 999 };
      state.questStep = 2; state.ledger.step = 2;
      state.ledger.done = ['wren', 'marsh'];
      state.ledger.shrinesLit = [true, false, false, false, false];
      state.ledger.tideGlass = 1;
      state.districtId = 'reedmarsh';
      p.x = 1036; p.y = 1038; p.dir = -0.5;
      state.travel.strider.x = 912; state.travel.strider.y = 1188;
      state.travel.strider.dir = -0.4;
      var sedge = TP.NPCS[1];
      state.dialogue = { npc: sedge, line: 1 };
      toast('Lantern lit — 1 of 5 shrines burn', 999);
    } else if (name === 'boss') {
      state.mode = 'play'; state.dayT = 0.78;
      state.weather = { kind: 'fog', label: 'Summit fog', until: 999 };
      state.questStep = 6; state.ledger.step = 6;
      state.ledger.done = ['wren', 'marsh', 'glass', 'dunes', 'atoll', 'vesper'];
      state.ledger.shrinesLit = [true, true, true, true, true];
      state.ledger.tideGlass = 6; state.ledger.stamps = 5;
      state.travel.hasGlider = true;
      p.x = 2708; p.y = 792; p.dir = -0.7; p.hearts = 4;
      state.districtId = 'vesper';
      state.travel.strider.x = 2552; state.travel.strider.y = 872;
      state.guardian.hp = 7; state.guardian.tollR = 215;
      state.mites = state.mites.filter(function (m) {
        return TP.dist(m.x, m.y, p.x, p.y) > 300;
      });
      state.flares.push({ x: 2796, y: 716, vx: 300, vy: -150, life: 0.8 });
      /* Frame the tall guardian whole: camera pulled south-west. */
      state.camOffset = { x: -110, y: -170 };
    }
    snapCamera();
  }

  /* ---------------- Input ---------------- */
  window.addEventListener('keydown', function (e) {
    TP.audioInit();
    var k = e.key.toLowerCase();
    state.keys[k] = true;
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(k) >= 0) e.preventDefault();
    if (state.mode === 'title' && (k === 'enter' || k === ' ')) startGame();
    else if (k === '0') toast(TP.audioToggleMute() ? 'Sound muted (0)' : 'Sound on (0)');
    else if ((k === 'p' || k === 'escape') && state.mode === 'play') state.mode = 'pause';
    else if ((k === 'p' || k === 'escape') && state.mode === 'pause') state.mode = 'play';
    else if (k === 'm' && state.mode === 'play') state.mode = 'map';
    else if ((k === 'm' || k === 'escape') && state.mode === 'map') state.mode = 'play';
    else if (state.mode === 'win' && k === 'enter') { state.mode = 'play'; toast('Free roam: finish the stamps and shrines.'); }
    else if (state.mode === 'play' && k === 'e') interact();
    else if (state.mode === 'play' && k === 'f') {
      var did = TP.toggleTravel(state);
      if (did) TP.sfx.mount();
      syncToast();
    } else if (state.mode === 'play' && k === ' ') {
      if (TP.tryGlide(state)) TP.sfx.flare();
      syncToast();
    }
  });
  window.addEventListener('keyup', function (e) { state.keys[e.key.toLowerCase()] = false; });
  canvas.addEventListener('mousemove', function (e) {
    var r = canvas.getBoundingClientRect();
    state.mouse.x = (e.clientX - r.left) * W / r.width;
    state.mouse.y = (e.clientY - r.top) * H / r.height;
  });
  canvas.addEventListener('mousedown', function () {
    TP.audioInit();
    state.mouse.down = true;
    if (state.mode === 'title') startGame();
    else if (state.mode === 'play') looseFlare();
  });
  window.addEventListener('mouseup', function () { state.mouse.down = false; });

  function startGame() {
    if (state.mode !== 'title') return;
    state.mode = 'play';
    state.player.x = 620; state.player.y = 1840;
    snapCamera();
    toast('Speak with Postmaster Wren — follow the gold route ribbon.', 5);
  }
  function syncToast() {
    if (state.toast !== lastToast) {
      lastToast = state.toast;
      state.toastUntil = state.time + 3.6;
    }
  }

  /* ---------------- Interaction ---------------- */
  function nearestInteractable() {
    var p = state.player, best = null, bd = 96;
    TP.NPCS.forEach(function (npc) {
      var d = TP.dist(p.x, p.y, npc.x, npc.y);
      if (d < bd) { bd = d; best = { kind: 'npc', npc: npc, label: 'E — talk to ' + npc.name }; }
    });
    TP.LANDMARKS.forEach(function (lm) {
      var d = TP.dist(p.x, p.y, lm.x, lm.y);
      if (lm.kind === 'shrine' && !state.ledger.shrinesLit[lm.shrine] && d < bd + 30) {
        bd = d; best = { kind: 'shrine', lm: lm, label: 'E — light the ' + lm.name };
      }
      if (lm.kind === 'bell' && d < bd + 40) {
        bd = d; best = { kind: 'bell', lm: lm, label: 'E — ring the Ninth Bell' };
      }
    });
    return best;
  }
  function interact() {
    if (state.dialogue) { advanceDialogue(); return; }
    var target = nearestInteractable();
    if (!target) return;
    if (target.kind === 'npc') {
      state.dialogue = { npc: target.npc, line: 0 };
      TP.sfx.talk();
      var banner = TP.ledgerEvent(state, 'talk', target.npc.id);
      if (banner) showBanner(banner);
    } else if (target.kind === 'shrine') {
      var b2 = TP.ledgerEvent(state, 'lightShrine', target.lm.shrine);
      TP.sfx.shrine();
      burst(target.lm.x, target.lm.y - 40, '#ffd76a', 42);
      if (target.lm.shrine === 4 && !state.travel.hasGlider) {
        state.travel.hasGlider = true;
        toast('Summit lantern lit! A paper glider rests here — Space to glide.', 5);
      }
      if (b2) showBanner(b2);
    } else if (target.kind === 'bell') {
      var b3 = TP.ledgerEvent(state, 'ringBell');
      if (state.ledger.bellRung) { TP.sfx.bell(); burst(target.lm.x, target.lm.y - 90, '#ffe9b0', 90); }
      if (b3) showBanner(b3);
    }
    syncToast();
  }
  function advanceDialogue() {
    var d = state.dialogue;
    d.line++;
    TP.sfx.talk();
    if (d.line >= d.npc.lines.length) state.dialogue = null;
  }

  /* ---------------- Combat: lantern flares ---------------- */
  function looseFlare() {
    var p = state.player;
    if (p.flareCd > 0 || state.dialogue) return;
    p.flareCd = 0.32;
    var wx = state.cam.x + state.mouse.x, wy = state.cam.y + state.mouse.y;
    var ang = Math.atan2(wy - p.y, wx - p.x);
    p.dir = ang;
    state.flares.push({
      x: p.x + Math.cos(ang) * 26, y: p.y - 18 + Math.sin(ang) * 26,
      vx: Math.cos(ang) * 560, vy: Math.sin(ang) * 560, life: 0.85
    });
    TP.sfx.flare();
  }
  function burst(x, y, color, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 190;
      state.particles.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
        life: 0.7 + Math.random() * 0.9, color: color, r: 2 + Math.random() * 3
      });
    }
  }

  /* ---------------- Update ---------------- */
  function snapCamera() {
    state.cam.x = TP.clamp(state.player.x - W / 2 + state.camOffset.x, 0, TP.WORLD_W - W);
    state.cam.y = TP.clamp(state.player.y - H / 2 + state.camOffset.y, 0, TP.WORLD_H - H);
  }
  function update(dt) {
    state.time += dt;
    if (!state.demo) {
      state.dayT = (state.dayT + dt / 300) % 1;   // five-minute day
      updateWeather(dt);
    }
    TP.audioMusicTick(state, dt);
    var p = state.player;
    p.flareCd = Math.max(0, p.flareCd - dt);
    p.hurtCd = Math.max(0, p.hurtCd - dt);

    if (state.mode === 'play' && !state.dialogue) updateMovement(dt);
    if (!state.demo) { TP.updateTravel(state, dt); updateFlares(dt); }
    /* Demo staging is a held tableau: enemies pose, they do not
     * maul the rider while the screenshot is being taken. */
    if (!state.demo) {
      updateMites(dt);
      updateGuardian(dt);
      updateCollectibles();
    }
    state.particles = state.particles.filter(function (pt) {
      pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 130 * dt;
      return pt.life > 0;
    });

    /* District arrival banner teaches the geography. */
    var district = TP.districtAt(p.x, p.y);
    if (district.id !== state.districtId && state.mode === 'play') {
      state.districtId = district.id;
      state.arrival = TP.ARRIVAL_LINES[district.id];
      state.arrivalUntil = state.time + 3.6;
    }
    /* Context prompt: dialogue > interactable > travel. */
    if (state.mode !== 'play') state.prompt = null;
    else if (state.dialogue) state.prompt = 'E — continue';
    else {
      var target = nearestInteractable();
      state.prompt = target ? target.label : TP.travelPrompt(state);
    }
    /* Camera eases after the rider, clamped to the world. */
    var tx = TP.clamp(p.x - W / 2 + state.camOffset.x, 0, TP.WORLD_W - W);
    var ty = TP.clamp(p.y - H / 2 + state.camOffset.y, 0, TP.WORLD_H - H);
    state.cam.x = TP.lerp(state.cam.x, tx, Math.min(1, dt * 5));
    state.cam.y = TP.lerp(state.cam.y, ty, Math.min(1, dt * 5));
    syncToast();
  }

  function updateMovement(dt) {
    var p = state.player, k = state.keys;
    var dx = (k.d || k.arrowright ? 1 : 0) - (k.a || k.arrowleft ? 1 : 0);
    var dy = (k.s || k.arrowdown ? 1 : 0) - (k.w || k.arrowup ? 1 : 0);
    p.moving = !!(dx || dy);
    if (!p.moving) {
      p.stamina = Math.min(100, p.stamina + dt * 16);
      return;
    }
    var len = Math.sqrt(dx * dx + dy * dy); dx /= len; dy /= len;
    p.dir = Math.atan2(dy, dx);
    var travel = TP.TRAVEL[state.travel.mode];
    var sprinting = (k.shift) && p.stamina > 1;
    if (sprinting) p.stamina = Math.max(0, p.stamina - dt * 26);
    else p.stamina = Math.min(100, p.stamina + dt * 9);
    var speed = sprinting ? travel.sprint : travel.speed;
    /* Axis-separated movement with terrain rules: slide along
     * coasts instead of sticking to them. */
    var nx = p.x + dx * speed * dt, ny = p.y + dy * speed * dt;
    var fx = TP.terrainFactor(state, nx, p.y);
    if (fx > 0) p.x = TP.clamp(p.x + dx * speed * fx * dt, 30, TP.WORLD_W - 30);
    var fy = TP.terrainFactor(state, p.x, ny);
    if (fy > 0) p.y = TP.clamp(p.y + dy * speed * fy * dt, 30, TP.WORLD_H - 30);
    p.walkPhase += dt * (sprinting ? 13 : 9);
  }

  function updateWeather(dt) {
    if (state.time < state.weather.until) return;
    var kinds = [
      { kind: 'sun', label: 'Fair wind' },
      { kind: 'rain', label: 'Passing rain' },
      { kind: 'fog', label: 'Sea fog' },
      { kind: 'sun', label: 'Clear skies' },
      { kind: 'wind', label: 'Salt wind' }
    ];
    state.weather = kinds[Math.floor(Math.random() * kinds.length)];
    state.weather.until = state.time + 42 + Math.random() * 30;
  }

  function updateFlares(dt) {
    state.flares = state.flares.filter(function (f) {
      f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt;
      if (Math.random() < 0.8) {
        state.particles.push({ x: f.x, y: f.y, vx: 0, vy: 20, life: 0.35, color: '#ffd76a', r: 2.4 });
      }
      var dead = f.life <= 0;
      state.mites.forEach(function (m) {
        if (!dead && TP.dist(f.x, f.y, m.x, m.y) < 34) {
          m.hp--; m.flash = 0.18; dead = true; TP.sfx.hit();
          burst(m.x, m.y, '#b7e3c8', 12);
          if (m.hp <= 0) { burst(m.x, m.y, '#8fd0a0', 26); toast('Gloom-mite shooed — the lamp breathes again.'); }
        }
      });
      var g = state.guardian;
      if (!dead && !g.calmed && TP.dist(f.x, f.y, g.x, g.y - 40) < 86) {
        g.hp--; dead = true; TP.sfx.hit();
        burst(f.x, f.y, '#ffe9b0', 18);
        if (g.hp <= 0) {
          g.calmed = true;
          TP.ledgerEvent(state, 'guardianCalmed');
          TP.sfx.shrine();
        } else {
          toast('The guardian shudders — ' + g.hp + ' flares to calm it.');
        }
        syncToast();
      }
      return !dead;
    });
    state.mites = state.mites.filter(function (m) { return m.hp > 0; });
  }

  function updateMites(dt) {
    var p = state.player;
    state.mites.forEach(function (m) {
      m.flash = Math.max(0, m.flash - dt);
      m.phase += dt * 3;
      var d = TP.dist(m.x, m.y, p.x, p.y);
      var tx, ty, sp;
      if (d < 300 && state.mode === 'play') { tx = p.x; ty = p.y; sp = 92; }
      else { tx = m.homeX + Math.sin(m.phase * 0.7) * 90; ty = m.homeY + Math.cos(m.phase * 0.9) * 70; sp = 40; }
      var dx = tx - m.x, dy = ty - m.y, len = Math.sqrt(dx * dx + dy * dy) || 1;
      m.x += dx / len * sp * dt; m.y += dy / len * sp * dt;
      if (d < 40 && p.hurtCd <= 0 && state.travel.mode !== 'sail') {
        p.hearts -= 0.5; p.hurtCd = 1.1; TP.sfx.hurt();
        burst(p.x, p.y - 20, '#e05252', 10);
        if (p.hearts <= 0) respawn();
      }
    });
  }
  function respawn() {
    var p = state.player;
    p.hearts = p.maxHearts; p.x = 620; p.y = 1840;
    state.travel.mode = 'foot';
    snapCamera();
    toast('Wren fishes you out of the harbour. The post goes on.', 5);
  }

  function updateGuardian(dt) {
    var g = state.guardian, p = state.player;
    g.phase += dt;
    if (g.calmed || state.mode !== 'play') { g.tollR = -1; return; }
    var d = TP.dist(p.x, p.y, g.x, g.y);
    if (d > 620) { g.tollR = -1; return; }
    g.tollCd -= dt;
    if (g.tollCd <= 0) {
      g.tollCd = 3.4; g.tollR = 10;
      TP.sfx.toll();
    }
    if (g.tollR >= 0) {
      g.tollR += dt * 215;
      /* The ring of sound hurts only while it passes over you:
       * step inside or outside the ring to stay safe. */
      if (Math.abs(d - g.tollR) < 26 && p.hurtCd <= 0) {
        p.hearts -= 1; p.hurtCd = 1.4; TP.sfx.hurt();
        burst(p.x, p.y - 20, '#e05252', 14);
        if (p.hearts <= 0) respawn();
      }
      if (g.tollR > 460) g.tollR = -1;
    }
  }

  function updateCollectibles() {
    if (state.mode !== 'play') return;
    var p = state.player;
    state.collectibles.forEach(function (c) {
      if (!c.taken && TP.dist(p.x, p.y, c.x, c.y) < 42) {
        c.taken = true;
        TP.sfx.gather();
        burst(c.x, c.y - 10, c.kind === 'stamp' ? '#f2c14e' : '#7fd4e8', 14);
        var banner = TP.ledgerEvent(state, 'gather', c.kind);
        if (banner) showBanner(banner);
        syncToast();
      }
    });
  }

  /* ---------------- Rendering ---------------- */
  function shadow(x, y, rx) {
    ctx.fillStyle = 'rgba(10,30,25,0.28)';
    ctx.beginPath(); ctx.ellipse(x, y, rx, rx * 0.34, 0, 0, Math.PI * 2); ctx.fill();
  }

  function drawProp(prop, cam, t) {
    var x = prop.x - cam.x, y = prop.y - cam.y, s = prop.s;
    if (x < -140 || x > W + 140 || y < -180 || y > H + 80) return;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    var sway = Math.sin(t * 1.3 + prop.seed * 9) * 2;
    switch (prop.kind) {
      case 'pine': case 'snowPine':
        shadow(0, 4, 20);
        ctx.fillStyle = '#5a4030'; ctx.fillRect(-3, -14, 6, 18);
        for (var i = 0; i < 3; i++) {
          ctx.fillStyle = prop.kind === 'snowPine' ? '#dce8ee' : (i % 2 ? '#2f6b3e' : '#357a46');
          ctx.beginPath();
          ctx.moveTo(-24 + i * 5, -12 - i * 20);
          ctx.lineTo(24 - i * 5, -12 - i * 20);
          ctx.lineTo(sway, -48 - i * 20);
          ctx.closePath(); ctx.fill();
        }
        break;
      case 'tree': case 'willow':
        shadow(0, 4, 24);
        ctx.fillStyle = '#6a4a30'; ctx.fillRect(-4, -22, 8, 26);
        ctx.fillStyle = prop.kind === 'willow' ? '#6fae6a' : '#4c9450';
        [[0, -44, 27], [-20, -30, 19], [20, -30, 19], [0, -26, 21]].forEach(function (c) {
          ctx.beginPath(); ctx.arc(c[0] + sway, c[1], c[2], 0, Math.PI * 2); ctx.fill();
        });
        ctx.fillStyle = 'rgba(255,220,130,0.8)';
        ctx.beginPath(); ctx.arc(-10 + sway, -48, 3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(12 + sway, -36, 3, 0, Math.PI * 2); ctx.fill();
        break;
      case 'palm':
        shadow(0, 4, 18);
        ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(6, -34, 14, -58); ctx.stroke();
        ctx.strokeStyle = '#3f9c5e'; ctx.lineWidth = 5;
        for (var f = 0; f < 6; f++) {
          var a = f / 6 * Math.PI * 2 + sway * 0.02;
          ctx.beginPath(); ctx.moveTo(14, -58);
          ctx.quadraticCurveTo(14 + Math.cos(a) * 26, -58 + Math.sin(a) * 12 - 8,
            14 + Math.cos(a) * 42, -58 + Math.sin(a) * 20 + 10);
          ctx.stroke();
        }
        break;
      case 'house':
        shadow(0, 6, 44);
        ctx.fillStyle = ['#f0e2c4', '#e8d3ae', '#dfe6da'][Math.floor(prop.seed * 3)];
        ctx.fillRect(-34, -44, 68, 48);
        ctx.fillStyle = ['#b5542c', '#8a4a5a', '#3f6b7a'][Math.floor(prop.seed * 3)];
        ctx.beginPath(); ctx.moveTo(-42, -44); ctx.lineTo(0, -78); ctx.lineTo(42, -44);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#5a4030'; ctx.fillRect(-8, -26, 16, 30);
        ctx.fillStyle = '#ffd76a'; ctx.fillRect(-26, -34, 12, 12); ctx.fillRect(15, -34, 12, 12);
        ctx.strokeStyle = 'rgba(90,64,48,0.6)'; ctx.strokeRect(-26, -34, 12, 12);
        break;
      case 'stall':
        shadow(0, 4, 34);
        ctx.fillStyle = '#8a6a42'; ctx.fillRect(-30, -20, 60, 24);
        for (var st = 0; st < 5; st++) {
          ctx.fillStyle = st % 2 ? '#f4e8c8' : '#b5542c';
          ctx.fillRect(-34 + st * 14, -46, 14, 16);
        }
        ctx.fillStyle = '#e8b64c';
        ctx.beginPath(); ctx.arc(-14, -24, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#3fa7a0';
        ctx.beginPath(); ctx.arc(6, -24, 6, 0, Math.PI * 2); ctx.fill();
        break;
      case 'reed':
        ctx.strokeStyle = '#4c8a5e'; ctx.lineWidth = 3;
        for (var r2 = -2; r2 <= 2; r2++) {
          ctx.beginPath(); ctx.moveTo(r2 * 6, 0);
          ctx.quadraticCurveTo(r2 * 6 + sway, -26, r2 * 8 + sway * 2, -44 - Math.abs(r2) * -4);
          ctx.stroke();
        }
        ctx.fillStyle = '#8a6a42'; ctx.fillRect(-2, -48, 5, 14);
        break;
      case 'boardwalk':
        ctx.fillStyle = '#9a7a52'; ctx.fillRect(-46, -8, 92, 16);
        ctx.strokeStyle = 'rgba(70,50,30,0.7)'; ctx.lineWidth = 2;
        for (var b = -40; b < 46; b += 12) {
          ctx.beginPath(); ctx.moveTo(b, -8); ctx.lineTo(b, 8); ctx.stroke();
        }
        break;
      case 'lampPost':
        ctx.fillStyle = '#33424e'; ctx.fillRect(-2, -52, 4, 52);
        ctx.fillStyle = '#ffd76a';
        ctx.beginPath(); ctx.arc(0, -58, 7, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#33424e'; ctx.stroke();
        break;
      case 'rock':
        shadow(0, 4, 20);
        ctx.fillStyle = '#8d94a6';
        ctx.beginPath();
        ctx.moveTo(-22, 2); ctx.lineTo(-12, -20); ctx.lineTo(6, -28);
        ctx.lineTo(22, -8); ctx.lineTo(18, 2); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath(); ctx.moveTo(-12, -20); ctx.lineTo(6, -28); ctx.lineTo(10, -14);
        ctx.lineTo(-4, -12); ctx.closePath(); ctx.fill();
        break;
      case 'cactus':
        shadow(0, 4, 14);
        ctx.fillStyle = '#4c9450';
        ctx.fillRect(-6, -46, 12, 48);
        ctx.fillRect(-20, -34, 8, 20); ctx.fillRect(-20, -34, 14, 7);
        ctx.fillRect(13, -28, 8, 16); ctx.fillRect(6, -28, 15, 7);
        ctx.fillStyle = '#e07a9c';
        ctx.beginPath(); ctx.arc(0, -50, 5, 0, Math.PI * 2); ctx.fill();
        break;
      case 'ruin':
        shadow(0, 4, 30);
        ctx.fillStyle = '#c9b98a';
        ctx.fillRect(-26, -52, 13, 54); ctx.fillRect(14, -38, 13, 40);
        ctx.fillRect(-30, -62, 62, 11);
        ctx.strokeStyle = 'rgba(90,70,40,0.55)';
        ctx.strokeRect(-26, -52, 13, 54); ctx.strokeRect(14, -38, 13, 40);
        break;
      case 'flagPole':
        ctx.fillStyle = '#5a4030'; ctx.fillRect(-2, -72, 4, 72);
        var flagCols = ['#e05252', '#f2c14e', '#3fa7a0', '#7a9cc4', '#f4e8c8'];
        for (var fl = 0; fl < 5; fl++) {
          ctx.fillStyle = flagCols[fl];
          var fy = -70 + fl * 11;
          ctx.beginPath(); ctx.moveTo(2, fy);
          ctx.lineTo(26 + sway * 2, fy + 4); ctx.lineTo(2, fy + 9);
          ctx.closePath(); ctx.fill();
        }
        break;
      case 'crane':
        ctx.strokeStyle = '#6a4a30'; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -110); ctx.lineTo(74, -96); ctx.stroke();
        ctx.lineWidth = 2.5; ctx.strokeStyle = '#33424e';
        ctx.beginPath(); ctx.moveTo(64, -97); ctx.lineTo(64, -52); ctx.stroke();
        ctx.fillStyle = '#b5542c'; ctx.fillRect(48, -52, 32, 26);
        ctx.fillStyle = '#f4e8c8'; ctx.font = 'bold 11px Georgia, serif'; ctx.textAlign = 'center';
        ctx.fillText('POST', 64, -35);
        break;
      case 'coach':
        shadow(0, 6, 46);
        ctx.save(); ctx.rotate(-0.06);
        ctx.fillStyle = '#7a3a2c'; ctx.fillRect(-46, -42, 92, 40);
        ctx.fillStyle = '#f4e8c8'; ctx.font = 'bold 13px Georgia, serif'; ctx.textAlign = 'center';
        ctx.fillText('DROWNED POST', 0, -18);
        ctx.strokeStyle = '#33424e'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(-28, 2, 15, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(30, 2, 15, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        break;
      case 'crate': case 'barrel': case 'shell':
        if (prop.kind === 'crate') {
          ctx.fillStyle = '#a98a52'; ctx.fillRect(-13, -24, 26, 24);
          ctx.strokeStyle = '#6a4a30'; ctx.strokeRect(-13, -24, 26, 24);
          ctx.beginPath(); ctx.moveTo(-13, -24); ctx.lineTo(13, 0);
          ctx.moveTo(13, -24); ctx.lineTo(-13, 0); ctx.stroke();
        } else if (prop.kind === 'barrel') {
          ctx.fillStyle = '#8a5a34';
          ctx.beginPath(); ctx.ellipse(0, -15, 13, 16, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#5a4030';
          ctx.beginPath(); ctx.ellipse(0, -15, 13, 16, 0, 0, Math.PI * 2); ctx.stroke();
        } else {
          ctx.fillStyle = '#f0d8c8';
          ctx.beginPath(); ctx.arc(0, -4, 9, Math.PI, 0); ctx.fill();
          ctx.strokeStyle = '#c9a08a'; ctx.stroke();
        }
        break;
    }
    ctx.restore();
  }

  function drawLandmark(lm, cam, t) {
    var x = lm.x - cam.x, y = lm.y - cam.y;
    if (x < -220 || x > W + 220 || y < -280 || y > H + 120) return;
    ctx.save(); ctx.translate(x, y);
    if (lm.kind === 'postoffice') {
      shadow(0, 8, 92);
      ctx.fillStyle = '#f0e2c4'; ctx.fillRect(-84, -96, 168, 100);
      ctx.fillStyle = '#b5542c';
      ctx.beginPath(); ctx.moveTo(-98, -96); ctx.lineTo(0, -152); ctx.lineTo(98, -96);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#33424e'; ctx.fillRect(-6, -196, 12, 52);
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath(); ctx.arc(0, -204, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5a4030'; ctx.fillRect(-16, -52, 32, 56);
      ctx.fillStyle = '#ffd76a';
      [-58, 34].forEach(function (wx) { ctx.fillRect(wx, -74, 24, 26); });
      ctx.fillStyle = '#7a3a2c'; ctx.fillRect(-66, -124, 132, 24);
      ctx.fillStyle = '#f4e8c8'; ctx.font = 'bold 16px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText('GULLHAVEN POST OFFICE', 0, -107);
    } else if (lm.kind === 'shrine') {
      var lit = state.ledger.shrinesLit[lm.shrine];
      shadow(0, 8, 52);
      ctx.fillStyle = '#9a8a6e';
      ctx.beginPath(); ctx.ellipse(0, 2, 56, 18, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c9b98a'; ctx.fillRect(-12, -92, 24, 94);
      ctx.fillStyle = '#8a7a5a'; ctx.fillRect(-30, -104, 60, 14);
      ctx.beginPath(); ctx.moveTo(-38, -104); ctx.lineTo(0, -140); ctx.lineTo(38, -104);
      ctx.closePath(); ctx.fillStyle = '#b5542c'; ctx.fill();
      var flicker = lit ? 1 + Math.sin(t * 7 + lm.x) * 0.12 : 0.25;
      if (lit) {
        var glow = ctx.createRadialGradient(0, -76, 4, 0, -76, 120);
        glow.addColorStop(0, 'rgba(255,215,106,0.55)');
        glow.addColorStop(1, 'rgba(255,215,106,0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(0, -76, 120, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = lit ? '#ffd76a' : '#5a6a72';
      ctx.beginPath(); ctx.arc(0, -76, 15 * flicker + 4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#33424e'; ctx.lineWidth = 3; ctx.stroke();
      /* Prayer flags / ribbons from the shrine roof. */
      var cols = ['#e05252', '#f2c14e', '#3fa7a0'];
      cols.forEach(function (c, i) {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(-30 + i * 26, -104);
        ctx.lineTo(-18 + i * 26 + Math.sin(t * 3 + i) * 4, -76);
        ctx.lineTo(-6 + i * 26, -104);
        ctx.closePath(); ctx.fill();
      });
    } else if (lm.kind === 'stable') {
      shadow(0, 8, 84);
      ctx.fillStyle = '#8a6a42'; ctx.fillRect(-78, -78, 156, 82);
      ctx.fillStyle = '#5a4a7a';
      ctx.beginPath(); ctx.moveTo(-90, -78); ctx.lineTo(0, -126); ctx.lineTo(90, -78);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#33424e';
      [-52, -8, 36].forEach(function (dx) { ctx.fillRect(dx, -52, 30, 56); });
      ctx.fillStyle = '#f4e8c8'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText('BRASS STRIDER STABLE', 0, -92);
    } else if (lm.kind === 'coach') {
      drawProp({ kind: 'coach', x: lm.x, y: lm.y, s: 1.7, seed: 0.4 }, cam, t);
    } else if (lm.kind === 'bell') {
      shadow(0, 10, 110);
      ctx.fillStyle = '#9a8a6e';
      ctx.beginPath(); ctx.ellipse(0, 4, 118, 34, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(122,58,44,0.8)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(0, 4, 88, 25, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#7a2c3a'; ctx.fillRect(-72, -150, 18, 154); ctx.fillRect(54, -150, 18, 154);
      ctx.fillStyle = '#5a1f2c'; ctx.fillRect(-88, -172, 176, 26);
      ctx.beginPath(); ctx.moveTo(-98, -172); ctx.lineTo(0, -214); ctx.lineTo(98, -172);
      ctx.closePath(); ctx.fillStyle = '#33424e'; ctx.fill();
      var swing = state.ledger.bellRung ? Math.sin(t * 2.2) * 0.16 : Math.sin(t * 0.7) * 0.03;
      ctx.save(); ctx.translate(0, -146); ctx.rotate(swing);
      var bellGrad = ctx.createLinearGradient(-40, 0, 40, 0);
      bellGrad.addColorStop(0, '#a87c2c'); bellGrad.addColorStop(0.5, '#f2d38a');
      bellGrad.addColorStop(1, '#a87c2c');
      ctx.fillStyle = bellGrad;
      ctx.beginPath();
      ctx.moveTo(-16, 0); ctx.quadraticCurveTo(-42, 44, -48, 78);
      ctx.lineTo(48, 78); ctx.quadraticCurveTo(42, 44, 16, 0);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7a4a1c'; ctx.fillRect(-52, 78, 104, 10);
      ctx.fillStyle = '#5a4030';
      ctx.beginPath(); ctx.arc(0, 96, 9, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#f4e8c8'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText('THE NINTH BELL', 0, -182);
    }
    /* Name plate: landmarks are labelled in-world, atlas-style. */
    ctx.font = 'bold 14px Georgia, serif'; ctx.textAlign = 'center';
    var label = lm.name;
    var w = ctx.measureText(label).width + 18;
    ctx.fillStyle = 'rgba(8,22,32,0.72)';
    TP.roundRect(ctx, -w / 2, 16, w, 24, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(242,193,78,0.6)'; ctx.stroke();
    ctx.fillStyle = '#f4e8c8';
    ctx.fillText(label, 0, 33);
    ctx.restore();
  }

  function drawPerson(x, y, coat, hat, dir, walkPhase, moving, isPlayer) {
    ctx.save(); ctx.translate(x, y);
    shadow(0, 3, 17);
    var bob = moving ? Math.abs(Math.sin(walkPhase)) * 3.5 : Math.sin(state.time * 2 + x * 0.01) * 1.2;
    var legSwing = moving ? Math.sin(walkPhase) * 9 : 0;
    ctx.strokeStyle = '#33424e'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -16 - bob); ctx.lineTo(legSwing, -1); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -16 - bob); ctx.lineTo(-legSwing, -1); ctx.stroke();
    /* Coat with a postal sash. */
    ctx.fillStyle = coat;
    ctx.beginPath();
    ctx.moveTo(-11, -14 - bob); ctx.lineTo(-8, -40 - bob);
    ctx.lineTo(8, -40 - bob); ctx.lineTo(11, -14 - bob);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-8, -38 - bob); ctx.lineTo(9, -18 - bob); ctx.stroke();
    /* Satchel of letters. */
    ctx.fillStyle = '#8a5a34'; ctx.fillRect(7, -28 - bob, 13, 11);
    ctx.fillStyle = '#f4e8c8'; ctx.fillRect(9, -32 - bob, 9, 6);
    /* Head and wide-brim hat. */
    ctx.fillStyle = '#e8b98a';
    ctx.beginPath(); ctx.arc(0, -48 - bob, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = hat;
    ctx.beginPath(); ctx.ellipse(0, -54 - bob, 15, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-8, -66 - bob, 16, 12);
    if (isPlayer) {
      /* The rider's lantern, held toward aim direction. */
      var lx = Math.cos(dir) * 22, ly = -30 - bob + Math.sin(dir) * 10;
      var glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 54);
      glow.addColorStop(0, 'rgba(255,215,106,0.5)');
      glow.addColorStop(1, 'rgba(255,215,106,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(lx, ly, 54, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath(); ctx.arc(lx, ly, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#33424e'; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = coat; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(6, -36 - bob); ctx.lineTo(lx, ly); ctx.stroke();
    }
    ctx.restore();
  }

  function drawStrider(sx, sy, dir, legPhase, withRider) {
    ctx.save(); ctx.translate(sx, sy);
    shadow(0, 6, 40);
    var flip = Math.cos(dir) < 0 ? -1 : 1;
    ctx.scale(flip, 1);
    /* Four brass legs, two-segment, alternating gait. */
    ctx.strokeStyle = '#a87c2c'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    [-26, -10, 16, 30].forEach(function (lx, i) {
      var swing = Math.sin(legPhase + (i % 2) * Math.PI + (i > 1 ? 0.5 : 0)) * 13;
      ctx.beginPath();
      ctx.moveTo(lx, -34);
      ctx.lineTo(lx + swing * 0.6, -17);
      ctx.lineTo(lx + swing, -1);
      ctx.stroke();
      ctx.fillStyle = '#7a4a1c';
      ctx.beginPath(); ctx.arc(lx + swing, -1, 4, 0, Math.PI * 2); ctx.fill();
    });
    /* Riveted hull body with a mail trunk and saddle. */
    var bodyGrad = ctx.createLinearGradient(0, -72, 0, -30);
    bodyGrad.addColorStop(0, '#e8b64c'); bodyGrad.addColorStop(1, '#a87c2c');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath(); ctx.ellipse(0, -50, 44, 21, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7a4a1c'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#7a3a2c'; ctx.fillRect(-40, -66, 26, 20);      // mail trunk
    ctx.fillStyle = '#f4e8c8'; ctx.font = 'bold 9px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('POST', -27, -53);
    ctx.fillStyle = '#5a4a7a'; ctx.fillRect(-6, -74, 28, 12);       // saddle
    /* Neck, head, lamp eyes, ear trumpets. */
    ctx.strokeStyle = '#c99a3c'; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(36, -58); ctx.quadraticCurveTo(56, -78, 62, -96); ctx.stroke();
    ctx.fillStyle = '#e8b64c';
    ctx.beginPath(); ctx.ellipse(68, -98, 17, 11, 0.35, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7a4a1c'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.arc(72, -102, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b5542c';
    ctx.beginPath(); ctx.moveTo(52, -108); ctx.lineTo(44, -126); ctx.lineTo(60, -114);
    ctx.closePath(); ctx.fill();
    /* Tail lantern. */
    ctx.strokeStyle = '#a87c2c'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-42, -56); ctx.quadraticCurveTo(-58, -44, -56, -28); ctx.stroke();
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.arc(-56, -24, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (withRider) {
      drawPerson(sx, sy - 58, '#b5542c', '#f2d38a', dir, legPhase, true, true);
    }
  }

  function drawBoat(bx, by, dir, t) {
    ctx.save(); ctx.translate(bx, by + Math.sin(t * 1.8) * 3);
    ctx.rotate(dir + Math.PI / 2);
    ctx.fillStyle = 'rgba(10,40,50,0.35)';
    ctx.beginPath(); ctx.ellipse(0, 8, 30, 58, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a4a2c';
    ctx.beginPath();
    ctx.moveTo(0, -62); ctx.quadraticCurveTo(30, -18, 24, 44);
    ctx.lineTo(-24, 44); ctx.quadraticCurveTo(-30, -18, 0, -62);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#9a6a42';
    ctx.beginPath();
    ctx.moveTo(0, -50); ctx.quadraticCurveTo(21, -14, 17, 36);
    ctx.lineTo(-17, 36); ctx.quadraticCurveTo(-21, -14, 0, -50);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(0, 26); ctx.stroke();
    /* Cream sail with a red post horn. */
    var billow = 10 + state.travel.boat.sail * 14;
    ctx.fillStyle = '#f4e8c8';
    ctx.beginPath();
    ctx.moveTo(0, -58);
    ctx.quadraticCurveTo(billow + 22, -18, 4, 22);
    ctx.lineTo(0, 22); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#c9b98a'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#b5542c'; ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('✉', 13, -12);
    ctx.fillStyle = '#b5542c';
    ctx.beginPath(); ctx.moveTo(0, -58); ctx.lineTo(26, -50); ctx.lineTo(0, -42);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawGuardian(cam, t) {
    var g = state.guardian;
    var x = g.x - cam.x, y = g.y - cam.y;
    if (x < -260 || x > W + 260 || y < -320 || y > H + 160) return;
    /* Toll ring of sound. */
    if (g.tollR > 0) {
      ctx.strokeStyle = 'rgba(224,82,82,0.75)'; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.arc(x, y, g.tollR, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,215,106,0.6)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, g.tollR - 16, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.save(); ctx.translate(x, y);
    shadow(0, 10, 74);
    var bob = Math.sin(g.phase * 1.6) * 5;
    /* Stone legs and a bell for a body. */
    ctx.fillStyle = '#6e7686';
    ctx.fillRect(-44, -52, 26, 54); ctx.fillRect(18, -52, 26, 54);
    var grad = ctx.createLinearGradient(-70, 0, 70, 0);
    grad.addColorStop(0, '#8a6a2c'); grad.addColorStop(0.5, g.calmed ? '#f2d38a' : '#c9a24c');
    grad.addColorStop(1, '#8a6a2c');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-26, -196 + bob);
    ctx.quadraticCurveTo(-72, -120 + bob, -80, -52 + bob);
    ctx.lineTo(80, -52 + bob);
    ctx.quadraticCurveTo(72, -120 + bob, 26, -196 + bob);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5a4416'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#7a4a1c'; ctx.fillRect(-86, -56 + bob, 172, 14);
    /* Arms with clapper fists. */
    ctx.strokeStyle = '#8a6a2c'; ctx.lineWidth = 17; ctx.lineCap = 'round';
    var armSwing = Math.sin(g.phase * 1.6) * 14;
    ctx.beginPath(); ctx.moveTo(-62, -140 + bob);
    ctx.quadraticCurveTo(-104, -96 + bob, -96, -52 + bob + armSwing); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(62, -140 + bob);
    ctx.quadraticCurveTo(104, -96 + bob, 96, -52 + bob - armSwing); ctx.stroke();
    ctx.fillStyle = '#5a4030';
    ctx.beginPath(); ctx.arc(-96, -46 + bob + armSwing, 15, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(96, -46 + bob - armSwing, 15, 0, Math.PI * 2); ctx.fill();
    /* Face: two lamp eyes, calm gold or gloom violet. */
    ctx.fillStyle = g.calmed ? '#ffd76a' : '#b48ae0';
    ctx.beginPath(); ctx.arc(-24, -142 + bob, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(24, -142 + bob, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5a4416'; ctx.lineWidth = 4;
    ctx.beginPath();
    if (g.calmed) ctx.arc(0, -116 + bob, 20, 0.15 * Math.PI, 0.85 * Math.PI);
    else ctx.arc(0, -100 + bob, 20, 1.15 * Math.PI, 1.85 * Math.PI);
    ctx.stroke();
    /* Crown of prayer flags. */
    var cols = ['#e05252', '#f2c14e', '#3fa7a0', '#7a9cc4'];
    cols.forEach(function (c, i) {
      ctx.fillStyle = c;
      var fx = -36 + i * 24;
      ctx.beginPath(); ctx.moveTo(fx, -198 + bob);
      ctx.lineTo(fx + 12 + Math.sin(t * 4 + i) * 4, -224 + bob);
      ctx.lineTo(fx + 22, -198 + bob); ctx.closePath(); ctx.fill();
    });
    ctx.restore();
  }
  /* Boss bar is HUD, drawn after the world so trees never cover it. */
  function drawBossBar() {
    var g = state.guardian;
    if (!g.calmed && state.mode === 'play' &&
        TP.dist(state.player.x, state.player.y, g.x, g.y) < 760) {
      TP.hudPanel(ctx, 340, 636, 600, 52, 0.82);
      ctx.textAlign = 'center';
      ctx.font = 'bold 17px Georgia, serif'; ctx.fillStyle = '#f4e8c8';
      ctx.fillText('THE BELL GUARDIAN — calm it with lantern flares (click)', 640, 660);
      ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(370, 668, 540, 10);
      ctx.fillStyle = '#e05252';
      ctx.fillRect(370, 668, 540 * Math.max(0, g.hp) / g.maxHp, 10);
    }
  }

  function drawMite(m, cam, t) {
    var x = m.x - cam.x, y = m.y - cam.y + Math.sin(t * 5 + m.phase) * 5;
    if (x < -60 || x > W + 60 || y < -60 || y > H + 60) return;
    ctx.save(); ctx.translate(x, y);
    shadow(0, 16, 16);
    ctx.fillStyle = m.flash > 0 ? '#ffffff' : '#3a2c4e';
    ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = m.flash > 0 ? '#ffd76a' : '#4e3a66';
    ctx.beginPath(); ctx.arc(-8, -8, 10, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(9, -6, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b48ae0';
    ctx.beginPath(); ctx.arc(-6, -2, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(6, -2, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawCollectible(c, cam, t) {
    if (c.taken) return;
    var x = c.x - cam.x, y = c.y - cam.y + Math.sin(t * 3 + c.x * 0.05) * 4;
    if (x < -40 || x > W + 40 || y < -40 || y > H + 40) return;
    ctx.save(); ctx.translate(x, y);
    if (c.kind === 'tideglass') {
      var glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
      glow.addColorStop(0, 'rgba(127,212,232,0.55)');
      glow.addColorStop(1, 'rgba(127,212,232,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7fd4e8';
      ctx.beginPath();
      ctx.moveTo(0, -15); ctx.lineTo(9, 2); ctx.lineTo(0, 13); ctx.lineTo(-9, 2);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#2c7a86'; ctx.lineWidth = 2; ctx.stroke();
    } else {
      ctx.rotate(Math.sin(t * 2 + c.y) * 0.14);
      ctx.fillStyle = '#f4e8c8'; ctx.fillRect(-13, -10, 26, 20);
      ctx.strokeStyle = '#b5542c'; ctx.lineWidth = 2;
      ctx.setLineDash([3, 3]); ctx.strokeRect(-13, -10, 26, 20); ctx.setLineDash([]);
      ctx.fillStyle = '#b5542c'; ctx.font = 'bold 12px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillText('✦', 0, 4);
    }
    ctx.restore();
  }

  /* Sky tint, night darkness, weather. Darkness is a translucent
   * indigo wash; lanterns and shrines punch warm glows through it
   * because they are drawn after the wash in render(). */
  function drawAtmosphere(t) {
    var dayT = state.dayT;
    var darkness = 0;
    if (dayT < 0.24 || dayT > 0.82) darkness = 0.46;
    else if (dayT > 0.68) darkness = (dayT - 0.68) / 0.14 * 0.46;
    else if (dayT < 0.34) darkness = (0.34 - dayT) / 0.10 * 0.46;
    if (darkness > 0.01) {
      ctx.fillStyle = 'rgba(16,22,58,' + darkness.toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    if (dayT > 0.64 && dayT < 0.84) {           // dusk amber
      ctx.fillStyle = 'rgba(232,140,60,0.13)';
      ctx.fillRect(0, 0, W, H);
    }
    var kind = state.weather.kind;
    if (kind === 'rain') {
      ctx.strokeStyle = 'rgba(190,220,240,0.55)'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      var rand = TP.rng(777);
      for (var i = 0; i < 150; i++) {
        var rx = (rand() * W + t * 260) % W;
        var ry = (rand() * H + t * 620) % H;
        ctx.moveTo(rx, ry); ctx.lineTo(rx - 5, ry + 15);
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(60,90,110,0.14)'; ctx.fillRect(0, 0, W, H);
    } else if (kind === 'fog') {
      ctx.fillStyle = 'rgba(220,232,236,0.16)'; ctx.fillRect(0, 0, W, H);
      for (var f = 0; f < 6; f++) {
        var fx = ((f * 320 + t * 26) % (W + 420)) - 210;
        var grad = ctx.createRadialGradient(fx, 140 + f * 95, 20, fx, 140 + f * 95, 260);
        grad.addColorStop(0, 'rgba(240,246,248,0.34)');
        grad.addColorStop(1, 'rgba(240,246,248,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(fx - 260, f * 95 - 120, 520, 520);
      }
    } else if (kind === 'wind') {
      ctx.strokeStyle = 'rgba(244,232,200,0.4)'; ctx.lineWidth = 2;
      for (var wnd = 0; wnd < 12; wnd++) {
        var wy = (wnd * 67 + Math.sin(t * 2 + wnd) * 18) % H;
        var wx = ((t * 420 + wnd * 190) % (W + 260)) - 130;
        ctx.beginPath(); ctx.moveTo(wx, wy);
        ctx.quadraticCurveTo(wx + 60, wy - 12, wx + 130, wy); ctx.stroke();
      }
    }
  }

  function drawDialogue() {
    var d = state.dialogue;
    if (!d) return;
    TP.hudPanel(ctx, 190, 520, 900, 132, 0.9);
    ctx.textAlign = 'left';
    ctx.font = 'bold 20px Georgia, serif'; ctx.fillStyle = '#f2c14e';
    ctx.fillText(d.npc.name, 226, 562);
    TP.wrapText(ctx, '“' + d.npc.lines[d.line] + '”', 226, 594, 830, 26,
      '19px Georgia, serif', '#f4e8c8');
    ctx.font = 'italic 14px Georgia, serif'; ctx.fillStyle = '#9fc3cf';
    ctx.fillText('E — ' + (d.line + 1 < d.npc.lines.length ? 'continue' : 'farewell'), 226, 636);
  }

  function drawTitle(t) {
    /* Parchment panel over the living harbour behind it. */
    var grad = ctx.createLinearGradient(0, 0, 760, 0);
    grad.addColorStop(0, 'rgba(7,19,29,0.92)');
    grad.addColorStop(0.78, 'rgba(7,19,29,0.78)');
    grad.addColorStop(1, 'rgba(7,19,29,0)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 820, H);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f2c14e';
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText('✉  THE LAST TIDE-POST RIDER  ✉', 64, 104);
    ctx.fillStyle = '#f4e8c8';
    ctx.font = 'bold 84px Georgia, serif';
    ctx.fillText('SALT &', 60, 192);
    ctx.fillText('SIGNAL', 60, 276);
    ctx.font = 'italic 27px Georgia, serif'; ctx.fillStyle = '#cfe3da';
    ctx.fillText('Atlas of the Drowned Post', 64, 322);
    ctx.font = '17px Georgia, serif'; ctx.fillStyle = '#c9d6da';
    var lines = [
      'Six districts. Five lantern shrines. One silent bell.',
      'Cross the Saffron Shoals on foot, by brass strider,',
      'under sail and on a paper wing — deliver the sealed',
      'atlas page and ring the Ninth Bell.'
    ];
    lines.forEach(function (line, i) { ctx.fillText(line, 64, 366 + i * 26); });
    /* Quest chain preview: the whole journey on the cover. */
    ctx.font = 'bold 14px Georgia, serif'; ctx.fillStyle = '#f2c14e';
    ctx.fillText('THE DELIVERY CHAIN', 64, 492);
    ctx.font = '15px Georgia, serif'; ctx.fillStyle = '#e8ddc0';
    TP.QUEST_CHAIN.forEach(function (step, i) {
      ctx.fillText((i + 1) + '. ' + step.title, 64 + (i > 3 ? 300 : 0), 518 + (i % 4) * 24);
    });
    var pulse = 0.72 + Math.sin(t * 3) * 0.28;
    ctx.font = 'bold 22px Georgia, serif';
    ctx.fillStyle = 'rgba(255,215,106,' + pulse.toFixed(2) + ')';
    ctx.fillText('Click or press Enter to ride', 64, 648);
    ctx.font = '14px Georgia, serif'; ctx.fillStyle = '#9fc3cf';
    ctx.fillText('WASD move · Click flare · E talk/light · F mount/sail · M atlas · P ledger', 64, 678);
    /* Mini atlas card, bottom-right, naming the world. */
    TP.hudPanel(ctx, 918, 452, 330, 240, 0.88);
    ctx.save();
    TP.roundRect(ctx, 930, 464, 306, 176, 8); ctx.clip();
    TP.drawAtlas(ctx, 930, 464, 306, 176);
    ctx.restore();
    ctx.font = 'bold 13px Georgia, serif'; ctx.fillStyle = '#f2c14e'; ctx.textAlign = 'left';
    ctx.fillText('THE SAFFRON SHOALS — 6 DISTRICTS, ONE MAP', 930, 664);
  }

  function drawWin(t) {
    ctx.fillStyle = 'rgba(8,20,30,0.86)'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.font = 'bold 64px Georgia, serif'; ctx.fillStyle = '#ffd76a';
    ctx.fillText('🔔 THE NINTH BELL RINGS', 640, 210);
    ctx.font = 'italic 24px Georgia, serif'; ctx.fillStyle = '#f4e8c8';
    ctx.fillText('Every lost letter lands at last. The Drowned Post sails again.', 640, 262);
    var score = TP.ledgerScore(state);
    var mins = Math.floor(state.time / 60), secs = Math.floor(state.time % 60);
    ctx.font = '21px Georgia, serif'; ctx.fillStyle = '#c9d6da';
    var rows = [
      'Deliveries completed: ' + score.steps + ' of ' + score.stepsTotal,
      'Lantern shrines burning: ' + score.shrines + ' of ' + score.shrinesTotal,
      'Tide-glass gathered: ' + score.tideGlass + '    Lost stamps: ' + score.stamps + ' of 12',
      'Journey time: ' + mins + 'm ' + secs + 's    Atlas completion: ' + score.percent + '%'
    ];
    rows.forEach(function (row, i) { ctx.fillText(row, 640, 340 + i * 40); });
    ctx.font = 'bold 20px Georgia, serif'; ctx.fillStyle = '#f2c14e';
    ctx.fillText('Enter — keep roaming the Shoals', 640, 560);
  }

  function render() {
    var t = state.time, cam = state.cam, p = state.player;
    TP.drawGround(ctx, cam, t);
    /* Boat wake under everything else. */
    state.travel.wake.forEach(function (w) {
      ctx.fillStyle = 'rgba(240,248,248,' + (w.life * 0.4).toFixed(2) + ')';
      ctx.beginPath();
      ctx.ellipse(w.x - cam.x, w.y - cam.y + 14, 26 * (1.4 - w.life), 9, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    TP.drawRouteRibbon(ctx, cam, state, t);
    /* Docks: planks and a signpost. */
    TP.DOCKS.forEach(function (dock) {
      var x = dock.x - cam.x, y = dock.y - cam.y;
      if (x < -160 || x > W + 160 || y < -120 || y > H + 120) return;
      ctx.fillStyle = '#9a7a52'; ctx.fillRect(x - 58, y - 12, 116, 24);
      ctx.strokeStyle = 'rgba(70,50,30,0.7)';
      for (var i = -48; i < 58; i += 14) {
        ctx.beginPath(); ctx.moveTo(x + i, y - 12); ctx.lineTo(x + i, y + 12); ctx.stroke();
      }
      ctx.font = 'bold 12px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(8,22,32,0.75)';
      var w = ctx.measureText(dock.name).width + 14;
      TP.roundRect(ctx, x - w / 2, y + 18, w, 20, 6); ctx.fill();
      ctx.fillStyle = '#cfe3da'; ctx.fillText(dock.name, x, y + 32);
    });
    state.collectibles.forEach(function (c) { drawCollectible(c, cam, t); });

    /* Depth-sorted world: props, landmarks, NPCs, vehicles, rider,
     * mites and guardian share one painter's order by ground Y. */
    var drawables = [];
    TP.props.forEach(function (prop) {
      if (prop.x > cam.x - 160 && prop.x < cam.x + W + 160 &&
          prop.y > cam.y - 200 && prop.y < cam.y + H + 90) {
        drawables.push({ y: prop.y, fn: function () { drawProp(prop, cam, t); } });
      }
    });
    TP.LANDMARKS.forEach(function (lm) {
      drawables.push({ y: lm.y, fn: function () { drawLandmark(lm, cam, t); } });
    });
    TP.NPCS.forEach(function (npc) {
      drawables.push({ y: npc.y, fn: function () {
        var x = npc.x - cam.x, y = npc.y - cam.y;
        if (x < -80 || x > W + 80 || y < -120 || y > H + 60) return;
        drawPerson(x, y, npc.coat, npc.hat, Math.PI / 2, 0, false, false);
        ctx.font = 'bold 13px Georgia, serif'; ctx.textAlign = 'center';
        var w = ctx.measureText(npc.name).width + 14;
        ctx.fillStyle = 'rgba(8,22,32,0.72)';
        TP.roundRect(ctx, x - w / 2, y - 104, w, 21, 6); ctx.fill();
        ctx.fillStyle = '#ffe9b0'; ctx.fillText(npc.name, x, y - 89);
      } });
    });
    if (state.travel.mode !== 'strider') {
      drawables.push({ y: state.travel.strider.y, fn: function () {
        drawStrider(state.travel.strider.x - cam.x, state.travel.strider.y - cam.y,
          state.travel.strider.dir, state.travel.strider.legPhase, false);
      } });
    }
    drawables.push({ y: state.travel.boat.y + (state.travel.mode === 'sail' ? 0 : 0), fn: function () {
      drawBoat(state.travel.boat.x - cam.x, state.travel.boat.y - cam.y,
        state.travel.boat.dir, t);
      if (state.travel.mode === 'sail') {
        drawPerson(state.player.x - cam.x, state.player.y - cam.y - 6,
          '#b5542c', '#f2d38a', state.player.dir, state.player.walkPhase, false, true);
      }
    } });
    state.mites.forEach(function (m) {
      drawables.push({ y: m.y, fn: function () { drawMite(m, cam, t); } });
    });
    drawables.push({ y: state.guardian.y, fn: function () { drawGuardian(cam, t); } });
    if (state.travel.mode === 'strider') {
      drawables.push({ y: p.y + 1, fn: function () {
        drawStrider(p.x - cam.x, p.y - cam.y, p.dir, state.travel.strider.legPhase, true);
      } });
    } else if (state.travel.mode === 'glide') {
      drawables.push({ y: p.y + 1, fn: function () {
        var x = p.x - cam.x, y = p.y - cam.y - 66 + Math.sin(t * 3) * 5;
        shadow(p.x - cam.x, p.y - cam.y + 6, 30);
        ctx.fillStyle = '#f4e8c8';
        ctx.beginPath();
        ctx.moveTo(x - 62, y + 12); ctx.quadraticCurveTo(x, y - 26, x + 62, y + 12);
        ctx.quadraticCurveTo(x, y + 2, x - 62, y + 12);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#b5542c'; ctx.lineWidth = 2.5; ctx.stroke();
        drawPerson(x, y + 44, '#b5542c', '#f2d38a', p.dir, 0, false, true);
      } });
    } else if (state.travel.mode !== 'sail') {
      drawables.push({ y: p.y + 1, fn: function () {
        if (p.hurtCd > 0 && Math.floor(t * 14) % 2 === 0) ctx.globalAlpha = 0.45;
        drawPerson(p.x - cam.x, p.y - cam.y, '#b5542c', '#f2d38a',
          p.dir, p.walkPhase, p.moving, true);
        ctx.globalAlpha = 1;
      } });
    }
    drawables.sort(function (a, b) { return a.y - b.y; });
    drawables.forEach(function (d) { d.fn(); });

    /* Flares and particles above the world. */
    state.flares.forEach(function (f) {
      var x = f.x - cam.x, y = f.y - cam.y;
      var glow = ctx.createRadialGradient(x, y, 2, x, y, 42);
      glow.addColorStop(0, 'rgba(255,230,160,0.95)');
      glow.addColorStop(1, 'rgba(255,180,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, y, 42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff3c8';
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
    });
    state.particles.forEach(function (pt) {
      ctx.globalAlpha = TP.clamp(pt.life, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x - cam.x, pt.y - cam.y, pt.r, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    });

    drawAtmosphere(t);
    if (state.mode === 'title') { drawTitle(t); return; }
    TP.drawHud(ctx, state, t);
    drawBossBar();
    drawDialogue();
    if (state.mode === 'pause') TP.drawLedgerPage(ctx, state);
    if (state.mode === 'map') TP.drawFullAtlas(ctx, state);
    if (state.mode === 'win') drawWin(t);
  }

  /* ---------------- Boot ---------------- */
  if (scene) stageScene(scene);
  else snapCamera();
  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (state.mode !== 'pause' && state.mode !== 'map') update(dt);
    else state.time += dt * 0.15;
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  /* Exposed for debugging and screenshot staging checks. */
  window.SALT_SIGNAL = { state: state, stageScene: stageScene };
})();
