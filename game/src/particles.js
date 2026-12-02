// particles.js — the garden's little celebrations.
//
// Water droplets when the can tips, sparkles when a crop ripens or is picked,
// leaf bursts at a harvest, and floating "+9" coin notes when the basket
// sells. Particles are plain data stepped by a fixed clock: in screenshot
// mode shots.js spawns a set and steps it a fixed number of ticks, so a
// screenshot always catches the same droplets in the same places.

export class Particles {
  constructor() {
    this.drops = [];
    this.sparks = [];
    this.notes = [];
  }

  splash(x, y, count = 9) {
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + (i / (count - 1) - 0.5) * 1.1;
      const speed = 130 + (i % 3) * 40;
      this.drops.push({ x, y, vx: Math.cos(a) * speed * 0.45, vy: Math.sin(a) * speed, life: 0.55 });
    }
  }

  sparkle(x, y, count = 8) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      this.sparks.push({ x, y, vx: Math.cos(a) * 34, vy: Math.sin(a) * 34 - 16, life: 0.7, kind: 'star' });
    }
  }

  leafBurst(x, y, count = 7) {
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + (i / (count - 1) - 0.5) * 1.8;
      this.sparks.push({ x, y, vx: Math.cos(a) * 66, vy: Math.sin(a) * 90, life: 0.8, kind: 'leaf', rot: i * 1.3 });
    }
  }

  note(x, y, text, color = '#2e7d32') {
    this.notes.push({ x, y, text, color, life: 1.15 });
  }

  step(dt) {
    for (const d of this.drops) {
      d.vy += 620 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.life -= dt;
    }
    for (const s of this.sparks) {
      s.vy += (s.kind === 'leaf' ? 150 : 26) * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.rot !== undefined) s.rot += dt * 5;
    }
    for (const n of this.notes) {
      n.y -= 30 * dt;
      n.life -= dt;
    }
    this.drops = this.drops.filter((p) => p.life > 0);
    this.sparks = this.sparks.filter((p) => p.life > 0);
    this.notes = this.notes.filter((p) => p.life > 0);
  }

  draw(ctx) {
    ctx.fillStyle = '#4aa3e8';
    for (const d of this.drops) {
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, 2.4, 4.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const s of this.sparks) {
      if (s.kind === 'leaf') {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.fillStyle = '#57a83e';
        ctx.beginPath();
        ctx.ellipse(0, 0, 6, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.globalAlpha = Math.min(1, s.life * 2);
        ctx.fillStyle = '#ffd83d';
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.moveTo(0, 0);
          ctx.lineTo(2, -2);
          ctx.lineTo(0, -8);
          ctx.lineTo(-2, -2);
        }
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.textAlign = 'center';
    ctx.font = '700 17px Verdana, Geneva, sans-serif';
    for (const n of this.notes) {
      ctx.globalAlpha = Math.min(1, n.life);
      // A cream halo keeps a note readable over soil, grass or sky alike.
      ctx.strokeStyle = 'rgba(255,246,223,0.9)';
      ctx.lineWidth = 4;
      ctx.strokeText(n.text, n.x, n.y);
      ctx.fillStyle = n.color;
      ctx.fillText(n.text, n.x, n.y);
    }
    ctx.globalAlpha = 1;
  }
}
