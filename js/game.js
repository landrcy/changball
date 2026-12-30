import * as THREE from '../vendor/three.module.min.js';
import { SoundEngine } from './audio.js';
import { PALETTES, BALL_TYPES, UPGRADE_POOL, createPlayfieldTexture, createBumperCapTexture } from './palettes.js';
import { ComicFX } from './fx.js';

const BEST_KEY = 'changball-best-v1';

// Table geometry (main playfield x: -6.6..5.4, center CX = -0.6; shooter lane x: 5.4..6.6)
const LEFT_X = -6.6;
const DIVIDER_X = 5.4;
const RIGHT_X = 6.6;
const ARCH_Z = -5.5;
const ARCH_R = 6.6;
const DRAIN_Z = 11.4;
const FLIP_Z = 8.95;
const LEFT_PIVOT = { x: -3.35, z: FLIP_Z };
const RIGHT_PIVOT = { x: 2.15, z: FLIP_Z };

// Sleek 3D Elevated Ramp curve — terminates cleanly at z = 2.5 (zero overlap with slingshots!)
const RAMP_PTS = [
  new THREE.Vector3(-4.85, 0.45, -0.3),
  new THREE.Vector3(-5.45, 1.55, -4.4),
  new THREE.Vector3(-4.1,  2.15, -8.5),
  new THREE.Vector3(-0.6,  2.25, -10.1),
  new THREE.Vector3(3.15,  1.95, -8.2),
  new THREE.Vector3(4.55,  1.35, -3.5),
  new THREE.Vector3(4.45,  0.48,  2.5),
];
const RAMP_CURVE = new THREE.CatmullRomCurve3(RAMP_PTS);

// Bright 3-step comic cel-shading gradient
function makeToonGradient() {
  const data = new Uint8Array([
    190, 190, 190, 255,
    235, 235, 235, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

const TOON_GRAD = makeToonGradient();

// Shared time uniform for 8-FPS Spider-Verse Comic Line Boiling!
const BOIL_TIME = { value: 0 };

function createBoilingOutlineMat(thickness = 0.065, boilAmp = 0.018) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uTime: BOIL_TIME,
      uThickness: { value: thickness },
      uBoil: { value: boilAmp },
      uColor: { value: new THREE.Color(0x121118) },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uThickness;
      uniform float uBoil;
      void main() {
        float stepT = floor(uTime * 8.0);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w1 = sin(wp.x * 5.7 + wp.z * 4.3 + stepT * 7.1);
        float w2 = cos(wp.y * 6.3 - wp.x * 3.9 + stepT * 11.3);
        float thick = max(0.015, uThickness + (w1 * 0.6 + w2 * 0.4) * uBoil);
        vec3 displaced = position + normalize(normal) * thick;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }
    `,
  });
}

const INK_STD = createBoilingOutlineMat(0.068, 0.02);
const INK_THIN = createBoilingOutlineMat(0.045, 0.014);
const INK_BOLD = createBoilingOutlineMat(0.09, 0.024);

function comicMat(color, opts = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: TOON_GRAD, ...opts });
}

function addBoilOutline(mesh, mat = INK_STD) {
  const out = new THREE.Mesh(mesh.geometry, mat);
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

    // Three.js renderer with crisp hard-edged comic shadows (BasicShadowMap matches cel shading!)
    this.renderer = new THREE.WebGLRenderer({ canvas: dom.glCanvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.5, 130);

    // Crisp Comic Studio Lighting Rig
    const hemi = new THREE.HemisphereLight(0xfffdf5, 0xcbd5e1, 0.96);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfffaf0, 1.15);
    key.position.set(6, 28, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0015;
    key.shadow.camera.left = -11;
    key.shadow.camera.right = 11;
    key.shadow.camera.top = 15;
    key.shadow.camera.bottom = -15;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xbae6fd, 0.45);
    rim.position.set(-10, 16, -12);
    this.scene.add(rim);

    this.tableGroup = new THREE.Group();
    this.scene.add(this.tableGroup);

    // Game state — NO TITLE SCREEN! Starts immediately playable!
    this.state = 'playing'; // 'playing' | 'draft' | 'gameover'
    this.score = 0;
    this.best = Number(localStorage.getItem(BEST_KEY) || 0) || 0;
    this.level = 1;
    this.levelStartScore = 0;
    this.levelTarget = 3000;
    this.ballsLeft = 3;
    this.combo = 1;
    this.comboTimer = 0;
    this.ballSaveTimer = 0;
    this.ballSaveUsed = false;
    this.rampCooldown = 0;
    this.spinnerCooldown = 0;
    this.shake = 0;
    this.hitStop = 0;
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

    this.leftDown = false;
    this.rightDown = false;
    this.plungerHold = false;
    this.plungerCharge = 0;

    this.flippers = {
      left:  { pivot: LEFT_PIVOT,  angle: 0.44,  angVel: 0, rest: 0.44,  active: -0.52, dir: 1 },
      right: { pivot: RIGHT_PIVOT, angle: Math.PI - 0.44, angVel: 0, rest: Math.PI - 0.44, active: Math.PI + 0.52, dir: -1 },
    };

    this.spinner = { x: 3.9, z: -2.0, angle: 0, vel: 0, tickAccum: 0 };
    this.kickout = { x: 2.2, z: -7.2, r: 0.72, cooldown: 0 };

    // Soft-lock-free walls: wide 1.6-unit open inlanes behind slingshots, funnels begin cleanly at z = 6.2
    this.walls = [
      { ax: LEFT_X,    az: 6.2, bx: LEFT_PIVOT.x,  bz: FLIP_Z, rest: 0.55 },
      { ax: DIVIDER_X, az: 6.2, bx: RIGHT_PIVOT.x, bz: FLIP_Z, rest: 0.55 },
      { ax: -5.0, az: 3.5, bx: -5.0, bz: 5.2, rest: 0.65 },
      { ax: -5.0, az: 5.2, bx: -3.65, bz: 5.8, rest: 0.65 },
      { ax:  3.8, az: 3.5, bx:  3.8, bz: 5.2, rest: 0.65 },
      { ax:  3.8, az: 5.2, bx:  2.45, bz: 5.8, rest: 0.65 },
    ];

    this.slings = [
      { ax: -5.0, az: 3.5, bx: -3.65, bz: 5.8, nx: 0.86, nz: -0.51, flash: 0, cd: 0, mesh: null, group: null },
      { ax:  3.8, az: 3.5, bx:  2.45, bz: 5.8, nx: -0.86, nz: -0.51, flash: 0, cd: 0, mesh: null, group: null },
    ];

    this.bumpers = [
      { x: -2.2, z: -5.1, r: 0.92, pop: 0, pts: 150, mesh: null, sideMat: null, topMat: null, skirtMat: null },
      { x:  1.0, z: -5.1, r: 0.92, pop: 0, pts: 150, mesh: null, sideMat: null, topMat: null, skirtMat: null },
      { x: -0.6, z: -2.6, r: 0.95, pop: 0, pts: 200, mesh: null, sideMat: null, topMat: null, skirtMat: null },
      { x: -3.5, z: -1.1, r: 0.78, pop: 0, pts: 180, mesh: null, sideMat: null, topMat: null, skirtMat: null },
      { x:  2.3, z: -1.1, r: 0.78, pop: 0, pts: 180, mesh: null, sideMat: null, topMat: null, skirtMat: null },
    ];

    this.balls = [];
    this.chaseLights = [];
    this.paletteMats = {};

    this._buildTable();
    this.applyPalette(0);
    this._bindEvents();
    this.resize();
    this.spawnBallInLane();
    this._updateHUD();

    this._lastTime = performance.now();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _buildTable() {
    const pal = PALETTES[0];

    // 1. Cabinet Frame with boiling comic ink outline
    const cabMat = comicMat(pal.cabinet);
    this.paletteMats.cabinet = cabMat;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(14.8, 1.8, 25.4), cabMat);
    cab.position.set(0, -0.95, -0.3);
    cab.receiveShadow = true;
    addBoilOutline(cab, INK_BOLD);
    this.tableGroup.add(cab);

    const trimMat = comicMat(pal.cabinetTrim);
    this.paletteMats.cabinetTrim = trimMat;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(15.1, 0.24, 25.7), trimMat);
    trim.position.set(0, -0.18, -0.3);
    addBoilOutline(trim, INK_THIN);
    this.tableGroup.add(trim);

    // 2. Shadow-Receiving Comic Halftone Playfield Floor
    const pfTex = new THREE.CanvasTexture(createPlayfieldTexture(pal));
    pfTex.colorSpace = THREE.SRGBColorSpace;
    this.boardMat = new THREE.MeshLambertMaterial({ map: pfTex });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(13.4, 24.2), this.boardMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0.01, -0.3);
    floor.receiveShadow = true;
    this.tableGroup.add(floor);

    // 3. Outer Rails + Semicircular Top Arch + Shooter Divider (normal-extruded boiling outlines!)
    const railMat = comicMat(pal.rail);
    this.paletteMats.rail = railMat;

    const addRailBox = (w, h, d, x, z, ry = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), railMat);
      m.position.set(x, h / 2, z);
      m.rotation.y = ry;
      m.castShadow = true;
      m.receiveShadow = true;
      addBoilOutline(m, INK_STD);
      this.tableGroup.add(m);
      return m;
    };

    addRailBox(0.46, 0.96, 17.5, LEFT_X - 0.23, 3.2);
    addRailBox(0.46, 0.96, 17.5, RIGHT_X + 0.23, 3.2);
    addRailBox(0.32, 0.88, 16.8, DIVIDER_X, 3.1);

    // Glowing Chase-Light LEDs along both rails
    for (let i = 0; i < 8; i++) {
      const lz = 6.5 - i * 1.6;
      for (const lx of [LEFT_X - 0.23, RIGHT_X + 0.23]) {
        const mat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
        const led = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 10), mat);
        led.position.set(lx, 1.0, lz);
        addBoilOutline(led, INK_THIN);
        this.tableGroup.add(led);
        this.chaseLights.push({ mat, idx: i });
      }
    }

    // Top Arch Tube with normal-extruded boiling outline
    const archPts = [];
    for (let i = 0; i <= 26; i++) {
      const a = Math.PI + (i / 26) * Math.PI;
      archPts.push(new THREE.Vector3(Math.cos(a) * (ARCH_R + 0.23), 0.5, ARCH_Z + Math.sin(a) * (ARCH_R + 0.23)));
    }
    const archCurve = new THREE.CatmullRomCurve3(archPts);
    const archMesh = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 36, 0.36, 10, false), railMat);
    archMesh.castShadow = true;
    addBoilOutline(archMesh, INK_BOLD);
    this.tableGroup.add(archMesh);

    // Guide Funnel Rails
    const addSegmentRail = (ax, az, bx, bz, mat = railMat, r = 0.2) => {
      const len = Math.hypot(bx - ax, bz - az);
      const m = new THREE.Mesh(new THREE.BoxGeometry(r * 2, 0.74, len), mat);
      m.position.set((ax + bx) / 2, 0.37, (az + bz) / 2);
      m.rotation.y = Math.atan2(bx - ax, bz - az);
      m.castShadow = true;
      addBoilOutline(m, INK_STD);
      this.tableGroup.add(m);
      return m;
    };
    addSegmentRail(LEFT_X, 6.2, LEFT_PIVOT.x, FLIP_Z);
    addSegmentRail(DIVIDER_X, 6.2, RIGHT_PIVOT.x, FLIP_Z);

    // 4. Chunky Comic Slingshots (normal-extruded boiling outlines + 3 glossy posts!)
    const slingMat = comicMat(pal.sling);
    this.paletteMats.sling = slingMat;
    const buildSling = (pts, idx) => {
      const cx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3;
      const cz = (pts[0][1] + pts[1][1] + pts[2][1]) / 3;
      const grp = new THREE.Group();
      grp.position.set(cx, 0, cz);

      const shape = new THREE.Shape();
      shape.moveTo(pts[0][0] - cx, -(pts[0][1] - cz));
      shape.lineTo(pts[1][0] - cx, -(pts[1][1] - cz));
      shape.lineTo(pts[2][0] - cx, -(pts[2][1] - cz));
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.72, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2 });
      geo.rotateX(-Math.PI / 2);
      const body = new THREE.Mesh(geo, slingMat.clone());
      body.position.y = 0.04;
      body.castShadow = true;
      addBoilOutline(body, INK_STD);
      grp.add(body);

      const postMat = comicMat(0xffffff);
      for (const p of pts) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.94, 12), postMat);
        post.position.set(p[0] - cx, 0.47, p[1] - cz);
        post.castShadow = true;
        addBoilOutline(post, INK_THIN);
        grp.add(post);
      }

      this.slings[idx].mesh = body;
      this.slings[idx].group = grp;
      this.tableGroup.add(grp);
    };
    buildSling([[-5.0, 3.5], [-5.0, 5.2], [-3.65, 5.8]], 0);
    buildSling([[ 3.8, 3.5], [ 3.8, 5.2], [ 2.45, 5.8]], 1);

    // 5. Five Star-Cap Pop Bumpers with Contact Shadows & Boiling Outlines
    this.bumpers.forEach((b, idx) => {
      const grp = new THREE.Group();
      grp.position.set(b.x, 0, b.z);

      const shad = new THREE.Mesh(new THREE.CircleGeometry(b.r * 1.14, 20), new THREE.MeshBasicMaterial({ color: 0x121118, transparent: true, opacity: 0.28 }));
      shad.rotation.x = -Math.PI / 2;
      shad.position.set(0.14, 0.02, 0.18);
      grp.add(shad);

      const skirtMat = new THREE.MeshBasicMaterial({ color: pal.bumpers[idx % pal.bumpers.length] });
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(b.r * 0.72, b.r * 0.86, 0.48, 18), skirtMat);
      skirt.position.y = 0.24;
      addBoilOutline(skirt, INK_STD);
      grp.add(skirt);

      const capTex = new THREE.CanvasTexture(createBumperCapTexture(pal.bumpers[idx % pal.bumpers.length]));
      capTex.colorSpace = THREE.SRGBColorSpace;
      const sideMat = comicMat(pal.bumpers[idx % pal.bumpers.length]);
      const topMat = new THREE.MeshBasicMaterial({ map: capTex });
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(b.r * 0.98, b.r * 1.06, 0.42, 20), [sideMat, topMat, sideMat]);
      cap.position.y = 0.68;
      cap.castShadow = true;
      addBoilOutline(cap, INK_BOLD);
      grp.add(cap);

      b.mesh = grp;
      b.sideMat = sideMat;
      b.topMat = topMat;
      b.skirtMat = skirtMat;
      this.tableGroup.add(grp);
    });

    // 6. Sleek Twin-Rail Translucent-Acrylic 3D Elevated Ramp
    const rampDeckMat = new THREE.MeshToonMaterial({ color: pal.rampDeck, gradientMap: TOON_GRAD, transparent: true, opacity: 0.78 });
    const rampRailMat = comicMat(pal.rampRail);
    this.paletteMats.rampDeck = rampDeckMat;
    this.paletteMats.rampRail = rampRailMat;

    const rampDeck = new THREE.Mesh(new THREE.TubeGeometry(RAMP_CURVE, 48, 0.46, 8, false), rampDeckMat);
    rampDeck.scale.set(1, 0.22, 1);
    rampDeck.position.y = 0.08;
    rampDeck.castShadow = true;
    this.tableGroup.add(rampDeck);

    const leftRailPts = [], rightRailPts = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const pt = RAMP_CURVE.getPoint(t);
      const tan = RAMP_CURVE.getTangent(t);
      const nx = -tan.z, nz = tan.x;
      const len = Math.hypot(nx, nz) || 1;
      const ox = (nx / len) * 0.46, oz = (nz / len) * 0.46;
      leftRailPts.push(new THREE.Vector3(pt.x + ox, pt.y + 0.22, pt.z + oz));
      rightRailPts.push(new THREE.Vector3(pt.x - ox, pt.y + 0.22, pt.z - oz));
    }
    [leftRailPts, rightRailPts].forEach((pts) => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const rail = new THREE.Mesh(new THREE.TubeGeometry(curve, 44, 0.085, 6, false), rampRailMat);
      addBoilOutline(rail, INK_THIN);
      this.tableGroup.add(rail);
    });

    // 3D Support Pillars
    const pillarMat = comicMat(0xe2e8f0);
    [0.2, 0.42, 0.65, 0.85].forEach((t) => {
      const pt = RAMP_CURVE.getPoint(t);
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, pt.y, 8), pillarMat);
      pil.position.set(pt.x, pt.y / 2, pt.z);
      addBoilOutline(pil, INK_THIN);
      this.tableGroup.add(pil);
    });

    // Ramp entrance posts
    [-5.45, -4.2].forEach((px) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 1.15, 10), rampRailMat);
      p.position.set(px, 0.58, -0.2);
      p.castShadow = true;
      addBoilOutline(p, INK_THIN);
      this.tableGroup.add(p);
    });

    // 7. Comic Spinner Gate
    const spinMat = comicMat(pal.spinner);
    this.paletteMats.spinner = spinMat;
    const spinFrame = new THREE.Group();
    spinFrame.position.set(this.spinner.x, 0, this.spinner.z);
    [-0.76, 0.76].forEach((dx) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.45, 10), comicMat(0xffffff));
      post.position.set(dx, 0.72, 0);
      addBoilOutline(post, INK_THIN);
      spinFrame.add(post);
    });
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.56, 8), comicMat(0x121118));
    rod.rotation.z = Math.PI / 2;
    rod.position.y = 1.22;
    spinFrame.add(rod);

    this.spinnerBlade = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.74, 0.12), spinMat);
    this.spinnerBlade.position.y = 1.22;
    this.spinnerBlade.castShadow = true;
    addBoilOutline(this.spinnerBlade, INK_THIN);
    spinFrame.add(this.spinnerBlade);
    this.tableGroup.add(spinFrame);

    // 8. Glowing Vortex Kickout Hole
    const holeMat = comicMat(pal.hole);
    this.paletteMats.hole = holeMat;
    const holeGrp = new THREE.Group();
    holeGrp.position.set(this.kickout.x, 0.05, this.kickout.z);
    const holeRim = new THREE.Mesh(new THREE.TorusGeometry(this.kickout.r, 0.17, 10, 22), holeMat);
    holeRim.rotation.x = Math.PI / 2;
    addBoilOutline(holeRim, INK_THIN);
    holeGrp.add(holeRim);
    const holePit = new THREE.Mesh(new THREE.CylinderGeometry(this.kickout.r * 0.9, this.kickout.r * 0.9, 0.08, 18), new THREE.MeshBasicMaterial({ color: 0x0b0a10 }));
    holeGrp.add(holePit);
    const innerStar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 5), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
    innerStar.position.y = 0.02;
    holeGrp.add(innerStar);
    this.holeRing = holeRim;
    this.holeStar = innerStar;
    this.tableGroup.add(holeGrp);

    // 9. Ball Save Indicator Light
    this.saveLightMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    this.saveLight = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.09, 18), this.saveLightMat);
    this.saveLight.position.set(-0.6, 0.05, 10.15);
    addBoilOutline(this.saveLight, INK_THIN);
    this.tableGroup.add(this.saveLight);

    // 10. Two Chunky 3D Flippers
    const flipMat = comicMat(pal.flipper);
    this.paletteMats.flipper = flipMat;
    this.flipperMeshes = {};
    ['left', 'right'].forEach((side) => {
      const f = this.flippers[side];
      const pivotGrp = new THREE.Group();
      pivotGrp.position.set(f.pivot.x, 0.36, f.pivot.z);

      const body = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.62, 0.48), flipMat);
      body.position.x = 2.25 / 2;
      body.castShadow = true;
      addBoilOutline(body, INK_STD);
      pivotGrp.add(body);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.65, 0.16), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      stripe.position.x = 0;
      body.add(stripe);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.7, 14), comicMat(0xffffff));
      addBoilOutline(cap, INK_THIN);
      pivotGrp.add(cap);

      this.flipperMeshes[side] = { group: pivotGrp, body };
      this.tableGroup.add(pivotGrp);
    });

    // 11. 3D Coiled Spring Plunger
    this.plungerGroup = new THREE.Group();
    this.plungerGroup.position.set(6.0, 0.38, 10.65);
    const plungerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.36, 14), comicMat(0xff3b5c));
    plungerHead.rotation.x = Math.PI / 2;
    addBoilOutline(plungerHead, INK_THIN);
    this.plungerGroup.add(plungerHead);

    this.springCoils = [];
    const coilMat = comicMat(0xfacc15);
    for (let c = 0; c < 5; c++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.06, 6, 14), coilMat);
      coil.position.z = 0.35 + c * 0.24;
      this.plungerGroup.add(coil);
      this.springCoils.push(coil);
    }
    this.tableGroup.add(this.plungerGroup);
  }

  applyPalette(idx) {
    const pal = PALETTES[idx % PALETTES.length];
    this.scene.background = new THREE.Color(pal.bg);
    this.paletteMats.cabinet.color.set(pal.cabinet);
    this.paletteMats.cabinetTrim.color.set(pal.cabinetTrim);
    this.paletteMats.rail.color.set(pal.rail);
    this.paletteMats.rampDeck.color.set(pal.rampDeck);
    this.paletteMats.rampRail.color.set(pal.rampRail);
    this.paletteMats.flipper.color.set(pal.flipper);
    this.paletteMats.spinner.color.set(pal.spinner);
    this.paletteMats.hole.color.set(pal.hole);
    this.slings.forEach((sl) => sl.mesh.material.color.set(pal.sling));

    this.bumpers.forEach((b, i) => {
      const col = pal.bumpers[i % pal.bumpers.length];
      b.sideMat.color.set(col);
      b.skirtMat.color.set(col);
      const tex = new THREE.CanvasTexture(createBumperCapTexture(col));
      tex.colorSpace = THREE.SRGBColorSpace;
      if (b.topMat.map) b.topMat.map.dispose();
      b.topMat.map = tex;
      b.topMat.needsUpdate = true;
    });

    const tex = new THREE.CanvasTexture(createPlayfieldTexture(pal));
    tex.colorSpace = THREE.SRGBColorSpace;
    if (this.boardMat.map) this.boardMat.map.dispose();
    this.boardMat.map = tex;
    this.boardMat.needsUpdate = true;
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.resize());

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
      if (e.target.closest('button') || e.target.closest('a')) return;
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

    // Full-screen tight framing: pinball machine fills ~96% of viewport cleanly!
    const tableW = 15.2;
    const tableH = 25.6;
    const vFov = (this.camera.fov * Math.PI) / 180;
    const distH = (tableH / 2) / Math.tan(vFov / 2);
    const distW = (tableW / 2) / (Math.tan(vFov / 2) * this.camera.aspect);
    const dist = Math.max(distH, distW) * 0.99;

    this.camera.position.set(0, dist * 0.95, dist * 0.31);
    this.camera.lookAt(0, 0, -0.35);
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
    this.fx.clear();
    this.score = 0;
    this.level = 1;
    this.levelStartScore = 0;
    this.levelTarget = 3000;
    this.ballsLeft = 3;
    this.combo = 1;
    this.comboTimer = 0;
    this.ballSaveTimer = 0;
    this.ballSaveUsed = false;
    this.rampCooldown = 0;
    this.spinnerCooldown = 0;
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
    this.dom.draftOverlay.hidden = true;
    this.dom.overOverlay.hidden = true;

    this.spawnBallInLane();
    this._updateHUD();
  }

  _clearBalls() {
    for (const b of this.balls) {
      this.tableGroup.remove(b.mesh, b.shadow);
    }
    this.balls = [];
  }

  _createBallVisuals(typeId) {
    const info = BALL_TYPES[typeId] || BALL_TYPES.classic;
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(info.radius, 20, 16), comicMat(info.color));
    mesh.castShadow = true;
    addBoilOutline(mesh, INK_STD);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(info.radius * 0.3, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    glint.position.set(-info.radius * 0.34, info.radius * 0.56, -info.radius * 0.25);
    mesh.add(glint);

    const shadow = new THREE.Mesh(new THREE.CircleGeometry(info.radius * 0.98, 16), new THREE.MeshBasicMaterial({ color: 0x121118, transparent: true, opacity: 0.34 }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.025;
    return { mesh, shadow };
  }

  spawnBallInLane() {
    const info = BALL_TYPES[this.activeBallType] || BALL_TYPES.classic;
    const { mesh, shadow } = this._createBallVisuals(this.activeBallType);
    this.tableGroup.add(mesh, shadow);
    this.ballSaveUsed = false;
    this.balls.push({
      x: 6.0, y: info.radius, z: 9.6,
      vx: 0, vz: 0,
      r: info.radius,
      type: this.activeBallType,
      isPrimary: true,
      inLane: true,
      onRamp: false, rampT: 0,
      held: false, holdTimer: 0,
      bumperHits: 0,
      magnetSaved: false,
      stuckTimer: 0, lastX: 6.0, lastZ: 9.6,
      mesh, shadow,
    });
    this._updateLaunchBtn();
  }

  spawnBonusBall(x, z, vx, vz) {
    if (this.balls.length >= 4) return; // Cap at 4 balls — prevents infinite multiball cascade!
    const info = BALL_TYPES[this.activeBallType] || BALL_TYPES.classic;
    const { mesh, shadow } = this._createBallVisuals(this.activeBallType);
    this.tableGroup.add(mesh, shadow);
    this.balls.push({
      x, y: info.radius, z,
      vx, vz,
      r: info.radius,
      type: this.activeBallType,
      isPrimary: false,
      inLane: false,
      onRamp: false, rampT: 0,
      held: false, holdTimer: 0,
      bumperHits: 0,
      magnetSaved: true, // Bonus balls don't chain magnet saves
      stuckTimer: 0, lastX: x, lastZ: z,
      mesh, shadow,
    });
  }

  _releasePlunger() {
    this.plungerHold = false;
    const power = Math.max(0.45, this.plungerCharge);
    this.plungerCharge = 0;
    let launched = false;
    for (const b of this.balls) {
      if (b.inLane && b.z > 7.5) {
        b.vz = -(35 + power * 10 + Math.random() * 2.0);
        b.vx = (Math.random() - 0.5) * 0.35;
        launched = true;
      }
    }
    if (launched) {
      this.sfx.plungerLaunch(power);
      if (!this.ballSaveUsed) this.ballSaveTimer = 8.0;
      const sc = this.worldToScreen(6.0, 0.5, 9.6);
      this.fx.burstStars(sc.x, sc.y, 10, ['#facc15', '#ff3b5c', '#ffffff'], 0.9);
      this._updateLaunchBtn();
    }
  }

  _updateLaunchBtn() {
    const waiting = this.state === 'playing' && this.balls.some((b) => b.inLane && b.z > 7.5 && Math.abs(b.vz) < 2);
    this.dom.launchBtn.hidden = !waiting;
  }

  _addScore(basePts, wx, wz, label = null, color = '#facc15', scale = 1, burst = false) {
    const gained = Math.round(basePts * this.combo);
    this.score += gained;
    if (this.score > this.best) {
      this.best = this.score;
      try { localStorage.setItem(BEST_KEY, String(this.best)); } catch (_) {}
    }
    this.combo = Math.min(20, this.combo + 1);
    this.comboTimer = this.mods.comboGlue ? 5.2 : 3.4;

    this.dom.scoreVal.classList.remove('is-pop');
    void this.dom.scoreVal.offsetWidth;
    this.dom.scoreVal.classList.add('is-pop');

    const sc = this.worldToScreen(wx, 0.85, wz);
    this.fx.callout(sc.x, sc.y, label || `+${gained}`, color, scale, burst);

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
    this.fx.triggerSpeedLines(0.38, '#facc15');
    this.fx.burstStars(sc.x, sc.y, 28, ['#facc15', '#ff3b5c', '#38bdf8', '#22c55e', '#ffffff'], 1.45);
    this.fx.callout(sc.x, sc.y, `LEVEL ${this.level + 1}!`, '#fde047', 1.45, true);

    const ballsPool = UPGRADE_POOL.filter((u) => u.kind === 'ball' && u.ballId !== this.activeBallType);
    const modsPool = UPGRADE_POOL.filter((u) => u.kind === 'mod');
    const picks = [];
    if (ballsPool.length) picks.push(ballsPool[Math.floor(Math.random() * ballsPool.length)]);
    const rest = [...ballsPool, ...modsPool].filter((u) => !picks.includes(u));
    while (picks.length < 3 && rest.length) {
      picks.push(rest.splice(Math.floor(Math.random() * rest.length), 1)[0]);
    }

    this.dom.draftTitle.textContent = `ISSUE #${this.level} CLEAR!`;
    this.dom.draftCards.innerHTML = '';
    picks.forEach((card, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'draft-card';
      btn.style.setProperty('--c-accent', card.color);
      btn.style.animationDelay = `${i * 65}ms`;
      btn.innerHTML = `
        <span class="draft-icon">${card.icon}</span>
        <span class="draft-body">
          <span class="draft-tag">${card.tag}</span>
          <span class="draft-name">${card.name}</span>
          <span class="draft-desc">${card.desc}</span>
        </span>
      `;
      btn.addEventListener('click', () => {
        this.sfx.click();
        this._applyUpgrade(card);
      });
      this.dom.draftCards.appendChild(btn);
    });
    this.dom.draftOverlay.hidden = false;
  }

  _applyUpgrade(card) {
    this.ownedUpgrades.push(card.id);
    if (card.kind === 'ball') {
      this.activeBallType = card.ballId;
      const info = BALL_TYPES[this.activeBallType];
      for (const b of this.balls) {
        b.type = this.activeBallType;
        b.r = info.radius;
        b.magnetSaved = !b.isPrimary;
        this.tableGroup.remove(b.mesh, b.shadow);
        const vis = this._createBallVisuals(this.activeBallType);
        b.mesh = vis.mesh;
        b.shadow = vis.shadow;
        b.mesh.position.set(b.x, b.y, b.z);
        this.tableGroup.add(b.mesh, b.shadow);
      }
    } else if (card.id === 'super_bumpers') {
      this.mods.bumperMult *= 1.6;
      this.mods.bumperKick = Math.min(1.42, this.mods.bumperKick * 1.12);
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
      this.mods.flipperScale = Math.min(1.28, this.mods.flipperScale * 1.12);
      this._syncFlipperScale();
    } else if (card.id === 'extra_ball') {
      this.ballsLeft++;
    } else if (card.id === 'lucky_kickout') {
      this.mods.luckyKickout = true;
    } else if (card.id === 'combo_glue') {
      this.mods.comboGlue = true;
      this.combo = Math.max(2, this.combo);
    }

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
    this.dom.lvlVal.textContent = `LVL ${this.level}`;
    const pct = Math.max(0, Math.min(100, ((this.score - this.levelStartScore) / Math.max(1, this.levelTarget - this.levelStartScore)) * 100));
    this.dom.lvlBar.style.width = `${pct}%`;
    this.dom.comboVal.textContent = `×${this.combo}`;
    this.dom.comboVal.classList.toggle('is-hot', this.combo >= 4);
    this.dom.ballsVal.textContent = '●'.repeat(Math.max(0, Math.min(6, this.ballsLeft)));
  }

  _stepPhysics(dt) {
    const SUBS = 4;
    const h = dt / SUBS;

    if (this.plungerHold) this.plungerCharge = Math.min(1, this.plungerCharge + dt * 1.5);
    this.plungerGroup.position.z = 10.65 + this.plungerCharge * 1.05;
    this.springCoils.forEach((c, idx) => {
      c.position.z = 0.35 + idx * (0.24 - this.plungerCharge * 0.11);
    });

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
    if (this.rampCooldown > 0) this.rampCooldown -= dt;
    if (this.spinnerCooldown > 0) this.spinnerCooldown -= dt;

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
        this._addScore(pts, this.spinner.x, this.spinner.z, `+${pts}`, '#fb923c', 0.82, false);
        const sc = this.worldToScreen(this.spinner.x, 1.0, this.spinner.z);
        this.fx.burstStars(sc.x, sc.y, 4, ['#fb923c', '#facc15', '#ffffff'], 0.65);
      }
    } else {
      this.spinner.vel = 0;
      this.spinner.angle *= Math.pow(0.05, dt);
    }
    this.spinnerBlade.rotation.x = this.spinner.angle;
    this.holeRing.rotation.z += dt * 1.8;
    this.holeStar.rotation.y -= dt * 2.4;

    // Bumper pop spring & Slingshot impact flash
    const palBumpers = PALETTES[(this.level - 1) % PALETTES.length].bumpers;
    this.bumpers.forEach((b, idx) => {
      if (b.pop > 0) {
        b.pop = Math.max(0, b.pop - dt * 5.2);
        const k = Math.sin(b.pop * Math.PI);
        b.mesh.scale.set(1 + k * 0.28, 1 + k * 0.36, 1 + k * 0.28);
        b.skirtMat.color.setHex(b.pop > 0.65 ? 0xffffff : new THREE.Color(palBumpers[idx % 5]).getHex());
      } else {
        b.mesh.scale.set(1, 1, 1);
      }
    });
    for (const sl of this.slings) {
      if (sl.cd > 0) sl.cd -= dt;
      if (sl.flash > 0) {
        sl.flash = Math.max(0, sl.flash - dt * 6);
        const s = 1 + Math.sin(sl.flash * Math.PI) * 0.14;
        sl.group.scale.set(s, 1, s);
      } else {
        sl.group.scale.set(1, 1, 1);
      }
    }

    const flipLen = 2.25 * this.mods.flipperScale;
    const flipSpeed = 24;

    for (let sub = 0; sub < SUBS; sub++) {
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
            this.kickout.cooldown = 3.2; // Anti-infinite kickout cooldown!
            this.sfx.kickoutFire();
            this.shake = Math.max(this.shake, 0.44);
            this.hitStop = 0.055; // Comic impact freeze frame!
            this.fx.triggerSpeedLines(0.28, '#a855f7');
            const sc = this.worldToScreen(this.kickout.x, 0.8, this.kickout.z);
            this.fx.shockRing(sc.x, sc.y, '#a855f7', 82);
            this.fx.burstStars(sc.x, sc.y, 18, ['#a855f7', '#facc15', '#38bdf8', '#ffffff'], 1.3);
            if (this.mods.luckyKickout || Math.random() < 0.55) {
              this.spawnBonusBall(this.kickout.x - 0.8, this.kickout.z + 0.5, -7.5, 7.0);
              this._addScore(this.mods.luckyKickout ? 1000 : 600, this.kickout.x, this.kickout.z, 'MULTIBALL!', '#ec4899', 1.25, true);
            } else {
              this._addScore(1200, this.kickout.x, this.kickout.z, 'JACKPOT!', '#fde047', 1.25, true);
            }
          }
          continue;
        }

        if (b.onRamp) {
          b.rampT += h * 0.94;
          const pt = RAMP_CURVE.getPoint(Math.min(1, b.rampT));
          b.x = pt.x; b.y = pt.y; b.z = pt.z;
          if (sub === 0 && Math.random() < 0.8) {
            const sc = this.worldToScreen(b.x, b.y, b.z);
            this.fx.sparkTrail(sc.x, sc.y, '#fde047');
          }
          if (b.rampT >= 1) {
            b.onRamp = false;
            b.y = b.r;
            // Slight natural exit variance prevents mindless 1-flipper infinite ramp loops
            b.vx = -1.2 + (Math.random() - 0.5) * 2.4;
            b.vz = 9.0 + Math.random() * 2.0;
          }
          continue;
        }

        b.vz += 21.0 * h;
        b.vx *= Math.pow(0.992, h * 60);
        b.vz *= Math.pow(0.992, h * 60);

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

        const spd = Math.hypot(b.vx, b.vz);
        if (spd > 46) {
          b.vx = (b.vx / spd) * 46;
          b.vz = (b.vz / spd) * 46;
        }

        b.x += b.vx * h;
        b.z += b.vz * h;
        b.y = b.r;

        if (b.inLane && b.x < DIVIDER_X - 0.35) b.inLane = false;

        if (b.x - b.r < LEFT_X) { b.x = LEFT_X + b.r; b.vx = Math.abs(b.vx) * 0.78; }
        if (b.x + b.r > RIGHT_X) { b.x = RIGHT_X - b.r; b.vx = -Math.abs(b.vx) * 0.78; }

        if (b.z > ARCH_Z + 0.2) {
          if (b.inLane) {
            if (b.x - b.r < DIVIDER_X + 0.16) { b.x = DIVIDER_X + 0.16 + b.r; b.vx = Math.abs(b.vx) * 0.5; }
            if (b.z > 9.65) { b.z = 9.65; b.vz = Math.min(0, b.vz * -0.2); }
          } else {
            if (b.x + b.r > DIVIDER_X - 0.16) { b.x = DIVIDER_X - 0.16 - b.r; b.vx = -Math.abs(b.vx) * 0.78; }
          }
        }

        // Top Arch smooth tangential guide
        if (b.z < ARCH_Z) {
          const dx = b.x;
          const dz = b.z - ARCH_Z;
          const dist = Math.hypot(dx, dz);
          const maxDist = ARCH_R - b.r;
          if (dist > maxDist && dist > 1e-4) {
            const nx = dx / dist, nz = dz / dist;
            b.x = nx * maxDist;
            b.z = ARCH_Z + nz * maxDist;
            const vn = b.vx * nx + b.vz * nz;
            if (vn > 0) {
              const rest = b.inLane ? 0.15 : 0.62;
              b.vx -= (1 + rest) * vn * nx;
              b.vz -= (1 + rest) * vn * nz;
            }
          }
          if (!b.inLane && b.x > DIVIDER_X - 0.25 && b.z > ARCH_Z - 1.5 && b.vx > 0) {
            b.x = DIVIDER_X - 0.25;
            b.vx = -Math.abs(b.vx) * 0.72;
          }
        }

        // Static walls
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

        // Slingshots (with cooldown + angle variance to prevent ping-pong infinites!)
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
            const jit = (Math.random() - 0.5) * 0.22;
            const ca = Math.cos(jit), sa = Math.sin(jit);
            const kx = sl.nx * ca - sl.nz * sa;
            const kz = sl.nx * sa + sl.nz * ca;
            b.vx = kx * 16.0;
            b.vz = kz * 16.0;
            if (sl.cd <= 0) {
              sl.cd = 0.16;
              sl.flash = 1;
              this.sfx.slingshot();
              this.shake = Math.max(this.shake, 0.26);
              this.hitStop = 0.032; // Crisp comic freeze-frame on POW!
              const sc = this.worldToScreen(cp.x, 0.6, cp.z);
              this.fx.burstStars(sc.x, sc.y, 10, ['#06b6d4', '#facc15', '#ffffff'], 1.0);
              if (this.mods.shockSlings) this.fx.shockRing(sc.x, sc.y, '#06b6d4', 60);
              this._addScore(this.mods.shockSlings ? 300 : 80, cp.x, cp.z, 'POW!', '#38bdf8', 1.05, true);
            }
          }
        }

        // Pop Bumpers (with angle jitter to prevent 2-bumper oscillation infinite!)
        for (let idx = 0; idx < this.bumpers.length; idx++) {
          const bmp = this.bumpers[idx];
          const dx = b.x - bmp.x, dz = b.z - bmp.z;
          const d = Math.hypot(dx, dz);
          const minD = b.r + bmp.r;
          if (d < minD && d > 1e-5) {
            const nx = dx / d, nz = dz / d;
            b.x = bmp.x + nx * minD;
            b.z = bmp.z + nz * minD;
            const jit = (Math.random() - 0.5) * 0.16;
            const ca = Math.cos(jit), sa = Math.sin(jit);
            const kick = (15.0 + (b.type === 'giant' ? 2.5 : 0)) * this.mods.bumperKick;
            b.vx = (nx * ca - nz * sa) * kick;
            b.vz = (nx * sa + nz * ca) * kick;
            this._hitBumper(bmp, b);
          }
        }

        // 3D Elevated Ramp entrance (with 2.5s anti-infinite cooldown!)
        if (!b.inLane && this.rampCooldown <= 0 && b.vz < -5.2 && Math.hypot(b.x - (-4.85), b.z - (-0.3)) < 1.1) {
          b.onRamp = true;
          b.rampT = 0.03;
          this.rampCooldown = 2.5;
          this.sfx.ramp();
          this.hitStop = 0.05; // Big comic freeze frame!
          this.fx.triggerSpeedLines(0.26, '#fde047');
          this.combo = Math.min(20, this.combo + (this.mods.rampMult > 1 ? 3 : 2));
          const pts = Math.round(900 * this.mods.rampMult);
          this._addScore(pts, -4.85, -0.3, 'RAMP!', '#fde047', 1.3, true);
          const sc = this.worldToScreen(-4.85, 0.8, -0.3);
          this.fx.burstStars(sc.x, sc.y, 16, ['#fde047', '#ff3b5c', '#38bdf8', '#ffffff'], 1.25);
          continue;
        }

        // Spinner Gate (with 0.35s pass-through anti-infinite cooldown!)
        if (!b.inLane && this.spinnerCooldown <= 0 && Math.abs(b.z - this.spinner.z) < 0.55 && Math.abs(b.x - this.spinner.x) < 0.85 && Math.abs(b.vz) > 4.5) {
          this.spinnerCooldown = 0.35;
          this.spinner.vel = Math.max(Math.abs(this.spinner.vel), Math.abs(b.vz) * 1.85) * Math.sign(-b.vz || 1);
        }

        // Kickout Hole
        if (!b.inLane && this.kickout.cooldown <= 0 && Math.hypot(b.x - this.kickout.x, b.z - this.kickout.z) < this.kickout.r) {
          b.held = true;
          b.holdTimer = 0.45;
          b.vx = 0; b.vz = 0;
          this.sfx.kickoutCatch();
          const sc = this.worldToScreen(this.kickout.x, 0.5, this.kickout.z);
          this.fx.shockRing(sc.x, sc.y, '#a855f7', 48);
          continue;
        }

        // Flippers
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
            const rx = cp.x - ax, rz = cp.z - az;
            const svx = -f.angVel * rz;
            const svz =  f.angVel * rx;
            const rvx = b.vx - svx;
            const rvz = b.vz - svz;
            const vn = rvx * nx + rvz * nz;
            if (vn < 0) {
              const e = Math.abs(f.angVel) > 1 ? 0.68 : 0.42;
              b.vx -= (1 + e) * vn * nx;
              b.vz -= (1 + e) * vn * nz;
              if (Math.abs(f.angVel) > 2) {
                b.vx += svx * 0.54;
                b.vz += svz * 0.54;
                const sc = this.worldToScreen(cp.x, 0.5, cp.z);
                this.fx.burstStars(sc.x, sc.y, 5, ['#ffffff', '#facc15'], 0.72);
              }
            }
          }
        }

        // Anti-Soft-Lock Watchdog
        if (sub === 0 && !b.inLane && !b.held && !b.onRamp) {
          const moved = Math.hypot(b.x - b.lastX, b.z - b.lastZ);
          if (moved < 0.08 && Math.hypot(b.vx, b.vz) < 1.2) {
            b.stuckTimer += dt;
            if (b.stuckTimer > 1.35) {
              b.stuckTimer = 0;
              b.vx = (-0.6 - b.x) * 1.6 + (Math.random() - 0.5) * 4;
              b.vz = -16;
              this.sfx.bumper(2);
              const sc = this.worldToScreen(b.x, 0.6, b.z);
              this.fx.burstStars(sc.x, sc.y, 8, ['#facc15', '#ffffff'], 0.85);
              this.fx.callout(sc.x, sc.y, 'POP!', '#facc15', 0.95, false);
            }
          } else {
            b.stuckTimer = 0;
            b.lastX = b.x;
            b.lastZ = b.z;
          }
        }

        // Magnet Save Ball rescue (once per primary ball)
        if (b.type === 'magnet' && !b.magnetSaved && b.z > 10.2 && !b.inLane) {
          b.magnetSaved = true;
          b.vz = -20;
          b.vx = (-0.6 - b.x) * 1.4;
          this.sfx.ballSave();
          this.hitStop = 0.04;
          const sc = this.worldToScreen(b.x, 0.6, b.z);
          this.fx.shockRing(sc.x, sc.y, '#c084fc', 68);
          this.fx.callout(sc.x, sc.y, 'YOINK!', '#c084fc', 1.15, true);
        }

        // Drain check (Ball Save triggers AT MOST ONCE per ball!)
        if (b.z > DRAIN_Z) {
          this.tableGroup.remove(b.mesh, b.shadow);
          this.balls.splice(bi, 1);
          if (this.balls.length === 0) {
            if (this.ballSaveTimer > 0 && !this.ballSaveUsed) {
              this.ballSaveUsed = true;
              this.ballSaveTimer = 0;
              this.sfx.ballSave();
              const sc = this.worldToScreen(-0.6, 0.6, 9.5);
              this.fx.burstStars(sc.x, sc.y, 14, ['#22c55e', '#fde047', '#ffffff'], 1.15);
              this.fx.callout(sc.x, sc.y, 'SAVED!', '#4ade80', 1.2, true);
              this.spawnBallInLane();
              this.ballSaveUsed = true; // Keep spent for this ball!
              this.balls[0].vz = -40;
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

    for (const side of ['left', 'right']) {
      this.flipperMeshes[side].group.rotation.y = -this.flippers[side].angle;
    }
    for (const b of this.balls) {
      b.mesh.position.set(b.x, b.y, b.z);
      b.shadow.position.set(b.x + 0.14, 0.025, b.z + 0.18);
      const heightFade = Math.max(0.12, 0.34 - (b.y - b.r) * 0.1);
      b.shadow.material.opacity = heightFade;
      if (!b.inLane && Math.hypot(b.vx, b.vz) > 14 && Math.random() < 0.42) {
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
    this.shake = Math.max(this.shake, ball.type === 'giant' ? 0.38 : 0.2);

    const giantMult = ball.type === 'giant' ? 2 : 1;
    const pts = Math.round(bmp.pts * this.mods.bumperMult * giantMult);
    const words = ['BAM!', 'WHAM!', 'POW!', 'KRAK!'];
    const bigHit = this.combo >= 4 || ball.type === 'giant';
    const word = bigHit ? words[this.combo % words.length] : `+${pts * this.combo}`;

    if (bigHit) this.hitStop = Math.max(this.hitStop, 0.036); // Snappy comic hit-stop freeze!

    const sc = this.worldToScreen(bmp.x, 0.9, bmp.z);
    this.fx.shockRing(sc.x, sc.y, '#facc15', ball.type === 'giant' ? 84 : 56);
    this.fx.burstStars(sc.x, sc.y, ball.type === 'giant' ? 16 : 10, ['#facc15', '#ff3b5c', '#38bdf8', '#ffffff'], ball.type === 'giant' ? 1.25 : 0.95);
    this._addScore(pts, bmp.x, bmp.z, word, '#fde047', bigHit ? 1.15 : 0.98, bigHit);

    if (ball.type === 'bomb' && ball.bumperHits % 3 === 0) {
      this.sfx.bomb();
      this.shake = Math.max(this.shake, 0.6);
      this.hitStop = 0.062; // Big Spider-Verse freeze frame!
      this.fx.triggerSpeedLines(0.3, '#ff3b5c');
      this.fx.shockRing(sc.x, sc.y, '#ef4444', 130);
      this.fx.burstStars(sc.x, sc.y, 22, ['#ef4444', '#facc15', '#fb923c', '#ffffff'], 1.5);
      this.fx.callout(sc.x, sc.y - 24, 'KABOOM!', '#ff4d4d', 1.38, true);
      for (const other of this.bumpers) {
        if (other !== bmp && Math.hypot(other.x - bmp.x, other.z - bmp.z) < 4.8) {
          other.pop = 1;
          this._addScore(Math.round(other.pts * this.mods.bumperMult), other.x, other.z, 'BLAST!', '#fb923c', 0.95, false);
        }
      }
    } else if (ball.type === 'lightning') {
      this.sfx.zap();
      this.hitStop = Math.max(this.hitStop, 0.032);
      const sorted = this.bumpers
        .filter((o) => o !== bmp)
        .sort((a, c) => Math.hypot(a.x - bmp.x, a.z - bmp.z) - Math.hypot(c.x - bmp.x, c.z - bmp.z))
        .slice(0, 2);
      for (const target of sorted) {
        target.pop = 0.85;
        const ts = this.worldToScreen(target.x, 0.9, target.z);
        this.fx.lightning(sc.x, sc.y, ts.x, ts.y, '#fde047');
        this._addScore(Math.round(target.pts * 0.75 * this.mods.bumperMult), target.x, target.z, 'ZAP!', '#fde047', 1.0, true);
      }
    } else if (ball.type === 'splitter' && ball.isPrimary && ball.bumperHits % 7 === 0) {
      this.sfx.split();
      this.hitStop = 0.045;
      this.spawnBonusBall(ball.x, ball.z, -ball.vx * 0.85 + 3, ball.vz * 0.85);
      this.fx.callout(sc.x, sc.y - 22, 'SPLIT!', '#22d3ee', 1.25, true);
    }
  }

  _updateLights(now) {
    const t = now * 0.006 * (1 + this.combo * 0.14);
    const activeIdx = Math.floor(t) % 8;
    for (const l of this.chaseLights) {
      const lit = l.idx === activeIdx || l.idx === ((activeIdx + 4) % 8);
      l.mat.color.setHex(lit ? 0xfef08a : 0x334155);
    }
  }

  _loop(now) {
    const dt = Math.min(0.033, Math.max(0.004, (now - this._lastTime) / 1000));
    this._lastTime = now;

    // Advance 8-FPS comic outline boil clock
    BOIL_TIME.value = now * 0.001;
    this._updateLights(now);

    if (this.hitStop > 0) {
      this.hitStop -= dt;
    } else if (this.state === 'playing') {
      this._stepPhysics(dt);
    } else {
      this.holeRing.rotation.z += dt * 1.8;
      this.holeStar.rotation.y -= dt * 2.4;
    }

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
