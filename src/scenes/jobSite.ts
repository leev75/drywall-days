// The first job site: a bare room with one framed wall. Built from the wall model so the 3D studs
// always match the rules.
import {
  Color3, DirectionalLight, HDRCubeTexture, HemisphericLight, MeshBuilder, PointLight, ShadowGenerator, SpotLight,
  Vector3, type AbstractMesh, type Material, type Mesh, type Scene,
} from '@babylonjs/core';
import { boardCanvas, type Materials } from '../render/textures';
import { ASSETS, canvasPbr, solidPbr, tiledBox } from '../render/pbr';
import { buildHouse } from './house';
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
  const W = wall.widthIn * IN, D = 4, H = wall.heightIn * IN, ZW = D / 2;
  const xToScene = (xIn: number) => -W / 2 + xIn * IN;
  const xToWall = (x: number) => (x + W / 2) / IN;

  // light: a real interior light capture for soft bounce light, the sun through the windows, and work lights
  // HDR sky light, stored as base64 text so the preview host can serve it
  scene.environmentIntensity = 0.7;
  fetch(`${ASSETS}hdri/interior_construction.hdr.txt`).then((r) => r.text()).then((b64) => {
    const bytes = Uint8Array.from(atob(b64.trim()), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes]));
    scene.environmentTexture = new HDRCubeTexture(url, scene, 256, false, true, false, true);
  }).catch((e) => console.warn('sky light not loaded', e));
  const hemi = new HemisphericLight('h', new Vector3(0, 1, 0), scene); hemi.intensity = 0.3; hemi.groundColor = Color3.FromHexString('#6b5a48');
  const sun = new DirectionalLight('sun', new Vector3(0.62, -0.5, 0.3).normalize(), scene); sun.position = new Vector3(-12, 10, -6); sun.intensity = 4.5; sun.diffuse = Color3.FromHexString('#fff0d8');
  const shadows = new ShadowGenerator(4096, sun); shadows.usePercentageCloserFiltering = true; shadows.filteringQuality = ShadowGenerator.QUALITY_HIGH; shadows.bias = 0.0015; shadows.normalBias = 0.02;
  sun.shadowMinZ = 1; sun.shadowMaxZ = 40; sun.autoUpdateExtends = false; sun.orthoLeft = -9; sun.orthoRight = 9; sun.orthoTop = 9; sun.orthoBottom = -9;
  const cast = <T extends AbstractMesh>(m: T) => { shadows.addShadowCaster(m, true); m.receiveShadows = true; return m; };

  const statics: Mesh[] = []; const props: PropDef[] = [];
  const box = (n: string, w: number, h: number, d: number, x: number, y: number, z: number, m: Material, col = true, tile = 0) => {
    const b = tile ? tiledBox(scene, n, w, h, d, tile) : MeshBuilder.CreateBox(n, { width: w, height: h, depth: d }, scene);
    b.position.set(x, y, z); b.material = m; b.checkCollisions = col; b.receiveShadows = true; return b;
  };
  const stat = (m: Mesh) => { statics.push(m); return m; };

  // the whole house floor around the job room
  const house = buildHouse(scene, { W, H, ZW, box, stat, cast });

  // framing of the job wall, from the wall model (an interior partition: you can see between the studs)
  const studT = 1.5 * IN, studD = 3.5 * IN;
  const yIn = (y: number) => y * IN;
  wall.members.forEach((m, i) => {
    const horizontal = m.kind === 'plate' || m.kind === 'header';
    stat(cast(box(m.kind + i, m.w * IN, m.h * IN, m.kind === 'header' ? studD * 0.95 : studD, xToScene(m.x + m.w / 2), yIn(m.y + m.h / 2), ZW, horizontal ? house.woodH : house.woodV, true, 0.6)));
  });
  const s7 = xToScene(wall.studs.find((x) => x > 140) ?? wall.studs[wall.studs.length - 2]);
  cast(box('ebox', 0.06, 0.1, 0.06, s7 + studT / 2 + 0.03, 0.4, ZW - 0.01, solidPbr(scene, 'eb', '#2c5dc9', 0.5), false));
  const wire = MeshBuilder.CreateTube('wire', { path: [new Vector3(s7 + 0.05, 0.45, ZW), new Vector3(s7 + 0.05, 1.2, ZW + 0.02), new Vector3(s7 + 0.1, H - 0.1, ZW + 0.02)], radius: 0.005 }, scene);
  wire.material = solidPbr(scene, 'wm', '#f3f0e6', 0.5);

  // the hung sheet, with pencil marks over each stud
  const SW = sheet.w * IN, SH = sheet.h * IN;
  const sheetZ = ZW - studD / 2 - 0.0064;
  const hungCv = boardCanvas();
  { const g = hungCv.getContext('2d')!; g.strokeStyle = 'rgba(55,55,65,.6)'; g.lineWidth = 2;
    studsUnder(wall, sheet).forEach((xIn) => { const u = (xIn - sheet.x) / sheet.w * 512; g.beginPath(); g.moveTo(u + 0.5, 16); g.lineTo(u - 0.5, 1008); g.stroke(); for (let k = 0; k < 7; k++) { g.beginPath(); g.moveTo(u - 6, 40 + k * 155); g.lineTo(u + 6, 40 + k * 155); g.stroke(); } }); }
  const hungMat = canvasPbr(scene, 'hung', hungCv, 'white_plaster_02', 0.25);
  const sheetMesh = stat(box('sheet', SW, SH - 0.012, 0.0127, xToScene(sheet.x) + SW / 2, SH / 2 + 0.006, sheetZ, hungMat));
  sheetMesh.rotation.y = Math.PI; cast(sheetMesh);
  const sheetFace = sheetZ - 0.00635;
  const boardMat = canvasPbr(scene, 'board', boardCanvas(), 'white_plaster_02', 0.25);
  (M as any).board = boardMat; // loose boards use the same realistic face

  // every code-built object gets realistic PBR materials too
  Object.assign(M as any, {
    woodV: house.woodV, woodH: house.woodH, woodStamp: house.woodV,
    steel: solidPbr(scene, 'steelPbr', '#c9ced4', 0.3, 1), blackScrew: solidPbr(scene, 'screwPbr', '#202124', 0.45, 0.6),
    rubber: solidPbr(scene, 'rubberPbr', '#1f2023', 0.85), bluePl: solidPbr(scene, 'bluePbr', '#1c5fd0', 0.4),
    yellowPl: house.yellow, orangePl: solidPbr(scene, 'orangePbr', '#f07018', 0.4), leather: solidPbr(scene, 'leatherPbr', '#b98a52', 0.8),
    trim: house.trim, frame: house.frame,
  });
  for (const [x, z] of house.lamps) { const l = new PointLight('lamp', new Vector3(x, 2.25, z), scene); l.intensity = 8; l.range = 8; l.diffuse = Color3.FromHexString('#ffe6c4'); }

  // leaning stack (static)
  for (let i = 0; i < 3; i++) { const b = stat(cast(box('stack' + i, SW, SH * 0.97, 0.0127, 1.2, SH * 0.97 / 2 * Math.cos(0.1), ZW - 0.25 - i * 0.014, boardMat))); b.rotation.x = 0.1; }

  buildProps(scene, M, { W, D, H, ZW, SW, SH, studT, studD }, props, statics, box as any, cast);

  // work light on a pole, lighting the wall
  cast(box('wlh', 0.26, 0.19, 0.08, -1.95, 1.55, 0.4, house.yellow, false));
  const glowM = solidPbr(scene, 'glowm', '#fff6dc'); glowM.emissiveColor = Color3.FromHexString('#fff2c8'); glowM.emissiveIntensity = 2;
  box('wlg', 0.21, 0.14, 0.01, -1.95, 1.55, 0.44, glowM, false);
  cast(box('wlp', 0.025, 1.55, 0.025, -1.95, 0.77, 0.38, house.black, false));
  const wl = new SpotLight('wl', new Vector3(-1.95, 1.55, 0.46), new Vector3(0.4, -0.1, 1), 1.6, 6, scene); wl.intensity = 18; wl.diffuse = Color3.FromHexString('#fff0d0'); wl.range = 7;
  const bulb = new PointLight('bulb', new Vector3(0, 2.3, 0), scene); bulb.intensity = 6; bulb.diffuse = Color3.FromHexString('#ffe2b5'); bulb.range = 6;

  return { W, D, H, ZW, statics, props, sheetMesh, sheetFace, xToScene, xToWall, shadows, cast };
}

import { buildProps } from './props';
