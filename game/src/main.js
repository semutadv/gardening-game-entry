// main.js — Sunsoak Acres, booted.
//
// Owns the canvas, the clock and the conversation between the garden's rules
// (garden.js), its painter (render.js) and its controls (input.js). A played
// game runs on requestAnimationFrame; a screenshot (?shot=cover and friends)
// paints one staged frame from shots.js and stops, so the maker's screenshots
// are the game's own renders, byte for byte the same on every visit.

import { Garden } from './garden.js';
import { CROPS } from './crops.js';
import { Particles } from './particles.js';
import { HEIGHT, WIDTH, bedRect, drawScene } from './render.js';
import { applyBedTool, hitTest } from './input.js';
import { buildShotScene } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(location.search);

function fitCanvas() {
  const scale = Math.min(window.innerWidth / WIDTH, window.innerHeight / HEIGHT);
  canvas.style.width = `${Math.floor(WIDTH * scale)}px`;
  canvas.style.height = `${Math.floor(HEIGHT * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

if (params.has('shot')) {
  const { garden, view } = buildShotScene(params.get('shot'));
  const paint = () => {
    drawScene(ctx, garden, { hoverBed: -1, ...view });
    window.__shotReady = true;
  };
  paint();
  if (document.fonts?.ready) document.fonts.ready.then(paint);
} else {
  startGame();
}

function startGame() {
  const garden = new Garden();
  garden.hoverBed = -1;
  const particles = new Particles();
  const view = { t: 0, gardenerAction: 'idle', holding: null, banner: null, hint: null };
  let actionTimer = 0;
  let last = performance.now();

  const announce = (text) => {
    if (status) status.textContent = text;
  };

  function showBanner(text, sub) {
    view.banner = { text, sub, alpha: 1 };
  }

  function endDay() {
    const ripeBefore = new Set(garden.beds.map((bed, i) => (garden.isRipe(bed) ? i : -1)).filter((i) => i >= 0));
    const seasonBefore = garden.season;
    const events = garden.endDay();
    garden.beds.forEach((bed, i) => {
      if (garden.isRipe(bed) && !ripeBefore.has(i)) {
        const r = bedRect(i);
        particles.sparkle(r.x + r.w / 2, r.y + 30, 7);
      }
    });
    if (garden.season !== seasonBefore) {
      const favoured = CROPS.filter((crop) => crop.favouriteSeason === garden.season).map((crop) => crop.name);
      showBanner(`${garden.season} · Day 1`, favoured.length ? `${favoured.join(' & ')} love this season ★` : 'A new season turns');
    } else if (garden.weather.id === 'rain') {
      showBanner(`Day ${garden.day} — Rain`, 'Every bed drank its fill');
    } else {
      showBanner(`${garden.season} · Day ${garden.day}`, garden.weather.name);
    }
    if (events.includes('spoiled')) particles.note(640, 300, 'A ripe crop spoiled!', '#c0392b');
    announce(`Day ${garden.day} of ${garden.season}. ${garden.weather.name}. ${garden.coins} coins.`);
  }

  function stagePoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * HEIGHT,
    };
  }

  canvas.addEventListener('pointermove', (event) => {
    const p = stagePoint(event);
    const hit = hitTest(p.x, p.y);
    garden.hoverBed = hit?.kind === 'bed' ? hit.index : -1;
    canvas.style.cursor = hit ? 'pointer' : 'default';
  });

  canvas.addEventListener('pointerdown', (event) => {
    const p = stagePoint(event);
    const hit = hitTest(p.x, p.y);
    if (!hit) return;
    if (hit.kind === 'seed') {
      garden.seedIndex = hit.index;
      garden.tool = 'plant';
      view.hint = null;
    } else if (hit.kind === 'tool') {
      garden.tool = hit.tool;
      view.hint = null;
    } else if (hit.kind === 'sell') {
      const total = garden.sellAll();
      if (total > 0) {
        particles.note(1164, 545, `+${total}c`, '#2e7d32');
        announce(`Sold the basket for ${total} coins.`);
      }
    } else if (hit.kind === 'endday') {
      endDay();
    } else if (hit.kind === 'well') {
      const outcome = garden.refillCan();
      if (outcome === 'refilled') particles.splash(999, 268, 8);
    } else if (hit.kind === 'bed') {
      const result = applyBedTool(garden, hit.index, particles);
      view.gardenerAction = result.action;
      view.holding = result.holding ?? null;
      actionTimer = result.action === 'water' ? 0.55 : 0.4;
      if (result.outcome === 'broke') view.hint = 'Not enough coins for that seed — sell the basket first.';
      else if (result.outcome === 'soaked') view.hint = 'That bed is already soaked.';
      else if (result.outcome === 'not-ripe') view.hint = 'Nothing ripe there yet — ripe beds wear a gold RIPE tag.';
      else if (result.outcome === 'blocked') view.hint = 'That bed is taken — tidy it or pick another.';
      else view.hint = null;
    }
  });

  window.addEventListener('keydown', (event) => {
    if (event.key >= '1' && event.key <= '4') {
      const n = Number(event.key);
      if (n === 1) garden.tool = 'plant';
      else garden.tool = ['water', 'harvest', 'tidy'][n - 2];
      view.hint = null;
    } else if (event.key === 'q' || event.key === 'Q') {
      garden.seedIndex = (garden.seedIndex + CROPS.length - 1) % CROPS.length;
      garden.tool = 'plant';
    } else if (event.key === 'e' || event.key === 'E') {
      garden.seedIndex = (garden.seedIndex + 1) % CROPS.length;
      garden.tool = 'plant';
    } else if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      endDay();
    } else if (event.key === 's' || event.key === 'S') {
      garden.sellAll();
    }
  });

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    view.t += dt;
    particles.step(dt);
    if (actionTimer > 0) {
      actionTimer -= dt;
      if (actionTimer <= 0) {
        view.gardenerAction = 'idle';
        view.holding = null;
      }
    }
    if (view.banner) {
      view.banner.alpha -= dt * 0.35;
      if (view.banner.alpha <= 0) view.banner = null;
    }
    drawScene(ctx, garden, { ...view, particles, hoverBed: garden.hoverBed });
    requestAnimationFrame(frame);
  }
  announce('Sunsoak Acres. Pick a seed, click a bed to plant it, water it, and end the day to watch it grow.');
  requestAnimationFrame(frame);
}
