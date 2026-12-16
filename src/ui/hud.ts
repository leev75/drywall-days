// The HTML overlay: top bar, task card, crosshair, depth meter, tool belt, pause screen.
const $ = (id: string) => document.getElementById(id)!;

const ICONS: Record<string, string> = {
  tape: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="14" height="14" rx="4" fill="#f2c230"/><circle cx="10" cy="12" r="3" fill="#2b2218"/><rect x="16" y="15" width="6" height="3" fill="#ddd"/></svg>',
  knife: '<svg viewBox="0 0 24 24"><path d="M3 15l9-9 4 1-9 9z" fill="#ff8a2a"/><path d="M12 6l8-3-4 4z" fill="#ccd"/></svg>',
  gun: '<svg viewBox="0 0 24 24"><rect x="4" y="6" width="13" height="6" rx="2" fill="#2f7df6"/><rect x="8" y="11" width="4" height="8" rx="1" fill="#2a2d33"/><rect x="17" y="8" width="4" height="2" fill="#ccd"/></svg>',
  lift: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" fill="#e9e6df" stroke="#888"/><path d="M12 16v5M8 21h8" stroke="#888" stroke-width="2"/></svg>',
  mud: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="7" fill="#ccd"/><rect x="10" y="12" width="4" height="8" fill="#ff8a2a"/></svg>',
};

export class Hud {
  private popTimer = 0;
  constructor() {
    $('belt').innerHTML = [['1', 'tape', 'Tape'], ['2', 'knife', 'Knife'], ['3', 'gun', 'Screw gun'], ['4', 'lift', 'Hang'], ['5', 'mud', 'Mud']]
      .map(([k, i, n]) => `<div class="slot ${i === 'gun' ? 'on' : 'off'}"><em>${k}</em>${ICONS[i]}${n}</div>`).join('');
  }
  setTask(title: string, hint: string) { $('task-title').textContent = title; $('task-hint').textContent = hint; }
  clock(label: string) { $('clock').textContent = label; }
  money(n: number) { $('money').textContent = String(n); }
  progress(done: number, goal: number, avg: number, unit = 'screws') {
    ($('pg') as HTMLElement).style.width = (done / goal * 100) + '%';
    $('ptxt').textContent = unit === 'screws' ? `${done} of ${goal} screws · average ${done ? avg.toFixed(1) : '–'} stars` : unit === 'cut' ? (done ? `Piece cut and labelled · ${'★'.repeat(Math.max(1, avg))}` : 'Not cut yet') : done ? `Written on the cut list · ${'★'.repeat(Math.max(1, avg))}` : 'Not measured yet';
  }
  finished(grade: number, title: string) {
    this.setTask(title + ' ' + '★'.repeat(grade), 'Nice work, Khelil. On to the next step…');
  }
  tool(name: string) {
    const order = ['tape', 'knife', 'gun', 'lift', 'mud'];
    document.querySelectorAll('#belt .slot').forEach((el, i) => { el.className = 'slot ' + (order[i] === name ? 'on' : 'off'); });
  }
  pop(text: string, color: string) {
    const p = $('pop'); p.textContent = text; p.style.color = color; p.style.opacity = '1'; p.style.transform = 'translate(-50%,-14px)';
    clearTimeout(this.popTimer); this.popTimer = window.setTimeout(() => { p.style.opacity = '0'; p.style.transform = 'translate(-50%,0)'; }, 1000);
  }
  meter(t: number | null, zone: string) {
    const m = $('meter'); if (t === null) { m.style.display = 'none'; return; }
    m.style.display = 'block'; const f = $('mf'); f.style.width = (t * 100) + '%';
    f.style.background = zone === 'torn' ? '#ff7a5c' : zone === 'good' ? '#7fd16a' : '#fff';
  }
  crosshair(cls: '' | 'ok' | 'grab', hint: string) {
    $('cross').className = cls; const h = $('hint'); h.style.display = hint ? 'block' : 'none'; h.textContent = hint;
  }
  /** move the crosshair and its hint to the cursor (pointing mode), or back to the centre */
  crosshairAt(pos: { x: number; y: number } | null) {
    const c = $('cross'), h = $('hint');
    if (pos) { c.style.left = pos.x + 'px'; c.style.top = pos.y + 'px'; h.style.left = pos.x + 'px'; h.style.top = pos.y + 22 + 'px'; }
    else { c.style.left = c.style.top = h.style.left = h.style.top = ''; }
  }
  notice(text: string) { const n = $('notice'); n.textContent = text; n.style.display = 'block'; setTimeout(() => { n.style.display = 'none'; }, 15000); }
  graphics(high: boolean) { $('gfx').textContent = 'Graphics: ' + (high ? 'High' : 'Low') + ' (G)'; }
  loading(step: string) { const l = document.getElementById('lp'); if (l) l.textContent = step; }
  loaded() { document.getElementById('loading')?.remove(); }
}

// ---------- measuring UI ----------
import type { Wall } from '../systems/wallModel';
import { surfaceAt } from '../systems/wallModel';
import type { MeasureUi } from '../tasks/measureTask';

const STEPS = ['1 · Hook the tape on the sheet edge', '2 · Pull it past the doorway edge', '3 · Read the tape (zoom below)', '4 · Click and write it down'];

export function measureUi(wall: Wall, heightIn: number, setModal: (open: boolean) => void): MeasureUi {
  const steps = $('steps'), mag = $('mag'), cv = $('magc') as HTMLCanvasElement, g = cv.getContext('2d')!;
  const clip = $('clip'), input = $('clip-in') as HTMLInputElement;
  let submit: ((t: string) => boolean | void) | null = null;
  // no <form> submit: sandboxed preview frames without allow-forms silently drop form submissions
  $('clip-ok').addEventListener('click', () => submit?.(input.value));
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit?.(input.value); } });
  input.addEventListener('keydown', (e) => e.stopPropagation());
  input.addEventListener('keyup', (e) => e.stopPropagation());
  const colors: Record<string, string> = { sheet: '#e8e5dd', wood: '#d6a35e', opening: '#3a332b', cavity: '#8a6c45', outside: '#222' };
  return {
    steps(active) {
      if (active < 0) { steps.style.display = 'none'; return; }
      steps.style.display = 'flex';
      steps.innerHTML = STEPS.map((s, i) => `<div class="${i < active ? 'ok' : i === active ? 'on' : ''}">${i < active ? '✓ ' : ''}${s}</div>`).join('');
    },
    magnifier(v) {
      if (!v) { mag.style.display = 'none'; return; }
      mag.style.display = 'block';
      const W = cv.width, H = cv.height, span = 5, ppi = W / span, x0 = v.centerIn - span / 2;
      const toPx = (x: number) => (x - x0) * ppi;
      // what is behind the tape, sampled across the view
      for (let px = 0; px < W; px += 2) { const x = x0 + px / ppi; g.fillStyle = colors[surfaceAt(wall, x, heightIn)]; g.fillRect(px, 0, 2, H); }
      // the blade, from the hook to the end
      const a = Math.max(0, toPx(v.hookIn)), b = Math.min(W, toPx(v.endIn)), top = 46, bh = 92;
      if (b > a) {
        g.fillStyle = '#f5cf2a'; g.fillRect(a, top, b - a, bh);
        g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(a, top + bh - 6, b - a, 6);
        g.fillStyle = '#151515'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center';
        const first = Math.ceil((Math.max(x0, v.hookIn) - v.hookIn) * 16), last = Math.floor((Math.min(x0 + span, v.endIn) - v.hookIn) * 16);
        for (let i = first; i <= last; i++) {
          const x = toPx(v.hookIn + i / 16); const L = i % 16 === 0 ? 54 : i % 8 === 0 ? 40 : i % 4 === 0 ? 30 : i % 2 === 0 ? 22 : 14;
          g.fillRect(x - 1.5, top, 3, L);
          if (i % 16 === 0) { const n = i / 16; g.fillStyle = n % 12 === 0 && n ? '#c21f1f' : '#151515'; g.fillText(String(n), x + (x > W - 30 ? -20 : 20), top + 84); g.fillStyle = '#151515'; }
        }
        g.fillStyle = '#9aa1a9'; if (toPx(v.endIn) < W) g.fillRect(toPx(v.endIn) - 2, top - 4, 6, bh + 8);
      }
    },
    openClipboard(label, onSubmit) {
      submit = onSubmit; $('clip-label').textContent = label; input.value = ''; clip.style.display = 'grid'; setModal(true);
      try { document.exitPointerLock(); } catch { /* ignore */ }
      setTimeout(() => input.focus(), 30);
    },
    closeClipboard() { clip.style.display = 'none'; submit = null; setModal(false); },
  };
}

// ---------- cutting UI ----------
import type { CutUi } from '../tasks/cutTask';
import { formatInches } from '../systems/measure';

/** Draw a tape lying across a sheet: the blade from the hook to its end, inch and 1/16 ticks, optional pencil line. */
function drawTape(cv: HTMLCanvasElement, v: { centerIn: number; endIn: number; hookIn: number; pencilIn?: number; edgeIn?: number }) {
  const g = cv.getContext('2d')!, W = cv.width, H = cv.height, span = 5, ppi = W / span, x0 = v.centerIn - span / 2;
  const toPx = (x: number) => (x - x0) * ppi;
  g.fillStyle = '#ece8df'; g.fillRect(0, 0, W, H);
  if (v.edgeIn !== undefined) { const e = toPx(v.edgeIn); if (e < W) { g.fillStyle = '#3a332b'; g.fillRect(Math.max(0, e), 0, W, H); } }
  const a = Math.max(0, toPx(v.hookIn)), b = Math.min(W, toPx(v.endIn)), top = 46, bh = 92;
  if (b > a) {
    g.fillStyle = '#f5cf2a'; g.fillRect(a, top, b - a, bh);
    g.fillStyle = '#151515'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center';
    const first = Math.ceil((Math.max(x0, v.hookIn) - v.hookIn) * 16), last = Math.floor((Math.min(x0 + span, v.endIn) - v.hookIn) * 16);
    for (let i = first; i <= last; i++) {
      const x = toPx(v.hookIn + i / 16); const L = i % 16 === 0 ? 54 : i % 8 === 0 ? 40 : i % 4 === 0 ? 30 : i % 2 === 0 ? 22 : 14;
      g.fillRect(x - 1.5, top, 3, L);
      if (i % 16 === 0) { const n = i / 16; g.fillStyle = n % 12 === 0 && n ? '#c21f1f' : '#151515'; g.fillText(String(n), x + (x > W - 30 ? -20 : 20), top + 84); g.fillStyle = '#151515'; }
    }
  }
  if (v.pencilIn !== undefined) { const p = toPx(v.pencilIn); g.strokeStyle = '#222'; g.lineWidth = 3; g.beginPath(); g.moveTo(p - 14, top - 30); g.lineTo(p, top - 4); g.lineTo(p + 14, top - 30); g.stroke(); }
}

export function cutUi(say: CutUi['say']): CutUi {
  const steps = $('steps'), mag = $('mag'), cv = $('magc') as HTMLCanvasElement, panel = $('cutpanel'), sum = $('cutsum');
  const bar = (id: string, f: number, color: string, label: string) => { const i = $('cm-' + id) as HTMLElement; i.style.width = Math.max(0, Math.min(1, f)) * 100 + '%'; i.style.background = color; $('cv-' + id).textContent = label; };
  return {
    steps(labels, active) {
      if (active < 0) { steps.style.display = 'none'; return; }
      steps.style.display = 'flex';
      steps.innerHTML = labels.map((s, i) => `<div class="${i < active ? 'ok' : i === active ? 'on' : ''}">${i < active ? '✓ ' : ''}${s}</div>`).join('');
    },
    tape(v) { if (!v) { mag.style.display = 'none'; return; } mag.style.display = 'block'; drawTape(cv, v); },
    meters(m) {
      if (!m) { panel.style.display = 'none'; return; }
      panel.style.display = 'block';
      bar('line', 1 - m.off / 0.5, m.off <= 1 / 16 ? '#7fd16a' : m.off <= 1 / 8 ? '#ffe08a' : '#ff7a5c', m.off < 0.01 ? 'on it' : `${formatInches(m.off) || '0'} off`);
      bar('speed', m.speed / 60, m.zone === 'good' ? '#7fd16a' : m.zone === 'fast' ? '#ff7a5c' : '#ffe08a', m.speed < 0.5 ? '–' : m.zone === 'good' ? 'steady' : m.zone);
      bar('depth', m.depth, m.depth >= 0.8 ? '#7fd16a' : m.depth >= 0.6 ? '#ffe08a' : '#ff7a5c', m.depth >= 0.8 ? 'deep' : m.depth >= 0.6 ? 'ok' : 'light');
      $('cut-tag').textContent = m.tag;
    },
    summary(rows, note) {
      if (!rows) { sum.style.display = 'none'; return; }
      $('cutsum-t').innerHTML = rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join(''); $('cutsum-n').textContent = note ?? ''; sum.style.display = 'block';
    },
    say,
  };
}
