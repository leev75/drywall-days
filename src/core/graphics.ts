// Post-processing and the High / Low graphics setting.
import { Color4, DefaultRenderingPipeline, GlowLayer, ImageProcessingConfiguration, type Camera, type Engine, type Scene, type ShadowGenerator } from '@babylonjs/core';

export class Graphics {
  high = true; private pipe: DefaultRenderingPipeline | null = null; private glow: GlowLayer;
  constructor(private scene: Scene, private engine: Engine, private cam: Camera, private shadows: ShadowGenerator) {
    this.glow = new GlowLayer('glow', scene, { blurKernelSize: 32 }); this.glow.intensity = 0.55;
    this.apply();
  }
  private setupPipe() {
    const p = new DefaultRenderingPipeline('pipe', true, this.scene, [this.cam]);
    p.samples = 4; p.fxaaEnabled = true; p.imageProcessingEnabled = true;
    const ip = p.imageProcessing; ip.toneMappingEnabled = true; ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES; ip.exposure = 1.15; ip.contrast = 1.12;
    ip.vignetteEnabled = true; ip.vignetteWeight = 1.6; ip.vignetteColor = new Color4(0.15, 0.1, 0.05, 0);
    p.bloomEnabled = true; p.bloomThreshold = 0.9; p.bloomWeight = 0.22; p.bloomKernel = 48; p.sharpenEnabled = true; p.sharpen.edgeAmount = 0.25;
    this.pipe = p;
  }
  apply() {
    this.pipe?.dispose(); this.pipe = null;
    if (this.high) this.setupPipe();
    this.shadows.mapSize = this.high ? 2048 : 1024;
    this.glow.isEnabled = this.high;
    this.engine.setHardwareScalingLevel(this.high ? 1 / Math.min(devicePixelRatio || 1, 1.5) : 1.25);
  }
  toggle() { this.high = !this.high; this.apply(); return this.high; }
}
