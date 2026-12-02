[![make.fun bounty](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200)
[![entry rank](https://make.fun/badge/best-gardening-game-20261201-2200/semutadv/gardening-game-entry/rank.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200)
[![entry reward](https://make.fun/badge/best-gardening-game-20261201-2200/semutadv/gardening-game-entry/reward.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200)

# Sunsoak Acres — a tiny gardening game

A complete little gardening game that runs in a desktop browser from static
files, with no build step and no network request. Twelve soil beds, a seed
pouch, a watering can, a harvest basket and a season calendar that turns
Spring → Summer → Autumn → Winter, eight days a season.

**The loop:** pick a seed (carrot, tomato, sunflower or pumpkin — each grows
on its own schedule and pays on its own) → plant it in a bed → keep the bed
watered with the can (refill at the well; rain does it for free) → watch it
grow through five stages you can tell apart at a glance → harvest when the
bed wears its gold RIPE tag → sell the basket at the market panel. Water and
soil moisture carry between days, ripe crops spoil if left, weeds creep into
empty beds, and every crop has a favourite season that grows it faster and
pays half again as much for it — so the real choice is always what to plant
now against what the season rewards.

**Controls:** mouse for everything (click a seed card or tool, then a bed;
click the well to refill; Sell and End Day are buttons), keys 1–4 to choose
seed/water/harvest/tidy, Q/E to cycle seeds, Space to end the day.

## Layout

- `game/index.html` — the page; everything is drawn on one canvas.
- `game/src/crops.js` — the crop catalogue and the season rules.
- `game/src/garden.js` — the garden's state and the day turn.
- `game/src/plants.js` — every crop painted procedurally, at every stage.
- `game/src/render.js` — the scene: beds, gardener, calendar, basket.
- `game/src/input.js` — clicks and keys, mapped to the tools.
- `game/src/particles.js` — droplets, sparkles, leaf bursts, coin notes.
- `game/src/shots.js` — the staged scenes the screenshots were taken from.
- `game/src/main.js` — boots the game (and paints one shot frame for `?shot=`).
- `main.ts` — the hand-in: copies `game/` and `screenshots/` to the output
  and writes `dossier.json` with the kit's vendored `buildDossier`.
- `screenshots/` — four renders of the game itself: spring watering (cover),
  a rainy summer planting, the autumn harvest, and a winter garden.

Serve it locally with `node serve.ts`, then open http://localhost:8080.
