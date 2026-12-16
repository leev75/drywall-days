// The preview host serves only common web file types (no .gltf, .bin or .hdr).
// This turns each model into one JSON file with its geometry embedded, and the HDR sky light
// into base64 text, so the whole game can be published as a preview page.
// Run after fetch-assets: node tools/pack-assets.mjs
import { readFileSync, writeFileSync, rmSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const OUT = new URL('../public/assets/', import.meta.url).pathname;
const models = join(OUT, 'models');
for (const id of readdirSync(models)) {
  const gltfPath = join(models, id, `${id}.gltf`);
  if (!existsSync(gltfPath)) continue;
  const g = JSON.parse(readFileSync(gltfPath, 'utf8'));
  for (const b of g.buffers) {
    if (b.uri.startsWith('data:')) continue;
    const bin = join(models, id, b.uri);
    b.uri = 'data:application/octet-stream;base64,' + readFileSync(bin).toString('base64');
    rmSync(bin);
  }
  writeFileSync(join(models, id, `${id}.json`), JSON.stringify(g));
  rmSync(gltfPath);
  console.log('packed model', id);
}
const hdri = join(OUT, 'hdri');
for (const f of readdirSync(hdri).filter((n) => n.endsWith('.hdr'))) {
  writeFileSync(join(hdri, f + '.txt'), readFileSync(join(hdri, f)).toString('base64'));
  rmSync(join(hdri, f));
  console.log('packed sky', f);
}
