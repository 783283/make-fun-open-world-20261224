/* routeRibbon.js — the gold postal route to the active task.
 *
 * The brief asks that a screenshot show a route. Ours is a living
 * one: a dashed gold ribbon laid over the world from the rider to
 * the current objective, snapping through road waypoints when the
 * leg is overland and arcing across the strait when it is a sail.
 * The same polyline is drawn on the minimap and the full atlas, so
 * world, HUD and map always agree about where "next" is.
 */
(function () {
  'use strict';
  var TP = window.TP;

  /* Waypoint chains per quest step: authored legs that follow the
   * postal roads, docks and passes instead of cutting through sea
   * or cliff. The first point is replaced by the rider each frame. */
  var LEGS = {
    wren:   [[660, 1760]],
    marsh:  [[820, 1560], [1040, 1300], [1180, 1020]],
    glass:  [[1090, 980]],
    dunes:  [[1040, 1300], [820, 1560], [1080, 1900], [1560, 1880], [2050, 1820], [2140, 1900]],
    atoll:  [[2260, 1520], [2430, 1580], [2620, 1840], [2820, 2060], [2980, 1920]],
    vesper: [[2620, 1840], [2430, 1580], [2320, 1300], [2560, 940], [2740, 560]],
    bell:   [[2820, 520], [2900, 470]]
  };

  TP.routePoints = function (state) {
    var step = TP.QUEST_CHAIN[state.questStep];
    if (!step) return [];
    var leg = LEGS[step.id] || [];
    /* Tide-glass step: point at the nearest unclaimed marsh shard. */
    if (step.id === 'glass') {
      var best = null, bd = 1e18;
      state.collectibles.forEach(function (c) {
        if (c.kind === 'tideglass' && !c.taken) {
          var d = TP.dist(state.player.x, state.player.y, c.x, c.y);
          if (d < bd) { bd = d; best = c; }
        }
      });
      leg = best ? [[best.x, best.y]] : [[1180, 1020]];
    }
    var pts = [[state.player.x, state.player.y]];
    leg.forEach(function (p) {
      /* Skip waypoints already passed so the ribbon shortens as
       * you travel instead of doubling back behind you. */
      if (TP.dist(state.player.x, state.player.y, p[0], p[1]) > 90) pts.push(p);
    });
    if (pts.length === 1 && leg.length) pts.push(leg[leg.length - 1]);
    return pts;
  };

  TP.routeLength = function (pts) {
    var total = 0;
    for (var i = 0; i + 1 < pts.length; i++) {
      total += TP.dist(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    }
    return total;
  };

  /* In-world ribbon: soft gold under-glow, animated dashes marching
   * toward the objective, and a pulsing beacon ring at the target
   * with a floating task marker the screenshots can read. */
  TP.drawRouteRibbon = function (ctx, cam, state, t) {
    var pts = TP.routePoints(state);
    if (pts.length < 2) return;
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(232,182,76,0.28)';
    ctx.lineWidth = 13;
    trace(ctx, cam, pts); ctx.stroke();
    ctx.strokeStyle = '#f2c14e';
    ctx.lineWidth = 5;
    ctx.setLineDash([16, 12]);
    ctx.lineDashOffset = -t * 46;
    trace(ctx, cam, pts); ctx.stroke();
    ctx.setLineDash([]);
    var end = pts[pts.length - 1];
    var ex = end[0] - cam.x, ey = end[1] - cam.y;
    var pulse = 26 + Math.sin(t * 3.2) * 6;
    ctx.strokeStyle = 'rgba(242,193,78,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(ex, ey, pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(ex, ey, pulse * 0.55, 0, Math.PI * 2); ctx.stroke();
    /* Beacon of light so the objective reads over rooftops/trees. */
    var grad = ctx.createLinearGradient(ex, ey - 190, ex, ey);
    grad.addColorStop(0, 'rgba(242,193,78,0)');
    grad.addColorStop(1, 'rgba(242,193,78,0.45)');
    ctx.fillStyle = grad;
    ctx.fillRect(ex - 9, ey - 190, 18, 190);
    /* Task marker: a sealed-envelope diamond. */
    ctx.translate(ex, ey - 118 + Math.sin(t * 2.4) * 6);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#f4e8c8';
    ctx.strokeStyle = '#b5542c'; ctx.lineWidth = 3;
    ctx.fillRect(-15, -15, 30, 30); ctx.strokeRect(-15, -15, 30, 30);
    ctx.rotate(-Math.PI / 4);
    ctx.fillStyle = '#b5542c';
    ctx.font = 'bold 20px Georgia, serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 1);
    ctx.restore();
  };

  function trace(ctx, cam, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0] - cam.x, pts[0][1] - cam.y);
    for (var i = 1; i < pts.length; i++) {
      /* Quadratic smoothing through midpoints: the ribbon bends
       * like a road, not a ruler. */
      var mx = (pts[i - 1][0] + pts[i][0]) / 2 - cam.x;
      var my = (pts[i - 1][1] + pts[i][1]) / 2 - cam.y;
      if (i === 1) ctx.lineTo(mx, my);
      else ctx.quadraticCurveTo(pts[i - 1][0] - cam.x, pts[i - 1][1] - cam.y, mx, my);
    }
    var last = pts[pts.length - 1];
    ctx.lineTo(last[0] - cam.x, last[1] - cam.y);
  }

  /* Minimap / atlas version: same points, projected. */
  TP.drawRouteOnMap = function (ctx, state, project) {
    var pts = TP.routePoints(state);
    if (pts.length < 2) return;
    ctx.save();
    ctx.strokeStyle = '#f2c14e';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    pts.forEach(function (p, i) {
      var q = project(p[0], p[1]);
      if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    var end = project(pts[pts.length - 1][0], pts[pts.length - 1][1]);
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath(); ctx.arc(end[0], end[1], 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };
})();
