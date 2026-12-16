// The cutting station: a full 4 x 8 sheet across two sawhorses, the offcut pile, and the
// hand tools that follow the crosshair (pencil, chalk line, utility knife, rasp).
// Positions use the sheet's own inches: u along the 96 in length (+x), v across the 48 in width (+z)
// measured from the factory edge nearest the player.
import { Color3, DynamicTexture, Mesh, MeshBuilder, PBRMaterial, StandardMaterial, TransformNode, Vector3, VertexBuffer, type Scene, type LinesMesh } from '@babylonjs/core';
import { canvasPbr, solidPbr } from '../render/pbr';
import { canvas, pix } from '../render/textures';
import { IN, type JobSite } from './jobSite';

export const SHEET = { L: 96, W: 48, T: 0.5 };
export const STATION = { cx: 0.2, cz: -0.7, top: 0.775 + SHEET.T * IN };
const X0 = STATION.cx - (SHEET.L / 2) * IN, Z0 = STATION.cz - (SHEET.W / 2) * IN;
/** sheet inches -> scene position on the top face */
export const toScene = (u: number, v: number, lift = 0) => new Vector3(X0 + u * IN, STATION.top + lift, Z0 + v * IN);
export const fromScene = (p: Vector3) => ({ u: (p.x - X0) / IN, v: (p.z - Z0) / IN });

function faceCanvas() {
  // smooth light face paper, faint tapered long edges (at v = 0 and v = 48)
  return pix(256, 512, (x, y) => {
    const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; const r = (n - Math.floor(n)) * 5;
    const e = Math.min(x, 255 - x); const taper = e < 10 ? (10 - e) * 0.9 : 0;
    const c = 240 - r - taper; return [c, c - 1, c - 6];
  });
}
function backCanvas() {
  const cv = pix(256, 512, (x, y) => { const n = Math.sin(x * 3.1 + y * 7.7) * 9999; const r = (n - Math.floor(n)) * 14; const c = 172 - r; return [c, c - 2, c - 6]; });
  const g = cv.getContext('2d')!; g.save(); g.translate(128, 0); g.rotate(Math.PI / 2); g.fillStyle = 'rgba(40,60,110,.55)'; g.font = 'bold 15px sans-serif';
  for (let k = 0; k < 3; k++) g.fillText('1/2 in REGULAR GYPSUM BOARD · ASTM C1396 · BACK', 10 + k * 180 - 100, 8 + k * 60 - 60);
  g.restore(); return cv;
}

export interface CutStation {
  root: TransformNode;
  /** rebuild the sheet as one piece (null) or split at the line v = cutV (keeper 0..cutV, offcut cutV..48) */
  build(cutV: number | null): { keeper: TransformNode; offcut: TransformNode | null };
  keeper: TransformNode | null; offcut: TransformNode | null;
  marks: TransformNode; chalk: Mesh; chalkGap: Mesh; string: Mesh; chalkBox: TransformNode;
  pencil: TransformNode; knife: TransformNode; rasp: TransformNode; tapeBlade: Mesh; tapeHook: Mesh;
  scoreLines: (paths: Vector3[][], color: Color3) => LinesMesh | null;
  crumbs: Mesh[]; offcutPile: Mesh; collider: Mesh;
  addMark(u: number, v: number): Mesh; clearMarks(): void;
}

export function buildCutStation(scene: Scene, site: JobSite, tape: { blade: Mesh; hook: Mesh }): CutStation {
  const faceM = canvasPbr(scene, 'cutFace', faceCanvas(), 'white_plaster_02', 0.15, 0.9);
  const backM = canvasPbr(scene, 'cutBack', backCanvas(), 'white_plaster_02', 0.35, 0.95);
  const coreM = solidPbr(scene, 'gypsum', '#ece7dc', 0.95);
  const root = new TransformNode('workSheet', scene); root.position.set(STATION.cx, STATION.top - (SHEET.T * IN) / 2, STATION.cz);

  /** one rectangular slab of board covering u0..u1, v0..v1, with texture continuous across pieces */
  const slab = (name: string, v0: number, v1: number, parent: TransformNode) => {
    const node = new TransformNode(name, scene); node.parent = parent;
    const w = SHEET.L * IN, d = (v1 - v0) * IN, t = SHEET.T * IN;
    const uv = (m: Mesh) => { // texture x follows v (0..48), texture y follows u (0..96)
      const p = m.getVerticesData(VertexBuffer.PositionKind)!; const out: number[] = [];
      for (let i = 0; i < p.length; i += 3) { const u = p[i] / IN + SHEET.L / 2, v = p[i + 2] / IN + (v0 + v1) / 2; out.push(v / SHEET.W, u / SHEET.L); }
      m.setVerticesData(VertexBuffer.UVKind, out);
    };
    const top = MeshBuilder.CreateGround(name + 'F', { width: w, height: d }, scene); top.parent = node; top.position.y = t / 2 + 0.0002; uv(top); top.material = faceM;
    const bot = MeshBuilder.CreateGround(name + 'B', { width: w, height: d }, scene); bot.parent = node; bot.rotation.x = Math.PI; bot.position.y = -t / 2 - 0.0002; uv(bot); bot.material = backM;
    const core = MeshBuilder.CreateBox(name + 'C', { width: w, height: t, depth: d }, scene); core.parent = node; core.material = coreM;
    node.position.z = ((v0 + v1) / 2 - SHEET.W / 2) * IN;
    for (const m of [top, bot, core]) { m.isPickable = false; m.receiveShadows = true; site.cast(m); }
    return node;
  };

  const st = {} as CutStation;
  st.root = root; st.keeper = null; st.offcut = null;
  st.build = (cutV) => {
    st.keeper?.dispose(); st.offcut?.dispose();
    if (cutV === null) { st.keeper = slab('sheetWhole', 0, SHEET.W, root); st.offcut = null; }
    else {
      st.keeper = slab('keeper', 0, cutV, root);
      // the offcut hinges on its edge at the line, so it can fold down when snapped
      const hinge = new TransformNode('offHinge', scene); hinge.parent = root; hinge.position.set(0, -(SHEET.T * IN) / 2, (cutV - SHEET.W / 2) * IN);
      const o = slab('offcut', cutV, SHEET.W, hinge); o.position.z -= (cutV - SHEET.W / 2) * IN; o.position.y = (SHEET.T * IN) / 2;
      st.offcut = hinge;
    }
    return { keeper: st.keeper!, offcut: st.offcut };
  };

  // pencil V marks
  st.marks = new TransformNode('marks', scene);
  // (lit materials are PBR: plain StandardMaterial washes out to white under the realistic light levels)
  const lead = solidPbr(scene, 'lead', '#1d1e22', 0.45, 0.3);
  st.addMark = (u, v) => {
    const a = MeshBuilder.CreateBox('vA', { width: 0.0016, height: 0.0004, depth: 0.03 }, scene), b = a.clone('vB');
    a.rotation.y = 0.45; b.rotation.y = -0.45; a.position.set(0.006, 0, 0.012); b.position.set(-0.006, 0, 0.012);
    const m = Mesh.MergeMeshes([a, b], true)!; m.material = lead; m.isPickable = false; m.parent = st.marks;
    m.position.copyFrom(toScene(u, v, 0.0006)); m.rotation.y = Math.PI / 2; return m;
  };
  st.clearMarks = () => st.marks.getChildMeshes().forEach((m) => m.dispose());

  // chalk line on the sheet, the red miss marker and the taut string
  const blue = solidPbr(scene, 'chalkBlue', '#2f6fe0', 0.95);
  st.chalk = MeshBuilder.CreateBox('chalk', { width: 1, height: 0.0004, depth: 0.008 }, scene); st.chalk.material = blue; st.chalk.isPickable = false; st.chalk.setEnabled(false);
  const red = solidPbr(scene, 'gapRed', '#e0261a', 0.6); red.emissiveColor = new Color3(0.5, 0.05, 0.02);
  st.chalkGap = MeshBuilder.CreateBox('gap', { width: 0.005, height: 0.0005, depth: 1 }, scene); st.chalkGap.material = red; st.chalkGap.isPickable = false; st.chalkGap.setEnabled(false);
  const twine = solidPbr(scene, 'twine', '#4a7fe0', 0.9);
  st.string = MeshBuilder.CreateBox('string', { width: 1, height: 0.003, depth: 0.003 }, scene); st.string.material = twine; st.string.isPickable = false; st.string.setEnabled(false);
  st.chalkBox = new TransformNode('chalkBox', scene);
  { const b = MeshBuilder.CreateBox('cbx', { width: 0.07, height: 0.045, depth: 0.03 }, scene); b.material = solidPbr(scene, 'cbBlue', '#1f5fd0', 0.5); b.parent = st.chalkBox; b.position.y = 0.03;
    const c = MeshBuilder.CreateCylinder('cbc', { diameter: 0.03, height: 0.034, tessellation: 16 }, scene); c.rotation.x = Math.PI / 2; c.material = solidPbr(scene, 'cbCrank', '#d9d9d9', 0.4, 0.8); c.parent = st.chalkBox; c.position.set(-0.01, 0.03, 0); }
  st.chalkBox.setEnabled(false);

  // pencil
  st.pencil = new TransformNode('pencil', scene);
  { const body = MeshBuilder.CreateBox('pb', { width: 0.007, height: 0.15, depth: 0.012 }, scene); body.material = solidPbr(scene, 'carp', '#d22b22', 0.6); body.parent = st.pencil; body.position.y = 0.085;
    const tip = MeshBuilder.CreateCylinder('pt', { diameterTop: 0.009, diameterBottom: 0.001, height: 0.012, tessellation: 8 }, scene); tip.material = solidPbr(scene, 'pwood', '#e2c08e', 0.8); tip.parent = st.pencil; tip.position.y = 0.006; }
  st.pencil.rotation.z = -0.35; st.pencil.setEnabled(false);

  // utility knife: tip at the node origin, body trailing behind
  st.knife = new TransformNode('knifeTool', scene);
  { const grip = new TransformNode('kg', scene); grip.parent = st.knife; grip.rotation.z = -0.6; // body rises up and back from the blade tip
    const body = MeshBuilder.CreateBox('kb', { width: 0.15, height: 0.024, depth: 0.03 }, scene); body.material = solidPbr(scene, 'kYellow', '#f0b416', 0.45); body.parent = grip; body.position.x = -0.095;
    const rub = MeshBuilder.CreateBox('kr', { width: 0.09, height: 0.026, depth: 0.031 }, scene); rub.material = solidPbr(scene, 'kBlack', '#1c1c1c', 0.7); rub.parent = grip; rub.position.x = -0.115;
    const blade = MeshBuilder.CreateCylinder('kbl', { diameter: 0.04, height: 0.0008, tessellation: 3 }, scene); blade.material = solidPbr(scene, 'kSteel', '#cfd4da', 0.25, 1); blade.parent = grip; blade.rotation.x = Math.PI / 2; blade.position.x = -0.012; blade.scaling.set(0.8, 1, 0.55); }
  st.knife.setEnabled(false);

  // drywall rasp: perforated steel plate on a yellow handle
  st.rasp = new TransformNode('raspTool', scene);
  { const holes = canvas(128, 32); holes.g.fillStyle = '#9aa1a8'; holes.g.fillRect(0, 0, 128, 32); holes.g.fillStyle = '#2a2d30';
    for (let x = 3; x < 128; x += 6) for (let y = 3; y < 32; y += 6) holes.g.fillRect(x, y, 3, 2);
    const pm = new PBRMaterial('raspM', scene); pm.metallic = 0.9; pm.roughness = 0.4; const dt = new DynamicTexture('raspT', holes.cv, scene, true); dt.update(); pm.albedoTexture = dt;
    const plate = MeshBuilder.CreateBox('rp', { width: 0.24, height: 0.006, depth: 0.06 }, scene); plate.material = pm; plate.parent = st.rasp; plate.position.y = 0.006;
    const h = MeshBuilder.CreateBox('rh', { width: 0.2, height: 0.035, depth: 0.04 }, scene); h.material = solidPbr(scene, 'rH', '#e9b21a', 0.5); h.parent = st.rasp; h.position.y = 0.03; }
  st.rasp.setEnabled(false);

  st.tapeBlade = tape.blade; st.tapeHook = tape.hook;

  let lines: LinesMesh | null = null;
  st.scoreLines = (paths, color) => {
    lines?.dispose(); lines = null;
    const ok = paths.filter((p) => p.length > 1); if (!ok.length) return null;
    lines = MeshBuilder.CreateLineSystem('score', { lines: ok }, scene); lines.color = color; lines.isPickable = false; return lines;
  };

  st.crumbs = [];

  // offcut pile on the floor (a 36 x 48 leftover): clicking it teaches checking stock size
  st.offcutPile = MeshBuilder.CreateBox('offcutPile', { width: 48 * IN, height: SHEET.T * IN, depth: 36 * IN }, scene);
  st.offcutPile.material = faceM; st.offcutPile.position.set(-1.2, (SHEET.T * IN) / 2 + 0.002, 0.5); st.offcutPile.rotation.y = 0.08;
  st.offcutPile.receiveShadows = true; site.cast(st.offcutPile); site.statics.push(st.offcutPile);
  st.offcutPile.metadata = { name: 'offcut pile (36 x 48 in)' };

  // something solid where the sheet lies, so nobody walks through it
  st.collider = MeshBuilder.CreateBox('sheetCollider', { width: SHEET.L * IN, height: 0.03, depth: SHEET.W * IN }, scene);
  st.collider.position.set(STATION.cx, STATION.top - 0.016, STATION.cz); st.collider.isVisible = false; st.collider.isPickable = false; site.statics.push(st.collider);

  root.setEnabled(false);
  return st;
}

