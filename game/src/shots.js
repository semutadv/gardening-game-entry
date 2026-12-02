// shots.js — the screenshot scenes.
//
// Each scene is a real garden, built with the game's own rules and painted by
// the game's own renderer; only the arrangement is staged, the way the kit's
// starter stages its shots. A scene fixes the season, the beds at their
// stages, the basket, the purse and the gardener mid-action, then steps the
// particles a fixed few ticks so the droplets hang in the same air every
// time. Open the game with ?shot=cover (or growth, harvest, winter) to see
// one; shots.json lists the four the entry hands in.

import { Garden } from './garden.js';
import { Particles } from './particles.js';
import { bedRect } from './render.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CROP_INDEX = { carrot: 0, tomato: 1, sunflower: 2, pumpkin: 3 };

function setBed(garden, index, cropId, growth, moisture, extra = {}) {
  const bed = garden.beds[index];
  bed.crop = cropId === null ? -1 : CROP_INDEX[cropId];
  bed.growth = growth;
  bed.moisture = moisture;
  Object.assign(bed, extra);
}

function plantPoint(index) {
  const r = bedRect(index);
  return { x: r.x + r.w / 2, y: r.y + r.h - 20 };
}

function coverScene() {
  const garden = new Garden(mulberry32(11));
  garden.day = 4;
  garden.coins = 86;
  garden.canWater = 75;
  garden.tool = 'water';
  garden.seeds = { carrot: 2, tomato: 2, sunflower: 1, pumpkin: 1 };
  garden.basket = { carrot: 3, tomato: 2, sunflower: 0, pumpkin: 0 };
  garden.harvestedTotal = 5;
  garden.earnedTotal = 41;
  setBed(garden, 0, 'carrot', 1, 82);
  setBed(garden, 1, 'carrot', 0.55, 60);
  setBed(garden, 2, 'tomato', 0.8, 72);
  setBed(garden, 3, 'sunflower', 0.5, 66);
  setBed(garden, 4, 'tomato', 1, 78);
  setBed(garden, 5, 'pumpkin', 0.35, 58);
  setBed(garden, 6, 'sunflower', 0.85, 74);
  setBed(garden, 7, 'carrot', 0.12, 90);
  setBed(garden, 8, 'pumpkin', 0.65, 48);
  setBed(garden, 9, null, 0, 40, { weed: true });
  setBed(garden, 10, 'tomato', 0.3, 18);
  setBed(garden, 11, null, 0, 52);
  garden.gardenerBed = 6;
  const particles = new Particles();
  // The pour arcs from the can's spout down onto the sunflower bed.
  particles.splash(786, 492, 9);
  const ripe = plantPoint(0);
  particles.sparkle(ripe.x, ripe.y - 44, 7);
  particles.step(0.2);
  return { garden, view: { t: 1.25, gardenerAction: 'water', particles } };
}

function growthScene() {
  const garden = new Garden(mulberry32(23));
  garden.seasonIndex = 1;
  garden.day = 6;
  garden.weather = { id: 'rain', name: 'Rain', drying: 0 };
  garden.coins = 132;
  garden.canWater = 40;
  garden.tool = 'plant';
  garden.seedIndex = 1;
  garden.seeds = { carrot: 1, tomato: 3, sunflower: 0, pumpkin: 2 };
  garden.basket = { carrot: 0, tomato: 4, sunflower: 1, pumpkin: 0 };
  garden.harvestedTotal = 9;
  garden.earnedTotal = 87;
  setBed(garden, 0, 'carrot', 0.8, 100);
  setBed(garden, 1, 'tomato', 0.55, 100);
  setBed(garden, 2, 'sunflower', 1, 100);
  setBed(garden, 3, 'pumpkin', 0.5, 96);
  setBed(garden, 4, 'carrot', 1, 100);
  setBed(garden, 5, 'tomato', 1, 100);
  setBed(garden, 6, 'sunflower', 0.3, 92);
  setBed(garden, 7, null, 0, 88);
  setBed(garden, 8, 'pumpkin', 0.85, 100);
  setBed(garden, 9, 'tomato', 0.15, 90);
  setBed(garden, 10, 'carrot', 0.4, 95);
  setBed(garden, 11, 'sunflower', 0.65, 100);
  garden.gardenerBed = 7;
  const particles = new Particles();
  const p = plantPoint(7);
  particles.sparkle(p.x, p.y - 16, 5);
  particles.note(p.x, p.y - 58, 'Tomato sown', '#7a5200');
  particles.step(0.1);
  return { garden, view: { t: 2.6, gardenerAction: 'plant', particles } };
}

function harvestScene() {
  const garden = new Garden(mulberry32(37));
  garden.seasonIndex = 2;
  garden.day = 3;
  garden.coins = 214;
  garden.canWater = 60;
  garden.tool = 'harvest';
  garden.seeds = { carrot: 3, tomato: 1, sunflower: 2, pumpkin: 0 };
  garden.basket = { carrot: 1, tomato: 2, sunflower: 2, pumpkin: 3 };
  garden.harvestedTotal = 18;
  garden.earnedTotal = 240;
  setBed(garden, 0, 'carrot', 1, 70);
  setBed(garden, 1, 'pumpkin', 1, 76);
  setBed(garden, 2, 'sunflower', 1, 72);
  setBed(garden, 3, 'tomato', 0.6, 55);
  setBed(garden, 4, 'carrot', 0.5, 62);
  setBed(garden, 5, 'pumpkin', 1, 80);
  setBed(garden, 6, 'tomato', 0.85, 66);
  setBed(garden, 7, 'sunflower', 0.4, 58);
  setBed(garden, 8, 'carrot', 0.15, 84);
  setBed(garden, 9, 'pumpkin', 1, 74);
  setBed(garden, 10, 'tomato', 0.35, 44);
  setBed(garden, 11, null, 0, 50, { weed: true });
  garden.gardenerBed = 5;
  const particles = new Particles();
  const p = plantPoint(5);
  particles.leafBurst(p.x, p.y - 26, 9);
  particles.sparkle(p.x, p.y - 52, 7);
  particles.note(p.x, p.y - 84, '+1 Pumpkin', '#2e7d32');
  particles.step(0.14);
  return { garden, view: { t: 0.7, gardenerAction: 'harvest', holding: 'pumpkin', particles } };
}

function winterScene() {
  const garden = new Garden(mulberry32(49));
  garden.seasonIndex = 3;
  garden.day = 2;
  garden.weather = { id: 'cloudy', name: 'Cloudy', drying: 22 };
  garden.coins = 96;
  garden.canWater = 100;
  garden.tool = 'water';
  garden.seeds = { carrot: 5, tomato: 0, sunflower: 1, pumpkin: 1 };
  garden.basket = { carrot: 2, tomato: 0, sunflower: 0, pumpkin: 0 };
  garden.harvestedTotal = 21;
  garden.earnedTotal = 268;
  setBed(garden, 0, 'carrot', 0.55, 66);
  setBed(garden, 1, 'carrot', 0.2, 48);
  setBed(garden, 2, 'carrot', 0.3, 58);
  setBed(garden, 3, 'sunflower', 0.18, 70);
  setBed(garden, 4, null, 0, 40, { weed: true });
  setBed(garden, 5, 'pumpkin', 0.9, 62, { spoiled: true });
  setBed(garden, 6, 'carrot', 1, 74);
  setBed(garden, 7, null, 0, 52);
  setBed(garden, 8, 'tomato', 0.45, 36);
  setBed(garden, 9, 'tomato', 0.6, 20);
  setBed(garden, 10, 'carrot', 0.1, 80);
  setBed(garden, 11, null, 0, 55);
  garden.gardenerBed = 3;
  const particles = new Particles();
  const p = plantPoint(6);
  particles.sparkle(p.x, p.y - 40, 6);
  particles.step(0.12);
  return { garden, view: { t: 1.9, gardenerAction: 'idle', particles } };
}

const SCENES = { cover: coverScene, growth: growthScene, harvest: harvestScene, winter: winterScene };

export function buildShotScene(name) {
  const make = SCENES[name] ?? SCENES.cover;
  return make();
}
