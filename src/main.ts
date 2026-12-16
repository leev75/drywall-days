// Boot: build the job site, wire input, physics, the task and the HUD, then run the loop.
import { Color3, Color4, Engine, Scene, UniversalCamera, Vector3 } from '@babylonjs/core';
import './ui/style.css';
import job from './content/first-wall.json';
import { blip, ensureAudio, thud } from './core/audio';
import { Graphics } from './core/graphics';
import { Input } from './core/input';
import { enablePhysics } from './core/physics';
import { Carry } from './player/carry';
import { FirstPerson } from './player/firstPerson';
import { buildScrewGun } from './render/models';
import { makeMaterials } from './render/textures';
import { buildJobSite } from './scenes/jobSite';
import { GameClock } from './systems/clock';
import { hangSheet, makeWall } from './systems/wallModel';
import { ScrewTask } from './tasks/screwTask';
import { Hud } from './ui/hud';

const hud = new Hud();
const canvas = document.getElementById('c') as HTMLCanvasElement;
const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, antialias: true });
const scene = new Scene(engine);
scene.clearColor = new Color4(0.62, 0.78, 0.9, 1);
scene.ambientColor = new Color3(0.25, 0.22, 0.2);
scene.collisionsEnabled = true;

// rules first, then the 3D world built from them
const wall = makeWall(job.id, job.wall.widthIn, job.wall.heightIn, job.wall.studSpacingIn);
const sheet = hangSheet(wall, job.sheet);

hud.loading('materials');
const M = makeMaterials(scene);
hud.loading('room');
const site = buildJobSite(scene, M, wall, sheet);

const START = new Vector3(0.9, 0, -1.55);
const cam = new UniversalCamera('cam', START.add(new Vector3(0, 1.65, 0)), scene);
cam.minZ = 0.02; cam.fov = 1.05; cam.inputs.clear();
const gunParts = buildScrewGun(scene, M, cam);
const GUNPOS = new Vector3(0.25, -0.27, 0.52); gunParts.gun.position.copyFrom(GUNPOS);

const startEl = document.getElementById('start')!;
let started = false;
const paused = () => !started || startEl.style.display !== 'none';

let task!: ScrewTask; let carry!: Carry; let player!: FirstPerson; let gfx!: Graphics;
const input = new Input(canvas, {
  primaryDown: () => { ensureAudio(); if (paused()) return; if (carry.held) carry.throw(player.vel); else task.primaryDown(); },
  primaryUp: () => task.primaryUp(),
  grab: () => { if (!paused() && !task.busy) carry.toggle(); },
  graphics: () => hud.graphics(gfx.toggle()),
  unlocked: () => { if (started) { startEl.style.display = 'grid'; document.getElementById('go')!.textContent = 'Back to work'; carry.release(); task.primaryUp(); } },
});
{ const t = new Vector3(-1.6, 1.3, site.ZW).subtract(cam.position); input.yaw = Math.atan2(t.x, t.z); input.pitch = Math.asin(-t.y / t.length()); }

player = new FirstPerson(scene, cam, input, START);
player.onLand = (v) => thud(70, v * 1.2);
player.onJump = () => blip(200, 0.05, 'triangle', 0.03);
carry = new Carry(scene, cam);
task = new ScrewTask(scene, M, site, wall, sheet, cam, gunParts, job.goalScrews, {
  pop: (t, c) => hud.pop(t, c),
  progress: (d, g, a) => hud.progress(d, g, a),
  finished: (g) => hud.finished(g),
  money: (n) => hud.money(n * job.payPerStar),
});
hud.setTask(task.title, task.hint);
hud.progress(0, job.goalScrews, 0);
gfx = new Graphics(scene, engine, cam, site.shadows);

document.getElementById('go')!.addEventListener('click', () => { ensureAudio(); startEl.style.display = 'none'; started = true; input.lock(); canvas.focus(); });

const clock = new GameClock();
function step(dt: number) {
  const p = paused();
  player.frozen = task.busy; player.carryFactor = carry.slowdown;
  const { bobX, bobY } = player.update(dt, p);
  const g = gunParts.gun.position;
  g.x = GUNPOS.x + bobX * 0.6; g.y = GUNPOS.y + bobY * 0.5 - player.land * 0.5 - (carry.held ? 0.12 : 0);
  carry.update();
  if (!p) { clock.tick(dt); hud.clock(clock.label()); }
  task.update(dt);
  const t = task.driveValue;
  if (t !== null) { const off = Math.max(0, 1.1 - t * 1.8) * 0.0254; g.z = GUNPOS.z + 0.02 - (0.028 - off) * 0.6 + Math.sin(performance.now() / 22) * 0.002; }
  else g.z += (GUNPOS.z - g.z) * (1 - Math.exp(-10 * dt));
  hud.meter(t, t === null ? 'idle' : task.zone(t));
  // crosshair
  if (p) { hud.crosshair('', ''); return; }
  if (carry.held) { hud.crosshair('grab', 'Click to throw · E to drop'); return; }
  if (task.aimAtSheet()) { hud.crosshair(task.onStudLine() ? 'ok' : '', ''); return; }
  const tgt = carry.enabled ? carry.target() : null;
  hud.crosshair(tgt ? 'grab' : '', tgt ? 'E · pick up ' + tgt.metadata.name : '');
}

(async () => {
  hud.loading('physics');
  try { await enablePhysics(scene, site.statics, site.props, player.body, thud); carry.enabled = true; task.physics = true; }
  catch (e) { console.warn('Physics unavailable, playing without it', e); }
  hud.loading('lighting');
  scene.executeWhenReady(() => hud.loaded());
  engine.runRenderLoop(() => { step(Math.min(engine.getDeltaTime() / 1000, 0.05)); scene.render(); });
})();
addEventListener('resize', () => engine.resize());

// hooks for the automatic browser play test
(window as any).__game = {
  scene, cam, input, player, task, carry, wall, sheet, site,
  start() { startEl.style.display = 'none'; started = true; },
  get ready() { return !document.getElementById('loading'); },
};
