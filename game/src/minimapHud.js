/* minimapHud.js — minimap, compass, hearts, quest tracker, atlas.
 *
 * The HUD is the screenshot's evidence panel: top-left hearts and
 * stamina with the travel-mode badge, top-centre compass naming the
 * district, top-right minimap with the gold route and landmark
 * pins, right-side quest tracker naming the task and its travel
 * mode, bottom-centre context prompt. The M-key atlas reuses the
 * same projection at full size with every landmark labelled.
 */
(function () {
  'use strict';
  var TP = window.TP;

  function panel(ctx, x, y, w, h, alpha) {
    ctx.save();
    ctx.fillStyle = 'rgba(8,22,32,' + (alpha || 0.72) + ')';
    ctx.strokeStyle = 'rgba(242,193,78,0.55)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, x, y, w, h, 10); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  TP.hudPanel = panel;
  TP.roundRect = roundRect;

  TP.drawHud = function (ctx, state, t) {
    var p = state.player;
    /* --- Hearts, stamina, travel badge (top-left) --- */
    panel(ctx, 16, 14, 252, 86);
    for (var i = 0; i < p.maxHearts; i++) {
      drawHeart(ctx, 40 + i * 30, 42, 11, i < Math.ceil(p.hearts));
    }
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(30, 60, 170, 9);
    ctx.fillStyle = p.stamina > 25 ? '#8fd0a0' : '#e07a4a';
    ctx.fillRect(30, 60, 170 * TP.clamp(p.stamina, 0, 100) / 100, 9);
    ctx.font = 'bold 14px Georgia, serif'; ctx.textAlign = 'left';
    ctx.fillStyle = '#f2c14e';
    ctx.fillText('✉ ' + TP.TRAVEL[state.travel.mode].label, 30, 92);
    ctx.fillStyle = '#c9d6da'; ctx.font = '13px Georgia, serif';
    var score = TP.ledgerScore(state);
    ctx.fillText('◆ ' + score.tideGlass + '  ✦ ' + score.stamps + '/12  ♨ ' +
      score.shrines + '/5 lanterns', 150, 92);

    /* --- Compass + district + clock/weather (top-centre) --- */
    panel(ctx, 440, 14, 400, 58);
    var district = TP.districtAt(p.x, p.y);
    ctx.textAlign = 'center';
    ctx.font = 'bold 19px Georgia, serif'; ctx.fillStyle = '#f4e8c8';
    ctx.fillText(district.name, 640, 40);
    ctx.font = '13px Georgia, serif'; ctx.fillStyle = '#9fc3cf';
    ctx.fillText(compassText(state) + '   ·   ' + clockText(state) +
      '   ·   ' + state.weather.label, 640, 60);

    /* --- Minimap (top-right) --- */
    drawMinimap(ctx, state, 1012, 14, 252, 168);

    /* --- Quest tracker (right, under minimap) --- */
    var step = TP.QUEST_CHAIN[state.questStep];
    if (step && state.mode === 'play') {
      panel(ctx, 952, 216, 312, 126);
      ctx.textAlign = 'left';
      ctx.font = 'bold 13px Georgia, serif'; ctx.fillStyle = '#f2c14e';
      ctx.fillText('TASK ' + (state.questStep + 1) + ' OF 7 — ' + step.title.toUpperCase(), 968, 242);
      wrapText(ctx, step.task, 968, 266, 282, 19, '16px Georgia, serif', '#f4e8c8');
      ctx.font = 'italic 13px Georgia, serif'; ctx.fillStyle = '#9fc3cf';
      ctx.fillText(step.travel, 968, 308);
      var pts = TP.routePoints(state);
      var metres = Math.round(TP.routeLength(pts) / 10);
      ctx.fillStyle = '#f2c14e'; ctx.font = 'bold 13px Georgia, serif';
      ctx.fillText('Route: ' + metres + ' m along the gold ribbon', 968, 330);
    }

    /* --- Context prompt + toast (bottom) --- */
    var prompt = state.prompt;
    if (prompt) {
      ctx.font = 'bold 16px Georgia, serif';
      var w = ctx.measureText(prompt).width + 36;
      panel(ctx, 640 - w / 2, 648, w, 38, 0.8);
      ctx.textAlign = 'center'; ctx.fillStyle = '#f4e8c8';
      ctx.fillText(prompt, 640, 673);
    }
    if (state.toast && state.time < state.toastUntil) {
      ctx.font = 'italic 16px Georgia, serif';
      var tw = ctx.measureText(state.toast).width + 36;
      panel(ctx, 640 - tw / 2, 596, tw, 36, 0.75);
      ctx.textAlign = 'center'; ctx.fillStyle = '#ffe9b0';
      ctx.fillText(state.toast, 640, 620);
    }
    if (state.banner && state.time < state.bannerUntil) {
      ctx.save();
      ctx.fillStyle = 'rgba(8,22,32,0.82)';
      ctx.fillRect(0, 300, 1280, 74);
      ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, 300); ctx.lineTo(1280, 300);
      ctx.moveTo(0, 374); ctx.lineTo(1280, 374); ctx.stroke();
      ctx.textAlign = 'center';
      ctx.font = 'bold 27px Georgia, serif'; ctx.fillStyle = '#f4e8c8';
      ctx.fillText(state.banner, 640, 348);
      ctx.restore();
    }
    if (state.arrival && state.time < state.arrivalUntil) {
      ctx.textAlign = 'center';
      ctx.font = 'italic bold 24px Georgia, serif';
      ctx.fillStyle = 'rgba(244,232,200,0.95)';
      ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 8;
      ctx.fillText(state.arrival, 640, 128);
      ctx.shadowBlur = 0;
    }
  };

  function drawHeart(ctx, x, y, r, filled) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, r * 0.9);
    ctx.bezierCurveTo(-r * 1.3, -r * 0.1, -r * 0.6, -r * 1.1, 0, -r * 0.35);
    ctx.bezierCurveTo(r * 0.6, -r * 1.1, r * 1.3, -r * 0.1, 0, r * 0.9);
    ctx.fillStyle = filled ? '#e05252' : 'rgba(255,255,255,0.22)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.stroke();
    ctx.restore();
  }

  function compassText(state) {
    var pts = TP.routePoints(state);
    if (pts.length < 2) return '—';
    var end = pts[pts.length - 1];
    var ang = Math.atan2(end[1] - state.player.y, end[0] - state.player.x);
    var dirs = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
    var ix = Math.round(((ang * 180 / Math.PI) + 360) / 45) % 8;
    return 'Objective ' + dirs[ix] + ' ' + Math.round(TP.routeLength(pts) / 10) + ' m';
  }
  function clockText(state) {
    var hours = (state.dayT * 24) % 24;
    var hh = Math.floor(hours), mm = Math.floor((hours - hh) * 60);
    var phase = hours < 5 ? 'night' : hours < 8 ? 'dawn' : hours < 17 ? 'day' :
      hours < 20 ? 'dusk' : 'night';
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm + ' ' + phase;
  }
  TP.clockText = clockText;

  function drawMinimap(ctx, state, x, y, w, h) {
    panel(ctx, x - 6, y - 6, w + 12, h + 30);
    ctx.save();
    roundRect(ctx, x, y, w, h, 8); ctx.clip();
    TP.drawAtlas(ctx, x, y, w, h);
    var project = function (wx, wy) {
      return [x + (wx / TP.WORLD_W) * w, y + (wy / TP.WORLD_H) * h];
    };
    TP.drawRouteOnMap(ctx, state, project);
    TP.LANDMARKS.forEach(function (lm) {
      var q = project(lm.x, lm.y);
      var lit = lm.shrine !== undefined && state.ledger.shrinesLit[lm.shrine];
      ctx.fillStyle = lit ? '#ffd76a' : '#f4e8c8';
      ctx.beginPath(); ctx.arc(q[0], q[1], lm.kind === 'bell' ? 4 : 3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
    });
    /* District initials so the minimap teaches the geography. */
    ctx.font = 'bold 10px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8,22,32,0.85)';
    TP.DISTRICTS.forEach(function (d) {
      var q = project(d.cx, d.cy);
      ctx.fillText(d.name.split(' ')[0], q[0], q[1] + 14);
    });
    var p = project(state.player.x, state.player.y);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#b5542c'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(p[0], p[1], 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.font = 'bold 12px Georgia, serif'; ctx.textAlign = 'left';
    ctx.fillStyle = '#f2c14e';
    ctx.fillText('ATLAS — gold route to task · M for full map', x, y + h + 20);
  }

  /* Full atlas (M): labelled districts and landmarks, route, rider. */
  TP.drawFullAtlas = function (ctx, state) {
    ctx.save();
    ctx.fillStyle = 'rgba(8,20,30,0.94)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.font = 'bold 32px Georgia, serif'; ctx.textAlign = 'left';
    ctx.fillStyle = '#f4e8c8';
    ctx.fillText('Atlas of the Drowned Post', 70, 64);
    ctx.font = '15px Georgia, serif'; ctx.fillStyle = '#9fc3cf';
    ctx.fillText('Six districts, five lantern shrines, one silent bell. M / Esc to close.', 72, 90);
    var x = 70, y = 112, w = 1140, h = 540;
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    TP.drawAtlas(ctx, x, y, w, h);
    var project = function (wx, wy) {
      return [x + (wx / TP.WORLD_W) * w, y + (wy / TP.WORLD_H) * h];
    };
    /* Roads in ink, route in gold. */
    ctx.strokeStyle = 'rgba(60,40,20,0.65)'; ctx.lineWidth = 2;
    TP.ROADS.forEach(function (road) {
      ctx.beginPath();
      road.forEach(function (pt, i) {
        var q = project(pt[0], pt[1]);
        if (i === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]);
      });
      ctx.stroke();
    });
    TP.drawRouteOnMap(ctx, state, project);
    ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'center';
    TP.DISTRICTS.forEach(function (d) {
      var q = project(d.cx, d.cy);
      ctx.fillStyle = 'rgba(8,22,32,0.9)';
      ctx.fillText(d.name, q[0], q[1] - 16);
      ctx.font = 'italic 12px Georgia, serif';
      ctx.fillText(d.blurb, q[0], q[1] + 30);
      ctx.font = 'bold 17px Georgia, serif';
    });
    TP.LANDMARKS.forEach(function (lm) {
      var q = project(lm.x, lm.y);
      var lit = lm.shrine !== undefined && state.ledger.shrinesLit[lm.shrine];
      ctx.fillStyle = lit ? '#ffd76a' : '#ffffff';
      ctx.strokeStyle = '#7a4a1c'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(q[0], q[1], 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.font = 'bold 12px Georgia, serif'; ctx.fillStyle = '#10222e';
      ctx.fillText(lm.name, q[0], q[1] - 12);
    });
    var p = project(state.player.x, state.player.y);
    ctx.fillStyle = '#e05252'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(p[0], p[1], 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.font = 'bold 13px Georgia, serif'; ctx.fillStyle = '#10222e';
    ctx.fillText('YOU — ' + TP.TRAVEL[state.travel.mode].label, p[0], p[1] + 26);
    ctx.restore();
    ctx.restore();
  };

  function wrapText(ctx, text, x, y, maxW, lineH, font, color) {
    ctx.font = font; ctx.fillStyle = color;
    var words = text.split(' '), line = '', ly = y;
    words.forEach(function (word) {
      var test = line ? line + ' ' + word : word;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, ly); line = word; ly += lineH;
      } else line = test;
    });
    if (line) ctx.fillText(line, x, ly);
    return ly;
  }
  TP.wrapText = wrapText;
})();
