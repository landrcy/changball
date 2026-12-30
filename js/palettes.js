// Evolving Pop-Art Comic Toybox Palettes, Custom Balls & Roguelike Upgrades for Changball

export const PALETTES = [
  {
    name: 'Sunny Toybox',
    bg: '#1c2440',
    cabinet: '#ff4d6d',
    boardBase: '#fff5d6',
    boardDot: '#f2dfb0',
    boardLane: '#38bdf8',
    rail: '#2563eb',
    ramp: '#fbbf24',
    flipper: '#ef4444',
    sling: '#06b6d4',
    bumpers: ['#ff3b5c', '#facc15', '#3b82f6', '#22c55e', '#a855f7'],
    spinner: '#ff6b35',
    hole: '#7c3aed',
  },
  {
    name: 'Bubblegum Pop',
    bg: '#231636',
    cabinet: '#ec4899',
    boardBase: '#ffe4f2',
    boardDot: '#f8c3df',
    boardLane: '#2dd4bf',
    rail: '#db2777',
    ramp: '#34d399',
    flipper: '#f97316',
    sling: '#8b5cf6',
    bumpers: ['#f43f5e', '#2dd4bf', '#f59e0b', '#8b5cf6', '#38bdf8'],
    spinner: '#facc15',
    hole: '#0ea5e9',
  },
  {
    name: 'Electric Citrus',
    bg: '#132620',
    cabinet: '#84cc16',
    boardBase: '#f7fee7',
    boardDot: '#d9f99d',
    boardLane: '#fb923c',
    rail: '#059669',
    ramp: '#f97316',
    flipper: '#e11d48',
    sling: '#facc15',
    bumpers: ['#fb7185', '#facc15', '#10b981', '#8b5cf6', '#06b6d4'],
    spinner: '#ec4899',
    hole: '#f97316',
  },
  {
    name: 'Midnight Comic',
    bg: '#0c1021',
    cabinet: '#6366f1',
    boardBase: '#1e2547',
    boardDot: '#2b3463',
    boardLane: '#facc15',
    rail: '#06b6d4',
    ramp: '#f43f5e',
    flipper: '#facc15',
    sling: '#22d3ee',
    bumpers: ['#fbbf24', '#f43f5e', '#22d3ee', '#a855f7', '#4ade80'],
    spinner: '#f472b6',
    hole: '#fbbf24',
  },
  {
    name: 'Golden Jackpot',
    bg: '#1f1229',
    cabinet: '#f59e0b',
    boardBase: '#2d1942',
    boardDot: '#3e235c',
    boardLane: '#fbbf24',
    rail: '#eab308',
    ramp: '#ec4899',
    flipper: '#fbbf24',
    sling: '#38bdf8',
    bumpers: ['#fde047', '#fb7185', '#38bdf8', '#c084fc', '#34d399'],
    spinner: '#fde047',
    hole: '#ec4899',
  },
];

export const BALL_TYPES = {
  classic: {
    id: 'classic',
    name: 'Chrome Ball',
    tag: 'BALL',
    color: '#e2e8f0',
    accent: '#38bdf8',
    radius: 0.42,
    desc: 'Crisp arcade pinball with snappy bounces.',
  },
  bomb: {
    id: 'bomb',
    name: 'Bomb Ball',
    tag: 'CUSTOM BALL',
    color: '#ff4d4d',
    accent: '#facc15',
    radius: 0.44,
    desc: 'Every 3rd bumper hit explodes with a comic BOOM! hitting nearby bumpers.',
  },
  splitter: {
    id: 'splitter',
    name: 'Splitter Ball',
    tag: 'CUSTOM BALL',
    color: '#22d3ee',
    accent: '#f472b6',
    radius: 0.41,
    desc: 'Every 6 bumper hits bursts into an extra Multiball!',
  },
  lightning: {
    id: 'lightning',
    name: 'Lightning Ball',
    tag: 'CUSTOM BALL',
    color: '#fde047',
    accent: '#60a5fa',
    radius: 0.42,
    desc: 'Every bumper bounce arcs comic ZAP! bolts to 2 nearby bumpers.',
  },
  giant: {
    id: 'giant',
    name: 'Giant Heavy Ball',
    tag: 'CUSTOM BALL',
    color: '#f59e0b',
    accent: '#fef08a',
    radius: 0.54,
    desc: 'Huge heavy gold ball with extra punch, shake & 2x bumper score!',
  },
  magnet: {
    id: 'magnet',
    name: 'Magnet Save Ball',
    tag: 'CUSTOM BALL',
    color: '#c084fc',
    accent: '#34d399',
    radius: 0.42,
    desc: 'Curves gently toward bumpers & saves itself from a drain once per ball.',
  },
};

export const UPGRADE_POOL = [
  // Custom Balls (equip immediately!)
  { id: 'ball_bomb', kind: 'ball', ballId: 'bomb', name: 'Bomb Ball', tag: 'CUSTOM BALL', color: '#ef4444', desc: 'Every 3rd bumper hit triggers a comic BOOM! shockwave hitting nearby bumpers.' },
  { id: 'ball_splitter', kind: 'ball', ballId: 'splitter', name: 'Splitter Ball', tag: 'CUSTOM BALL', color: '#06b6d4', desc: 'Every 6 bumper hits splits out a bonus Multiball on the table!' },
  { id: 'ball_lightning', kind: 'ball', ballId: 'lightning', name: 'Lightning Ball', tag: 'CUSTOM BALL', color: '#eab308', desc: 'Every bumper hit zaps 2 nearby bumpers with comic ZAP! chain arcs.' },
  { id: 'ball_giant', kind: 'ball', ballId: 'giant', name: 'Giant Heavy Ball', tag: 'CUSTOM BALL', color: '#f97316', desc: 'Massive glossy gold ball — 2× bumper points & huge comic star bursts.' },
  { id: 'ball_magnet', kind: 'ball', ballId: 'magnet', name: 'Magnet Save Ball', tag: 'CUSTOM BALL', color: '#a855f7', desc: 'Curves toward bumpers & saves itself from draining once per ball!' },

  // Stackable Roguelike Modifiers
  { id: 'super_bumpers', kind: 'mod', name: 'Turbo Bumpers', tag: 'UPGRADE', color: '#ff3b5c', desc: '+60% bumper score & extra bouncy pop kick.' },
  { id: 'ramp_overdrive', kind: 'mod', name: 'Ramp Overdrive', tag: 'UPGRADE', color: '#fbbf24', desc: '3D Ramp shots grant +2× Combo Mult & double ramp score.' },
  { id: 'spinner_frenzy', kind: 'mod', name: 'Spinner Frenzy', tag: 'UPGRADE', color: '#fb923c', desc: 'Spinner ticks award 2× points & spin 40% longer.' },
  { id: 'shock_slings', kind: 'mod', name: 'Shock Slingshots', tag: 'UPGRADE', color: '#06b6d4', desc: 'Slingshots fire comic shockwaves & award +250 base points.' },
  { id: 'multiball_burst', kind: 'mod', name: 'Multiball Mayhem', tag: 'INSTANT', color: '#ec4899', desc: 'Immediately launch 2 extra balls onto the table!' },
  { id: 'wide_flippers', kind: 'mod', name: 'Wide Flippers', tag: 'UPGRADE', color: '#22c55e', desc: '+14% longer flippers for easier saves & ramp shots.' },
  { id: 'extra_ball', kind: 'mod', name: 'Extra Ball', tag: 'LIFE +1', color: '#38bdf8', desc: 'Gain +1 extra ball in your reserve.' },
  { id: 'lucky_kickout', kind: 'mod', name: 'Jackpot Hole', tag: 'UPGRADE', color: '#a855f7', desc: 'Kickout Hole always spawns Multiball + 2× mystery bonus.' },
  { id: 'combo_glue', kind: 'mod', name: 'Combo Magnet', tag: 'UPGRADE', color: '#f59e0b', desc: 'Combo timer lasts 60% longer & starts at ×2.' },
];

export function createPlayfieldTexture(palette) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1024;
  const g = c.getContext('2d');

  // Base pop-art fill
  g.fillStyle = palette.boardBase;
  g.fillRect(0, 0, c.width, c.height);

  // Comic Ben-Day halftone dot pattern
  g.fillStyle = palette.boardDot;
  const step = 18;
  for (let y = 9; y < c.height; y += step) {
    const off = ((y / step) & 1) * (step / 2);
    for (let x = off; x < c.width; x += step) {
      g.beginPath();
      g.arc(x, y, 3.2, 0, Math.PI * 2);
      g.fill();
    }
  }

  // Bold comic radial burst behind upper bumper cluster
  const bx = c.width * 0.455;
  const by = c.height * 0.34;
  g.save();
  g.translate(bx, by);
  g.fillStyle = palette.boardLane;
  g.globalAlpha = 0.22;
  for (let i = 0; i < 16; i++) {
    g.beginPath();
    g.moveTo(0, 0);
    const a0 = (i / 16) * Math.PI * 2;
    const a1 = a0 + Math.PI / 22;
    g.arc(0, 0, 210, a0, a1);
    g.closePath();
    g.fill();
  }
  g.restore();

  // Crisp comic directional lane chevrons (Ramp on left, Spinner on right)
  const drawChevron = (x, y, rot, col) => {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.beginPath();
    g.moveTo(0, -18);
    g.lineTo(18, 12);
    g.lineTo(0, 4);
    g.lineTo(-18, 12);
    g.closePath();
    g.fillStyle = col;
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = '#121118';
    g.stroke();
    g.restore();
  };

  // Left ramp lane arrows
  drawChevron(92, 560, -0.15, palette.ramp);
  drawChevron(84, 510, -0.15, palette.ramp);
  // Right spinner lane arrows
  drawChevron(382, 520, 0.08, palette.spinner);
  drawChevron(386, 470, 0.08, palette.spinner);

  // Center comic emblem circle
  g.save();
  g.translate(c.width * 0.455, c.height * 0.64);
  g.beginPath();
  g.arc(0, 0, 56, 0, Math.PI * 2);
  g.fillStyle = palette.boardBase;
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = '#121118';
  g.stroke();
  g.beginPath();
  g.arc(0, 0, 44, 0, Math.PI * 2);
  g.strokeStyle = palette.boardLane;
  g.lineWidth = 5;
  g.stroke();
  g.fillStyle = '#121118';
  g.font = '900 18px "Arial Black", Impact, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('CHANG', 0, -9);
  g.fillText('BALL!', 0, 11);
  g.restore();

  // Shooter lane stripes on far right
  g.fillStyle = 'rgba(18,17,24,0.12)';
  g.fillRect(466, 260, 46, 764);

  return c;
}
