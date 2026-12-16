import { Color4, DynamicTexture, ParticleSystem, Vector3, type Scene } from '@babylonjs/core';

let dustTex: DynamicTexture | null = null;
/** A puff of gypsum dust. */
export function dust(scene: Scene, p: Vector3, n = 30, col: [number, number, number] = [0.93, 0.92, 0.88]) {
  if (!dustTex) {
    dustTex = new DynamicTexture('dust', { width: 64, height: 64 }, scene);
    const g = dustTex.getContext() as CanvasRenderingContext2D; const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); dustTex.hasAlpha = true; dustTex.update();
  }
  const ps = new ParticleSystem('d', n, scene); ps.particleTexture = dustTex; ps.emitter = p.clone();
  ps.minEmitBox = new Vector3(-0.005, -0.005, 0); ps.maxEmitBox = new Vector3(0.005, 0.005, 0);
  ps.color1 = new Color4(...col, 0.9); ps.color2 = new Color4(col[0] * 0.9, col[1] * 0.9, col[2] * 0.85, 0.7); ps.colorDead = new Color4(...col, 0);
  ps.minSize = 0.006; ps.maxSize = 0.022; ps.minLifeTime = 0.4; ps.maxLifeTime = 1.3; ps.emitRate = 0; ps.manualEmitCount = n;
  ps.direction1 = new Vector3(-0.6, 0.3, -1); ps.direction2 = new Vector3(0.6, 1, -0.3); ps.minEmitPower = 0.15; ps.maxEmitPower = 0.6; ps.gravity = new Vector3(0, -0.9, 0);
  ps.blendMode = ParticleSystem.BLENDMODE_STANDARD; ps.targetStopDuration = 1.4; ps.disposeOnStop = true; ps.start();
}
