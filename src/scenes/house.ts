// The house around the job room: a hallway, a big finished living room, a second (unfinished) bedroom,
// windows to the outside and a yard. Life-size: 2.44 m ceilings, real door and window sizes.
import { Color3, MeshBuilder, StandardMaterial, type AbstractMesh, type Material, type Mesh, type Scene } from '@babylonjs/core';
import { paintPbr, solidPbr, texturePbr } from '../render/pbr';

type BoxFn = (n: string, w: number, h: number, d: number, x: number, y: number, z: number, m: Material, col?: boolean, tile?: number) => Mesh;
interface Ctx { W: number; H: number; ZW: number; box: BoxFn; stat: (m: Mesh) => Mesh; cast: <T extends AbstractMesh>(m: T) => T }
/** An opening along a wall: from a to b (metres along the wall), bottom to top (metres up). */
interface Gap { a: number; b: number; bottom: number; top: number; window?: boolean }

export const HOUSE = { x0: -2.5, x1: 9, z0: -3.5, z1: 5.6, hallZ: -2, livingX: 2.5 };

export function buildHouse(scene: Scene, c: Ctx) {
  const { H, box, stat, cast } = c;
  const lighten = (k: number, sat: number) => (r: number, g: number, b: number): [number, number, number] => {
    const l = (r + g + b) / 3; const f = (v: number) => Math.min(255, (l + (v - l) * sat) * k); return [f(r), f(g), f(b)];
  };
  const mats = {
    concrete: texturePbr(scene, 'concrete', 'concrete_floor_worn_001', { bump: 0.8, adjust: lighten(1.7, 0.7) }),
    laminate: texturePbr(scene, 'laminate', 'laminate_floor_02', { bump: 0.6 }),
    plywood: texturePbr(scene, 'plywoodFloor', 'plywood', { bump: 0.6 }),
    paintJob: paintPbr(scene, 'paintJob', '#e9ece4', 'painted_plaster_wall', 0.35),
    paintLiving: paintPbr(scene, 'paintLiving', '#efe5d4', 'painted_plaster_wall', 0.35),
    exterior: texturePbr(scene, 'exterior', 'beige_wall_001', { bump: 0.5 }),
    ceiling: paintPbr(scene, 'ceiling', '#f3f1ec', 'white_plaster_02', 0.25),
    // new spruce-pine lumber is pale: lighten and desaturate the stained pine scan
    woodV: texturePbr(scene, 'woodV', 'coated_pine', { ang: Math.PI / 2, bump: 0.8, adjust: lighten(2.05, 0.4) }),
    woodH: texturePbr(scene, 'woodH', 'coated_pine', { bump: 0.8, adjust: lighten(2.05, 0.4) }),
    trim: solidPbr(scene, 'trimPbr', '#f2ede4', 0.45),
    frame: solidPbr(scene, 'framePbr', '#f6f3ee', 0.35),
    yellow: solidPbr(scene, 'yellowPbr', '#e8b51e', 0.45),
    black: solidPbr(scene, 'blackPbr', '#1c1c1c', 0.6),
  };
  const { x0, x1, z0, z1, hallZ, livingX } = HOUSE, ZW = c.ZW, T = 0.15, t = 0.12;

  // floors (with tiling so boards stay life-size)
  stat(box('floorJob', livingX - x0, 0.1, ZW - hallZ, (x0 + livingX) / 2, -0.05, (hallZ + ZW) / 2, mats.concrete, true, 2));
  stat(box('floorBed2', livingX - x0, 0.1, z1 - ZW, (x0 + livingX) / 2, -0.05, (ZW + z1) / 2, mats.plywood, true, 1.22));
  stat(box('floorHall', x1 - x0, 0.1, hallZ - z0, (x0 + x1) / 2, -0.05, (z0 + hallZ) / 2, mats.laminate, true, 1.5));
  stat(box('floorLiving', x1 - livingX, 0.1, z1 - hallZ, (livingX + x1) / 2, -0.05, (hallZ + z1) / 2, mats.laminate, true, 1.5));
  // ceiling over everything (also blocks the sun from above)
  const ceil = stat(box('ceiling', x1 - x0 + 0.4, 0.08, z1 - z0 + 0.4, (x0 + x1) / 2, H + 0.04, (z0 + z1) / 2, mats.ceiling, true, 1.5)); cast(ceil);

  // a wall along the x axis (constant z) or the z axis (constant x), with door and window gaps
  const wall = (name: string, axis: 'x' | 'z', fixed: number, from: number, to: number, thick: number, gaps: Gap[], m: Material) => {
    const seg = (n: string, a: number, b: number, y0: number, y1: number) => {
      if (b - a < 0.005 || y1 - y0 < 0.005) return;
      const len = b - a, mid = (a + b) / 2, hh = y1 - y0, cy = (y0 + y1) / 2;
      const mesh = axis === 'x' ? box(n, len, hh, thick, mid, cy, fixed, m, true, 1.2) : box(n, thick, hh, len, fixed, cy, mid, m, true, 1.2);
      stat(cast(mesh));
    };
    let pos = from; const sorted = [...gaps].sort((p, q) => p.a - q.a);
    sorted.forEach((g, i) => {
      seg(`${name}_s${i}`, pos, g.a, 0, H);
      seg(`${name}_b${i}`, g.a, g.b, 0, g.bottom);
      seg(`${name}_t${i}`, g.a, g.b, g.top, H);
      if (g.window) windowAt(name + i, axis, fixed, g, thick);
      pos = g.b;
    });
    seg(`${name}_end`, pos, to, 0, H);
  };
  const glassM = new StandardMaterial('glassM', scene); glassM.diffuseColor = Color3.FromHexString('#cfe6ff'); glassM.alpha = 0.12; glassM.specularPower = 128;
  const windowAt = (n: string, axis: 'x' | 'z', fixed: number, g: Gap, thick: number) => {
    const w = g.b - g.a, h = g.top - g.bottom, mid = (g.a + g.b) / 2, cy = (g.bottom + g.top) / 2, f = 0.05;
    const part = (pn: string, along: number, alongLen: number, y: number, hgt: number, depth: number) => {
      const m = axis === 'x' ? box(pn, alongLen, hgt, depth, along, y, fixed, mats.frame, false) : box(pn, depth, hgt, alongLen, fixed, y, along, mats.frame, false); cast(m); return m;
    };
    part(n + 'fb', mid, w, g.bottom + f / 2, f, thick + 0.04); part(n + 'ft', mid, w, g.top - f / 2, f, thick);
    part(n + 'fl', g.a + f / 2, f, cy, h, thick); part(n + 'fr', g.b - f / 2, f, cy, h, thick); part(n + 'fm', mid, 0.04, cy, h, 0.06);
    const gl = MeshBuilder.CreatePlane(n + 'glass', { width: w, height: h, sideOrientation: 2 }, scene); gl.position.set(axis === 'x' ? mid : fixed, cy, axis === 'x' ? fixed : mid);
    if (axis === 'z') gl.rotation.y = Math.PI / 2; gl.material = glassM; gl.isPickable = false;
  };
  const win = (a: number, b: number): Gap => ({ a, b, bottom: 0.9, top: 2.1, window: true });
  const door = (a: number, b: number): Gap => ({ a, b, bottom: 0, top: 2.05 });

  // exterior walls
  wall('extLeft', 'z', x0 - T / 2, z0 - T, z1 + T, T, [win(-1.3, -0.1), win(3.3, 4.6)], mats.paintJob);
  wall('extFront', 'x', z0 - T / 2, x0, x1, T, [win(-1.4, -0.2), door(7.0, 7.95)], mats.paintLiving);
  wall('extRight', 'z', x1 + T / 2, z0 - T, z1 + T, T, [win(-0.2, 1.4), win(2.6, 4.2)], mats.paintLiving);
  wall('extBack', 'x', z1 + T / 2, x0, x1, T, [win(-1.6, -0.2), win(4.8, 6.6)], mats.paintLiving);
  // interior walls
  wall('jobFront', 'x', hallZ - t / 2, x0, livingX, t, [door(1.25, 2.15)], mats.paintJob);
  wall('jobRight', 'z', livingX + t / 2, hallZ, ZW + 0.05, t, [], mats.paintJob);
  wall('bed2Right', 'z', livingX + t / 2, ZW + 0.05, z1, t, [door(3.7, 4.6)], mats.paintLiving);
  wall('livingFront', 'x', hallZ - t / 2, livingX + t, x1, t, [{ a: 4.2, b: 6.6, bottom: 0, top: 2.1 }], mats.paintLiving);

  // baseboards in the finished rooms
  box('bbLivingR', 0.015, 0.09, z1 - hallZ, x1 - 0.008, 0.045, (hallZ + z1) / 2, mats.trim, false);
  box('bbLivingB', x1 - livingX, 0.09, 0.015, (livingX + x1) / 2, 0.045, z1 - 0.008, mats.trim, false);
  box('bbHall', x1 - x0, 0.09, 0.015, (x0 + x1) / 2, 0.045, z0 + 0.008, mats.trim, false);

  // outside: lawn, a fence line and sky
  const lawn = MeshBuilder.CreateGround('lawn', { width: 80, height: 80 }, scene); lawn.position.y = -0.06;
  const lawnM = solidPbr(scene, 'lawnM', '#5f7f3e', 0.95); lawn.material = lawnM; lawn.receiveShadows = true; lawn.isPickable = false;
  const fenceM = solidPbr(scene, 'fenceM', '#8a6a48', 0.8);
  for (const [w, d, x, z] of [[40, 0.05, 3, -14], [40, 0.05, 3, 16], [0.05, 30, -14, 1], [0.05, 30, 20, 1]] as const) { const f = box('fence', w, 1.6, d, x, 0.8, z, fenceM, false); f.isPickable = false; }
  scene.clearColor.set(0.62, 0.77, 0.92, 1);

  // living room is being prepped: drop cloth and a few things
  const cloth = box('dropCloth', 3, 0.004, 2.2, 6, 0.002, 2, solidPbr(scene, 'clothM', '#d8ccb4', 0.95), false); cloth.isPickable = false;
  const lamps: [number, number][] = [[5.8, 1.8], [3.5, -2.75], [0, 3.8]];
  return { ...mats, lamps };
}
