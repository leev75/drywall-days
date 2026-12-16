// The input layer. Game code asks this for actions, never for raw mouse or keys,
// so touch controls can be added later without touching the tasks.
export interface InputHandlers { primaryDown(): void; primaryUp(): void; grab(): void; graphics(): void; unlocked(): void }

export class Input {
  keys: Record<string, boolean> = {};
  locked = false; private rdrag = false;
  yaw = 0; pitch = 0; sensitivity = 0.0022;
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
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('mousemove', (e) => { if (this.locked || this.rdrag) this.look(e.movementX, e.movementY); });
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button === 2) { this.rdrag = true; return; }
      if (e.button === 0) { if (!this.locked) this.lock(); h.primaryDown(); }
    });
    document.addEventListener('pointerup', (e) => { if (e.button === 2) this.rdrag = false; if (e.button === 0) h.primaryUp(); });
  }
  look(dx: number, dy: number) { this.yaw += dx * this.sensitivity; this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch + dy * this.sensitivity)); }
  lock() { try { const p: any = this.canvas.requestPointerLock(); p?.catch?.(() => {}); } catch { /* not allowed here */ } }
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
