import {
  AbstractEngine, Color3, Color4, DirectionalLight, HemisphericLight, HavokPlugin, Mesh, MeshBuilder,
  PhysicsAggregate, PhysicsShapeType, Ray, Scene, ShadowGenerator, TransformNode, Vector3, VertexData,
} from './babylon';
import type { PhysicsEngine } from '@babylonjs/core/Physics/v2/physicsEngine';
import { BIOMES, randomSeed, type WorldId } from './config';
import { box, ellipsoid, material, wildlife } from './models';
import { buildNavigation } from './navigation';
import { chestRewards, type Chest } from './rules';

export type Building = { x: number; z: number; w: number; d: number; roof: Mesh; shop: boolean; accessible: boolean };
export const HOUSES = [28, 36, 44].flatMap(x => [21.5, 30.5].map(z => ({ x: x - 2.05, z })));
export const CABIN = { x: 17.95, z: 1.45 };
export function terrainHeight(x: number, z: number, id: WorldId = 'earth') {
  if (id === 'sky') return 0;
  // Flat approaches around every building, portal and initial spawn.
  if ([CABIN, ...HOUSES].some(b => x > b.x - 4.5 && x < b.x + 5.2 && z > b.z - 1 && z < b.z + 4.5)
    || Math.hypot(x - 16.25, z - 5) < 2 || Math.hypot(x - 4, z - 9.6) < 2) return 0;
  let height = 0;
  for (const [cx, cz, h, radius] of [[10, 5, 1.7, 4], [34, 8, 2, 4.5], [7, 29, 1.8, 4], [38, 36, 1.2, 3]]) {
    const r = Math.hypot(x - cx, z - cz) / radius;
    if (r < 1) height += h * (1 + Math.cos(r * Math.PI)) / 2;
  }
  // Shallow ravine with a walkable bridge and sloped approaches.
  const valley = Math.max(0, 1 - Math.abs(z - 19.2) / 2.5) * Math.max(0, 1 - Math.abs(x - 12) / 4);
  return height - valley * 1.6;
}
export function insideBuilding(b: Pick<Building, 'x' | 'z' | 'w' | 'd'>, p: Vector3) {
  return p.x > b.x + .3 && p.x < b.x + b.w - .3 && p.z > b.z + .3 && p.z < b.z + b.d && p.y < 2;
}
export type Animal = { root: TransformNode; species: string; biome: number; angle: number; timer: number; moving: boolean };
export class World {
  scene: Scene;
  solids: Mesh[] = [];
  buildings: Building[] = [];
  chests: (Chest & { root: TransformNode; lid: Mesh })[] = [];
  animals: Animal[] = [];
  portal: Vector3;
  spawn: Vector3;
  navigation!: Awaited<ReturnType<typeof buildNavigation>>;
  shadows: ShadowGenerator;
  width: number;
  depth: number;
  private animalTime = 0;
  constructor(public engine: AbstractEngine, public id: WorldId, havok: unknown) {
    const scene = this.scene = new Scene(engine);
    this.width = id === 'earth' ? 48 : 16;
    this.depth = id === 'earth' ? 38.4 : 9.6;
    this.portal = id === 'earth' ? new Vector3(16.25, .65, 5) : new Vector3(3, .65, 4.8);
    this.spawn = id === 'earth' ? new Vector3(4, .65, 9.6) : new Vector3(3.85, .65, 4.45);
    scene.clearColor = Color4.FromHexString(id === 'earth' ? '#b9def0ff' : '#8ccce5ff');
    scene.fogMode = Scene.FOGMODE_LINEAR;
    scene.fogColor = Color3.FromHexString('#b9def0');
    scene.fogStart = 25; scene.fogEnd = 60;
    new HemisphericLight('sky-light', new Vector3(0, 1, 0), scene).intensity = .85;
    const sun = new DirectionalLight('sun', new Vector3(-.6, -1, .4), scene);
    sun.position.set(12, 24, -10); sun.intensity = .8;
    this.shadows = new ShadowGenerator(1024, sun);
    this.shadows.usePoissonSampling = true;
    scene.enablePhysics(new Vector3(0, -18, 0), new HavokPlugin(true, havok));
    scene.getPhysicsEngine()!.setTimeStep(1 / 60);
    // Physics is stepped explicitly by the fixed simulation loop, never by scene.render().
    scene.physicsEnabled = false;
    this.createGround();
    if (id === 'earth') {
      this.createBuilding(CABIN.x, CABIN.z, true, false);
      HOUSES.forEach((b, i) => this.createBuilding(b.x, b.z, false, i === 0 || i === 2));
      this.bridge();
      this.vegetation();
      const rewards = chestRewards();
      HOUSES.forEach((b, i) => this.createChest(new Vector3(b.x + 2.05, .3, b.z + 1.125), rewards[i]));
    } else {
      this.createChest(new Vector3(11.75, .3, 4.5), 3);
      // These match the old sky island boundaries. The island itself floats in the sky scene.
      for (const [x, z, w, d] of [[8, .4, 16, .8], [8, 9.2, 16, .8], [.4, 4.8, .8, 8], [15.6, 4.8, .8, 8]]) {
        this.solid(box(scene, 'island-rock-edge', [w, .65, d], [x, .1, z], '#8f9e9d'));
      }
      box(scene, 'floating-island', [16, 2, 9.6], [8, -1.05, 4.8], '#9b8d7b');
      for (let i = 0; i < 10; i++) ellipsoid(scene, 'cloud', [3, .7, 1.5], [-8 + i * 3.5, -2 - i % 2, -3 + i % 3 * 7], '#ffffff');
    }
    const portal = MeshBuilder.CreateTorus('portal-ring', { diameter: 1.35, thickness: .16, tessellation: 24 }, scene);
    portal.rotation.x = Math.PI / 2;
    portal.position.copyFrom(this.portal).addInPlace(new Vector3(0, .3, 0));
    portal.material = material(scene, '#bda2ff');
    (portal.material as ReturnType<typeof material>).emissiveColor = Color3.FromHexString('#7652bc');
    portal.isPickable = false;
    const disc = MeshBuilder.CreateDisc('portal-glow', { radius: .55, tessellation: 24, sideOrientation: Mesh.DOUBLESIDE }, scene);
    disc.position.copyFrom(portal.position); disc.material = material(scene, '#85d8f0'); disc.isPickable = false;
    this.createAnimals();
  }
  async initialize() { if (this.id === 'earth') this.navigation = await buildNavigation(this.solids); }
  solid(mesh: Mesh, shape = PhysicsShapeType.BOX) {
    mesh.computeWorldMatrix(true);
    mesh.metadata = { solid: true };
    mesh.isPickable = true;
    mesh.receiveShadows = true;
    const body = new PhysicsAggregate(mesh, shape, { mass: 0, friction: .6, restitution: 0 }, this.scene);
    body.shape.filterMembershipMask = 1;
    this.solids.push(mesh);
    return mesh;
  }
  createGround() {
    const scene = this.scene;
    const regions = this.id === 'earth' ? BIOMES : [{ x: 0, z: 0, w: 16, d: 9.6, color: '#81aa65' }];
    for (const region of regions) {
      const positions: number[] = [], indices: number[] = [], normals: number[] = [];
      const nx = Math.ceil(region.w * 2), nz = Math.ceil(region.d * 2);
      for (let z = 0; z <= nz; z++) for (let x = 0; x <= nx; x++) {
        const px = region.x + x / nx * region.w, pz = region.z + z / nz * region.d;
        positions.push(px, terrainHeight(px, pz, this.id), pz);
      }
      for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
        const a = z * (nx + 1) + x, b = a + nx + 1;
        // Babylon's left-handed mesh winding is reversed by the Recast adapter.
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
      VertexData.ComputeNormals(positions, indices, normals);
      const data = new VertexData(); data.positions = positions; data.indices = indices; data.normals = normals;
      const mesh = new Mesh('terrain', scene); data.applyToMesh(mesh);
      mesh.material = material(scene, region.color);
      this.solid(mesh, PhysicsShapeType.MESH);
    }
    if (this.id === 'earth') {
      // Paths retain the old cardinal connections; small stones mark them on slopes.
      for (const z of [9.6, 19.2, 27.5]) for (let x = 1; x < 48; x += 1.3) {
        if (z === 19.2 && x > 8 && x < 16) continue;
        const stone = ellipsoid(scene, 'path', [.75, .025, .48], [x, terrainHeight(x, z) + .025, z], '#c4b58a');
        stone.isPickable = false;
      }
    }
  }
  createBuilding(x: number, z: number, shop: boolean, accessible: boolean) {
    const scene = this.scene, w = 4.1, d = 2.6, height = 2.35;
    const color = shop ? '#ac754c' : '#ceab72';
    for (const [px, pz, pw, pd] of [[x + w / 2, z + .15, w, .3], [x + .15, z + d / 2, .3, d], [x + w - .15, z + d / 2, .3, d], [x + .875, z + d - .15, 1.15, .3], [x + w - .875, z + d - .15, 1.15, .3]]) {
      this.solid(box(scene, 'wall', [pw, height, pd], [px, height / 2, pz], color));
    }
    const roof = this.solid(box(scene, 'roof', [w + .12, .2, d + .12], [x + w / 2, height + .1, z + d / 2], shop ? '#92494b' : '#a66f4c'));
    box(scene, 'floor', [w - .6, .025, d - .3], [x + w / 2, .02, z + d / 2], '#c69a62').isPickable = false;
    if (shop) {
      box(scene, 'shop-sign', [1.3, .45, .08], [x + w / 2, 1.8, z + d + .03], '#ffe593').isPickable = false;
      box(scene, 'counter', [1.9, .65, .5], [x + w / 2, .325, z + .7], '#76513d').isPickable = false;
    }
    this.buildings.push({ x, z, w, d, roof, shop, accessible });
    if (accessible) {
      if (x < 30) this.ramp(x - 4.6, z + .35, 4.6, 1.9, 0, height + .2, 'x');
      else this.ramp(x + 1, z - 4.6, 2.1, 4.6, 0, height + .2, 'z');
    }
    this.shadows.addShadowCaster(roof);
  }
  ramp(x: number, z: number, width: number, depth: number, start: number, end: number, axis: 'x' | 'z') {
    const low = Math.min(start, end) - .2;
    const heights = axis === 'x' ? [start, end, end, start] : [start, start, end, end];
    const positions = [x, heights[0], z, x + width, heights[1], z, x + width, heights[2], z + depth, x, heights[3], z + depth,
      x, low, z, x + width, low, z, x + width, low, z + depth, x, low, z + depth];
    const indices = [0, 2, 1, 0, 3, 2, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
    for (let i = 0; i < indices.length; i += 3) [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
    const normals: number[] = []; VertexData.ComputeNormals(positions, indices, normals);
    const data = new VertexData(); Object.assign(data, { positions, indices, normals });
    const mesh = new Mesh('ramp', this.scene); data.applyToMesh(mesh);
    mesh.material = material(this.scene, '#a08a65');
    return this.solid(mesh, PhysicsShapeType.MESH);
  }
  bridge() {
    this.solid(box(this.scene, 'bridge', [2.4, .25, 5.2], [12, .275, 19.2], '#aa8352'));
    this.ramp(10.8, 15.6, 2.4, 1, 0, .4, 'z');
    this.ramp(10.8, 21.8, 2.4, 1, .4, 0, 'z');
  }
  vegetation() {
    const random = randomSeed(7123);
    for (const [biomeIndex, b] of BIOMES.entries()) {
      const crownSource = ellipsoid(this.scene, `canopy-${b.id}`, [1.4, 1.6, 1.4], [0, -100, 0], ['#34734b', '#c4d9d4', '#24845a', '#72904e'][biomeIndex]);
      crownSource.isPickable = false;
      for (let i = 0; i < 65; i++) {
        const x = b.x + 1 + random() * 22, z = b.z + 1 + random() * 17.2;
        if (this.reserved(x, z)) continue;
        const y = terrainHeight(x, z);
        if (i % 4 === 0) {
          this.solid(box(this.scene, 'rock', [.55 + random() * .3, .55, .55], [x, y + .275, z], '#7e8981'));
        } else if (i % 4 === 1) {
          this.solid(box(this.scene, 'bush', [.7, .45, .5], [x, y + .225, z], '#356f4b'));
        } else {
          this.solid(box(this.scene, 'trunk', [.32, 1.55, .32], [x, y + .775, z], '#76543b'));
          const crown = crownSource.createInstance('tree-canopy');
          crown.position.set(x, y + 1.8, z); crown.isPickable = false;
          if (biomeIndex === 3) crown.scaling.set(.5, 1.4, .5);
          this.shadows.addShadowCaster(crown);
        }
      }
      crownSource.freezeWorldMatrix();
    }
  }
  reserved(x: number, z: number) {
    return Math.abs(z - 9.6) < 1.6 || Math.abs(z - 19.2) < 3.7 || Math.abs(z - 27.5) < 1.6
      || Math.abs(x - 16) < 1.4 || Math.abs(x - 24) < 1.4 || Math.abs(x - 36) < 1.4
      || this.buildings.some(b => x > b.x - 5.3 && x < b.x + b.w + 1 && z > b.z - 1 && z < b.z + b.d + 2)
      || Math.hypot(x - 4, z - 9.6) < 2 || Math.hypot(x - 16.25, z - 5) < 2;
  }
  createChest(position: Vector3, reward: number) {
    const root = new TransformNode('chest', this.scene); root.position.copyFrom(position);
    box(this.scene, 'chest-base', [.65, .4, .42], [0, 0, 0], '#906038', root).isPickable = false;
    const lid = box(this.scene, 'chest-lid', [.69, .12, .46], [0, .25, 0], '#d9a24f', root); lid.isPickable = false;
    box(this.scene, 'chest-lock', [.08, .14, .04], [0, .1, .24], '#ffe593', root).isPickable = false;
    this.chests.push({ position, reward, opened: false, root, lid });
  }
  reset() {
    const rewards = chestRewards();
    this.chests.forEach((chest, i) => { chest.opened = false; chest.reward = this.id === 'sky' ? 3 : rewards[i]; chest.lid.rotation.x = 0; });
    for (const animal of this.animals) animal.root.dispose();
    this.animals = []; this.createAnimals();
  }
  createAnimals() {
    const random = randomSeed(5432);
    const regions = this.id === 'earth' ? BIOMES : [{ x: 1, z: 1, w: 14, d: 7.6, species: ['ptak'] }];
    regions.forEach((region, biome) => region.species.forEach((species, index) => {
      for (let i = 0; i < (index === 2 ? 1 : 3); i++) {
        let p = new Vector3();
        for (let attempt = 0; attempt < 300; attempt++) {
          p.set(region.x + .8 + random() * (region.w - 1.6), 0, region.z + .8 + random() * (region.d - 1.6));
          p.y = terrainHeight(p.x, p.z, this.id);
          if (!this.buildings.some(b => p.x > b.x - .5 && p.x < b.x + b.w + .5 && p.z > b.z - .5 && p.z < b.z + b.d + .5) && this.clear(p.add(new Vector3(0, .4, 0)), p.add(new Vector3(.4, .4, .4)))) break;
        }
        const root = wildlife(this.scene, species); root.position.copyFrom(p);
        this.animals.push({ root, species, biome, angle: random() * Math.PI * 2, timer: 1 + random() * 3, moving: true });
      }
    }));
  }
  updateAnimals(dt: number) {
    this.animalTime+=dt;
    for (const animal of this.animals) {
      animal.root.metadata?.animate(this.animalTime,animal.moving);
      animal.timer -= dt;
      if (animal.timer < 0) { animal.timer = 1 + Math.random() * 3; animal.angle += Math.random() * 2 - 1; animal.moving = !animal.moving; }
      if (!animal.moving) continue;
      const p = animal.root.position, region = this.id === 'earth' ? BIOMES[animal.biome] : { x: 1, z: 1, w: 14, d: 7.6 };
      const next = new Vector3(p.x + Math.sin(animal.angle) * .7 * dt, p.y, p.z + Math.cos(animal.angle) * .7 * dt);
      next.y = terrainHeight(next.x, next.z, this.id);
      if (next.x < region.x + .7 || next.x > region.x + region.w - .7 || next.z < region.z + .7 || next.z > region.z + region.d - .7
        || !this.clear(p.add(new Vector3(0, .35, 0)), next.add(new Vector3(0, .35, 0)))) { animal.angle += 1.7; continue; }
      p.copyFrom(next); animal.root.rotation.y = animal.angle;
    }
  }
  hit(a: Vector3, b: Vector3) {
    if (Vector3.DistanceSquared(a, b) < .00000001) return null;
    // Havok's spatial index avoids scanning thousands of terrain triangles for
    // every animal, camera probe and bullet. Group 1 contains static solids only.
    const result = (this.scene.getPhysicsEngine() as PhysicsEngine).raycast(a, b, { collideWith: 1, shouldHitTriggers: false });
    return result.hasHit ? { hit: true, distance: result.hitDistance } : null;
  }
  clear(a: Vector3, b: Vector3) { return !this.hit(a, b)?.hit; }
  dispose() { this.navigation?.dispose(); this.shadows.dispose(); this.scene.dispose(); }
}
