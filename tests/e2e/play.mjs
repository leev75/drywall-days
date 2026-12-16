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
    return out;
  });
  r.physics ? console.log('ok  physics running') : fail('physics did not start');
  r.onLine ? console.log('ok  crosshair finds the stud line') : fail('crosshair not on stud line');
  r.screw?.depth === 'good' && r.screw.stars >= 2 ? console.log('ok  screw driven to good depth', r.screw) : fail('screw result ' + JSON.stringify(r.screw));
  r.screwsAfterMiss === 1 ? console.log('ok  missed stud is refused') : fail('missed stud counted');
  r.holding === 'coffee' ? console.log('ok  picked up the coffee') : fail('could not pick up coffee: ' + r.holding);
  mkdirSync('tests/e2e/shots', { recursive: true });
  await page.screenshot({ path: 'tests/e2e/shots/play.png' });
  errors.length ? fail('page errors: ' + errors.join(' | ')) : console.log('ok  no page errors');
} finally {
  await browser.close(); server.kill();
}
