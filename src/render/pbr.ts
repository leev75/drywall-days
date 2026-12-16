// Realistic materials from photo-scanned CC0 texture sets (Poly Haven), loaded from public/assets.
import { Color3, PBRMaterial, Texture, Vector4, MeshBuilder, DynamicTexture, type Scene, type Mesh } from '@babylonjs/core';

export const ASSETS = import.meta.env.BASE_URL + 'assets/';

export interface PbrOpts {
  tint?: string; bump?: number; rough?: number; metal?: number; ang?: number; level?: number;
  /** process the colour image in a canvas first (for example to lighten stained pine) */
  adjust?: (r: number, g: number, b: number) => [number, number, number];
}

export function texturePbr(scene: Scene, name: string, id: string, o: PbrOpts = {}) {
  const m = new PBRMaterial(name, scene);
  const dir = `${ASSETS}textures/${id}/`;
  const prep = (t: Texture) => { t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE; if (o.ang) t.wAng = o.ang; return t; };
  if (o.adjust) m.albedoTexture = prep(adjustedTexture(scene, dir + 'diff.jpg', o.adjust));
  else m.albedoTexture = prep(new Texture(dir + 'diff.jpg', scene));
  if (o.level) m.albedoTexture.level = o.level;
  const n = prep(new Texture(dir + 'nor.jpg', scene)); n.level = o.bump ?? 1; m.bumpTexture = n;
  // ARM: ambient occlusion (red), roughness (green), metalness (blue)
  const arm = prep(new Texture(dir + 'arm.jpg', scene)); m.metallicTexture = arm;
  m.useAmbientOcclusionFromMetallicTextureRed = true; m.useRoughnessFromMetallicTextureGreen = true; m.useMetallnessFromMetallicTextureBlue = true;
  m.metallic = o.metal ?? 1; m.roughness = o.rough ?? 1;
  if (o.tint) m.albedoColor = Color3.FromHexString(o.tint);
  return m;
}

/** Plain PBR for code-built objects (plastic, metal, rubber). */
export function solidPbr(scene: Scene, name: string, hex: string, rough = 0.5, metal = 0) {
  const m = new PBRMaterial(name, scene); m.albedoColor = Color3.FromHexString(hex).toLinearSpace(); m.roughness = rough; m.metallic = metal; return m;
}

/** A PBR material whose colour comes from a canvas we draw (drywall face with print and pencil marks). */
export function canvasPbr(scene: Scene, name: string, cv: HTMLCanvasElement, normalId?: string, bump = 0.3, rough = 0.85) {
  const m = new PBRMaterial(name, scene);
  const t = new DynamicTexture(name + '_d', cv, scene, true); t.update(); m.albedoTexture = t;
  if (normalId) { const n = new Texture(`${ASSETS}textures/${normalId}/nor.jpg`, scene); n.level = bump; n.uScale = 2; n.vScale = 4; m.bumpTexture = n; }
  m.metallic = 0; m.roughness = rough;
  return m;
}

function adjustedTexture(scene: Scene, url: string, fn: NonNullable<PbrOpts['adjust']>) {
  const dt = new DynamicTexture(url + '#adj', { width: 1024, height: 1024 }, scene, true);
  const img = new Image(); img.crossOrigin = 'anonymous';
  img.onload = () => {
    const g = dt.getContext() as CanvasRenderingContext2D; g.drawImage(img, 0, 0, 1024, 1024);
    const id = g.getImageData(0, 0, 1024, 1024), d = id.data;
    for (let i = 0; i < d.length; i += 4) { const [r, gg, b] = fn(d[i], d[i + 1], d[i + 2]); d[i] = r; d[i + 1] = gg; d[i + 2] = b; }
    g.putImageData(id, 0, 0); dt.update();
  };
  img.src = url;
  return dt;
}

/**
 * A box whose texture repeats every `tile` metres on every face instead of stretching,
 * so a 5 m wall and a 1 m wall show the same grain size.
 */
export function tiledBox(scene: Scene, name: string, w: number, h: number, d: number, tile = 1): Mesh {
  const f = (a: number, b: number) => new Vector4(0, 0, a / tile, b / tile);
  // face order: back(+z), front(-z), right(+x), left(-x), top, bottom
  const faceUV = [f(w, h), f(w, h), f(d, h), f(d, h), f(w, d), f(w, d)];
  return MeshBuilder.CreateBox(name, { width: w, height: h, depth: d, faceUV, wrap: true }, scene);
}

/** Flat paint colour with only the surface relief of a scanned texture (clean ceilings, fresh paint). */
export function paintPbr(scene: Scene, name: string, hex: string, normalId: string, bump = 0.2, rough = 0.9) {
  const m = solidPbr(scene, name, hex, rough);
  const n = new Texture(`${ASSETS}textures/${normalId}/nor.jpg`, scene); n.wrapU = n.wrapV = Texture.WRAP_ADDRESSMODE; n.level = bump;
  m.bumpTexture = n; return m;
}
