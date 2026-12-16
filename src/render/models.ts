// Khelil's gloved hand holding the screw gun, drawn on top of the world (rendering group 1).
import { Color3, Mesh, MeshBuilder, StandardMaterial, TransformNode, type Camera, type Scene } from '@babylonjs/core';
import { canvas, flat, texFrom, type Materials } from './textures';

export function buildScrewGun(scene: Scene, M: Materials, cam: Camera) {
  const gun = new TransformNode('gun', scene); gun.parent = cam; gun.rotation.set(0.04, -0.06, 0);
  const gp = <T extends Mesh>(m: T, x: number, y: number, z: number) => { m.parent = gun; m.position.set(x, y, z); m.renderingGroupId = 1; m.isPickable = false; return m; };
  const box = (n: string, w: number, h: number, d: number, m: StandardMaterial) => { const b = MeshBuilder.CreateBox(n, { width: w, height: h, depth: d }, scene); b.material = m; return b; };

  const motor = gp(MeshBuilder.CreateCylinder('gm', { diameter: 0.056, height: 0.15, tessellation: 28 }, scene), 0, 0, 0); motor.rotation.x = Math.PI / 2; motor.material = M.bluePl;
  const cap = gp(MeshBuilder.CreateSphere('gc', { diameter: 0.056, segments: 16 }, scene), 0, 0, -0.075); cap.scaling.z = 0.55; cap.material = M.rubber;
  const ring = gp(MeshBuilder.CreateCylinder('gr', { diameter: 0.05, height: 0.02, tessellation: 24 }, scene), 0, 0, 0.085); ring.rotation.x = Math.PI / 2; ring.material = M.rubber;
  const nose = gp(MeshBuilder.CreateCylinder('gn', { diameterTop: 0.022, diameterBottom: 0.04, height: 0.045, tessellation: 24 }, scene), 0, 0, 0.115); nose.rotation.x = Math.PI / 2; nose.material = flat(scene, 'gmet', '#5a5f66', 0.6, 70);
  const sleeve = gp(MeshBuilder.CreateCylinder('gs', { diameter: 0.02, height: 0.028, tessellation: 20 }, scene), 0, 0, 0.15); sleeve.rotation.x = Math.PI / 2; sleeve.material = M.steel;
  for (let i = 0; i < 4; i++) for (const sx of [0.029, -0.029]) gp(box('vent', 0.004, 0.03, 0.006, M.rubber), sx, 0, -0.05 + i * 0.011);
  const ledM = flat(scene, 'ledm', '#ffffff'); ledM.emissiveColor = new Color3(1, 1, 0.9);
  gp(MeshBuilder.CreateSphere('led', { diameter: 0.008 }, scene), 0, -0.03, 0.085).material = ledM;
  const handle = gp(MeshBuilder.CreateCapsule('gh', { radius: 0.022, height: 0.14, tessellation: 16 }, scene), 0, -0.085, -0.03); handle.rotation.x = -0.28; handle.scaling.x = 0.85; handle.material = M.rubber;
  gp(box('go', 0.046, 0.12, 0.02, M.bluePl), 0, -0.08, -0.052).rotation.x = -0.28;
  gp(box('gt', 0.014, 0.03, 0.016, flat(scene, 'trig', '#d8342a', 0.4)), 0, -0.045, 0.005).rotation.x = -0.28;
  gp(box('gb', 0.07, 0.045, 0.1, M.bluePl), 0, -0.17, -0.045);
  gp(box('gbb', 0.074, 0.015, 0.104, M.rubber), 0, -0.198, -0.045);
  { const { cv, g } = canvas(128, 64); g.fillStyle = '#1f6fe5'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#fff'; g.font = 'bold 34px sans-serif'; g.fillText('18V', 30, 46);
    const m = new StandardMaterial('blm', scene); m.diffuseTexture = texFrom(scene, 'bl8', cv); m.specularColor = new Color3(0.4, 0.4, 0.4);
    const lab = gp(MeshBuilder.CreatePlane('blab', { width: 0.06, height: 0.03 }, scene), 0.0355, -0.17, -0.045); lab.rotation.y = -Math.PI / 2; lab.material = m; }
  gp(box('gcl', 0.003, 0.035, 0.05, M.steel), -0.026, -0.1, -0.03).rotation.x = -0.28;
  const bit = gp(MeshBuilder.CreateCylinder('gbit', { diameter: 0.0065, height: 0.03, tessellation: 6 }, scene), 0, 0, 0.175); bit.rotation.x = Math.PI / 2; bit.material = M.steel;
  // glove
  const palm = gp(MeshBuilder.CreateCapsule('palm', { radius: 0.035, height: 0.1, tessellation: 12 }, scene), 0.004, -0.09, -0.05); palm.rotation.x = -0.28; palm.scaling.set(0.9, 1, 0.85); palm.material = M.leather;
  for (let i = 0; i < 4; i++) { const f = gp(MeshBuilder.CreateCapsule('f', { radius: 0.0115, height: 0.06, tessellation: 10 }, scene), -0.026, -0.055 - i * 0.022, -i * 0.006); f.rotation.set(0, 0, Math.PI / 2); f.material = M.leather; }
  const th = gp(MeshBuilder.CreateCapsule('th', { radius: 0.012, height: 0.06, tessellation: 10 }, scene), 0.028, -0.045, -0.03); th.rotation.set(-0.6, 0, -0.3); th.material = M.leather;
  const cuff = gp(MeshBuilder.CreateCylinder('cuff', { diameter: 0.085, height: 0.06, tessellation: 16 }, scene), 0.005, -0.16, -0.11); cuff.rotation.x = -0.9; cuff.material = flat(scene, 'cuffm', '#2e5a8a', 0.1);
  scene.setRenderingAutoClearDepthStencil(1, false, true, false);
  return { gun, bit };
}

/** A black phosphate drywall screw, #6 x 1-1/4 in. */
export function screwMesh(scene: Scene, M: Materials) {
  const head = MeshBuilder.CreateCylinder('sh', { diameterTop: 0.0095, diameterBottom: 0.004, height: 0.004, tessellation: 16 }, scene); head.position.y = 0.002;
  const shaft = MeshBuilder.CreateCylinder('ss', { diameter: 0.0036, height: 0.026, tessellation: 8 }, scene); shaft.position.y = -0.013;
  const tip = MeshBuilder.CreateCylinder('st', { diameterTop: 0.0036, diameterBottom: 0, height: 0.006, tessellation: 8 }, scene); tip.position.y = -0.029;
  const thread = MeshBuilder.CreateTorus('th', { diameter: 0.0045, thickness: 0.0012, tessellation: 8 }, scene); thread.position.y = -0.012; thread.scaling.y = 3;
  const m = Mesh.MergeMeshes([head, shaft, tip, thread], true, true)!; m.name = 'screw'; m.material = M.blackScrew; m.rotation.x = Math.PI / 2; m.isPickable = false;
  return m;
}

/** Khelil's gloved hand holding a tape measure (shown during measuring). */
export function buildTapeInHand(scene: Scene, M: Materials, cam: Camera) {
  const node = new TransformNode('tapeHand', scene); node.parent = cam; node.position.set(0.22, -0.22, 0.45); node.rotation.set(0.1, -0.35, 0);
  const tp = <T extends Mesh>(m: T, x: number, y: number, z: number) => { m.parent = node; m.position.set(x, y, z); m.renderingGroupId = 1; m.isPickable = false; return m; };
  const body = tp(MeshBuilder.CreateCylinder('thb', { diameter: 0.075, height: 0.036, tessellation: 28 }, scene), 0, 0, 0); body.rotation.z = Math.PI / 2; body.material = M.yellowPl;
  tp(MeshBuilder.CreateBox('ths', { width: 0.036, height: 0.075, depth: 0.05 }, scene), 0, 0, 0.012).material = M.yellowPl;
  const band = tp(MeshBuilder.CreateTorus('thr', { diameter: 0.075, thickness: 0.013, tessellation: 28 }, scene), 0, 0, 0); band.rotation.z = Math.PI / 2; band.material = M.rubber;
  tp(MeshBuilder.CreateBox('thl', { width: 0.012, height: 0.012, depth: 0.022 }, scene), 0, 0.04, 0.005).material = M.rubber;
  const { cv, g } = canvas(64, 64); g.fillStyle = '#1b1b1b'; g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2); g.fill(); g.fillStyle = '#f2c230'; g.font = 'bold 18px sans-serif'; g.fillText('25ft', 13, 38);
  const lm = new StandardMaterial('thlab', scene); lm.diffuseTexture = texFrom(scene, 'thlabT', cv);
  const lab = tp(MeshBuilder.CreateDisc('thd', { radius: 0.024, tessellation: 24 }, scene), -0.0185, 0, 0); lab.rotation.y = -Math.PI / 2; lab.material = lm;
  const palm = tp(MeshBuilder.CreateCapsule('tpalm', { radius: 0.034, height: 0.1, tessellation: 12 }, scene), 0.03, -0.02, -0.02); palm.rotation.set(0.2, 0, 0.3); palm.material = M.leather;
  for (let i = 0; i < 4; i++) { const f = tp(MeshBuilder.CreateCapsule('tf', { radius: 0.011, height: 0.06, tessellation: 10 }, scene), -0.022, 0.025 - i * 0.02, 0.02); f.rotation.set(0, 0, Math.PI / 2); f.material = M.leather; }
  const cuff = tp(MeshBuilder.CreateCylinder('tcuff', { diameter: 0.085, height: 0.06, tessellation: 16 }, scene), 0.05, -0.08, -0.08); cuff.rotation.x = -0.9; cuff.material = flat(scene, 'tcuffm', '#2e5a8a', 0.1);
  node.setEnabled(false);
  return node;
}

/** The yellow tape blade with inch marks, 1 unit long along x; scale x to the pulled length. */
export function buildTapeBlade(scene: Scene) {
  const { cv, g } = canvas(512, 32); g.fillStyle = '#f5cf2a'; g.fillRect(0, 0, 512, 32); g.fillStyle = '#151515';
  for (let i = 0; i < 64; i++) { const x = i / 16 * 128; const L = i % 16 === 0 ? 20 : i % 8 === 0 ? 14 : i % 4 === 0 ? 10 : i % 2 === 0 ? 7 : 4; g.fillRect(x, 0, 1.5, L); }
  const m = new StandardMaterial('bladeM', scene); const t = texFrom(scene, 'bladeT', cv); m.diffuseTexture = t; m.specularColor = new Color3(0.5, 0.5, 0.4); m.specularPower = 50;
  const blade = MeshBuilder.CreatePlane('blade', { width: 1, height: 1 * 0.0254 }, scene); blade.material = m; blade.isPickable = false;
  const hook = MeshBuilder.CreateBox('bladeHook', { width: 0.003, height: 0.03, depth: 0.016 }, scene); hook.material = flat(scene, 'hookM', '#c4c9d0', 0.9, 90); hook.isPickable = false;
  blade.setEnabled(false); hook.setEnabled(false);
  return { blade, hook, tex: t };
}
