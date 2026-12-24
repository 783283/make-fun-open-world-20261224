/* questLedger.js — the seven-step delivery chain and its bookkeeping.
 *
 * A deliberately small state machine: each step has a completion
 * predicate over game state, an on-complete banner, and a reward.
 * main.js feeds it events (talked, lit, gathered, calmed, rang);
 * the ledger alone decides when the chain advances, which keeps the
 * tracker, route ribbon and win screen honest by construction.
 * Side bookkeeping (shrines lit, stamps, tide-glass, hints heard)
 * lives here too, so the pause screen can show a real ledger page.
 */
(function () {
  'use strict';
  var TP = window.TP;

  TP.newLedger = function () {
    return {
      step: 0,
      done: [],                 // ids of completed steps, in order
      shrinesLit: [false, false, false, false, false],
      tideGlass: 0, stamps: 0,
      hints: [],                // keeper hints heard, newest last
      talkedTo: {},
      guardianCalmed: false,
      bellRung: false,
      startedAt: 0, finishedAt: 0
    };
  };

  /* Which shrine index each step lights (null = none). The chain
   * lights marsh, dunes, atoll and summit; Pinewatch's terrace
   * lantern is optional score, lit any time. */
  var STEP_SHRINE = { marsh: 0, dunes: 1, atoll: 2, vesper: 4 };

  TP.ledgerEvent = function (state, event, arg) {
    var L = state.ledger;
    var step = TP.QUEST_CHAIN[L.step];
    var banner = null;

    if (event === 'talk') {
      L.talkedTo[arg] = true;
      var npc = null;
      TP.NPCS.forEach(function (n) { if (n.id === arg) npc = n; });
      if (npc && L.hints.indexOf(npc.hint) < 0) L.hints.push(npc.hint);
      if (step && step.id === 'wren' && arg === 'wren') banner = advance(state);
    }
    if (event === 'lightShrine') {
      if (!L.shrinesLit[arg]) {
        L.shrinesLit[arg] = true;
        state.toast = 'Lantern lit — ' + L.shrinesLit.filter(Boolean).length + ' of 5 shrines burn';
        if (step && STEP_SHRINE[step.id] === arg) banner = advance(state);
      }
    }
    if (event === 'gather') {
      if (arg === 'tideglass') {
        L.tideGlass++;
        state.toast = 'Tide-glass gathered (' + L.tideGlass + ')';
        if (step && step.id === 'glass' && L.tideGlass >= 3) banner = advance(state);
      } else if (arg === 'stamp') {
        L.stamps++;
        state.toast = 'Lost stamp recovered (' + L.stamps + ' of 12)';
      }
    }
    if (event === 'guardianCalmed') {
      L.guardianCalmed = true;
      state.toast = 'The guardian bows. The bell is yours to ring.';
    }
    if (event === 'ringBell') {
      if (step && step.id === 'bell' && L.guardianCalmed) {
        L.bellRung = true;
        banner = advance(state);
      } else if (!L.guardianCalmed) {
        state.toast = 'The guardian tolls you back. Calm it with flares first.';
      }
    }
    return banner;
  };

  function advance(state) {
    var L = state.ledger;
    var finished = TP.QUEST_CHAIN[L.step];
    L.done.push(finished.id);
    L.step++;
    state.questStep = L.step;
    if (L.step >= TP.QUEST_CHAIN.length) {
      L.finishedAt = state.time;
      state.mode = 'win';
      return 'The Ninth Bell rings — every letter lands.';
    }
    var next = TP.QUEST_CHAIN[L.step];
    return 'Delivered: ' + finished.title + '  →  ' + next.title;
  }

  /* Progress fraction for HUD pips and the win-screen grade. */
  TP.ledgerScore = function (state) {
    var L = state.ledger;
    return {
      steps: L.done.length, stepsTotal: TP.QUEST_CHAIN.length,
      shrines: L.shrinesLit.filter(Boolean).length, shrinesTotal: 5,
      tideGlass: L.tideGlass, stamps: L.stamps,
      percent: Math.round(100 * (
        L.done.length / TP.QUEST_CHAIN.length * 0.6 +
        L.shrinesLit.filter(Boolean).length / 5 * 0.2 +
        L.stamps / 12 * 0.2))
    };
  };

  /* The ledger page drawn on pause: chain with ticks, shrines,
   * collectibles and the last keeper hints — a real record of the
   * journey, not a static help screen. */
  TP.drawLedgerPage = function (ctx, state) {
    var L = state.ledger;
    ctx.save();
    ctx.fillStyle = 'rgba(10,24,34,0.88)';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = '#f4e8c8';
    ctx.font = 'bold 34px Georgia, serif'; ctx.textAlign = 'left';
    ctx.fillText('The Post Ledger', 90, 92);
    ctx.font = '16px Georgia, serif'; ctx.fillStyle = '#c9b98a';
    ctx.fillText('Salt & Signal — deliveries, lanterns and lost stamps', 92, 120);
    var y = 168;
    TP.QUEST_CHAIN.forEach(function (step, i) {
      var done = i < L.step, active = i === L.step;
      ctx.font = (active ? 'bold ' : '') + '19px Georgia, serif';
      ctx.fillStyle = done ? '#8fd0a0' : (active ? '#f2c14e' : '#9fc3cf');
      ctx.fillText((done ? '✓ ' : (active ? '➤ ' : '· ')) + (i + 1) + '. ' + step.title, 110, y);
      ctx.font = '15px Georgia, serif'; ctx.fillStyle = '#c9d6da';
      ctx.fillText(step.task + '   —   ' + step.travel, 140, y + 22);
      y += 52;
    });
    var score = TP.ledgerScore(state);
    ctx.font = '17px Georgia, serif'; ctx.fillStyle = '#f4e8c8';
    ctx.fillText('Shrines lit ' + score.shrines + '/5    Tide-glass ' + score.tideGlass +
      '    Stamps ' + score.stamps + '/12    Journey ' + score.percent + '%', 110, y + 16);
    y += 58;
    ctx.font = 'italic 15px Georgia, serif'; ctx.fillStyle = '#9fc3cf';
    L.hints.slice(-3).forEach(function (hint) {
      ctx.fillText(hint, 110, y); y += 24;
    });
    ctx.font = '15px Georgia, serif'; ctx.fillStyle = '#c9b98a';
    ctx.fillText('P / Esc — back to the road', 110, 676);
    ctx.restore();
  };
})();
