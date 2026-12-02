// render.js — everything Sunsoak Acres paints, in one pass over the state.
//
// The canvas is a fixed 1280x800 stage. The beds are the hero in the middle;
// the seed pouch and tools live on a wooden panel to the left, the season
// calendar and harvest basket on a panel to the right, and a top bar carries
// the title, the day and the purse. input.js hit-tests against the same
// layout constants exported here, so what is drawn is exactly what is
// clickable. The gardener stands at the bed last worked, holding the tool in
// hand — the watering can big and teal, so a screenshot cannot miss it.
//
// The paint itself is storybook-soft: gradient skies and soils, plank-built
// beds with furrowed earth, a fenced field behind them, soft shadows under
// everything that stands, and a warm vignette over the whole frame. Every
// fleck of texture is placed by a fixed hash of its index, never by chance,
// so a bed looks the same in every frame and every screenshot.

import { CROPS, SEASONS, sellPriceFor } from './crops.js';
import { BED_COLS, BED_ROWS, CAN_CAPACITY, MOISTURE_TO_GROW } from './garden.js';
import { drawPlant, drawSpoiled, drawWeed } from './plants.js';

export const WIDTH = 1280;
export const HEIGHT = 800;

const FONT = 'Verdana, Geneva, sans-serif';

export const LAYOUT = {
  bedsX: 248,
  bedsY: 316,
  bedW: 180,
  bedH: 112,
  bedGapX: 18,
  bedGapY: 16,
  leftPanel: { x: 12, y: 76, w: 208, h: 712 },
  rightPanel: { x: 1060, y: 76, w: 208, h: 712 },
  seedCard: (i) => ({ x: 24, y: 118 + i * 92, w: 184, h: 84 }),
  toolButton: (i) => ({ x: 24, y: 518 + i * 62, w: 184, h: 54 }),
  sellButton: { x: 1072, y: 560, w: 184, h: 52 },
  endDayButton: { x: 836, y: 712, w: 186, h: 60 },
  well: { x: 968, y: 252, w: 62, h: 66 },
};

export function bedRect(index) {
  const col = index % BED_COLS;
  const row = Math.floor(index / BED_COLS);
  return {
    x: LAYOUT.bedsX + col * (LAYOUT.bedW + LAYOUT.bedGapX),
    y: LAYOUT.bedsY + row * (LAYOUT.bedH + LAYOUT.bedGapY),
    w: LAYOUT.bedW,
    h: LAYOUT.bedH,
  };
}

const SEASON_ART = {
  Spring: { skyTop: '#8fd4f5', skyMid: '#c4ecfb', skyBottom: '#eefdfd', grass: '#7cc45f', grassDark: '#5da347', accent: '#e77fb0' },
  Summer: { skyTop: '#6ec3f0', skyMid: '#b5e6fb', skyBottom: '#e6f9ff', grass: '#63b84e', grassDark: '#4c9840', accent: '#f7b731' },
  Autumn: { skyTop: '#eda964', skyMid: '#f7cf9a', skyBottom: '#fdf0d5', grass: '#bfa050', grassDark: '#a1823c', accent: '#e2703a' },
  Winter: { skyTop: '#a9c2da', skyMid: '#cfdfec', skyBottom: '#f2f7fa', grass: '#e9eff3', grassDark: '#ccd8e1', accent: '#7fb2d9' },
};

// --- tiny colour kit -------------------------------------------------------

function rgb(hex) {
  if (hex.startsWith('#')) {
    return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  }
  const m = hex.match(/[\d.]+/g);
  return [Number(m[0]), Number(m[1]), Number(m[2])];
}

function mix(a, b, t) {
  const A = rgb(a);
  const B = rgb(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
}

function shade(hex, t) {
  return t < 0 ? mix(hex, '#1a0f05', -t) : mix(hex, '#ffffff', t);
}

// A fixed 0..1 hash of an index: texture that never moves between frames.
function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function vgrad(ctx, x, y, w, h, stops) {
  const g = ctx.createLinearGradient(x, y, x, y + h);
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function softShadow(ctx, fn) {
  ctx.save();
  ctx.shadowColor = 'rgba(59,36,8,0.30)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  fn();
  ctx.restore();
}

function groundShadow(ctx, x, y, rx, ry, alpha = 0.16) {
  ctx.fillStyle = `rgba(30,40,10,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function panel(ctx, x, y, w, h) {
  softShadow(ctx, () => {
    ctx.fillStyle = '#f7e3b0';
    rr(ctx, x, y, w, h, 14);
    ctx.fill();
  });
  ctx.fillStyle = vgrad(ctx, x, y, w, h, [[0, '#fffaf0'], [1, '#ffefc2']]);
  rr(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.2;
  rr(ctx, x + 3.5, y + 3.5, w - 7, h - 7, 11);
  ctx.stroke();
}

function header(ctx, x, y, text) {
  ctx.fillStyle = '#8a5a2b';
  ctx.font = `700 14px ${FONT}`;
  ctx.textAlign = 'left';
  try { ctx.letterSpacing = '1.2px'; } catch { /* older canvas: no spacing */ }
  ctx.fillText(text, x, y);
  try { ctx.letterSpacing = '0px'; } catch { /* noop */ }
  const w = Math.min(64, ctx.measureText(text).width);
  const g = ctx.createLinearGradient(x, 0, x + w + 26, 0);
  g.addColorStop(0, 'rgba(199,141,29,0.85)');
  g.addColorStop(1, 'rgba(199,141,29,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y + 5, w + 26, 2.2);
}

function coin(ctx, x, y, r = 9) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.2, x, y, r * 1.15);
  g.addColorStop(0, '#ffe082');
  g.addColorStop(0.6, '#f4b942');
  g.addColorStop(1, '#d99a22');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#b97e10';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = '#a86e0a';
  ctx.font = `700 ${r + 2}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('c', x, y + r * 0.42);
}

// A tiny crop glyph for lists and cards: the same marks the bed signs carry.
export function cropGlyph(ctx, cropId, x, y, s = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  if (cropId === 'carrot') {
    ctx.strokeStyle = '#3f9e3f';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (const a of [-0.5, 0, 0.5]) {
      ctx.beginPath();
      ctx.moveTo(0, -2);
      ctx.quadraticCurveTo(Math.sin(a) * 6, -8, Math.sin(a) * 9, -13);
      ctx.stroke();
    }
    const g = ctx.createLinearGradient(-5, 0, 5, 0);
    g.addColorStop(0, '#d96a0d');
    g.addColorStop(0.45, '#ff9a3d');
    g.addColorStop(1, '#e8730c');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-5, -2);
    ctx.lineTo(5, -2);
    ctx.lineTo(0, 12);
    ctx.closePath();
    ctx.fill();
  } else if (cropId === 'tomato') {
    const g = ctx.createRadialGradient(-3, -1, 1.5, 0, 2, 10);
    g.addColorStop(0, '#ff8a75');
    g.addColorStop(0.55, '#e23b2e');
    g.addColorStop(1, '#b71f16');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 2, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.ellipse(-3, -1.5, 2.8, 1.8, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2e7d32';
    ctx.fillRect(-1.4, -9, 2.8, 5);
    ctx.beginPath();
    ctx.ellipse(-3.4, -6.4, 3.2, 1.6, -0.5, 0, Math.PI * 2);
    ctx.ellipse(3.4, -6.4, 3.2, 1.6, 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (cropId === 'sunflower') {
    for (let layer = 0; layer < 2; layer++) {
      ctx.fillStyle = layer === 0 ? '#e89b0c' : '#f7b731';
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.rotate(((i + layer * 0.5) / 8) * Math.PI * 2);
        ctx.beginPath();
        ctx.ellipse(0, -8, 3, 6.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.fillStyle = '#6b4423';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#96682f';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(Math.cos(i * 2.4) * 2.6, Math.sin(i * 2.4) * 2.6, 1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const g = ctx.createRadialGradient(-3.5, -2.5, 2, 0, 2, 13);
    g.addColorStop(0, '#ffab4a');
    g.addColorStop(0.6, '#ef7d1a');
    g.addColorStop(1, '#cf6206');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 2, 10, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(166,74,4,0.6)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 2, 4.5, 7.4, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#2e7d32';
    ctx.fillRect(-1.6, -9, 3.2, 5);
  }
  ctx.restore();
}

function weatherIcon(ctx, weather, x, y, s = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  if (weather.id === 'sunny') {
    ctx.strokeStyle = '#f39c12';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const inner = i % 2 ? 10.5 : 11.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      ctx.lineTo(Math.cos(a) * 15, Math.sin(a) * 15);
      ctx.stroke();
    }
    const g = ctx.createRadialGradient(-2.5, -3, 1.5, 0, 0, 9.5);
    g.addColorStop(0, '#ffe97a');
    g.addColorStop(1, '#ffd83d');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const g = ctx.createLinearGradient(0, -10, 0, 9);
    if (weather.id === 'rain') {
      g.addColorStop(0, '#aebfd0');
      g.addColorStop(1, '#7e97ad');
    } else {
      g.addColorStop(0, '#d3dde6');
      g.addColorStop(1, '#a9bac8');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(-6, 2, 7, 0, Math.PI * 2);
    ctx.arc(2, -2, 9, 0, Math.PI * 2);
    ctx.arc(9, 3, 6, 0, Math.PI * 2);
    ctx.fill();
    if (weather.id === 'rain') {
      ctx.strokeStyle = '#4aa3e8';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      for (const dx of [-7, 0, 7]) {
        ctx.beginPath();
        ctx.moveTo(dx, 10);
        ctx.lineTo(dx - 2.5, 17);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

// --- scenery ---------------------------------------------------------------

function drawCloud(ctx, cx, cy, s, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(168,198,224,0.5)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 9 * s, 44 * s, 13 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  for (const [dx, dy, r] of [[-30, 4, 15], [-8, -6, 21], [16, -9, 24], [36, 2, 16], [4, 6, 20]]) {
    ctx.beginPath();
    ctx.arc(cx + dx * s, cy + dy * s, r * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawScenery(ctx, garden, art, t) {
  // Sky: a three-stop wash, a glowing sun, and slow puffy clouds.
  const sky = ctx.createLinearGradient(0, 0, 0, 340);
  sky.addColorStop(0, art.skyTop);
  sky.addColorStop(0.55, art.skyMid);
  sky.addColorStop(1, art.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, 344);
  if (garden.season !== 'Winter') {
    const sunX = 872;
    const sunY = 88;
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 96);
    glow.addColorStop(0, 'rgba(255,224,102,0.55)');
    glow.addColorStop(1, 'rgba(255,224,102,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 96, sunY - 96, 192, 192);
    ctx.strokeStyle = 'rgba(255,205,60,0.5)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + t * 0.03;
      ctx.beginPath();
      ctx.moveTo(sunX + Math.cos(a) * 40, sunY + Math.sin(a) * 40);
      ctx.lineTo(sunX + Math.cos(a) * 50, sunY + Math.sin(a) * 50);
      ctx.stroke();
    }
    const sg = ctx.createRadialGradient(sunX - 9, sunY - 10, 4, sunX, sunY, 33);
    sg.addColorStop(0, '#fff3a0');
    sg.addColorStop(0.7, '#ffd83d');
    sg.addColorStop(1, '#ffc61a');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 30, 0, Math.PI * 2);
    ctx.fill();
  }
  drawCloud(ctx, ((330 + t * 6) % (WIDTH + 260)) - 130, 84, 1, 0.95);
  drawCloud(ctx, ((590 + t * 4.2) % (WIDTH + 260)) - 130, 138, 0.66, 0.85);
  drawCloud(ctx, ((790 + t * 5) % (WIDTH + 260)) - 130, 52, 0.8, 0.9);
  drawCloud(ctx, ((150 + t * 3.4) % (WIDTH + 260)) - 130, 168, 0.5, 0.7);
  if (garden.season === 'Spring' || garden.season === 'Summer') {
    ctx.strokeStyle = 'rgba(70,90,110,0.55)';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    for (const [bx, by, bs] of [[420, 108, 1], [462, 92, 0.7]]) {
      const bob = Math.sin(t * 1.4 + bx) * 2.5;
      ctx.beginPath();
      ctx.arc(bx - 6 * bs, by + bob, 6 * bs, Math.PI * 1.15, Math.PI * 1.85);
      ctx.arc(bx + 6 * bs, by + bob, 6 * bs, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
  }
  // Far hills, then a nearer band, then a fringe of little trees.
  ctx.fillStyle = mix(art.grassDark, art.skyBottom, 0.45);
  ctx.beginPath();
  ctx.ellipse(180, 356, 460, 66, 0, Math.PI, Math.PI * 2);
  ctx.ellipse(1060, 362, 520, 76, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = shade(art.grassDark, 0.10);
  ctx.beginPath();
  ctx.ellipse(320, 366, 430, 54, 0, Math.PI, Math.PI * 2);
  ctx.ellipse(960, 370, 470, 58, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 11; i++) {
    const tx = 252 + i * 76 + hash(i * 3) * 22;
    const tr = 9 + hash(i * 7) * 8;
    if ((tx > 250 && tx < 400) || (tx > 880 && tx < 990)) continue; // cottage & tree stand here
    ctx.fillStyle = mix(art.grassDark, art.skyTop, 0.18);
    ctx.beginPath();
    ctx.arc(tx, 338 - tr * 0.4, tr, 0, Math.PI * 2);
    ctx.arc(tx + tr * 0.8, 340 - tr * 0.3, tr * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }
  drawFence(ctx, garden.season);
  // The grass field: a lit gradient, mow stripes, tufts and seasonal flecks.
  ctx.fillStyle = vgrad(ctx, 0, 330, WIDTH, HEIGHT - 330, [[0, shade(art.grass, 0.13)], [0.35, art.grass], [1, art.grassDark]]);
  ctx.fillRect(0, 330, WIDTH, HEIGHT - 330);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 330, WIDTH, HEIGHT - 330);
  ctx.clip();
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(20,60,10,0.045)';
    ctx.beginPath();
    ctx.moveTo(i * 170 - 60, 330);
    ctx.lineTo(i * 170 + 25, 330);
    ctx.lineTo(i * 170 - 35, HEIGHT);
    ctx.lineTo(i * 170 - 120, HEIGHT);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  for (let i = 0; i < 130; i++) {
    const gx = ((i * 197) % 1240) + 20;
    const gy = 348 + ((i * 131) % 430);
    if (gx > 232 && gx < 1040 && gy > 300 && gy < 700) continue;
    const c = hash(i) > 0.5 ? art.grassDark : shade(art.grass, -0.14);
    ctx.strokeStyle = garden.season === 'Winter' ? '#c3d2dc' : c;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 3.4, gy - 7.5);
    ctx.moveTo(gx + 1.5, gy);
    ctx.lineTo(gx + 1.8, gy - 9);
    ctx.moveTo(gx + 4.5, gy);
    ctx.lineTo(gx + 7, gy - 7);
    ctx.stroke();
    if (hash(i * 3) > 0.78 && garden.season !== 'Winter') {
      const petal = garden.season === 'Autumn' ? ['#d9822b', '#b0512f', '#e8b93c'][i % 3] : ['#ffffff', '#ffd83d', '#f2a7c3'][i % 3];
      ctx.fillStyle = petal;
      if (garden.season === 'Autumn') {
        ctx.beginPath();
        ctx.ellipse(gx + 8, gy - 2, 4.4, 2.4, hash(i * 5) * 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        for (let p = 0; p < 4; p++) {
          const a = (p / 4) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(gx + 8 + Math.cos(a) * 2.4, gy - 4 + Math.sin(a) * 2.4, 1.7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#f4b942';
        ctx.beginPath();
        ctx.arc(gx + 8, gy - 4, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  if (garden.season === 'Winter') {
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    for (let i = 0; i < 40; i++) {
      const sx = ((i * 173) % 1240) + 20;
      const sy = 352 + ((i * 97) % 420);
      ctx.beginPath();
      ctx.ellipse(sx, sy, 16, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 26; i++) {
      const sx = hash(i * 11) * 1240 + 20;
      const sy = 350 + hash(i * 17) * 420;
      ctx.fillRect(sx, sy, 2.2, 2.2);
    }
  }
  drawCottage(ctx, garden.season);
  drawTree(ctx, garden.season, art);
  drawWell(ctx);
  // The walkway the gardener treads, along the foot of the beds.
  const pathColor = garden.season === 'Winter' ? '#dde6ec' : '#dcbd85';
  ctx.fillStyle = pathColor;
  rr(ctx, 238, 690, 806, 17, 8);
  ctx.fill();
  ctx.fillStyle = garden.season === 'Winter' ? '#cdd9e2' : '#cda96b';
  for (let i = 0; i < 9; i++) {
    const sx = 282 + i * 88 + hash(i * 13) * 20;
    ctx.beginPath();
    ctx.ellipse(sx, 698.5, 17, 5.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  drawAmbience(ctx, garden, t);
}

// Drifting weather: snow in winter, pollen in the warm seasons, leaves in autumn.
function drawAmbience(ctx, garden, t) {
  if (garden.season === 'Winter') {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 64; i++) {
      const fall = 26 + hash(i * 3) * 30;
      const fx = (hash(i * 7) * (WIDTH + 60) + t * 11 * (0.5 + hash(i))) % (WIDTH + 60) - 30;
      const fy = (hash(i * 13) * HEIGHT + t * fall) % HEIGHT;
      ctx.globalAlpha = 0.35 + hash(i * 19) * 0.5;
      ctx.beginPath();
      ctx.arc(fx, fy, 1.3 + hash(i * 23) * 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (garden.season === 'Autumn') {
    for (let i = 0; i < 10; i++) {
      const fx = (hash(i * 7) * WIDTH + t * 17 * (0.6 + hash(i))) % WIDTH;
      const fy = (hash(i * 13) * HEIGHT + t * (20 + hash(i * 3) * 22)) % HEIGHT;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(t * (1 + hash(i * 5)) + i);
      ctx.fillStyle = ['#d9822b', '#b0512f', '#e8b93c'][i % 3];
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.ellipse(0, 0, 5, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = '#ffedb8';
    for (let i = 0; i < 16; i++) {
      const fx = (hash(i * 7) * WIDTH + t * 9 * (0.5 + hash(i))) % WIDTH;
      const fy = 120 + hash(i * 13) * 560 + Math.sin(t * 0.9 + i * 1.7) * 9;
      ctx.globalAlpha = 0.16 + hash(i * 19) * 0.2;
      ctx.beginPath();
      ctx.arc(fx, fy, 1.6 + hash(i * 23) * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function drawFence(ctx, season) {
  const rail = season === 'Winter' ? '#b09a7a' : '#a9743f';
  const dark = season === 'Winter' ? '#8f795c' : '#7d5230';
  ctx.fillStyle = rail;
  ctx.fillRect(238, 303, 804, 6);
  ctx.fillRect(238, 319, 804, 6);
  ctx.fillStyle = 'rgba(255,240,200,0.35)';
  ctx.fillRect(238, 303, 804, 2);
  for (let px = 244; px <= 1036; px += 66) {
    const ph = 40 + hash(px) * 5;
    ctx.fillStyle = rail;
    rr(ctx, px, 326 - ph, 9, ph, 3);
    ctx.fill();
    ctx.fillStyle = dark;
    ctx.fillRect(px, 326 - ph, 2.4, ph);
    if (season === 'Winter') {
      ctx.fillStyle = '#ffffff';
      rr(ctx, px - 1, 324 - ph, 11, 5, 2.5);
      ctx.fill();
    }
  }
}

function drawCottage(ctx, season) {
  const x = 268;
  const y = 316;
  groundShadow(ctx, x + 59, y - 2, 82, 9, 0.14);
  // Walls with a lit gradient and timber corners.
  ctx.fillStyle = vgrad(ctx, x, y - 84, 118, 84, [[0, '#f8e9c9'], [1, '#ecd3a4']]);
  ctx.fillRect(x, y - 84, 118, 84);
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(x, y - 84, 7, 84);
  ctx.fillRect(x + 111, y - 84, 7, 84);
  ctx.fillRect(x, y - 88, 118, 7);
  // Chimney and its lazy smoke.
  ctx.fillStyle = '#9c5a44';
  ctx.fillRect(x + 84, y - 130, 17, 36);
  ctx.fillStyle = '#7d4433';
  ctx.fillRect(x + 81, y - 134, 23, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (const [sx, sy, sr] of [[92, -146, 6], [97, -158, 8.5], [104, -172, 11]]) {
    ctx.beginPath();
    ctx.arc(x + sx, y + sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  // Roof: a warm gradient with tile rows and a ridge.
  const roof = ctx.createLinearGradient(x, y - 140, x, y - 78);
  roof.addColorStop(0, '#c96a3d');
  roof.addColorStop(1, '#a34d20');
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(x - 12, y - 80);
  ctx.lineTo(x + 59, y - 138);
  ctx.lineTo(x + 130, y - 80);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,50,20,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const fy of [0.34, 0.6, 0.84]) {
    const ry = y - 80 - 58 * fy;
    const half = 71 * (1 - fy);
    ctx.moveTo(x + 59 - half + 3, ry);
    ctx.lineTo(x + 59 + half - 3, ry);
  }
  ctx.stroke();
  ctx.fillStyle = '#7d3c17';
  rr(ctx, x + 50, y - 143, 18, 7, 3);
  ctx.fill();
  if (season === 'Winter') {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.moveTo(x - 4, y - 88);
    ctx.lineTo(x + 59, y - 138);
    ctx.lineTo(x + 122, y - 88);
    ctx.lineTo(x + 100, y - 88);
    ctx.lineTo(x + 59, y - 122);
    ctx.lineTo(x + 18, y - 88);
    ctx.closePath();
    ctx.fill();
  }
  // Door with an arched top, planks and a brass knob; a stone to step on.
  ctx.fillStyle = '#8a5a2b';
  ctx.beginPath();
  ctx.roundRect(x + 14, y - 52, 30, 52, [14, 14, 0, 0]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,40,10,0.5)';
  ctx.lineWidth = 1.4;
  for (const dx of [24, 34]) {
    ctx.beginPath();
    ctx.moveTo(x + dx, y - 44);
    ctx.lineTo(x + dx, y - 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#f4b942';
  ctx.beginPath();
  ctx.arc(x + 38, y - 26, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9aa3ab';
  ctx.beginPath();
  ctx.ellipse(x + 29, y + 1, 22, 4.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Window: a warm glow, cross frame, and a flower box under the sill.
  const win = ctx.createLinearGradient(x + 62, y - 66, x + 62, y - 36);
  win.addColorStop(0, '#fff3b0');
  win.addColorStop(1, '#ffc94d');
  ctx.fillStyle = win;
  ctx.fillRect(x + 62, y - 66, 34, 30);
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(x + 62, y - 66, 34, 30);
  ctx.beginPath();
  ctx.moveTo(x + 79, y - 66);
  ctx.lineTo(x + 79, y - 36);
  ctx.moveTo(x + 62, y - 51);
  ctx.lineTo(x + 96, y - 51);
  ctx.stroke();
  ctx.fillStyle = '#a34d20';
  ctx.fillRect(x + 59, y - 35, 40, 7);
  ctx.fillStyle = '#3f9142';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(x + 65 + i * 8, y - 36, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = season === 'Winter' ? '#7fb2d9' : '#e77fb0';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(x + 67 + i * 9, y - 39, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // A bush hugging the wall.
  ctx.fillStyle = season === 'Winter' ? '#dfe9ee' : '#4c9840';
  for (const [bx, by, br] of [[108, -8, 11], [122, -5, 8.5], [97, -4, 7.5]]) {
    ctx.beginPath();
    ctx.arc(x + bx, y + by, br, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTree(ctx, season, art) {
  const x = 912;
  const y = 316;
  groundShadow(ctx, x + 4, y + 1, 56, 8, 0.15);
  // Trunk in two tones, with two limbs reaching into the canopy.
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#6e4520';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x - 4, y - 46, x - 16, y - 78);
  ctx.stroke();
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(x + 3, y - 4);
  ctx.quadraticCurveTo(x, y - 44, x - 12, y - 74);
  ctx.stroke();
  ctx.strokeStyle = '#6e4520';
  ctx.lineWidth = 7.5;
  ctx.beginPath();
  ctx.moveTo(x - 8, y - 58);
  ctx.quadraticCurveTo(x + 16, y - 76, x + 30, y - 96);
  ctx.stroke();
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(x - 14, y - 70);
  ctx.quadraticCurveTo(x - 26, y - 82, x - 36, y - 100);
  ctx.stroke();
  if (season === 'Winter') {
    ctx.strokeStyle = '#6e4520';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - 14, y - 74);
    ctx.lineTo(x - 34, y - 96);
    ctx.moveTo(x + 26, y - 90);
    ctx.lineTo(x + 44, y - 100);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 32, y - 95);
    ctx.lineTo(x - 18, y - 84);
    ctx.moveTo(x + 28, y - 99);
    ctx.lineTo(x + 42, y - 101);
    ctx.moveTo(x - 34, y - 100);
    ctx.lineTo(x - 24, y - 92);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(x + 2, y + 1, 30, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  // Canopy in three depths: dark body, mid tone, lit crown.
  const base = season === 'Spring' ? '#5da347' : season === 'Summer' ? '#3f9142' : '#c96a26';
  const blobs = [[x - 30, y - 102, 35], [x + 16, y - 116, 39], [x + 46, y - 90, 29], [x - 4, y - 82, 31], [x + 30, y - 66, 22], [x - 40, y - 74, 24]];
  ctx.fillStyle = shade(base, -0.16);
  for (const [cx, cy, r] of blobs) {
    ctx.beginPath();
    ctx.arc(cx, cy + 5, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = base;
  for (const [cx, cy, r] of blobs) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = shade(base, 0.20);
  for (const [cx, cy, r] of [[x - 16, y - 118, 20], [x + 24, y - 124, 22], [x + 2, y - 100, 17]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  if (season === 'Spring') {
    ctx.fillStyle = art.accent;
    for (const [cx, cy] of [[x - 34, y - 94], [x + 22, y - 126], [x + 44, y - 82], [x - 6, y - 112], [x + 8, y - 76], [x - 44, y - 70]]) {
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * 3.4, cy + Math.sin(a) * 3.4, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fff0f6';
      ctx.beginPath();
      ctx.arc(cx, cy, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = art.accent;
    }
  }
  if (season === 'Summer') {
    ctx.fillStyle = '#e23b2e';
    for (const [cx, cy] of [[x - 20, y - 92], [x + 34, y - 110], [x + 2, y - 128]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 5.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath();
      ctx.arc(cx - 1.8, cy - 1.8, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e23b2e';
    }
  }
  if (season === 'Autumn') {
    for (const [cx, cy, c] of [[x - 18, y - 92, '#e2703a'], [x + 32, y - 106, '#e8b93c'], [x + 8, y - 124, '#d94f2b'], [x - 38, y - 108, '#e8b93c'], [x + 48, y - 84, '#e2703a']]) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(cx, cy, 6.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawWell(ctx) {
  const { x, y, w } = LAYOUT.well;
  groundShadow(ctx, x + w / 2, y + 56, w / 2 + 8, 7, 0.16);
  // Stone body: three courses of rounded stones in mixed greys.
  const stones = [
    [[2, 30, 17], [21, 30, 19], [42, 30, 18]],
    [[7, 41, 18], [27, 41, 17], [46, 41, 15]],
    [[2, 52, 19], [23, 52, 18], [43, 52, 17]],
  ];
  stones.forEach((row, ri) => {
    for (const [sx, sy, sw] of row) {
      const g = ctx.createLinearGradient(0, y + sy, 0, y + sy + 11);
      g.addColorStop(0, ri % 2 ? '#aeb6bd' : '#9aa3ab');
      g.addColorStop(1, ri % 2 ? '#8b959d' : '#79838b');
      ctx.fillStyle = g;
      rr(ctx, x + sx, y + sy, sw, 10.5, 4);
      ctx.fill();
    }
  });
  ctx.fillStyle = '#5f6a71';
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + 30, w / 2, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#31424e';
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + 29, w / 2 - 6, 5.6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Posts, crossbar and crank.
  const post = ctx.createLinearGradient(x, 0, x + 6, 0);
  post.addColorStop(0, '#5d4028');
  post.addColorStop(0.5, '#7d5230');
  post.addColorStop(1, '#54331a');
  ctx.fillStyle = post;
  ctx.fillRect(x + 2, y, 6.5, 34);
  ctx.fillRect(x + w - 8.5, y, 6.5, 34);
  ctx.fillStyle = '#7d5230';
  ctx.fillRect(x, y + 1, w, 5.5);
  ctx.strokeStyle = '#54331a';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(x + w - 4, y + 8);
  ctx.lineTo(x + w + 5, y + 8);
  ctx.lineTo(x + w + 5, y + 13);
  ctx.stroke();
  // Roof: two shingled slopes.
  const roofG = ctx.createLinearGradient(0, y - 15, 0, y + 5);
  roofG.addColorStop(0, '#c96a3d');
  roofG.addColorStop(1, '#a34d20');
  ctx.fillStyle = roofG;
  ctx.beginPath();
  ctx.moveTo(x - 6, y + 5);
  ctx.lineTo(x + w / 2, y - 15);
  ctx.lineTo(x + w + 6, y + 5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,50,20,0.5)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - 1, y - 1);
  ctx.lineTo(x + w + 1, y - 1);
  ctx.moveTo(x + 4, y - 6.5);
  ctx.lineTo(x + w - 4, y - 6.5);
  ctx.stroke();
  // Rope and bucket, the bucket half-full of sky-blue water.
  ctx.strokeStyle = '#5d4028';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y + 3);
  ctx.lineTo(x + w / 2, y + 20);
  ctx.stroke();
  ctx.fillStyle = '#8a5a2b';
  ctx.beginPath();
  ctx.moveTo(x + w / 2 - 8.5, y + 20);
  ctx.lineTo(x + w / 2 + 8.5, y + 20);
  ctx.lineTo(x + w / 2 + 6.5, y + 32);
  ctx.lineTo(x + w / 2 - 6.5, y + 32);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6e4520';
  ctx.fillRect(x + w / 2 - 8.5, y + 24.5, 17, 2.4);
  ctx.fillStyle = '#7cc4ff';
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + 20.5, 7.6, 2.4, 0, 0, Math.PI * 2);
  ctx.fill();
}

// --- beds ------------------------------------------------------------------

function soilBase(moisture) {
  // Dry beds are pale dust; a soaked bed is nearly black earth.
  const t = Math.min(1, moisture / 100);
  const dry = [169, 122, 72];
  const wet = [88, 58, 30];
  return `rgb(${dry.map((v, i) => Math.round(v + (wet[i] - v) * t)).join(',')})`;
}

function drawBed(ctx, garden, index, t) {
  const bed = garden.beds[index];
  const { x, y, w, h } = bedRect(index);
  // Drop shadow, then the plank-built frame with a bevelled top face.
  ctx.fillStyle = 'rgba(30,40,10,0.20)';
  rr(ctx, x + 2, y + 6, w, h, 11);
  ctx.fill();
  ctx.fillStyle = vgrad(ctx, x, y, w, h, [[0, '#c08a4b'], [0.5, '#a9743f'], [1, '#8a5a2b']]);
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,230,170,0.5)';
  rr(ctx, x + 2, y + 2, w - 4, 9, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,55,18,0.55)';
  ctx.lineWidth = 1.6;
  for (const fx of [0.25, 0.5, 0.75]) {
    ctx.beginPath();
    ctx.moveTo(x + w * fx, y + 5);
    ctx.lineTo(x + w * fx, y + h - 5);
    ctx.stroke();
  }
  ctx.strokeStyle = '#6e4520';
  ctx.lineWidth = 2.5;
  rr(ctx, x, y, w, h, 10);
  ctx.stroke();
  ctx.fillStyle = '#54331a';
  for (const [px, py] of [[x + 9, y + 9], [x + w - 9, y + 9], [x + 9, y + h - 9], [x + w - 9, y + h - 9]]) {
    ctx.beginPath();
    ctx.arc(px, py, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Soil: furrowed ridges over a moisture-darkened earth, flecked with grit.
  ctx.fillStyle = soilBase(bed.moisture);
  rr(ctx, x + 8, y + 8, w - 16, h - 16, 7);
  ctx.fill();
  ctx.save();
  rr(ctx, x + 8, y + 8, w - 16, h - 16, 7);
  ctx.clip();
  const sg = ctx.createLinearGradient(0, y + 8, 0, y + h - 8);
  sg.addColorStop(0, 'rgba(255,240,200,0.10)');
  sg.addColorStop(0.5, 'rgba(0,0,0,0)');
  sg.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = sg;
  ctx.fillRect(x + 8, y + 8, w - 16, h - 16);
  for (const fy of [0.30, 0.50, 0.70, 0.88]) {
    ctx.strokeStyle = 'rgba(40,22,6,0.28)';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(x + 12, y + h * fy);
    ctx.lineTo(x + w - 12, y + h * fy);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,235,200,0.13)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x + 12, y + h * fy + 3.4);
    ctx.lineTo(x + w - 12, y + h * fy + 3.4);
    ctx.stroke();
  }
  for (let i = 0; i < 16; i++) {
    const sx = x + 14 + hash(index * 31 + i * 7) * (w - 28);
    const sy = y + 14 + hash(index * 17 + i * 11) * (h - 28);
    ctx.fillStyle = hash(i * 3 + index) > 0.5 ? 'rgba(0,0,0,0.13)' : 'rgba(255,240,210,0.12)';
    ctx.beginPath();
    ctx.arc(sx, sy, 1.1 + hash(i * 29 + index) * 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (bed.moisture >= 62) {
    ctx.fillStyle = 'rgba(190,225,255,0.20)';
    for (let i = 0; i < 5; i++) {
      const sx = x + 18 + hash(index * 41 + i * 13) * (w - 36);
      const sy = y + 16 + hash(index * 43 + i * 3) * (h - 34);
      ctx.beginPath();
      ctx.ellipse(sx, sy, 5.5, 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  const cx = x + w / 2;
  const groundY = y + h - 14;
  const stage = garden.stageOf(bed);
  // Plants are painted big — the bed is the hero, and a ripe crop should
  // fill it. Each kind gets its own scale: a sunflower is already tall.
  const PLANT_SCALE = { carrot: 1.7, tomato: 1.5, sunflower: 1.22, pumpkin: 1.45 };
  groundShadow(ctx, cx, groundY + 3, bed.crop >= 0 ? 32 : 24, 5.5, 0.15);
  ctx.save();
  ctx.translate(cx, groundY);
  if (bed.spoiled) {
    ctx.scale(1.32, 1.32);
    drawSpoiled(ctx, 0, 0);
  } else if (bed.crop >= 0) {
    const s = PLANT_SCALE[CROPS[bed.crop].id] ?? 1.4;
    ctx.scale(s, s);
    drawPlant(ctx, CROPS[bed.crop], stage, 0, 0, {
      wilt: bed.moisture < MOISTURE_TO_GROW && stage >= 1,
      jitter: (index + 3) * 7,
    });
  } else if (bed.weed) {
    ctx.scale(1.35, 1.35);
    drawWeed(ctx, 0, 0, (index + 5) * 11);
  }
  ctx.restore();

  // Moisture droplet and pill bar, top-left of the bed.
  const dg = ctx.createRadialGradient(x + 16.4, y + 16.6, 1, x + 18, y + 19, 7.4);
  dg.addColorStop(0, '#a8d8ff');
  dg.addColorStop(1, '#2f8fe8');
  ctx.fillStyle = bed.moisture >= MOISTURE_TO_GROW ? dg : '#c9c9c9';
  ctx.beginPath();
  ctx.ellipse(x + 18, y + 19, 4.6, 6.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.arc(x + 16.4, y + 16.4, 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(30,20,5,0.28)';
  rr(ctx, x + 28, y + 14, 52, 8, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  rr(ctx, x + 28, y + 14, 52, 8, 4);
  ctx.fill();
  if (bed.moisture > 2) {
    ctx.fillStyle = vgrad(ctx, x, y + 14, 1, 8, [[0, '#7cc4ff'], [1, '#2f8fe8']]);
    rr(ctx, x + 28, y + 14, Math.max(6, (52 * bed.moisture) / 100), 8, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    rr(ctx, x + 30, y + 15.2, Math.max(4, (52 * bed.moisture) / 100 - 4), 2.6, 1.3);
    ctx.fill();
  }
  // Growth bar or a tag, along the bed's foot.
  if (bed.crop >= 0 && !bed.spoiled) {
    if (garden.isRipe(bed)) {
      const pulse = 1 + Math.sin(t * 4 + index) * 0.06;
      ctx.save();
      ctx.translate(x + w - 34, y + h - 16);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(30,20,5,0.25)';
      rr(ctx, -25, -8.5, 52, 19, 9);
      ctx.fill();
      ctx.fillStyle = vgrad(ctx, 0, -10, 1, 19, [[0, '#ffe97a'], [1, '#ffb703']]);
      rr(ctx, -26, -10, 52, 19, 9);
      ctx.fill();
      ctx.strokeStyle = '#b97e10';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#6e5200';
      ctx.font = `700 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('RIPE', 0, 4);
      ctx.fillStyle = '#fff3b0';
      for (const [sx, sy] of [[-31, -12], [31, 10]]) {
        ctx.beginPath();
        ctx.moveTo(sx, sy - 4.6);
        ctx.lineTo(sx + 1.4, sy - 1.4);
        ctx.lineTo(sx + 4.6, sy);
        ctx.lineTo(sx + 1.4, sy + 1.4);
        ctx.lineTo(sx, sy + 4.6);
        ctx.lineTo(sx - 1.4, sy + 1.4);
        ctx.lineTo(sx - 4.6, sy);
        ctx.lineTo(sx - 1.4, sy - 1.4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    } else {
      ctx.fillStyle = 'rgba(30,20,5,0.28)';
      rr(ctx, x + 12, y + h - 17, w - 24, 7, 3.5);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      rr(ctx, x + 12, y + h - 17, w - 24, 7, 3.5);
      ctx.fill();
      if (bed.growth > 0.01) {
        ctx.fillStyle = vgrad(ctx, 0, y + h - 17, 1, 7, [[0, '#7ed957'], [1, '#43a832']]);
        rr(ctx, x + 12, y + h - 17, (w - 24) * bed.growth, 7, 3.5);
        ctx.fill();
      }
    }
  }
  if (bed.spoiled) {
    ctx.fillStyle = 'rgba(30,20,5,0.25)';
    rr(ctx, x + w - 61, y + h - 24.5, 52, 19, 9);
    ctx.fill();
    ctx.fillStyle = vgrad(ctx, 0, y + h - 26, 1, 19, [[0, '#6e5327'], [1, '#4e3a1a']]);
    rr(ctx, x + w - 62, y + h - 26, 52, 19, 9);
    ctx.fill();
    ctx.fillStyle = '#ffedb8';
    ctx.font = `700 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('SPOILED', x + w - 36, y + h - 12);
  }
  if (garden.hoverBed === index) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    rr(ctx, x - 2, y - 2, w + 4, h + 4, 12);
    ctx.stroke();
  }
}

// The gardener: straw hat, overalls, and whatever tool is in hand. The
// watering can is drawn large and tilted when she is mid-pour.
export function drawGardener(ctx, garden, view) {
  let gx = 636;
  let gy = 724;
  if (garden.gardenerBed >= 0) {
    const r = bedRect(garden.gardenerBed);
    // Beside the bed's right foot — clamped so the last column's gardener
    // stands in front of the bed rather than behind the basket panel.
    gx = Math.min(r.x + r.w + 26, 1010);
    gy = r.y + r.h + 26;
  }
  const action = view.gardenerAction ?? 'idle';
  groundShadow(ctx, gx, gy + 4, 30, 7, 0.18);
  // Legs: overall denim with cuffs, and boots with a lit toe.
  const denim = vgrad(ctx, gx, gy - 36, 1, 34, [[0, '#4a7cb5'], [1, '#33598a']]);
  ctx.fillStyle = denim;
  ctx.fillRect(gx - 13, gy - 34, 10, 30);
  ctx.fillRect(gx + 3, gy - 34, 10, 30);
  ctx.fillStyle = '#5d7ea6';
  ctx.fillRect(gx - 13, gy - 10, 10, 4);
  ctx.fillRect(gx + 3, gy - 10, 10, 4);
  ctx.fillStyle = '#54331a';
  ctx.beginPath();
  ctx.roundRect(gx - 15, gy - 7, 13, 7, [0, 0, 3, 3]);
  ctx.roundRect(gx + 2, gy - 7, 13, 7, [0, 0, 3, 3]);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(gx - 14, gy - 6.4, 11, 2);
  ctx.fillRect(gx + 3, gy - 6.4, 11, 2);
  // Torso: a plaid shirt under an overalls bib with brass buttons.
  ctx.fillStyle = vgrad(ctx, gx, gy - 68, 1, 38, [[0, '#ef8148'], [1, '#d9622a']]);
  rr(ctx, gx - 16, gy - 68, 32, 38, 8);
  ctx.fill();
  ctx.save();
  rr(ctx, gx - 16, gy - 68, 32, 38, 8);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.20)';
  ctx.lineWidth = 3;
  for (const dx of [-8, 2, 12]) {
    ctx.beginPath();
    ctx.moveTo(gx + dx, gy - 68);
    ctx.lineTo(gx + dx, gy - 30);
    ctx.stroke();
  }
  for (const dy of [-58, -44]) {
    ctx.beginPath();
    ctx.moveTo(gx - 16, gy + dy);
    ctx.lineTo(gx + 16, gy + dy);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = denim;
  rr(ctx, gx - 11, gy - 50, 22, 22, 4);
  ctx.fill();
  ctx.fillRect(gx - 13, gy - 66, 5, 18);
  ctx.fillRect(gx + 8, gy - 66, 5, 18);
  ctx.fillStyle = '#f4b942';
  ctx.beginPath();
  ctx.arc(gx - 10.5, gy - 47, 1.9, 0, Math.PI * 2);
  ctx.arc(gx + 10.5, gy - 47, 1.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,40,70,0.4)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(gx - 6, gy - 36);
  ctx.lineTo(gx + 6, gy - 36);
  ctx.stroke();
  // Head: lit skin, a brown bob under the hat, and a small kind face.
  const skin = ctx.createRadialGradient(gx - 4, gy - 86, 3, gx, gy - 80, 15);
  skin.addColorStop(0, '#f8d3a8');
  skin.addColorStop(1, '#eda96f');
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(gx, gy - 80, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8a3b2e';
  ctx.beginPath();
  ctx.arc(gx - 12.2, gy - 76, 3.4, 0, Math.PI * 2);
  ctx.arc(gx + 12.2, gy - 76, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(gx, gy - 84, 12.6, Math.PI * 1.02, Math.PI * 1.98);
  ctx.lineTo(gx + 10, gy - 78);
  ctx.quadraticCurveTo(gx, gy - 88, gx - 10, gy - 78);
  ctx.closePath();
  ctx.fill();
  // Straw hat: shaded dome, a red band, and a wide brim.
  ctx.fillStyle = vgrad(ctx, gx, gy - 102, 1, 16, [[0, '#f9e27a'], [1, '#eec53e']]);
  ctx.beginPath();
  ctx.ellipse(gx, gy - 93, 11.5, 7.6, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(gx - 11.5, gy - 94.5, 23, 3.6);
  const brim = ctx.createLinearGradient(gx - 22, 0, gx + 22, 0);
  brim.addColorStop(0, '#eec53e');
  brim.addColorStop(0.5, '#f9e27a');
  brim.addColorStop(1, '#e5ba35');
  ctx.fillStyle = brim;
  ctx.beginPath();
  ctx.ellipse(gx, gy - 90, 22.5, 6.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,110,10,0.5)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(gx, gy - 90, 17, 4.4, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Face: brows, bright eyes, a nose, a smile and blush.
  ctx.strokeStyle = '#7a4a21';
  ctx.lineWidth = 1.3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(gx - 6.4, gy - 84.5, 2.6, Math.PI * 1.15, Math.PI * 1.75);
  ctx.arc(gx + 4.6, gy - 84.5, 2.6, Math.PI * 1.15, Math.PI * 1.75);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(gx - 5, gy - 79.5, 2.5, 3, 0, 0, Math.PI * 2);
  ctx.ellipse(gx + 6, gy - 79.5, 2.5, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#33302a';
  ctx.beginPath();
  ctx.arc(gx - 5, gy - 79.2, 1.55, 0, Math.PI * 2);
  ctx.arc(gx + 6, gy - 79.2, 1.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(gx - 5.6, gy - 80, 0.6, 0, Math.PI * 2);
  ctx.arc(gx + 5.4, gy - 80, 0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,90,40,0.65)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(gx + 0.5, gy - 76.4, 1.7, Math.PI * 0.1, Math.PI * 0.75);
  ctx.stroke();
  ctx.strokeStyle = '#9c4a1e';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(gx + 0.5, gy - 75.6, 3.6, Math.PI * 0.2, Math.PI * 0.8);
  ctx.stroke();
  ctx.fillStyle = 'rgba(240,110,90,0.4)';
  ctx.beginPath();
  ctx.ellipse(gx - 9.4, gy - 74.8, 2.9, 1.9, 0, 0, Math.PI * 2);
  ctx.ellipse(gx + 10.4, gy - 74.8, 2.9, 1.9, 0, 0, Math.PI * 2);
  ctx.fill();
  // The far arm rests; the near arm reaches toward the bed with the tool.
  ctx.strokeStyle = '#d9622a';
  ctx.lineWidth = 8.6;
  ctx.beginPath();
  ctx.moveTo(gx + 10, gy - 62);
  ctx.quadraticCurveTo(gx + 20, gy - 48, gx + 16, gy - 32);
  ctx.stroke();
  ctx.fillStyle = '#f2c094';
  ctx.beginPath();
  ctx.arc(gx + 16, gy - 31, 3.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e2703a';
  ctx.lineWidth = 8.6;
  const reach = action === 'idle' ? { x: gx - 24, y: gy - 40 } : { x: gx - 34, y: gy - 46 };
  ctx.beginPath();
  ctx.moveTo(gx - 12, gy - 62);
  ctx.quadraticCurveTo(gx - 24, gy - 56, reach.x, reach.y);
  ctx.stroke();
  ctx.fillStyle = '#f2c094';
  ctx.beginPath();
  ctx.arc(reach.x, reach.y, 4.1, 0, Math.PI * 2);
  ctx.fill();

  if (garden.tool === 'water' || action === 'water') {
    drawWateringCan(ctx, reach.x - 6, reach.y + 4, action === 'water' ? -0.55 : -0.08);
  } else if (garden.tool === 'plant') {
    // The seed pouch, dotted with the selected crop's colour.
    ctx.fillStyle = 'rgba(30,20,5,0.2)';
    ctx.beginPath();
    ctx.ellipse(reach.x - 4, reach.y + 19, 12, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    const pouch = ctx.createLinearGradient(reach.x - 17, reach.y - 2, reach.x + 9, reach.y + 20);
    pouch.addColorStop(0, '#c08a4b');
    pouch.addColorStop(1, '#8a5a2b');
    ctx.fillStyle = pouch;
    ctx.beginPath();
    ctx.ellipse(reach.x - 4, reach.y + 8, 13.5, 11.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7d5230';
    ctx.fillRect(reach.x - 15, reach.y - 3.4, 22, 5.4);
    ctx.fillStyle = '#f4b942';
    ctx.fillRect(reach.x - 15, reach.y - 3.4, 22, 1.8);
    cropGlyph(ctx, garden.selectedCrop.id, reach.x - 4, reach.y + 9.5, 0.55);
  } else if (garden.tool === 'harvest') {
    if (view.holding) {
      cropGlyph(ctx, view.holding, reach.x - 6, reach.y + 6, 2.1);
    } else {
      const glove = ctx.createRadialGradient(reach.x - 5, reach.y - 2, 2, reach.x - 2, reach.y + 2, 13);
      glove.addColorStop(0, '#e05a4a');
      glove.addColorStop(1, '#a52a1e');
      ctx.fillStyle = glove;
      ctx.beginPath();
      ctx.ellipse(reach.x - 2, reach.y + 2, 8.4, 10.4, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Tidy: a hand fork.
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(reach.x + 2, reach.y - 4);
    ctx.lineTo(reach.x - 8, reach.y + 10);
    ctx.stroke();
    ctx.strokeStyle = '#9aa3ab';
    ctx.lineWidth = 2.4;
    for (const k of [-4, 0, 4]) {
      ctx.beginPath();
      ctx.moveTo(reach.x - 8 + k, reach.y + 10);
      ctx.lineTo(reach.x - 10 + k, reach.y + 17);
      ctx.stroke();
    }
  }
}

// The watering can, big enough to read across the room: teal body with a
// lit shoulder, long spout with a rose head, a round handle and a bright
// skim of water in its open top.
export function drawWateringCan(ctx, x, y, tilt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(30,40,10,0.18)';
  ctx.beginPath();
  ctx.ellipse(2, 21, 30, 5.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(tilt);
  ctx.fillStyle = vgrad(ctx, 0, -14, 1, 30, [[0, '#2fbfa9'], [0.45, '#1f8a80'], [1, '#14665e']]);
  rr(ctx, -20, -14, 42, 30, 7);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  rr(ctx, -16.5, -11, 9, 24, 4.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(10,60,54,0.35)';
  rr(ctx, 14, -12, 5.5, 26, 2.7);
  ctx.fill();
  // Spout, reaching down-left to the rose.
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#14665e';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(-16, 4);
  ctx.quadraticCurveTo(-30, 10, -40, 20);
  ctx.stroke();
  ctx.strokeStyle = '#27a79b';
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(-17, 1.6);
  ctx.quadraticCurveTo(-30, 7.6, -39.4, 17.4);
  ctx.stroke();
  const rose = ctx.createRadialGradient(-45, 20, 1, -43, 23, 9);
  rose.addColorStop(0, '#2fae9f');
  rose.addColorStop(1, '#0f5a52');
  ctx.fillStyle = rose;
  ctx.beginPath();
  ctx.ellipse(-43, 23, 8.4, 5.8, 0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#bfeef0';
  for (const [dx, dy] of [[-46, 25], [-41, 27], [-44, 21], [-47.5, 22], [-39.5, 24]]) {
    ctx.beginPath();
    ctx.arc(dx, dy, 1.25, 0, Math.PI * 2);
    ctx.fill();
  }
  // Handle and top opening with its skim of water.
  ctx.strokeStyle = '#0f5a52';
  ctx.lineWidth = 5.4;
  ctx.beginPath();
  ctx.arc(24, 0, 10.5, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120,230,215,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(24, 0, 10.5, -Math.PI / 4, Math.PI / 4);
  ctx.stroke();
  ctx.fillStyle = '#0d4f47';
  ctx.beginPath();
  ctx.ellipse(2, -14, 10.5, 3.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7fd4e8';
  ctx.beginPath();
  ctx.ellipse(2, -14.2, 8.2, 2.7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.ellipse(-1, -14.8, 3.4, 1.1, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTopBar(ctx, garden) {
  ctx.fillStyle = vgrad(ctx, 0, 0, WIDTH, 64, [[0, '#6e4520'], [1, '#4c2d13']]);
  ctx.fillRect(0, 0, WIDTH, 64);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  for (const px of [300, 620, 940]) ctx.fillRect(px, 4, 2.4, 56);
  ctx.fillStyle = '#c98d4e';
  ctx.fillRect(0, 60, WIDTH, 2.4);
  ctx.fillStyle = '#2e1c08';
  ctx.fillRect(0, 62.4, WIDTH, 1.6);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#ffedb8';
  ctx.font = `700 25px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('SUNSOAK ACRES', 22, 41);
  ctx.restore();
  ctx.font = `400 13px ${FONT}`;
  ctx.fillStyle = '#d9b77c';
  ctx.textAlign = 'left';
  ctx.fillText('a tiny gardening game', 24, 58);
  // The day chip, centre.
  softShadow(ctx, () => {
    ctx.fillStyle = '#f7e3b0';
    rr(ctx, 470, 10, 340, 44, 22);
    ctx.fill();
  });
  ctx.fillStyle = vgrad(ctx, 470, 10, 340, 44, [[0, '#fffaf0'], [1, '#ffeec4']]);
  rr(ctx, 470, 10, 340, 44, 22);
  ctx.fill();
  const art = SEASON_ART[garden.season];
  const dot = ctx.createRadialGradient(494, 27, 2, 498, 32, 13);
  dot.addColorStop(0, shade(art.accent.startsWith('#') ? art.accent : '#e77fb0', 0.3));
  dot.addColorStop(1, art.accent);
  ctx.fillStyle = dot;
  ctx.beginPath();
  ctx.arc(498, 32, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5d4028';
  ctx.font = `700 19px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`${garden.season} · Day ${garden.day} · Year ${garden.year}`, 646, 39);
  weatherIcon(ctx, garden.weather, 790, 32, 0.95);
  // Purse and can, right.
  coin(ctx, 1096, 32, 12);
  ctx.fillStyle = '#ffedb8';
  ctx.font = `700 22px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`${garden.coins}`, 1114, 40);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  rr(ctx, 1180, 22, 76, 20, 10);
  ctx.fill();
  if (garden.canWater > 2) {
    ctx.fillStyle = vgrad(ctx, 1180, 22, 76, 20, [[0, '#7cc4ff'], [1, '#2f8fe8']]);
    rr(ctx, 1180, 22, Math.max(10, (76 * garden.canWater) / CAN_CAPACITY), 20, 10);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    rr(ctx, 1182, 23.6, Math.max(8, (76 * garden.canWater) / CAN_CAPACITY - 4), 6, 3);
    ctx.fill();
  }
  ctx.fillStyle = '#fff6df';
  ctx.font = `700 10.5px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('CAN', 1218, 36);
}

function cardShell(ctx, r, selected, selectedStops, idleStops) {
  softShadow(ctx, () => {
    ctx.fillStyle = '#e8cf9a';
    rr(ctx, r.x, r.y, r.w, r.h, 10);
    ctx.fill();
  });
  ctx.fillStyle = vgrad(ctx, r.x, r.y, r.w, r.h, selected ? selectedStops : idleStops);
  rr(ctx, r.x, r.y, r.w, r.h, 10);
  ctx.fill();
}

function drawLeftPanel(ctx, garden) {
  const p = LAYOUT.leftPanel;
  panel(ctx, p.x, p.y, p.w, p.h);
  header(ctx, p.x + 14, p.y + 28, 'SEED POUCH');
  CROPS.forEach((crop, i) => {
    const r = LAYOUT.seedCard(i);
    const selected = garden.tool === 'plant' && garden.seedIndex === i;
    cardShell(ctx, r, selected, [[0, '#fff3b8'], [1, '#ffdf7e']], [[0, '#fffdf6'], [1, '#fdf0cd']]);
    ctx.strokeStyle = selected ? '#c78d1d' : '#d8c49a';
    ctx.lineWidth = selected ? 3 : 1.6;
    ctx.stroke();
    // The crop sits in a little cream chip, like a seed packet picture.
    ctx.fillStyle = selected ? '#fff8dc' : '#fdf6dd';
    ctx.beginPath();
    ctx.arc(r.x + 27, r.y + 36, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(180,140,70,0.5)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    cropGlyph(ctx, crop.id, r.x + 27, r.y + 36, 1.5);
    ctx.fillStyle = '#4a341e';
    ctx.font = `700 16.5px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(crop.name, r.x + 54, r.y + 27);
    if (crop.favouriteSeason === garden.season) {
      ctx.fillStyle = '#e2703a';
      ctx.font = `700 12px ${FONT}`;
      ctx.fillText('★ season pick', r.x + 54, r.y + 45);
    }
    ctx.fillStyle = '#7a6a52';
    ctx.font = `400 12.5px ${FONT}`;
    ctx.fillText(`Seeds × ${garden.seeds[crop.id]} · buy ${crop.seedCost}c`, r.x + 54, r.y + 63);
    ctx.fillText(`${crop.growDays} days · sells ${crop.sellPrice}c`, r.x + 12, r.y + 78);
    ctx.fillStyle = '#8a5a2b';
    ctx.beginPath();
    ctx.arc(r.x + r.w - 15, r.y + 15, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffedb8';
    ctx.font = `700 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${i + 1}`, r.x + r.w - 15, r.y + 19);
    ctx.textAlign = 'left';
  });
  header(ctx, p.x + 14, p.y + 512 - 76, 'TOOLS');
  const tools = [
    { id: 'water', label: 'Watering Can', key: '2' },
    { id: 'harvest', label: 'Harvest Gloves', key: '3' },
    { id: 'tidy', label: 'Tidy Hand', key: '4' },
  ];
  tools.forEach((tool, i) => {
    const r = LAYOUT.toolButton(i);
    const selected = garden.tool === tool.id;
    cardShell(ctx, r, selected, [[0, '#e3f5ff'], [1, '#b5e2f7']], [[0, '#fffdf6'], [1, '#fdf0cd']]);
    ctx.strokeStyle = selected ? '#1f8a80' : '#d8c49a';
    ctx.lineWidth = selected ? 3 : 1.6;
    ctx.stroke();
    if (tool.id === 'water') {
      ctx.save();
      ctx.translate(r.x + 36, r.y + 28);
      ctx.scale(0.62, 0.62);
      drawWateringCan(ctx, 0, 0, -0.06);
      ctx.restore();
    } else if (tool.id === 'harvest') {
      const glove = ctx.createRadialGradient(r.x + 27, r.y + 20, 3, r.x + 32, r.y + 27, 17);
      glove.addColorStop(0, '#e05a4a');
      glove.addColorStop(1, '#a52a1e');
      ctx.fillStyle = glove;
      ctx.beginPath();
      ctx.ellipse(r.x + 32, r.y + 27, 11.5, 14.5, 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#8a5a2b';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r.x + 40, r.y + 12);
      ctx.lineTo(r.x + 24, r.y + 34);
      ctx.stroke();
      ctx.strokeStyle = '#9aa3ab';
      ctx.lineWidth = 3;
      for (const k of [-5, 0, 5]) {
        ctx.beginPath();
        ctx.moveTo(r.x + 24 + k, r.y + 34);
        ctx.lineTo(r.x + 21 + k, r.y + 44);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#4a341e';
    ctx.font = `700 15px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(tool.label, r.x + 62, r.y + 26);
    ctx.fillStyle = '#7a6a52';
    ctx.font = `400 11.5px ${FONT}`;
    ctx.fillText(
      tool.id === 'water' ? `Can ${garden.canWater}% · refill at the well` : tool.id === 'harvest' ? 'Pick a RIPE bed' : 'Clear weeds & spoiled',
      r.x + 62,
      r.y + 44,
    );
    ctx.fillStyle = '#8a5a2b';
    ctx.beginPath();
    ctx.arc(r.x + r.w - 15, r.y + 15, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffedb8';
    ctx.font = `700 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(tool.key, r.x + r.w - 15, r.y + 19);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = '#7a6a52';
  ctx.font = `400 12px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('Keys 1–4 choose, Space ends', p.x + 14, p.y + p.h - 34);
  ctx.fillText('the day. Rain waters every bed.', p.x + 14, p.y + p.h - 16);
}

function drawRightPanel(ctx, garden) {
  const p = LAYOUT.rightPanel;
  panel(ctx, p.x, p.y, p.w, p.h);
  header(ctx, p.x + 14, p.y + 28, 'SEASON CALENDAR');
  const art = SEASON_ART[garden.season];
  softShadow(ctx, () => {
    ctx.fillStyle = '#d8b878';
    rr(ctx, p.x + 12, p.y + 40, p.w - 24, 58, 10);
    ctx.fill();
  });
  const banner = ctx.createLinearGradient(p.x + 12, p.y + 40, p.x + 12, p.y + 98);
  banner.addColorStop(0, shade(art.accent, 0.22));
  banner.addColorStop(1, shade(art.accent, -0.10));
  ctx.fillStyle = banner;
  rr(ctx, p.x + 12, p.y + 40, p.w - 24, 58, 10);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  rr(ctx, p.x + 16, p.y + 44, p.w - 32, 20, 8);
  ctx.fill();
  ctx.save();
  ctx.shadowColor = 'rgba(60,30,0,0.35)';
  ctx.shadowBlur = 2;
  ctx.shadowOffsetY = 1.5;
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 27px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(garden.season.toUpperCase(), p.x + p.w / 2, p.y + 78);
  ctx.restore();
  // Day pips: spent days filled, today ringed in the season colour.
  for (let d = 0; d < 8; d++) {
    const px = p.x + 32 + d * 21;
    const py = p.y + 118;
    if (d < garden.day) {
      ctx.fillStyle = vgrad(ctx, px - 6, py - 6, 12, 12, [[0, '#7d5230'], [1, '#54331a']]);
      ctx.beginPath();
      ctx.arc(px, py, 6.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(93,64,40,0.22)';
      ctx.beginPath();
      ctx.arc(px, py, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (d === garden.day - 1) {
      ctx.strokeStyle = art.accent;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(px, py, 9.4, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#4a341e';
  ctx.font = `400 13px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`Day ${garden.day} of 8 · Year ${garden.year}`, p.x + 14, p.y + 142);
  weatherIcon(ctx, garden.weather, p.x + 30, p.y + 168, 1.05);
  ctx.font = `700 15px ${FONT}`;
  ctx.fillText(`Today: ${garden.weather.name}`, p.x + 52, p.y + 174);
  // The four seasons, the current one ringed.
  SEASONS.forEach((season, i) => {
    const sx = p.x + 14 + i * 46;
    const a2 = SEASON_ART[season].accent;
    ctx.fillStyle = vgrad(ctx, sx, p.y + 192, 40, 26, [[0, shade(a2, 0.20)], [1, shade(a2, -0.08)]]);
    rr(ctx, sx, p.y + 192, 40, 26, 7);
    ctx.fill();
    if (season === garden.season) {
      ctx.strokeStyle = '#5d4028';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(season.slice(0, 3).toUpperCase(), sx + 20, p.y + 209);
  });
  ctx.textAlign = 'left';
  header(ctx, p.x + 14, p.y + 262, 'HARVEST BASKET');
  CROPS.forEach((crop, i) => {
    const ry = p.y + 276 + i * 40;
    if (i % 2 === 0) {
      ctx.fillStyle = 'rgba(160,110,40,0.07)';
      rr(ctx, p.x + 8, ry - 6, p.w - 16, 38, 8);
      ctx.fill();
    }
    cropGlyph(ctx, crop.id, p.x + 28, ry + 12, 1.05);
    ctx.fillStyle = '#4a341e';
    ctx.font = `700 14.5px ${FONT}`;
    ctx.fillText(crop.name, p.x + 50, ry + 10);
    const price = sellPriceFor(crop, garden.season);
    ctx.fillStyle = '#7a6a52';
    ctx.font = `400 12px ${FONT}`;
    ctx.fillText(`× ${garden.basket[crop.id]} · ${price}c each${crop.favouriteSeason === garden.season ? ' ★' : ''}`, p.x + 50, ry + 27);
  });
  const r = LAYOUT.sellButton;
  const value = garden.basketValue();
  softShadow(ctx, () => {
    ctx.fillStyle = '#2e7d32';
    rr(ctx, r.x, r.y, r.w, r.h, 11);
    ctx.fill();
  });
  ctx.fillStyle = value > 0
    ? vgrad(ctx, r.x, r.y, r.w, r.h, [[0, '#74c455'], [1, '#4c9a35']])
    : vgrad(ctx, r.x, r.y, r.w, r.h, [[0, '#c4b892'], [1, '#b0a07c']]);
  rr(ctx, r.x, r.y, r.w, r.h, 11);
  ctx.fill();
  if (value > 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    rr(ctx, r.x + 4, r.y + 4, r.w - 8, 20, 8);
    ctx.fill();
  }
  ctx.strokeStyle = '#2e7d32';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 17px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(value > 0 ? `Sell all · +${value}c` : 'Basket is empty', r.x + r.w / 2, r.y + 33);
  ctx.fillStyle = '#7a6a52';
  ctx.font = `400 12px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`Harvested so far: ${garden.harvestedTotal}`, p.x + 14, r.y - 36);
  ctx.fillText(`Coins earned: ${garden.earnedTotal}c`, p.x + 14, r.y - 18);
  ctx.fillStyle = '#4a341e';
  ctx.font = `700 13.5px ${FONT}`;
  ctx.fillText('★ = season bonus price', p.x + 14, p.y + p.h - 16);
}

function drawBottomStrip(ctx, garden, view) {
  softShadow(ctx, () => {
    ctx.fillStyle = '#e8cf9a';
    rr(ctx, 248, 700, 574, 72, 12);
    ctx.fill();
  });
  ctx.fillStyle = vgrad(ctx, 248, 700, 574, 72, [[0, 'rgba(255,250,240,0.95)'], [1, 'rgba(255,239,196,0.95)']]);
  rr(ctx, 248, 700, 574, 72, 12);
  ctx.fill();
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#4a341e';
  ctx.font = `400 14.5px ${FONT}`;
  ctx.textAlign = 'left';
  const hint = view.hint ?? defaultHint(garden);
  ctx.fillText(hint, 264, 730);
  ctx.fillStyle = '#7a6a52';
  ctx.font = `400 12.5px ${FONT}`;
  ctx.fillText('Water a bed, then end the day to watch it grow.', 264, 754);
  const r = LAYOUT.endDayButton;
  softShadow(ctx, () => {
    ctx.fillStyle = '#a34d20';
    rr(ctx, r.x, r.y, r.w, r.h, 12);
    ctx.fill();
  });
  ctx.fillStyle = vgrad(ctx, r.x, r.y, r.w, r.h, [[0, '#f28c4a'], [1, '#dd6224']]);
  rr(ctx, r.x, r.y, r.w, r.h, 12);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  rr(ctx, r.x + 5, r.y + 5, r.w - 10, 24, 9);
  ctx.fill();
  ctx.strokeStyle = '#a34d20';
  ctx.lineWidth = 2.5;
  rr(ctx, r.x, r.y, r.w, r.h, 12);
  ctx.stroke();
  ctx.save();
  ctx.shadowColor = 'rgba(90,35,0,0.4)';
  ctx.shadowBlur = 2;
  ctx.shadowOffsetY = 1.5;
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 19px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('End Day ⏎', r.x + r.w / 2, r.y + 38);
  ctx.restore();
}

function defaultHint(garden) {
  if (garden.tool === 'plant') return `Planting ${garden.selectedCrop.name} — click an empty bed.`;
  if (garden.tool === 'water') return 'Watering — click a thirsty bed (blue bar low).';
  if (garden.tool === 'harvest') return 'Harvesting — click a bed tagged RIPE.';
  return 'Tidying — click a weedy or spoiled bed.';
}

function drawBanner(ctx, view) {
  if (!view.banner || view.banner.alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, view.banner.alpha);
  ctx.shadowColor = 'rgba(40,22,4,0.45)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = vgrad(ctx, 440, 120, 400, 74, [[0, '#6e4520'], [1, '#4c2d13']]);
  rr(ctx, 440, 120, 400, 74, 16);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = '#c98d4e';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffedb8';
  ctx.font = `700 30px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(view.banner.text, 640, 156);
  ctx.font = `400 15px ${FONT}`;
  ctx.fillStyle = '#d9b77c';
  ctx.fillText(view.banner.sub ?? '', 640, 180);
  ctx.restore();
}

function drawRain(ctx, garden, t) {
  if (garden.weather.id !== 'rain') return;
  for (const layer of [{ n: 46, a: 0.20, w: 1.4, len: 11, sp: 700 }, { n: 30, a: 0.42, w: 2, len: 17, sp: 920 }]) {
    ctx.strokeStyle = `rgba(90,150,220,${layer.a})`;
    ctx.lineWidth = layer.w;
    ctx.lineCap = 'round';
    for (let i = 0; i < layer.n; i++) {
      const rx = ((i * 173 + t * layer.sp * 0.36) % (WIDTH + 80)) - 40;
      const ry = ((i * 251 + t * layer.sp) % (HEIGHT + 60)) - 30;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + layer.len);
      ctx.stroke();
    }
  }
}

// A warm vignette and a breath of sunlight from the top right, over all.
function drawVignette(ctx) {
  const g = ctx.createRadialGradient(640, 380, 430, 640, 400, 940);
  g.addColorStop(0, 'rgba(59,36,8,0)');
  g.addColorStop(1, 'rgba(59,36,8,0.15)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const wash = ctx.createLinearGradient(1280, 0, 620, 420);
  wash.addColorStop(0, 'rgba(255,240,190,0.07)');
  wash.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

// One full frame. `view` carries the transient things state does not own:
// the clock, the hovered bed, the particles and any day banner.
export function drawScene(ctx, garden, view) {
  const t = view.t ?? 0;
  const art = SEASON_ART[garden.season];
  drawScenery(ctx, garden, art, t);
  for (let i = 0; i < garden.beds.length; i++) drawBed(ctx, garden, i, t);
  drawGardener(ctx, garden, view);
  drawRain(ctx, garden, t);
  if (view.particles) view.particles.draw(ctx);
  drawTopBar(ctx, garden);
  drawLeftPanel(ctx, garden);
  drawRightPanel(ctx, garden);
  drawBottomStrip(ctx, garden, view);
  drawVignette(ctx);
  drawBanner(ctx, view);
}
