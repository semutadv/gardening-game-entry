// plants.js — every crop in Sunsoak Acres, painted procedurally.
//
// No image files: each plant is canvas paths, drawn from its base point in the
// soil upward, in five stages the player can tell apart at a glance —
//   0 seeds under a little wooden name sign, 1 a two-leaf sprout,
//   2 a young plant, 3 the mature plant in bud or flower, 4 ripe and ready.
// Leaves carry a base-to-tip gradient and a centre vein, fruit is shaded with
// a radial light so it reads round, and a dry plant droops: the same drawing
// with its leaves hung low and dulled. `jitter` is a fixed per-bed number so
// a bed's plant never changes shape between frames, only grows.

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

// t > 0 lightens toward white, t < 0 darkens toward black.
function shade(hex, t) {
  return t < 0 ? mix(hex, '#1a0f05', -t) : mix(hex, '#ffffff', t);
}

// --- shared brushes --------------------------------------------------------

function leaf(ctx, x, y, length, angle, width, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const g = ctx.createLinearGradient(0, 0, length, 0);
  g.addColorStop(0, shade(color, -0.18));
  g.addColorStop(0.55, color);
  g.addColorStop(1, shade(color, 0.22));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(length * 0.5, -width, length, 0);
  ctx.quadraticCurveTo(length * 0.5, width, 0, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(18,58,18,0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(2.5, 0);
  ctx.quadraticCurveTo(length * 0.5, 0, length - 2.5, 0);
  ctx.stroke();
  ctx.restore();
}

function stem(ctx, x, y, height, bend, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + bend * 0.4, y - height * 0.6, x + bend, y - height);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.20)';
  ctx.lineWidth = Math.max(1, width * 0.35);
  ctx.beginPath();
  ctx.moveTo(x - width * 0.22, y);
  ctx.quadraticCurveTo(x + bend * 0.4 - width * 0.22, y - height * 0.6, x + bend - width * 0.22, y - height);
  ctx.stroke();
}

function fruitBall(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.15, x, y, r * 1.2);
  g.addColorStop(0, shade(color, 0.45));
  g.addColorStop(0.55, color);
  g.addColorStop(1, shade(color, -0.30));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.36, y - r * 0.46, r * 0.20, r * 0.11, -0.6, 0, Math.PI * 2);
  ctx.fill();
}

// A little green star on top of a tomato.
function calyx(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((i / 5) * Math.PI * 2 + 0.4);
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.75, r * 0.30, r * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(x, y, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
}

const GREENS = { fresh: '#43a843', deep: '#2e7d32', pale: '#84cc7e', dull: '#7a8b5a' };

function palette(wilt) {
  return wilt
    ? { fresh: GREENS.dull, deep: '#66713f', pale: '#98a06b' }
    : { fresh: GREENS.fresh, deep: GREENS.deep, pale: GREENS.pale };
}

function drawSign(ctx, x, y, cropId) {
  // The little wooden sign that marks a freshly sown bed, with the crop's mark.
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.beginPath();
  ctx.ellipse(x, y + 1, 10, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  const post = ctx.createLinearGradient(x - 2, 0, x + 2, 0);
  post.addColorStop(0, '#7a4a21');
  post.addColorStop(0.5, '#9c6a34');
  post.addColorStop(1, '#7a4a21');
  ctx.fillStyle = post;
  ctx.fillRect(x - 2, y - 20, 4, 20);
  const board = ctx.createLinearGradient(0, y - 36, 0, y - 18);
  board.addColorStop(0, '#dda55e');
  board.addColorStop(1, '#bd813d');
  ctx.fillStyle = board;
  ctx.beginPath();
  ctx.roundRect(x - 15, y - 36, 30, 18, 4);
  ctx.fill();
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#8a5a2b';
  ctx.beginPath();
  ctx.arc(x - 11, y - 27, 1.3, 0, Math.PI * 2);
  ctx.arc(x + 11, y - 27, 1.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y - 27);
  if (cropId === 'carrot') {
    ctx.fillStyle = '#ef7d1a';
    ctx.beginPath();
    ctx.moveTo(-3, -3);
    ctx.lineTo(3, -3);
    ctx.lineTo(0, 6);
    ctx.closePath();
    ctx.fill();
  } else if (cropId === 'tomato') {
    fruitBall(ctx, 0, 0, 5, '#e23b2e');
  } else if (cropId === 'sunflower') {
    ctx.fillStyle = '#f7b731';
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i / 6) * Math.PI * 2);
      ctx.beginPath();
      ctx.ellipse(0, -5, 2.2, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    fruitBall(ctx, 0, 0, 3, '#6b4423');
  } else {
    ctx.fillStyle = '#ef7d1a';
    ctx.beginPath();
    ctx.ellipse(0, 0, 6, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSprout(ctx, x, y, pal, droop) {
  stem(ctx, x, y, 14, 0, pal.deep, 3);
  leaf(ctx, x, y - 13, 14, -0.7 + droop, 4.6, pal.fresh);
  leaf(ctx, x, y - 13, 14, Math.PI + 0.7 - droop, 4.6, pal.pale);
  leaf(ctx, x, y - 14, 9, -Math.PI / 2 + droop * 0.4, 3.4, pal.pale);
}

function drawCarrot(ctx, x, y, stage, pal, droop, jitter) {
  if (stage === 4) {
    // Orange shoulders shouldering out of the soil, under a fountain of tops.
    for (const dx of [-13, 0, 13]) {
      const g = ctx.createRadialGradient(x + dx - 3, y - 8, 1.5, x + dx, y - 3, 10);
      g.addColorStop(0, '#ffab4a');
      g.addColorStop(0.6, '#ef7d1a');
      g.addColorStop(1, '#d96a0d');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x + dx, y - 3, 8, 6, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(160,70,5,0.5)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x + dx - 5, y - 6.5);
      ctx.lineTo(x + dx + 5, y - 6.5);
      ctx.stroke();
    }
  }
  const blades = stage === 2 ? 5 : stage === 3 ? 8 : 10;
  const height = stage === 2 ? 26 : stage === 3 ? 40 : 50;
  for (let i = 0; i < blades; i++) {
    const spread = (i / (blades - 1) - 0.5) * 1.6;
    const len = height * (0.72 + ((jitter >> i) % 3) * 0.15);
    leaf(ctx, x, y - 2, len, -Math.PI / 2 + spread + droop * Math.sign(spread || 1), 4.6, i % 3 === 0 ? pal.pale : pal.fresh);
  }
}

function drawTomato(ctx, x, y, stage, pal, droop, jitter) {
  const height = stage === 2 ? 34 : 58;
  // Back layer: darker leaves behind the stems give the bush its depth.
  const back = shade(pal.deep, 0.06);
  leaf(ctx, x - 12, y - height * 0.30, 22, Math.PI * 0.98 + droop * 0.4, 7.5, back);
  leaf(ctx, x + 13, y - height * 0.42, 21, Math.PI * 0.04 - droop * 0.4, 7.5, back);
  leaf(ctx, x - 2, y - height * 0.62, 19, Math.PI * 0.9 + droop * 0.4, 7, back);
  stem(ctx, x, y, height, 4, pal.deep, 4.4);
  stem(ctx, x, y - height * 0.4, height * 0.45, -16, pal.deep, 3);
  stem(ctx, x, y - height * 0.55, height * 0.4, 18, pal.deep, 3);
  const leafAt = (lx, ly, a, s) => leaf(ctx, lx, ly, 21 * s, a + droop * 0.5, 6.4 * s, pal.fresh);
  leafAt(x - 4, y - height * 0.45, Math.PI * 0.95, 1);
  leafAt(x + 6, y - height * 0.6, Math.PI * 0.1, 1);
  leafAt(x - 8, y - height * 0.75, Math.PI * 0.9, 0.85);
  leafAt(x + 10, y - height * 0.85, Math.PI * 0.05, 0.85);
  leafAt(x - 14, y - height * 0.18, Math.PI * 1.02, 0.8);
  leaf(ctx, x + 3, y - height - 2, 16, -Math.PI / 2, 5, pal.pale);
  if (stage === 3) {
    // Yellow star flowers promise fruit.
    for (const [fx, fy] of [[-12, -height * 0.7], [14, -height * 0.5], [2, -height * 0.95]]) {
      ctx.fillStyle = '#ffd83d';
      for (let i = 0; i < 5; i++) {
        ctx.save();
        ctx.translate(x + fx, y + fy);
        ctx.rotate((i / 5) * Math.PI * 2);
        ctx.beginPath();
        ctx.ellipse(0, -4.5, 2.1, 4.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#e8862e';
      ctx.beginPath();
      ctx.arc(x + fx, y + fy, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (stage === 4) {
    fruitBall(ctx, x - 13, y - height * 0.55, 9.5, '#e23b2e');
    calyx(ctx, x - 13, y - height * 0.55 - 8, 4.6, pal.deep);
    fruitBall(ctx, x + 14, y - height * 0.38, 10.5, '#e23b2e');
    calyx(ctx, x + 14, y - height * 0.38 - 9, 5, pal.deep);
    fruitBall(ctx, x + 1, y - height * 0.82, 8.5, '#ef5a3a');
    calyx(ctx, x + 1, y - height * 0.82 - 7.4, 4.2, pal.deep);
    fruitBall(ctx, x - 5, y - height * 0.18, 7, '#e8862e');
    fruitBall(ctx, x + 18, y - height * 0.68, 5.5, '#7cc47f');
  }
}

function drawSunflower(ctx, x, y, stage, pal, droop) {
  const height = stage === 2 ? 44 : stage === 3 ? 78 : 92;
  stem(ctx, x, y, height, 3, pal.deep, 5.4);
  leaf(ctx, x, y - height * 0.35, 27, Math.PI * 0.92 + droop * 0.4, 10, pal.fresh);
  leaf(ctx, x, y - height * 0.55, 25, Math.PI * 0.08 - droop * 0.4, 10, pal.pale);
  leaf(ctx, x, y - height * 0.75, 21, Math.PI * 0.95 + droop * 0.4, 8.6, pal.fresh);
  leaf(ctx, x, y - height * 0.18, 19, Math.PI * 0.05 - droop * 0.3, 7.6, shade(pal.deep, 0.10));
  const hx = x + 3;
  const hy = y - height;
  if (stage === 3) {
    // A green bud, petals still furled, one gold tip peeking out.
    const g = ctx.createRadialGradient(hx - 3, hy - 14, 2, hx, hy - 6, 16);
    g.addColorStop(0, pal.pale);
    g.addColorStop(1, pal.deep);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(hx, hy - 6, 9.5, 13.5, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f7b731';
    ctx.beginPath();
    ctx.ellipse(hx + 2, hy - 13, 4, 7.5, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.deep;
    ctx.lineWidth = 1.4;
    for (const k of [-4, 0, 4]) {
      ctx.beginPath();
      ctx.moveTo(hx + k, hy + 3);
      ctx.quadraticCurveTo(hx + k + 1.5, hy - 6, hx + 2 + k * 0.4, hy - 13);
      ctx.stroke();
    }
  }
  if (stage === 4) {
    // The open head: two rings of gradient petals around a seeded face.
    ctx.save();
    ctx.translate(hx, hy - 8);
    ctx.rotate(droop * 0.6);
    for (let layer = 0; layer < 2; layer++) {
      const n = 14;
      const off = layer * 0.5;
      const base = layer === 0 ? '#dd8a12' : '#f39c12';
      const tip = layer === 0 ? '#f7b731' : '#ffd83d';
      const rad = layer === 0 ? 20.5 : 17;
      const len = layer === 0 ? 13 : 10.5;
      for (let i = 0; i < n; i++) {
        ctx.save();
        ctx.rotate(((i + off) / n) * Math.PI * 2);
        const g = ctx.createLinearGradient(0, -6, 0, -6 - rad);
        g.addColorStop(0, base);
        g.addColorStop(1, tip);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, -6 - rad * 0.52, layer === 0 ? 5.6 : 4.4, len * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    const face = ctx.createRadialGradient(-4, -5, 2, 0, 0, 15.5);
    face.addColorStop(0, '#8a5a2b');
    face.addColorStop(0.65, '#6b4423');
    face.addColorStop(1, '#4e2c12');
    ctx.fillStyle = face;
    ctx.beginPath();
    ctx.arc(0, 0, 14.5, 0, Math.PI * 2);
    ctx.fill();
    // Seeds: two dotted rings and a heart, in alternating browns.
    for (let ring = 0; ring < 2; ring++) {
      const rr2 = ring === 0 ? 10.5 : 5.5;
      const count = ring === 0 ? 11 : 7;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + ring * 0.5;
        ctx.fillStyle = (i + ring) % 2 ? '#96682f' : '#54341a';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * rr2, Math.sin(a) * rr2, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#a87c3c';
    ctx.beginPath();
    ctx.arc(0, 0, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function pumpkinLeaf(ctx, x, y, s, a, color, droop) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a + droop * 0.4);
  ctx.scale(s, s);
  const g = ctx.createLinearGradient(0, 2, 0, -24);
  g.addColorStop(0, shade(color, -0.15));
  g.addColorStop(1, shade(color, 0.16));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-16, -5, -13, -15);
  ctx.quadraticCurveTo(-11.5, -22, -4.5, -19.5);
  ctx.quadraticCurveTo(0, -27, 4.5, -19.5);
  ctx.quadraticCurveTo(11.5, -22, 13, -15);
  ctx.quadraticCurveTo(16, -5, 0, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(18,58,18,0.20)';
  ctx.lineWidth = 1 / s;
  for (const vx of [-8, 0, 8]) {
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.quadraticCurveTo(vx * 0.5, -9, vx, -16 - (vx === 0 ? 3 : 0));
    ctx.stroke();
  }
  ctx.restore();
}

function drawPumpkin(ctx, x, y, stage, pal, droop) {
  // A vine that sprawls along the bed rather than climbing.
  ctx.strokeStyle = pal.deep;
  ctx.lineWidth = 4.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 44, y - 2);
  ctx.quadraticCurveTo(x - 10, y - 12, x + 6, y - 4);
  ctx.quadraticCurveTo(x + 26, y + 2, x + 46, y - 6);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - 44, y - 4);
  ctx.quadraticCurveTo(x - 10, y - 14, x + 6, y - 6);
  ctx.stroke();
  pumpkinLeaf(ctx, x - 30, y - 4, stage === 2 ? 0.7 : 1.1, -0.3, pal.fresh, droop);
  pumpkinLeaf(ctx, x + 26, y - 4, stage === 2 ? 0.6 : 1, 0.35, pal.pale, droop);
  if (stage >= 3) pumpkinLeaf(ctx, x - 2, y - 8, 1.25, 0, pal.fresh, droop);
  if (stage === 3) {
    // A trumpet flower on the vine.
    const fg = ctx.createRadialGradient(x + 11, y - 15, 1, x + 12, y - 14, 10);
    fg.addColorStop(0, '#ffe97a');
    fg.addColorStop(1, '#f7b731');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.ellipse(x + 12, y - 14, 6.5, 9.5, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8862e';
    ctx.beginPath();
    ctx.arc(x + 13, y - 16, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (stage === 4) {
    const pumpkin = (px, r) => {
      const cy = y - r * 0.72;
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.beginPath();
      ctx.ellipse(px, y - 1, r * 1.02, r * 0.20, 0, 0, Math.PI * 2);
      ctx.fill();
      const g = ctx.createRadialGradient(px - r * 0.36, cy - r * 0.42, r * 0.18, px, cy, r * 1.3);
      g.addColorStop(0, '#ffab4a');
      g.addColorStop(0.55, '#ef7d1a');
      g.addColorStop(1, '#cf6206');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(px, cy, r, r * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(px, cy, r, r * 0.78, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = 'rgba(166,74,4,0.55)';
      ctx.lineWidth = 2;
      for (const k of [-0.62, -0.30, 0.30, 0.62]) {
        ctx.beginPath();
        ctx.ellipse(px, cy, r * Math.abs(k), r * 0.76, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.20)';
      ctx.beginPath();
      ctx.ellipse(px - r * 0.42, cy - r * 0.30, r * 0.20, r * 0.42, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // Stem, tilted, with a curly tendril beside it.
      ctx.save();
      ctx.translate(px, cy - r * 0.74);
      ctx.rotate(-0.16);
      const sg = ctx.createLinearGradient(-3, 0, 3, 0);
      sg.addColorStop(0, '#5d7a26');
      sg.addColorStop(1, '#3f5a18');
      ctx.fillStyle = sg;
      ctx.fillRect(-2.8, -8, 5.6, 9);
      ctx.restore();
      ctx.strokeStyle = pal.fresh;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(px + r * 0.42, cy - r * 0.78, 4.5, Math.PI * 0.2, Math.PI * 1.7);
      ctx.stroke();
    };
    pumpkin(x - 16, 21);
    pumpkin(x + 24, 14);
  }
}

// Paints one bed's plant. (cx, groundY) is the middle of the bed's soil.
export function drawPlant(ctx, crop, stage, cx, groundY, options = {}) {
  const wilt = options.wilt ?? false;
  const jitter = options.jitter ?? 1;
  const pal = palette(wilt);
  const droop = wilt ? 0.55 : 0;
  if (stage === 0) {
    // Freshly sown: three seed dots in the furrow and the name sign.
    for (const dx of [-12, 0, 12]) {
      ctx.fillStyle = '#54341a';
      ctx.beginPath();
      ctx.ellipse(cx + dx, groundY - 8, 3.6, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,240,200,0.35)';
      ctx.beginPath();
      ctx.ellipse(cx + dx - 1, groundY - 9, 1.4, 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    drawSign(ctx, cx + 30, groundY - 6, crop.id);
    return;
  }
  if (stage === 1) {
    drawSprout(ctx, cx, groundY - 4, pal, droop);
    return;
  }
  if (crop.id === 'carrot') drawCarrot(ctx, cx, groundY - 2, stage, pal, droop, jitter);
  else if (crop.id === 'tomato') drawTomato(ctx, cx, groundY - 2, stage, pal, droop, jitter);
  else if (crop.id === 'sunflower') drawSunflower(ctx, cx, groundY - 2, stage, pal, droop);
  else drawPumpkin(ctx, cx, groundY - 2, stage, pal, droop);
}

// A weed: scraggly grey-green blades and one stubborn thistle.
export function drawWeed(ctx, cx, groundY, jitter) {
  const pal = { fresh: '#6f7f52', deep: '#55663c', pale: '#8b9a68' };
  for (let i = 0; i < 6; i++) {
    const spread = (i / 5 - 0.5) * 1.7;
    leaf(ctx, cx, groundY - 2, 20 + ((jitter >> i) % 3) * 5, -Math.PI / 2 + spread, 3.5, i % 2 ? pal.fresh : pal.pale);
  }
  stem(ctx, cx + 14, groundY - 2, 24, 2, pal.deep, 2.5);
  ctx.fillStyle = '#9b7bb8';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(cx + 16 + Math.cos(a) * 3.4, groundY - 28 + Math.sin(a) * 3.4, 2.2, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#7a5da0';
  ctx.beginPath();
  ctx.arc(cx + 16, groundY - 28, 2.6, 0, Math.PI * 2);
  ctx.fill();
}

// A spoiled crop: the same bed gone brown and collapsed.
export function drawSpoiled(ctx, cx, groundY) {
  const pal = { fresh: '#8a6b3a', deep: '#6e5327', pale: '#a5874f' };
  drawSprout(ctx, cx, groundY - 2, pal, 0.9);
  leaf(ctx, cx - 8, groundY - 4, 24, Math.PI * 0.75, 5, pal.fresh);
  leaf(ctx, cx + 8, groundY - 4, 22, Math.PI * 0.3, 5, pal.pale);
  ctx.fillStyle = '#5d4a26';
  ctx.beginPath();
  ctx.ellipse(cx, groundY - 4, 12, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(70,55,30,0.65)';
  for (const [dx, dy, r] of [[-6, -7, 2.2], [5, -9, 1.7], [0, -5, 1.4]]) {
    ctx.beginPath();
    ctx.arc(cx + dx, groundY + dy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}
