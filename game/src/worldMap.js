/* worldMap.js — one continuous tidal archipelago, six districts.
 *
 * Land is the union of soft elliptical island blobs perturbed by value
 * noise, so coastlines are organic but deterministic. Causeway roads
 * stitch the mainland districts together; the straits to Glasswind
 * Atoll and the summit approach are crossed by boat and glider.
 * Props (houses, pines, palms, reeds, ruins, stalls, lantern posts)
 * are scattered once at load with a seeded RNG, culled per frame and
 * depth-sorted with the actors in main.js.
 */
(function () {
  'use strict';
  var TP = window.TP;

  /* Island blobs: centre, radii, district index. Overlapping blobs in
   * the west/north form the mainland; the atoll is a separate ring. */
  var BLOBS = [
    { x: 620,  y: 1780, rx: 560, ry: 430, d: 0 },  // Gullhaven
    { x: 980,  y: 1420, rx: 430, ry: 360, d: 0 },
    { x: 1180, y: 1080, rx: 520, ry: 420, d: 1 },  // Reedmarsh
    { x: 1620, y: 520,  rx: 640, ry: 430, d: 4 },  // Pinewatch
    { x: 1500, y: 900,  rx: 460, ry: 380, d: 4 },
    { x: 2050, y: 1820, rx: 620, ry: 470, d: 2 },  // Cinderfall
    { x: 1780, y: 1450, rx: 430, ry: 360, d: 2 },
    { x: 2980, y: 1980, rx: 520, ry: 400, d: 3 },  // Glasswind Atoll
    { x: 2820, y: 620,  rx: 660, ry: 520, d: 5 },  // Mount Vesper
    { x: 2320, y: 900,  rx: 480, ry: 400, d: 5 },
    { x: 2400, y: 1500, rx: 300, ry: 240, d: 2 },  // stepping islet
    { x: 1320, y: 1900, rx: 380, ry: 300, d: 2 },  // south causeway land
    { x: 1080, y: 1920, rx: 340, ry: 290, d: 0 }
  ];

  /* Signed land height: >0 is dry land, near 0 is beach, <0 is sea.
   * The same field drives walking collision, boat water, sand colour
   * and where props may stand, so they can never disagree. */
  function landHeight(x, y) {
    var best = -1e9;
    for (var i = 0; i < BLOBS.length; i++) {
      var b = BLOBS[i];
      var dx = (x - b.x) / b.rx, dy = (y - b.y) / b.ry;
      var v = 1 - (dx * dx + dy * dy);
      if (v > best) best = v;
    }
    var coast = (TP.noise2(x / 260, y / 260, 7) - 0.5) * 0.55
              + (TP.noise2(x / 90, y / 90, 13) - 0.5) * 0.18;
    return best + coast;
  }
  TP.landHeight = landHeight;
  TP.isLand = function (x, y) { return landHeight(x, y) > 0.02; };
  TP.isShallow = function (x, y) {
    var h = landHeight(x, y); return h > -0.16 && h <= 0.02;
  };

  /* District of a point = nearest district centre, weighted so the
   * atoll and summit keep their own palettes across their straits. */
  TP.districtAt = function (x, y) {
    var best = 0, bd = 1e18;
    for (var i = 0; i < TP.DISTRICTS.length; i++) {
      var c = TP.DISTRICTS[i];
      var d = TP.dist(x, y, c.cx, c.cy);
      if (d < bd) { bd = d; best = i; }
    }
    return TP.DISTRICTS[best];
  };

  /* Postal roads: polylines between landmarks. Drawn as packed-earth
   * ribbons with stone edging; the route ribbon (routeRibbon.js)
   * follows these where it can. */
  TP.ROADS = [
    [[620, 1780], [820, 1560], [1040, 1300], [1180, 1080]],          // port->marsh
    [[1180, 1080], [1380, 820], [1620, 560]],                        // marsh->pines
    [[620, 1780], [1080, 1900], [1560, 1880], [2050, 1820]],         // port->dunes
    [[2050, 1820], [2260, 1520], [2400, 1500]],                      // dunes->islet dock
    [[1620, 560], [2050, 700], [2460, 700], [2820, 640]],            // pines->vesper
    [[2050, 1820], [2320, 1300], [2560, 940], [2820, 700]],          // dune pass->summit
    [[2980, 1980], [2980, 1760]]                                    // atoll causeway stub
  ];
  function distToSegment(px, py, ax, ay, bx, by) {
    var vx = bx - ax, vy = by - ay;
    var t = TP.clamp(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1), 0, 1);
    return TP.dist(px, py, ax + vx * t, ay + vy * t);
  }
  TP.roadDistance = function (x, y) {
    var best = 1e9;
    for (var r = 0; r < TP.ROADS.length; r++) {
      var road = TP.ROADS[r];
      for (var i = 0; i + 1 < road.length; i++) {
        var d = distToSegment(x, y, road[i][0], road[i][1], road[i + 1][0], road[i + 1][1]);
        if (d < best) best = d;
      }
    }
    return best;
  };

  /* ---- Prop scatter -------------------------------------------------
   * Kinds are drawn by main.js drawProp(). Density follows district:
   * pines crowd Pinewatch, reeds the marsh, palms the atoll, cacti
   * and buried coaches the dunes, prayer-flag poles the summit. */
  TP.props = [];
  TP.buildProps = function () {
    var rand = TP.rng(20261224);
    var kindsByDistrict = {
      gullhaven: ['house', 'stall', 'crate', 'tree', 'tree', 'barrel'],
      reedmarsh: ['reed', 'reed', 'willow', 'boardwalk', 'reed', 'crate'],
      cinderfall: ['cactus', 'rock', 'cactus', 'rock', 'cactus', 'rock'],
      glasswind: ['palm', 'palm', 'rock', 'stall', 'shell', 'palm'],
      pinewatch: ['pine', 'pine', 'pine', 'rock', 'house', 'pine'],
      vesper: ['snowPine', 'rock', 'flagPole', 'snowPine', 'pine', 'rock']
    };
    var tries = 0;
    while (TP.props.length < 2400 && tries < 30000) {
      tries++;
      var x = 60 + rand() * (TP.WORLD_W - 120);
      var y = 60 + rand() * (TP.WORLD_H - 120);
      if (!TP.isLand(x, y)) continue;
      if (TP.roadDistance(x, y) < 46) continue;         // keep roads clear
      var district = TP.districtAt(x, y);
      var kinds = kindsByDistrict[district.id];
      var kind = kinds[Math.floor(rand() * kinds.length)];
      /* Houses cluster near district centres; wilderness stays wild. */
      if ((kind === 'house' || kind === 'stall') &&
          TP.dist(x, y, district.cx, district.cy) > 340) continue;
      TP.props.push({
        kind: kind, x: x, y: y,
        s: 0.8 + rand() * 0.55, seed: rand(),
        district: district.id
      });
    }
    /* Harbour dressing that must read in the cover shot: cranes,
     * moored hulls and the post-office row along the Gullhaven quay. */
    var quay = [[430, 1960], [560, 2020], [720, 2040], [880, 1990]];
    for (var i = 0; i < quay.length; i++) {
      TP.props.push({ kind: 'crane', x: quay[i][0], y: quay[i][1], s: 1, seed: i / 4, district: 'gullhaven' });
    }
    TP.props.sort(function (a, b) { return a.y - b.y; });
  };

  /* ---- Ground rendering ---------------------------------------------
   * Tiles of 32px, culled to the camera. Colour layers, back to
   * front: deep sea, shallow shelf, foam edge, sand, district ground
   * mottled by noise, road ribbon, marsh pools, snow cap. */
  TP.drawGround = function (ctx, cam, t) {
    var tile = 32;
    var x0 = Math.floor(cam.x / tile) * tile, y0 = Math.floor(cam.y / tile) * tile;
    for (var y = y0; y < cam.y + 760; y += tile) {
      for (var x = x0; x < cam.x + 1340; x += tile) {
        var cx = x + tile / 2, cy = y + tile / 2;
        var h = landHeight(cx, cy);
        var col;
        if (h <= -0.35) {
          var wave = TP.noise2(cx / 140 + t * 0.05, cy / 140, 3);
          col = wave > 0.62 ? '#17506e' : '#12425f';
        } else if (h <= -0.08) {
          col = '#1d6a86';
        } else if (h <= 0.02) {
          var foam = 0.5 + 0.5 * Math.sin(t * 1.6 + cx * 0.02 + cy * 0.013);
          col = foam > 0.72 ? '#cfe8dd' : '#3f93a4';
        } else if (h <= 0.10) {
          col = '#ecd9a3';                                   // beach sand
        } else {
          var d = TP.districtAt(cx, cy);
          var mottle = TP.noise2(cx / 110, cy / 110, 21);
          col = mottle > 0.55 ? d.ground : d.ground2;
          if (d.id === 'reedmarsh' && TP.noise2(cx / 150, cy / 150, 31) > 0.68) col = '#2e5f63';
          if (d.id === 'vesper' && h > 0.62) col = '#eef2f6'; // snow cap
          if (d.id === 'cinderfall' && TP.noise2(cx / 90, cy / 90, 41) > 0.66) col = '#eccd85';
          var rd = TP.roadDistance(cx, cy);
          if (rd < 30) col = rd < 22 ? '#c9a86a' : '#a98a52';
        }
        ctx.fillStyle = col;
        ctx.fillRect(x - cam.x, y - cam.y, tile + 1, tile + 1);
      }
    }
    /* Sun glints on open water, deterministic sparkle field. */
    ctx.fillStyle = 'rgba(255,244,200,0.5)';
    var rand = TP.rng(99);
    for (var i = 0; i < 90; i++) {
      var gx = cam.x + rand() * 1280, gy = cam.y + rand() * 720;
      if (landHeight(gx, gy) < -0.1 && Math.sin(t * 2 + i * 1.7) > 0.55) {
        ctx.fillRect(gx - cam.x, gy - cam.y, 7, 2);
      }
    }
  };

  /* The full-atlas backdrop (M key and cover art): the whole
   * archipelago sampled coarsely, parchment sea, ink coast. */
  TP.drawAtlas = function (ctx, ox, oy, w, h) {
    var step = 14;
    for (var y = 0; y < h; y += step) {
      for (var x = 0; x < w; x += step) {
        var wx = (x / w) * TP.WORLD_W, wy = (y / h) * TP.WORLD_H;
        var lh = landHeight(wx, wy);
        ctx.fillStyle = lh > 0.02 ? TP.districtAt(wx, wy).ground
          : (lh > -0.12 ? '#7fb3b0' : '#2c5d74');
        ctx.fillRect(ox + x, oy + y, step + 1, step + 1);
      }
    }
  };
})();
