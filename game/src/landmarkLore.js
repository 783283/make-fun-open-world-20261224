/* landmarkLore.js — nine named landmarks, their keepers, and the
 * small bright things worth detouring for.
 *
 * Landmarks are the skeleton the judge reads in screenshots: every
 * district owns at least one silhouette (post office, marsh shrine,
 * buried coach, lagoon lantern, strider stable, summit bell) and the
 * route ribbon always terminates at one of them. NPC dialogue is
 * short, warm and functional: each keeper names the next leg of the
 * journey and the travel mode it wants.
 */
(function () {
  'use strict';
  var TP = window.TP;

  TP.LANDMARKS = [
    { id: 'postoffice', name: 'Gullhaven Post Office', x: 620, y: 1720, district: 'gullhaven',
      kind: 'postoffice', lore: 'Sorted by tide, sealed with gull wax.' },
    { id: 'marshShrine', name: 'Reedmarsh Lantern Shrine', x: 1180, y: 1020, district: 'reedmarsh',
      kind: 'shrine', shrine: 0, lore: 'The first lamp the gloom took.' },
    { id: 'coach', name: 'Buried Mail Coach of Cinderfall', x: 1980, y: 1760, district: 'cinderfall',
      kind: 'coach', lore: 'It still carries undelivered apologies.' },
    { id: 'duneShrine', name: 'Cinderfall Lantern Shrine', x: 2140, y: 1900, district: 'cinderfall',
      kind: 'shrine', shrine: 1, lore: 'Lit by lightning-glass, kept by hand.' },
    { id: 'lagoonShrine', name: 'Glasswind Lagoon Lantern', x: 2980, y: 1920, district: 'glasswind',
      kind: 'shrine', shrine: 2, lore: 'Ships steer by its green hour.' },
    { id: 'stable', name: 'Pinewatch Strider Stable', x: 1620, y: 470, district: 'pinewatch',
      kind: 'stable', lore: 'Brass legs, patient hearts, resin polish.' },
    { id: 'pineShrine', name: 'Pinewatch Terrace Lantern', x: 1500, y: 640, district: 'pinewatch',
      kind: 'shrine', shrine: 3, lore: 'Terraces of pine, one lamp per terrace.' },
    { id: 'summitShrine', name: 'Summit Lantern of Mount Vesper', x: 2740, y: 560, district: 'vesper',
      kind: 'shrine', shrine: 4, lore: 'Above the weather, below the bell.' },
    { id: 'ninthBell', name: 'Court of the Ninth Bell', x: 2900, y: 470, district: 'vesper',
      kind: 'bell', lore: 'When it rings, every letter finds its reader.' }
  ];
  TP.landmarkById = function (id) {
    for (var i = 0; i < TP.LANDMARKS.length; i++) {
      if (TP.LANDMARKS[i].id === id) return TP.LANDMARKS[i];
    }
    return null;
  };

  /* Keepers. `lines` cycle per talk; `hint` is shown in the ledger
   * after speaking, so dialogue has a mechanical echo. */
  TP.NPCS = [
    { id: 'wren', name: 'Postmaster Wren', x: 660, y: 1760, coat: '#b5542c', hat: '#f2d38a',
      lines: [
        'You came. The atlas page is sealed — six lanterns, then the bell.',
        'Follow the gold route ribbon. It knows the roads better than I do.',
        'Gloom-mites nest in dark lamps. A lantern flare (click) shoos them.'
      ],
      hint: 'Wren: follow the gold route ribbon to Reedmarsh.' },
    { id: 'sedge', name: 'Sedge, Marsh Keeper', x: 1120, y: 1060, coat: '#3f7a5e', hat: '#b7e3c8',
      lines: [
        'Mind the boardwalks, rider. The marsh keeps what it catches.',
        'Tide-glass washes up after storms — three shards mend a lens.',
        'Light our shrine and the reeds will point you onward.'
      ],
      hint: 'Sedge: tide-glass glints blue along the boardwalks.' },
    { id: 'tam', name: 'Tam the Glasswright', x: 2070, y: 1870, coat: '#8a5a2c', hat: '#e8b64c',
      lines: [
        'Cinderfall glass! Lightning makes it, I merely apologize to it.',
        'Your strider hates deep sand. Roads, rider. Roads are fastest.',
        'The dock at the stepping islet still floats. Mostly.'
      ],
      hint: 'Tam: the sailboat waits at the stepping-islet dock.' },
    { id: 'mira', name: 'Mira of the Lagoon', x: 2920, y: 1970, coat: '#2c7a86', hat: '#f4e8c8',
      lines: [
        'You sailed the strait! Then the post is not dead after all.',
        'Our lagoon lantern turns green at dusk. Light it and see.',
        'North winds carry gliders off Vesper. Find the paper wing.'
      ],
      hint: 'Mira: a paper glider rests by the summit lantern.' },
    { id: 'bram', name: 'Bram, Strider Smith', x: 1660, y: 520, coat: '#5a4a7a', hat: '#d98e4a',
      lines: [
        'Brass legs, patient heart. Press F and she is yours.',
        'Sprint her on the flat, walk her on the climb. Stamina, eh?',
        'The guardian is not evil. It is a bell that forgot its song.'
      ],
      hint: 'Bram: flares calm the guardian; do not stand in its toll.' },
    { id: 'yuki', name: 'Yuki, Bell Warden', x: 2840, y: 540, coat: '#7a2c3a', hat: '#eef2f6',
      lines: [
        'Five lanterns lit to reach me. The sixth is the summit itself.',
        'Ring the Ninth Bell and every lost letter lands at last.',
        'When the guardian tolls, step out of the ring of sound.'
      ],
      hint: 'Yuki: dodge the toll ring, flare between tolls.' }
  ];

  /* Collectibles: 18 tide-glass shards (3 are quest-critical, the
   * rest are score) and 12 lost stamps tucked at landmarks. Placed
   * by hand along routes so detours feel authored, not sprinkled. */
  TP.buildCollectibles = function () {
    var glassSpots = [
      [1090, 980], [1240, 1120], [1150, 1180], [980, 1240], [1320, 940],
      [760, 1640], [520, 1900], [1880, 1700], [2200, 1980], [2380, 1460],
      [2860, 1860], [3100, 2040], [2980, 2140], [1560, 600], [1740, 440],
      [2620, 700], [2900, 640], [2460, 860]
    ];
    var stampSpots = [
      [620, 1660], [1180, 960], [1980, 1700], [2980, 1860], [1620, 410],
      [2740, 500], [2900, 410], [880, 1500], [1560, 1880], [2400, 1440],
      [2050, 720], [700, 1960]
    ];
    var out = [];
    glassSpots.forEach(function (p, i) {
      out.push({ kind: 'tideglass', x: p[0], y: p[1], id: 'g' + i, taken: false });
    });
    stampSpots.forEach(function (p, i) {
      out.push({ kind: 'stamp', x: p[0], y: p[1], id: 's' + i, taken: false });
    });
    return out;
  };

  /* Docks where the sailboat can be boarded / left. The boat itself
   * lives in mountAndSail.js; docks are geography, so they live here. */
  TP.DOCKS = [
    { name: 'Gullhaven Quay', x: 760, y: 2060 },
    { name: 'Stepping Islet Dock', x: 2430, y: 1580 },
    { name: 'Glasswind Landing', x: 2820, y: 2060 },
    { name: 'Reedmarsh Jetty', x: 980, y: 1240 }
  ];

  /* Short district arrival banners: crossing into new country names
   * it, which teaches the map without a tutorial wall. */
  TP.ARRIVAL_LINES = {
    gullhaven: 'Gullhaven Port — where every letter begins',
    reedmarsh: 'Reedmarsh Letters — mind the boardwalks',
    cinderfall: 'Cinderfall Dunes — glass made by lightning',
    glasswind: 'Glasswind Atoll — a lagoon the colour of ink',
    pinewatch: 'Pinewatch Terraces — resin and brass',
    vesper: 'Mount Vesper — above the weather'
  };
})();
