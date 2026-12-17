// Everything that makes the scene look real rather than flat: procedural stone
// and rock textures, painted mist backdrops, reflection maps and the height
// mist that dissolves geometry into the backdrop. No image files are used.
import * as THREE from 'three';

// ---------------------------------------------------------------- noise

function hash(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// Smooth value noise that tiles every `period` cells.
function vnoise(x, y, period, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const w = (n) => ((n % period) + period) % period;
  const a = hash(w(xi), w(yi), seed);
  const b = hash(w(xi + 1), w(yi), seed);
  const c = hash(w(xi), w(yi + 1), seed);
  const d = hash(w(xi + 1), w(yi + 1), seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x, y, period, seed, octaves) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += vnoise(x, y, period, seed + o * 17) * amp;
    norm += amp;
    amp *= 0.5;
    x *= 2;
    y *= 2;
    period *= 2;
  }
  return sum / norm;
}

function canvasOf(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(c, renderer, srgb) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return t;
}

// ---------------------------------------------------------------- textures

// A single cut-stone paving slab: mottled surface, fine grain, a few hairline
// cracks and a darker chamfer around the edge so neighbouring slabs read as
// separate stones. Returns the colour map and a matching height map.
export function slabTextures(renderer) {
  const S = 256;
  const colour = canvasOf(S, S);
  const height = canvasOf(S, S);
  const cg = colour.getContext('2d');
  const hg = height.getContext('2d');
  const ci = cg.createImageData(S, S);
  const hi = hg.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const blot = fbm(u * 4, v * 4, 4, 3, 4);
      const grain = hash(x, y, 9);
      const pit = Math.pow(fbm(u * 24, v * 24, 24, 21, 2), 3);
      // Hairline cracks follow the zero line of a low-frequency noise field.
      const crackField = Math.abs(fbm(u * 2, v * 2, 2, 41, 2) - 0.5);
      const crack = crackField < 0.0035 ? (1 - crackField / 0.0035) * 0.7 : 0;
      const edge = Math.min(u, v, 1 - u, 1 - v);
      const chamfer = clamp01(edge / 0.035);
      let tone = 0.74 + blot * 0.26 + (grain - 0.5) * 0.07 - pit * 0.35 - crack * 0.3;
      tone *= 0.55 + 0.45 * chamfer;
      const h = clamp01(0.55 + blot * 0.25 + (grain - 0.5) * 0.12 - pit * 0.6 - crack * 0.5) * (0.25 + 0.75 * chamfer);
      const i = (y * S + x) * 4;
      const t8 = Math.round(clamp01(tone) * 255);
      ci.data[i] = t8;
      ci.data[i + 1] = t8;
      ci.data[i + 2] = Math.round(clamp01(tone * 0.985) * 255);
      ci.data[i + 3] = 255;
      const h8 = Math.round(h * 255);
      hi.data[i] = hi.data[i + 1] = hi.data[i + 2] = h8;
      hi.data[i + 3] = 255;
    }
  }
  cg.putImageData(ci, 0, 0);
  hg.putImageData(hi, 0, 0);
  return { map: toTexture(colour, renderer, true), bump: toTexture(height, renderer, false) };
}

// Weathered rock with horizontal strata, for the pillars.
export function rockTextures(renderer) {
  const S = 256;
  const colour = canvasOf(S, S);
  const height = canvasOf(S, S);
  const cg = colour.getContext('2d');
  const hg = height.getContext('2d');
  const ci = cg.createImageData(S, S);
  const hi = hg.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const warp = fbm(u * 4, v * 4, 4, 5, 3);
      const strata = fbm(u * 2, v * 14 + warp * 2.2, 2, 61, 3);
      const rough = fbm(u * 16, v * 16, 16, 77, 3);
      const grain = hash(x, y, 13);
      const tone = clamp01(0.5 + strata * 0.38 + rough * 0.18 + (grain - 0.5) * 0.06);
      const h = clamp01(strata * 0.7 + rough * 0.3);
      const i = (y * S + x) * 4;
      ci.data[i] = ci.data[i + 1] = ci.data[i + 2] = Math.round(tone * 255);
      ci.data[i + 3] = 255;
      hi.data[i] = hi.data[i + 1] = hi.data[i + 2] = Math.round(h * 255);
      hi.data[i + 3] = 255;
    }
  }
  cg.putImageData(ci, 0, 0);
  hg.putImageData(hi, 0, 0);
  return { map: toTexture(colour, renderer, true), bump: toTexture(height, renderer, false) };
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

// ---------------------------------------------------------------- backdrops

// Light and atmosphere for each zone. `mist` is the backdrop from far (top of
// the screen) to deep (bottom), plus the colour of the lit mist banks.
export const ATMOS = [
  {
    far: [255, 214, 160], mid: [214, 132, 96], deep: [52, 28, 44], bank: [255, 232, 196], bankAmt: 0.55,
    sun: 0xffd0a0, sunAmt: 3.4, sky: 0xffd2aa, ground: 0x6a3a48, hemiAmt: 0.75, envAmt: 0.8,
    envTop: [0.55, 0.62, 0.95], envHorizon: [1.9, 1.25, 0.8], envLow: [0.3, 0.16, 0.2], envSun: [38, 30, 20],
  },
  {
    far: [224, 240, 250], mid: [128, 170, 204], deep: [26, 44, 70], bank: [255, 255, 255], bankAmt: 0.6,
    sun: 0xfff6e8, sunAmt: 3.2, sky: 0xcfe6ff, ground: 0x41597a, hemiAmt: 0.9, envAmt: 0.9,
    envTop: [0.45, 0.75, 1.4], envHorizon: [1.5, 1.7, 1.9], envLow: [0.2, 0.3, 0.45], envSun: [34, 32, 28],
  },
  {
    far: [70, 62, 128], mid: [34, 30, 78], deep: [8, 7, 22], bank: [150, 136, 230], bankAmt: 0.3,
    sun: 0xaebcff, sunAmt: 2.0, sky: 0x7d70d8, ground: 0x191338, hemiAmt: 0.6, envAmt: 0.7,
    envTop: [0.06, 0.07, 0.22], envHorizon: [0.35, 0.28, 0.75], envLow: [0.04, 0.03, 0.1], envSun: [9, 10, 16],
  },
  {
    // Ember Forge: a dark cavern lit from below by molten rock.
    far: [58, 30, 34], mid: [96, 32, 22], deep: [236, 96, 28], bank: [255, 170, 80], bankAmt: 0.5,
    sun: 0xffb27a, sunAmt: 2.4, sky: 0x7a4a4a, ground: 0xff6a20, hemiAmt: 1.0, envAmt: 0.8,
    envTop: [0.1, 0.05, 0.06], envHorizon: [0.7, 0.25, 0.12], envLow: [2.2, 0.7, 0.15], envSun: [20, 12, 6],
  },
  {
    // Jade Canopy: soft green light through forest mist.
    far: [214, 238, 190], mid: [110, 160, 112], deep: [20, 48, 40], bank: [236, 255, 214], bankAmt: 0.55,
    sun: 0xfff3c8, sunAmt: 3.0, sky: 0xc8f0b4, ground: 0x2f5a3c, hemiAmt: 0.85, envAmt: 0.85,
    envTop: [0.5, 0.9, 0.6], envHorizon: [1.4, 1.7, 1.1], envLow: [0.12, 0.3, 0.18], envSun: [32, 30, 22],
  },
];

// Paints a misty depth backdrop into a small canvas; CSS stretches it to fill
// the screen, which keeps the mist soft.
export function paintBackdrop(c, zone) {
  const A = ATMOS[zone];
  const W = 144;
  const H = 256;
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  const mix3 = (a, b, t, k) => a[k] + (b[k] - a[k]) * t;
  for (let y = 0; y < H; y++) {
    const v = y / (H - 1);
    for (let x = 0; x < W; x++) {
      const u = x / (W - 1);
      // Base depth gradient, a little brighter towards the light at top centre.
      const t = v < 0.45 ? v / 0.45 : (v - 0.45) / 0.55;
      const glow = Math.max(0, 1 - Math.hypot((u - 0.5) * 1.2, v * 1.5)) * 0.25;
      // Mist banks: stretched horizontally, thinning out towards the deep.
      const n = fbm(u * 2.2 + 3, v * 5.5, 64, 100 + zone * 7, 5);
      const wisps = fbm(u * 5 + 9, v * 13, 64, 200 + zone * 7, 3);
      let bank = clamp01((n * 0.75 + wisps * 0.25 - 0.42) / 0.3);
      bank *= bank * (3 - 2 * bank) * A.bankAmt * (1 - v * 0.75);
      const vig = 1 - Math.pow(Math.abs(u - 0.5) * 2, 3) * 0.18;
      const i = (y * W + x) * 4;
      for (let k = 0; k < 3; k++) {
        let ch = v < 0.45 ? mix3(A.far, A.mid, t, k) : mix3(A.mid, A.deep, t, k);
        ch += (255 - ch) * glow * (k === 2 ? 0.6 : 1) * (zone === 2 || zone === 3 ? 0.25 : 1);
        ch += (A.bank[k] - ch) * bank;
        img.data[i + k] = Math.round(clamp01((ch * vig) / 255) * 255);
      }
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
}

// ---------------------------------------------------------------- reflections

// Builds the image-based light for one zone: a gradient sky dome with a bright
// sun (or moon), pre-filtered so glossy and rough materials both reflect it.
export function makeEnvironment(renderer, zone, sunDir) {
  const A = ATMOS[zone];
  const s = new THREE.Scene();
  const geo = new THREE.SphereGeometry(40, 32, 16);
  const pos = geo.attributes.position;
  const colours = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i) / 40;
    let a;
    let b;
    let t;
    if (h >= 0) {
      a = A.envHorizon;
      b = A.envTop;
      t = Math.pow(h, 0.5);
    } else {
      a = A.envHorizon;
      b = A.envLow;
      t = Math.min(1, -h * 3);
    }
    for (let k = 0; k < 3; k++) colours[i * 3 + k] = a[k] + (b[k] - a[k]) * t;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  s.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const sunGeo = new THREE.SphereGeometry(3.2, 16, 10);
  const sunMat = new THREE.MeshBasicMaterial();
  sunMat.color.setRGB(A.envSun[0], A.envSun[1], A.envSun[2]);
  const sunMesh = new THREE.Mesh(sunGeo, sunMat);
  sunMesh.position.copy(sunDir).multiplyScalar(34);
  s.add(sunMesh);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(s, 0.035, 0.1, 100);
  pmrem.dispose();
  geo.dispose();
  sunGeo.dispose();
  sunMat.dispose();
  return target.texture;
}

// ---------------------------------------------------------------- height mist

// Fades a material out between two world heights. The canvas is transparent,
// so faded pixels show the painted mist behind it: geometry sinks into the fog.
export function addHeightMist(material, top, bottom) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uMistTop = { value: top };
    shader.uniforms.uMistBottom = { value: bottom };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vMistY;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 mistPos = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          mistPos = instanceMatrix * mistPos;
        #endif
        vMistY = ( modelMatrix * mistPos ).y;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vMistY;\nuniform float uMistTop;\nuniform float uMistBottom;')
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        float mistKeep = smoothstep( uMistBottom, uMistTop, vMistY );
        gl_FragColor *= mistKeep * mistKeep;`,
      );
  };
  material.customProgramCacheKey = () => 'mist' + top + '_' + bottom;
  return material;
}

// ---------------------------------------------------------------- geometry

// Scales the texture on the side faces of a box so stone keeps its proportions.
export function scaleBoxUVs(geo, w, h, d) {
  const uv = geo.attributes.uv;
  const nrm = geo.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(nrm.getX(i));
    const ny = Math.abs(nrm.getY(i));
    if (ny > 0.5) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d);
    else if (nx > 0.5) uv.setXY(i, uv.getX(i) * d, uv.getY(i) * h);
    else uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
  }
  uv.needsUpdate = true;
  return geo;
}

// A weathered rock pillar: a tapered column with its surface pushed in and out
// by noise. Height 8, centred on the origin, about 1 unit radius at the base.
export function pillarGeometry() {
  const geo = new THREE.CylinderGeometry(0.42, 1, 8, 12, 9, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.001) continue;
    const a = Math.atan2(z, x);
    // Noise is sampled around the column so the seam vertices stay joined.
    const n1 = fbm((Math.cos(a) + 2) * 1.3, y * 0.45 + (Math.sin(a) + 2) * 1.3, 64, 7, 3);
    const ledge = fbm(1.5, y * 1.6, 64, 31, 2);
    const k = 1 + (n1 - 0.5) * 0.7 + (ledge - 0.5) * 0.35;
    pos.setX(i, x * k);
    pos.setZ(i, z * k);
    if (Math.abs(y) > 3.99) pos.setY(i, y + (n1 - 0.5) * 0.5);
  }
  geo.computeVertexNormals();
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 3);
  return geo;
}
