// Boot: build the job site, wire input, physics, the task and the HUD, then run the loop.
import { Color3, Color4, Engine, Matrix, Scene, UniversalCamera, Vector3 } from '@babylonjs/core';
import './ui/style.css';
import job from './content/first-wall.json';
import { blip, ensureAudio, thud } from './core/audio';
import { Graphics } from './core/graphics';
import { Input } from './core/input';
import { enablePhysics } from './core/physics';
import { Carry } from './player/carry';
import { FirstPerson } from './player/firstPerson';
import { buildScrewGun, buildTapeBlade, buildTapeInHand } from './render/models';
import { makeMaterials } from './render/textures';
import { buildJobSite } from './scenes/jobSite';
import { loadModels, tapeForHand } from './scenes/models';
import { showCredits } from './ui/credits';
import { GameClock } from './systems/clock';
import { hangSheet, makeWall, type Opening } from './systems/wallModel';
import { ScrewTask } from './tasks/screwTask';
import { MeasureTask } from './tasks/measureTask';
import { CutTask } from './tasks/cutTask';
import { buildCutStation, toScene } from './scenes/cutStation';
import { aimRay, cursorRay, setPointer } from './core/aim';
import type { Task } from './tasks/taskBase';
import { Hud, cutUi, measureUi } from './ui/hud';

const hud = new Hud();
const canvas = document.getElementById('c') as HTMLCanvasElement;
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, antialias: true });
const scene = new Scene(engine);
scene.clearColor = new Color4(0.62, 0.78, 0.9, 1);
scene.ambientColor = new Color3(0.25, 0.22, 0.2);
scene.collisionsEnabled = true;

// rules first, then the 3D world built from them
const wall = makeWall(job.id, job.wall.widthIn, job.wall.heightIn, job.wall.studSpacingIn, job.wall.openings as Opening[]);
const sheet = hangSheet(wall, job.sheet);

hud.loading('materials');
const M = makeMaterials(scene);
hud.loading('room');
const site = buildJobSite(scene, M, wall, sheet);

const START = new Vector3(0.9, 0, -1.55);
function pause() { startEl.style.display = 'grid'; document.getElementById('go')!.textContent = 'Back to work'; carry.release(); task.primaryUp(); }
const cam = new UniversalCamera('cam', START.add(new Vector3(0, 1.65, 0)), scene);
cam.minZ = 0.02; cam.fov = 1.05; cam.inputs.clear();
// in pointing mode (no mouse capture) every tool aims where the cursor is
setPointer((len) => (started && input.pointing && input.cursor ? cursorRay(scene, cam, input.cursor.x, input.cursor.y, len) : null));
const gunParts = buildScrewGun(scene, M, cam);
const GUNPOS = new Vector3(0.25, -0.27, 0.52); gunParts.gun.position.copyFrom(GUNPOS);

const startEl = document.getElementById('start')!;
let started = false;
let modal = false;
const paused = () => !started || startEl.style.display !== 'none';

let screw!: ScrewTask; let measure!: MeasureTask; let cut!: CutTask; let task!: Task; let carry!: Carry; let player!: FirstPerson; let gfx!: Graphics;
const input = new Input(canvas, {
  primaryDown: () => { ensureAudio(); if (paused() || modal) return; if (carry.held) carry.throw(player.vel); else task.primaryDown(); },
  primaryUp: () => task.primaryUp(),
  grab: () => { if (!paused() && !modal && !task.busy) carry.toggle(); },
  graphics: () => hud.graphics(gfx.toggle()),
  unlocked: () => { if (started && !modal) pause(); },
  escape: () => { if (started && !modal && !paused()) pause(); },
  lockBlocked: () => hud.notice('This window does not let the game capture the mouse, so you point with the cursor instead. Push the cursor to a screen edge to turn, or hold the right button and drag. Open the preview in its own browser tab for the full first-person feel.'),
});
{ const t = new Vector3(-1.6, 1.3, site.ZW).subtract(cam.position); input.yaw = Math.atan2(t.x, t.z); input.pitch = Math.asin(-t.y / t.length()); }

player = new FirstPerson(scene, cam, input, START);
player.onLand = (v) => thud(70, v * 1.2);
player.onJump = () => blip(200, 0.05, 'triangle', 0.03);
carry = new Carry(scene, cam);
const unit = () => (task === screw ? 'screws' : task === measure ? 'measurement' : 'cut');
const events = (after: () => void, delay = 2200) => ({
  pop: (t: string, c: string) => hud.pop(t, c),
  progress: (d: number, g: number, a: number) => hud.progress(d, g, a, unit()),
  finished: (g: 1 | 2 | 3) => { hud.finished(g, task === screw ? 'Sheet screwed off!' : task === measure ? 'Measured!' : 'Piece cut!'); setTimeout(after, delay); },
  money: (n: number) => { earned[task === screw ? 0 : task === measure ? 1 : 2] = n; hud.money(earned[0] + earned[1] + earned[2]); },
});
const earned = [0, 0, 0];
screw = new ScrewTask(scene, M, site, wall, sheet, cam, gunParts, job.goalScrews, events(() => setTask(measure)));
const tapeHand = buildTapeInHand(scene, M, cam);
const blade = buildTapeBlade(scene);
measure = new MeasureTask(scene, site, wall, cam, { hand: tapeHand, ...blade },
  { label: 'Piece 2 width (sheet edge to doorway)', fromIn: job.measure.fromIn, toIn: job.measure.toIn, heightIn: job.measure.heightIn },
  events(() => setTask(cut)),
  measureUi(wall, job.measure.heightIn, (open) => { modal = open; if (!open && started) { input.lock(); canvas.focus(); } }));
document.getElementById('clip-back')!.addEventListener('click', () => measure.cancelWrite());
const station = buildCutStation(scene, site, buildTapeBlade(scene));
const gap = job.measure.toIn - job.measure.fromIn;
cut = new CutTask(scene, cam, station, wall, { label: 'Piece 2 width (sheet edge to doorway)', pieceId: 'W1 · P2', fallbackMeasuredIn: gap, trueGapIn: gap, sheetCost: 12 },
  events(() => hud.setTask('Cutting done for today', 'Nice, Khelil. Piece 2 is cut and labelled. Next build: hang it. Refresh to play again.'), 6000),
  cutUi((t, h) => hud.setTask(t, h)), () => input.dragY);
addEventListener('keydown', (e) => { if (e.code === 'Backspace' && started) e.preventDefault(); if (task === cut && !paused() && !modal && !e.repeat) cut.key(e.code); });
function setTask(t: Task) {
  task = t;
  const isScrew = t === screw;
  gunParts.gun.setEnabled(isScrew); measure.activate(t === measure); cut.activate(t === cut);
  hud.tool(isScrew ? 'gun' : t === measure ? 'tape' : 'knife');
  hud.setTask(t.title, t.hint);
  if (isScrew) hud.progress(sheet.screws.length, job.goalScrews, 0, 'screws'); else hud.progress(0, 1, 0, unit());
}
setTask(screw);
gfx = new Graphics(scene, engine, cam, site.shadows);

const begin = () => { ensureAudio(); startEl.style.display = 'none'; started = true; input.lock(); canvas.focus(); };
document.getElementById('go')!.addEventListener('click', begin);
document.getElementById('credits-btn')!.addEventListener('click', () => showCredits());
document.getElementById('go-measure')!.addEventListener('click', () => {
  if (task !== measure) { setTask(measure); player.body.position.set(site.xToScene(62), 0, site.ZW - 1.1); input.yaw = 0; input.pitch = 0.1; }
  begin();
});
document.getElementById('go-cut')!.addEventListener('click', () => {
  if (task !== cut) { setTask(cut); player.body.position.set(0.2, 0, -1.75); input.yaw = 0.35; input.pitch = 0.35; }
  begin();
});

const FOCUS_EYE = new Vector3(0.2, 2.15, -1.85), FOCUS_LOOK = new Vector3(0.2, 0.78, -0.62);
let wasFocus = false;
const clock = new GameClock();
/** the play test can stop the game loop and step tasks itself */
let manual = false;
function step(dt: number) {
  const p = paused() || modal;
  const focus = task === cut && cut.focus;
  if (!p && !focus) input.edgeTurn(dt);
  canvas.style.cursor = !p && input.pointing ? 'none' : '';
  hud.crosshairAt(!p && input.pointing ? input.cursor : null);
  player.frozen = task.busy || focus; player.carryFactor = carry.slowdown;
  const { bobX, bobY } = player.update(dt, p);
  if (focus) {
    // stand over the sawhorses, high enough to see the whole 8 ft sheet; the mouse still aims
    if (!wasFocus) { const t = FOCUS_LOOK.subtract(FOCUS_EYE); input.yaw = Math.atan2(t.x, t.z); input.pitch = Math.asin(-t.y / t.length()); }
    cam.position.copyFrom(FOCUS_EYE);
  }
  wasFocus = focus;
  const g = gunParts.gun.position;
  g.x = GUNPOS.x + bobX * 0.6; g.y = GUNPOS.y + bobY * 0.5 - player.land * 0.5 - (carry.held ? 0.12 : 0);
  carry.update();
  if (!p && !modal) { clock.tick(dt); hud.clock(clock.label()); }
  task.update(dt);
  const t = task === screw ? screw.driveValue : null;
  if (t !== null) { const off = Math.max(0, 1.1 - t * 1.8) * 0.0254; g.z = GUNPOS.z + 0.02 - (0.028 - off) * 0.6 + Math.sin(performance.now() / 22) * 0.002; }
  else g.z += (GUNPOS.z - g.z) * (1 - Math.exp(-10 * dt));
  hud.meter(t, t === null ? 'idle' : screw.zone(t));
  // crosshair
  if (p) { hud.crosshair('', ''); return; }
  if (carry.held) { hud.crosshair('grab', 'Click to throw · E to drop'); return; }
  if (task === screw && !screw.done) {
    if (screw.aimAtSheet()) { const on = screw.onStudLine(); hud.crosshair(on ? 'ok' : '', screw.driveValue !== null ? 'Let go in the green band' : on ? 'Hold click · drive the screw' : 'Aim at a pencil stud line'); return; }
    if (screw.aimAtSheet(8)) { hud.crosshair('', 'Walk closer to the hung sheet (W)'); return; }
  }
  if (task === cut && !cut.done) { const c = cut.crosshair(); hud.crosshair(c.ok ? 'ok' : '', c.text); return; }
  if (task === measure && !measure.done) {
    if (measure.phase === 'hook') { const near = measure.nearHookEdge(); hud.crosshair(near ? 'ok' : '', near ? 'Click · butt the hook against the sheet edge' : 'Aim at the right edge of the hung sheet'); return; }
    if (measure.phase === 'pull') { hud.crosshair('ok', 'Pull past the doorway edge, then click to read'); return; }
  }
  const tgt = carry.enabled ? carry.target() : null;
  hud.crosshair(tgt ? 'grab' : '', tgt ? 'E · pick up ' + tgt.metadata.name : '');
}

(async () => {
  hud.loading('3D models');
  try { const containers = await loadModels(scene, site.props, site.cast); tapeForHand(containers, tapeHand); }
  catch (e) { console.warn('Some models failed to load', e); }
  hud.loading('physics');
  try { await enablePhysics(scene, site.statics, site.props, player.body, thud); carry.enabled = true; screw.physics = true; }
  catch (e) { console.warn('Physics unavailable, playing without it', e); }
  hud.loading('lighting');
  scene.executeWhenReady(() => hud.loaded());
  engine.runRenderLoop(() => { if (!manual) step(Math.min(engine.getDeltaTime() / 1000, 0.1)); scene.render(); });
})();
addEventListener('resize', () => engine.resize());

// hooks for the automatic browser play test
(window as any).__game = {
  scene, cam, input, player, screw, measure, cut, station, toScene,
  /** world point -> CSS pixels on the canvas (for the real-mouse play test) */
  /** the ray tools aim along right now (cursor in pointing mode) */
  aim(len: number) { return aimRay(cam, len); },
  project(p: Vector3) { const v = Vector3.Project(p, Matrix.Identity(), scene.getTransformMatrix(), cam.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight())); const k = engine.getHardwareScalingLevel(); return { x: v.x * k, y: v.y * k, z: v.z }; },
  get dt() { return Math.min(engine.getDeltaTime() / 1000, 0.1); }, get manual() { return manual; }, set manual(v: boolean) { manual = v; }, get task() { return task; }, setTask, carry, wall, sheet, site,
  start() { startEl.style.display = 'none'; started = true; },
  get ready() { return !document.getElementById('loading'); },
};
