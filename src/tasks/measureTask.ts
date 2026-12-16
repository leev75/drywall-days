// Measure: hook the tape on the hung sheet's edge, pull it past the doorway's edge, read the tape,
// and write the number on the clipboard. The cut later uses what was written.
import { Vector3, type Mesh, type Scene, type TransformNode, type UniversalCamera, type DynamicTexture } from '@babylonjs/core';
import { aimRay } from '../core/aim';
import { blip } from '../core/audio';
import { IN, type JobSite } from '../scenes/jobSite';
import { formatInches, gradeMeasurement, parseInches } from '../systems/measure';
import { type Wall } from '../systems/wallModel';
import type { Task, TaskEvents } from './taskBase';

export interface MeasureSpec { label: string; fromIn: number; toIn: number; heightIn: number }
export interface MeasureUi {
  magnifier(view: { centerIn: number; endIn: number; hookIn: number } | null): void;
  openClipboard(label: string, onSubmit: (text: string) => void): void;
  closeClipboard(): void;
  steps(active: number): void;
}

type Phase = 'hook' | 'pull' | 'write' | 'done';

export class MeasureTask implements Task {
  readonly title = 'Measure the next piece';
  readonly hint = 'Hook the tape on the edge of the hung sheet, pull it past the edge of the doorway, read the tape where the wood ends, and write it on the clipboard.';
  phase: Phase = 'hook'; endIn = 0; attempts = 0;
  constructor(private scene: Scene, private site: JobSite, private wall: Wall, private cam: UniversalCamera,
    private parts: { hand: TransformNode; blade: Mesh; hook: Mesh; tex: DynamicTexture },
    private spec: MeasureSpec, private ev: TaskEvents, private ui: MeasureUi) {}
  get busy() { return this.phase === 'write'; }
  get done() { return this.phase === 'done'; }
  get trueIn() { return this.spec.toIn - this.spec.fromIn; }

  /** Where the crosshair meets the wall face, in wall inches, or null if not looking at the wall. */
  aimIn(): { x: number; y: number } | null {
    const ray = aimRay(this.cam, 3); const z = this.site.sheetFace - 0.002;
    if (Math.abs(ray.direction.z) < 1e-4) return null;
    const t = (z - ray.origin.z) / ray.direction.z; if (t <= 0 || t > 3) return null;
    const p = ray.origin.add(ray.direction.scale(t));
    return { x: this.site.xToWall(p.x), y: p.y / IN };
  }
  /** Is the crosshair near the sheet edge where the hook goes? */
  nearHookEdge() { const a = this.aimIn(); return !!a && Math.abs(a.x - this.spec.fromIn) < 3 && a.y > 10 && a.y < 90; }
  activate(on: boolean) {
    this.parts.hand.setEnabled(on && this.phase !== 'done');
    this.ui.steps(on ? this.stepIndex() : -1);
    if (!on) this.ui.magnifier(null);
  }
  private stepIndex() { return { hook: 0, pull: 1, write: 3, done: 4 }[this.phase]; }
  primaryDown() {
    if (this.phase === 'hook') {
      if (!this.nearHookEdge()) { this.ev.pop('Aim at the edge of the hung sheet to hook the tape', '#ffe08a'); return; }
      this.phase = 'pull'; this.endIn = this.spec.fromIn + 2; blip(1200, 0.03, 'square', 0.04);
      this.parts.blade.setEnabled(true); this.parts.hook.setEnabled(true); this.ui.steps(1); return;
    }
    if (this.phase === 'pull') {
      if (this.endIn - this.spec.fromIn < 1) return;
      this.phase = 'write'; this.ui.steps(3); blip(500, 0.05, 'triangle', 0.05);
      this.ui.openClipboard(this.spec.label, (text) => this.submit(text));
    }
  }
  primaryUp() {}
  private submit(text: string) {
    const v = parseInches(text);
    if (v === null) { this.ev.pop('Write it like 28 5/8', '#ffe08a'); return false; }
    this.attempts++;
    const r = gradeMeasurement(this.trueIn, v);
    this.ui.closeClipboard();
    if (r.verdict === 'redo') {
      this.ev.pop(`That's ${formatInches(r.error)} in off. Measure again!`, '#ffb4a0'); blip(150, 0.2, 'sawtooth', 0.08);
      this.reset(); return true;
    }
    this.wall.cutList.push({ label: this.spec.label, writtenIn: v, trueIn: this.trueIn, stars: r.stars });
    const msg = r.verdict === 'spot-on' ? 'Spot on ★★★' : r.verdict === 'close' ? 'Close enough ★★' : 'A bit rough ★';
    this.ev.pop(`${formatInches(v)} in · ${msg}`, r.stars === 3 ? '#9dff8a' : '#ffe08a'); blip(880, 0.06); setTimeout(() => blip(1320, 0.08), 70);
    this.phase = 'done'; this.ui.magnifier(null); this.ui.steps(4);
    this.parts.blade.setEnabled(false); this.parts.hook.setEnabled(false); this.parts.hand.setEnabled(false);
    this.ev.money(r.stars * 2); this.ev.progress(1, 1, r.stars); this.ev.finished(Math.max(1, r.stars) as 1 | 2 | 3);
    return true;
  }
  reset() { this.phase = 'hook'; this.parts.blade.setEnabled(false); this.parts.hook.setEnabled(false); this.ui.magnifier(null); this.ui.steps(0); }
  /** The clipboard was closed without writing: go back to pulling. */
  cancelWrite() { if (this.phase === 'write') { this.phase = 'pull'; this.ui.closeClipboard(); this.ui.steps(1); } }
  update(_dt: number) {
    if (this.phase === 'pull') {
      const a = this.aimIn();
      if (a) this.endIn = Math.max(this.spec.fromIn + 0.5, Math.min(this.spec.fromIn + 150, a.x));
      if (this.endIn > this.spec.toIn + 0.2) this.ui.steps(2);
    }
    if (this.phase === 'pull' || this.phase === 'write') {
      const len = this.endIn - this.spec.fromIn, y = this.spec.heightIn * IN, z = this.site.sheetFace - 0.003;
      const b = this.parts.blade; b.scaling.x = len * IN; b.position.set(this.site.xToScene(this.spec.fromIn + len / 2), y, z);
      this.parts.tex.uScale = len / 4; this.parts.tex.uOffset = 0;
      this.parts.hook.position.set(this.site.xToScene(this.spec.fromIn) - 0.0015, y, z + 0.004);
      this.ui.magnifier({ centerIn: this.endIn - 1.5, endIn: this.endIn, hookIn: this.spec.fromIn });
    }
  }
}
