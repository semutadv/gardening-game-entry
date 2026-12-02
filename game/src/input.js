// input.js — turning clicks and keys into gardening.
//
// hitTest maps a stage point to the thing under it (a bed, a seed card, a
// tool button, the well, the Sell and End Day buttons), using the very
// rectangles render.js draws. applyBedTool runs the garden's own rule for
// the tool in hand and answers with feedback: droplets for water, sparkles
// for a harvest, and a floating note whenever coins or produce move.

import { CROPS } from './crops.js';
import { BED_COLS, BED_ROWS } from './garden.js';
import { LAYOUT, bedRect } from './render.js';

function inside(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export function hitTest(x, y) {
  for (let i = 0; i < BED_COLS * BED_ROWS; i++) {
    if (inside(x, y, bedRect(i))) return { kind: 'bed', index: i };
  }
  for (let i = 0; i < CROPS.length; i++) {
    if (inside(x, y, LAYOUT.seedCard(i))) return { kind: 'seed', index: i };
  }
  const tools = ['water', 'harvest', 'tidy'];
  for (let i = 0; i < tools.length; i++) {
    if (inside(x, y, LAYOUT.toolButton(i))) return { kind: 'tool', tool: tools[i] };
  }
  if (inside(x, y, LAYOUT.sellButton)) return { kind: 'sell' };
  if (inside(x, y, LAYOUT.endDayButton)) return { kind: 'endday' };
  if (inside(x, y, LAYOUT.well)) return { kind: 'well' };
  return null;
}

// Runs the current tool on a bed and dresses the result in particles.
// Returns { outcome, action } — main.js shows the action on the gardener.
export function applyBedTool(garden, index, particles) {
  const bed = garden.beds[index];
  const r = bedRect(index);
  const cx = r.x + r.w / 2;
  const topY = r.y + 26;
  garden.gardenerBed = index;
  if (garden.tool === 'plant') {
    const outcome = garden.plant(bed);
    if (outcome === 'planted') {
      particles.sparkle(cx, topY + 30, 5);
      particles.note(cx, topY, `${garden.selectedCrop.name} sown`, '#7a5200');
    }
    return { outcome, action: outcome === 'planted' ? 'plant' : 'idle' };
  }
  if (garden.tool === 'water') {
    const outcome = garden.water(bed);
    if (outcome === 'watered') {
      particles.splash(cx - 6, topY + 34, 11);
      particles.note(cx, topY, 'Watered', '#1f6fb2');
    }
    if (outcome === 'empty-can') particles.note(cx, topY, 'Can is empty — click the well!', '#c0392b');
    return { outcome, action: outcome === 'watered' ? 'water' : 'idle' };
  }
  if (garden.tool === 'harvest') {
    const crop = bed.crop >= 0 ? CROPS[bed.crop] : null;
    const outcome = garden.harvest(bed);
    if (outcome === 'harvested' && crop) {
      particles.leafBurst(cx, topY + 26, 8);
      particles.sparkle(cx, topY + 10, 6);
      particles.note(cx, topY - 6, `+${crop.yieldCount} ${crop.name}`, '#2e7d32');
      return { outcome, action: 'harvest', holding: crop.id };
    }
    return { outcome, action: 'idle' };
  }
  const outcome = garden.tidy(bed);
  if (outcome === 'weeded' || outcome === 'cleared-spoiled') {
    particles.leafBurst(cx, topY + 30, 5);
    particles.note(cx, topY, 'Tidied', '#7a5200');
  }
  return { outcome, action: outcome === 'nothing' ? 'idle' : 'tidy' };
}
