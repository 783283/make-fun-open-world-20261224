/* audioLantern.js — procedural WebAudio: no files, no network.
 *
 * A tiny synth for the sounds the fiction promises: harbour bells,
 * gull cries, shrine chimes, the flare's whoosh, the guardian's
 * toll and a soft two-note post horn when a delivery lands. Music
 * is a slow pentatonic lantern-keeper's loop whose brightness
 * follows how many shrines burn. Everything starts on first input
 * (browser autoplay rules) and 0 mutes.
 */
(function () {
  'use strict';
  var TP = window.TP;
  var ctx = null, master = null, muted = false, musicTimer = 0, noteIx = 0;

  TP.audioInit = function () {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
  };
  TP.audioToggleMute = function () {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.5;
    return muted;
  };
  TP.audioMuted = function () { return muted; };

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ctx || muted) return;
    var t0 = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol || 0.15, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain); gain.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }
  function noiseBurst(dur, vol, filterFreq) {
    if (!ctx || muted) return;
    var len = Math.floor(ctx.sampleRate * dur);
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource(); src.buffer = buffer;
    var filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = filterFreq || 900;
    var gain = ctx.createGain(); gain.gain.value = vol || 0.12;
    src.connect(filter); filter.connect(gain); gain.connect(master);
    src.start();
  }

  TP.sfx = {
    flare: function () { noiseBurst(0.22, 0.10, 1400); tone(880, 0.18, 'triangle', 0.06, 440); },
    hit: function () { tone(220, 0.16, 'square', 0.07, 110); noiseBurst(0.1, 0.08, 600); },
    hurt: function () { tone(160, 0.28, 'sawtooth', 0.09, 90); },
    gather: function () { tone(1175, 0.22, 'sine', 0.10); tone(1568, 0.3, 'sine', 0.08, null, 0.07); },
    shrine: function () {
      [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.9, 'sine', 0.11, null, i * 0.13); });
    },
    delivery: function () { tone(392, 0.35, 'triangle', 0.14); tone(587, 0.55, 'triangle', 0.14, null, 0.18); },
    toll: function () { tone(98, 1.6, 'sine', 0.22); tone(147, 1.2, 'sine', 0.10); tone(196, 0.9, 'sine', 0.05); },
    bell: function () {
      [262, 392, 523, 784].forEach(function (f, i) { tone(f, 2.4, 'sine', 0.13, null, i * 0.22); });
    },
    gull: function () { tone(1320, 0.28, 'sine', 0.045, 880); },
    splash: function () { noiseBurst(0.35, 0.10, 500); },
    mount: function () { tone(330, 0.2, 'triangle', 0.10, 440); noiseBurst(0.08, 0.05, 2000); },
    talk: function () { tone(660, 0.09, 'triangle', 0.05, 760); }
  };

  /* The lantern-keeper's loop: pentatonic plucks over a soft drone,
   * one note every ~0.9s, brighter as shrines are lit. Called from
   * the main loop with dt; silent until audioInit on first input. */
  var SCALE = [262, 294, 330, 392, 440, 523, 587, 659];
  TP.audioMusicTick = function (state, dt) {
    if (!ctx || muted || state.mode === 'title') return;
    musicTimer -= dt;
    if (musicTimer > 0) return;
    musicTimer = 0.92;
    var lit = state.ledger.shrinesLit.filter(Boolean).length;
    var pattern = [0, 2, 4, 3, 5, 4, 2, 1, 0, 2, 4, 6, 5, 4, 3, 2];
    var idx = pattern[noteIx % pattern.length];
    noteIx++;
    tone(SCALE[idx], 1.1, 'triangle', 0.045 + lit * 0.008);
    if (noteIx % 8 === 0) tone(131, 3.2, 'sine', 0.05);   // harbour drone
    if (Math.random() < 0.06) TP.sfx.gull();
  };
})();
