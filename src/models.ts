import { MeshBuilder, Scene, TransformNode, Vector3 } from './babylon';
import { material } from './materials';
export { material } from './materials';
export function box(scene: Scene, name: string, size: number[], position: number[], color: string, parent?: TransformNode) {
  const mesh = MeshBuilder.CreateBox(name, { width: size[0], height: size[1], depth: size[2] }, scene);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.material = material(scene, color);
  mesh.parent = parent || null;
  return mesh;
}
export function ellipsoid(scene: Scene, name: string, size: number[], position: number[], color: string, parent?: TransformNode) {
  const mesh = MeshBuilder.CreateSphere(name, { diameter: 1, segments: 8 }, scene);
  mesh.scaling.set(size[0], size[1], size[2]);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.material = material(scene, color);
  mesh.parent = parent || null;
  return mesh;
}
export { character, type CharacterModel } from './characters';
export function wildlife(scene: Scene, species: string) {
  const root = new TransformNode(species, scene);
  const limbs: { node: TransformNode; phase: number; side: number }[] = [];
  const color = ({ 'sarna': '#bb895a', 'królik': '#c8b7a3', 'wilk': '#87959e', 'małpa': '#98633c', 'papuga': '#4fc874', 'jaguar': '#e5b54f', 'wielbłąd': '#c5935c', 'jaszczurka': '#80a94c', 'skorpion': '#824c45', 'pingwin': '#304452', 'lis polarny': '#f5f6ef', 'niedźwiedź polarny': '#f5f1dd', 'ptak': '#719dd4' } as Record<string, string>)[species];
  const bird = ['ptak', 'papuga', 'pingwin'].includes(species);
  ellipsoid(scene, 'animal-body', [.48, bird ? .45 : .35, .65], [0, .35, 0], color, root);
  ellipsoid(scene, 'animal-head', [.32, .32, .34], [0, .59, .25], color, root);
  for (const side of [-1, 1]) {
    ellipsoid(scene, 'animal-eye', [.045, .06, .04], [side * .1, .62, .41], '#17222c', root);
    if (bird) {
      const shoulder=new TransformNode('wild-wing-pivot',scene);shoulder.parent=root;shoulder.position.set(side*.27,.49,0);
      ellipsoid(scene,'wing',[.15,.3,.35],[0,-.12,0],color,shoulder);limbs.push({node:shoulder,phase:0,side});
      const hip=new TransformNode('wild-bird-hip',scene);hip.parent=root;hip.position.set(side*.12,.16,.05);
      box(scene,'wild-foot',[.10,.10,.19],[0,-.10,.05],'#dba04b',hip);limbs.push({node:hip,phase:side<0?0:Math.PI,side:0});
    }
    else {
      for (const z of [-.19, .19]) {
        const hip=new TransformNode('wild-hip',scene);hip.parent=root;hip.position.set(side*.16,.23,z);
        box(scene,'animal-leg',[.09,.22,.1],[0,-.11,0],color,hip);
        limbs.push({node:hip,phase:side*Math.sign(z)>0?0:Math.PI,side:0});
      }
      ellipsoid(scene, 'animal-ear', [.1, species === 'królik' ? .34 : .16, .09], [side * .14, .79, .2], color, root);
    }
  }
  if (bird) box(scene, 'animal-beak', [.13, .09, .18], [0, .55, .47], '#ffb43b', root);
  if (species === 'wielbłąd') ellipsoid(scene, 'hump', [.3, .35, .35], [0, .58, -.05], color, root);
  if (species === 'sarna') for (const side of [-1, 1]) box(scene, 'antler', [.05, .32, .05], [side * .13, .94, .2], '#76513d', root);
  if (species === 'jaguar') for (let i = 0; i < 7; i++) ellipsoid(scene, 'spot', [.06, .07, .07], [i % 2 ? .23 : -.23, .4, -.22 + i * .07], '#583e2c', root);
  if (['jaszczurka', 'skorpion'].includes(species)) { root.scaling.y = .45; box(scene, 'tail', [.1, .1, .5], [0, .35, -.48], color, root); }
  for (const mesh of root.getChildMeshes()) mesh.isPickable = false;
  root.metadata={animate(time:number,moving:boolean){
    limbs.forEach(({node,phase,side})=>{
      if(side)node.rotation.z=side*(.18+(moving?Math.sin(time*8)*.22:Math.sin(time*2)*.04));
      else node.rotation.x=moving?Math.sin(time*9+phase)*.45:0;
    });
  }};
  return root;
}
export const vector = (p: { x: number; y: number; z: number }) => new Vector3(p.x, p.y, p.z);
