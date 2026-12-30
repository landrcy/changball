// Crisp 2D Pop-Art Comic Particle, Starburst, Lightning & Callout Overlay

export class ComicFX {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = 300;
    this.h = 300;
    this.dpr = 1;
    this.stars = [];
    this.rings = [];
    this.bolts = [];
    this.pops = [];
    this.resize();
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.w = Math.max(100, r.width);
    this.h = Math.max(100, r.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  burstStars(x, y, count = 10, colors = ['#facc15', '#ff4d6d', '#38bdf8', '#ffffff'], speed = 1) {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      const spd = (95 + Math.random() * 190) * speed;
      this.stars.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        size: 6 + Math.random() * 8,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
        color: colors[i % colors.length],
        shape: Math.random() < 0.72 ? 'star' : 'diamond',
        life: 0.42 + Math.random() * 0.28,
        maxLife: 0.7,
      });
    }
  }

  sparkTrail(x, y, color = '#fde047') {
    if (this.stars.length > 160) return;
    this.stars.push({
      x: x + (Math.random() - 0.5) * 6,
      y: y + (Math.random() - 0.5) * 6,
      vx: (Math.random() - 0.5) * 35,
      vy: (Math.random() - 0.5) * 35,
      size: 4 + Math.random() * 4.5,
      rot: Math.random() * Math.PI,
      vrot: 7,
      color,
      shape: 'star',
      life: 0.22,
      maxLife: 0.22,
    });
  }

  shockRing(x, y, color = '#facc15', maxR = 68) {
    this.rings.push({ x, y, r: 10, maxR, color, life: 0.28, maxLife: 0.28 });
  }

  lightning(x1, y1, x2, y2, color = '#fde047') {
    const pts = [{ x: x1, y: y1 }];
    const segs = 5;
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      pts.push({
        x: x1 + (x2 - x1) * t + (Math.random() - 0.5) * 24,
        y: y1 + (y2 - y1) * t + (Math.random() - 0.5) * 24,
      });
    }
    pts.push({ x: x2, y: y2 });
    this.bolts.push({ pts, color, life: 0.18, maxLife: 0.18 });
  }

  callout(x, y, text, color = '#facc15', scale = 1) {
    this.pops.push({
      x, y,
      vy: -58,
      text,
      color,
      scale,
      rot: (Math.random() - 0.5) * 0.24,
      life: 0.68,
      maxLife: 0.68,
    });
  }

  _drawStar(ctx, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * 0.44;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
  }

  stepAndDraw(dt) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);

    // 1. Shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const rg = this.rings[i];
      rg.life -= dt;
      if (rg.life <= 0) { this.rings.splice(i, 1); continue; }
      const p = 1 - rg.life / rg.maxLife;
      const rad = rg.r + (rg.maxR - rg.r) * (1 - Math.pow(1 - p, 2));
      ctx.save();
      ctx.globalAlpha = 1 - p;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rad, 0, Math.PI * 2);
      ctx.lineWidth = 6 * (1 - p) + 2;
      ctx.strokeStyle = '#121118';
      ctx.stroke();
      ctx.lineWidth = 3.5 * (1 - p) + 1;
      ctx.strokeStyle = rg.color;
      ctx.stroke();
      ctx.restore();
    }

    // 2. Comic lightning bolts
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      if (b.life <= 0) { this.bolts.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = b.life / b.maxLife;
      ctx.lineJoin = 'miter';
      ctx.lineCap = 'round';
      ctx.beginPath();
      b.pts.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y));
      ctx.strokeStyle = '#121118';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    // 3. Spinning comic stars & diamonds
    for (let i = this.stars.length - 1; i >= 0; i--) {
      const s = this.stars[i];
      s.life -= dt;
      if (s.life <= 0) { this.stars.splice(i, 1); continue; }
      s.vy += 320 * dt;
      s.vx *= Math.pow(0.28, dt);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.vrot * dt;
      const a = Math.min(1, (s.life / s.maxLife) * 1.6);
      const sz = s.size * (0.4 + 0.6 * a);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.globalAlpha = a;
      if (s.shape === 'star') {
        this._drawStar(ctx, sz);
      } else {
        ctx.beginPath();
        ctx.moveTo(0, -sz);
        ctx.lineTo(sz * 0.68, 0);
        ctx.lineTo(0, sz);
        ctx.lineTo(-sz * 0.68, 0);
        ctx.closePath();
      }
      ctx.fillStyle = s.color;
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#121118';
      ctx.stroke();
      ctx.restore();
    }

    // 4. Bold comic action callouts (BAM! POW! ZAP! +500!)
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      p.life -= dt;
      if (p.life <= 0) { this.pops.splice(i, 1); continue; }
      const prog = 1 - p.life / p.maxLife;
      p.y += p.vy * dt * (1 - prog * 0.6);
      const popScale = prog < 0.14 ? (0.5 + (prog / 0.14) * 0.72) : (1.22 - (prog - 0.14) * 0.35);
      const alpha = prog > 0.7 ? (1 - prog) / 0.3 : 1;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(popScale * p.scale, popScale * p.scale);
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = '900 20px "Arial Black", Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // Offset comic drop shadow
      ctx.fillStyle = '#121118';
      ctx.fillText(p.text, 2.5, 2.5);
      ctx.lineWidth = 5.5;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#121118';
      ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, 0, 0);
      ctx.restore();
    }
  }
}
