# Salt & Signal — Atlas of the Drowned Post

![Competition](https://make.fun/badge/best-open-world-game-20261224-0000.svg)
![Rank](https://make.fun/badge/best-open-world-game-20261224-0000/783283/make-fun-open-world-20261224/rank.svg)
![Reward](https://make.fun/badge/best-open-world-game-20261224-0000/783283/make-fun-open-world-20261224/reward.svg)

Entry for the make.fun bounty **Make the best open world game**:
<https://make.fun/bounty/best-open-world-game-20261224-0000>

You are the last tide-post rider of the Saffron Shoals. The Drowned
Post carried letters between lantern posts until the Ninth Bell went
silent. Cross one continuous tidal archipelago — six districts, from
Gullhaven Port through Reedmarsh, the Cinderfall Dunes, Glasswind
Atoll and the Pinewatch Terraces to snowbound Mount Vesper — relight
five lantern shrines, deliver the sealed atlas page through a
seven-step quest chain, calm the Bell Guardian, and ring the bell.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with
any static server). The game is fully offline: no network requests,
no libraries, all art and sound generated in code.

| Input | Action |
| --- | --- |
| WASD / Arrows | Walk, ride, sail, glide |
| Mouse + Click | Aim and loose a lantern flare |
| E | Talk, light a shrine, ring the bell |
| F | Mount / dismount the brass strider; board / leave the sailboat at docks |
| Shift | Sprint (stamina) |
| Space | Paper-glider hop (once found on Mount Vesper) |
| M | Full atlas map |
| P / Esc | Pause — the post ledger |
| 0 | Mute |

Follow the gold route ribbon in the world, on the minimap and on the
atlas. The quest tracker (right side) always names the current task
and the travel mode it wants: foot, brass strider, sailboat, glider.

## What's in the world

- **One continuous map** (3840×2560) with six districts, each with
  its own palette, props and keeper NPC with dialogue and hints.
- **Nine named landmarks**: post office, five lantern shrines,
  buried mail coach, strider stable, Court of the Ninth Bell.
- **Seven-step delivery chain** plus side collecting: 18 tide-glass
  shards, 12 lost stamps, an optional terrace lantern.
- **Four travel modes**: on foot (wading shallows), the rideable
  brass strider (fastest on roads), the post sailboat between four
  docks, and a paper glider off the summit.
- **Living systems**: day/night cycle with lantern glow, rotating
  weather (rain, sea fog, salt wind), gloom-mite enemies, a boss
  with a toll-ring attack, hearts/stamina, compass, minimap, full
  atlas, pause ledger, title and win screens.
- **Procedural WebAudio**: bells, gulls, shrine chimes, flare
  whooshes and a pentatonic lantern-keeper's loop. No audio files.

## Layout

```
main.ts                  hand-in program (Node 22, stdlib only)
vendor/makefun-game.ts   make.fun kit library, copied unchanged
game/index.html          entry page
game/src/judgeBrief.js   the brief in data: districts, quest chain
game/src/worldMap.js     archipelago geography, roads, props, ground
game/src/routeRibbon.js  gold postal route to the active task
game/src/landmarkLore.js landmarks, keepers, collectibles, docks
game/src/questLedger.js  seven-step chain state machine + ledger page
game/src/mountAndSail.js foot / strider / sail / glide travel rules
game/src/minimapHud.js   minimap, compass, tracker, full atlas
game/src/audioLantern.js procedural WebAudio
game/src/main.js         engine: loop, rendering, combat, boss, screens
screenshots/             four real renders of the game (1280×720)
```

Screenshot staging is built in: `game/index.html?scene=cover|route|quest|boss`
deterministically places the rider, quest step, weather and clock.

## Hand-in

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

copies `game/` and `screenshots/` into `out/` and writes
`out/dossier.json` via the vendored kit library.

MIT licensed — see `LICENSE`.
