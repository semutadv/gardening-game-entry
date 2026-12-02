// garden.js — the state of one Sunsoak Acres garden and its rules.
//
// A garden is twelve soil beds, a seed pouch, a harvest basket, a coin purse
// and a watering can, all under a calendar of four eight-day seasons. Nothing
// here knows about pixels: render.js draws this state, input.js mutates it
// through the tool actions, and endDay() is the one place where time passes —
// water is drunk, crops grow, ripe fruit spoils, weeds creep in, the weather
// turns and the calendar page flips.

import { CROPS, DAYS_PER_SEASON, SEASONS, WEATHERS, growthRateFor, sellPriceFor } from './crops.js';

export const BED_COLS = 4;
export const BED_ROWS = 3;
export const CAN_CAPACITY = 100;
export const WATER_PER_BED = 25;
export const MOISTURE_TO_GROW = 25;

function emptyBed() {
  return { crop: -1, growth: 0, moisture: 55, weed: false, ripeDays: 0, spoiled: false };
}

export class Garden {
  // rng is injected so screenshot scenes (shots.js) can build a fixed garden;
  // a played game passes Math.random.
  constructor(rng = Math.random) {
    this.rng = rng;
    this.beds = Array.from({ length: BED_COLS * BED_ROWS }, emptyBed);
    this.seasonIndex = 0;
    this.day = 1;
    this.year = 1;
    this.weather = WEATHERS[0];
    this.coins = 60;
    this.canWater = CAN_CAPACITY;
    this.seeds = { carrot: 4, tomato: 3, sunflower: 2, pumpkin: 1 };
    this.basket = { carrot: 0, tomato: 0, sunflower: 0, pumpkin: 0 };
    this.tool = 'plant'; // 'plant' | 'water' | 'harvest' | 'tidy'
    this.seedIndex = 0;
    this.gardenerBed = -1; // the bed the gardener is standing at, -1 = the path
    this.harvestedTotal = 0;
    this.earnedTotal = 0;
  }

  get season() {
    return SEASONS[this.seasonIndex];
  }

  get selectedCrop() {
    return CROPS[this.seedIndex];
  }

  bedAt(col, row) {
    return this.beds[row * BED_COLS + col];
  }

  // Growth stage 0..4 for the painter: seeds, sprout, young, mature, ripe.
  stageOf(bed) {
    if (bed.crop < 0) return -1;
    if (bed.growth >= 1) return 4;
    return Math.min(3, Math.floor(bed.growth * 4));
  }

  isRipe(bed) {
    return bed.crop >= 0 && bed.growth >= 1 && !bed.spoiled;
  }

  // --- tool actions: each returns a short outcome word input.js turns into feedback ---

  plant(bed) {
    const crop = this.selectedCrop;
    if (bed.crop >= 0 || bed.weed || bed.spoiled) return 'blocked';
    if (this.seeds[crop.id] <= 0) {
      if (this.coins < crop.seedCost) return 'broke';
      this.coins -= crop.seedCost;
      this.seeds[crop.id] += 1;
    }
    this.seeds[crop.id] -= 1;
    bed.crop = CROPS.indexOf(crop);
    bed.growth = 0;
    bed.ripeDays = 0;
    bed.spoiled = false;
    return 'planted';
  }

  water(bed) {
    if (this.canWater < WATER_PER_BED) return 'empty-can';
    if (bed.moisture >= 100) return 'soaked';
    this.canWater -= WATER_PER_BED;
    bed.moisture = 100;
    return 'watered';
  }

  refillCan() {
    if (this.canWater >= CAN_CAPACITY) return 'can-full';
    this.canWater = CAN_CAPACITY;
    return 'refilled';
  }

  harvest(bed) {
    if (!this.isRipe(bed)) return 'not-ripe';
    const crop = CROPS[bed.crop];
    this.basket[crop.id] += crop.yieldCount;
    this.harvestedTotal += crop.yieldCount;
    Object.assign(bed, emptyBed(), { moisture: bed.moisture });
    return 'harvested';
  }

  tidy(bed) {
    if (bed.spoiled) {
      Object.assign(bed, emptyBed(), { moisture: bed.moisture });
      return 'cleared-spoiled';
    }
    if (bed.weed) {
      bed.weed = false;
      return 'weeded';
    }
    return 'nothing';
  }

  sellAll() {
    let total = 0;
    for (const crop of CROPS) {
      total += this.basket[crop.id] * sellPriceFor(crop, this.season);
      this.basket[crop.id] = 0;
    }
    this.coins += total;
    this.earnedTotal += total;
    return total;
  }

  basketValue() {
    return CROPS.reduce((sum, crop) => sum + this.basket[crop.id] * sellPriceFor(crop, this.season), 0);
  }

  // --- the day turn ---

  endDay() {
    const events = [];
    for (const bed of this.beds) {
      if (bed.crop >= 0 && !bed.spoiled) {
        if (bed.growth >= 1) {
          bed.ripeDays += 1;
          if (bed.ripeDays > 2) {
            bed.spoiled = true;
            events.push('spoiled');
          }
        } else if (bed.moisture >= MOISTURE_TO_GROW) {
          bed.growth = Math.min(1, bed.growth + growthRateFor(CROPS[bed.crop], this.season) / CROPS[bed.crop].growDays);
          if (bed.growth >= 1) events.push('ripened');
        }
      }
      bed.moisture = Math.max(0, bed.moisture - this.weather.drying);
      if (bed.crop < 0 && !bed.weed && this.rng() < 0.16) bed.weed = true;
    }
    if (this.weather.id === 'rain') {
      for (const bed of this.beds) bed.moisture = 100;
    }
    this.day += 1;
    if (this.day > DAYS_PER_SEASON) {
      this.day = 1;
      this.seasonIndex = (this.seasonIndex + 1) % SEASONS.length;
      if (this.seasonIndex === 0) this.year += 1;
      events.push('new-season');
    }
    this.weather = this.rollWeather();
    return events;
  }

  rollWeather() {
    const roll = this.rng();
    if (this.season === 'Winter') return roll < 0.45 ? WEATHERS[1] : WEATHERS[0];
    if (roll < 0.5) return WEATHERS[0];
    if (roll < 0.8) return WEATHERS[1];
    return WEATHERS[2];
  }
}
