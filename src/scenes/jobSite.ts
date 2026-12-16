// The first job site: a bare room with one framed wall. Built from the wall model so the 3D studs
// always match the rules.
import {
  Color3, DirectionalLight, HemisphericLight, MeshBuilder, PointLight, ShadowGenerator, SpotLight, StandardMaterial,
  Vector3, type AbstractMesh, type Mesh, type Scene,
} from '@babylonjs/core';
import { flat, fbm, mix, pix, texFrom, type Materials } from '../render/textures';
import { boardCanvas, texturedMat } from '../render/textures';
import { studsUnder, type Sheet, type Wall } from '../systems/wallModel';

export const IN = 0.0254;
export interface PropDef { mesh: Mesh; mass: number; name: string; shape: 'box' | 'hull' | 'cyl' }

export interface JobSite {
  W: number; D: number; H: number; ZW: number;
  statics: Mesh[]; props: PropDef[];
  sheetMesh: Mesh; sheetFace: number;
  /** wall inches -> scene x */ xToScene(xIn: number): number;
  /** scene x -> wall inches */ xToWall(x: number): number;
  shadows: ShadowGenerator;
  cast(m: AbstractMesh): AbstractMesh;
}

export function buildJobSite(scene: Scene, M: Materials, wall: Wall, sheet: Sheet): JobSite {
  const W = wall.widthIn * IN, D = 4, H = wall.heightIn * IN + 0.0, ZW = D / 2;
  const xToScene = (xIn: number) => -W / 2 + xIn * IN;
  const xToWall = (x: number) => (x + W / 2) / IN;

  // lights
  const hemi = new HemisphericLight('h', new Vector3(0, 1, 0), scene); hemi.intensity = 0.75; hemi.groundColor = Color3.FromHexString('#7a6652'); hemi.diffuse = Color3.FromHexString('#fff1dc');
  const sun = new DirectionalLight('sun', new Vector3(0.25, -0.55, 0.8), scene); sun.position = new Vector3(-1, 4, -5); sun.intensity = 1.6; sun.diffuse = Color3.FromHexString('#ffe4bd');
  const fill = new DirectionalLight('fill', new Vector3(-0.55, -0.45, -0.35), scene); fill.intensity = 0.45; fill.diffuse = Color3.FromHexString('#e8eeff'); fill.specular = new Color3(0, 0, 0);
  const lamp = new PointLight('lamp', new Vector3(0, 2.15, 0.2), scene); lamp.intensity = 0.35; lamp.diffuse = Color3.FromHexString('#ffdcae'); lamp.range = 6;
  const shadows = new ShadowGenerator(2048, sun); shadows.usePercentageCloserFiltering = true; shadows.filteringQuality = ShadowGenerator.QUALITY_HIGH; shadows.bias = 0.004; shadows.normalBias = 0.03;
  const cast = <T extends AbstractMesh>(m: T) => { shadows.addShadowCaster(m, true); m.receiveShadows = true; return m; };

  const statics: Mesh[] = []; const props: PropDef[] = [];
  const box = (n: string, w: number, h: number, d: number, x: number, y: number, z: number, m: StandardMaterial, col = true) => {
    const b = MeshBuilder.CreateBox(n, { width: w, height: h, depth: d }, scene); b.position.set(x, y, z); b.material = m; b.checkCollisions = col; b.receiveShadows = true; return b;
  };
  const stat = (m: Mesh) => { statics.push(m); return m; };

  // room shell
  stat(box('floor', W + 2, 0.1, D + 2, 0, -0.05, 0, M.floor));
  stat(box('ceil', W, 0.06, D, 0, H + 0.03, 0, M.ceil));
  stat(box('wallL', 0.1, H, D, -W / 2 - 0.05, H / 2, 0, M.paint));
  stat(box('wallR', 0.1, H, D, W / 2 + 0.05, H / 2, 0, M.paint));
  stat(box('wallF1', 1.8, H, 0.1, -1.6, H / 2, -D / 2 - 0.05, M.paint));
  stat(box('wallF2', 1.8, H, 0.1, 1.6, H / 2, -D / 2 - 0.05, M.paint));
  stat(box('wallF3', 1.4, 0.9, 0.1, 0, 0.45, -D / 2 - 0.05, M.paint));
  stat(box('wallF4', 1.4, 0.44, 0.1, 0, H - 0.22, -D / 2 - 0.05, M.paint));
  box('skL', 0.02, 0.1, D, -(W / 2 - 0.01), 0.05, 0, M.trim, false);
  box('skR', 0.02, 0.1, D, W / 2 - 0.01, 0.05, 0, M.trim, false);
  // window
  box('wfB', 1.44, 0.05, 0.14, 0, 0.9, -D / 2 - 0.05, M.frame, false); box('wfT', 1.44, 0.05, 0.14, 0, H - 0.44, -D / 2 - 0.05, M.frame, false);
  box('wfL', 0.05, 1.1, 0.14, -0.7, 1.45, -D / 2 - 0.05, M.frame, false); box('wfR', 0.05, 1.1, 0.14, 0.7, 1.45, -D / 2 - 0.05, M.frame, false); box('wfM', 0.04, 1.1, 0.06, 0, 1.45, -D / 2 - 0.05, M.frame, false);
  const outM = new StandardMaterial('out', scene); outM.disableLighting = true;
  outM.emissiveTexture = texFrom(scene, 'outT', pix(256, 256, (x, y) => {
    const t = y / 256; if (t > 0.62) { const n = fbm(x / 12, y / 12, 3, 22); return [90 + n * 40, 140 + n * 40, 70 + n * 20]; }
    const tr = fbm(x / 18, y / 10, 3, 15); if (t > 0.4 && tr > 0.55) return [70, 115, 60]; return mix([150, 200, 245], [220, 235, 250], t / 0.62);
  }));
  const outside = MeshBuilder.CreatePlane('outside', { width: 6, height: 4 }, scene); outside.position.set(0, 1.4, -D / 2 - 2.5); outside.rotation.y = Math.PI; outside.material = outM;
  const glass = MeshBuilder.CreatePlane('glass', { width: 1.36, height: 1.06 }, scene); glass.position.set(0, 1.45, -D / 2 - 0.03); glass.rotation.y = Math.PI;
  const gm = flat(scene, 'gm', '#bfe0ff', 1, 128); gm.alpha = 0.12; glass.material = gm; glass.isPickable = false;

  // framing from the wall model
  const studT = 1.5 * IN, studD = 3.5 * IN;
  const yIn = (y: number) => y * IN;
  wall.members.forEach((m, i) => {
    const horizontal = m.kind === 'plate' || m.kind === 'header';
    const mat = horizontal ? M.woodH : i === 5 ? M.woodStamp : M.woodV;
    stat(cast(box(m.kind + i, m.w * IN, m.h * IN, m.kind === 'header' ? studD * 0.95 : studD, xToScene(m.x + m.w / 2), yIn(m.y + m.h / 2), ZW, mat)));
  });
  const sz = ZW + studD / 2 + 0.006;
  const door = wall.openings.find((o) => o.kind === 'door');
  if (door) {
    const l = door.x * IN, r = (door.x + door.w) * IN, top = (door.y + door.h) * IN;
    stat(box('sheathL', l, H, 0.012, -W / 2 + l / 2, H / 2, sz, M.osb));
    stat(box('sheathR', W - r, H, 0.012, -W / 2 + r + (W - r) / 2, H / 2, sz, M.osb));
    stat(box('sheathT', r - l, H - top, 0.012, -W / 2 + (l + r) / 2, top + (H - top) / 2, sz, M.osb));
    // a small closet seen through the doorway
    const cw = r - l + 0.4, cx = -W / 2 + (l + r) / 2;
    const dark = flat(scene, 'closet', '#8f8574', 0.05);
    stat(box('closetBack', cw, H, 0.05, cx, H / 2, sz + 0.9, dark));
    stat(box('closetL', 0.05, H, 0.9, cx - cw / 2, H / 2, sz + 0.45, dark));
    stat(box('closetR', 0.05, H, 0.9, cx + cw / 2, H / 2, sz + 0.45, dark));
    box('closetTop', cw, 0.05, 0.9, cx, H, sz + 0.45, dark, false);
  } else stat(box('sheath', W, H, 0.012, 0, H / 2, sz, M.osb));
  const s7 = xToScene(wall.studs.find((x) => x > 140) ?? wall.studs[wall.studs.length - 2]);
  cast(box('ebox', 0.06, 0.1, 0.06, s7 + studT / 2 + 0.03, 0.4, ZW - 0.01, flat(scene, 'eb', '#2c5dc9', 0.4), false));
  const wire = MeshBuilder.CreateTube('wire', { path: [new Vector3(s7 + 0.05, 0.45, ZW), new Vector3(s7 + 0.05, 1.2, ZW + 0.02), new Vector3(s7 + 0.1, H - 0.1, ZW + 0.02)], radius: 0.005 }, scene);
  wire.material = flat(scene, 'wm', '#f3f0e6', 0.3);

  // the hung sheet, with pencil marks over each stud
  const SW = sheet.w * IN, SH = sheet.h * IN;
  const sheetZ = ZW - studD / 2 - 0.0064;
  const hungCv = boardCanvas();
  { const g = hungCv.getContext('2d')!; g.strokeStyle = 'rgba(55,55,65,.6)'; g.lineWidth = 2;
    studsUnder(wall, sheet).forEach((xIn) => { const u = (xIn - sheet.x) / sheet.w * 512; g.beginPath(); g.moveTo(u + 0.5, 16); g.lineTo(u - 0.5, 1008); g.stroke(); for (let k = 0; k < 7; k++) { g.beginPath(); g.moveTo(u - 6, 40 + k * 155); g.lineTo(u + 6, 40 + k * 155); g.stroke(); } }); }
  const hungMat = texturedMat(scene, 'hung', hungCv, { bump: 1.2, spec: 0.04, power: 8 });
  const sheetMesh = stat(box('sheet', SW, SH - 0.012, 0.0127, xToScene(sheet.x) + SW / 2, SH / 2 + 0.006, sheetZ, hungMat));
  sheetMesh.rotation.y = Math.PI; cast(sheetMesh);
  const sheetFace = sheetZ - 0.00635;

  // leaning stack (static)
  for (let i = 0; i < 3; i++) { const b = stat(cast(box('stack' + i, SW, SH * 0.97, 0.0127, 1.2, SH * 0.97 / 2 * Math.cos(0.1), ZW - 0.25 - i * 0.014, M.board))); b.rotation.x = 0.1; }

  buildProps(scene, M, { W, D, H, ZW, SW, SH, studT, studD }, props, statics, box, cast);

  // work light on a pole
  cast(box('wlh', 0.26, 0.19, 0.08, -1.95, 1.55, 0.4, M.yellowPl, false));
  const glowM = flat(scene, 'glowm', '#fff6dc'); glowM.emissiveColor = Color3.FromHexString('#fff2c8');
  box('wlg', 0.21, 0.14, 0.01, -1.95, 1.55, 0.44, glowM, false);
  cast(box('wlp', 0.025, 1.55, 0.025, -1.95, 0.77, 0.38, M.rubber, false));
  const wl = new SpotLight('wl', new Vector3(-1.95, 1.55, 0.46), new Vector3(0.4, -0.1, 1), 1.6, 6, scene); wl.intensity = 0.6; wl.diffuse = Color3.FromHexString('#fff0d0'); wl.range = 6;

  return { W, D, H, ZW, statics, props, sheetMesh, sheetFace, xToScene, xToWall, shadows, cast };
}

import { buildProps } from './props';
