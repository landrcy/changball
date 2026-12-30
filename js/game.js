import * as THREE from '../vendor/three.module.min.js';
import { SoundEngine } from './audio.js';
import { PALETTES, BALL_TYPES, UPGRADE_POOL, createPlayfieldTexture } from './palettes.js';
import { ComicFX } from './fx.js';

const BEST_KEY = 'changball-best-v1';

// Table constants (main playfield x: -6.6..5.4, center CX = -0.6; shooter lane x: 5.4..6.6)
const LEFT_X = -6.6;
const DIVIDER_X = 5.4;
const RIGHT_X = 6.6;
const ARCH_Z = -5.5;
const ARCH_R = 6.6;
const DRAIN_Z = 11.4;
const FLIP_Z = 8.9;
const LEFT_PIVOT = { x: -3.35, z: FLIP_Z };
const RIGHT_PIVOT = { x: 2.15, z: FLIP_Z };

// Elevated 3D ramp waypoints
const RAMP_PTS = [
  new THREE.Vector3(-4.85, 0.45, -0.3),
  new THREE.Vector3(-5.45, 1.55, -4.4),
  new THREE.Vector3(-4.1,  2.15, -8.5),
  new THREE.Vector3(-0.6,  2.25, -10.1),
  new THREE.Vector3(3.1,   1.95, -8.2),
  new THREE.Vector3(4.55,  1.25, -3.4),
  new THREE.Vector3(3.85,  0.45,  4.2),
];
const RAMP_CURVE = new THREE.CatmullRomCurve3(RAMP_PTS);

function makeToonGradient() {
  const data = new Uint8Array([145, 145, 145, 255, 215, 215, 215, 255, 255, 255, 255, 255]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

const TOON_GRAD = makeToonGradient();
const INK_MAT = new THREE.MeshBasicMaterial({ color: 0x121118, side: THREE.BackSide });

function toonMat(color) {
  return new THREE.MeshToonMaterial({ color, gradientMap: TOON_GRAD });
}

function addOutline(mesh, sx = 1.07, sy = 1.07, sz = 1.07) {
  const out = new THREE.Mesh(mesh.geometry, INK_MAT);
  out.scale.set(sx, sy, sz);
  mesh.add(out);
  return out;
}

function closestPointOnSegment(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const len2 = abx * abx + abz * abz;
  let t = len2 > 1e-6 ? ((px - ax) * abx + (pz - az) * abz) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return { x: ax + abx * t, z: az + abz * t, t };
}

export class ChangballGame {
  constructor(dom) {
    this.dom = dom;
    this.sfx = new SoundEngine();
    this.fx = new ComicFX(dom.fxCanvas);

    // Three.js renderer & scene
    this.renderer = new THREE.WebGLRenderer({ canvas: dom.glCanvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.5, 120);

    // Lighting — crisp daylight pop-art rig
    const amb = new THREE.AmbientLight(0xffffff, 0.72);
    this.scene.add(amb);
    const dir = new THREE.DirectionalLight(0xfffbeb, 1.05);
    dir.position.set(7, 26, 10);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    dir.shadow.camera.left = -12;
    dir.shadow.camera.right = 12;
    dir.shadow.camera.top = 15;
    dir.shadow.camera.bottom = -15;
    this.scene.add(dir);

    this.tableGroup = new THREE.Group();
    this.scene.add(this.tableGroup);

    // Game state
    this.state = 'title'; // 'title' | 'playing' | 'draft' | 'gameover'
    this.score = 0;
    this.best = Number(localStorage.getItem(BEST_KEY) || 0) || 0;
    this.level = 1;
    this.levelStartScore = 0;
    this.levelTarget = 3000;
    this.ballsLeft = 3;
    this.combo = 1;
    this.comboTimer = 0;
    this.ballSaveTimer = 0;
    this.shake = 0;
    this.activeBallType = 'classic';
    this.mods = {
      bumperMult: 1,
      bumperKick: 1,
      rampMult: 1,
      spinnerMult: 1,
      shockSlings: false,
      flipperScale: 1,
      luckyKickout: false,
      comboGlue: false,
    };
    this.ownedUpgrades = [];

    // Flipper & Plunger input state
    this.leftDown = false;
    this.rightDown = false;
    this.plungerHold = false;
    this.plungerCharge = 0;

    // Flipper kinematics
    this.flippers = {
      left:  { pivot: LEFT_PIVOT,  angle: 0.44,  angVel: 0, rest: 0.44,  active: -0.52, dir: 1 },
      right: { pivot: RIGHT_PIVOT, angle: Math.PI - 0.44, angVel: 0, rest: Math.PI - 0.44, active: Math.PI + 0.52, dir: -1 },
    };

    // Spinner & Kickout state
    this.spinner = { x: 3.9, z: -2.0, angle: 0, vel: 0, tickAccum: 0 };
    this.kickout = { x: 2.25, z: -7.25, r: 0.72, cooldown: 0 };

    // Static collision walls (segments)
    this.walls = [
      // Left & right guide funnels into flippers
      { ax: LEFT_X, az: 5.0, bx: LEFT_PIVOT.x, bz: FLIP_Z, rest: 0.55 },
      { ax: DIVIDER_X, az: 5.0, bx: RIGHT_PIVOT.x, bz: FLIP_Z, rest: 0.55 },
      // Slingshot backing walls (non-kicking sides)
      { ax: -5.3, az: 3.8, bx: -5.3, bz: 5.8, rest: 0.6 },
      { ax: -5.3, az: 5.8, bx: -3.7, bz: 6.4, rest: 0.6 },
      { ax: 4.1, az: 3.8, bx: 4.1, bz: 5.8, rest: 0.6 },
      { ax: 4.1, az: 5.8, bx: 2.5, bz: 6.4, rest: 0.6 },
      // Upper left ramp guide divider
      { ax: -3.9, az: -1.1, bx: -4.2, bz: -3.6, rest: 0.65 },
    ];

    // Active kicking slingshot faces
    this.slings = [
      { ax: -5.3, az: 3.8, bx: -3.7, bz: 6.4, nx: 0.85, nz: -0.52, flash: 0 },
      { ax: 4.1, az: 3.8, bx: 2.5, bz: 6.4, nx: -0.85, nz: -0.52, flash: 0 },
    ];

    // 5 Pop Bumpers
    this.bumpers = [
      { x: -2.2, z: -5.1, r: 0.92, pop: 0, pts: 150, mesh: null, capMat: null },
      { x:  1.0, z: -5.1, r: 0.92, pop: 0, pts: 150, mesh: null, capMat: null },
      { x: -0.6, z: -2.6, r: 0.95, pop: 0, pts: 200, mesh: null, capMat: null },
      { x: -3.5, z: -1.2, r: 0.78, pop: 0, pts: 180, mesh: null, capMat: null },
      { x:  2.3, z: -1.2, r: 0.78, pop: 0, pts: 180, mesh: null, capMat: null },
    ];

    this.balls = [];
    this.paletteMats = {};

    this._buildTable();
    this.applyPalette(0);
    this._bindEvents();
    this.resize();
    this._updateHUD();

    this._lastTime = performance.now();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _buildTable() {
    const pal = PALETTES[0];

    // 1. Cabinet Frame (chunky glossy outer box)
    const cabMat = toonMat(pal.cabinet);
    this.paletteMats.cabinet = cabMat;
    const cabGeo = new THREE.BoxGeometry(14.8, 1.8, 25.4);
    const cab = new THREE.Mesh(cabGeo, cabMat);
    cab.position.set(0, -0.95, -0.3);
    cab.receiveShadow = true;
    addOutline(cab, 1.02, 1.04, 1.015);
    this.tableGroup.add(cab);

    // 2. Halftone Playfield Floor
    const pfTex = new THREE.CanvasTexture(createPlayfieldTexture(pal));
    pfTex.colorSpace = THREE.SRGBColorSpace;
    this.boardMat = new THREE.MeshBasicMaterial({ map: pfTex });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(13.4, 24.2), this.boardMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0.01, -0.3);
    floor.receiveShadow = true;
    this.tableGroup.add(floor);

    // 3. Outer Rails + Top Semicircle Arch + Shooter Lane Divider
    const railMat = toonMat(pal.rail);
    this.paletteMats.rail = railMat;

    const addRailBox = (w, h, d, x, z, ry = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), railMat);
      m.position.set(x, h / 2, z);
      m.rotation.y = ry;
      m.castShadow = true;
      addOutline(m, 1.08, 1.08, 1.03);
      this.tableGroup.add(m);
      return m;
    };

    // Left outer wall, right outer wall, shooter divider
    addRailBox(0.45, 0.95, 17.5, LEFT_X - 0.22, 3.2);
    addRailBox(0.45, 0.95, 17.5, RIGHT_X + 0.22, 3.2);
    addRailBox(0.32, 0.85, 16.8, DIVIDER_X, 3.1);

    // Top semicircular arch tube
    const archPts = [];
    for (let i = 0; i <= 24; i++) {
      const a = Math.PI + (i / 24) * Math.PI;
      archPts.push(new THREE.Vector3(Math.cos(a) * (ARCH_R + 0.22), 0.48, ARCH_Z + Math.sin(a) * (ARCH_R + 0.22)));
    }
    const archGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(archPts), 32, 0.34, 8, false);
    const archMesh = new THREE.Mesh(archGeo, railMat);
    addOutline(archMesh, 1.04, 1.15, 1.04);
    this.tableGroup.add(archMesh);

    // Guide funnel rails into flippers
    const addSegmentRail = (ax, az, bx, bz, mat = railMat, r = 0.2) => {
      const len = Math.hypot(bx - ax, bz - az);
      const m = new THREE.Mesh(new THREE.BoxGeometry(r * 2, 0.72, len), mat);
      m.position.set((ax + bx) / 2, 0.36, (az + bz) / 2);
      m.rotation.y = Math.atan2(bx - ax, bz - az);
      addOutline(m, 1.14, 1.1, 1.03);
      this.tableGroup.add(m);
      return m;
    };
    addSegmentRail(LEFT_X, 5.0, LEFT_PIVOT.x, FLIP_Z);
    addSegmentRail(DIVIDER_X, 5.0, RIGHT_PIVOT.x, FLIP_Z);
    addSegmentRail(-3.9, -1.1, -4.2, -3.6);

    // 4. Angled Slingshot Triangles
    const slingMat = toonMat(pal.sling);
    this.paletteMats.sling = slingMat;
    this.slingMeshes = [];
    const buildSling = (pts) => {
      const shape = new THREE.Shape();
      shape.moveTo(pts[0][0], -pts[0][1]);
      shape.lineTo(pts[1][0], -pts[1][1]);
      shape.lineTo(pts[2][0], -pts[2][1]);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.78, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 2 });
      geo.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(geo, slingMat.clone());
      m.castShadow = true;
      addOutline(m, 1.04, 1.08, 1.04);
      this.tableGroup.add(m);
      this.slingMeshes.push(m);
    };
    buildSling([[-5.3, 3.8], [-5.3, 5.8], [-3.7, 6.4]]);
    buildSling([[4.1, 3.8], [4.1, 5.8], [2.5, 6.4]]);

    // 5. Five Chunky Pop Bumpers (mushroom cap + chrome base + star top)
    this.bumpers.forEach((b, idx) => {
      const grp = new THREE.Group();
      grp.position.set(b.x, 0, b.z);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(b.r * 0.62, b.r * 0.75, 0.52, 16), toonMat(0xf8fafc));
      base.position.y = 0.26;
      addOutline(base, 1.09, 1.06, 1.09);
      grp.add(base);

      const capMat = toonMat(pal.bumpers[idx % pal.bumpers.length]);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(b.r * 0.96, b.r * 1.05, 0.42, 18), capMat);
      cap.position.y = 0.68;
      cap.castShadow = true;
      addOutline(cap, 1.08, 1.12, 1.08);
      grp.add(cap);

      const crown = new THREE.Mesh(new THREE.CylinderGeometry(b.r * 0.46, b.r * 0.46, 0.14, 5), toonMat(0xffffff));
      crown.position.y = 0.92;
      addOutline(crown, 1.12, 1.15, 1.12);
      grp.add(crown);

      b.mesh = grp;
      b.capMat = capMat;
      this.tableGroup.add(grp);
    });

    // 6. 3D Elevated Ramp / Orbit Track
    const rampMat = toonMat(pal.ramp);
    this.paletteMats.ramp = rampMat;
    const rampTube = new THREE.Mesh(new THREE.TubeGeometry(RAMP_CURVE, 44, 0.46, 8, false), rampMat);
    rampTube.scale.set(1, 0.32, 1);
    rampTube.position.y = 0.1;
    rampTube.castShadow = true;
    addOutline(rampTube, 1.03, 1.22, 1.03);
    this.tableGroup.add(rampTube);

    // Ramp entrance posts
    const postGeo = new THREE.CylinderGeometry(0.16, 0.18, 1.2, 10);
    [-5.5, -4.1].forEach((px) => {
      const p = new THREE.Mesh(postGeo, rampMat);
      p.position.set(px, 0.6, -0.2);
      addOutline(p, 1.16, 1.05, 1.16);
      this.tableGroup.add(p);
    });

    // 7. Comic Spinner Gate (right orbit)
    const spinMat = toonMat(pal.spinner);
    this.paletteMats.spinner = spinMat;
    const spinFrame = new THREE.Group();
    spinFrame.position.set(this.spinner.x, 0, this.spinner.z);
    [-0.78, 0.78].forEach((dx) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.5, 10), toonMat(0xf8fafc));
      post.position.set(dx, 0.75, 0);
      addOutline(post, 1.2, 1.04, 1.2);
      spinFrame.add(post);
    });
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 8), toonMat(0x121118));
    rod.rotation.z = Math.PI / 2;
    rod.position.y = 1.25;
    spinFrame.add(rod);

    this.spinnerBlade = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.75, 0.1), spinMat);
    this.spinnerBlade.position.y = 1.25;
    addOutline(this.spinnerBlade, 1.05, 1.08, 1.5);
    spinFrame.add(this.spinnerBlade);
    this.tableGroup.add(spinFrame);

    // 8. Mystery Kickout Hole (upper-right)
    const holeMat = toonMat(pal.hole);
    this.paletteMats.hole = holeMat;
    const holeGrp = new THREE.Group();
    holeGrp.position.set(this.kickout.x, 0.05, this.kickout.z);
    const holeRim = new THREE.Mesh(new THREE.TorusGeometry(this.kickout.r, 0.16, 10, 20), holeMat);
    holeRim.rotation.x = Math.PI / 2;
    addOutline(holeRim, 1.08, 1.08, 1.15);
    holeGrp.add(holeRim);
    const holePit = new THREE.Mesh(new THREE.CylinderGeometry(this.kickout.r * 0.92, this.kickout.r * 0.92, 0.08, 18), new THREE.MeshBasicMaterial({ color: 0x0b0a10 }));
    holeGrp.add(holePit);
    this.holeRing = holeRim;
    this.tableGroup.add(holeGrp);

    // 9. Ball Save Indicator Light between flippers
    this.saveLightMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    this.saveLight = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.08, 16), this.saveLightMat);
    this.saveLight.position.set(-0.6, 0.05, 10.1);
    addOutline(this.saveLight, 1.16, 1.2, 1.16);
    this.tableGroup.add(this.saveLight);

    // 10. Two Chunky 3D Flippers
    const flipMat = toonMat(pal.flipper);
    this.paletteMats.flipper = flipMat;
    this.flipperMeshes = {};
    ['left', 'right'].forEach((side) => {
      const f = this.flippers[side];
      const pivotGrp = new THREE.Group();
      pivotGrp.position.set(f.pivot.x, 0.36, f.pivot.z);

      const body = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.62, 0.46), flipMat);
      body.position.x = 2.25 / 2;
      body.castShadow = true;
      addOutline(body, 1.05, 1.12, 1.16);
      pivotGrp.add(body);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.68, 12), toonMat(0xffffff));
      addOutline(cap, 1.14, 1.08, 1.14);
      pivotGrp.add(cap);

      this.flipperMeshes[side] = { group: pivotGrp, body };
      this.tableGroup.add(pivotGrp);
    });

    // 11. Pull-Back Plunger Rod in Shooter Lane
    this.plungerGroup = new THREE.Group();
    this.plungerGroup.position.set(6.0, 0.36, 10.7);
    const plungerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.35, 14), toonMat(0xef4444));
    plungerHead.rotation.x = Math.PI / 2;
    addOutline(plungerHead, 1.12, 1.12, 1.18);
    this.plungerGroup.add(plungerHead);
    const plungerRod = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.0, 10), toonMat(0xe2e8f0));
    plungerRod.rotation.x = Math.PI / 2;
    plungerRod.position.z = 1.1;
    addOutline(plungerRod, 1.2, 1.05, 1.2);
    this.plungerGroup.add(plungerRod);
    this.tableGroup.add(this.plungerGroup);
  }

  applyPalette(idx) {
    const pal = PALETTES[idx % PALETTES.length];
    this.scene.background = new THREE.Color(pal.bg);
    this.paletteMats.cabinet.color.set(pal.cabinet);
    this.paletteMats.rail.color.set(pal.rail);
    this.paletteMats.ramp.color.set(pal.ramp);
    this.paletteMats.flipper.color.set(pal.flipper);
    this.paletteMats.spinner.color.set(pal.spinner);
    this.paletteMats.hole.color.set(pal.hole);
    this.slingMeshes.forEach((m) => m.material.color.set(pal.sling));
    this.bumpers.forEach((b, i) => b.capMat.color.set(pal.bumpers[i % pal.bumpers.length]));

    const tex = new THREE.CanvasTexture(createPlayfieldTexture(pal));
    tex.colorSpace = THREE.SRGBColorSpace;
    if (this.boardMat.map) this.boardMat.map.dispose();
    this.boardMat.map = tex;
    this.boardMat.needsUpdate = true;
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.resize());

    // Keyboard controls
    window.addEventListener('keydown', (e) => {
      if (this.state !== 'playing') return;
      this.sfx.unlock();
      if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'KeyZ') {
        if (!this.leftDown) this.sfx.flipper();
        this.leftDown = true;
      }
      if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'Slash') {
        if (!this.rightDown) this.sfx.flipper();
        this.rightDown = true;
      }
      if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        this.plungerHold = true;
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'KeyZ') this.leftDown = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD' || e.code === 'Slash') this.rightDown = false;
      if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'KeyS') {
        if (this.plungerHold) this._releasePlunger();
      }
    });

    // Mobile & mouse touch halves for flippers
    const activeTouches = new Map();
    const syncTouches = () => {
      let l = false, r = false;
      for (const side of activeTouches.values()) {
        if (side === 'left') l = true;
        else r = true;
      }
      if (l && !this.leftDown) this.sfx.flipper();
      if (r && !this.rightDown) this.sfx.flipper();
      this.leftDown = l;
      this.rightDown = r;
    };

    const stage = this.dom.stage;
    stage.addEventListener('pointerdown', (e) => {
      if (this.state !== 'playing') return;
      if (e.target.closest('button')) return;
      this.sfx.unlock();
      const rect = stage.getBoundingClientRect();
      const side = (e.clientX - rect.left) < rect.width / 2 ? 'left' : 'right';
      activeTouches.set(e.pointerId, side);
      syncTouches();
    });
    const endTouch = (e) => {
      if (activeTouches.delete(e.pointerId)) syncTouches();
    };
    window.addEventListener('pointerup', endTouch);
    window.addEventListener('pointercancel', endTouch);

    // Launch button for mobile/mouse
    this.dom.launchBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.sfx.unlock();
      this.plungerHold = true;
    });
    const endLaunch = (e) => {
      e.stopPropagation();
      if (this.plungerHold) this._releasePlunger();
    };
    this.dom.launchBtn.addEventListener('pointerup', endLaunch);
    this.dom.launchBtn.addEventListener('pointerleave', endLaunch);
    this.dom.launchBtn.addEventListener('pointercancel', endLaunch);

    // Start, Restart, Mute
    this.dom.playBtn.addEventListener('click', () => {
      this.sfx.unlock();
      this.sfx.click();
      this.startRun();
    });
    this.dom.retryBtn.addEventListener('click', () => {
      this.sfx.unlock();
      this.sfx.click();
      this.startRun();
    });
    this.dom.muteBtn.addEventListener('click', () => {
      this.sfx.unlock();
      const m = this.sfx.toggleMute();
      this.dom.muteBtn.classList.toggle('is-muted', m);
    });
  }

  resize() {
    const w = this.dom.stage.clientWidth || window.innerWidth;
    const h = this.dom.stage.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;

    // Fit full 3D table (width 15.2, depth 25.8) inside viewport on both phone portrait and desktop
    const tableW = 15.6;
    const tableH = 26.2;
    const vFov = (this.camera.fov * Math.PI) / 180;
    const distH = (tableH / 2) / Math.tan(vFov / 2);
    const distW = (tableW / 2) / (Math.tan(vFov / 2) * this.camera.aspect);
    const dist = Math.max(distH, distW) * 1.03;

    this.camera.position.set(0, dist * 0.94, dist * 0.34);
    this.camera.lookAt(0, 0, -0.2);
    this.camera.updateProjectionMatrix();
    this.fx.resize();
  }

  worldToScreen(wx, wy, wz) {
    const v = new THREE.Vector3(wx, wy, wz).project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * this.fx.w,
      y: (-v.y * 0.5 + 0.5) * this.fx.h,
    };
  }

  startRun() {
    this._clearBalls();
    this.score = 0;
    this.level = 1;
    this.levelStartScore = 0;
    this.levelTarget = 3000;
    this.ballsLeft = 3;
    this.combo = 1;
    this.comboTimer = 0;
    this.ballSaveTimer = 0;
    this.activeBallType = 'classic';
    this.ownedUpgrades = [];
    this.mods = {
      bumperMult: 1,
      bumperKick: 1,
      rampMult: 1,
      spinnerMult: 1,
      shockSlings: false,
      flipperScale: 1,
      luckyKickout: false,
      comboGlue: false,
    };
    this._syncFlipperScale();
    this.applyPalette(0);

    this.state = 'playing';
    this.dom.titleOverlay.hidden = true;
    this.dom.draftOverlay.hidden = true;
    this.dom.overOverlay.hidden = true;

    this.spawnBallInLane();
    this._updateHUD();
  }

  _clearBalls() {
    for (const b of this.balls) this.tableGroup.remove(b.mesh);
    this.balls = [];
  }

  _createBallMesh(typeId) {
    const info = BALL_TYPES[typeId] || BALL_TYPES.classic;
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(info.radius, 18, 16), toonMat(info.color));
    mesh.castShadow = true;
    addOutline(mesh, 1.12, 1.12, 1.12);
    // Glossy comic specular dot
    const glint = new THREE.Mesh(new THREE.SphereGeometry(info.radius * 0.28, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    glint.position.set(-info.radius * 0.35, info.radius * 0.55, -info.radius * 0.25);
    mesh.add(glint);
    return mesh;
  }

  spawnBallInLane() {
    const info = BALL_TYPES[this.activeBallType] || BALL_TYPES.classic;
    const mesh = this._createBallMesh(this.activeBallType);
    this.tableGroup.add(mesh);
    this.balls.push({
      x: 6.0, y: info.radius, z: 9.7,
      vx: 0, vz: 0,
      r: info.radius,
      type: this.activeBallType,
      inLane: true,
      onRamp: false, rampT: 0,
      held: false, holdTimer: 0,
      bumperHits: 0,
      magnetSaved: false,
      mesh,
    });
    this._updateLaunchBtn();
  }

  spawnBonusBall(x, z, vx, vz) {
    if (this.balls.length >= 6) return;
    const info = BALL_TYPES[this.activeBallType] || BALL_TYPES.classic;
    const mesh = this._createBallMesh(this.activeBallType);
    this.tableGroup.add(mesh);
    this.balls.push({
      x, y: info.radius, z,
      vx, vz,
      r: info.radius,
      type: this.activeBallType,
      inLane: false,
      onRamp: false, rampT: 0,
      held: false, holdTimer: 0,
      bumperHits: 0,
      magnetSaved: false,
      mesh,
    });
  }

  _releasePlunger() {
    this.plungerHold = false;
    const power = Math.max(0.45, this.plungerCharge);
    this.plungerCharge = 0;
    let launched = false;
    for (const b of this.balls) {
      if (b.inLane && b.z > 7.5) {
        b.vz = -(34 + power * 11 + Math.random() * 2.0);
        b.vx = (Math.random() - 0.5) * 0.4;
        launched = true;
      }
    }
    if (launched) {
      this.sfx.plungerLaunch(power);
      this.ballSaveTimer = 8.0;
      const sc = this.worldToScreen(6.0, 0.5, 9.6);
      this.fx.burstStars(sc.x, sc.y, 8, ['#facc15', '#ef4444', '#ffffff'], 0.8);
      this._updateLaunchBtn();
    }
  }

  _updateLaunchBtn() {
    const waiting = this.state === 'playing' && this.balls.some((b) => b.inLane && b.z > 7.5 && Math.abs(b.vz) < 2);
    this.dom.launchBtn.hidden = !waiting;
  }

  _addScore(basePts, wx, wz, label = null, color = '#facc15', scale = 1) {
    const mult = this.combo;
    const gained = Math.round(basePts * mult);
    this.score += gained;
    if (this.score > this.best) {
      this.best = this.score;
      try { localStorage.setItem(BEST_KEY, String(this.best)); } catch (_) {}
    }
    this.combo = Math.min(20, this.combo + 1);
    this.comboTimer = this.mods.comboGlue ? 5.0 : 3.2;

    const sc = this.worldToScreen(wx, 0.8, wz);
    this.fx.callout(sc.x, sc.y, label || `+${gained}`, color, scale);

    this._updateHUD();
    if (this.score >= this.levelTarget && this.state === 'playing') {
      this._triggerLevelUp();
    }
  }

  _triggerLevelUp() {
    this.state = 'draft';
    this.leftDown = false;
    this.rightDown = false;
    this.plungerHold = false;
    this.sfx.levelUp();

    const sc = this.worldToScreen(-0.6, 1.0, 0);
    this.fx.burstStars(sc.x, sc.y, 26, ['#facc15', '#ff4d6d', '#38bdf8', '#22c55e', '#ffffff'], 1.4);
    this.fx.callout(sc.x, sc.y, `LEVEL ${this.level + 1}!`, '#fde047', 1.45);

    // Pick 3 distinct upgrade cards (always include at least 1 Custom Ball if available)
    const ballsPool = UPGRADE_POOL.filter((u) => u.kind === 'ball' && u.ballId !== this.activeBallType);
    const modsPool = UPGRADE_POOL.filter((u) => u.kind === 'mod');
    const picks = [];
    if (ballsPool.length) {
      picks.push(ballsPool[Math.floor(Math.random() * ballsPool.length)]);
    }
    const rest = [...ballsPool, ...modsPool].filter((u) => !picks.includes(u));
    while (picks.length < 3 && rest.length) {
      const idx = Math.floor(Math.random() * rest.length);
      picks.push(rest.splice(idx, 1)[0]);
    }

    this.dom.draftTitle.textContent = `LEVEL ${this.level} CLEAR!`;
    this.dom.draftCards.innerHTML = '';
    for (const card of picks) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'draft-card';
      btn.style.setProperty('--c-accent', card.color);
      btn.innerHTML = `
        <span class="draft-tag">${card.tag}</span>
        <span class="draft-name">${card.name}</span>
        <span class="draft-desc">${card.desc}</span>
      `;
      btn.addEventListener('click', () => {
        this.sfx.click();
        this._applyUpgrade(card);
      });
      this.dom.draftCards.appendChild(btn);
    }
    this.dom.draftOverlay.hidden = false;
  }

  _applyUpgrade(card) {
    this.ownedUpgrades.push(card.id);
    if (card.kind === 'ball') {
      this.activeBallType = card.ballId;
      // Upgrade all active balls on the table right now!
      const info = BALL_TYPES[this.activeBallType];
      for (const b of this.balls) {
        b.type = this.activeBallType;
        b.r = info.radius;
        b.magnetSaved = false;
        this.tableGroup.remove(b.mesh);
        b.mesh = this._createBallMesh(this.activeBallType);
        b.mesh.position.set(b.x, b.y, b.z);
        this.tableGroup.add(b.mesh);
      }
    } else if (card.id === 'super_bumpers') {
      this.mods.bumperMult *= 1.6;
      this.mods.bumperKick = Math.min(1.45, this.mods.bumperKick * 1.12);
    } else if (card.id === 'ramp_overdrive') {
      this.mods.rampMult *= 2;
    } else if (card.id === 'spinner_frenzy') {
      this.mods.spinnerMult *= 2;
    } else if (card.id === 'shock_slings') {
      this.mods.shockSlings = true;
    } else if (card.id === 'multiball_burst') {
      this.spawnBonusBall(-2.0, -0.5, 4.5, -10);
      this.spawnBonusBall(1.0, -0.5, -4.5, -10);
    } else if (card.id === 'wide_flippers') {
      this.mods.flipperScale = Math.min(1.32, this.mods.flipperScale * 1.14);
      this._syncFlipperScale();
    } else if (card.id === 'extra_ball') {
      this.ballsLeft++;
    } else if (card.id === 'lucky_kickout') {
      this.mods.luckyKickout = true;
    } else if (card.id === 'combo_glue') {
      this.mods.comboGlue = true;
      this.combo = Math.max(2, this.combo);
    }

    // Advance level & shift to next vibrant Pop-Art color palette!
    this.level++;
    this.levelStartScore = this.score;
    const step = Math.round(3200 * Math.pow(1.48, this.level - 1));
    this.levelTarget = this.score + step;
    this.applyPalette(this.level - 1);

    this.dom.draftOverlay.hidden = true;
    this.state = 'playing';
    this._updateHUD();
  }

  _syncFlipperScale() {
    const s = this.mods.flipperScale;
    ['left', 'right'].forEach((side) => {
      this.flipperMeshes[side].body.scale.x = s;
      this.flipperMeshes[side].body.position.x = (2.25 * s) / 2;
    });
  }

  _updateHUD() {
    this.dom.scoreVal.textContent = this.score.toLocaleString();
    this.dom.bestVal.textContent = `BEST ${this.best.toLocaleString()}`;
    this.dom.lvlVal.textContent = `LVL ${this.level}`;
    const pct = Math.max(0, Math.min(100, ((this.score - this.levelStartScore) / Math.max(1, this.levelTarget - this.levelStartScore)) * 100));
    this.dom.lvlBar.style.width = `${pct}%`;
    this.dom.comboVal.textContent = `×${this.combo}`;
    this.dom.comboVal.classList.toggle('is-hot', this.combo >= 4);
    this.dom.ballsVal.textContent = '●'.repeat(Math.max(0, Math.min(6, this.ballsLeft)));
    const bInfo = BALL_TYPES[this.activeBallType] || BALL_TYPES.classic;
    this.dom.ballPill.textContent = bInfo.name;
    this.dom.ballPill.style.borderColor = bInfo.color;
  }

  _stepPhysics(dt) {
    const SUBS = 4;
    const h = dt / SUBS;

    // Plunger charging
    if (this.plungerHold) {
      this.plungerCharge = Math.min(1, this.plungerCharge + dt * 1.45);
    }
    this.plungerGroup.position.z = 10.7 + this.plungerCharge * 1.1;

    // Combo & Ball Save decay
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = this.mods.comboGlue ? 2 : 1;
        this._updateHUD();
      }
    }
    if (this.ballSaveTimer > 0) {
      this.ballSaveTimer = Math.max(0, this.ballSaveTimer - dt);
      const blink = this.ballSaveTimer < 2.2 ? (Math.sin(performance.now() * 0.025) > 0) : true;
      this.saveLightMat.color.setHex(blink ? 0x22c55e : 0x166534);
    } else {
      this.saveLightMat.color.setHex(0x272a36);
    }

    if (this.kickout.cooldown > 0) this.kickout.cooldown -= dt;

    // Spinner rotation & ticks
    if (Math.abs(this.spinner.vel) > 0.2) {
      const dAng = this.spinner.vel * dt;
      this.spinner.angle += dAng;
      this.spinner.tickAccum += Math.abs(dAng);
      const drag = this.mods.spinnerMult > 1 ? 0.42 : 0.6;
      this.spinner.vel *= Math.pow(drag, dt);
      while (this.spinner.tickAccum >= Math.PI) {
        this.spinner.tickAccum -= Math.PI;
        this.sfx.spinner(Math.abs(this.spinner.vel));
        const pts = Math.round(75 * this.mods.spinnerMult);
        this._addScore(pts, this.spinner.x, this.spinner.z, `+${pts}`, '#fb923c', 0.78);
        const sc = this.worldToScreen(this.spinner.x, 1.0, this.spinner.z);
        this.fx.burstStars(sc.x, sc.y, 3, ['#fb923c', '#facc15', '#ffffff'], 0.6);
      }
    } else {
      this.spinner.vel = 0;
      this.spinner.angle *= Math.pow(0.05, dt);
    }
    this.spinnerBlade.rotation.x = this.spinner.angle;
    this.holeRing.rotation.z += dt * 1.6;

    // Update bumper pop spring & slingshot flash
    for (const b of this.bumpers) {
      if (b.pop > 0) {
        b.pop = Math.max(0, b.pop - dt * 5.5);
        const s = 1 + Math.sin(b.pop * Math.PI) * 0.26;
        b.mesh.scale.set(s, 1 + Math.sin(b.pop * Math.PI) * 0.35, s);
      } else {
        b.mesh.scale.set(1, 1, 1);
      }
    }

    const flipLen = 2.25 * this.mods.flipperScale;
    const flipSpeed = 24;

    for (let sub = 0; sub < SUBS; sub++) {
      // Update flipper angles smoothly
      for (const side of ['left', 'right']) {
        const f = this.flippers[side];
        const target = (side === 'left' ? this.leftDown : this.rightDown) ? f.active : f.rest;
        const diff = target - f.angle;
        const maxStep = flipSpeed * h;
        const step = Math.max(-maxStep, Math.min(maxStep, diff));
        f.angVel = step / h;
        f.angle += step;
      }

      for (let bi = this.balls.length - 1; bi >= 0; bi--) {
        const b = this.balls[bi];

        // 1. Kickout hole hold
        if (b.held) {
          b.holdTimer -= h;
          b.x = this.kickout.x;
          b.z = this.kickout.z;
          b.y = 0.25;
          if (b.holdTimer <= 0) {
            b.held = false;
            b.y = b.r;
            b.vx = -9.5 - Math.random() * 2.5;
            b.vz = 5.5 + Math.random() * 2.0;
            this.kickout.cooldown = 1.2;
            this.sfx.kickoutFire();
            this.shake = Math.max(this.shake, 0.35);
            const sc = this.worldToScreen(this.kickout.x, 0.8, this.kickout.z);
            this.fx.shockRing(sc.x, sc.y, '#a855f7', 75);
            this.fx.burstStars(sc.x, sc.y, 16, ['#a855f7', '#facc15', '#38bdf8', '#ffffff'], 1.2);
            if (this.mods.luckyKickout || Math.random() < 0.55) {
              this.spawnBonusBall(this.kickout.x - 0.8, this.kickout.z + 0.5, -7.5, 7.0);
              this._addScore(this.mods.luckyKickout ? 1000 : 600, this.kickout.x, this.kickout.z, 'MULTIBALL!', '#ec4899', 1.35);
            } else {
              this._addScore(1200, this.kickout.x, this.kickout.z, 'JACKPOT!', '#fde047', 1.35);
            }
          }
          continue;
        }

        // 2. Elevated 3D Ramp spline ride
        if (b.onRamp) {
          b.rampT += h * 0.92;
          const pt = RAMP_CURVE.getPoint(Math.min(1, b.rampT));
          b.x = pt.x; b.y = pt.y; b.z = pt.z;
          if (sub === 0 && Math.random() < 0.75) {
            const sc = this.worldToScreen(b.x, b.y, b.z);
            this.fx.sparkTrail(sc.x, sc.y, '#fde047');
          }
          if (b.rampT >= 1) {
            b.onRamp = false;
            b.y = b.r;
            b.vx = -2.2;
            b.vz = 8.5;
          }
          continue;
        }

        // Gravity & mild drag
        b.vz += 21.0 * h;
        b.vx *= Math.pow(0.992, h * 60);
        b.vz *= Math.pow(0.992, h * 60);

        // Magnet ball subtle homing toward nearest bumper in upper playfield
        if (b.type === 'magnet' && !b.inLane && b.z < 2.0) {
          let bestB = null, bestD2 = 18;
          for (const bmp of this.bumpers) {
            const dx = bmp.x - b.x, dz = bmp.z - b.z;
            const d2 = dx * dx + dz * dz;
            if (d2 < bestD2 && d2 > 1.2) { bestD2 = d2; bestB = bmp; }
          }
          if (bestB) {
            const d = Math.sqrt(bestD2);
            b.vx += ((bestB.x - b.x) / d) * 11 * h;
            b.vz += ((bestB.z - b.z) / d) * 11 * h;
          }
        }

        // Clamp max speed
        const spd = Math.hypot(b.vx, b.vz);
        if (spd > 46) {
          b.vx = (b.vx / spd) * 46;
          b.vz = (b.vz / spd) * 46;
        }

        b.x += b.vx * h;
        b.z += b.vz * h;
        b.y = b.r;

        // Leave shooter lane only once ball curves cleanly left of the divider!
        if (b.inLane && b.x < DIVIDER_X - 0.35) b.inLane = false;

        // Outer side walls
        if (b.x - b.r < LEFT_X) { b.x = LEFT_X + b.r; b.vx = Math.abs(b.vx) * 0.78; }
        if (b.x + b.r > RIGHT_X) { b.x = RIGHT_X - b.r; b.vx = -Math.abs(b.vx) * 0.78; }

        // Shooter divider wall (z > ARCH_Z)
        if (b.z > ARCH_Z + 0.2) {
          if (b.inLane) {
            if (b.x - b.r < DIVIDER_X + 0.16) { b.x = DIVIDER_X + 0.16 + b.r; b.vx = Math.abs(b.vx) * 0.5; }
            if (b.z > 9.8) { b.z = 9.8; b.vz = Math.min(0, b.vz * -0.2); }
          } else {
            if (b.x + b.r > DIVIDER_X - 0.16) { b.x = DIVIDER_X - 0.16 - b.r; b.vx = -Math.abs(b.vx) * 0.78; }
          }
        }

        // Top semicircular arch (z < ARCH_Z) — smooth tangential guide!
        if (b.z < ARCH_Z) {
          const dx = b.x;
          const dz = b.z - ARCH_Z;
          const dist = Math.hypot(dx, dz);
          const maxDist = ARCH_R - b.r;
          if (dist > maxDist && dist > 1e-4) {
            const nx = dx / dist;
            const nz = dz / dist;
            b.x = nx * maxDist;
            b.z = ARCH_Z + nz * maxDist;
            const vn = b.vx * nx + b.vz * nz;
            if (vn > 0) {
              // Slide smoothly along the curved arch (small normal bounce, keep tangential momentum!)
              const rest = b.inLane ? 0.15 : 0.62;
              b.vx -= (1 + rest) * vn * nx;
              b.vz -= (1 + rest) * vn * nz;
            }
          }
          // One-way gate preventing playfield ball from falling back into shooter lane
          if (!b.inLane && b.x > DIVIDER_X - 0.25 && b.z > ARCH_Z - 1.5 && b.vx > 0) {
            b.x = DIVIDER_X - 0.25;
            b.vx = -Math.abs(b.vx) * 0.72;
          }
        }

        // Static wall segments
        for (const w of this.walls) {
          const cp = closestPointOnSegment(b.x, b.z, w.ax, w.az, w.bx, w.bz);
          const dx = b.x - cp.x, dz = b.z - cp.z;
          const d = Math.hypot(dx, dz);
          const minD = b.r + 0.18;
          if (d < minD && d > 1e-5) {
            const nx = dx / d, nz = dz / d;
            b.x = cp.x + nx * minD;
            b.z = cp.z + nz * minD;
            const vn = b.vx * nx + b.vz * nz;
            if (vn < 0) {
              b.vx -= (1 + w.rest) * vn * nx;
              b.vz -= (1 + w.rest) * vn * nz;
            }
          }
        }

        // Slingshot kicking faces
        for (let si = 0; si < this.slings.length; si++) {
          const sl = this.slings[si];
          const cp = closestPointOnSegment(b.x, b.z, sl.ax, sl.az, sl.bx, sl.bz);
          const dx = b.x - cp.x, dz = b.z - cp.z;
          const d = Math.hypot(dx, dz);
          const minD = b.r + 0.2;
          if (d < minD && d > 1e-5) {
            const nx = dx / d, nz = dz / d;
            b.x = cp.x + nx * minD;
            b.z = cp.z + nz * minD;
            const kick = 15.5;
            b.vx = sl.nx * kick;
            b.vz = sl.nz * kick;
            this.sfx.slingshot();
            this.shake = Math.max(this.shake, 0.2);
            const sc = this.worldToScreen(cp.x, 0.6, cp.z);
            this.fx.burstStars(sc.x, sc.y, 8, ['#06b6d4', '#facc15', '#ffffff'], 0.9);
            if (this.mods.shockSlings) this.fx.shockRing(sc.x, sc.y, '#06b6d4', 56);
            this._addScore(this.mods.shockSlings ? 300 : 80, cp.x, cp.z, 'POW!', '#38bdf8', 0.95);
          }
        }

        // 5 Pop Bumpers
        for (let idx = 0; idx < this.bumpers.length; idx++) {
          const bmp = this.bumpers[idx];
          const dx = b.x - bmp.x, dz = b.z - bmp.z;
          const d = Math.hypot(dx, dz);
          const minD = b.r + bmp.r;
          if (d < minD && d > 1e-5) {
            const nx = dx / d, nz = dz / d;
            b.x = bmp.x + nx * minD;
            b.z = bmp.z + nz * minD;
            const kick = (14.8 + (b.type === 'giant' ? 2.5 : 0)) * this.mods.bumperKick;
            b.vx = nx * kick;
            b.vz = nz * kick;
            this._hitBumper(bmp, b);
          }
        }

        // 3D Elevated Ramp entrance sensor
        if (!b.inLane && b.vz < -5.5 && Math.hypot(b.x - (-4.85), b.z - (-0.3)) < 1.05) {
          b.onRamp = true;
          b.rampT = 0.03;
          this.sfx.ramp();
          this.combo = Math.min(20, this.combo + (this.mods.rampMult > 1 ? 3 : 2));
          const pts = Math.round(900 * this.mods.rampMult);
          this._addScore(pts, -4.85, -0.3, `RAMP! +${pts}`, '#fde047', 1.35);
          const sc = this.worldToScreen(-4.85, 0.8, -0.3);
          this.fx.burstStars(sc.x, sc.y, 14, ['#fde047', '#ff4d6d', '#38bdf8', '#ffffff'], 1.2);
          continue;
        }

        // Spinner Gate sensor
        if (!b.inLane && Math.abs(b.z - this.spinner.z) < 0.55 && Math.abs(b.x - this.spinner.x) < 0.85 && Math.abs(b.vz) > 4.5) {
          this.spinner.vel = Math.max(Math.abs(this.spinner.vel), Math.abs(b.vz) * 1.9) * Math.sign(-b.vz || 1);
        }

        // Mystery Kickout Hole sensor
        if (!b.inLane && this.kickout.cooldown <= 0 && Math.hypot(b.x - this.kickout.x, b.z - this.kickout.z) < this.kickout.r) {
          b.held = true;
          b.holdTimer = 0.45;
          b.vx = 0; b.vz = 0;
          this.sfx.kickoutCatch();
          const sc = this.worldToScreen(this.kickout.x, 0.5, this.kickout.z);
          this.fx.shockRing(sc.x, sc.y, '#a855f7', 42);
          continue;
        }

        // 2 Flippers collision
        for (const side of ['left', 'right']) {
          const f = this.flippers[side];
          const ax = f.pivot.x, az = f.pivot.z;
          const bx = ax + Math.cos(f.angle) * flipLen;
          const bz = az + Math.sin(f.angle) * flipLen;
          const cp = closestPointOnSegment(b.x, b.z, ax, az, bx, bz);
          const dx = b.x - cp.x, dz = b.z - cp.z;
          const d = Math.hypot(dx, dz);
          const minD = b.r + 0.25;
          if (d < minD && d > 1e-5) {
            const nx = dx / d, nz = dz / d;
            b.x = cp.x + nx * minD;
            b.z = cp.z + nz * minD;

            // Lever arm surface velocity from rotating flipper
            const rx = cp.x - ax, rz = cp.z - az;
            const svx = -f.angVel * rz;
            const svz =  f.angVel * rx;
            const rvx = b.vx - svx;
            const rvz = b.vz - svz;
            const vn = rvx * nx + rvz * nz;
            if (vn < 0) {
              const e = Math.abs(f.angVel) > 1 ? 0.65 : 0.42;
              b.vx -= (1 + e) * vn * nx;
              b.vz -= (1 + e) * vn * nz;
              if (Math.abs(f.angVel) > 2) {
                b.vx += svx * 0.52;
                b.vz += svz * 0.52;
                const sc = this.worldToScreen(cp.x, 0.5, cp.z);
                this.fx.burstStars(sc.x, sc.y, 4, ['#ffffff', '#facc15'], 0.65);
              }
            }
          }
        }

        // Magnet Save Ball drain rescue (once per ball!)
        if (b.type === 'magnet' && !b.magnetSaved && b.z > 10.2 && !b.inLane) {
          b.magnetSaved = true;
          b.vz = -20;
          b.vx = (-0.6 - b.x) * 1.4;
          this.sfx.ballSave();
          const sc = this.worldToScreen(b.x, 0.6, b.z);
          this.fx.shockRing(sc.x, sc.y, '#c084fc', 64);
          this.fx.callout(sc.x, sc.y, 'YOINK!', '#c084fc', 1.25);
        }

        // Drain check
        if (b.z > DRAIN_Z) {
          this.tableGroup.remove(b.mesh);
          this.balls.splice(bi, 1);
          if (this.balls.length === 0) {
            if (this.ballSaveTimer > 0) {
              this.sfx.ballSave();
              const sc = this.worldToScreen(-0.6, 0.6, 9.5);
              this.fx.burstStars(sc.x, sc.y, 14, ['#22c55e', '#fde047', '#ffffff'], 1.1);
              this.fx.callout(sc.x, sc.y, 'BALL SAVED!', '#4ade80', 1.3);
              this.spawnBallInLane();
              this.balls[0].vz = -39;
            } else {
              this.sfx.drain();
              this.ballsLeft--;
              this.combo = this.mods.comboGlue ? 2 : 1;
              this.comboTimer = 0;
              if (this.ballsLeft > 0) {
                this.spawnBallInLane();
              } else {
                this.state = 'gameover';
                this.dom.overScore.textContent = this.score.toLocaleString();
                this.dom.overBest.textContent = `BEST ${this.best.toLocaleString()} · LVL ${this.level}`;
                this.dom.overOverlay.hidden = false;
              }
              this._updateHUD();
            }
          }
        }
      }
    }

    // Sync 3D visuals
    for (const side of ['left', 'right']) {
      this.flipperMeshes[side].group.rotation.y = -this.flippers[side].angle;
    }
    for (const b of this.balls) {
      b.mesh.position.set(b.x, b.y, b.z);
      if (!b.inLane && Math.hypot(b.vx, b.vz) > 15 && Math.random() < 0.35) {
        const sc = this.worldToScreen(b.x, b.y, b.z);
        this.fx.sparkTrail(sc.x, sc.y, BALL_TYPES[b.type].accent);
      }
    }
    this._updateLaunchBtn();
  }

  _hitBumper(bmp, ball) {
    bmp.pop = 1;
    ball.bumperHits++;
    this.sfx.bumper(this.combo);
    this.shake = Math.max(this.shake, ball.type === 'giant' ? 0.34 : 0.16);

    const giantMult = ball.type === 'giant' ? 2 : 1;
    const pts = Math.round(bmp.pts * this.mods.bumperMult * giantMult);
    const words = ['BAM!', 'POW!', 'POP!', 'ZING!'];
    const word = this.combo >= 6 ? words[this.combo % words.length] : `+${pts * this.combo}`;

    const sc = this.worldToScreen(bmp.x, 0.9, bmp.z);
    this.fx.shockRing(sc.x, sc.y, '#facc15', ball.type === 'giant' ? 76 : 52);
    this.fx.burstStars(sc.x, sc.y, ball.type === 'giant' ? 14 : 9, ['#facc15', '#ff4d6d', '#38bdf8', '#ffffff'], ball.type === 'giant' ? 1.25 : 0.95);
    this._addScore(pts, bmp.x, bmp.z, word, '#fde047', ball.type === 'giant' ? 1.2 : 1.0);

    // Custom Ball Special Powers!
    if (ball.type === 'bomb' && ball.bumperHits % 3 === 0) {
      this.sfx.bomb();
      this.shake = Math.max(this.shake, 0.52);
      this.fx.shockRing(sc.x, sc.y, '#ef4444', 120);
      this.fx.burstStars(sc.x, sc.y, 18, ['#ef4444', '#facc15', '#fb923c', '#ffffff'], 1.45);
      this.fx.callout(sc.x, sc.y - 24, 'BOOM!', '#ff4d4d', 1.45);
      for (const other of this.bumpers) {
        if (other !== bmp && Math.hypot(other.x - bmp.x, other.z - bmp.z) < 4.8) {
          other.pop = 1;
          this._addScore(Math.round(other.pts * this.mods.bumperMult), other.x, other.z, 'BLAST!', '#fb923c', 0.95);
        }
      }
    } else if (ball.type === 'lightning') {
      this.sfx.zap();
      const sorted = this.bumpers
        .filter((o) => o !== bmp)
        .sort((a, c) => Math.hypot(a.x - bmp.x, a.z - bmp.z) - Math.hypot(c.x - bmp.x, c.z - bmp.z))
        .slice(0, 2);
      for (const target of sorted) {
        target.pop = 0.85;
        const ts = this.worldToScreen(target.x, 0.9, target.z);
        this.fx.lightning(sc.x, sc.y, ts.x, ts.y, '#fde047');
        this._addScore(Math.round(target.pts * 0.75 * this.mods.bumperMult), target.x, target.z, 'ZAP!', '#fde047', 0.95);
      }
    } else if (ball.type === 'splitter' && ball.bumperHits % 6 === 0) {
      this.sfx.split();
      this.spawnBonusBall(ball.x, ball.z, -ball.vx * 0.85 + 3, ball.vz * 0.85);
      this.fx.callout(sc.x, sc.y - 22, 'SPLIT!', '#22d3ee', 1.3);
    }
  }

  _loop(now) {
    const dt = Math.min(0.033, Math.max(0.004, (now - this._lastTime) / 1000));
    this._lastTime = now;

    if (this.state === 'playing') {
      this._stepPhysics(dt);
    } else {
      // Gentle idle animation on title / draft
      this.holeRing.rotation.z += dt * 1.2;
    }

    // Camera micro screen-shake
    if (this.shake > 0.005) {
      this.tableGroup.position.x = (Math.random() - 0.5) * this.shake;
      this.tableGroup.position.z = (Math.random() - 0.5) * this.shake;
      this.shake *= Math.pow(0.002, dt);
    } else {
      this.tableGroup.position.set(0, 0, 0);
      this.shake = 0;
    }

    this.renderer.render(this.scene, this.camera);
    this.fx.stepAndDraw(dt);
    requestAnimationFrame(this._loop);
  }
}
