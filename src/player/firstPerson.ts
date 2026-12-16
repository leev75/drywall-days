// Free first-person movement: smooth acceleration, sprint, jump, crouch, head bob and landing dip.
import { MeshBuilder, Vector3, type Mesh, type Scene, type UniversalCamera } from '@babylonjs/core';
import type { Input } from '../core/input';

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));

export class FirstPerson {
  body: Mesh; vel = new Vector3(); onGround = false; eye = 1.65; bob = 0; land = 0; frozen = false;
  /** 0..1 slowdown while carrying something heavy */ carryFactor = 1;
  speed = 0; sprinting = false;
  onLand?: (speed: number) => void; onJump?: () => void;
  constructor(scene: Scene, private cam: UniversalCamera, private input: Input, start: Vector3) {
    this.body = MeshBuilder.CreateCapsule('player', { radius: 0.28, height: 1.75 }, scene);
    this.body.isVisible = false; this.body.isPickable = false; this.body.checkCollisions = false;
    this.body.ellipsoid = new Vector3(0.28, 0.85, 0.28); this.body.ellipsoidOffset = new Vector3(0, 0.875, 0);
    this.body.position.copyFrom(start);
  }
  update(dt: number, paused: boolean) {
    const inp = this.input, crouch = !paused && inp.crouch, sprint = !paused && inp.sprint && !crouch;
    const mv = paused || this.frozen ? { x: 0, z: 0 } : inp.move();
    const sp = (crouch ? 1.3 : sprint ? 4.6 : 2.7) * this.carryFactor;
    const fx = Math.sin(inp.yaw), fz = Math.cos(inp.yaw);
    const tx = (fx * mv.z + fz * mv.x) * sp, tz = (fz * mv.z - fx * mv.x) * sp;
    const moving = mv.x || mv.z;
    const k = 1 - Math.exp(-(this.onGround ? (moving ? 14 : 18) : 2.5) * dt);
    this.vel.x += (tx - this.vel.x) * k; this.vel.z += (tz - this.vel.z) * k;
    this.vel.y -= 9.81 * 1.15 * dt;
    if (this.onGround && inp.jump && !paused && !crouch && !this.frozen) { this.vel.y = 4.1; this.onGround = false; this.onJump?.(); }
    const before = this.body.position.clone(); const disp = this.vel.scale(dt);
    this.body.moveWithCollisions(disp);
    const moved = this.body.position.subtract(before);
    const was = this.onGround;
    this.onGround = (this.vel.y <= 0 && moved.y > disp.y * 0.5 + 1e-5) || this.body.position.y <= 0.0005;
    if (this.body.position.y < 0) this.body.position.y = 0;
    if (this.onGround) { if (!was && this.vel.y < -3) { this.land = Math.min(0.12, -this.vel.y * 0.02); this.onLand?.(-this.vel.y); } this.vel.y = Math.max(this.vel.y, -1); }
    if (Math.abs(moved.x) < Math.abs(disp.x) * 0.3) this.vel.x *= 0.5;
    if (Math.abs(moved.z) < Math.abs(disp.z) * 0.3) this.vel.z *= 0.5;
    // camera
    this.eye += ((crouch ? 1.05 : 1.65) - this.eye) * (1 - Math.exp(-10 * dt));
    const hs = Math.hypot(this.vel.x, this.vel.z); this.speed = hs; this.sprinting = sprint && hs > 3;
    if (this.onGround && hs > 0.3) this.bob += dt * hs * 3.2;
    this.land *= Math.exp(-8 * dt);
    const s = clamp(hs / 3), bobY = Math.sin(this.bob * 2) * 0.022 * s, bobX = Math.cos(this.bob) * 0.016 * s;
    const p = this.body.position;
    this.cam.position.set(p.x + Math.cos(inp.yaw) * bobX, p.y + this.eye + bobY - this.land, p.z - Math.sin(inp.yaw) * bobX);
    this.cam.rotation.set(inp.pitch, inp.yaw, Math.sin(this.bob) * 0.006 * s);
    this.cam.fov += ((this.sprinting ? 1.13 : 1.05) - this.cam.fov) * (1 - Math.exp(-6 * dt));
    return { bobX, bobY };
  }
}
