// Screw off a hung sheet: aim at a stud line, hold to drive, release in the green band.
import { DynamicTexture, MeshBuilder, StandardMaterial, Color3, Vector3, type Mesh, type Scene, type UniversalCamera, type TransformNode } from '@babylonjs/core';
import { aimRay } from '../core/aim';
import { blip, Whirr } from '../core/audio';
import { dropLoose } from '../core/physics';
import { dust } from '../render/effects';
import { screwMesh } from '../render/models';
import { fbm, flat, pix, type Materials } from '../render/textures';
import { IN, type JobSite } from '../scenes/jobSite';
import { averageStars, classifyDepth, driveScrew, GOOD_MAX, GOOD_MIN, headOffsetIn, STUD_HIT_IN, taskGrade, TAP, tooClose } from '../systems/scoring';
import { nearestStud, studsUnder, type Sheet, type Wall } from '../systems/wallModel';
import type { Task, TaskEvents } from './taskBase';

export class ScrewTask implements Task {
  readonly title = 'Screw off the first sheet';
  readonly hint = 'Aim at a pencil stud line on the hung sheet. Hold the left button and watch the screw sink. Let go in the green band.';
  meter = 0; private driving: { t: number; p: Vector3; mesh: Mesh } | null = null;
  private whirr = new Whirr(); private dimple: StandardMaterial; private tear: StandardMaterial;
  done = false; physics = false;
  constructor(private scene: Scene, private M: Materials, private site: JobSite, private wall: Wall, private sheet: Sheet,
    private cam: UniversalCamera, private gun: { gun: TransformNode; bit: Mesh }, private goal: number, private ev: TaskEvents) {
    this.dimple = flat(scene, 'dimple', '#b8b4aa', 0.05);
    const tearCv = pix(64, 64, (x, y) => { const d = Math.hypot(x - 32, y - 32) / 32 + (fbm(x / 6, y / 6, 3, 11) - 0.5) * 0.6; return d < 0.55 ? [205, 190, 165] : d < 0.8 ? [250, 248, 240] : [236, 233, 226]; });
    this.tear = new StandardMaterial('tear', scene); const t = new DynamicTexture('tearT', tearCv, scene, true); t.update(); this.tear.diffuseTexture = t; this.tear.specularColor = new Color3(0, 0, 0);
  }
  get busy() { return !!this.driving; }
  get driveValue() { return this.driving?.t ?? null; }
  /** What the crosshair is on: the sheet point in wall inches, or null. */
  aimAtSheet(maxDist = 1.3) {
    const hit = this.scene.pickWithRay(aimRay(this.cam, maxDist), (m) => m === this.site.sheetMesh);
    if (!hit?.hit || !hit.pickedPoint) return null;
    return { p: hit.pickedPoint, xIn: this.site.xToWall(hit.pickedPoint.x), yIn: hit.pickedPoint.y / IN };
  }
  onStudLine() { const a = this.aimAtSheet(); return !!a && nearestStud(studsUnder(this.wall, this.sheet), a.xIn).dist <= STUD_HIT_IN; }
  primaryDown() {
    if (this.done || this.driving) return; const a = this.aimAtSheet(); if (!a) return;
    if (tooClose(this.sheet, a.xIn, a.yIn)) { this.ev.pop('Too close to another screw', '#ffe08a'); return; }
    const s = screwMesh(this.scene, this.M); s.position.set(a.p.x, a.p.y, this.site.sheetFace - 0.028); this.site.cast(s);
    this.driving = { t: 0, p: a.p.clone(), mesh: s }; this.whirr.start();
  }
  primaryUp() {
    if (!this.driving) return; this.whirr.stop(); const { t, p, mesh } = this.driving; this.driving = null; this.meter = 0;
    const r = driveScrew(this.wall, this.sheet, this.site.xToWall(p.x), p.y / IN, t);
    const face = this.site.sheetFace;
    if (!r.ok) {
      if (r.reason === 'missed-stud') {
        blip(180, 0.25, 'triangle', 0.12); this.ev.pop('Missed the stud! The screw falls out', '#ffb4a0');
        if (this.physics) { mesh.position.z = face - 0.03; dropLoose(this.scene, mesh, new Vector3((Math.random() - 0.5) * 0.002, 0.001, -0.003)); } else mesh.dispose();
      } else { if (r.reason === 'too-close') this.ev.pop('Too close to another screw', '#ffe08a'); mesh.dispose(); }
      return;
    }
    if (r.depth === 'proud') { this.ev.pop('Head sticking out ★', '#ffe08a'); blip(420, 0.06); }
    else if (r.depth === 'good') { this.ev.pop(r.stars === 3 ? 'Perfect dimple ★★★' : 'Good dimple ★★', '#9dff8a'); blip(880, 0.05); setTimeout(() => blip(1320, 0.07), 60); }
    else { this.ev.pop('Too deep, paper torn ★', '#ffb4a0'); blip(150, 0.18, 'sawtooth', 0.1); }
    const x = this.site.xToScene(r.x); mesh.position.x = x;
    if (r.depth !== 'proud') {
      const dm = MeshBuilder.CreateDisc('dm', { radius: r.depth === 'torn' ? 0.014 : 0.0075, tessellation: 20 }, this.scene);
      dm.material = r.depth === 'torn' ? this.tear : this.dimple; dm.position.set(x, p.y, face - 0.0003); dm.receiveShadows = true; dm.isPickable = false;
    }
    dust(this.scene, new Vector3(x, p.y, face - 0.004), r.depth === 'torn' ? 45 : 22);
    const n = this.sheet.screws.length, avg = averageStars(this.sheet);
    this.ev.money(this.sheet.screws.reduce((a, s) => a + s.stars, 0));
    this.ev.progress(n, this.goal, avg);
    if (n >= this.goal) { this.done = true; this.wall.stage = 'screwed'; this.ev.finished(taskGrade(avg)); blip(660, 0.1); setTimeout(() => blip(990, 0.15), 120); }
  }
  update(dt: number) {
    const d = this.driving; if (!d) return;
    d.t = Math.min(1, d.t + dt * 0.7); this.meter = d.t;
    const off = headOffsetIn(d.t) * IN;
    d.mesh.position.z = this.site.sheetFace - off - 0.002; d.mesh.rotation.y += dt * 40; this.gun.bit.rotation.y += dt * 40;
    this.whirr.pitch(d.t);
    if (Math.random() < dt * 14) dust(this.scene, new Vector3(d.p.x, d.p.y, this.site.sheetFace - 0.004), 4);
    if (d.t >= 1) this.primaryUp();
  }
  /** for the HUD meter colour */
  zone(t: number) { return t < TAP ? 'idle' : classifyDepth(t); }
}
export { GOOD_MIN, GOOD_MAX };
