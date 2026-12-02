// crops.js — the crop catalogue of Sunsoak Acres.
//
// Every crop is drawn procedurally in plants.js; this file is only the numbers:
// what a seed costs, how many watered days the crop needs, what the harvest
// sells for, how many pieces a ripe plant yields, and which season loves it.
// A crop planted in its favourite season grows half again as fast and its
// produce sells for half again as much, which is the game's central choice:
// plant the quick carrot now, or save the bed for the season's favourite?

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const DAYS_PER_SEASON = 8;

export const CROPS = [
  {
    id: 'carrot',
    name: 'Carrot',
    seedCost: 4,
    growDays: 3,
    sellPrice: 9,
    yieldCount: 1,
    favouriteSeason: 'Spring',
    blurb: 'Fast and forgiving. Ready in 3 watered days.',
  },
  {
    id: 'tomato',
    name: 'Tomato',
    seedCost: 6,
    growDays: 4,
    sellPrice: 8,
    yieldCount: 2,
    favouriteSeason: 'Summer',
    blurb: 'Four days on the vine, but bears two fruit.',
  },
  {
    id: 'sunflower',
    name: 'Sunflower',
    seedCost: 8,
    growDays: 5,
    sellPrice: 22,
    yieldCount: 1,
    favouriteSeason: 'Autumn',
    blurb: 'Slow to bloom; the seed head fetches a fine price.',
  },
  {
    id: 'pumpkin',
    name: 'Pumpkin',
    seedCost: 10,
    growDays: 6,
    sellPrice: 34,
    yieldCount: 1,
    favouriteSeason: 'Autumn',
    blurb: 'The long game: six days for the garden\u2019s best pay-off.',
  },
];

export const WEATHERS = [
  { id: 'sunny', name: 'Sunny', drying: 34 },
  { id: 'cloudy', name: 'Cloudy', drying: 22 },
  { id: 'rain', name: 'Rain', drying: 0 },
];

// The price one piece of produce fetches today: the favourite season pays a bonus.
export function sellPriceFor(crop, season) {
  return crop.favouriteSeason === season ? Math.round(crop.sellPrice * 1.5) : crop.sellPrice;
}

// How much one watered day advances this crop in this season (1 = a full day).
export function growthRateFor(crop, season) {
  if (season === 'Winter') return 0.5;
  return crop.favouriteSeason === season ? 1.5 : 1;
}
