// The input layer. Game code asks this for actions, never for raw mouse or keys,
// so touch controls can be added later without touching the tasks.
export interface InputHandlers { primaryDown(): void; primaryUp(): void; grab(): void; graphics(): void; unlocked(): void; lockBlocked?(): void; escape?(): void }

export class Input {
  keys: Record<string, boolean> = {};
  locked = false; private rdrag = false;
  yaw = 0; pitch = 0; sensitivity = 0.0022;
  /** the page host refused mouse capture: the player points with the cursor and turns at the screen edges */
  lockBlocked = false;
  /** cursor position over the canvas in CSS pixels, or null when outside */
  cursor: { x: number; y: number } | null = null;
  /** how far the mouse has moved down (px) since the left button went down: used for drag gestures */
  dragY = 0; private leftDown = false;
  constructor(private canvas: HTMLCanvasElement, private h: InputHandlers) {
    addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.code === 'KeyE' && !e.repeat) h.grab();
      if (e.code === 'KeyG' && !e.repeat) h.graphics();
    });
    addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    addEventListener('blur', () => { this.keys = {}; });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; if (!this.locked) h.unlocked(); });
    document.addEventListener('pointerlockerror', () => { if (!this.lockBlocked) { this.lockBlocked = true; h.lockBlocked?.(); } });
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && !this.locked) h.escape?.(); });
    canvas.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); this.cursor = { x: e.clientX - r.left, y: e.clientY - r.top }; });
    canvas.addEventListener('pointerleave', () => { this.cursor = null; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    // with the mouse captured use movementX/Y; otherwise measure the cursor's own travel (works everywhere)
    let lx: number | null = null, ly: number | null = null;
    // pointermove, not mousemove: Chrome stops sending mousemove while the right button is held
    document.addEventListener('pointermove', (e) => {
      const dx = this.locked ? e.movementX : lx === null ? 0 : e.clientX - lx, dy = this.locked ? e.movementY : ly === null ? 0 : e.clientY - ly;
      lx = e.clientX; ly = e.clientY;
      if (this.leftDown) this.dragY += dy;
      if (this.locked || this.rdrag) this.look(dx, dy);
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button === 2) { this.rdrag = true; return; }
      if (e.button === 0) { this.leftDown = true; this.dragY = 0; if (!this.locked && !this.lockBlocked) this.lock(); h.primaryDown(); }
    });
    document.addEventListener('pointerup', (e) => { if (e.button === 2) this.rdrag = false; if (e.button === 0) { this.leftDown = false; h.primaryUp(); } });
  }
  look(dx: number, dy: number) { this.yaw += dx * this.sensitivity; this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch + dy * this.sensitivity)); }
  lock() {
    if (this.lockBlocked) return;
    const blocked = () => { if (!this.lockBlocked) { this.lockBlocked = true; this.h.lockBlocked?.(); } };
    try { const p: any = this.canvas.requestPointerLock(); p?.catch?.(blocked); } catch { blocked(); }
  }
  /** pointing mode: no mouse capture, so the cursor aims */
  get pointing() { return !this.locked; }
  /** In pointing mode, holding the cursor near a screen edge turns the view (like a strategy game). */
  edgeTurn(dt: number) {
    if (this.locked || this.rdrag || !this.cursor) return;
    const w = this.canvas.clientWidth, hgt = this.canvas.clientHeight, { x, y } = this.cursor, zx = w * 0.09, zy = hgt * 0.1;
    const sx = x < zx ? -(1 - x / zx) : x > w - zx ? (x - (w - zx)) / zx : 0;
    const sy = y < zy ? -(1 - y / zy) : y > hgt - zy ? (y - (hgt - zy)) / zy : 0;
    if (sx) this.yaw += sx * 2.2 * dt;
    if (sy) this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch + sy * 1.4 * dt));
  }
  /** Movement intent: x = right, z = forward, each -1..1, normalised. */
  move() {
    const k = this.keys; let x = 0, z = 0;
    if (k.KeyW || k.ArrowUp) z++; if (k.KeyS || k.ArrowDown) z--; if (k.KeyA || k.ArrowLeft) x--; if (k.KeyD || k.ArrowRight) x++;
    const l = Math.hypot(x, z); return l ? { x: x / l, z: z / l } : { x: 0, z: 0 };
  }
  get sprint() { return !!(this.keys.ShiftLeft || this.keys.ShiftRight); }
  get crouch() { return !!(this.keys.KeyC || this.keys.ControlLeft || this.keys.ControlRight); }
  get jump() { return !!this.keys.Space; }
}
