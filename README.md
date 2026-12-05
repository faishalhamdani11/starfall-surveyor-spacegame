# Starfall Surveyor

[![make.fun bounty](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/faishalhamdani11/starfall-surveyor-spacegame/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/faishalhamdani11/starfall-surveyor-spacegame/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

Bounty: https://make.fun/bounty/best-space-exploration-game-20261204-1200

An original space exploration game for the desktop browser. You pilot the
survey ship **SV Starfall** on a star map of 8 sites - planets (Verdant
Prime, Ember Reach, Frostfall), the Ruins of Thren, the mysterious Signal
Deep, the Shard Belt, and two starports (Kepler Haven and Port Meridian).
Survey every site to win; run out of fuel away from a starport, or lose
your hull, and the ship is lost.

## How to play

Open `game/index.html` in a desktop browser (works offline, no installs).

- **Fly** with **WASD / arrow keys**, or **click a site** to autopilot
  there. Flying burns **Fuel** by distance flown.
- When you reach a site, press **E** (or the Scan button) to survey it.
  Each survey writes a discovery to the **ship's log** and earns **Data**;
  some sites hide hazards that damage your **Hull**, and a few hide bonus
  fuel caches. Discoveries are seeded, so a run is reproducible
  (`?seed=12345` for a different sector roll).
- **Starports** (gold rings) refuel and repair you for free - press **R**
  when docked.
- **Win:** survey all 8 sites. **Lose:** fuel reaches 0 away from a
  starport, or hull reaches 0.
- Controls: WASD/arrows fly, mouse click sets autopilot, **E** scan,
  **R** refuel + repair, **M** toggles sound. Win and game-over screens
  show your final resources and the full discovery log.

## Run the entry

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library.
