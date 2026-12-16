// Cut (Task 2 in the task guide): choose a sheet, lay it face up, mark both ends, snap a chalk line,
// score the face in one steady stroke, snap the sheet, back-cut the paper, rasp the edge, then check
// the piece against the cut list. Every rule lives in systems/cut.ts; this file is the 3D and the controls.
import { Color3, Vector3, type Scene, type UniversalCamera, type Mesh, MeshBuilder, type PBRMaterial, type StandardMaterial } from '@babylonjs/core';
import { aimRay } from '../core/aim';
import { solidPbr } from '../render/pbr';
import { blip, hiss, thud } from '../core/audio';
import { IN } from '../scenes/jobSite';
import { SHEET, STATION, toScene, type CutStation } from '../scenes/cutStation';
import {
  backCutClean, checkStock, cutScore, cutSizeFor, depthLabel, edgeState, keepOffcut, lineMiss, lineV, pieceWidth,
  raspLoss, raspNeed, snap16, snapResult, speedZone, starsForError, strokeStats, wobbleAt,
  type Line, type Mark, type Sample, type SnapResult, type SpeedZone, type StrokeStats,
} from '../systems/cut';
import { formatInches } from '../systems/measure';
import type { Wall } from '../systems/wallModel';
import type { Task, TaskEvents } from './taskBase';

export interface TapeView { centerIn: number; endIn: number; hookIn: number; pencilIn?: number; edgeIn?: number }
export interface CutUi {
  steps(labels: string[], active: number): void;
  tape(v: TapeView | null): void;
  meters(m: { off: number; speed: number; zone: SpeedZone; depth: number; tag: string } | null): void;
  summary(rows: [string, string][] | null, note?: string): void;
  say(title: string, hint: string): void;
}
export interface CutSpec { label: string; pieceId: string; fallbackMeasuredIn: number; trueGapIn: number; sheetCost: number }

export const CUT_STEPS = ['1 · Choose a sheet', '2 · Lay it face up', '3 · Mark both ends', '4 · Snap a chalk line', '5 · Score the face',
  '6 · Snap the sheet', '7 · Back-cut the paper', '8 · Rasp the edge', '9 · Check and label'];

type Phase = 'choose' | 'arrive' | 'lay' | 'flip' | 'markHook' | 'markPull' | 'chalkHook' | 'chalkStretch' | 'chalkSnap'
  | 'score' | 'snap' | 'folding' | 'backcut' | 'separate' | 'rasp' | 'check' | 'done';
const STEP_OF: Record<Phase, number> = { choose: 0, arrive: 0, lay: 1, flip: 1, markHook: 2, markPull: 2, chalkHook: 3, chalkStretch: 3, chalkSnap: 3,
  score: 4, snap: 5, folding: 5, backcut: 6, separate: 6, rasp: 7, check: 8, done: 9 };
const SAY: Partial<Record<Phase, [string, string]>> = {
  choose: ['Cut the piece you measured', 'Rita: "Pick your board first. Look at the cut list: you need a full 8 ft length. Click a sheet on the stack, or check the offcut pile."'],
  lay: ['Lay it face up', 'Rita: "That grey side with the printing is the back. Always cut from the smooth face. Press F (or click the sheet) to flip it."'],
  markHook: ['Mark both ends', 'Hook the tape on the near (factory) edge close to one end of the sheet, pull it out and click at your cut size to make a V mark. Then do the other end. One mark alone gives a crooked line. Backspace erases a mark.'],
  chalkHook: ['Snap a chalk line', 'Click one pencil mark to hook the chalk line on it.'],
  chalkStretch: ['Snap a chalk line', 'Walk to the other end, aim right at the other mark and click to pull the string up and snap it.'],
  score: ['Score the face', 'Start the knife at one end of the blue line, hold the left button and pull it along the whole line in one steady stroke. Watch the meters: stay on the line, keep the speed green, cut deep enough.'],
  snap: ['Snap the sheet', 'Click and hold on the offcut side (beyond the line), then drag the mouse down to break the board along your score.'],
  backcut: ['Back-cut the paper', 'The board is folded at the score. Run the knife along the fold to cut the back paper. (Pulling the pieces apart instead tears the paper.)'],
  rasp: ['Rasp the edge', 'Hold the left button and rub the rasp along the cut edge until the crumbs and high spots are gone. Do not overdo it: every extra pass shaves the piece shorter.'],
  check: ['Check and label', 'Hook the tape on the factory edge and check the finished width against the cut list.'],
};

const ease = (t: number) => t * t * (3 - 2 * t);
const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);

export class CutTask implements Task {
  readonly title = 'Cut the piece you measured';
  readonly hint = SAY.choose![1];
  phase: Phase = 'choose';
  marks: (Mark & { mesh: Mesh })[] = []; hookU = 0; chalkFrom: Mark | null = null; line: Line | null = null;
  strokes: Sample[][] = []; cur: Sample[] | null = null; stats: StrokeStats | null = null;
  back: Sample[][] = []; backTorn = false; snapRes: SnapResult = 'clean'; cutV = 0;
  raspWork = 0; raspOn = false; lastRaspU = 0; overWarned = false;
  grab: { y0: number; kind: 'snap' | 'tear' } | null = null;
  sheets = 0; wasted = 0; markStars = 0; t = 0; started = 0;
  result: ReturnType<typeof cutScore> | null = null; actualIn = 0;
  private anim: { t: number; dur: number; step: (k: number) => void; end: () => void } | null = null;
  private soundT = 0; private aimLast: { u: number; v: number } | null = null;

  constructor(private scene: Scene, private cam: UniversalCamera, private st: CutStation, private wall: Wall,
    private spec: CutSpec, private ev: TaskEvents, private ui: CutUi, private drag: () => number) {}

  get busy() { return !!this.anim; }
  /** Focus view: from marking to the final check Khelil stands over the sheet and sees all of it. */
  get focus() { const k = STEP_OF[this.phase]; return k >= 2 && k <= 8; }
  get done() { return this.phase === 'done'; }
  /** what was written on the cut list in the measuring step */
  get measuredIn() { return this.wall.cutList.find((c) => c.label === this.spec.label)?.writtenIn ?? this.spec.fallbackMeasuredIn; }
  get cutSize() { return cutSizeFor(this.measuredIn); }
  get rightSize() { return cutSizeFor(this.spec.trueGapIn); }

  /** Where the crosshair meets the top of the sheet, in sheet inches. */
  aim(): { u: number; v: number } | null {
    const r = aimRay(this.cam, 4); if (r.direction.y > -0.02) return null;
    const t = (STATION.top - r.origin.y) / r.direction.y; if (t <= 0 || t > 4) return null;
    const p = r.origin.add(r.direction.scale(t));
    return { u: (p.x - toScene(0, 0).x) / IN, v: (p.z - toScene(0, 0).z) / IN };
  }
  private onSheet(a: { u: number; v: number } | null) { return !!a && a.u > -1 && a.u < SHEET.L + 1 && a.v > -2 && a.v < SHEET.W + 1; }
  private pickStock(): 'sheet' | 'offcut' | null {
    const hit = this.scene.pickWithRay(aimRay(this.cam, 4.5), (m) => /^stack\d/.test(m.name) || m === this.st.offcutPile);
    return !hit?.hit ? null : hit.pickedMesh === this.st.offcutPile ? 'offcut' : 'sheet';
  }

  private go(p: Phase) {
    this.phase = p; this.ui.steps(CUT_STEPS, STEP_OF[p]);
    const s = SAY[p]; if (s) this.ui.say(s[0], s[1]);
  }
  private play(dur: number, step: (k: number) => void, end: () => void) { this.anim = { t: 0, dur, step, end }; }

  activate(on: boolean) {
    if (on) { this.ui.steps(CUT_STEPS, STEP_OF[this.phase]); if (this.phase === 'choose') this.ui.say(SAY.choose![0], SAY.choose![1]); }
    else { this.ui.steps([], -1); this.ui.tape(null); this.ui.meters(null); this.hideTools(); }
  }
  private hideTools() { for (const n of [this.st.pencil, this.st.knife, this.st.rasp, this.st.chalkBox]) n.setEnabled(false); this.st.string.setEnabled(false); this.st.tapeBlade.setEnabled(false); this.st.tapeHook.setEnabled(false); }

  // ---------------- controls ----------------
  key(code: string) {
    if ((code === 'KeyF') && this.phase === 'lay') this.flip();
    if (code === 'Backspace') {
      if (this.phase === 'markPull') { this.go('markHook'); this.ui.tape(null); return; }
      if ((this.phase === 'markHook' || this.phase === 'chalkHook') && this.marks.length) {
        this.marks.pop()!.mesh.dispose(); this.go('markHook'); this.ev.pop('Mark erased', '#ffe08a');
      }
    }
  }

  primaryDown() {
    if (this.anim) return;
    const a = this.aim();
    switch (this.phase) {
      case 'choose': {
        const k = this.pickStock();
        if (!k) { this.ev.pop('Aim at the sheet stack or the offcut pile', '#ffe08a'); return; }
        const need = { lengthIn: SHEET.L, widthIn: this.cutSize };
        if (k === 'offcut') { const c = checkStock({ id: 'pile', lengthIn: 48, widthIn: 36 }, need); this.ev.pop(`That offcut is ${c.reason}`, '#ffe08a'); blip(220, 0.1, 'triangle', 0.05); return; }
        const c = checkStock({ id: 'full', lengthIn: SHEET.L, widthIn: SHEET.W }, need);
        this.ev.pop(`Full 4 x 8 sheet · ${Math.round(c.wasteSqIn / 144 * 10) / 10} sq ft left over`, '#9dff8a');
        this.bringSheet(); return;
      }
      case 'lay': if (this.onSheet(a)) this.flip(); return;
      case 'markHook': {
        if (!a) return;
        const top = !this.marks.some((m) => m.u < 48), bottom = !this.marks.some((m) => m.u >= 48);
        const nearEdge = a.v > -3 && a.v < 3;
        if (nearEdge && ((top && a.u >= -1 && a.u <= 12) || (bottom && a.u >= 84 && a.u <= 97))) {
          this.hookU = Math.max(1.5, Math.min(SHEET.L - 1.5, a.u)); this.go('markPull'); blip(1200, 0.03, 'square', 0.04); return;
        }
        this.ev.pop(nearEdge ? 'Mark near the ends of the sheet: within a foot of each end' : 'Hook the tape on the near factory edge (the long edge in front of you)', '#ffe08a'); return;
      }
      case 'markPull': {
        if (!a) return;
        const v = snap16(Math.max(1, Math.min(SHEET.W - 1, a.v)));
        const mesh = this.st.addMark(this.hookU, v); this.marks.push({ u: this.hookU, v, mesh });
        blip(900, 0.03, 'triangle', 0.04); hiss(0.05, 3000, 0.05);
        this.ui.tape(null);
        if (this.marks.length < 2) { this.ev.pop(`Marked ${formatInches(v)} in. Now the other end.`, '#fff8ec'); this.go('markHook'); return; }
        const errs = this.marks.map((m) => Math.abs(m.v - this.cutSize));
        this.markStars = Math.min(...errs.map(starsForError));
        this.ev.pop(this.markStars === 3 ? `Both marks on ${formatInches(this.cutSize)} ${stars(3)}` : `Marks at ${this.marks.map((m) => formatInches(m.v)).join(' and ')}: cut size is ${formatInches(this.cutSize)} ${stars(this.markStars)}`, this.markStars === 3 ? '#9dff8a' : '#ffe08a');
        this.go('chalkHook'); return;
      }
      case 'chalkHook': {
        const m = a && this.marks.find((k) => Math.hypot(k.u - a.u, k.v - a.v) < 2);
        if (!m) { this.ev.pop('Aim at one of your pencil marks', '#ffe08a'); return; }
        this.chalkFrom = m; this.go('chalkStretch'); blip(1000, 0.03, 'square', 0.04); return;
      }
      case 'chalkStretch': {
        const other = this.marks.find((k) => k !== this.chalkFrom)!;
        if (!a || Math.abs(a.u - other.u) > 6) { this.ev.pop('Stretch the line all the way to the other mark', '#ffe08a'); return; }
        const from = this.chalkFrom!;
        const l: Line = { u1: from.u, v1: from.v, u2: a.u, v2: Math.round(a.v * 32) / 32 };
        this.play(0.35, (k) => { this.st.string.position.y = STATION.top + 0.002 + Math.sin(k * Math.PI) * 0.03; }, () => {
          this.line = l; this.st.string.setEnabled(false); this.st.chalkBox.setEnabled(false); this.showChalk(l);
          hiss(0.12, 900, 0.35, 0.8); thud(0.5, 2);
          const miss = Math.max(...lineMiss(l, this.marks));
          this.ev.pop(miss <= 1 / 16 ? 'Clean line through both marks' : `The line misses a mark by ${formatInches(miss)} in`, miss <= 1 / 16 ? '#9dff8a' : '#ffb4a0');
          this.go('score');
        });
        this.phase = 'chalkSnap'; return;
      }
      case 'score': case 'backcut': {
        if (!a || !this.line) return;
        const off = a.v - lineV(this.line, a.u);
        const list = this.phase === 'score' ? this.strokes : this.back;
        if (this.phase === 'backcut' && a.v > lineV(this.line, a.u) + 2 && a.v < SHEET.W + 1) { this.grab = { y0: this.drag(), kind: 'tear' }; return; }
        const atEnd = a.u < 6 || a.u > SHEET.L - 6;
        if (Math.abs(off) > 0.75 || (!list.length && !atEnd)) { this.ev.pop(list.length ? 'Put the blade back on the line' : 'Start at one end of the blue line', '#ffe08a'); return; }
        this.cur = [{ t: this.t, u: a.u, v: a.v }]; this.aimLast = a; return;
      }
      case 'snap': {
        if (a && this.line && a.v > lineV(this.line, a.u) + 1.5 && a.v < SHEET.W + 1) { this.grab = { y0: this.drag(), kind: 'snap' }; return; }
        this.ev.pop('Grab the offcut side, beyond the line', '#ffe08a'); return;
      }
      case 'rasp': {
        if (a && Math.abs(a.v - this.cutV) < 3) { this.raspOn = true; this.lastRaspU = a.u; return; }
        // done rasping: hooking the tape on the factory edge starts the check
        if (a && a.v > -3 && a.v < 3 && a.u > 8 && a.u < SHEET.L - 8) {
          if (this.raspWork < raspNeed(this.snapRes) * 0.5) { this.ev.pop('Rasp the edge first', '#ffe08a'); return; }
          this.check(a.u); return;
        }
        this.ev.pop('Rub along the cut edge', '#ffe08a'); return;
      }
      case 'check': {
        if (a && a.v > -3 && a.v < 3 && a.u > 8 && a.u < SHEET.L - 8) this.check(a.u); else this.ev.pop('Hook the tape on the factory edge', '#ffe08a'); return;
      }
    }
  }

  primaryUp() {
    if (this.grab) { this.grab = null; return; }
    if (this.raspOn) { this.raspOn = false; return; }
    if (!this.cur || !this.line) return;
    const list = this.phase === 'score' ? this.strokes : this.back;
    if (this.cur.length > 2) list.push(this.cur); this.cur = null;
    const s = strokeStats(list, this.line, 0, SHEET.L);
    if (this.phase === 'score') {
      this.stats = s;
      if (s.coverage < 0.97) { this.ev.pop(`Cut ${Math.round(s.coverage * 100)}% of the line. Finish it (a second pass costs a star)`, '#ffe08a'); return; }
      const d = depthLabel(s.depth);
      this.ev.pop(`${list.length === 1 ? 'One stroke' : `${list.length} strokes`} · ${d} score · ${speedZone(s.speed)} speed`, list.length === 1 && d === 'deep' ? '#9dff8a' : '#ffe08a');
      this.go('snap');
    } else if (backCutClean(s.coverage, s.maxOff)) { this.ev.pop('Back paper cut clean', '#9dff8a'); this.separate(); }
    else this.ev.pop('Keep going along the fold', '#ffe08a');
  }

  // ---------------- actions ----------------
  private bringSheet() {
    this.sheets++; this.started = this.t;
    const st = this.st; st.build(null); st.root.setEnabled(true);
    const end = st.root.position.clone(); const from = new Vector3(1.2, 1.3, 1.5);
    st.root.rotation.x = Math.PI; // sheets come off the stack back side up
    this.play(0.9, (k) => { const e = ease(k); st.root.position.copyFrom(Vector3.Lerp(from, end, e)); st.root.position.y += Math.sin(e * Math.PI) * 0.25; st.root.rotation.z = (1 - e) * 0.4; },
      () => { st.root.position.copyFrom(end); st.root.rotation.z = 0; thud(11, 3); this.go('lay'); });
    this.phase = 'arrive';
  }
  private flip() {
    const r = this.st.root; const y0 = r.position.y;
    this.play(0.8, (k) => { const e = ease(k); r.rotation.x = Math.PI * (1 - e); r.position.y = y0 + Math.sin(e * Math.PI) * 0.35; },
      () => { r.rotation.x = 0; r.position.y = y0; thud(11, 2.5); this.ev.pop('Face up. Factory edge toward you.', '#9dff8a'); this.go('markHook'); });
    this.phase = 'flip';
  }
  private showChalk(l: Line) {
    const a = toScene(0, lineV(l, 0), 0.0008), b = toScene(SHEET.L, lineV(l, SHEET.L), 0.0008);
    const c = this.st.chalk; c.setEnabled(true); c.position.copyFrom(Vector3.Center(a, b)); c.scaling.x = Vector3.Distance(a, b); c.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
    const miss = lineMiss(l, this.marks); const worst = miss.indexOf(Math.max(...miss));
    if (miss[worst] > 1 / 16) {
      const m = this.marks[worst], g = this.st.chalkGap; g.setEnabled(true);
      g.position.copyFrom(toScene(m.u, (m.v + lineV(l, m.u)) / 2, 0.0008)); g.scaling.z = Math.max(0.002, miss[worst] * IN) / 1;
    } else this.st.chalkGap.setEnabled(false);
  }
  private doSnap() {
    this.grab = null; const s = this.stats!;
    const effective = Math.min(1, s.depth + (this.strokes.length > 1 ? 0.15 : 0));
    this.snapRes = snapResult(effective);
    if (this.snapRes === 'broken') {
      hiss(0.25, 500, 0.4, 0.6); thud(11, 4);
      this.ev.pop(`The score was too light: it broke off the line. Sheet wasted (-$${this.spec.sheetCost}). Grab a new one.`, '#ffb4a0');
      this.wasted++; this.restart(); return;
    }
    this.cutV = (lineV(this.line!, 0) + lineV(this.line!, SHEET.L)) / 2;
    const { offcut } = this.st.build(this.cutV);
    // score line and marks stay visible on the keeper
    hiss(0.18, 650, 0.45, 0.7); thud(6, 3);
    this.play(0.45, (k) => { offcut!.rotation.x = ease(k) * 0.55; }, () => {
      this.ev.pop(this.snapRes === 'clean' ? 'Clean crack along the line' : 'It broke, but left a bulge to rasp off', this.snapRes === 'clean' ? '#9dff8a' : '#ffe08a');
      this.go('backcut');
    });
    this.phase = 'folding';
  }
  private separate() {
    this.grab = null; this.cur = null;
    if (this.backTorn) { hiss(0.3, 1800, 0.25, 0.5); this.ev.pop('Pulled apart: the face paper tore along the edge', '#ffb4a0'); }
    const off = this.st.offcut!; const p0 = off.position.clone(); const offW = SHEET.W - this.cutV;
    this.play(0.7, (k) => { const e = ease(k); off.rotation.x = 0.55 + e * 1.0; off.position.y = p0.y - e * 0.5; off.position.z = p0.z + e * 0.3; }, () => {
      off.dispose(); this.st.offcut = null;
      const keep = keepOffcut(offW, SHEET.L);
      if (keep) { // the leftover goes onto the offcut pile
        const b = MeshBuilder.CreateBox('leftover', { width: SHEET.L * IN, height: SHEET.T * IN, depth: offW * IN }, this.scene);
        b.material = this.st.offcutPile.material; b.position.set(this.st.offcutPile.position.x + 0.3, SHEET.T * IN * 1.5 + 0.004, this.st.offcutPile.position.z); b.rotation.y = -0.05; b.isPickable = false;
        this.leftovers.push(b);
      }
      this.ev.pop(keep ? `Offcut ${formatInches(offW)} x 96 in goes on the offcut pile` : 'The thin strip goes in the scrap bin', '#fff8ec');
      this.makeCrumbs(); this.go('rasp');
    });
    this.phase = 'separate';
  }
  private leftovers: Mesh[] = [];
  private crumbMat: PBRMaterial | null = null;
  private makeCrumbs() {
    if (!this.crumbMat) this.crumbMat = solidPbr(this.scene, 'crumb', '#e6e1d6', 0.95);
    const big = this.snapRes === 'bulge' ? 1.8 : 1;
    for (let i = 0; i < 16; i++) {
      const u = 3 + i * 5.9 + Math.sin(i * 7.3) * 1.5, s = (0.006 + (Math.sin(i * 3.1) + 1) * 0.004) * big;
      const c = MeshBuilder.CreateBox('crumb', { width: s * 1.6, height: s, depth: s }, this.scene); c.material = this.crumbMat; c.isPickable = false;
      c.position.copyFrom(toScene(u, this.cutV + 0.05, s / 2)); c.rotation.y = i; this.st.crumbs.push(c);
    }
  }
  private check(u: number) {
    const loss = raspLoss(this.raspWork, raspNeed(this.snapRes));
    this.actualIn = pieceWidth(this.line!, this.stats!.signedOff, loss, 0, SHEET.L);
    const edge = edgeState(this.raspWork, raspNeed(this.snapRes));
    this.result = cutScore({ sizeErr: this.actualIn - this.rightSize, maxOff: this.stats!.maxOff, strokes: this.strokes.length, snap: this.snapRes, backCutTorn: this.backTorn, edge, usedRightStock: true });
    this.phase = 'check'; this.ui.steps(CUT_STEPS, 8); this.raspOn = false; this.st.rasp.setEnabled(false);
    const blade = this.st.tapeBlade, hook = this.st.tapeHook; blade.setEnabled(true); hook.setEnabled(true);
    const target = this.actualIn + 1.2;
    this.play(0.8, (k) => { this.placeTape(u, 0.5 + (target - 0.5) * ease(k)); }, () => {
      this.ui.tape({ centerIn: this.actualIn, hookIn: 0, endIn: target, edgeIn: this.actualIn });
      const r = this.result!; const p = r.parts; const sOf = (f: number) => stars(Math.round(f * 3));
      const rows: [string, string][] = [
        ['Measured gap (cut list)', `${formatInches(this.measuredIn)} in`], ['Cut size (1/4 in allowance)', `${formatInches(this.cutSize)} in`],
        ['Your piece', `${formatInches(this.actualIn)} in`], ['Size (35%)', sOf(p.size)], ['Straight line (25%)', sOf(p.straight)],
        ['Clean break (20%)', sOf(p.break)], ['Smooth edge (10%)', sOf(p.edge)], ['Waste and time (10%)', sOf(p.waste)], ['Piece grade', stars(r.stars)],
      ];
      this.ui.summary(rows, r.stars ? `Khelil writes "${this.spec.pieceId}" on the back and leans it by the wall.` : 'Too far off: this piece is scrap. Grab a new sheet and try again.');
      this.record(edge);
      if (!r.stars) { this.wasted++; this.ev.pop('Piece is scrap', '#ffb4a0'); setTimeout(() => this.restart(), 3500); return; }
      blip(880, 0.06); setTimeout(() => blip(1320, 0.08), 70);
      this.phase = 'done'; this.ui.steps(CUT_STEPS, 9); this.ui.meters(null);
      this.ev.money(Math.max(0, r.stars * 3 - this.wasted * this.spec.sheetCost));
      this.ev.progress(1, 1, r.stars); this.ev.finished(r.stars as 1 | 2 | 3);
    });
  }
  private record(edge: string) {
    const e = this.wall.cutList.find((c) => c.label === this.spec.label);
    const data = { cutIn: this.cutSize, actualIn: this.actualIn, lineErr: this.stats!.maxOff, depth: this.stats!.depth, strokes: this.strokes.length,
      backCutTorn: this.backTorn, edge, stock: 'full 4x8', wasteSqIn: (SHEET.W - this.cutV) * SHEET.L, timeS: Math.round(this.t - this.started), stars: this.result!.stars };
    if (e) Object.assign(e, { cut: data }); else this.wall.cutList.push({ label: this.spec.label, writtenIn: this.measuredIn, trueIn: this.spec.trueGapIn, stars: 0, cut: data });
  }
  restart() {
    this.marks.forEach((m) => m.mesh.dispose()); this.marks = []; this.line = null; this.chalkFrom = null;
    this.strokes = []; this.back = []; this.cur = null; this.stats = null; this.backTorn = false; this.raspWork = 0; this.overWarned = false; this.result = null;
    this.st.crumbs.forEach((c) => c.dispose()); this.st.crumbs.length = 0; this.st.scoreLines([], Color3.Black());
    this.st.chalk.setEnabled(false); this.st.chalkGap.setEnabled(false); this.st.keeper?.dispose(); this.st.offcut?.dispose(); this.st.keeper = this.st.offcut = null;
    this.st.root.setEnabled(false); this.hideTools(); this.ui.tape(null); this.ui.meters(null); this.ui.summary(null);
    this.go('choose');
  }

  private placeTape(u: number, endV: number) {
    const a = toScene(u, 0, 0.0012), len = Math.max(0.3, endV);
    const b = this.st.tapeBlade; b.position.copyFrom(toScene(u, len / 2, 0.0012)); b.scaling.x = len * IN; b.rotation.set(Math.PI / 2, -Math.PI / 2, 0);
    const mat = b.material as StandardMaterial; const tex = mat.diffuseTexture as any; if (tex) { tex.uScale = len / 4; tex.uOffset = 0; }
    const h = this.st.tapeHook; h.position.set(a.x, a.y - 0.008, a.z - 0.002); h.rotation.set(0, Math.PI / 2, 0);
  }

  // ---------------- every frame ----------------
  update(dt: number) {
    this.t += dt;
    if (this.anim) { const an = this.anim; an.t += dt; an.step(Math.min(1, an.t / an.dur)); if (an.t >= an.dur) { this.anim = null; an.end(); } }
    const a = this.aim(), st = this.st;
    const show = (n: { setEnabled(b: boolean): void }, on: boolean) => n.setEnabled(on);
    show(st.pencil, this.phase === 'markHook' || this.phase === 'markPull');
    show(st.knife, this.phase === 'score' || this.phase === 'backcut');
    show(st.rasp, this.phase === 'rasp');
    const tapeOn = this.phase === 'markPull' || this.phase === 'check';
    st.tapeBlade.setEnabled(tapeOn); st.tapeHook.setEnabled(tapeOn);
    if (!a) return;

    if (this.phase === 'markHook') st.pencil.position.copyFrom(toScene(a.u, a.v, 0));
    if (this.phase === 'markPull') {
      const v = Math.max(1, Math.min(SHEET.W - 1, a.v));
      st.pencil.position.copyFrom(toScene(this.hookU + 0.6, v, 0)); this.placeTape(this.hookU, v + 1.5);
      this.ui.tape({ centerIn: v, hookIn: 0, endIn: v + 1.5, pencilIn: snap16(v) });
    }
    if (this.phase === 'chalkStretch' && this.chalkFrom) {
      const p = toScene(this.chalkFrom.u, this.chalkFrom.v, 0.002), q = toScene(a.u, a.v, 0.002), s = st.string;
      s.setEnabled(true); s.position.copyFrom(Vector3.Center(p, q)); s.scaling.x = Math.max(0.01, Vector3.Distance(p, q)); s.rotation.y = -Math.atan2(q.z - p.z, q.x - p.x);
      st.chalkBox.setEnabled(true); st.chalkBox.position.copyFrom(q); st.chalkBox.rotation.y = s.rotation.y;
    }

    if ((this.phase === 'score' || this.phase === 'backcut') && this.line) {
      const lv = lineV(this.line, a.u);
      let v = a.v;
      if (this.cur) {
        // speed over the last few samples; rushing makes the blade wander
        const c = this.cur; let k = c.length - 1; while (k > 0 && this.t - c[k].t < 0.12) k--;
        const sp = c.length > 1 ? Math.abs(a.u - c[k].u) / Math.max(1e-3, this.t - c[k].t) : 0;
        v += wobbleAt(sp) * (Math.sin(this.t * 37) + Math.sin(this.t * 23.3)) * 0.5;
        c.push({ t: this.t, u: a.u, v });
        this.soundT -= dt; if (this.soundT <= 0 && sp > 2) { hiss(0.07, 2200 + sp * 35, 0.05 + Math.min(0.08, sp / 600), 2); this.soundT = 0.06; }
        const all = this.phase === 'score' ? [...this.strokes, c] : [...this.back, c];
        const s = strokeStats(all, this.line, 0, SHEET.L);
        this.ui.meters({ off: Math.abs(v - lv), speed: sp, zone: speedZone(sp), depth: this.phase === 'score' ? s.depth : 1, tag: `${Math.round(s.coverage * 100)}% of the line cut${all.length > 1 ? ` · ${all.length} strokes` : ''}` });
      } else this.ui.meters({ off: Math.abs(a.v - lv), speed: 0, zone: 'slow', depth: this.stats?.depth ?? 0, tag: this.phase === 'score' ? (this.strokes.length ? 'Finish the line' : 'Hold the button and pull') : 'Run the knife along the fold' });
      st.knife.position.copyFrom(toScene(a.u, v, 0.001)); st.knife.rotation.y = (this.aimLast && a.u < this.aimLast.u) ? Math.PI : 0;
      if (this.cur) this.aimLast = a;
      const paths = [...this.strokes, ...(this.phase === 'score' && this.cur ? [this.cur] : [])].map((s) => s.filter((_, i) => i % 2 === 0).map((p) => toScene(p.u, p.v, 0.0009)));
      if (this.phase === 'score') st.scoreLines(paths, new Color3(0.18, 0.17, 0.16));
    }
    if (this.grab) {
      const pulled = this.drag() - this.grab.y0; // pixels the mouse moved down while held
      if (pulled > 40) { if (this.grab.kind === 'snap') this.doSnap(); else { this.backTorn = true; this.separate(); } }
    }
    if (this.phase === 'rasp') {
      st.rasp.position.copyFrom(toScene(a.u, this.cutV + 0.6, 0.0)); st.rasp.rotation.y = 0;
      const need = raspNeed(this.snapRes);
      if (this.raspOn && Math.abs(a.v - this.cutV) < 3) {
        const du = Math.abs(a.u - this.lastRaspU); this.lastRaspU = a.u;
        if (du > 0.05) { this.raspWork += du / 120; this.soundT -= dt; if (this.soundT <= 0) { hiss(0.06, 1400, 0.08, 1); this.soundT = 0.07; } }
      }
      const left = Math.max(0, 1 - this.raspWork / need);
      st.crumbs.forEach((c, i) => { const f = Math.max(0, Math.min(1, left * 1.4 - (i % 4) * 0.12)); c.scaling.setAll(f); c.setEnabled(f > 0.02); });
      const loss = raspLoss(this.raspWork, need); const w = pieceWidth(this.line!, this.stats!.signedOff, loss, 0, SHEET.L);
      const state = edgeState(this.raspWork, need);
      if (state === 'over' && !this.overWarned) { this.overWarned = true; this.ev.pop('Easy! You are rasping the piece shorter', '#ffb4a0'); }
      this.ui.meters({ off: 0, speed: 0, zone: 'good', depth: Math.min(1, this.raspWork / need), tag: `Edge: ${state} · piece ${formatInches(w)} in` });
      if (state !== 'rough' && !this.hookHintShown) { this.hookHintShown = true; this.ui.say('Check and label', 'Edge is straight. When you are happy, hook the tape on the factory edge (the near long edge) to check the piece.'); }
    }
  }
  private hookHintShown = false;

  /** crosshair state and hint for the HUD */
  crosshair(): { ok: boolean; text: string } {
    const a = this.aim();
    switch (this.phase) {
      case 'choose': { const k = this.pickStock(); return { ok: !!k, text: k === 'sheet' ? 'Click · take a full 4 x 8 sheet' : k === 'offcut' ? 'Click · check this offcut' : 'Find the sheet stack' }; }
      case 'lay': return { ok: this.onSheet(a), text: 'F or click · flip the sheet face up' };
      case 'markHook': return { ok: !!a && a.v > -3 && a.v < 3, text: 'Click · hook the tape on the factory edge near an end' };
      case 'markPull': return { ok: true, text: `Click · V mark at ${a ? formatInches(snap16(Math.max(1, a.v))) : ''} (cut size ${formatInches(this.cutSize)})` };
      case 'chalkHook': return { ok: !!a && this.marks.some((k) => Math.hypot(k.u - a.u, k.v - a.v) < 2), text: 'Click a pencil mark to hook the chalk line' };
      case 'chalkStretch': return { ok: true, text: 'Aim at the other mark · click to snap the line' };
      case 'score': return { ok: !!a && !!this.line && Math.abs(a.v - lineV(this.line, a.u)) < 0.75, text: this.cur ? 'Pull steadily…' : 'Hold click at the end of the line and pull' };
      case 'snap': return { ok: true, text: 'Hold click beyond the line · drag the mouse down' };
      case 'backcut': return { ok: true, text: this.cur ? 'Cut along the fold…' : 'Hold click on the fold and trace it' };
      case 'rasp': return { ok: true, text: this.raspOn ? 'Rub back and forth…' : 'Hold click on the edge and rub' };
      case 'check': return { ok: true, text: 'Click the factory edge to hook the tape' };
      default: return { ok: false, text: '' };
    }
  }
}
