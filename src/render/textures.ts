// Procedural textures and materials: no image files, everything is drawn at load time.
import { Color3, DynamicTexture, StandardMaterial, type Scene } from '@babylonjs/core';

let seed = 12345;
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function hash(x: number, y: number) {
  let h = x * 374761393 + y * 668265263;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x: number, y: number, p: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const w = (a: number, b: number) => hash(((a % p) + p) % p, ((b % p) + p) % p);
  const a = w(xi, yi), b = w(xi + 1, yi), c = w(xi, yi + 1), d = w(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x: number, y: number, oct: number, p: number) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f, Math.max(1, Math.round(p * f))); a *= 0.5; f *= 2; }
  return s;
}
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const mix = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function pix(w: number, h: number, fn: (x: number, y: number) => number[]): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  const id = g.createImageData(w, h); const d = id.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = fn(x, y); const i = (y * w + x) * 4;
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
  }
  g.putImageData(id, 0, 0);
  return cv;
}
export function canvas(w: number, h: number) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  return { cv, g: cv.getContext('2d', { willReadFrequently: true })! };
}
/** Normal map from the brightness of a colour canvas. */
export function normalFrom(cv: HTMLCanvasElement, strength: number) {
  const w = cv.width, h = cv.height;
  const src = cv.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  const L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = (src[i * 4] * 0.3 + src[i * 4 + 1] * 0.59 + src[i * 4 + 2] * 0.11) / 255;
  return pix(w, h, (x, y) => {
    const l = L[y * w + ((x - 1 + w) % w)], r = L[y * w + ((x + 1) % w)], t = L[((y - 1 + h) % h) * w + x], b = L[((y + 1) % h) * w + x];
    const nx = (l - r) * strength, ny = (t - b) * strength, nz = 1; const n = Math.hypot(nx, ny, nz);
    return [(nx / n * 0.5 + 0.5) * 255, (ny / n * 0.5 + 0.5) * 255, (nz / n * 0.5 + 0.5) * 255];
  });
}
export function texFrom(scene: Scene, name: string, cv: HTMLCanvasElement) {
  const t = new DynamicTexture(name, cv, scene, true); t.update(); return t;
}
export interface MatOpts { bump?: number; spec?: number; power?: number; u?: number; v?: number; ang?: number }
export function texturedMat(scene: Scene, name: string, cv: HTMLCanvasElement, o: MatOpts = {}) {
  const { bump = 0, spec = 0.08, power = 24, u = 1, v = 1, ang = 0 } = o;
  const m = new StandardMaterial(name, scene);
  const t = texFrom(scene, name + '_d', cv); t.uScale = u; t.vScale = v; t.wAng = ang; m.diffuseTexture = t;
  if (bump) {
    const n = texFrom(scene, name + '_n', normalFrom(cv, bump)); n.uScale = u; n.vScale = v; n.wAng = ang;
    m.bumpTexture = n; m.invertNormalMapY = true;
  }
  m.specularColor = new Color3(spec, spec, spec); m.specularPower = power;
  return m;
}
export function flat(scene: Scene, name: string, hex: string, spec = 0.1, power = 32) {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.FromHexString(hex); m.specularColor = new Color3(spec, spec, spec); m.specularPower = power;
  return m;
}

// ---------- the materials catalogue ----------
function woodCanvas(s: number, w = 128, h = 1024) {
  const knots = [0, 1].map((i) => ({ x: w * (0.2 + hash(s, i) * 0.6), y: h * (0.15 + hash(i, s) * 0.7), r: 6 + hash(s + i, 9) * 9 }));
  const light = [226, 180, 118], dark = [176, 118, 58];
  return pix(w, h, (x, y) => {
    let dx = x;
    for (const k of knots) { const ky = (y - k.y) / k.r / 3, kx = (x - k.x) / k.r; dx += (x - k.x) * 2.4 / (1 + kx * kx + ky * ky); }
    const n = fbm(x / 40, y / 220, 3, 64);
    let t = Math.pow(Math.abs(Math.sin(dx * 0.55 + n * 14)), 5) * 0.55 + fbm(x / 6, y / 60, 2, 256) * 0.25;
    for (const k of knots) { const d = Math.hypot((x - k.x) / k.r, (y - k.y) / (k.r * 1.3)); if (d < 1) t = Math.max(t, 0.9 - d * 0.5); }
    const c = mix(light, dark, clamp(t)); const sh = 0.94 + hash(x >> 2, y >> 4) * 0.08;
    return [c[0] * sh, c[1] * sh, c[2] * sh];
  });
}

export function boardCanvas(): HTMLCanvasElement {
  const w = 512, h = 1024;
  const cv = pix(w, h, (x, y) => {
    const n = fbm(x / 3, y / 3, 2, 512) * 0.06 + fbm(x / 40, y / 40, 3, 64) * 0.05;
    let c = 236 - n * 90;
    const edge = Math.min(x, w - 1 - x); if (edge < 22) c -= (22 - edge) * 0.35; // tapered edges
    return [c, c - 2, c - 8];
  });
  const g = cv.getContext('2d')!;
  for (let i = 0; i < 500; i++) {
    g.strokeStyle = `rgba(150,140,120,${0.05 + rnd() * 0.06})`; g.lineWidth = 0.6; g.beginPath();
    const x = rnd() * w, y = rnd() * h; g.moveTo(x, y); g.lineTo(x + rnd() * 8 - 4, y + rnd() * 8 - 4); g.stroke();
  }
  g.save(); g.translate(30, h - 40); g.rotate(-Math.PI / 2); g.fillStyle = 'rgba(70,95,150,.55)'; g.font = 'bold 13px sans-serif';
  for (let k = 0; k < 2; k++) g.fillText('1/2 in REGULAR GYPSUM BOARD  ·  ASTM C1396  ·  4 x 8', 40 + k * 500, 0);
  g.restore();
  return cv;
}

export function makeMaterials(scene: Scene) {
  const woodCv = woodCanvas(3);
  const stampCv = woodCanvas(7);
  { const g = stampCv.getContext('2d')!; g.save(); g.translate(78, 560); g.rotate(-Math.PI / 2); g.fillStyle = 'rgba(60,40,90,.55)'; g.font = 'bold 20px sans-serif'; g.fillText('KD  SPF  No.2', 0, 0); g.font = '14px sans-serif'; g.fillText('S-DRY  HT  2x4', 10, 20); g.restore(); }
  const floorCv = pix(1024, 1024, (x, y) => {
    const n = fbm(x / 90, y / 90, 5, 11); const s = fbm(x / 8, y / 8, 3, 128); let c = 168 + n * 55 - s * 22;
    if (hash(x >> 1, y >> 1) > 0.997) c -= 40; const st = fbm(x / 300 + 3, y / 300, 3, 4); if (st > 0.62) c -= (st - 0.62) * 90;
    return [c * 1.02, c * 0.97, c * 0.9];
  });
  const paintCv = pix(512, 512, (x, y) => { const n = fbm(x / 5, y / 5, 3, 102) * 0.05; const ao = Math.min(1, Math.min(y, 511 - y) / 60); const k = (0.86 + ao * 0.14) * (1 - n); return [168 * k, 205 * k, 190 * k]; });
  const ceilCv = pix(512, 512, (x, y) => { const n = fbm(x / 4, y / 4, 3, 128) * 0.06; const ao = Math.min(1, Math.min(x, 511 - x, y, 511 - y) / 70); const k = (0.8 + ao * 0.2) * (1 - n); return [244 * k, 240 * k, 232 * k]; });
  const osb = canvas(512, 512);
  { const g = osb.g; g.fillStyle = '#b8925e'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4200; i++) { const t = rnd(); g.fillStyle = `rgb(${170 + t * 60 | 0},${130 + t * 45 | 0},${80 + t * 30 | 0})`; g.save(); g.translate(rnd() * 512, rnd() * 512); g.rotate(rnd() * 0.6 - 0.3 + (rnd() < 0.5 ? 0 : Math.PI / 2)); g.fillRect(-10 - rnd() * 10, -3 - rnd() * 3, 20 + rnd() * 22, 6 + rnd() * 6); g.restore(); }
    g.fillStyle = 'rgba(30,60,140,.45)'; g.font = 'bold 26px sans-serif'; g.fillText('APA  RATED SHEATHING  7/16', 40, 260); }

  const ceil = texturedMat(scene, 'ceil', ceilCv, { bump: 1.5, spec: 0.02 }); ceil.emissiveColor = new Color3(0.28, 0.26, 0.24);
  const osbMat = texturedMat(scene, 'osb', osb.cv, { bump: 0.8, spec: 0.03, u: 4, v: 2 }); osbMat.diffuseColor = new Color3(0.8, 0.78, 0.75);
  return {
    woodV: texturedMat(scene, 'woodV', woodCv, { bump: 3, spec: 0.05 }),
    woodStamp: texturedMat(scene, 'woodV2', stampCv, { bump: 3, spec: 0.05 }),
    woodH: texturedMat(scene, 'woodH', woodCv, { bump: 3, spec: 0.05, ang: Math.PI / 2 }),
    board: texturedMat(scene, 'board', boardCanvas(), { bump: 1.2, spec: 0.04, power: 8 }),
    floor: texturedMat(scene, 'floor', floorCv, { bump: 2.5, spec: 0.12, power: 40, u: 3, v: 3 }),
    paint: texturedMat(scene, 'paint', paintCv, { bump: 0.8, spec: 0.06, power: 10 }),
    ceil,
    osb: osbMat,
    steel: flat(scene, 'steel', '#c4c9d0', 0.9, 90),
    blackScrew: flat(scene, 'blackScrew', '#26272b', 0.6, 60),
    rubber: texturedMat(scene, 'rubber', pix(64, 64, (x, y) => { const n = hash(x, y) * 16; return [34 + n, 36 + n, 40 + n]; }), { bump: 2, spec: 0.05 }),
    bluePl: flat(scene, 'bluePl', '#1f6fe5', 0.55, 70),
    yellowPl: flat(scene, 'yellowPl', '#f2c230', 0.45, 60),
    orangePl: flat(scene, 'orangePl', '#ff7f1f', 0.45, 60),
    leather: texturedMat(scene, 'leather', pix(128, 128, (x, y) => { const n = fbm(x / 3, y / 3, 3, 42) * 30; return [196 - n, 140 - n, 72 - n * 0.8]; }), { bump: 2.5, spec: 0.08 }),
    trim: flat(scene, 'trim', '#f4efe6', 0.2),
    frame: flat(scene, 'frame', '#f7f3ec', 0.3),
  };
}
export type Materials = ReturnType<typeof makeMaterials>;
