/* mountAndSail.js — how the archipelago is crossed.
 *
 * Four travel modes, each with its own terrain rule, speed and
 * silhouette, because the brief's screenshots must show a world
 * crossed "on foot or by vehicle":
 *
 *   foot    anywhere dry; sprint drains stamina; shallows wade slow
 *   strider the brass mount: fast on roads, refused by deep water
 *   sail    the post boat: only on water, docks to board and leave
 *   glide   paper wing off Mount Vesper: brief flight over anything
 *
 * Mode switching is contextual on F: near the strider you mount,
 * near a docked boat you board, otherwise you dismount/step ashore.
 * The HUD always names the current mode and what F will do next.
 */
(function () {
  'use strict';
  var TP = window.TP;

  TP.TRAVEL = {
    foot:    { label: 'On foot',          speed: 215, sprint: 330 },
    strider: { label: 'Brass strider',    speed: 395, sprint: 520 },
    sail:    { label: 'Post sailboat',    speed: 360, sprint: 450 },
    glide:   { label: 'Paper glider',     speed: 470, sprint: 560 }
  };

  TP.newTravel = function () {
    return {
      mode: 'foot',
      strider: { x: 700, y: 1830, dir: 0, legPhase: 0 },
      boat: { x: 760, y: 2090, dir: -Math.PI / 2, sail: 0 },
      hasGlider: false,
      glideUntil: 0,
      wake: []            // fading wake points behind the boat
    };
  };

  /* What F would do right now, for the HUD prompt. Returns null
   * when F does nothing (mid-strait, far from the strider). */
  TP.travelPrompt = function (state) {
    var p = state.player, tr = state.travel;
    if (tr.mode === 'strider') return 'F — dismount the brass strider';
    if (tr.mode === 'sail') {
      return nearDock(state) ? 'F — step ashore at ' + nearDock(state).name
                             : 'Sailing — find a dock to step ashore (F)';
    }
    if (TP.dist(p.x, p.y, tr.strider.x, tr.strider.y) < 84) return 'F — ride the brass strider';
    if (TP.dist(p.x, p.y, tr.boat.x, tr.boat.y) < 110) return 'F — board the post sailboat';
    return null;
  };

  function nearDock(state) {
    var p = state.player, found = null;
    TP.DOCKS.forEach(function (d) {
      if (TP.dist(p.x, p.y, d.x, d.y) < 170) found = d;
    });
    return found;
  }

  TP.toggleTravel = function (state) {
    var p = state.player, tr = state.travel;
    if (tr.mode === 'strider') {
      tr.mode = 'foot';
      tr.strider.x = p.x - Math.cos(p.dir) * 40;
      tr.strider.y = p.y - Math.sin(p.dir) * 40;
      state.toast = 'Dismounted. The strider waits, patient as brass.';
      return 'dismount';
    }
    if (tr.mode === 'sail') {
      var dock = nearDock(state);
      if (!dock) { state.toast = 'No dock in reach — sail to a landing first.'; return null; }
      tr.mode = 'foot';
      p.x = dock.x; p.y = dock.y - 30;
      state.toast = 'Ashore at ' + dock.name + '.';
      return 'ashore';
    }
    if (TP.dist(p.x, p.y, tr.strider.x, tr.strider.y) < 84) {
      tr.mode = 'strider';
      state.toast = 'Riding the brass strider — roads are fastest.';
      return 'mount';
    }
    if (TP.dist(p.x, p.y, tr.boat.x, tr.boat.y) < 110) {
      tr.mode = 'sail';
      p.x = tr.boat.x; p.y = tr.boat.y;
      state.toast = 'Under sail. The strait is yours.';
      return 'board';
    }
    return null;
  };

  /* Terrain rule per mode, checked against worldMap's land field.
   * Returns a speed multiplier, or 0 for "cannot enter". */
  TP.terrainFactor = function (state, x, y) {
    var mode = state.travel.mode;
    var h = TP.landHeight(x, y);
    if (mode === 'glide') return 1;
    if (mode === 'sail') return h < 0.04 ? 1 : 0;
    if (mode === 'strider') {
      if (h <= 0.02) return 0;                       // refuses the sea
      return TP.roadDistance(x, y) < 34 ? 1.18 : 0.82;
    }
    /* On foot: dry land full pace, beach a touch slow, shallows a
     * wade, deep water a wall — that is what the boat is for. */
    if (h > 0.10) return 1;
    if (h > 0.02) return 0.88;
    if (h > -0.10) return 0.45;
    return 0;
  };

  /* Per-frame travel upkeep: strider follows when unridden (so it is
   * never lost), boat wake, glide expiry and landing. */
  TP.updateTravel = function (state, dt) {
    var p = state.player, tr = state.travel;
    if (tr.mode === 'strider') {
      tr.strider.x = p.x; tr.strider.y = p.y; tr.strider.dir = p.dir;
      tr.strider.legPhase += dt * (p.moving ? 11 : 0);
    } else if (TP.dist(p.x, p.y, tr.strider.x, tr.strider.y) > 150 &&
               tr.mode === 'foot' && TP.isLand(tr.strider.x, tr.strider.y)) {
      /* The strider ambles after you on land, stopping at a polite
       * distance; across water it waits where you left it. */
      var dx = p.x - tr.strider.x, dy = p.y - tr.strider.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      var step = Math.min(150 * dt, d - 90);
      if (step > 0) {
        var nx = tr.strider.x + dx / d * step, ny = tr.strider.y + dy / d * step;
        if (TP.isLand(nx, ny)) { tr.strider.x = nx; tr.strider.y = ny; }
        tr.strider.dir = Math.atan2(dy, dx);
        tr.strider.legPhase += dt * 7;
      }
    }
    if (tr.mode === 'sail') {
      tr.boat.x = p.x; tr.boat.y = p.y; tr.boat.dir = p.dir;
      tr.boat.sail = TP.lerp(tr.boat.sail, p.moving ? 1 : 0.35, dt * 2);
      if (p.moving && Math.random() < 0.6) {
        tr.wake.push({ x: p.x, y: p.y, life: 1 });
      }
    }
    tr.wake = tr.wake.filter(function (w) { w.life -= dt * 0.5; return w.life > 0; });
    if (tr.mode === 'glide' && state.time > tr.glideUntil) {
      tr.mode = TP.isLand(p.x, p.y) ? 'foot' : 'foot';
      if (!TP.isLand(p.x, p.y)) {
        /* A wet landing is a lesson, not a death: wash up at the
         * nearest dock with one heart of dignity missing. */
        var dock = TP.DOCKS[0], bd = 1e18;
        TP.DOCKS.forEach(function (d) {
          var dd = TP.dist(p.x, p.y, d.x, d.y);
          if (dd < bd) { bd = dd; dock = d; }
        });
        p.x = dock.x; p.y = dock.y - 30;
        state.toast = 'Splashdown! Washed up at ' + dock.name + '.';
      } else {
        state.toast = 'Landed. The paper wing folds away.';
      }
    }
  };

  TP.tryGlide = function (state) {
    var tr = state.travel;
    if (!tr.hasGlider) {
      state.toast = 'No glider yet — Mira spoke of a paper wing on Vesper.';
      return false;
    }
    if (tr.mode !== 'foot' && tr.mode !== 'strider') return false;
    tr.mode = 'glide';
    tr.glideUntil = state.time + 4.2;
    state.toast = 'Paper wing open — steer with WASD!';
    return true;
  };
})();
