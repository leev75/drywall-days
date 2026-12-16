// Browser play test: a robot opens the built game in Chrome and plays a little of it.
// Run `npm run build` first. Set CHROME_PATH if Chrome lives somewhere else.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const PORT = 4173;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (msg) => { console.error('FAIL:', msg); process.exitCode = 1; };

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await sleep(2500);
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForFunction(() => window.__game?.ready, null, { timeout: 90000 });
  console.log('ok  game loaded');

  const r = await page.evaluate(async () => {
    const g = window.__game; g.start();
    // wait for a number of drawn frames (slow machines draw few frames per second)
    const frames = (n) => new Promise((res) => { let c = 0; const o = g.scene.onAfterRenderObservable.add(() => { if (++c >= n) { g.scene.onAfterRenderObservable.remove(o); res(); } }); });
    const out = { physics: !!g.scene.getPhysicsEngine() };
    // stand in front of the hung sheet and look straight at the second stud line
    const studX = g.site.xToScene(g.wall.studs[1]);
    g.player.body.position.set(studX, 0, g.site.ZW - 0.9); g.input.yaw = 0; g.input.pitch = 0.05;
    await frames(4);
    out.onLine = g.task.onStudLine();
    g.task.primaryDown(); g.task.update(1.0); g.task.primaryUp(); // meter 0.7: inside the green band
    out.screw = g.sheet.screws[0] || null;
    // miss the stud on purpose
    g.input.yaw = 0.08; await frames(4);
    g.task.primaryDown(); g.task.update(1.0); g.task.primaryUp();
    out.screwsAfterMiss = g.sheet.screws.length;
    // pick up the coffee cup
    const cup = g.scene.getMeshByName('coffee');
    g.player.body.position.set(cup.position.x + 0.8, 0, cup.position.z);
    await frames(4);
    const v = cup.position.subtract(g.cam.position); g.input.yaw = Math.atan2(v.x, v.z); g.input.pitch = Math.asin(-v.y / v.length());
    await frames(4);
    g.carry.toggle(); out.holding = g.carry.held?.name || null; g.carry.release();
    // measuring: hook on the sheet edge, pull past the doorway, write it down
    g.setTask(g.measure);
    const IN = 0.0254, look = (xIn, yIn) => { const t = new g.cam.position.constructor(g.site.xToScene(xIn), yIn * IN, g.site.sheetFace).subtract(g.cam.position); g.input.yaw = Math.atan2(t.x, t.z); g.input.pitch = Math.asin(-t.y / t.length()); };
    g.player.body.position.set(g.site.xToScene(62), 0, g.site.ZW - 1.1); await frames(4);
    look(48.3, 48); await frames(4);
    out.nearHook = g.measure.nearHookEdge(); g.measure.primaryDown(); out.phase1 = g.measure.phase;
    look(77.4, 48); await frames(6);
    out.endIn = g.measure.endIn; g.measure.primaryDown(); out.phase2 = g.measure.phase;
    return out;
  });
  r.physics ? console.log('ok  physics running') : fail('physics did not start');
  r.onLine ? console.log('ok  crosshair finds the stud line') : fail('crosshair not on stud line');
  r.screw?.depth === 'good' && r.screw.stars >= 2 ? console.log('ok  screw driven to good depth', r.screw) : fail('screw result ' + JSON.stringify(r.screw));
  r.screwsAfterMiss === 1 ? console.log('ok  missed stud is refused') : fail('missed stud counted');
  r.holding === 'coffee' ? console.log('ok  picked up the coffee') : fail('could not pick up coffee: ' + r.holding);
  r.nearHook && r.phase1 === 'pull' ? console.log('ok  tape hooked on the sheet edge') : fail('hook ' + JSON.stringify(r));
  r.phase2 === 'write' && r.endIn > 76.7 ? console.log('ok  tape pulled past the doorway, clipboard open') : fail('pull ' + JSON.stringify(r));
  mkdirSync('tests/e2e/shots', { recursive: true });
  await page.screenshot({ path: 'tests/e2e/shots/measure-clipboard.png' });
  await page.fill('#clip-in', '28 5/8'); await page.click('#clip-form button[type=submit]');
  const cut = await page.evaluate(() => window.__game.wall.cutList[0] || null);
  cut && cut.stars === 3 && cut.writtenIn === 28.625 ? console.log('ok  measurement written: 28 5/8 in, 3 stars') : fail('cut list ' + JSON.stringify(cut));
  await page.screenshot({ path: 'tests/e2e/shots/play.png' });
  errors.length ? fail('page errors: ' + errors.join(' | ')) : console.log('ok  no page errors');
} finally {
  await browser.close(); server.kill();
}
