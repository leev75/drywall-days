// Real-mouse play test. The game runs inside a sandboxed frame that blocks mouse capture, like a
// preview host can, and a robot plays every feature using ONLY the mouse and keyboard.
// The game state is read to check results; positions are only set up front (teleports), never actions.
// Run `npm run build` first. Set CHROME_PATH if Chrome lives somewhere else.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const PORT = 4175;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
let diag = async () => null;
const check = async (ok, name, info) => { if (ok) { console.log('ok  ' + name); return; } failed++; console.error('FAIL: ' + name, info === undefined ? '' : JSON.stringify(info)); console.error('      state', JSON.stringify(await diag())); };

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await sleep(2500);
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
mkdirSync('tests/e2e/shots', { recursive: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setContent(`<body style="margin:0"><iframe id="f" src="http://localhost:${PORT}/" sandbox="allow-scripts allow-same-origin"
    style="position:absolute;left:0;top:0;width:1280px;height:720px;border:0"></iframe></body>`);
  const fr = await (await page.waitForSelector('#f')).contentFrame();
  fr.page().on('pageerror', (e) => errors.push(e.message));
  await fr.waitForFunction(() => window.__game?.ready, null, { timeout: 120000 });
  console.log('ok  game loaded in a frame that blocks mouse capture');
  const G = (f, a) => fr.evaluate(f, a);
  const frames = (n = 1) => G((n) => new Promise((res) => { const g = window.__game; let c = 0; const o = g.scene.onAfterRenderObservable.add(() => { if (++c >= n) { g.scene.onAfterRenderObservable.remove(o); res(); } }); }), n);
  const until = async (f, a, n = 400) => { for (let i = 0; i < n; i++) { if (await G(f, a)) return true; await frames(1); } return false; };
  /** screen position of a world point, or of a point on the cutting sheet (u, v in inches) */
  const scr = (p) => G((p) => { const g = window.__game; const V = g.cam.position.constructor; const w = p.sheet ? g.toScene(p.u, p.v) : new V(p.x, p.y, p.z); return g.project(w); }, p);
  const point = async (p) => { const s = await scr(p); await page.mouse.move(s.x, s.y, { steps: 3 }); await frames(2); return s; };
  const face = (x, y, z, pitch) => G(([x, y, z, pitch]) => { const g = window.__game; const t = new g.cam.position.constructor(x, y, z).subtract(g.cam.position); g.input.yaw = Math.atan2(t.x, t.z); g.input.pitch = pitch ?? Math.asin(-t.y / t.length()); }, [x, y, z, pitch]);
  const tp = async (x, z) => { await G(([x, z]) => window.__game.player.body.position.set(x, 0, z), [x, z]); await frames(3); };
  diag = () => G(() => { const g = window.__game, i = g.input, c = g.cam.position; const hit = i.cursor ? g.scene.pickWithRay(g.aim(6))?.pickedMesh?.name : null;
    return { cursor: i.cursor, pointing: i.pointing, locked: i.locked, rdrag: i.rdrag, leftDown: i.leftDown, yaw: +i.yaw.toFixed(3), pitch: +i.pitch.toFixed(3), cam: [c.x, c.y, c.z].map((v) => +v.toFixed(2)), dt: g.dt, task: g.task?.constructor?.name, phase: g.cut?.phase, hit }; });

  // ---- milestone 1: start, pointing mode, look and walk ----
  await fr.click('#go'); await frames(4);
  await page.keyboard.press('KeyG'); await frames(2); // low graphics: the software renderer here is slow
  await check(await G(() => getComputedStyle(document.getElementById('start')).display === 'none'), 'start button starts the shift');
  await check(await G(() => window.__game.input.lockBlocked && window.__game.input.pointing), 'blocked mouse capture is detected: pointing mode on');
  await check(await G(() => getComputedStyle(document.getElementById('notice')).display === 'block'), 'player is told how to aim and turn');
  await page.mouse.move(640, 360); await frames(2);
  const yaw0 = await G(() => window.__game.input.yaw);
  await page.mouse.move(1272, 360, { steps: 4 }); await frames(10);
  const yaw1 = await G(() => window.__game.input.yaw);
  await check(yaw1 - yaw0 > 0.05, 'cursor at the right edge turns the view', { yaw0, yaw1 });
  await page.mouse.move(640, 300); await frames(3);
  const yaw2 = await G(() => window.__game.input.yaw);
  await page.mouse.down({ button: 'right' }); await page.mouse.move(560, 300, { steps: 4 }); await page.mouse.up({ button: 'right' });
  await check(await G(() => window.__game.input.yaw) < yaw2 - 0.05, 'right-drag turns the view');
  const p0 = await G(() => window.__game.player.body.position.asArray());
  await page.keyboard.down('KeyW'); await frames(12); await page.keyboard.up('KeyW');
  const p1 = await G(() => window.__game.player.body.position.asArray());
  await check(Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) > 0.1, 'W walks forward');

  // ---- milestone 2: pick up and drop with E ----
  const cup = await G(() => window.__game.scene.getMeshByName('coffee').getAbsolutePosition().asArray());
  await tp(cup[0] + 0.8, cup[2]); await face(cup[0], cup[1], cup[2]); await frames(4);
  await point({ x: cup[0], y: cup[1], z: cup[2] });
  await page.keyboard.press('KeyE'); await frames(3);
  await check(await G(() => window.__game.carry.held?.name) === 'coffee', 'E picks up what the cursor points at');
  await page.keyboard.press('KeyE'); await frames(2);
  await check(await G(() => !window.__game.carry.held), 'E drops it again');

  // ---- milestone 3: drive a screw with the mouse button ----
  const stud = await G(() => { const g = window.__game; return { x: g.site.xToScene(g.wall.studs[1]), z: g.site.sheetFace, ZW: g.site.ZW }; });
  await tp(stud.x, stud.ZW - 0.9); await face(stud.x, 1.4, stud.z); await frames(4);
  await point({ x: stud.x, y: 1.25, z: stud.z - 0.001 });
  await check(await G(() => window.__game.screw.onStudLine()), 'cursor finds the pencil stud line');
  await page.mouse.down();
  // let go as soon as the meter nears the green band (a person reacts the same way)
  const sank = await until(() => (window.__game.screw.driveValue ?? 0) >= 0.55, undefined, 600);
  await page.mouse.up(); await frames(2);
  const s1 = await G(() => window.__game.sheet.screws.map((s) => [s.depth, s.stars]));
  await check(sank && s1.length === 1 && s1[0][0] === 'good', 'holding the button drives the screw, letting go in the green band sets it', s1);
  await point({ x: stud.x + 0.09, y: 1.0, z: stud.z - 0.001 });
  await page.mouse.down(); await until(() => (window.__game.screw.driveValue ?? 0) >= 0.55, undefined, 600); await page.mouse.up(); await frames(2);
  await check(await G(() => window.__game.sheet.screws.length) === 1, 'a screw beside the stud is refused');
  await page.screenshot({ path: 'tests/e2e/shots/real-screw.png' });

  // ---- milestone 4: measure from the start screen button ----
  await page.keyboard.press('Escape'); await frames(2);
  await check(await G(() => getComputedStyle(document.getElementById('start')).display !== 'none'), 'Esc pauses');
  await check(await G(() => getComputedStyle(document.getElementById('go-measure')).display !== 'none' && getComputedStyle(document.getElementById('go-cut')).display !== 'none'), 'practise buttons stay on the pause screen');
  await fr.click('#go-measure'); await frames(4);
  await check(await G(() => window.__game.task === window.__game.measure), 'Practise measuring switches to the tape');
  const IN = 0.0254;
  const wallPt = (xIn, yIn) => G(([xIn, yIn]) => { const g = window.__game; return [g.site.xToScene(xIn), yIn * 0.0254, g.site.sheetFace - 0.002]; }, [xIn, yIn]);
  let w = await wallPt(62, 48); await face(w[0], w[1], w[2]); await frames(3);
  w = await wallPt(48.3, 48); await point({ x: w[0], y: w[1], z: w[2] });
  await page.mouse.click((await scr({ x: w[0], y: w[1], z: w[2] })).x, (await scr({ x: w[0], y: w[1], z: w[2] })).y); await frames(2);
  await check(await G(() => window.__game.measure.phase) === 'pull', 'click on the sheet edge hooks the tape');
  w = await wallPt(77.5, 48); const sp = await point({ x: w[0], y: w[1], z: w[2] });
  await page.mouse.click(sp.x, sp.y); await frames(2);
  await check(await G(() => window.__game.measure.phase) === 'write', 'click past the doorway opens the clipboard');
  await fr.fill('#clip-in', '28 5/8'); await fr.click('#clip-ok'); await frames(2);
  await check(await G(() => window.__game.wall.cutList[0]?.stars) === 3, 'writing 28 5/8 scores 3 stars', await G(() => ({ list: window.__game.wall.cutList, phase: window.__game.measure.phase, clip: getComputedStyle(document.getElementById('clip')).display })));

  // ---- milestone 5: cut, every sub-step by mouse and keyboard ----
  await sleep(2600); // the shift moves on to cutting by itself
  await check(await G(() => window.__game.task === window.__game.cut), 'after measuring, the shift moves on to cutting');
  await tp(0.2, -1.75); await face(1.2, 1.1, 1.7); await frames(4);
  const stack = await scr({ x: 1.2, y: 1.1, z: 1.72 });
  await page.mouse.click(stack.x, stack.y); await frames(2);
  await check(await until(() => window.__game.cut.phase === 'lay'), '1 · clicking the stack brings a sheet to the sawhorses');
  await page.keyboard.press('KeyF');
  await check(await until(() => window.__game.cut.phase === 'markHook'), '2 · F flips it face up');
  const clickSheet = async (u, v) => { const s = await point({ sheet: true, u, v }); await page.mouse.click(s.x, s.y); await frames(2); };
  // walk to each end of the sheet, like a person would, and look down at it
  await frames(3);
  await check(await G(() => window.__game.cut.focus && Math.abs(window.__game.cam.position.y - 2.15) < 0.01), '3 · focus view: Khelil stands over the whole sheet');
  await clickSheet(6, 0.6); await check(await G(() => window.__game.cut.phase) === 'markPull', '3 · click the factory edge hooks the tape');
  await clickSheet(6, 28.375); await clickSheet(90, 0.6); await clickSheet(90, 28.375);
  const marks = await G(() => window.__game.cut.marks.map((m) => m.v));
  await check(marks.length === 2 && marks.every((v) => Math.abs(v - 28.375) <= 1 / 16), '3 · both ends marked at the cut size', marks);
  if (marks.length < 2) throw new Error('cannot go on without marks');
  await clickSheet(6, marks[0]); await clickSheet(90, marks[1]);
  await check(await until(() => window.__game.cut.phase === 'score'), '4 · chalk line hooked, stretched and snapped');
  // score: press at one end and move along the line at a steady 20 in/s of game time
  const lineV = (u) => G((u) => { const l = window.__game.cut.line; return l.v1 + (l.v2 - l.v1) * (u - l.u1) / (l.u2 - l.u1); }, u);
  let u = 1.5, s = await point({ sheet: true, u, v: await lineV(u) }); await page.mouse.down();
  while (u < 95.5) { const dt = await G(() => window.__game.dt); u = Math.min(95.6, u + Math.max(0.3, 20 * dt)); s = await scr({ sheet: true, u, v: await lineV(u) }); await page.mouse.move(s.x, s.y); await frames(1); }
  await page.mouse.up(); await frames(2);
  const sc = await G(() => ({ phase: window.__game.cut.phase, st: window.__game.cut.stats }));
  await check(sc.phase === 'snap', '5 · one held stroke scores the whole line', sc);
  await page.screenshot({ path: 'tests/e2e/shots/real-score.png' });
  s = await point({ sheet: true, u: 48, v: 40 }); await page.mouse.down(); await page.mouse.move(s.x, s.y + 90, { steps: 6 }); await frames(2); await page.mouse.up();
  await check(await until(() => window.__game.cut.phase === 'backcut'), '6 · drag down on the offcut snaps the sheet', await G(() => window.__game.cut.snapRes));
  u = 1.5; s = await point({ sheet: true, u, v: await lineV(u) }); await page.mouse.down();
  while (u < 95.5) { const dt = await G(() => window.__game.dt); u = Math.min(95.6, u + Math.max(0.3, 30 * dt)); s = await scr({ sheet: true, u, v: await lineV(u) }); await page.mouse.move(s.x, s.y); await frames(1); }
  await page.mouse.up();
  await check(await until(() => window.__game.cut.phase === 'rasp'), '7 · tracing the fold back-cuts the paper');
  const cv = await G(() => window.__game.cut.cutV);
  u = 3; s = await point({ sheet: true, u, v: cv + 0.4 }); await page.mouse.down();
  for (let pass = 0; pass < 8 && (await G(() => window.__game.cut.raspWork < 1.05)); pass++) {
    for (let k = 0; k < 6; k++) { u = pass % 2 ? u - 15 : u + 15; u = Math.max(3, Math.min(93, u)); s = await scr({ sheet: true, u, v: cv + 0.4 }); await page.mouse.move(s.x, s.y, { steps: 2 }); await frames(1); }
  }
  await page.mouse.up(); await frames(2);
  await check(await G(() => window.__game.cut.raspWork >= 1), '8 · rubbing the rasp smooths the edge', await G(() => window.__game.cut.raspWork));
  await point({ sheet: true, u: 30, v: 0.6 }); const before = await G(() => ({ phase: window.__game.cut.phase, aim: window.__game.cut.aim(), anim: window.__game.cut.busy, grab: window.__game.cut.grab, raspOn: window.__game.cut.raspOn }));
  await clickSheet(30, 0.6);
  await check(await until(() => window.__game.cut.phase === 'done', undefined, 200), '9 · clicking the factory edge checks the piece', before);
  const res = await G(() => ({ actual: window.__game.cut.actualIn, stars: window.__game.cut.result?.stars }));
  await check(res.stars >= 2 && Math.abs(res.actual - 28.375) < 0.25, 'the finished piece is within 1/4 in and earns stars', res);
  await page.screenshot({ path: 'tests/e2e/shots/real-cut.png' });
  await check(!errors.length, 'no page errors', errors);
} finally {
  await browser.close(); server.kill();
  if (failed) { console.error(`${failed} await check(s) failed`); process.exitCode = 1; }
}
