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
  progress(done: number, goal: number, avg: number) {
    ($('pg') as HTMLElement).style.width = (done / goal * 100) + '%';
    $('ptxt').textContent = `${done} of ${goal} screws · average ${done ? avg.toFixed(1) : '–'} stars`;
  }
  finished(grade: number) {
    this.setTask('Sheet screwed off! ' + '★'.repeat(grade), 'Nice work, Khelil. Next in the full build: measure, cut and hang the next sheet. Refresh to try again.');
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
  graphics(high: boolean) { $('gfx').textContent = 'Graphics: ' + (high ? 'High' : 'Low') + ' (G)'; }
  loading(step: string) { const l = document.getElementById('lp'); if (l) l.textContent = step; }
  loaded() { document.getElementById('loading')?.remove(); }
}
