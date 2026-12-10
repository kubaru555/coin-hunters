import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { NullEngine, Ray, Scene, Vector3 } from '../src/babylon';
import { character } from '../src/models';
import { SKINS, type Skin } from '../src/config';
import { angleDelta, CharacterHeading } from '../src/camera';
import { createHealthBar } from '../src/health-bar';

const engine=new NullEngine(),scene=new Scene(engine);
after(()=>{scene.dispose();engine.dispose();});

test('zombie health bars shrink from the right and are removed with their owner',()=>{
  const model=character(scene,'zombie');
  const bar=createHealthBar(model.root,5);
  assert.equal(bar.fill.scaling.x,1);
  bar.update(2);
  assert.equal(bar.fill.scaling.x,.4);
  assert.ok(Math.abs((bar.fill.position.x-.43*bar.fill.scaling.x)-(-.43))<.00001);
  assert.equal(bar.root.isPickable,false);
  bar.update(0);assert.equal(bar.root.isEnabled(),false);
  model.root.dispose();assert.equal(bar.root.isDisposed(),true);assert.equal(bar.fill.isDisposed(),true);
});
test('wolf and Portos have four articulated paws; other heroes have two legs and two arms',()=>{
  for(const skin of Object.keys(SKINS) as Skin[]){
    const model=character(scene,skin),quad=skin==='wolf'||skin==='portos';
    assert.equal(model.legs.length,quad?4:2,skin);assert.equal(model.arms.length,quad?0:2,skin);
    assert.equal(model.gait==='quadruped',quad);
    assert.ok(model.root.getChildMeshes().length>20,'Face, outfit and articulated limbs stay visible');
    model.root.dispose();
  }
});
test('four-paw gait alternates diagonal pairs and biped arms counter-swing against legs',()=>{
  const wolf=character(scene,'wolf');
  for(let i=0;i<30;i++)wolf.animate(i/60,true,false,false,0,false);
  const angles=wolf.legs.map(leg=>leg.rotation.x);
  assert.ok(Math.abs(angles[0]-angles[3])<.001);assert.ok(Math.abs(angles[0]+angles[1])<.001);
  assert.ok(Math.abs(angles[0])>.1);
  const bear=character(scene,'bear');
  for(let i=0;i<30;i++)bear.animate(i/60,true,false,false,0,false);
  assert.ok(bear.arms[0].rotation.x*bear.legs[0].rotation.x<0);
  const walking=bear.arms[0].rotation.x;
  for(let i=0;i<60;i++)bear.animate(i/60,false,false,false,0,false);
  assert.ok(Math.abs(bear.arms[0].rotation.x)<Math.abs(walking)*.05,'Stopping blends arms back to rest');
  wolf.root.dispose();bear.root.dispose();
});
test('jump and aim use distinct poses and detailed models share materials',()=>{
  const penguin=character(scene,'penguin');penguin.animate(1,true,true);
  assert.ok(penguin.arms.every(arm=>arm.rotation.x<-.5));
  const a=character(scene,'portos'),b=character(scene,'portos');
  const materialA=a.gun.material;assert.equal(materialA,b.gun.material);
  assert.ok(a.root.getChildTransformNodes().some(node=>node.name==='crown'));
  penguin.root.dispose();a.root.dispose();b.root.dispose();
});
test('costume details stay above the soles rather than floating underneath the character',()=>{
  for(const skin of Object.keys(SKINS) as Skin[]){
    const model=character(scene,skin);
    for(const mesh of model.root.getChildMeshes()){
      mesh.computeWorldMatrix(true);
      assert.ok(mesh.getBoundingInfo().boundingBox.minimumWorld.y>-.05,`${skin}: ${mesh.name} extends below the feet`);
    }
    model.root.dispose();
  }
});
test('orbiting while stopped preserves heading, running toward camera reveals front, aiming realigns',()=>{
  const heading=new CharacterHeading();heading.yaw=0;
  heading.update(Math.PI,0,0,false,1);assert.equal(heading.yaw,0,'Camera cannot rotate an idle hero');
  for(let i=0;i<60;i++)heading.update(0,0,-1,false,1/60);
  assert.ok(Math.abs(angleDelta(heading.yaw,Math.PI))<.01);
  for(let i=0;i<60;i++)heading.update(0,0,-1,true,1/60);
  assert.ok(Math.abs(angleDelta(heading.yaw,0))<.01);
});

test('zombie variant 4 has broad shoulders, a tucked-in small head, large fists and a mustard patch',()=>{
  const brute=character(scene,'zombie');
  assert.equal(brute.root.metadata.designVariant,4);
  assert.equal(brute.gait,'shuffle');assert.equal(brute.arms.length,2);assert.equal(brute.legs.length,2);
  assert.equal(brute.gun.isEnabled(),false);
  function width(node:typeof brute.root){
    let min=Infinity,max=-Infinity;
    for(const mesh of node.getChildMeshes()){
      mesh.computeWorldMatrix(true);const box=mesh.getBoundingInfo().boundingBox;
      min=Math.min(min,box.minimumWorld.x);max=Math.max(max,box.maximumWorld.x);
    }
    return max-min;
  }
  const head=brute.root.getChildTransformNodes().find(node=>node.name==='brute-head')!;
  assert.ok(width(brute.root)>width(head)*2.8,'Brute silhouette must be substantially broader than its head');
  assert.ok(head.position.y-brute.arms[0].position.y<.2,'Small head sits between the shoulders');
  const elbows=brute.root.getChildTransformNodes().filter(node=>node.name==='brute-elbow');
  assert.ok(elbows.every(elbow=>width(elbow)>.35),'Oversized fists and forearms');
  assert.ok(brute.root.getChildMeshes().some(mesh=>mesh.material?.name==='#d5a74e'),'Mustard yellow patch and brass buttons');
  const meshes=brute.root.getChildMeshes();meshes.forEach(mesh=>mesh.computeWorldMatrix(true));
  const face=head.getAbsolutePosition();
  const hit=scene.pickWithRay(new Ray(new Vector3(face.x,face.y+.03,3),new Vector3(0,0,-1),5),mesh=>meshes.includes(mesh));
  assert.ok(hit?.pickedMesh&&head.getChildMeshes().includes(hit.pickedMesh),'The shoulders must not hide the face from the front');
  brute.root.dispose();
});

test('brute shuffles on two legs, sways its body and swings heavy hanging arms',()=>{
  const brute=character(scene,'zombie');
  for(let i=0;i<30;i++)brute.animate(i/60,true);
  assert.ok(brute.legs[0].rotation.x*brute.legs[1].rotation.x<0);
  assert.ok(brute.arms.every(arm=>Math.abs(arm.rotation.x)<.4),'Fists hang by the knees instead of reaching forward');
  assert.ok(Math.abs(brute.arms[0].rotation.x-brute.arms[1].rotation.x)>.02);
  const torso=brute.root.getChildTransformNodes().find(node=>node.name==='brute-torso')!;
  const roll=torso.rotation.z;
  for(let i=0;i<10;i++)brute.animate(.5+i/60,true);
  assert.ok(Math.abs(torso.rotation.z-roll)>.015);
  for(let i=0;i<90;i++)brute.animate(1+i/60,false);
  assert.ok(brute.legs.every(leg=>Math.abs(leg.rotation.x)<.01));
  brute.root.dispose();
});

test('classic zombie has a skinny silhouette, larger uneven-eyed head, striped shirt and mismatched shoes',()=>{
  const classic=character(scene,'zombie-classic'),brute=character(scene,'zombie');
  assert.equal(classic.root.metadata.designVariant,1);assert.equal(classic.root.metadata.archetype,'classic');
  assert.equal(classic.legs.length,2);assert.equal(classic.arms.length,2);assert.equal(classic.gun.isEnabled(),false);
  function bounds(node:typeof classic.root){
    let minX=Infinity,maxX=-Infinity,minY=Infinity;
    for(const mesh of node.getChildMeshes()){
      mesh.computeWorldMatrix(true);const box=mesh.getBoundingInfo().boundingBox;
      minX=Math.min(minX,box.minimumWorld.x);maxX=Math.max(maxX,box.maximumWorld.x);minY=Math.min(minY,box.minimumWorld.y);
    }
    return{width:maxX-minX,minY};
  }
  assert.ok(bounds(classic.root).width<bounds(brute.root).width*.7);
  const head=classic.root.getChildTransformNodes().find(node=>node.name==='classic-head')!;
  const bruteHead=brute.root.getChildTransformNodes().find(node=>node.name==='brute-head')!;
  assert.ok(bounds(head).width>bounds(bruteHead).width*1.1);
  assert.ok(bounds(classic.root).minY>-.04,'Shoes and costume details must stay above the soles');
  const colors=classic.root.getChildMeshes().map(mesh=>mesh.material?.name);
  for(const color of ['#79445e','#ead7ab','#8f7655','#9a4c46','#446f73'])assert.ok(colors.includes(color),color);
  assert.ok(classic.root.getChildMeshes().some(mesh=>mesh.name==='single-tooth'));
  classic.root.dispose();brute.root.dispose();
});

test('classic zombie has a distinct asymmetric shambling gait with moving fingers attached to the arms',()=>{
  const classic=character(scene,'zombie-classic');
  for(let i=0;i<30;i++)classic.animate(i/60,true);
  assert.ok(classic.legs[0].rotation.x*classic.legs[1].rotation.x<0);
  const elbows=classic.root.getChildTransformNodes().filter(node=>node.name==='classic-elbow');
  assert.ok(Math.abs(elbows[0].rotation.x-elbows[1].rotation.x)>.4,'One arm is bent higher than the other');
  const before=classic.arms[0].rotation.x;
  for(let i=0;i<10;i++)classic.animate(.5+i/60,true);
  assert.ok(Math.abs(classic.arms[0].rotation.x-before)>.05);
  for(let i=0;i<90;i++)classic.animate(1+i/60,false);
  assert.ok(classic.legs.every(leg=>Math.abs(leg.rotation.x)<.01));classic.root.dispose();
});
