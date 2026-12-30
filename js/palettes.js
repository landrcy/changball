// Vibrant Pop-Art Comic Book Palettes, Textures, Custom Balls & Upgrades for Changball

export const PALETTES = [
  {
    name: 'Sunny Comic',
    bg: '#14192d',
    cabinet: '#ff3b5c',
    cabinetTrim: '#facc15',
    boardBase: '#fff6dc',
    boardDot: '#f3dfaa',
    boardAccent: '#38bdf8',
    rail: '#2563eb',
    rampDeck: '#fde047',
    rampRail: '#ff6b35',
    flipper: '#ff3b5c',
    sling: '#06b6d4',
    bumpers: ['#ff3b5c', '#facc15', '#3b82f6', '#22c55e', '#a855f7'],
    spinner: '#ff6b35',
    hole: '#7c3aed',
  },
  {
    name: 'Bubblegum Pop',
    bg: '#211333',
    cabinet: '#ec4899',
    cabinetTrim: '#2dd4bf',
    boardBase: '#ffe8f4',
    boardDot: '#f9c2df',
    boardAccent: '#2dd4bf',
    rail: '#db2777',
    rampDeck: '#34d399',
    rampRail: '#fbbf24',
    flipper: '#f97316',
    sling: '#8b5cf6',
    bumpers: ['#f43f5e', '#2dd4bf', '#f59e0b', '#8b5cf6', '#38bdf8'],
    spinner: '#facc15',
    hole: '#0ea5e9',
  },
  {
    name: 'Electric Citrus',
    bg: '#11241e',
    cabinet: '#84cc16',
    cabinetTrim: '#f97316',
    boardBase: '#f7fee7',
    boardDot: '#d9f99d',
    boardAccent: '#fb923c',
    rail: '#059669',
    rampDeck: '#fb923c',
    rampRail: '#facc15',
    flipper: '#e11d48',
    sling: '#facc15',
    bumpers: ['#fb7185', '#facc15', '#10b981', '#8b5cf6', '#06b6d4'],
    spinner: '#ec4899',
    hole: '#f97316',
  },
  {
    name: 'Midnight Hero',
    bg: '#0a0d1c',
    cabinet: '#6366f1',
    cabinetTrim: '#facc15',
    boardBase: '#21294f',
    boardDot: '#2f3a6e',
    boardAccent: '#facc15',
    rail: '#06b6d4',
    rampDeck: '#f43f5e',
    rampRail: '#fde047',
    flipper: '#facc15',
    sling: '#22d3ee',
    bumpers: ['#fbbf24', '#f43f5e', '#22d3ee', '#a855f7', '#4ade80'],
    spinner: '#f472b6',
    hole: '#fbbf24',
  },
  {
    name: 'Golden Jackpot',
    bg: '#1c1026',
    cabinet: '#f59e0b',
    cabinetTrim: '#ec4899',
    boardBase: '#2c1942',
    boardDot: '#3f245e',
    boardAccent: '#fbbf24',
    rail: '#eab308',
    rampDeck: '#ec4899',
    rampRail: '#fde047',
    flipper: '#fbbf24',
    sling: '#38bdf8',
    bumpers: ['#fde047', '#fb7185', '#38bdf8', '#c084fc', '#34d399'],
    spinner: '#fde047',
    hole: '#ec4899',
  },
];

export const BALL_TYPES = {
  classic:   { id: 'classic',   name: 'Chrome Ball',      color: '#f1f5f9', accent: '#38bdf8', radius: 0.42 },
  bomb:      { id: 'bomb',      name: 'Bomb Ball',        color: '#ff3b3b', accent: '#facc15', radius: 0.44 },
  splitter:  { id: 'splitter',  name: 'Splitter Ball',    color: '#22d3ee', accent: '#f472b6', radius: 0.41 },
  lightning: { id: 'lightning', name: 'Lightning Ball',   color: '#fde047', accent: '#60a5fa', radius: 0.42 },
  giant:     { id: 'giant',     name: 'Giant Heavy Ball', color: '#f59e0b', accent: '#fef08a', radius: 0.54 },
  magnet:    { id: 'magnet',    name: 'Magnet Save Ball', color: '#c084fc', accent: '#34d399', radius: 0.42 },
};

export const UPGRADE_POOL = [
  { id: 'ball_bomb',       kind: 'ball', ballId: 'bomb',      icon: '💣', name: 'Bomb Ball',       tag: 'CUSTOM BALL', color: '#ff4d4d', desc: 'Every 3rd bumper hit explodes with a comic BOOM! hitting nearby bumpers.' },
  { id: 'ball_splitter',   kind: 'ball', ballId: 'splitter',  icon: '✨', name: 'Splitter Ball',   tag: 'CUSTOM BALL', color: '#22d3ee', desc: 'Every 5 bumper hits splits out a bonus Multiball onto the table!' },
  { id: 'ball_lightning',  kind: 'ball', ballId: 'lightning', icon: '⚡', name: 'Lightning Ball',  tag: 'CUSTOM BALL', color: '#facc15', desc: 'Every bumper bounce arcs comic ZAP! bolts to 2 nearby bumpers.' },
  { id: 'ball_giant',      kind: 'ball', ballId: 'giant',     icon: '🌟', name: 'Giant Gold Ball', tag: 'CUSTOM BALL', color: '#f97316', desc: 'Heavy glossy gold ball — 2× bumper points & mega starbursts.' },
  { id: 'ball_magnet',     kind: 'ball', ballId: 'magnet',    icon: '🧲', name: 'Magnet Save Ball',tag: 'CUSTOM BALL', color: '#c084fc', desc: 'Curves toward bumpers & saves itself from draining once per ball.' },
  { id: 'super_bumpers',   kind: 'mod',  icon: '💥', name: 'Turbo Bumpers',   tag: 'UPGRADE', color: '#ff3b5c', desc: '+60% bumper score & extra bouncy pop kick.' },
  { id: 'ramp_overdrive',  kind: 'mod',  icon: '🚀', name: 'Ramp Overdrive',  tag: 'UPGRADE', color: '#fbbf24', desc: '3D Ramp shots grant +3× Combo & double ramp score.' },
  { id: 'spinner_frenzy',  kind: 'mod',  icon: '🌀', name: 'Spinner Frenzy',  tag: 'UPGRADE', color: '#fb923c', desc: 'Spinner ticks award 2× points & spin 40% longer.' },
  { id: 'shock_slings',    kind: 'mod',  icon: '⚡', name: 'Shock Slings',    tag: 'UPGRADE', color: '#06b6d4', desc: 'Slingshots fire comic shockwaves & +250 base points.' },
  { id: 'multiball_burst', kind: 'mod',  icon: '🎱', name: 'Multiball Mayhem',tag: 'INSTANT', color: '#ec4899', desc: 'Immediately drop 2 extra balls onto the playfield!' },
  { id: 'wide_flippers',   kind: 'mod',  icon: '🔧', name: 'Wide Flippers',   tag: 'UPGRADE', color: '#22c55e', desc: '+14% longer flippers for crisp saves & ramp shots.' },
  { id: 'extra_ball',      kind: 'mod',  icon: '❤️', name: 'Extra Ball',      tag: 'LIFE +1', color: '#38bdf8', desc: 'Gain +1 extra ball in your reserve.' },
  { id: 'lucky_kickout',   kind: 'mod',  icon: '🎯', name: 'Jackpot Hole',    tag: 'UPGRADE', color: '#a855f7', desc: 'Kickout Hole always spawns Multiball + 2× mystery bonus.' },
  { id: 'combo_glue',      kind: 'mod',  icon: '🔥', name: 'Combo Magnet',    tag: 'UPGRADE', color: '#f59e0b', desc: 'Combo timer lasts 60% longer & starts at ×2.' },
];

// Procedural crisp comic star-cap texture for Pop Bumpers
export function createBumperCapTexture(hexColor) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const cx = 128, cy = 128;

  g.fillStyle = hexColor;
  g.fillRect(0, 0, 256, 256);

  // Subtle radial Ben-Day ring
  g.fillStyle = 'rgba(255,255,255,0.22)';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    g.beginPath();
    g.arc(cx + Math.cos(a) * 92, cy + Math.sin(a) * 92, 9, 0, Math.PI * 2);
    g.fill();
  }

  // Bold white comic star in center with black ink border
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 66 : 30;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    if (i === 0) g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    else g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.closePath();
  g.fillStyle = '#ffffff';
  g.fill();
  g.lineWidth = 10;
  g.lineJoin = 'round';
  g.strokeStyle = '#121118';
  g.stroke();

  // Outer comic ink rim
  g.beginPath();
  g.arc(cx, cy, 120, 0, Math.PI * 2);
  g.lineWidth = 14;
  g.strokeStyle = '#121118';
  g.stroke();

  // Crisp glossy comic crescent highlight
  g.beginPath();
  g.arc(cx, cy, 102, Math.PI * 1.08, Math.PI * 1.48);
  g.lineWidth = 12;
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(255,255,255,0.75)';
  g.stroke();

  return c;
}

// High-detail Pop-Art Comic Playfield Texture
export function createPlayfieldTexture(palette) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1860;
  const g = c.getContext('2d');

  g.fillStyle = palette.boardBase;
  g.fillRect(0, 0, c.width, c.height);

  // Crisp Ben-Day comic halftone dots
  g.fillStyle = palette.boardDot;
  const step = 30;
  for (let y = 15; y < c.height; y += step) {
    const off = ((y / step) & 1) * (step / 2);
    for (let x = off; x < c.width; x += step) {
      g.beginPath();
      g.arc(x, y, 5.2, 0, Math.PI * 2);
      g.fill();
    }
  }

  // Bold pop-art comic sunburst behind upper bumpers
  const bx = c.width * 0.455;
  const by = c.height * 0.34;
  g.save();
  g.translate(bx, by);
  g.fillStyle = palette.boardAccent;
  g.globalAlpha = 0.2;
  for (let i = 0; i < 18; i++) {
    g.beginPath();
    g.moveTo(0, 0);
    const a0 = (i / 18) * Math.PI * 2;
    const a1 = a0 + Math.PI / 26;
    g.arc(0, 0, 440, a0, a1);
    g.closePath();
    g.fill();
  }
  g.restore();

  // Comic lane stripes & directional chevrons
  const drawChevron = (x, y, rot, col) => {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.beginPath();
    g.moveTo(0, -34);
    g.lineTo(34, 22);
    g.lineTo(0, 8);
    g.lineTo(-34, 22);
    g.closePath();
    g.fillStyle = col;
    g.fill();
    g.lineWidth = 7;
    g.lineJoin = 'round';
    g.strokeStyle = '#121118';
    g.stroke();
    g.restore();
  };

  // Left 3D Ramp lane chevrons
  drawChevron(166, 1015, -0.1, palette.rampDeck);
  drawChevron(154, 930, -0.1, palette.rampDeck);
  // Right Spinner lane chevrons
  drawChevron(762, 945, 0.04, palette.spinner);
  drawChevron(766, 860, 0.04, palette.spinner);

  // Center Pop-Art Comic Emblem Badge
  g.save();
  g.translate(c.width * 0.455, c.height * 0.62);
  // Starburst outer badge
  g.beginPath();
  for (let i = 0; i < 24; i++) {
    const r = i % 2 === 0 ? 126 : 108;
    const a = (i / 24) * Math.PI * 2;
    if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
  g.fillStyle = palette.rampDeck;
  g.fill();
  g.lineWidth = 9;
  g.strokeStyle = '#121118';
  g.stroke();

  g.beginPath();
  g.arc(0, 0, 88, 0, Math.PI * 2);
  g.fillStyle = palette.boardBase;
  g.fill();
  g.lineWidth = 8;
  g.strokeStyle = '#121118';
  g.stroke();

  g.fillStyle = '#121118';
  g.font = '900 34px "Arial Black", Impact, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('CHANG', 0, -16);
  g.fillText('BALL!', 0, 20);
  g.restore();

  // Subtle shooter lane track shading on far right
  g.fillStyle = 'rgba(18, 17, 24, 0.1)';
  g.fillRect(928, 460, 96, 1400);

  return c;
}
