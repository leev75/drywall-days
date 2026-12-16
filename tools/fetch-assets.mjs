// Downloads the free CC0 assets the game uses into public/assets and writes public/assets/credits.json.
// Sources: Poly Haven (polyhaven.com) and ambientCG (ambientcg.com). All CC0.
// Run: node tools/fetch-assets.mjs   (behind a proxy on Node 22: NODE_USE_ENV_PROXY=1)
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';

const OUT = 'public/assets';
const PH_TEX = ['concrete_floor_worn_001', 'coated_pine', 'plywood', 'painted_plaster_wall', 'beige_wall_001', 'laminate_floor_02', 'white_plaster_02', 'metal_plate_02', 'oriented_strand_board'];
const PH_MODELS = ['measuring_tape_01', 'garden_gloves_01', 'metal_toolbox', 'cement_bag', 'hand_truck', 'wooden_hammer_01', 'cardboard_box_01', 'ladder_sectioned_01', 'handsaw_wood', 'trashbag'];
const PH_HDRI = ['interior_construction'];
const ACG = []; // ambientCG downloads come from a separate host; not needed yet

async function get(url) { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return Buffer.from(await r.arrayBuffer()); }
async function save(url, path, md5) {
  if (existsSync(path) && (!md5 || createHash('md5').update(readFileSync(path)).digest('hex') === md5)) return;
  const b = await get(url);
  if (md5 && createHash('md5').update(b).digest('hex') !== md5) throw new Error('checksum mismatch ' + url);
  mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, b); console.log('saved', path, (b.length / 1024 | 0) + ' KB');
}
const credits = [];
const info = async (id) => (await (await fetch(`https://api.polyhaven.com/info/${id}`)).json());

for (const id of PH_TEX) {
  const f = await (await fetch(`https://api.polyhaven.com/files/${id}`)).json();
  for (const [key, name] of [['Diffuse', 'diff'], ['nor_gl', 'nor'], ['arm', 'arm']]) {
    const e = f[key]['1k'].jpg; await save(e.url, join(OUT, 'textures', id, `${name}.jpg`), e.md5);
  }
  const i = await info(id); credits.push({ id, name: i.name, kind: 'texture', authors: Object.keys(i.authors), source: `https://polyhaven.com/a/${id}`, license: 'CC0' });
}
for (const id of PH_MODELS) {
  const f = await (await fetch(`https://api.polyhaven.com/files/${id}`)).json();
  const g = f.gltf['1k'].gltf; await save(g.url, join(OUT, 'models', id, `${id}.gltf`), g.md5);
  for (const [rel, e] of Object.entries(g.include)) await save(e.url, join(OUT, 'models', id, rel), e.md5);
  const i = await info(id); credits.push({ id, name: i.name, kind: 'model', authors: Object.keys(i.authors), source: `https://polyhaven.com/a/${id}`, license: 'CC0' });
}
for (const id of PH_HDRI) {
  const f = await (await fetch(`https://api.polyhaven.com/files/${id}`)).json();
  const e = f.hdri['1k'].hdr; await save(e.url, join(OUT, 'hdri', `${id}.hdr`), e.md5);
  const i = await info(id); credits.push({ id, name: i.name, kind: 'lighting', authors: Object.keys(i.authors), source: `https://polyhaven.com/a/${id}`, license: 'CC0' });
}
for (const id of ACG) {
  const dir = join(OUT, 'textures', id.toLowerCase());
  if (!existsSync(join(dir, 'diff.jpg'))) {
    const zip = `/tmp/${id}.zip`; writeFileSync(zip, await get(`https://ambientcg.com/get?file=${id}_1K-JPG.zip`));
    mkdirSync(dir, { recursive: true });
    execFileSync('unzip', ['-o', '-q', zip, '-d', `/tmp/${id}`]);
    const pick = (suffix) => join(`/tmp/${id}`, `${id}_1K-JPG_${suffix}.jpg`);
    writeFileSync(join(dir, 'diff.jpg'), readFileSync(pick('Color')));
    writeFileSync(join(dir, 'nor.jpg'), readFileSync(pick('NormalGL')));
    writeFileSync(join(dir, 'rough.jpg'), readFileSync(pick('Roughness')));
    console.log('saved', dir);
  }
  credits.push({ id, name: id, kind: 'texture', authors: ['ambientCG (Lennart Demes)'], source: `https://ambientcg.com/view?id=${id}`, license: 'CC0' });
}
writeFileSync(join(OUT, 'credits.json'), JSON.stringify(credits, null, 2));
console.log('done:', credits.length, 'assets');
console.log('next: node tools/pack-assets.mjs');
