// Havok physics: static room pieces, loose props with real masses, and the player's body that pushes things.
import HavokPhysics from '@babylonjs/havok';
import wasmUrl from '@babylonjs/havok/lib/esm/HavokPhysics.wasm?url';
import { HavokPlugin, PhysicsAggregate, PhysicsMotionType, PhysicsShapeType, Vector3, type Mesh, type Scene } from '@babylonjs/core';
import type { PropDef } from '../scenes/jobSite';

export async function enablePhysics(scene: Scene, statics: Mesh[], props: PropDef[], player: Mesh, onImpact: (mass: number, strength: number) => void) {
  const hk = await HavokPhysics({ locateFile: () => wasmUrl });
  scene.enablePhysics(new Vector3(0, -9.81, 0), new HavokPlugin(true, hk));
  for (const m of statics) new PhysicsAggregate(m, m.name === 'table' ? PhysicsShapeType.MESH : PhysicsShapeType.BOX, { mass: 0, friction: 0.7, restitution: 0.05 }, scene);
  for (const p of props) {
    const t = p.shape === 'hull' ? PhysicsShapeType.CONVEX_HULL : p.shape === 'cyl' ? PhysicsShapeType.CYLINDER : PhysicsShapeType.BOX;
    const a = new PhysicsAggregate(p.mesh, t, { mass: p.mass, friction: 0.65, restitution: p.mass < 1 ? 0.25 : 0.08 }, scene);
    a.body.setLinearDamping(0.05); a.body.setAngularDamping(0.1); a.body.setCollisionCallbackEnabled(true);
    let last = 0;
    a.body.getCollisionObservable().add((ev) => {
      const now = performance.now(); if (now - last < 90) return; last = now;
      if (ev.impulse > 0.4 * Math.sqrt(p.mass)) onImpact(p.mass, ev.impulse / Math.sqrt(p.mass));
    });
  }
  const pc = new PhysicsAggregate(player, PhysicsShapeType.CAPSULE, { mass: 80, friction: 0, restitution: 0 }, scene);
  pc.body.setMotionType(PhysicsMotionType.ANIMATED); pc.body.disablePreStep = false;
}

/** A small loose object dropped into the world (for example a screw that missed the stud). */
export function dropLoose(scene: Scene, mesh: Mesh, impulse: Vector3, lifeMs = 15000) {
  const a = new PhysicsAggregate(mesh, PhysicsShapeType.BOX, { mass: 0.01, friction: 0.6, restitution: 0.3 }, scene);
  a.body.applyImpulse(impulse, mesh.position);
  setTimeout(() => { a.dispose(); mesh.dispose(); }, lifeMs);
}
