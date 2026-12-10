import { Color3, Mesh, MeshBuilder, Scene, TransformNode, Vector3 } from './babylon';
import { material } from './materials';
import type { Skin, ZombieSkin } from './config';
import { createZombieBrute } from './zombie';
import { createZombieClassic } from './zombie-classic';

export type Gait = 'quadruped' | 'waddle' | 'biped' | 'shuffle';
export type CharacterModel = {
  root: TransformNode;
  legs: TransformNode[];
  arms: TransformNode[];
  gun: Mesh;
  gait: Gait;
  focusHeight: number;
  aimPitch: number;
  animate(time: number, moving: boolean | number, airborne?: boolean, flash?: boolean, recoil?: number, aiming?: boolean, dt?: number): void;
};

/** A small articulated rig built from rounded shapes; each joint is a real pivot. */
export function character(scene: Scene, skin: Skin | ZombieSkin, name = skin): CharacterModel {
  if (skin === 'zombie') return createZombieBrute(scene, name);
  if (skin === 'zombie-classic') return createZombieClassic(scene, name);
  return createHero(scene, skin, name);
}

function createHero(scene: Scene, skin: Skin, name: string): CharacterModel {
  const root = new TransformNode(name, scene);
  const torso = new TransformNode('torso-pivot', scene); torso.parent = root;
  const quad = skin === 'wolf' || skin === 'portos';
  const bird = skin === 'penguin' || skin === 'duck';
  const gait: Gait = quad ? 'quadruped' : bird ? 'waddle' : 'biped';
  const colors = { wolf: '#788f9d', portos: '#a96535', duck: '#6cac52', penguin: '#203d53', bear: '#855536', dinosaur: '#84a394' };
  const fur = colors[skin], cream = skin === 'portos' ? '#e5b982' : '#e5ece6';
  const joints: TransformNode[] = [root, torso];
  function pivot(name: string, p: number[], parent: TransformNode = torso) {
    const node = new TransformNode(name, scene); node.position.set(p[0], p[1], p[2]); node.parent = parent; joints.push(node); return node;
  }
  function oval(name: string, size: number[], p: number[], color: string, parent: TransformNode = torso) {
    const mesh = MeshBuilder.CreateSphere(name, { diameter: 1, segments: name.includes('eye') ? 12 : 14 }, scene);
    mesh.scaling.set(size[0], size[1], size[2]); mesh.position.set(p[0], p[1], p[2]); mesh.material = material(scene, color); mesh.parent = parent; return mesh;
  }
  function block(name: string, size: number[], p: number[], color: string, parent: TransformNode = torso) {
    const mesh = MeshBuilder.CreateBox(name, { width: size[0], height: size[1], depth: size[2] }, scene);
    mesh.position.set(p[0], p[1], p[2]); mesh.material = material(scene, color); mesh.parent = parent; return mesh;
  }
  function cone(name: string, radius: number, height: number, p: number[], color: string, parent: TransformNode) {
    const mesh = MeshBuilder.CreateCylinder(name, { diameterBottom: radius * 2, diameterTop: .018, height, tessellation: 6 }, scene);
    mesh.position.set(p[0], p[1], p[2]); mesh.material = material(scene, color); mesh.parent = parent; return mesh;
  }
  const head = pivot('head-pivot', quad ? [0, .8, .47] : [0, 1.05, .025]);
  const ears: TransformNode[] = [], legs: TransformNode[] = [], knees: TransformNode[] = [], arms: TransformNode[] = [], elbows: TransformNode[] = [];
  const eyePivots: TransformNode[] = [];
  function eyes(parent: TransformNode, x: number, y: number, z: number, iris: string) {
    for (const side of [-1, 1]) {
      const eye = pivot('eye-pivot', [side*x, y, z], parent); eyePivots.push(eye);
      oval('eye-white', [.15,.17,.08], [0,0,0], '#fff9ea', eye);
      oval('eye-iris', [.088,.115,.045], [side*.008,-.006,.043], iris, eye);
      oval('eye-pupil', [.045,.075,.025], [side*.008,-.006,.065], '#16262d', eye);
      oval('eye-glint', [.025,.03,.016], [-.02,.035,.077], '#ffffff', eye);
      const brow = oval('eyebrow', [.17,.04,.07], [0,.117,-.01], skin === 'portos' ? '#dca469' : fur, eye);
      brow.rotation.z = side * -.12;
    }
  }
  let tail: TransformNode | undefined, trunk: TransformNode | undefined;
  if (quad) {
    oval('long-body', [.61,.48,1.03], [0,.52,-.08], fur);
    oval('chest', [.56,.54,.42], [0,.56,.27], cream);
    oval('haunches', [.58,.47,.4], [0,.47,-.39], fur);
    oval('head', skin === 'wolf' ? [.56,.47,.52] : [.59,.5,.51], [0,0,0], fur, head);
    oval('muzzle', [.36,.24,skin === 'wolf' ? .45 : .34], [0,-.10,.30], cream, head);
    oval('lower-jaw', [.27,.09,.28], [0,-.21,.31], '#f3d9b7', head);
    oval('nose', [.17,.115,.105], [0,-.065,skin === 'wolf' ? .53 : .49], '#202d32', head);
    oval('nose-glint', [.045,.02,.02], [-.035,-.035,skin === 'wolf' ? .58 : .54], '#91a4ab', head);
    eyes(head,.18,.065,.205,skin === 'wolf' ? '#d9a64a' : '#794d2a');
    for (const side of [-1,1]) {
      if (skin === 'wolf') {
        const ear = pivot('pointed-ear', [side*.205,.24,-.05], head); ears.push(ear);
        cone('ear', .135,.32,[0,.09,0],fur,ear);
        cone('inner-ear', .075,.20,[0,.09,.045],'#d9b2ad',ear);
        for (let i=0;i<3;i++) {
          const tuft=cone('cheek-fur',.09,.21,[side*(.23+i*.02),-.06-i*.045,.025],cream,head);tuft.rotation.z=side*1.1;
        }
      } else {
        const ear=pivot('spaniel-ear',[side*.27,.035,-.005],head);ears.push(ear);
        oval('long-silky-ear',[.235,.58,.22],[side*.025,-.22,.025],'#7e4628',ear);
        for(let i=0;i<4;i++)oval('ear-curl',[.14,.16,.13],[side*.035,-.12-i*.105,.105],i%2?'#a36737':'#96572f',ear);
        oval('eyebrow-patch',[.17,.065,.07],[side*.18,.18,.17],'#e1ac69',head);
      }
      for (const front of [true,false]) {
        const leg=pivot(`${front?'front':'hind'}-${side<0?'left':'right'}-hip`,[side*.225,.39,front?.31:-.39],root);legs.push(leg);
        oval('upper-leg',[.17,.25,.20],[0,-.09,0],fur,leg);
        const knee=pivot('knee',[0,-.17,.01],leg);knees.push(knee);
        oval('lower-leg',[.13,.20,.15],[0,-.075,0],skin==='portos'?cream:fur,knee);
        oval('paw',[.20,.12,.28],[0,-.155,.065],cream,knee);
        for(const toe of [-1,0,1])oval('toe',[.052,.035,.055],[toe*.054,-.168,.19],skin==='portos'?'#ad7546':'#b4c4ca',knee);
      }
    }
    tail=pivot('tail-pivot',[0,.56,-.56]);
    oval('tail',[.24,.25,skin==='wolf'?.72:.42],[0,.045,-.22],fur,tail);
    oval('tail-tip',[.19,.20,.25],[0,.08,skin==='wolf'?-.53:-.32],cream,tail);
    tail.rotation.x=-.25;
    // A harness-mounted blaster lets four-legged heroes keep all four paws free.
    block('harness-top',[.52,.07,.45],[0,.79,-.08],skin==='portos'?'#684484':'#395c60');
    for(const side of [-1,1])block('harness-strap',[.06,.40,.10],[side*.29,.57,.06],skin==='portos'?'#684484':'#395c60');
    oval('collar',[.58,.12,.36],[0,.69,.31],skin==='portos'?'#8f4f91':'#416e76');
    oval('gold-tag',[.12,.15,.035],[0,.62,.50],'#edc668');
    if(skin==='portos') {
      const crown=pivot('crown',[0,.285,0],head);
      const band=MeshBuilder.CreateCylinder('crown-band',{diameter:.47,height:.10,tessellation:12},scene);band.parent=crown;band.material=material(scene,'#edc25b');
      for(let i=0;i<5;i++) {
        const a=i/5*Math.PI*2;cone('crown-point',.067,.22,[Math.sin(a)*.19,.14,Math.cos(a)*.19],'#ffd977',crown);
        oval('crown-pearl',[.045,.045,.045],[Math.sin(a)*.19,.26,Math.cos(a)*.19],'#fff4c2',crown);
      }
      oval('ruby',[.09,.12,.035],[0,.045,.24],'#ce4c63',crown);
      oval('tongue',[.09,.13,.045],[.07,-.24,.40],'#dc8790',head);
    }
  } else {
    const bodyColor=skin==='bear'?'#293e59':fur;
    oval('body',skin==='penguin'?[.67,.88,.53]:skin==='bear'?[.76,.70,.57]:[.64,.65,.53],[0,.61,0],bodyColor);
    oval('head',skin==='bear'?[.65,.55,.54]:[.56,.52,.5],[0,0,0],fur,head);
    for(const side of [-1,1]) {
      const hip=pivot(`${side<0?'left':'right'}-hip`,[side*(skin==='bear'?.22:.19),bird?.27:.39,.015],root);legs.push(hip);
      oval('upper-leg',[bird?.16:.23,bird?.15:.25,.23],[0,bird?-.04:-.09,0],bird?'#e59e44':bodyColor,hip);
      const knee=pivot('knee',[0,bird?-.08:-.17,0],hip);knees.push(knee);
      oval('lower-leg',[.16,bird?.12:.20,.17],[0,-.055,0],bird?'#efa444':fur,knee);
      oval('foot',[bird?.29:.25,.12,bird?.36:.32],[0,bird?-.12:-.15,.095],bird?'#ffa943':skin==='bear'?'#29313a':fur,knee);
      if(bird || skin==='dinosaur')for(const toe of [-1,0,1])oval('toe',[.065,.045,.10],[toe*.075,bird?-.13:-.17,.24],bird?'#ffd18a':'#eee8cf',knee);
      const arm=pivot(`${side<0?'left':'right'}-shoulder`,[side*(skin==='bear'?.39:.335),.82,.015]);arms.push(arm);
      oval('upper-arm',skin==='penguin'?[.16,.31,.25]:[.20,.26,.23],[side*.015,-.10,0],bodyColor,arm);
      const elbow=pivot('elbow',[side*.02,-.20,0],arm);elbows.push(elbow);
      oval('forearm',skin==='penguin'?[.13,.27,.25]:[.17,.23,.20],[0,-.095,.01],bodyColor,elbow);
      oval('hand',[.19,.15,.20],[0,-.20,.02],skin==='penguin'?fur:skin==='duck'?'#ffe7a0':fur,elbow);
      if(skin==='bear')oval('shirt-cuff',[.19,.065,.21],[0,-.15,.01],'#fcf1d7',elbow);
    }
    if(skin==='penguin') {
      oval('white-bib',[.46,.69,.12],[0,.63,.24],'#fff5df');
      for(const side of [-1,1])oval('face-mask',[.24,.32,.11],[side*.13,-.035,.225],'#fff5df',head);
      eyes(head,.13,.03,.27,'#406274');
      oval('upper-beak',[.25,.13,.26],[0,-.10,.36],'#ffb43b',head);
      oval('lower-beak',[.21,.055,.23],[0,-.17,.35],'#d88337',head);
      tail=pivot('penguin-tail',[0,.32,-.28]);oval('tail',[.25,.14,.30],[0,0,-.10],fur,tail);
    } else if(skin==='duck') {
      oval('hood-opening',[.47,.45,.17],[0,-.015,.20],'#e6ce86',head);
      oval('duck-face',[.42,.40,.20],[0,-.01,.26],'#ffe8a0',head);
      eyes(head,.125,.055,.355,'#487c9c');
      oval('duck-bill',[.42,.13,.33],[0,-.14,.45],'#ffb44c',head);
      oval('bill-lower',[.36,.055,.26],[0,-.21,.43],'#de8f3d',head);
      for(const side of [-1,1])oval('nostril',[.027,.017,.025],[side*.10,-.105,.59],'#9c672e',head);
      oval('costume-belly',[.43,.47,.10],[0,.57,.26],'#b0d27c');
      for(let i=0;i<2;i++)cone('hood-spike',.085,.17,[0,.22-i*.17,-.21-i*.04],'#ebd98a',head);
      for(let i=0;i<3;i++) {
        const spike=cone('back-spike',.075,.17,[0,.81-i*.17,-.29],'#ebd98a',torso);
        spike.rotation.x=-Math.PI/2;
      }
      for(let i=0;i<5;i++)oval('costume-stitch',[.025,.035,.022],[.23,.40+i*.07,.23],'#f4e6af');
      tail=pivot('costume-tail',[0,.40,-.28]);oval('tail',[.24,.22,.52],[0,.025,-.21],fur,tail);
    } else if(skin==='dinosaur') {
      oval('green-face',[.46,.34,.18],[0,-.10,.25],'#89be70',head);
      eyes(head,.15,.06,.245,'#b7b759');
      for(const side of [-1,1]) {
        const ear=pivot('elephant-ear',[side*.29,.035,-.015],head);ears.push(ear);
        oval('big-ear',[.43,.48,.13],[side*.055,-.035,0],'#8fa5ad',ear);
        oval('inner-ear',[.29,.34,.045],[side*.065,-.035,.065],'#d2b2b1',ear);
        const tusk=cone('costume-tusk',.055,.23,[side*.19,-.18,.35],'#fff0c8',head);tusk.rotation.x=.8;
      }
      trunk=pivot('trunk-pivot',[0,-.04,.32],head);
      for(let i=0;i<3;i++)oval('trunk-segment',[.17-i*.02,.20,.18-i*.015],[0,-.08-i*.115,.045+i*.055],'#91a7ac',trunk);
      oval('trunk-tip',[.15,.13,.13],[0,-.38,.19],'#b1c2c2',trunk);
      oval('costume-belly',[.43,.48,.11],[0,.58,.25],'#c4cebd');
      block('zipper',[.035,.37,.025],[0,.59,.31],'#6c8285');
      oval('zip-pull',[.06,.07,.025],[0,.78,.33],'#edcb75');
      tail=pivot('dinosaur-tail',[0,.44,-.28]);oval('tail',[.27,.24,.68],[0,.01,-.27],'#77a962',tail);
      for(let i=0;i<3;i++)cone('tail-spike',.065,.14,[0,.13,-.14-i*.15],'#e5d77b',tail);
    } else {
      eyes(head,.16,.04,.245,'#8b6038');
      oval('muzzle',[.35,.24,.24],[0,-.14,.29],'#c79c70',head);
      oval('nose',[.15,.105,.08],[0,-.08,.43],'#23313a',head);
      for(const side of [-1,1]) {
        const ear=pivot('round-ear',[side*.25,.23,-.025],head);ears.push(ear);
        oval('ear',[.22,.23,.16],[0,0,0],fur,ear);oval('inner-ear',[.12,.13,.035],[0,0,.085],'#ba8b67',ear);
      }
      if(skin==='bear') {
        block('shirt',[.22,.44,.055],[0,.65,.285],'#fff5df');
        for(const side of [-1,1]){const lapel=block('lapel',[.12,.33,.06],[side*.16,.71,.29],'#3e5770');lapel.rotation.z=side*-.3;}
        const tie=block('tie',[.075,.23,.045],[0,.65,.33],'#c75957');tie.rotation.z=.04;
        oval('tie-knot',[.10,.08,.05],[0,.81,.33],'#dd7567');
        for(let i=0;i<3;i++)oval('jacket-button',[.04,.04,.025],[.09,.42+i*.12,.295],'#d8bd79');
        block('pocket',[.13,.09,.025],[-.22,.73,.285],'#20344b');
        const kerchief=block('pocket-square',[.08,.07,.02],[-.22,.79,.30],'#f2dfb6');kerchief.rotation.z=.4;
      }
    }
  }
  const gunParent=quad?torso:elbows[1];
  const gun=block('weapon',[.15,.16,.56],quad?[.37,.66,.28]:[.025,-.17,.20],'#485c51',gunParent);
  oval('barrel-rim',[.20,.20,.08],[0,0,.30],'#c7cdbc',gun);
  oval('barrel-hole',[.10,.10,.015],[0,0,.35],'#263d3f',gun);
  block('weapon-sight',[.055,.06,.11],[0,.10,.12],'#edcc79',gun);
  const gunBase=gun.position.clone();

  // Merge only rigid parts sharing a joint and material. Keep limbs articulated
  // and the weapon independently tintable without paying one draw per detail.
  for(const joint of [...joints,gun]) {
    const groups=new Map<unknown,Mesh[]>();
    for(const child of joint.getChildren())if(child instanceof Mesh && child!==gun && !child.isDisposed()) {
      const group=groups.get(child.material)||[];group.push(child);groups.set(child.material,group);
    }
    for(const group of groups.values())if(group.length>1) {
      const merged=Mesh.MergeMeshes(group,true,true);if(merged){merged.name=`${joint.name}-details`;merged.setParent(joint);}
    }
  }
  const meshes=root.getChildMeshes(); meshes.forEach(mesh=>{mesh.isPickable=false;});
  let phase=0,weight=0,aimWeight=0;
  const model: CharacterModel={root,legs,arms,gun,gait,focusHeight:quad?1.00:1.28,aimPitch:0,
    animate(time,moving,airborne=false,flash=false,recoil=0,aiming=false,dt=1/60) {
      const speed=typeof moving==='boolean'?Number(moving):Math.min(1,Math.max(0,moving));
      const blend=1-Math.exp(-dt*12);weight+=(speed-weight)*blend;aimWeight+=(Number(aiming)-aimWeight)*blend;
      phase+=dt*(gait==='waddle'?12:13)*Math.max(.15,speed);
      const swing=Math.sin(phase),stride=weight*(airborne?.12:1);
      legs.forEach((leg,i)=>{
        const offset=quad?[0,Math.PI,Math.PI,0][i]:i*Math.PI;
        const cycle=Math.sin(phase+offset);
        leg.rotation.x=airborne?-.30:cycle*stride*(quad?.62:bird?.42:.65);
        knees[i].rotation.x=airborne?.8:Math.max(0,-cycle)*stride*(quad?.45:.60);
      });
      arms.forEach((arm,i)=>{
        const walking=-Math.sin(phase+i*Math.PI)*stride*(skin==='penguin'?.45:.60);
        const hold=i===1?-.82:-.35;
        arm.rotation.x=airborne?-.85:walking*(1-aimWeight)+hold*aimWeight;
        arm.rotation.z=(i===0?1:-1)*(.10+(skin==='penguin'?Math.abs(swing)*stride*.30:0));
        elbows[i].rotation.x=airborne?-.45:-.12-Math.max(0,-walking)*.35-aimWeight*.5;
      });
      torso.position.y=Math.abs(Math.sin(phase*2))*stride*(quad?.025:.045)+Math.sin(time*2.4)*.009;
      torso.rotation.z=gait==='waddle'?swing*stride*.085:swing*stride*.025;
      torso.rotation.x=quad?Math.sin(phase*2)*stride*.025:airborne?-.08:0;
      head.rotation.x=(airborne?-.12:Math.sin(time*2.4)*.018)+(quad?Math.sin(phase*2)*stride*.025:0);
      head.rotation.y=!speed?Math.sin(time*.7)*.035:0;
      const blink=Math.sin(time*1.6)>.992?.15:1;
      eyePivots.forEach(eye=>{eye.scaling.y=blink;});
      ears.forEach((ear,i)=>{ear.rotation.z=(i%2?1:-1)*Math.sin(phase-.5)*stride*(skin==='portos'?.20:.06);ear.rotation.x=Math.sin(phase)*stride*.10;});
      if(tail){tail.rotation.y=Math.sin(time*(skin==='portos'?8:4))* (skin==='portos'?.30:.10)+swing*stride*.14;}
      if(trunk){trunk.rotation.x=Math.sin(time*3)*.10+stride*swing*.10;trunk.rotation.z=Math.sin(time*1.5)*.09;}
      gun.position.copyFrom(gunBase);gun.position.z-=recoil*.09;
      gun.rotation.x=model.aimPitch-(quad?torso.rotation.x:arms[1].rotation.x+elbows[1].rotation.x);
      gun.rotation.z=quad?0:-arms[1].rotation.z;
      meshes.forEach(mesh=>{mesh.visibility=flash?.45:1;});
    }};
  model.animate(0,false);
  return model;
}
