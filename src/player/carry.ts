// Picking up, carrying and throwing loose things with physics.
import { Vector3, type AbstractMesh, type Scene, type UniversalCamera } from '@babylonjs/core';
import { aimRay } from '../core/aim';
import { blip } from '../core/audio';

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export class Carry {
  held: AbstractMesh | null = null; enabled = false;
  constructor(private scene: Scene, private cam: UniversalCamera) {}
  /** The loose object under the crosshair within reach, if any. */
  target(): AbstractMesh | null {
    const h = this.scene.pickWithRay(aimRay(this.cam, 2.3), (m) => m.isPickable && m.name !== 'player');
    let m: AbstractMesh | null = h?.pickedMesh ?? null;
    while (m && !m.physicsBody) m = (m.parent as AbstractMesh) ?? null; // a model's parts belong to its body
    return m && m.metadata && m.metadata.mass <= 30 ? m : null;
  }
  toggle() {
    if (!this.enabled) return; if (this.held) { this.release(); return; }
    const m = this.target(); if (!m) return; this.held = m;
    m.physicsBody!.setGravityFactor(0); m.physicsBody!.setAngularDamping(4); blip(300, 0.05, 'triangle', 0.05);
  }
  release() { if (!this.held) return; this.held.physicsBody?.setGravityFactor(1); this.held.physicsBody?.setAngularDamping(0.1); this.held = null; }
  throw(playerVel: Vector3) {
    const m = this.held; if (!m) return; this.release();
    const f = aimRay(this.cam, 1).direction; const sp = clamp(9 / Math.sqrt(m.metadata.mass), 1, 9);
    m.physicsBody!.setLinearVelocity(f.scale(sp).add(playerVel.scale(0.5))); blip(220, 0.06, 'triangle', 0.06);
  }
  /** Heavier things slow you down. */
  get slowdown() { return this.held ? clamp(1.1 - this.held.metadata.mass / 40, 0.45, 1) : 1; }
  update() {
    const m = this.held; if (!m?.physicsBody) return;
    const mass = m.metadata.mass, ext = m.getBoundingInfo().boundingSphere.radiusWorld;
    const f = aimRay(this.cam, 1).direction;
    const target = this.cam.position.add(f.scale(clamp(0.55 + ext, 0.7, 1.6))).add(new Vector3(0, -0.1, 0));
    const diff = target.subtract(m.getAbsolutePosition());
    if (diff.length() > 2.2) { this.release(); return; }
    m.physicsBody.setLinearVelocity(diff.scale(clamp(16 / Math.sqrt(mass), 3, 16)));
    m.physicsBody.setAngularVelocity(m.physicsBody.getAngularVelocity().scale(0.85));
  }
}
