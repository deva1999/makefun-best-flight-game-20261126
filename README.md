# makefun-best-flight-game-20261126

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/deva1999/makefun-best-flight-game-20261126/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/deva1999/makefun-best-flight-game-20261126/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

**SKYPOST — the archipelago mail run.** A complete flight game in plain static files: open `game/index.html` in a desktop browser and fly, no network, no build step, no libraries. You pilot a yellow seaplane out of Kirana Field at golden hour, thread eight glowing gates strung between the islands of a seeded archipelago, and land back on the strip to deliver the mail. Chase view over painted terrain — dotted sea, plateau islands with lighthouses and huts, a lit runway — with a full instrument console: compass strip, speed and altitude tapes, an artificial horizon, and a throttle bar.

**How to fly:** Enter (or tap) to start. Steer with the arrow keys or WASD, or hold and drag the mouse. Throttle with E and Q. Bank to turn, climb with ↑, descend with ↓, and mind the stall: slow flight sinks. The next gate glows green; the rest wait in amber. Put her down gently on the Kirana Field runway once every gate is flown — a splashdown costs ten seconds and a tow back to the last gate.

**How it is made:** every frame is drawn by a hand-rolled perspective painter over a 2D canvas (`game/src/render.js`) from a seeded world (`game/src/world.js`), so a given seed always grows the same islands and the same course. The screenshots in `screenshots/` are real renders of this code, posed deterministically by `game/src/shots.js` (see `shots.json`). `main.ts` is the hand-in program: it copies the game and its screenshots to the output directory and writes the judge's dossier with the vendored make.fun library. Play-test locally with `node serve.ts`.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---
<sub>Entered on [make.fun](https://make.fun/?ref=gx4yrk51&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>
