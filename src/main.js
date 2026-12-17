import * as THREE from 'three';
import { Sound } from './audio.js';
import * as sdk from './sdk.js';
import * as meta from './meta.js';
import { ATMOS, slabTextures, rockTextures, paintBackdrop, makeEnvironment, addHeightMist, scaleBoxUVs, pillarGeometry } from './look.js';

// The HTML loading screen is already on display at this point.
sdk.firstFrameReady();

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = Math.random;
const randInt = (a, b) => a + Math.floor(rand() * (b - a + 1));

// ---------------------------------------------------------------- constants

const TILE_H = 2.4;
const TRIM_W = 0.07;
const TRIM_H = 0.05;
const MAX_SPIRES = 26;
const BALL_R = 0.24;
const EDGE_MARGIN = 0.07; // forgiveness past a tile edge
const PERFECT = 0.17; // max distance from tile centre for a perfect turn
const NARROW = 0.62;
const WIDE = 1.6;
const STEP_H = 0.15;
const START_STEP = 2;
const ZONE_LEN = 60;
const GEN_AHEAD = 26;
const MAX_TILES = 80;
const MAX_GEMS = 12;
const MAX_PARTS = 28;
const SPEED_MIN = 3.0;
const SPEED_MAX = 7.0;
const SPEED_RAMP = 320;

const ZONES = [
  { name: 'Sunrise Mesa', top: 0xc9a583, trim: 0xffd98a, spire: 0xb0704c },
  { name: 'Glacier Works', top: 0xa9bccd, trim: 0x8df4ff, spire: 0x9db6cb },
  { name: 'Night Circuit', top: 0x6d6a8c, trim: 0xff7ad9, spire: 0x57507e },
  { name: 'Ember Forge', top: 0x6b5a56, trim: 0xff8a3c, spire: 0x54403c },
  { name: 'Jade Canopy', top: 0x9db892, trim: 0xd2ff7a, spire: 0x6c9468 },
];
const COL_PAD = 0xffd23f;
const COL_GHOST = 0x8a5cf0;

const BALLS = [
  { name: 'Pearl', price: 0, trail: 0xffffff },
  { name: 'Ember', price: 30, trail: 0xff8a3c },
  { name: 'Mint', price: 80, trail: 0x4dffc0 },
  { name: 'Cobalt', price: 160, trail: 0x6aa0ff },
  { name: 'Aurum', price: 300, trail: 0xffd76a },
  { name: 'Onyx', price: 450, trail: 0xc9c9d6 },
  { name: 'Rose', price: 650, trail: 0xffa6b8 },
  { name: 'Frost', price: 900, trail: 0xbff3ff },
  { name: 'Plasma', price: 1200, trail: 0xff5cf0 },
  { name: 'Mirror', price: 1600, trail: 0xffffff },
];

const POWERS = {
  shield: { name: 'Shield', colour: 0x4aa8ff },
  double: { name: '2x Gems', colour: 0xffc83c },
  slow: { name: 'Slow', colour: 0xb07cff },
};
const DOUBLE_TIME = 10;
const SLOW_TIME = 6;
const SLOW_FACTOR = 0.65;

// ---------------------------------------------------------------- save data

const data = {
  v: 1,
  best: 0,
  gems: 0,
  owned: [0],
  ball: 0,
  sfx: true,
  music: true,
  bestStep: 0,
  login: { day: 0, streak: 0 },
  daily: { day: 0, best: 0, done: false },
  missions: [],
  mLv: [],
};

function mergeSave(s) {
  if (!s) return;
  const int = (v) => (Number.isFinite(v) && v > 0 ? Math.min(Math.floor(v), 1e9) : 0);
  data.best = Math.max(data.best, int(s.best));
  data.gems = Math.max(data.gems, int(s.gems));
  if (Array.isArray(s.owned)) {
    for (const i of s.owned) {
      if (Number.isInteger(i) && i >= 0 && i < BALLS.length && !data.owned.includes(i)) data.owned.push(i);
    }
  }
  if (Number.isInteger(s.ball) && data.owned.includes(s.ball)) data.ball = s.ball;
  if (typeof s.sfx === 'boolean') data.sfx = s.sfx;
  if (typeof s.music === 'boolean') data.music = s.music;
  data.bestStep = Math.max(data.bestStep, int(s.bestStep));
  if (s.login && int(s.login.day) >= data.login.day) data.login = { day: int(s.login.day), streak: Math.min(int(s.login.streak), 9999) };
  if (s.daily && int(s.daily.day) >= data.daily.day) data.daily = { day: int(s.daily.day), best: int(s.daily.best), done: s.daily.done === true };
  if (Array.isArray(s.missions) && s.missions.length) {
    data.missions = s.missions.slice(0, meta.MISSION_SLOTS).map((m) => ({ t: m && m.t, n: int(m && m.n), p: int(m && m.p), r: Math.min(int(m && m.r), 500) }));
  }
  if (Array.isArray(s.mLv)) data.mLv = s.mLv.slice(0, 16).map(int);
}

function save() {
  sdk.saveData(data);
}

// ---------------------------------------------------------------- renderer

const canvas = $('c');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
} catch (e) {
  sdk.logError();
  $('loading').querySelector('.ls').textContent = 'This device cannot show 3D graphics.';
  throw e;
}

const maxPixelRatio = Math.min(window.devicePixelRatio || 1, 2);
let pixelRatio = maxPixelRatio;

const scene = new THREE.Scene();

// The backdrop is a set of painted mist layers behind the transparent canvas.
const skyLayers = ATMOS.map((_, i) => {
  const el = document.createElement('canvas');
  paintBackdrop(el, i);
  if (i === 0) el.className = 'on';
  $('sky').append(el);
  return el;
});

const CAM_OFFSET = new THREE.Vector3(-20, 24, -20);
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 120);
camera.position.copy(CAM_OFFSET);
camera.lookAt(0, 0, 0);
let viewH = 11;
let vw = 0;
let vh = 0;

const hemi = new THREE.HemisphereLight(ATMOS[0].sky, ATMOS[0].ground, ATMOS[0].hemiAmt);
scene.add(hemi);
const SUN_DIR = new THREE.Vector3(-5.5, 8, 1.2).normalize();
const sun = new THREE.DirectionalLight(ATMOS[0].sun, ATMOS[0].sunAmt);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -13;
sun.shadow.camera.right = 13;
sun.shadow.camera.top = 13;
sun.shadow.camera.bottom = -13;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 70;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
sun.shadow.radius = 3;
scene.add(sun);
scene.add(sun.target);
let realShadows = true;

// Reflection maps, one per zone. The first is built at once; the others are
// built while the menu is showing.
const envMaps = ATMOS.map((_, i) => (i === 0 ? makeEnvironment(renderer, 0, SUN_DIR) : null));
scene.environment = envMaps[0];
scene.environmentIntensity = ATMOS[0].envAmt;
function buildEnvironments() {
  // One per turn of the event loop, so the menu never stalls.
  const i = envMaps.indexOf(null);
  if (i < 0) return;
  envMaps[i] = makeEnvironment(renderer, i, SUN_DIR);
  window.setTimeout(buildEnvironments, 60);
}

let atmos = ATMOS[0];
const atmosSun = new THREE.Color();
const atmosSky = new THREE.Color();
const atmosGround = new THREE.Color();
function setSky(zone, instant) {
  skyLayers.forEach((el, i) => el.classList.toggle('on', i === zone));
  atmos = ATMOS[zone];
  atmosSun.setHex(atmos.sun);
  atmosSky.setHex(atmos.sky);
  atmosGround.setHex(atmos.ground);
  scene.environment = envMaps[zone] || envMaps[0];
  if (instant) blendAtmos(1);
}
function blendAtmos(k) {
  sun.color.lerp(atmosSun, k);
  hemi.color.lerp(atmosSky, k);
  hemi.groundColor.lerp(atmosGround, k);
  sun.intensity += (atmos.sunAmt - sun.intensity) * k;
  hemi.intensity += (atmos.hemiAmt - hemi.intensity) * k;
  scene.environmentIntensity += (atmos.envAmt - scene.environmentIntensity) * k;
}

function resize() {
  vw = window.innerWidth || 1;
  vh = window.innerHeight || 1;
  const aspect = vw / vh;
  viewH = Math.max(11, 7.5 / aspect);
  camera.left = (-viewH * aspect) / 2;
  camera.right = (viewH * aspect) / 2;
  camera.top = viewH / 2;
  camera.bottom = -viewH / 2;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(vw, vh, false);
}

// ---------------------------------------------------------------- track meshes

// Walls fade to dark towards the bottom so the track seems to rise out of the depths.
function fadeDown(geo, topY, bottomY, floor) {
  const pos = geo.attributes.position;
  const c = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = clamp((pos.getY(i) - bottomY) / (topY - bottomY), 0, 1);
    const v = floor + (1 - floor) * k;
    c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = v;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}

const tileGeo = new THREE.BoxGeometry(1, TILE_H, 1);
tileGeo.translate(0, -TILE_H / 2, 0);
fadeDown(tileGeo, 0, -TILE_H, 0.5);
scaleBoxUVs(tileGeo, 1, TILE_H, 1);
const slab = slabTextures(renderer);
const rock = rockTextures(renderer);
const MIST_TOP = -0.55;
const MIST_BOTTOM = -2.3;
const stoneMat = () =>
  addHeightMist(
    new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, map: slab.map, bumpMap: slab.bump, bumpScale: 2.2, roughness: 0.82, metalness: 0 }),
    MIST_TOP,
    MIST_BOTTOM,
  );
const tileMesh = new THREE.InstancedMesh(tileGeo, stoneMat(), MAX_TILES);
tileMesh.castShadow = true;
tileMesh.receiveShadow = true;
tileMesh.frustumCulled = false;
tileMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scene.add(tileMesh);

const m4 = new THREE.Matrix4();
const v3a = new THREE.Vector3();
const v3b = new THREE.Vector3();
const qId = new THREE.Quaternion();
const qSpin = new THREE.Quaternion();
const AX_Y = new THREE.Vector3(0, 1, 0);
const col = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

const freeInst = [];
for (let i = MAX_TILES - 1; i >= 0; i--) {
  freeInst.push(i);
  tileMesh.setMatrixAt(i, ZERO);
  tileMesh.setColorAt(i, col.setHex(0xffffff));
}

// Glowing edge strips: four slots per tile, one per side, shown only on sides
// with no neighbouring tile, so the track reads as one continuous road.
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const trimMesh = new THREE.InstancedMesh(
  unitBox,
  addHeightMist(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), MIST_TOP, MIST_BOTTOM),
  MAX_TILES * 4,
);
trimMesh.frustumCulled = false;
trimMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
for (let i = 0; i < MAX_TILES * 4; i++) {
  trimMesh.setMatrixAt(i, ZERO);
  trimMesh.setColorAt(i, col.setHex(0xffffff));
}
scene.add(trimMesh);

const platGeo = new THREE.BoxGeometry(3, TILE_H, 3);
platGeo.translate(0, -TILE_H / 2, 0);
fadeDown(platGeo, 0, -TILE_H, 0.5);
scaleBoxUVs(platGeo, 3, TILE_H, 3);
const platMat = stoneMat();
platMat.color.setHex(ZONES[0].top);
const platform = new THREE.Mesh(platGeo, platMat);
platform.castShadow = true;
platform.receiveShadow = true;
scene.add(platform);
const platTrimMat = new THREE.MeshBasicMaterial({ color: ZONES[0].trim, toneMapped: false });
function platTrim(x, z, lx, lz) {
  const m = new THREE.Mesh(unitBox, platTrimMat);
  m.position.set(x, TRIM_H / 2, z);
  m.scale.set(lx, TRIM_H, lz);
  platform.add(m);
}
const PE = 1.5 - TRIM_W / 2;
platTrim(-PE, 0, TRIM_W, 3);
platTrim(0, -PE, 3, TRIM_W);
platTrim(0, PE, 3, TRIM_W);
platTrim(PE, -1, TRIM_W, 1);
platTrim(PE, 1, TRIM_W, 1);

// Background rock pillars, well below the track so they never hide it. Their
// feet dissolve into the mist.
const spireGeo = pillarGeometry();
fadeDown(spireGeo, 4, -4, 0.45);
const spireMesh = new THREE.InstancedMesh(
  spireGeo,
  addHeightMist(
    new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, map: rock.map, bumpMap: rock.bump, bumpScale: 5, roughness: 0.95, metalness: 0 }),
    -4.2,
    -9.5,
  ),
  MAX_SPIRES,
);
spireMesh.receiveShadow = true;
spireMesh.frustumCulled = false;
for (let i = 0; i < MAX_SPIRES; i++) {
  spireMesh.setMatrixAt(i, ZERO);
  spireMesh.setColorAt(i, col.setHex(0xffffff));
}
scene.add(spireMesh);
let spireNext = 0;

function addSpire(x, z, hex) {
  const side = rand() < 0.5 ? -1 : 1;
  const lat = side * (4.6 + rand() * 5.5) * 0.707;
  const fwd = (rand() - 0.5) * 3;
  const sc = 0.7 + rand() * 0.9;
  const topY = -1.2 - rand() * 3.5;
  v3a.set(x - lat + fwd, topY - 4 * sc, z + lat + fwd);
  v3b.set(sc * (0.7 + rand() * 0.6), sc, sc * (0.7 + rand() * 0.6));
  m4.compose(v3a, qSpin.setFromAxisAngle(AX_Y, rand() * 6.283), v3b);
  spireMesh.setMatrixAt(spireNext, m4);
  spireMesh.setColorAt(spireNext, col.setHex(hex));
  spireNext = (spireNext + 1) % MAX_SPIRES;
  spireMesh.instanceMatrix.needsUpdate = true;
  spireMesh.instanceColor.needsUpdate = true;
}
const plat = { alive: true, falling: false, y: 0, vy: 0 };

const gemGeo = new THREE.OctahedronGeometry(0.2);
const gemMat = new THREE.MeshStandardMaterial({ color: 0x0fc4aa, emissive: 0x00b396, emissiveIntensity: 1.5, roughness: 0.18, metalness: 0.1, envMapIntensity: 0.9, flatShading: true });
const freeGems = [];
for (let i = 0; i < MAX_GEMS; i++) {
  const g = new THREE.Mesh(gemGeo, gemMat);
  g.visible = false;
  g.castShadow = true;
  g.scale.set(1, 1.35, 1);
  scene.add(g);
  freeGems.push(g);
}

// Power-up pickups: one of each kind can be on the track at a time.
const pickMeshes = {
  shield: new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), null),
  double: new THREE.Mesh(new THREE.OctahedronGeometry(0.22), null),
  slow: new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.06, 10, 24), null),
};
for (const k of Object.keys(pickMeshes)) {
  const m = pickMeshes[k];
  m.material = new THREE.MeshStandardMaterial({ color: POWERS[k].colour, emissive: POWERS[k].colour, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.3 });
  m.castShadow = true;
  m.visible = false;
  m.userData.free = true;
  scene.add(m);
}

// A small flag marks how far the best run got.
const flag = new THREE.Group();
{
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.95, 8), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, metalness: 0.8, roughness: 0.3 }));
  pole.position.y = 0.475;
  pole.castShadow = true;
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.02), new THREE.MeshStandardMaterial({ color: 0xffc83c, emissive: 0xb07a00, emissiveIntensity: 0.6, roughness: 0.6 }));
  cloth.position.set(0.17, 0.83, 0);
  cloth.castShadow = true;
  flag.add(pole, cloth);
  flag.rotation.y = -Math.PI / 4;
  flag.visible = false;
  scene.add(flag);
}
let flagStep = 0;
let flagPassed = false;

// Light trail behind the ball.
const MAX_TRAIL = 18;
const trailMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
const trailMesh = new THREE.InstancedMesh(unitBox, trailMat, MAX_TRAIL);
trailMesh.frustumCulled = false;
trailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
const trail = [];
for (let i = 0; i < MAX_TRAIL; i++) {
  trail.push({ life: 0, x: 0, y: 0, z: 0 });
  trailMesh.setMatrixAt(i, ZERO);
}
scene.add(trailMesh);
let trailNext = 0;
let trailT = 0;

const partMesh = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.09, 0.09, 0.09),
  new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
  MAX_PARTS,
);
partMesh.frustumCulled = false;
partMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scene.add(partMesh);
const parts = [];
for (let i = 0; i < MAX_PARTS; i++) {
  parts.push({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 });
  partMesh.setMatrixAt(i, ZERO);
  partMesh.setColorAt(i, col.setHex(0xffffff));
}
let partNext = 0;

function burst(x, y, z, n, hex) {
  for (let i = 0; i < n; i++) {
    const p = parts[partNext];
    partMesh.setColorAt(partNext, col.setHex(hex));
    partNext = (partNext + 1) % MAX_PARTS;
    p.life = 0.5 + rand() * 0.2;
    p.x = x;
    p.y = y;
    p.z = z;
    const a = rand() * Math.PI * 2;
    const s = 1 + rand() * 1.6;
    p.vx = Math.cos(a) * s;
    p.vz = Math.sin(a) * s;
    p.vy = 2.2 + rand() * 1.8;
  }
  partMesh.instanceColor.needsUpdate = true;
}

// ---------------------------------------------------------------- ball

const ballGroup = new THREE.Group();
const ballSpin = new THREE.Group();
ballGroup.add(ballSpin);
scene.add(ballGroup);

const bubble = new THREE.Mesh(
  new THREE.SphereGeometry(BALL_R * 1.5, 24, 16),
  new THREE.MeshBasicMaterial({ color: 0x6ec3ff, transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false }),
);
bubble.visible = false;
ballGroup.add(bubble);

const shadow = new THREE.Mesh(
  new THREE.CircleGeometry(BALL_R * 0.95, 20),
  new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }),
);
shadow.rotation.x = -Math.PI / 2;
scene.add(shadow);

function band(opts, tilt) {
  const t = new THREE.Mesh(new THREE.TorusGeometry(BALL_R * 0.97, BALL_R * 0.13, 10, 40), new THREE.MeshStandardMaterial(opts));
  t.rotation.set(tilt, Math.PI / 4, 0);
  return t;
}

function buildBall(i) {
  while (ballSpin.children.length) {
    const c = ballSpin.children[0];
    ballSpin.remove(c);
    c.geometry.dispose();
    c.material.dispose();
  }
  ballSpin.quaternion.identity();
  const std = (opts) => new THREE.MeshStandardMaterial(opts);
  const sphere = (opts) => new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 36, 24), std(opts));
  if (i === 1) {
    // Ember: brushed copper with a dark iron band.
    ballSpin.add(sphere({ color: 0xff7a35, metalness: 1, roughness: 0.3, emissive: 0x5a1400, emissiveIntensity: 0.5 }));
    ballSpin.add(band({ color: 0x2a211c, metalness: 0.9, roughness: 0.45 }, 0));
  } else if (i === 2) {
    // Mint: a cut emerald.
    ballSpin.add(
      new THREE.Mesh(
        new THREE.IcosahedronGeometry(BALL_R * 1.06, 0),
        std({ color: 0x25d99c, metalness: 0.1, roughness: 0.04, emissive: 0x06503a, emissiveIntensity: 0.6, envMapIntensity: 2, flatShading: true }),
      ),
    );
  } else if (i === 3) {
    // Cobalt: lacquered blue with chrome rings.
    ballSpin.add(sphere({ color: 0x1840d8, metalness: 0.55, roughness: 0.14 }));
    ballSpin.add(band({ color: 0xffffff, metalness: 1, roughness: 0.08 }, 0));
    ballSpin.add(band({ color: 0xffffff, metalness: 1, roughness: 0.08 }, Math.PI / 2));
  } else if (i === 4) {
    // Aurum: hammered gold.
    ballSpin.add(
      new THREE.Mesh(
        new THREE.IcosahedronGeometry(BALL_R * 1.03, 1),
        std({ color: 0xffc04a, metalness: 1, roughness: 0.2, envMapIntensity: 1.4, flatShading: true }),
      ),
    );
    ballSpin.add(band({ color: 0x8a5a14, metalness: 1, roughness: 0.35 }, 0));
  } else if (i === 5) {
    // Onyx: polished black stone with a gold band.
    ballSpin.add(sphere({ color: 0x0c0c10, metalness: 0.4, roughness: 0.06, envMapIntensity: 1.6 }));
    ballSpin.add(band({ color: 0xffc04a, metalness: 1, roughness: 0.2 }, 0));
  } else if (i === 6) {
    // Rose: satin rose gold.
    ballSpin.add(sphere({ color: 0xf2a08c, metalness: 1, roughness: 0.28 }));
    ballSpin.add(band({ color: 0xfff1ea, metalness: 0.2, roughness: 0.2 }, Math.PI / 2));
  } else if (i === 7) {
    // Frost: a cut block of ice.
    ballSpin.add(
      new THREE.Mesh(
        new THREE.DodecahedronGeometry(BALL_R * 1.05, 0),
        std({ color: 0xcdf3ff, metalness: 0.05, roughness: 0.03, emissive: 0x2a6a80, emissiveIntensity: 0.5, envMapIntensity: 2.2, flatShading: true }),
      ),
    );
  } else if (i === 8) {
    // Plasma: a glowing core inside dark rings.
    ballSpin.add(sphere({ color: 0xff3cf0, emissive: 0xff2ad8, emissiveIntensity: 1.6, roughness: 0.3, metalness: 0 }));
    ballSpin.add(band({ color: 0x1a1024, metalness: 0.8, roughness: 0.3 }, 0));
    ballSpin.add(band({ color: 0x1a1024, metalness: 0.8, roughness: 0.3 }, Math.PI / 2));
  } else if (i === 9) {
    // Mirror: faceted chrome.
    ballSpin.add(
      new THREE.Mesh(
        new THREE.IcosahedronGeometry(BALL_R * 1.04, 1),
        std({ color: 0xffffff, metalness: 1, roughness: 0.03, envMapIntensity: 1.8, flatShading: true }),
      ),
    );
  } else {
    // Pearl: glazed white ceramic with a red enamel band.
    ballSpin.add(sphere({ color: 0xf6f3ee, metalness: 0, roughness: 0.12, envMapIntensity: 1.2 }));
    ballSpin.add(band({ color: 0xd8262c, metalness: 0.2, roughness: 0.3 }, 0));
  }
  for (const c of ballSpin.children) c.castShadow = true;
  trailMat.color.setHex(BALLS[i].trail);
}

const AX_X = new THREE.Vector3(1, 0, 0);
const AX_Z = new THREE.Vector3(0, 0, 1);

// ---------------------------------------------------------------- game state

let lastT = 0;
let state = 'loading'; // loading | menu | ready | play | paused | falling | over
let resumed = false; // true when "ready" follows a pause rather than a fresh run
let hostPaused = false;

const ball = { x: 0, y: BALL_R, z: 0, dir: 0, vy: 0, air: false, airT: 0, airDur: 0, speed: SPEED_MIN, base: 0 };
let ballStep = 0;
let score = 0;
let streak = 0;
let runGems = 0;
let zoneK = 0;
let fallT = 0;
let overAt = 0;
let menuBall = 0;
let revived = false; // one revive per run
let runsSinceAd = 0;
let adToken = 0;
let doubled = false; // the double-gems ad was used this run
let shieldOn = false;
let doubleT = 0;
let slowT = 0;
let runPerfects = 0;
let runMaxStreak = 0;
let runPowers = 0;
const counted = { steps: 0, powers: 0, runs: 0 }; // what missions already got from this run // invalidates an ad result the player no longer waits for

const tiles = new Map(); // step -> tile
const gen = { x: 1, z: 0, dir: 0, left: 0, step: 1, idx: 0, len: 0, kind: '', padAt: 0, ghost: 0, calm: 0, first: true, pat: 'mix', patLeft: 0, patA: 3, patB: 3, patI: 0, h: 0, hTo: 0 };

const focus = { f: 0, l: 0 }; // camera focus in forward / lateral coordinates
let zoom = 2.2;

// Which look each stage of a run gets. Shuffled for every run, so runs start in
// different places; the obstacles still arrive in the same teaching order.
let themeOrder = ZONES.map((_, i) => i);

// Random source for the track. Normally Math.random; the daily challenge swaps
// in a seeded one so everyone gets the same track that day.
let grand = rand;
const grandInt = (a, b) => a + Math.floor(grand() * (b - a + 1));
let mode = 'normal'; // normal | daily

function zoneInfo(step) {
  const k = Math.floor(Math.max(0, step - START_STEP) / ZONE_LEN);
  return { k, zone: k % 3, look: themeOrder[k % themeOrder.length], lap: Math.floor(k / 3) };
}

function startRunSegment() {
  if (gen.first) {
    gen.first = false;
    gen.len = 5;
    gen.kind = '';
  } else {
    gen.dir = 1 - gen.dir;
    const zi = zoneInfo(gen.step + 1);
    const boost = Math.min(1.6, 1 + zi.lap * 0.3);
    let len;
    let kind = '';
    if (zi.zone === 0) {
      len = zi.lap === 0 ? grandInt(3, 7) : grandInt(2, 6);
      if (zi.lap > 0 && grand() < 0.18 * boost) kind = 'narrow';
    } else if (zi.zone === 1) {
      len = grandInt(2, 6);
      const r = grand();
      if (r < 0.26 * boost) kind = 'pad';
      else if (r < 0.26 * boost + 0.3 * boost) kind = 'narrow';
    } else {
      len = grandInt(2, 5);
      const r = grand();
      if (r < 0.14 * boost) kind = 'pad';
      else if (r < 0.14 * boost + 0.16 * boost) kind = 'narrow';
      if (gen.ghost === 0 && gen.calm <= 0 && grand() < 0.4 * boost) {
        gen.ghost = grandInt(3, 6);
        gen.calm = 3;
      }
    }
    // Keep the first tiles of every zone plain so a new obstacle is never a surprise.
    const into = (gen.step + 1 - START_STEP) % ZONE_LEN;
    if (into < 5) kind = '';
    if (gen.ghost > 0 && kind === 'narrow') kind = '';
    if (kind === 'pad') {
      len = grandInt(6, 7);
      gen.padAt = grandInt(1, 2);
      gen.ghost = 0;
    }
    if (kind === 'narrow') len = Math.max(len, 3);

    // Path shapes. Every few segments the track changes character, so no two
    // runs trace the same road: quick staircases, long sweeps, steady rhythms
    // and wide gem bridges, mixed in a random order.
    if (gen.patLeft <= 0) {
      const r = grand();
      const prev = gen.pat;
      let pat = r < 0.34 ? 'mix' : r < 0.52 ? 'stairs' : r < 0.68 ? 'long' : r < 0.86 ? 'rhythm' : 'bonus';
      if (pat === prev) pat = 'mix';
      gen.pat = pat;
      gen.patI = 0;
      // Each new shape also climbs or descends to a new level.
      if (into >= 5) gen.hTo = [0, 0.45, 0.9, 1.35, 1.8][grandInt(0, 4)];
      if (pat === 'mix') gen.patLeft = grandInt(3, 6);
      else if (pat === 'stairs') gen.patLeft = grandInt(4, 8);
      else if (pat === 'long') gen.patLeft = grandInt(2, 3);
      else if (pat === 'bonus') gen.patLeft = 1;
      else {
        gen.patLeft = grandInt(4, 6);
        const pair = [[2, 4], [3, 3], [2, 5], [4, 4], [3, 5]][grandInt(0, 4)];
        gen.patA = pair[0];
        gen.patB = pair[1];
      }
    }
    gen.patLeft--;
    if (kind !== 'pad' && into >= 5) {
      if (gen.pat === 'stairs') {
        len = 2;
        kind = '';
      } else if (gen.pat === 'long') {
        len = grandInt(6, 9);
      } else if (gen.pat === 'rhythm') {
        len = gen.patI++ % 2 ? gen.patB : gen.patA;
        kind = '';
      } else if (gen.pat === 'bonus' && gen.ghost === 0) {
        len = grandInt(5, 7);
        kind = 'wide';
      }
    }
    gen.len = len;
    gen.kind = kind;
    gen.calm--;
  }
  gen.left = gen.len;
  gen.idx = 0;
}

function genNext() {
  if (gen.left === 0) startRunSegment();
  if (gen.dir === 0) gen.x++;
  else gen.z++;
  gen.step++;
  const i = gen.idx++;
  gen.left--;

  // The track climbs and descends in shallow steps. Launch pads stay level.
  if (gen.kind !== 'pad') gen.h += clamp(gen.hTo - gen.h, -STEP_H, STEP_H);

  let type = 'n';
  let sx = 1;
  let sz = 1;
  if (gen.kind === 'pad') {
    if (i === gen.padAt) type = 'pad';
    else if (i === gen.padAt + 1) return; // the gap
  } else if (gen.kind === 'narrow' && i < gen.len - 1) {
    type = 'narrow';
    if (gen.dir === 0) sz = NARROW;
    else sx = NARROW;
  } else if (gen.kind === 'wide' && i < gen.len - 1) {
    type = 'wide';
    if (gen.dir === 0) sz = WIDE;
    else sx = WIDE;
  }
  let ghost = false;
  if (gen.ghost > 0 && type === 'n') {
    ghost = true;
    gen.ghost--;
  }
  if (!freeInst.length) return;

  const zi = zoneInfo(gen.step);
  const Z = ZONES[zi.look];
  let hex = Z.top;
  if (type === 'pad') hex = COL_PAD;
  else if (ghost) hex = COL_GHOST;
  if (gen.step % 3 === 0) addSpire(gen.x, gen.z, Z.spire);

  const t = {
    step: gen.step,
    gx: gen.x,
    gz: gen.z,
    sx,
    sz,
    type,
    ghost,
    gs: 1,
    inst: freeInst.pop(),
    y: -2.5,
    h: gen.h,
    rise: 0,
    vy: 0,
    falling: false,
    gem: null,
    pick: null,
    flag: false,
    turned: false,
    used: false,
    open: [true, true, true, true], // -X, +X, -Z, +Z
  };
  // Join this tile to the one before it (or to the start platform).
  const prev = tiles.get(gen.step - 1);
  if (prev || gen.step === START_STEP) t.open[gen.dir === 0 ? 0 : 2] = false;
  if (prev) prev.open[gen.dir === 0 ? 1 : 3] = false;
  tileMesh.setColorAt(t.inst, col.setHex(hex));
  tileMesh.instanceColor.needsUpdate = true;
  col.setHex(type === 'pad' ? 0xffffff : Z.trim);
  for (let k = 0; k < 4; k++) trimMesh.setColorAt(t.inst * 4 + k, col);
  trimMesh.instanceColor.needsUpdate = true;
  const gemHere = type === 'wide' ? gen.idx % 2 === 0 : type === 'n' && !ghost && gen.step > START_STEP + 4 && grand() < 0.14;
  if (gemHere && freeGems.length) {
    t.gem = freeGems.pop();
    t.gem.visible = true;
    t.gem.rotation.y = grand() * 6;
  }
  const plain = type === 'n' && !ghost;
  // Both rolls are always drawn, so the seeded daily track never depends on
  // what happens to be on screen.
  const pickRoll = grand();
  const kindRoll = grand();
  if (plain && !t.gem && gen.step > START_STEP + 18 && pickRoll < 0.03) {
    const kinds = Object.keys(pickMeshes).filter((k) => pickMeshes[k].userData.free);
    if (kinds.length) {
      const kind = kinds[Math.floor(kindRoll * kinds.length)];
      pickMeshes[kind].userData.free = false;
      pickMeshes[kind].visible = true;
      t.pick = kind;
    }
  }
  if (flagStep && gen.step >= flagStep && plain && !flag.visible) {
    flagStep = gen.step;
    flag.visible = true;
    t.flag = true;
  }
  tiles.set(t.step, t);
}

function dropPick(t) {
  if (!t.pick) return;
  pickMeshes[t.pick].visible = false;
  pickMeshes[t.pick].userData.free = true;
  t.pick = null;
}

function removeTile(t) {
  tileMesh.setMatrixAt(t.inst, ZERO);
  for (let k = 0; k < 4; k++) trimMesh.setMatrixAt(t.inst * 4 + k, ZERO);
  freeInst.push(t.inst);
  if (t.gem) {
    t.gem.visible = false;
    freeGems.push(t.gem);
    t.gem = null;
  }
  dropPick(t);
  if (t.flag) flag.visible = false;
  tiles.delete(t.step);
}

let shuffleThemes = false; // the very first scene always shows the first look

function resetRun() {
  for (const t of Array.from(tiles.values())) removeTile(t);
  Object.assign(gen, { x: 1, z: 0, dir: 0, left: 0, step: 1, idx: 0, len: 0, kind: '', padAt: 0, ghost: 0, calm: 0, first: true, pat: 'mix', patLeft: randInt(2, 4), patI: 0, h: 0, hTo: 0 });
  Object.assign(ball, { x: 0, y: BALL_R, z: 0, dir: 0, vy: 0, air: false, airT: 0, airDur: 0, speed: SPEED_MIN, base: 0 });
  Object.assign(plat, { alive: true, falling: false, y: 0, vy: 0 });
  platform.visible = true;
  for (let i = 0; i < MAX_SPIRES; i++) spireMesh.setMatrixAt(i, ZERO);
  spireMesh.instanceMatrix.needsUpdate = true;
  spireNext = 0;
  ballStep = 0;
  score = 0;
  streak = 0;
  runGems = 0;
  zoneK = 0;
  fallT = 0;
  resumed = false;
  revived = false;
  adToken++;
  doubled = false;
  shieldOn = false;
  doubleT = 0;
  slowT = 0;
  runPerfects = 0;
  runMaxStreak = 0;
  runPowers = 0;
  counted.steps = 0;
  counted.powers = 0;
  counted.runs = 0;
  flagStep = mode === 'normal' && data.bestStep > 12 ? data.bestStep : 0;
  flagPassed = false;
  flag.visible = false;
  for (const k of Object.keys(pickMeshes)) {
    pickMeshes[k].visible = false;
    pickMeshes[k].userData.free = true;
  }
  for (let i = 0; i < MAX_TRAIL; i++) {
    trail[i].life = 0;
    trailMesh.setMatrixAt(i, ZERO);
  }
  trailMesh.instanceMatrix.needsUpdate = true;
  grand = mode === 'daily' ? meta.seeded(meta.today() * 977 + 13) : rand;
  themeOrder = ZONES.map((_, i) => i);
  if (shuffleThemes || mode === 'daily') {
    for (let i = themeOrder.length - 1; i > 0; i--) {
      const j = grandInt(0, i);
      [themeOrder[i], themeOrder[j]] = [themeOrder[j], themeOrder[i]];
    }
  }
  platMat.color.setHex(ZONES[themeOrder[0]].top);
  platTrimMat.color.setHex(ZONES[themeOrder[0]].trim);
  setSky(themeOrder[0], true);
  sound.setZone(themeOrder[0] % 3);
  while (gen.step < GEN_AHEAD) genNext();
  // Tiles present at the start are already in place.
  for (const t of tiles.values()) {
    t.rise = 1;
    t.y = 0;
  }
  ballSpin.quaternion.identity();
  focus.f = 0;
  focus.l = 0;
  updateHud(true);
}

const PLAT = { plat: true };

// Returns the tile (or the start platform) under the point, or null.
function tileUnder(x, z) {
  if (plat.alive && !plat.falling && Math.abs(x) <= 1.5 + EDGE_MARGIN && Math.abs(z) <= 1.5 + EDGE_MARGIN) return PLAT;
  const s = Math.round(x) + Math.round(z);
  for (let k = 0; k < 3; k++) {
    const t = tiles.get(k === 0 ? s : k === 1 ? s - 1 : s + 1);
    if (
      t &&
      t.y > -0.4 &&
      Math.abs(x - t.gx) <= 0.5 * t.sx + EDGE_MARGIN &&
      Math.abs(z - t.gz) <= 0.5 * t.sz + EDGE_MARGIN
    ) {
      return t;
    }
  }
  return null;
}

// ---------------------------------------------------------------- UI

const sound = new Sound();
const ui = {
  hud: $('hud'),
  score: $('score'),
  streak: $('streak'),
  gemcount: $('gemcount'),
  banner: $('banner'),
  pop: $('pop'),
  hint: $('hint'),
  menu: $('menu'),
  pause: $('pause'),
  over: $('over'),
};
let shownScore = -1;
let shownGems = -1;
let shownStreak = -1;
let shownPower = '';

function updateHud(force) {
  if (force || shownScore !== score) {
    shownScore = score;
    ui.score.textContent = String(score);
  }
  if (force || shownGems !== data.gems) {
    shownGems = data.gems;
    ui.gemcount.textContent = String(data.gems);
  }
  if (force || shownStreak !== streak) {
    shownStreak = streak;
    ui.streak.textContent = streak >= 2 ? 'Perfect x' + streak : '';
  }
  let pw = '';
  if (shieldOn) pw = 'Shield';
  if (doubleT > 0) pw += (pw ? ' · ' : '') + '2x Gems ' + Math.ceil(doubleT) + 's';
  if (slowT > 0) pw += (pw ? ' · ' : '') + 'Slow ' + Math.ceil(slowT) + 's';
  if (force || pw !== shownPower) {
    shownPower = pw;
    $('power').textContent = pw;
  }
}

function replay(el, text) {
  el.textContent = text;
  el.classList.remove('show');
  void el.offsetWidth; // restart the CSS animation
  el.classList.add('show');
}

function show(el, on) {
  el.classList.toggle('hidden', !on);
}

function setState(s) {
  state = s;
  show(ui.menu, s === 'menu');
  show(ui.pause, s === 'paused');
  show(ui.over, s === 'over');
  show(ui.hud, s === 'ready' || s === 'play' || s === 'falling' || s === 'paused');
  show(ui.hint, s === 'ready');
  if (s !== 'menu') {
    show($('goals'), false);
    show($('gift'), false);
  }
  if (s === 'ready') {
    if (resumed) ui.hint.textContent = 'Tap to continue';
    else ui.hint.textContent = mode === 'daily' ? 'Daily: score ' + meta.dailyState(data).target + ' · Tap to start' : 'Tap to start';
  }
}

function gemIcon() {
  const s = document.createElement('span');
  s.className = 'gem';
  return s;
}

function refreshMenu() {
  $('menuBest').textContent = String(data.best);
  $('menuGems').textContent = String(data.gems);
  $('btnGoals').classList.toggle('alert', !meta.dailyState(data).done);
  const b = BALLS[menuBall];
  const owned = data.owned.includes(menuBall);
  $('ballName').textContent = b.name;
  const status = $('ballStatus');
  const play = $('btnPlay');
  status.textContent = '';
  play.textContent = '';
  play.classList.remove('locked', 'cant');
  if (owned) {
    status.textContent = 'Ready to roll';
    play.textContent = 'Play';
  } else {
    status.append('Costs ' + b.price, gemIcon());
    if (data.gems >= b.price) {
      play.classList.add('locked');
      play.append('Unlock ' + b.price, gemIcon());
    } else {
      play.classList.add('cant');
      play.append('Need ' + (b.price - data.gems) + ' more', gemIcon());
    }
  }
}

function refreshToggles() {
  for (const el of document.querySelectorAll('.tglSfx')) {
    el.textContent = 'Sound FX: ' + (data.sfx ? 'On' : 'Off');
    el.classList.toggle('off', !data.sfx);
  }
  for (const el of document.querySelectorAll('.tglMusic')) {
    el.textContent = 'Music: ' + (data.music ? 'On' : 'Off');
    el.classList.toggle('off', !data.music);
  }
}

function pickBall(step) {
  menuBall = (menuBall + step + BALLS.length) % BALLS.length;
  buildBall(menuBall);
  if (data.owned.includes(menuBall) && data.ball !== menuBall) {
    data.ball = menuBall;
    save();
  }
  refreshMenu();
}

function overlayOpen() {
  return !$('goals').classList.contains('hidden') || !$('gift').classList.contains('hidden');
}

function line(parent, cls, text) {
  const el = document.createElement('div');
  el.className = cls;
  el.textContent = text;
  parent.append(el);
  return el;
}

function openGoals() {
  const ds = meta.dailyState(data);
  meta.fillMissions(data);
  $('dailyText').textContent = 'Score ' + ds.target + " on today's track";
  $('dailyStatus').textContent = ds.done ? 'Completed today' : 'Best today: ' + ds.best + ' · Reward ' + meta.DAILY_REWARD + ' gems';
  $('btnDaily').textContent = ds.done ? 'Play again' : 'Play daily';
  const list = $('missionList');
  list.textContent = '';
  for (const m of data.missions) {
    const row = line(list, 'mrow', '');
    line(row, 'mtext', meta.missionText(m));
    line(row, 'mprog', Math.min(m.p, m.n) + ' / ' + m.n + ' · +' + m.r);
  }
  show($('goals'), true);
}

function openGift() {
  const ls = meta.loginState(data);
  if (!ls.due) return;
  $('giftDay').textContent = 'Day ' + ls.streak + (ls.streak > 1 ? ' in a row' : '');
  $('giftAmt').textContent = '+' + ls.reward;
  show($('gift'), true);
}

function claimGift() {
  if (meta.claimLogin(data)) {
    save();
    sound.unlockJingle();
    burst(ball.x, ball.base + 0.5, ball.z, 14, 0xffd23f);
  }
  show($('gift'), false);
  refreshMenu();
}

function goMenu() {
  mode = 'normal';
  resetRun();
  menuBall = data.ball;
  buildBall(menuBall);
  refreshMenu();
  setState('menu');
  openGift();
}

function startDaily() {
  mode = 'daily';
  startRun();
}

function startRun() {
  buildBall(data.ball);
  resetRun();
  setState('ready');
}

function playPressed() {
  const b = BALLS[menuBall];
  if (data.owned.includes(menuBall)) {
    data.ball = menuBall;
    mode = 'normal';
    startRun();
  } else if (data.gems >= b.price) {
    data.gems -= b.price;
    data.owned.push(menuBall);
    data.ball = menuBall;
    save();
    sound.unlockJingle();
    burst(ball.x, ball.base + 0.5, ball.z, 14, 0xffd23f);
    refreshMenu();
  } else {
    sound.deny();
  }
}

function pauseGame() {
  if (state !== 'play' && state !== 'ready') return;
  setState('paused');
}

function resumeGame() {
  if (state !== 'paused') return;
  resumed = true;
  setState('ready');
}

function gameOver() {
  const isBest = score > data.best;
  const gap = data.best - score;
  if (isBest) data.best = score;
  if (mode === 'normal' && ballStep > data.bestStep) data.bestStep = ballStep;
  const steps = Math.max(0, ballStep - START_STEP);
  // A revived run reaches this twice, so running totals only get what is new.
  const done = meta.applyRun(data, {
    score,
    perfects: runPerfects,
    gems: runGems,
    zone: zoneK + 1,
    streak: runMaxStreak,
    steps: steps - counted.steps,
    powers: runPowers - counted.powers,
    runs: 1 - counted.runs,
  });
  counted.steps = steps;
  counted.powers = runPowers;
  counted.runs = 1;
  const notes = $('overNotes');
  notes.textContent = '';
  if (mode === 'daily') {
    const won = meta.finishDaily(data, score);
    const ds = meta.dailyState(data);
    if (won) line(notes, 'note good', 'Daily challenge complete! +' + won + ' gems');
    else if (ds.done) line(notes, 'note', 'Daily challenge already complete');
    else line(notes, 'note', ds.target - score + ' more for the daily target');
  } else if (!isBest && gap > 0 && gap <= Math.max(10, data.best * 0.3)) {
    line(notes, 'note', 'Only ' + gap + ' more to beat your best');
  }
  for (const m of done) line(notes, 'note good', 'Mission done: ' + m.text + ' +' + m.reward);
  save();
  sdk.sendScore(score);
  $('overTitle').textContent = isBest && score > 0 ? 'New best!' : mode === 'daily' ? 'Daily run over' : 'Run over';
  $('overScore').textContent = String(score);
  $('overBest').textContent = String(data.best);
  $('overGems').textContent = String(runGems);
  const rv = $('btnRevive');
  rv.classList.remove('busy');
  show(rv, sdk.adsAvailable && !revived && score >= 5);
  const db = $('btnDouble');
  db.classList.remove('busy');
  db.textContent = 'Watch ad: double gems (+' + runGems + ')';
  show(db, sdk.adsAvailable && !doubled && runGems > 0);
  runsSinceAd++;
  overAt = performance.now();
  setState('over');
}

function doublePressed() {
  const db = $('btnDouble');
  if (db.classList.contains('busy')) return;
  db.classList.add('busy');
  const token = ++adToken;
  const amount = runGems;
  sdk.requestRewardedAd('double-gems').then((earned) => {
    if (token !== adToken || state !== 'over') return;
    db.classList.remove('busy');
    show(db, false);
    if (!earned) {
      sound.deny();
      return;
    }
    doubled = true;
    data.gems += amount;
    save();
    $('overGems').textContent = String(amount * 2);
    sound.unlockJingle();
  });
}

// Puts the ball back on the track just ahead of where it fell.
function placeOnTrack() {
  let spot = null;
  for (let st = ballStep + 1; st < ballStep + 12 && !spot; st++) {
    const t = tiles.get(st);
    const n = tiles.get(st + 1);
    if (t && n && t.type === 'n' && !t.falling && n.type !== 'pad') spot = { t, n };
  }
  if (!spot) return false;
  Object.assign(ball, { x: spot.t.gx, y: BALL_R, base: spot.t.h, z: spot.t.gz, vy: 0, air: false, dir: spot.n.gx > spot.t.gx ? 0 : 1 });
  ballStep = spot.t.step;
  streak = 0;
  return true;
}

function revive() {
  if (!placeOnTrack()) return false;
  revived = true;
  resumed = true;
  setState('ready');
  return true;
}

function revivePressed() {
  const rv = $('btnRevive');
  if (rv.classList.contains('busy')) return;
  rv.classList.add('busy');
  const token = ++adToken;
  sdk.requestRewardedAd('revive').then((earned) => {
    if (token !== adToken || state !== 'over') return;
    rv.classList.remove('busy');
    show(rv, false);
    if (!earned || !revive()) sound.deny();
  });
}

// An interstitial may show between runs, never during one and not every time.
function betweenRuns(next) {
  if (!sdk.adsAvailable || runsSinceAd < 3) {
    next();
    return;
  }
  runsSinceAd = 0;
  const token = ++adToken;
  let done = false;
  const go = () => {
    if (done || token !== adToken) return;
    done = true;
    next();
  };
  sdk.requestInterstitialAd().then(go);
  window.setTimeout(go, 4000);
}

// ---------------------------------------------------------------- input

function tap() {
  sound.unlock();
  if (state === 'ready') {
    lastT = 0; // the wait on this screen is not a frame gap
    setState('play');
    return;
  }
  if (state !== 'play' || ball.air) return;
  const t = tileUnder(ball.x, ball.z);
  const nd = 1 - ball.dir;
  if (t && t !== PLAT) {
    const nx = tiles.get(t.step + 1);
    const corner = nx && (nd === 0 ? nx.gx === t.gx + 1 : nx.gz === t.gz + 1);
    if (corner && !t.turned) {
      t.turned = true;
      score++;
      const off = Math.abs(ball.dir === 0 ? ball.x - t.gx : ball.z - t.gz);
      if (off <= PERFECT) {
        streak++;
        runPerfects++;
        runMaxStreak = Math.max(runMaxStreak, streak);
        const bonus = Math.min(streak, 5);
        score += bonus;
        let text = 'Perfect +' + bonus;
        if (streak % 5 === 0) {
          data.gems += 3;
          runGems += 3;
          text = 'Streak! +3 gems';
        }
        replay(ui.pop, text);
        sound.perfect(streak);
        burst(ball.x, ball.base + 0.3, ball.z, 5, 0xffffff);
      } else {
        streak = 0;
        sound.turn();
      }
    } else {
      sound.turn();
    }
  } else {
    sound.turn();
  }
  ball.dir = nd;
}

window.addEventListener('pointerdown', (e) => {
  if (e.target instanceof Element && e.target.closest('button, .panel')) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  tap();
});
window.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key;
  const action = k === ' ' || k === 'Enter' || k === 'ArrowUp' || k === 'ArrowDown';
  const side = k === 'ArrowLeft' || k === 'ArrowRight';
  // A focused button handles Space and Enter itself.
  if ((k === ' ' || k === 'Enter') && e.target instanceof HTMLButtonElement) return;
  if (k === 'Escape') {
    // Never preventDefault on Escape.
    if (state === 'play' || state === 'ready') pauseGame();
    else if (state === 'paused') resumeGame();
    return;
  }
  if (k === 'p' || k === 'P') {
    if (state === 'paused') resumeGame();
    else pauseGame();
    return;
  }
  if (!action && !side) return;
  e.preventDefault();
  if (state === 'menu') {
    sound.unlock();
    if (overlayOpen()) {
      if (action && !$('gift').classList.contains('hidden')) claimGift();
      return;
    }
    if (side) pickBall(k === 'ArrowLeft' ? -1 : 1);
    else if (action) playPressed();
  } else if (state === 'ready' || state === 'play') {
    tap();
  } else if (state === 'paused') {
    if (action) resumeGame();
  } else if (state === 'over') {
    if (action && performance.now() - overAt > 450) betweenRuns(startRun);
  }
});

function onClick(id, fn) {
  $(id).addEventListener('click', (e) => {
    e.currentTarget.blur();
    sound.unlock();
    sound.click();
    fn();
  });
}
onClick('btnPlay', playPressed);
onClick('btnPrev', () => pickBall(-1));
onClick('btnNext', () => pickBall(1));
onClick('btnPause', pauseGame);
onClick('btnResume', resumeGame);
onClick('btnRestart', startRun);
onClick('btnHomeP', goMenu);
onClick('btnAgain', () => betweenRuns(startRun));
onClick('btnHomeO', () => betweenRuns(goMenu));
onClick('btnRevive', revivePressed);
onClick('btnDouble', doublePressed);
onClick('btnGoals', openGoals);
onClick('btnGoalsClose', () => show($('goals'), false));
onClick('btnDaily', startDaily);
onClick('btnClaim', claimGift);
for (const el of document.querySelectorAll('.tglSfx')) {
  el.addEventListener('click', () => {
    el.blur();
    data.sfx = !data.sfx;
    sound.unlock();
    sound.setSfx(data.sfx);
    sound.click();
    refreshToggles();
    save();
  });
}
for (const el of document.querySelectorAll('.tglMusic')) {
  el.addEventListener('click', () => {
    el.blur();
    data.music = !data.music;
    sound.unlock();
    sound.setMusic(data.music);
    sound.click();
    refreshToggles();
    save();
  });
}

// ---------------------------------------------------------------- simulation

function stepBall(dt) {
  const dist = Math.max(0, ballStep - START_STEP);
  ball.speed = SPEED_MIN + (SPEED_MAX - SPEED_MIN) * (1 - Math.exp(-dist / SPEED_RAMP));
  // Timers hold while the ball is in the air, so a hop always lands where it was aimed.
  if (!ball.air) {
    if (slowT > 0) slowT = Math.max(0, slowT - dt);
    if (doubleT > 0) doubleT = Math.max(0, doubleT - dt);
  }
  const eff = ball.speed * (slowT > 0 ? SLOW_FACTOR : 1);
  const d = eff * dt;
  if (ball.dir === 0) {
    ball.x += d;
    ballSpin.rotateOnWorldAxis(AX_Z, -d / BALL_R);
  } else {
    ball.z += d;
    ballSpin.rotateOnWorldAxis(AX_X, d / BALL_R);
  }
  ballStep = Math.max(ballStep, Math.round(ball.x) + Math.round(ball.z));

  if (ball.air) {
    ball.airT += dt;
    const p = ball.airT / ball.airDur;
    if (p >= 1) {
      ball.air = false;
      ball.y = BALL_R;
    } else {
      ball.y = BALL_R + Math.sin(p * Math.PI) * 0.95;
      return;
    }
  }

  const t = tileUnder(ball.x, ball.z);
  if (!t && shieldOn) {
    // The shield catches one fall and sets the ball down a little further on.
    shieldOn = false;
    if (placeOnTrack()) {
      replay(ui.pop, 'Shield saved you!');
      sound.hop();
      burst(ball.x, ball.base + 0.4, ball.z, 12, POWERS.shield.colour);
      return;
    }
  }
  if (!t) {
    state = 'falling';
    setState('falling');
    fallT = 0;
    ball.vy = 0;
    streak = 0;
    sound.fall();
    return;
  }
  ball.base += ((t === PLAT ? 0 : t.h) - ball.base) * Math.min(1, dt * 22);
  if (t === PLAT) return;

  if (t.type === 'pad' && !t.used) {
    const along = ball.dir === 0 ? ball.x - t.gx : ball.z - t.gz;
    if (along >= 0) {
      t.used = true;
      ball.air = true;
      ball.airT = 0;
      // Land on the centre of the tile after the gap.
      ball.airDur = (2 - along) / eff;
      sound.hop();
      burst(ball.x, ball.base + 0.2, ball.z, 6, COL_PAD);
    }
  }
  if (t.gem && Math.hypot(ball.x - t.gx, ball.z - t.gz) < 0.62) {
    burst(t.gx, t.h + 0.5, t.gz, 7, 0x8ffff0);
    t.gem.visible = false;
    freeGems.push(t.gem);
    t.gem = null;
    const worth = doubleT > 0 ? 2 : 1;
    data.gems += worth;
    runGems += worth;
    sound.gem();
  }
  if (t.pick && Math.hypot(ball.x - t.gx, ball.z - t.gz) < 0.62) {
    const kind = t.pick;
    dropPick(t);
    runPowers++;
    if (kind === 'shield') shieldOn = true;
    else if (kind === 'double') doubleT = DOUBLE_TIME;
    else slowT = SLOW_TIME;
    replay(ui.pop, POWERS[kind].name + '!');
    sound.unlockJingle();
    burst(t.gx, t.h + 0.55, t.gz, 10, POWERS[kind].colour);
  }
  if (flagStep && !flagPassed && ballStep > flagStep) {
    flagPassed = true;
    replay(ui.pop, 'New distance record!');
  }
}

function update(dt, now) {
  if (state === 'play') {
    // Two sub-steps keep edge checks accurate at top speed on slow frames.
    stepBall(dt / 2);
    if (state === 'play') stepBall(dt / 2);

    while (gen.step < ballStep + GEN_AHEAD) genNext();

    const zi = zoneInfo(ballStep);
    if (zi.k !== zoneK) {
      zoneK = zi.k;
      setSky(zi.look);
      replay(ui.banner, 'Zone ' + (zi.k + 1) + ' · ' + ZONES[zi.look].name);
      sound.setZone(zi.look % 3);
      sound.zoneUp();
    }
    if (plat.alive && !plat.falling && ballStep > 5) plat.falling = true;
    updateHud(false);
  } else if (state === 'falling') {
    fallT += dt;
    ball.vy -= 24 * dt;
    ball.y += ball.vy * dt;
    const d = ball.speed * 0.8 * dt;
    if (ball.dir === 0) ball.x += d;
    else ball.z += d;
    if (fallT > 0.95) gameOver();
  } else if (state === 'menu') {
    ballSpin.rotateOnWorldAxis(AX_X, dt * 1.1);
    ballSpin.rotateOnWorldAxis(AX_Z, -dt * 0.7);
  }

  // Tiles
  const moving = state === 'play' || state === 'falling';
  for (const t of tiles.values()) {
    if (t.rise < 1) {
      t.rise = Math.min(1, t.rise + dt / 0.32);
      const e = 1 - t.rise;
      t.y = -2.5 * e * e;
    }
    if (moving && !t.falling && t.step <= ballStep - 3) t.falling = true;
    if (t.falling) {
      t.vy += 18 * dt;
      t.y -= t.vy * dt;
      if (t.y < -10) {
        removeTile(t);
        continue;
      }
    }
    if (t.ghost) {
      const target = clamp((t.step - ballStep - 2) / 3, 0, 1);
      const want = lerp(0.24, 1, target);
      t.gs += (want - t.gs) * Math.min(1, dt * 10);
    }
    const top = t.y + t.h;
    v3a.set(t.gx, top, t.gz);
    v3b.set(t.sx * t.gs, 1 + t.h / TILE_H, t.sz * t.gs);
    m4.compose(v3a, qId, v3b);
    tileMesh.setMatrixAt(t.inst, m4);
    const hx = 0.5 * t.sx * t.gs;
    const hz = 0.5 * t.sz * t.gs;
    const ty = top + TRIM_H / 2;
    const bi = t.inst * 4;
    for (let k = 0; k < 4; k++) {
      if (!t.open[k]) {
        trimMesh.setMatrixAt(bi + k, ZERO);
        continue;
      }
      if (k < 2) {
        v3a.set(t.gx + (k ? hx - TRIM_W / 2 : TRIM_W / 2 - hx), ty, t.gz);
        v3b.set(TRIM_W, TRIM_H, hz * 2);
      } else {
        v3a.set(t.gx, ty, t.gz + (k === 3 ? hz - TRIM_W / 2 : TRIM_W / 2 - hz));
        v3b.set(hx * 2, TRIM_H, TRIM_W);
      }
      m4.compose(v3a, qId, v3b);
      trimMesh.setMatrixAt(bi + k, m4);
    }
    if (t.gem) {
      t.gem.position.set(t.gx, top + 0.5 + Math.sin(now * 0.004 + t.step) * 0.06, t.gz);
      t.gem.rotation.y += dt * 2.4;
    }
    if (t.pick) {
      const pm = pickMeshes[t.pick];
      pm.position.set(t.gx, top + 0.55 + Math.sin(now * 0.005 + t.step) * 0.07, t.gz);
      pm.rotation.y += dt * 2;
      pm.rotation.x += dt * 1.1;
    }
    if (t.flag) flag.position.set(t.gx + 0.36, top, t.gz + 0.36);
  }
  tileMesh.instanceMatrix.needsUpdate = true;
  trimMesh.instanceMatrix.needsUpdate = true;

  if (plat.falling && plat.alive) {
    plat.vy += 18 * dt;
    plat.y -= plat.vy * dt;
    if (plat.y < -10) {
      plat.alive = false;
      platform.visible = false;
    }
  }
  platform.position.y = plat.y;

  // Particles
  for (let i = 0; i < MAX_PARTS; i++) {
    const p = parts[i];
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) {
      partMesh.setMatrixAt(i, ZERO);
      continue;
    }
    p.vy -= 9 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    const s = Math.min(1, p.life * 3);
    v3a.set(p.x, p.y, p.z);
    v3b.set(s, s, s);
    m4.compose(v3a, qId, v3b);
    partMesh.setMatrixAt(i, m4);
  }
  partMesh.instanceMatrix.needsUpdate = true;

  // Trail
  if (state === 'play' && !ball.air) {
    trailT -= dt;
    if (trailT <= 0) {
      trailT = 0.035;
      const tr = trail[trailNext];
      trailNext = (trailNext + 1) % MAX_TRAIL;
      tr.life = 0.45;
      tr.x = ball.x;
      tr.y = ball.base + 0.012;
      tr.z = ball.z;
    }
  }
  for (let i = 0; i < MAX_TRAIL; i++) {
    const tr = trail[i];
    if (tr.life <= 0) continue;
    tr.life -= dt;
    if (tr.life <= 0) {
      trailMesh.setMatrixAt(i, ZERO);
      continue;
    }
    const w = 0.2 * (tr.life / 0.45);
    v3a.set(tr.x, tr.y, tr.z);
    v3b.set(w, 0.012, w);
    m4.compose(v3a, qId, v3b);
    trailMesh.setMatrixAt(i, m4);
  }
  trailMesh.instanceMatrix.needsUpdate = true;
  bubble.visible = shieldOn && (state === 'play' || state === 'ready' || state === 'paused');

  // Ball and shadow
  const bob = state === 'menu' ? Math.sin(now * 0.003) * 0.05 + 0.05 : 0;
  ballGroup.position.set(ball.x, ball.y + ball.base + bob, ball.z);
  const lift = ball.y - BALL_R;
  shadow.visible = !realShadows && state !== 'falling' && state !== 'over';
  shadow.position.set(ball.x, ball.base + 0.012, ball.z);
  const ss = clamp(1 - lift * 0.5, 0.35, 1);
  shadow.scale.set(ss, ss, ss);

  // Light: ease towards the current zone, and keep the shadow area on the play field.
  blendAtmos(1 - Math.exp(-dt * 1.6));
  const sx0 = Math.round(focus.f - focus.l);
  const sz0 = Math.round(focus.f + focus.l);
  sun.target.position.set(sx0, 0, sz0);
  sun.position.set(sx0 + SUN_DIR.x * 34, SUN_DIR.y * 34, sz0 + SUN_DIR.z * 34);

  // Camera
  const lead = (state === 'menu' ? 0 : 0.24) * viewH;
  const tf = (ball.x + ball.z) / 2 + lead / 0.914;
  const tl = (ball.z - ball.x) / 2;
  const kf = 1 - Math.exp(-dt * 5);
  const kl = 1 - Math.exp(-dt * 2.6);
  focus.f += (tf - focus.f) * kf;
  focus.l += (tl - focus.l) * kl;
  camera.position.set(focus.f - focus.l + CAM_OFFSET.x, CAM_OFFSET.y, focus.f + focus.l + CAM_OFFSET.z);
  const tz = state === 'menu' ? 2.2 : 1;
  if (Math.abs(zoom - tz) > 0.001) {
    zoom += (tz - zoom) * (1 - Math.exp(-dt * 5));
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
  }
}

// ---------------------------------------------------------------- main loop

let raf = 0;
let slowFrames = 0;
let fastFrames = 0;

function frame(now) {
  raf = 0;
  if (hostPaused) return;
  raf = requestAnimationFrame(frame);
  if (window.innerWidth !== vw || window.innerHeight !== vh) resize();

  let dt = lastT ? (now - lastT) / 1000 : 0.016;
  lastT = now;
  // A long gap means the tab or app was in the background: pause instead of
  // letting the run continue blind.
  if (dt > 0.5 && state === 'play' && !(typeof __DEV__ !== 'undefined' && __DEV__ && window.__pd.noGapPause)) pauseGame();

  // Drop resolution on devices that cannot keep up.
  if (dt > 1 / 40 && dt < 0.2) {
    fastFrames = 0;
    if (++slowFrames > 50 && pixelRatio > 1) {
      pixelRatio = Math.max(1, pixelRatio - 0.5);
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(vw, vh, false);
      slowFrames = 0;
    } else if (slowFrames > 90 && realShadows) {
      // Still too slow at the lowest resolution: fall back to a simple blob shadow.
      realShadows = false;
      sun.castShadow = false;
      slowFrames = 0;
    }
  } else if (++fastFrames > 20) {
    slowFrames = 0;
  }

  dt = Math.min(dt, 1 / 24);
  if (state !== 'paused') update(dt, now);
  renderer.render(scene, camera);
}

function startLoop() {
  if (!raf && !hostPaused) {
    lastT = 0;
    raf = requestAnimationFrame(frame);
  }
}

// ---------------------------------------------------------------- host events

sdk.onPause(() => {
  hostPaused = true;
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  if (state === 'play') pauseGame();
  sound.pause();
  save();
});
sdk.onResume(() => {
  hostPaused = false;
  sound.resume();
  startLoop();
});
sdk.onAudioEnabledChange((on) => sound.setHostEnabled(on));

window.addEventListener('error', () => sdk.logError());
window.addEventListener('resize', resize);

canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  if (state === 'play') pauseGame();
});

// ---------------------------------------------------------------- boot

if (typeof __DEV__ !== 'undefined' && __DEV__) {
  // Test hooks. Stripped from the release build.
  window.__pd = {
    get state() {
      return state;
    },
    get info() {
      return { state, score, streak, ballStep, speed: ball.speed, zoneK, gems: data.gems, best: data.best, tiles: tiles.size, pixelRatio };
    },
    data,
    refreshMenu,
    revive,
    meta,
    gameOver,
    give(kind) {
      if (kind === 'shield') shieldOn = true;
      else if (kind === 'double') doubleT = DOUBLE_TIME;
      else slowT = SLOW_TIME;
    },
    get run() {
      return { mode, shieldOn, doubleT, slowT, runPowers, runPerfects, runMaxStreak, flagStep, flagPassed, themeOrder, picks: Array.from(tiles.values()).filter((t) => t.pick).map((t) => t.step) };
    },
    auto: false,
    aim: 0,
  };
  window.__pd.tick = () => {
    if (!window.__pd.auto || state !== 'play' || ball.air) return;
    const t = tileUnder(ball.x, ball.z);
    if (!t || t === PLAT || t.turned) return;
    const nx = tiles.get(t.step + 1);
    const nd = 1 - ball.dir;
    const corner = nx && (nd === 0 ? nx.gx === t.gx + 1 : nx.gz === t.gz + 1);
    const along = ball.dir === 0 ? ball.x - t.gx : ball.z - t.gz;
    if (corner && along >= window.__pd.aim - 0.06) tap();
  };
  window.setInterval(() => window.__pd.tick(), 4);
  // Runs the simulation synchronously, independent of frame timing.
  window.__pd.sim = (seconds, stopStep) => {
    let now = performance.now();
    for (let i = 0; i < seconds * 60; i++) {
      window.__pd.tick();
      now += 1000 / 60;
      if (state !== 'paused') update(1 / 60, now);
      if (state === 'over' || (stopStep && ballStep >= stopStep)) break;
    }
    renderer.render(scene, camera);
    return window.__pd.info;
  };
  window.__pd.noGapPause = false;
  // Saves a clean image of the scene (no UI) through the local dev server.
  window.__pd.shot = (name, w, h, zoomBy) => {
    const z = camera.zoom;
    camera.zoom = z * (zoomBy || 1);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.drawImage(Array.from(skyLayers).find((el) => el.classList.contains('on')) || skyLayers[0], 0, 0, w, h);
    g.drawImage(canvas, 0, 0, w, h);
    camera.zoom = z;
    camera.updateProjectionMatrix();
    return new Promise((res) => c.toBlob((b) => fetch('/_shot/' + name + '.png', { method: 'POST', body: b }).then((r) => res(r.status)), 'image/png'));
  };
}

async function boot() {
  resize();
  sound.setHostEnabled(sdk.isAudioEnabled());

  // Wait for the save, but never hold the game back for long. If the load is
  // slow its result is merged in when it arrives.
  const loading = sdk.loadData();
  const first = await Promise.race([loading, new Promise((r) => setTimeout(() => r(undefined), 2500))]);
  const apply = (s) => {
    mergeSave(s);
    sound.setSfx(data.sfx);
    sound.setMusic(data.music);
    refreshToggles();
    if (state === 'menu') {
      menuBall = data.ball;
      buildBall(menuBall);
      refreshMenu();
    }
    updateHud(true);
    sdk.flushPendingSave(data);
  };
  if (first !== undefined) apply(first);
  else loading.then(apply);

  refreshToggles();
  goMenu();
  update(0.016, performance.now());
  camera.zoom = zoom;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  $('loading').classList.add('hidden');
  startLoop();
  sdk.gameReady();
  shuffleThemes = true;
  window.setTimeout(buildEnvironments, 300);
}

boot().catch(() => {
  sdk.logError();
  $('loading').querySelector('.ls').textContent = 'Something went wrong. Please reload.';
});
