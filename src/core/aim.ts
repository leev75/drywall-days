// Where the player is aiming. With the mouse captured (pointer lock) that is the centre of the screen.
// Where the browser or the page host blocks mouse capture, the player points with the cursor instead,
// so every tool keeps working. Tasks ask this module instead of the camera directly.
import { Matrix, Ray, type UniversalCamera } from '@babylonjs/core';

let pick: ((len: number) => Ray | null) | null = null;
/** main.ts installs the cursor-based ray for pointing mode */
export function setPointer(fn: (len: number) => Ray | null) { pick = fn; }
export function aimRay(cam: UniversalCamera, len: number): Ray {
  const r = pick?.(len);
  return r ?? cam.getForwardRay(len);
}
export function cursorRay(scene: { createPickingRay: (x: number, y: number, m: Matrix, c: UniversalCamera) => Ray }, cam: UniversalCamera, x: number, y: number, len: number) {
  const r = scene.createPickingRay(x, y, Matrix.Identity(), cam); r.length = len; return r;
}
