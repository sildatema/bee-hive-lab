# Hive Lab design

**Why:** let a small group of friends try out Bee Swarm Simulator hives, including the new Hive Combos, and get a reasoned suggestion for the best layout.

**Goals**
- 50-slot editor: bee, level, gifted, mutation, lock.
- Live combo detection, total bonuses, and combos that are one bee away.
- Browse and place all 204 combos.
- Optimizer by hive colour and goal (honey, attack, capacity). Locked slots stay; with none locked it designs from nothing.
- Compare two hives; share a hive by link.
- Combo data in one file, labelled Test Realm, with a switch to score without combos.

**Non-goals:** real honey per hour, gear/beequip simulation, accounts, a server, macros.

**Must not happen:** estimates shown as facts; a layout that cannot be copied into the game (columns 2 and 4 sit half a slot higher; checked against an in-game screenshot).

**Approaches considered**
1. *Plain static page, no framework* (picked): nothing to install or build, GitHub Pages serves it as is.
2. *React/Vite app*: nicer for big apps, but adds a build step and upkeep.
3. *Extend an existing hive builder*: found none that is open to reuse and has an optimizer.

**Assumptions to show in the app**
- A bee counts for one combo; the same combo counts once; flipped shapes do not count.
- Gifted hive bonuses count once per bee type; event bees are limited to one of each.
- Ability strength and "lob"/proc effects are estimates. Proc estimates are editable.
