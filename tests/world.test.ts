import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { NullEngine, Vector3, PhysicsCharacterController, CharacterSupportedState } from '../src/babylon';
import HavokPhysics from '@babylonjs/havok';
import { World } from '../src/world';
import { STEP, PLAYER_HEIGHT, PLAYER_RADIUS } from '../src/config';

let world: World, engine: NullEngine;
before(async()=>{
  const require=createRequire(import.meta.url);
  const wasmBinary=readFileSync(require.resolve('@babylonjs/havok/lib/esm/HavokPhysics.wasm'));
  const hk=await HavokPhysics({wasmBinary});
  engine=new NullEngine();world=new World(engine,'earth',hk);await world.initialize();
  world.scene.getPhysicsEngine()!._step(STEP);
});
after(()=>{world?.dispose();engine?.dispose();});
test('all four biomes have upward ground, connected paths and six correctly distributed chests',()=>{
  assert.equal(world.chests.length,6);assert.equal(world.chests.filter(c=>c.reward===0).length,3);
  for(const p of [new Vector3(4,0,9.6),new Vector3(30,0,9.6),new Vector3(5,0,27.5),new Vector3(35,0,27.5)]){
    const path=world.navigation.computePath(world.spawn,p);assert.ok(path.length>=2,`No route to ${p}`);
  }
});
test('zombies can reach both accessible roofs using continuous ramps',()=>{
  for(const b of world.buildings.filter(b=>b.accessible)){
    const start=world.spawn.clone(),end=new Vector3(b.x+2,2.55,b.z+1.3);
    const path=world.navigation.computePathSmooth(start,end,{stepSize:.25});
    assert.ok(path.length>2,`No ramp path: ${JSON.stringify(path)}`);
    assert.ok(path.some(p=>p.y>2), `Roof unreachable at ${b.x}, end ${path.at(-1)}`);
    assert.ok(Vector3.Distance(path.at(-1)!,end)<.4,'Path actually reaches roof rather than stopping at an obstacle');
  }
});
test('wall and floor occlusion reject shots through buildings and between floors',()=>{
  const b=world.buildings.find(b=>b.accessible)!;
  assert.equal(world.clear(new Vector3(b.x+2,1,b.z-1),new Vector3(b.x+2,1,b.z+1)),false);
  assert.equal(world.clear(new Vector3(b.x+2,1,b.z+1),new Vector3(b.x+2,3.1,b.z+1)),false);
  assert.equal(world.clear(new Vector3(b.x+2,1,b.z+3),new Vector3(b.x+2,1,b.z+1)),true,'Door is open');
});
test('Havok capsule lands on real terrain and a wall blocks its movement',()=>{
  const b=world.buildings[0];
  const c=new PhysicsCharacterController(new Vector3(b.x+2,2,b.z-1),{capsuleHeight:PLAYER_HEIGHT,capsuleRadius:PLAYER_RADIUS},world.scene);
  c.shape.filterMembershipMask=2;c.shape.filterCollideMask=1;
  let velocity=0,supported=false;
  for(let i=0;i<180;i++){
    const support=c.checkSupport(STEP,new Vector3(0,-1,0));supported=support.supportedState===CharacterSupportedState.SUPPORTED;
    velocity=supported?0:velocity-18*STEP;c.setVelocity(new Vector3(0,velocity,i>90?3:0));
    c.integrate(STEP,support,new Vector3(0,-18,0));world.scene.getPhysicsEngine()!._step(STEP);
  }
  assert.ok(c.getPosition().y>.45&&c.getPosition().y<.7,`feet must rest on terrain, got ${c.getPosition()}`);
  assert.ok(c.getPosition().z<b.z-.2,`wall must block, got ${c.getPosition()}`);c.dispose();
});
