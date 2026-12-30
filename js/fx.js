// Spider-Verse / Comic-Book 2D Impact FX Overlay
// Jagged starburst callouts, 8-fps line-boil, radial speed-lines, spinning 5-point stars & lightning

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
    this.speedLineTimer = 0;
    this.speedLineColor = '#facc15';
    this.boilClock = 0;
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

  clear() {
    this.stars.length = 0;
    this.rings.length = 0;
    this.bolts.length = 0;
    this.pops.length = 0;
    this.speedLineTimer = 0;
    this.ctx.clearRect(0, 0, this.w, this.h);
  }

  triggerSpeedLines(duration = 0.22, color = '#facc15') {
    this.speedLineTimer = Math.max(this.speedLineTimer, duration);
    this.speedLineColor = color;
  }

  burstStars(x, y, count = 12, colors = ['#facc15', '#ff3b5c', '#38bdf8', '#ffffff'], speed = 1) {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spd = (110 + Math.random() * 210) * speed;
      this.stars.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        size: 7 + Math.random() * 9,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 16,
        color: colors[i % colors.length],
        shape: Math.random() < 0.74 ? 'star' : 'diamond',
        life: 0.44 + Math.random() * 0.28,
        maxLife: 0.72,
      });
    }
  }

  sparkTrail(x, y, color = '#fde047') {
    if (this.stars.length > 150) return;
    this.stars.push({
      x: x + (Math.random() - 0.5) * 6,
      y: y + (Math.random() - 0.5) * 6,
      vx: (Math.random() - 0.5) * 35,
      vy: (Math.random() - 0.5) * 35,
      size: 4.5 + Math.random() * 4.5,
      rot: Math.random() * Math.PI,
      vrot: 8,
      color,
      shape: 'star',
      life: 0.2,
      maxLife: 0.2,
    });
  }

  shockRing(x, y, color = '#facc15', maxR = 72) {
    this.rings.push({ x, y, r: 10, maxR, color, life: 0.26, maxLife: 0.26 });
  }

  lightning(x1, y1, x2, y2, color = '#fde047') {
    const pts = [{ x: x1, y: y1 }];
    const segs = 5;
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      pts.push({
        x: x1 + (x2 - x1) * t + (Math.random() - 0.5) * 28,
        y: y1 + (y2 - y1) * t + (Math.random() - 0.5) * 28,
      });
    }
    pts.push({ x: x2, y: y2 });
    this.bolts.push({ pts, color, life: 0.2, maxLife: 0.2 });
  }

  // Big comic-book callout; `burst = true` draws a full jagged comic starburst speech-bubble behind the text!
  callout(x, y, text, color = '#facc15', scale = 1, burst = false) {
    // Clamp inside viewport so comic popups never clip off screen edges
    const cx = Math.max(56, Math.min(this.w - 56, x));
    const cy = Math.max(64, Math.min(this.h - 48, y));
    this.pops.push({
      x: cx, y: cy,
      vy: burst ? -28 : -54,
      text,
      color,
      burst,
      burstBg: color === '#ff3b5c' || color === '#ff4d4d' ? '#facc15' : '#ff3b5c',
      scale,
      rot: (Math.random() - 0.5) * 0.24,
      seed: Math.random() * 100,
      life: burst ? 0.78 : 0.6,
      maxLife: burst ? 0.78 : 0.6,
    });
  }

  _drawStar(ctx, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * 0.43;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
  }

  _drawJaggedBurst(ctx, rx, ry, boilStep, seed) {
    const spikes = 14;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2;
      const jit = Math.sin(seed + i * 3.7 + boilStep * 5.1) * 0.1;
      const mul = i % 2 === 0 ? (1.08 + jit) : (0.64 + jit * 0.5);
      const px = Math.cos(a) * rx * mul;
      const py = Math.sin(a) * ry * mul;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  stepAndDraw(dt) {
    this.boilClock += dt;
    const boilStep = Math.floor(this.boilClock * 8); // 8fps comic line boil!
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);

    // 0. Radial Comic Speed Lines around viewport edges on huge hits!
    if (this.speedLineTimer > 0) {
      this.speedLineTimer = Math.max(0, this.speedLineTimer - dt);
      const cx = this.w / 2, cy = this.h / 2;
      const outerR = Math.hypot(cx, cy) * 1.05;
      const innerR = Math.min(this.w, this.h) * 0.42;
      ctx.save();
      ctx.globalAlpha = Math.min(0.85, this.speedLineTimer * 4.5);
      const lines = 28;
      for (let i = 0; i < lines; i++) {
        const a = (i / lines) * Math.PI * 2 + (boilStep * 0.19);
        const span = 0.032 + ((i * 7 + boilStep) % 3) * 0.012;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR);
        ctx.lineTo(cx + Math.cos(a - span) * outerR, cy + Math.sin(a - span) * outerR);
        ctx.lineTo(cx + Math.cos(a + span) * outerR, cy + Math.sin(a + span) * outerR);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? '#121118' : this.speedLineColor;
        ctx.fill();
      }
      ctx.restore();
    }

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
      ctx.lineWidth = 7 * (1 - p) + 2.5;
      ctx.strokeStyle = '#121118';
      ctx.stroke();
      ctx.lineWidth = 3.5 * (1 - p) + 1.2;
      ctx.strokeStyle = rg.color;
      ctx.stroke();
      ctx.restore();
    }

    // 2. Jagged comic lightning bolts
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
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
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
      const sz = s.size * (0.45 + 0.55 * a);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.globalAlpha = a;
      if (s.shape === 'star') {
        this._drawStar(ctx, sz);
      } else {
        ctx.beginPath();
        ctx.moveTo(0, -sz);
        ctx.lineTo(sz * 0.65, 0);
        ctx.lineTo(0, sz);
        ctx.lineTo(-sz * 0.65, 0);
        ctx.closePath();
      }
      ctx.fillStyle = s.color;
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#121118';
      ctx.stroke();
      ctx.restore();
    }

    // 4. Comic Action Callouts + Jagged Starburst Bubbles (with 8fps boil!)
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      p.life -= dt;
      if (p.life <= 0) { this.pops.splice(i, 1); continue; }
      const prog = 1 - p.life / p.maxLife;
      p.y += p.vy * dt * (1 - prog * 0.7);
      const popScale = prog < 0.12 ? (0.45 + (prog / 0.12) * 0.85) : (1.3 - (prog - 0.12) * 0.32);
      const alpha = prog > 0.75 ? (1 - prog) / 0.25 : 1;
      const boilX = Math.sin(boilStep * 7.3 + p.seed) * 1.2;
      const boilY = Math.cos(boilStep * 9.1 + p.seed) * 1.2;

      ctx.save();
      ctx.translate(p.x + boilX, p.y + boilY);
      ctx.rotate(p.rot);
      ctx.scale(popScale * p.scale, popScale * p.scale);
      ctx.globalAlpha = Math.max(0, alpha);

      if (p.burst) {
        const rx = Math.max(46, p.text.length * 10.5);
        const ry = 30;
        // Hard offset comic drop shadow
        ctx.save();
        ctx.translate(4, 4);
        this._drawJaggedBurst(ctx, rx, ry, boilStep, p.seed);
        ctx.fillStyle = '#121118';
        ctx.fill();
        ctx.restore();

        // Main jagged starburst
        this._drawJaggedBurst(ctx, rx, ry, boilStep, p.seed);
        ctx.fillStyle = p.burstBg;
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.lineJoin = 'miter';
        ctx.strokeStyle = '#121118';
        ctx.stroke();
      }

      ctx.font = '900 22px "Impact", "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#121118';
      ctx.fillText(p.text, 2.8, 2.8);
      ctx.lineWidth = 6;
      ctx.lineJoin = 'miter';
      ctx.strokeStyle = '#121118';
      ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = p.burst ? '#ffffff' : p.color;
      ctx.fillText(p.text, 0, 0);
      ctx.restore();
    }
  }
}
