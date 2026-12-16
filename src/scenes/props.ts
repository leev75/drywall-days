// Loose things on site. Every one gets a real weight and can be pushed, picked up and thrown.
import { Color3, Mesh, MeshBuilder, Quaternion, StandardMaterial, type AbstractMesh, type Scene } from '@babylonjs/core';
import { canvas, flat, rnd, texFrom, type Materials } from '../render/textures';
import type { PropDef } from './jobSite';

type Box = (n: string, w: number, h: number, d: number, x: number, y: number, z: number, m: StandardMaterial, col?: boolean) => Mesh;
interface Dims { W: number; D: number; H: number; ZW: number; SW: number; SH: number; studT: number; studD: number }

const merge = (arr: Mesh[], name: string) => { const m = Mesh.MergeMeshes(arr, true, true, undefined, false, true)!; m.name = name; return m; };

export function buildProps(scene: Scene, M: Materials, d: Dims, props: PropDef[], statics: Mesh[], box: Box, cast: (m: AbstractMesh) => AbstractMesh) {
  const prop = (mesh: Mesh, mass: number, name: string, shape: PropDef['shape'] = 'box') => {
    cast(mesh); mesh.metadata = { name, mass }; props.push({ mesh, mass, name, shape }); return mesh;
  };
  const { W, SW, SH, studT, studD } = d;

  // a loose sheet leaning on the right wall: tip it over!
  const LH = SH * 0.97;
  const loose = box('loose', 0.0127, LH, SW, W / 2 - LH / 2 * Math.sin(0.1) - 0.012, LH / 2 * Math.cos(0.1) + 0.004, 0.15, M.board, false);
  loose.rotation.z = -0.1; prop(loose, 25, 'drywall sheet (heavy)');

  // sawhorses with an offcut sheet across them
  const sawhorse = (x: number, z: number) => {
    const p: Mesh[] = [box('t', 1, 0.07, 0.09, 0, 0.74, 0, M.woodH, false)];
    ([[-0.42, 1], [0.42, 1], [-0.42, -1], [0.42, -1]] as const).forEach(([dx, s]) => { const l = box('l', 0.045, 0.78, 0.045, dx, 0.37, s * 0.11, M.woodV, false); l.rotation.x = s * 0.2; p.push(l); });
    const br = box('br', 0.9, 0.05, 0.02, 0, 0.3, 0.17, M.woodH, false); const br2 = br.clone('br2'); br2.position.z = -0.17; p.push(br, br2);
    const m = merge(p, 'sawhorse'); m.position.set(x, 0, z); m.rotation.y = Math.PI / 2; return prop(m, 6, 'sawhorse', 'hull');
  };
  sawhorse(-0.25, -0.7); sawhorse(0.65, -0.7);
  prop(box('cut', 1.4, 0.0127, SW * 0.9, 0.2, 0.79, -0.7, M.board, false), 11, 'drywall offcut sheet');

  // folding table
  const top = box('tblt', 1.1, 0.04, 0.55, 0, 0.74, 0, M.woodH, false);
  const legs = [[-0.5, -0.22], [0.5, -0.22], [-0.5, 0.22], [0.5, 0.22]].map(([x, z]) => box('tl', 0.03, 0.72, 0.03, x, 0.36, z, M.steel, false));
  const table = merge([top, ...legs], 'table'); table.position.set(-1.75, 0, -1.2); table.rotation.y = Math.PI / 2; cast(table); table.checkCollisions = true; statics.push(table);
  const TX = -1.75, TZ = -1.2, TY = 0.76;

  // tape measure
  { const body = MeshBuilder.CreateCylinder('tb', { diameter: 0.07, height: 0.034, tessellation: 24 }, scene); body.rotation.x = Math.PI / 2; body.material = M.yellowPl;
    const sq = box('sq', 0.05, 0.07, 0.034, 0.012, 0, 0, M.yellowPl, false);
    const band = MeshBuilder.CreateTorus('band', { diameter: 0.07, thickness: 0.012, tessellation: 24 }, scene); band.rotation.x = Math.PI / 2; band.material = M.rubber;
    const blade = box('bl', 0.03, 0.004, 0.026, 0.045, -0.03, 0, M.yellowPl, false); const hook = box('hk', 0.004, 0.012, 0.028, 0.06, -0.028, 0, M.steel, false);
    const lock = box('lk', 0.012, 0.02, 0.01, 0.02, 0.035, 0, M.rubber, false); const clip = box('cl', 0.004, 0.05, 0.02, -0.02, 0, -0.02, M.steel, false);
    const t = merge([body, sq, band, blade, hook, lock, clip], 'tape'); t.position.set(TX + 0.05, TY + 0.035, TZ - 0.15); t.rotation.x = Math.PI / 2; prop(t, 0.35, 'tape measure'); }
  // utility knife
  { const b = box('kb', 0.13, 0.022, 0.018, 0, 0, 0, M.orangePl, false); const g = box('kg', 0.07, 0.024, 0.02, -0.025, 0, 0, M.rubber, false);
    const bl = MeshBuilder.CreateCylinder('kbl', { diameterTop: 0, diameterBottom: 0.016, height: 0.025, tessellation: 3 }, scene); bl.rotation.z = -Math.PI / 2; bl.position.set(0.077, -0.002, 0); bl.material = M.steel;
    const sl = box('ks', 0.02, 0.006, 0.008, 0.03, 0.013, 0, M.steel, false);
    const k = merge([b, g, bl, sl], 'knife'); k.position.set(TX - 0.05, TY + 0.012, TZ + 0.1); k.rotation.y = 0.4; prop(k, 0.15, 'utility knife'); }
  // drywall T-square
  { const { cv, g } = canvas(1024, 32); g.fillStyle = '#d5d9de'; g.fillRect(0, 0, 1024, 32); g.fillStyle = '#1a1a1a';
    for (let i = 0; i <= 48; i++) { const x = i / 48 * 1024; g.fillRect(x, 0, 1.5, i % 12 === 0 ? 22 : i % 2 === 0 ? 14 : 8); if (i % 6 === 0 && i) g.fillText(String(i), x - 6, 30); }
    const am = new StandardMaterial('alu', scene); am.diffuseTexture = texFrom(scene, 'tk', cv); am.specularColor = new Color3(0.7, 0.7, 0.7); am.specularPower = 60;
    const t = merge([box('tsb', 1.22, 0.004, 0.055, 0, 0, 0, am, false), box('tsh', 0.012, 0.02, 0.56, -0.61, 0.008, 0, flat(scene, 'alu2', '#bfc4ca', 0.7, 60), false)], 'tsquare');
    t.position.set(1.95, 0.2, -1.5); t.rotation.y = 0.3; prop(t, 1.1, 'drywall T-square'); }
  // coffee
  { const cup = MeshBuilder.CreateCylinder('cup', { diameterTop: 0.085, diameterBottom: 0.065, height: 0.12, tessellation: 20 }, scene); cup.material = flat(scene, 'cupm', '#f5f1ea', 0.2);
    const lid = MeshBuilder.CreateCylinder('cl', { diameter: 0.088, height: 0.012, tessellation: 20 }, scene); lid.position.y = 0.065; lid.material = flat(scene, 'cupl', '#3a2a20', 0.3);
    const sl = MeshBuilder.CreateCylinder('cs', { diameterTop: 0.082, diameterBottom: 0.074, height: 0.05, tessellation: 20 }, scene); sl.material = flat(scene, 'sleeve', '#b07a45', 0.1);
    const c = merge([cup, lid, sl], 'coffee'); c.position.set(TX + 0.1, TY + 0.06, TZ + 0.32); prop(c, 0.3, "coffee (Rita's?)", 'cyl'); }
  // mud pan
  { const pan = MeshBuilder.CreateCylinder('pan', { diameterTop: 0.36, diameterBottom: 0.3, height: 0.09, tessellation: 4 }, scene);
    pan.rotation.y = Math.PI / 4; pan.scaling.z = 0.4; pan.bakeCurrentTransformIntoVertices(); pan.material = M.steel; pan.position.set(TX - 0.05, TY + 0.045, TZ - 0.35); prop(pan, 0.6, 'mud pan'); }
  // box of screws
  { const { cv, g } = canvas(256, 128); g.fillStyle = '#f2c230'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#1b1b1b'; g.font = 'bold 26px sans-serif'; g.fillText('DRYWALL', 16, 40); g.fillText('SCREWS', 16, 72); g.font = '18px sans-serif'; g.fillText('#6 x 1-1/4 in  coarse', 16, 104); g.fillStyle = '#c02a1a'; g.fillRect(190, 10, 56, 56);
    const m = new StandardMaterial('sbm', scene); m.diffuseTexture = texFrom(scene, 'lab', cv); m.specularColor = new Color3(0.05, 0.05, 0.05);
    prop(box('screwbox', 0.18, 0.1, 0.11, 1.95, 0.05, 0.85, m, false), 2.2, 'box of screws'); }
  // bucket of mud
  { const bk = MeshBuilder.CreateCylinder('bk', { diameterTop: 0.3, diameterBottom: 0.27, height: 0.37, tessellation: 28 }, scene); bk.material = flat(scene, 'bkm', '#f6f6f3', 0.35);
    const bl = MeshBuilder.CreateCylinder('bkl', { diameter: 0.31, height: 0.03, tessellation: 28 }, scene); bl.position.y = 0.195; bl.material = flat(scene, 'bklm', '#2f7df6', 0.4);
    const bh = MeshBuilder.CreateTorus('bkh', { diameter: 0.3, thickness: 0.008, tessellation: 24 }, scene); bh.rotation.z = Math.PI / 2; bh.scaling.y = 0.6; bh.position.y = 0.18; bh.material = M.steel;
    const b = merge([bk, bl, bh], 'bucket'); b.position.set(2.05, 0.19, -0.9); prop(b, 27, 'bucket of mud (27 kg!)', 'cyl'); }
  // offcuts and scraps
  for (let i = 0; i < 3; i++) { const b = box('2x4', 0.3 + rnd() * 0.4, studD, studT, -0.3 + i * 0.35, studD / 2 + 0.002, 1.1 + i * 0.12, M.woodH, false); b.rotationQuaternion = Quaternion.FromEulerAngles(0, rnd() * 2, Math.PI / 2); prop(b, 1, '2x4 offcut'); }
  for (let i = 0; i < 4; i++) { const b = box('scrap', 0.2 + rnd() * 0.3, 0.0127, 0.15 + rnd() * 0.25, 0.2 + rnd() * 1.2, 0.0065, 0.3 + rnd() * 0.9, M.board, false); b.rotation.y = rnd() * 3; prop(b, 0.6, 'drywall scrap'); }
}
