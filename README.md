# Hive Lab

A hive and combo planner for Bee Swarm Simulator. Place 50 bees, see every active Hive Combo and bonus, let the optimizer look for a better layout, compare two hives, and share a hive with a link. It runs in the browser: no account and no server.

**The honey score is an estimate.** It compares hives; it does not predict honey per hour. The "How it works" tab lists what comes from the game and what is guessed.

## Run it yourself

Start any static file server in this folder, for example `py -m http.server 8137`, and open `http://localhost:8137`. Run the tests with `npm test` (Node 22, nothing to install).

## Update the combos

Hive Combos were still in the Test Realm on 25 December 2026 and may change. Save <https://bss-tools.com/hive-combos> as an HTML file, then run:

    node tools/build-combos.mjs saved-page.html 2026-12-25

Use the date you saved the page, then run `npm test`.

## Where things are

- `js/combos.js`: generated combo list
- `js/bees.js`: bee stats and abilities
- `js/tokens.js`: how often ability tokens appear, and how combo texts are read
- `js/gear.js`: equipment, amulets, badges, nectars, and the typical gear of each stage
- `js/beequips.js`: beequip stats and wearing rules, from the game data on the wiki
- `js/mygear.js`: the My gear page
- `js/score.js`: the scoring model and its constants
- `js/optimize.js`: the search
- `js/explain.js`: why a hive works, and which boosts suit it
- `js/app.js`: the interface
- `img/bees`: bee art

## Credits

Bee stats: [Bee Swarm Simulator Wiki](https://bee-swarm-simulator.fandom.com/wiki/Bees) (CC BY-SA). Combos: [BSS Tools](https://bss-tools.com/hive-combos), checked against [Dacha Zeyna](https://dachazeyna.com/en/bss/combos). Guide builds: [BSSMeta](https://bssmeta.org/guides/hive-meta).

Bee art © Onett, from Bee Swarm Simulator, used with permission. It is not covered by any licence this project gives.

Unofficial fan project, not affiliated with Onett or Roblox.
