// Realistic CC0 models from Poly Haven, placed around the house. Each gets an invisible box body so it
// can be pushed, picked up and thrown with physics.
import '@babylonjs/loaders/glTF';
import { LoadAssetContainerAsync, MeshBuilder, Quaternion, TransformNode, Vector3, type AbstractMesh, type Mesh, type Scene } from '@babylonjs/core';
import { ASSETS } from '../render/pbr';
import type { PropDef } from './jobSite';

interface Placement { id: string; name: string; mass: number; pos: [number, number, number]; rotY?: number; scale?: number; fixed?: boolean; tilt?: [number, number, number] }

// x/z in metres in the house; y is ignored (things are dropped onto the floor or table)
export const PLACEMENTS: Placement[] = [
  { id: 'measuring_tape_01', name: 'tape measure', mass: 0.35, pos: [-1.65, 0.8, -1.35], rotY: 0.6 },
  { id: 'garden_gloves_01', name: 'work gloves', mass: 0.2, pos: [-1.85, 0.8, -0.95], rotY: 1.2 },
  { id: 'wooden_hammer_01', name: 'hammer', mass: 0.6, pos: [-1.6, 0.8, -1.0], rotY: 2.2 },
  { id: 'handsaw_wood', name: 'jab saw', mass: 0.4, pos: [-1.9, 0.8, -1.5], rotY: 0.2 },
  { id: 'metal_toolbox', name: 'toolbox', mass: 6, pos: [2.05, 0.2, 0.35], rotY: -1.4 },
  { id: 'cement_bag', name: 'bag of setting compound (11 kg)', mass: 11, pos: [-2.1, 0.2, 1.45], rotY: 0.3 },
  { id: 'cement_bag', name: 'bag of setting compound (11 kg)', mass: 11, pos: [-1.6, 0.2, 1.55], rotY: -0.2 },
  { id: 'hand_truck', name: 'hand truck', mass: 12, pos: [0.4, 0.3, -2.75], rotY: 1.57 },
  { id: 'cardboard_box_01', name: 'cardboard box', mass: 2, pos: [7.6, 0.3, 4.6], rotY: 0.4 },
  { id: 'cardboard_box_01', name: 'cardboard box', mass: 2, pos: [8.2, 0.3, 4.2], rotY: 1.1 },
  { id: 'cardboard_box_01', name: 'cardboard box', mass: 2, pos: [7.9, 0.9, 4.4], rotY: 0.8 },
  { id: 'ladder_sectioned_01', name: 'ladder', mass: 9, pos: [4.2, 1.2, 4.9], rotY: 0 },
  { id: 'trashbag', name: 'bag of scraps', mass: 3, pos: [2.0, 0.3, -1.6], rotY: 0.5 },
];

export async function loadModels(scene: Scene, props: PropDef[], cast: (m: AbstractMesh) => AbstractMesh) {
  const ids = [...new Set(PLACEMENTS.map((p) => p.id))];
  const containers = Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await LoadAssetContainerAsync(`${ASSETS}models/${id}/${id}.json`, scene, { pluginExtension: '.gltf' })] as const)));
  const out: Record<string, TransformNode> = {};
  PLACEMENTS.forEach((p, i) => {
    const inst = containers[p.id].instantiateModelsToScene((n) => `${n}_${i}`, false, { doNotInstantiate: true });
    const root = inst.rootNodes[0] as TransformNode;
    root.computeWorldMatrix(true);
    const { min, max } = root.getHierarchyBoundingVectors(true);
    const size = max.subtract(min), center = min.add(max).scale(0.5);
    const body = MeshBuilder.CreateBox(`prop_${p.id}_${i}`, { width: Math.max(size.x, 0.02), height: Math.max(size.y, 0.02), depth: Math.max(size.z, 0.02) }, scene);
    body.isVisible = false; body.metadata = { name: p.name, mass: p.mass };
    root.parent = body; root.position.subtractInPlace(center);
    body.position.set(p.pos[0], p.pos[1] + size.y / 2, p.pos[2]);
    body.rotationQuaternion = Quaternion.FromEulerAngles(...(p.tilt ?? [0, p.rotY ?? 0, 0]));
    for (const m of root.getChildMeshes()) { cast(m); m.isPickable = true; }
    props.push({ mesh: body as Mesh, mass: p.mass, name: p.name, shape: 'box' });
    out[p.id] ??= root;
  });
  return containers;
}

/** A copy of the real tape measure model held in Khelil's hand. */
export function tapeForHand(containers: Awaited<ReturnType<typeof loadModels>>, parent: TransformNode) {
  const inst = containers['measuring_tape_01'].instantiateModelsToScene((n) => `hand_${n}`, false, { doNotInstantiate: true });
  const root = inst.rootNodes[0] as TransformNode; root.parent = parent;
  root.computeWorldMatrix(true);
  const { min, max } = root.getHierarchyBoundingVectors(true);
  const s = 0.08 / Math.max(max.x - min.x, max.y - min.y, max.z - min.z);
  root.scaling.scaleInPlace(s); root.position = new Vector3(0, 0, 0); root.rotation = new Vector3(0, Math.PI / 2, 0);
  for (const m of root.getChildMeshes()) { m.renderingGroupId = 1; m.isPickable = false; }
  return root;
}
