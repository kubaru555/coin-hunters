import { Mesh, MeshBuilder, Scene, TransformNode } from './babylon';
import { material } from './materials';
import type { CharacterModel } from './characters';

/** Variant 4: a top-heavy brute, with a tiny head and hanging, oversized fists. */
export function createZombieBrute(scene: Scene, name = 'zombie'): CharacterModel {
  const root = new TransformNode(name, scene);
  root.metadata = { archetype: 'brute', designVariant: 4 };
  const skin = '#acb783', shade = '#8d9c6a', spots = '#84925f';
  const denim = '#514e6b', seam = '#777086', shirt = '#d9cbb2', gold = '#d5a74e';
  const joints: TransformNode[] = [root];
  function pivot(label: string, xyz: number[], parent: TransformNode = root) {
    const node = new TransformNode(label, scene);
    node.position.set(xyz[0], xyz[1], xyz[2]); node.parent = parent; joints.push(node); return node;
  }
  function oval(label: string, size: number[], xyz: number[], color: string, parent: TransformNode) {
    const mesh = MeshBuilder.CreateSphere(label, { diameter: 1, segments: 12 }, scene);
    mesh.scaling.set(size[0], size[1], size[2]); mesh.position.set(xyz[0], xyz[1], xyz[2]);
    mesh.material = material(scene, color); mesh.parent = parent; return mesh;
  }
  function box(label: string, size: number[], xyz: number[], color: string, parent: TransformNode) {
    const mesh = MeshBuilder.CreateBox(label, { width: size[0], height: size[1], depth: size[2] }, scene);
    mesh.position.set(xyz[0], xyz[1], xyz[2]); mesh.material = material(scene, color); mesh.parent = parent; return mesh;
  }
  const torso = pivot('brute-torso', [0, 0, 0]);
  oval('broad-chest', [.96, .65, .60], [0, .85, -.025], skin, torso);
  oval('overalls-body', [.89, .64, .60], [0, .53, 0], denim, torso);
  oval('upper-back', [.94, .48, .55], [0, .93, -.10], shade, torso);
  // The head is deliberately smaller than a fist, and nested between the shoulders.
  const head = pivot('brute-head', [0, 1.075, .20], torso);
  box('square-head', [.32, .29, .29], [0, 0, 0], skin, head);
  oval('jaw', [.28, .16, .28], [0, -.10, .015], skin, head);
  const eyes: TransformNode[] = [];
  for (const side of [-1, 1]) {
    oval('ear', [.065, .10, .075], [side * .178, -.015, .015], shade, head);
    const eye = pivot('brute-eye', [side * .073, .027, .154], head); eyes.push(eye);
    oval('eye-white', [.09, side < 0 ? .105 : .095, .035], [0, 0, 0], '#fff0d0', eye);
    oval('pupil', [.035, .049, .018], [-side * .009, .008, .020], '#33382d', eye);
    const brow = box('brow', [.10, .035, .03], [side * .072, .102, .153], '#56633f', head);
    brow.rotation.z = side * -.22;
    oval('nostril', [.022, .035, .015], [side * .025, -.035, .177], '#50613f', head);
    const tooth = box('crooked-tooth', [.055, .061, .026], [side * .058, -.085 - (side > 0 ? .012 : 0), .182], '#f4dfb6', head);
    tooth.rotation.z = side * .14;
  }
  box('smile', [.19, .070, .025], [0, -.105, .159], '#48533a', head);
  for (let i = 0; i < 3; i++) {
    const hair = box('messy-hair', [.032, .10, .032], [-.055 + i * .05, .18, -.03], '#5b6540', head);
    hair.rotation.z = -.45 + i * .4;
  }
  oval('face-patch', [.035, .047, .015], [-.12, -.065, .15], spots, head);
  oval('face-patch', [.025, .030, .015], [.11, .073, .15], spots, head);

  const arms: TransformNode[] = [], elbows: TransformNode[] = [], legs: TransformNode[] = [], knees: TransformNode[] = [];
  for (const side of [-1, 1]) {
    oval('boulder-shoulder', [.50, .46, .56], [side * .37, .98, -.015], skin, torso);
    const arm = pivot(`${side < 0 ? 'left' : 'right'}-brute-shoulder`, [side * .48, .92, .005], torso); arms.push(arm);
    oval('upper-arm', [.32, .37, .36], [side * .025, -.11, 0], skin, arm);
    oval('torn-sleeve', [.35, .15, .38], [side * .015, -.015, -.005], shirt, arm);
    for (const x of [-.08, .04]) {
      const tear = box('sleeve-tear', [.055, .10, .025], [x, -.08, .18], skin, arm); tear.rotation.z = x * 4;
    }
    const elbow = pivot('brute-elbow', [side * .025, -.25, .02], arm); elbows.push(elbow);
    oval('massive-forearm', [.36, .44, .36], [side * .025, -.15, .035], skin, elbow);
    oval('wrist', [.30, .21, .29], [side * .025, -.30, .075], shade, elbow);
    box('square-fist', [.35, .31, .32], [side * .025, -.37, .09], skin, elbow);
    oval('rounded-fist', [.39, .33, .35], [side * .025, -.36, .10], skin, elbow);
    oval('thumb', [.14, .22, .21], [-side * .16, -.32, .18], shade, elbow);
    for (let knuckle = 0; knuckle < 4; knuckle++) {
      oval('knuckle', [.075, .09, .065], [-.11 + knuckle * .075, -.32, .265], shade, elbow);
    }
    oval('forearm-spot', [.075, .10, .018], [side * .06, -.10, .216], spots, elbow);
    oval('forearm-spot', [.045, .05, .018], [-side * .055, -.17, .216], spots, elbow);
    oval('shoulder-spot', [.085, .06, .02], [side * .41, 1.075, .235], spots, torso);
    oval('shoulder-spot', [.045, .035, .02], [side * .34, 1.14, .20], spots, torso);

    const hip = pivot(`${side < 0 ? 'left' : 'right'}-brute-hip`, [side * .23, .42, .015]); legs.push(hip);
    oval('trouser-leg', [.30, .30, .31], [0, -.075, 0], denim, hip);
    const knee = pivot('brute-knee', [0, -.18, .015], hip); knees.push(knee);
    oval('shin', [.235, .20, .25], [0, -.055, 0], shade, knee);
    oval('bare-foot', [.33, .17, .42], [0, -.145, .09], skin, knee);
    for (let toe = -1; toe <= 1; toe++) {
      oval('blocky-toe', [.085, .07, .11], [toe * .09, -.16, .27], skin, knee);
      box('toe-crease', [.012, .035, .015], [toe * .09 + .038, -.15, .315], shade, knee);
    }
    // Wide braces travel over the shoulders, with visible back straps too.
    box('front-brace', [.105, .43, .055], [side * .285, .99, .29], denim, torso);
    box('back-brace', [.105, .43, .055], [side * .285, .96, -.31], denim, torso);
    oval('brace-over-shoulder', [.11, .075, .58], [side * .285, 1.17, -.01], denim, torso);
    for (let i = 0; i < 4; i++) box('brace-stitch', [.018, .035, .012], [side * .285, 1.04 + i * .04, .323], seam, torso);
    oval('brass-button', [.09, .09, .035], [side * .285, .91, .343], gold, torso);
    for (const tilt of [-1, 1]) {
      const thread = box('button-thread', [.045, .012, .012], [side * .285, .91, .364], '#635642', torso); thread.rotation.z = tilt * .7;
    }
  }
  box('overalls-bib', [.59, .40, .045], [0, .75, .303], denim, torso);
  const patch = pivot('mustard-patch', [.065, .55, .316], torso); patch.rotation.z = -.10;
  box('yellow-patch', [.32, .235, .035], [0, 0, 0], gold, patch);
  for (const x of [-.12, -.04, .04, .12]) for (const y of [-.118, .118]) box('patch-thread', [.012, .057, .018], [x, y, .026], '#f0d7a4', patch);
  for (const y of [-.07, .02, .08]) for (const x of [-.16, .16]) box('patch-thread', [.05, .012, .018], [x, y, .026], '#f0d7a4', patch);
  // Small ragged cloth/skin corners give the silhouette the torn clothing of the concept.
  for (const side of [-1, 1]) {
    const tear = box('trouser-rip', [.11, .12, .025], [side * .31, .30, .252], skin, torso); tear.rotation.z = side * .5;
  }
  box('bib-seam', [.48, .018, .012], [0, .405, .331], seam, torso);
  const gun = box('unused-weapon-anchor', [.01, .01, .01], [0, .5, 0], denim, root); gun.setEnabled(false);
  for (const joint of joints) {
    const groups = new Map<unknown, Mesh[]>();
    for (const child of joint.getChildren()) if (child instanceof Mesh && child !== gun) {
      const group = groups.get(child.material) || []; group.push(child); groups.set(child.material, group);
    }
    for (const group of groups.values()) if (group.length > 1) {
      const merged = Mesh.MergeMeshes(group, true, true);
      if (merged) { merged.name = `${joint.name}-details`; merged.setParent(joint); }
    }
  }
  const meshes = root.getChildMeshes(); meshes.forEach(mesh => { mesh.isPickable = false; });
  let phase = 0, weight = 0;
  const model: CharacterModel = { root, legs, arms, gun, gait: 'shuffle', focusHeight: 1.25, aimPitch: 0,
    animate(time, moving, airborne = false, flash = false, _recoil = 0, _aiming = false, dt = 1 / 60) {
      const speed = typeof moving === 'boolean' ? Number(moving) : Math.max(0, Math.min(1, moving));
      weight += (speed - weight) * (1 - Math.exp(-dt * 8));
      phase += dt * 7 * Math.max(.15, speed);
      const sway = Math.sin(phase), stride = weight * (airborne ? .12 : 1);
      legs.forEach((leg, i) => {
        const cycle = Math.sin(phase + i * Math.PI);
        leg.rotation.x = airborne ? -.22 : cycle * stride * .38;
        knees[i].rotation.x = airborne ? .55 : Math.max(0, -cycle) * stride * .28;
        // A wide, planted stance supports the massive upper body.
        leg.rotation.z = (i === 0 ? -.045 : .045) + sway * stride * .015;
      });
      arms.forEach((arm, i) => {
        arm.rotation.x = -.10 - Math.sin(phase + i * Math.PI) * stride * .16;
        arm.rotation.z = (i === 0 ? .08 : -.08) + sway * stride * .035;
        elbows[i].rotation.x = -.08 + Math.cos(phase + i * Math.PI) * stride * .05;
      });
      torso.position.y = Math.abs(Math.sin(phase * 2)) * stride * .022 + Math.sin(time * 1.8) * .009;
      torso.rotation.z = sway * stride * .065;
      torso.rotation.x = .035 + Math.cos(phase * 2) * stride * .025;
      head.rotation.z = -sway * stride * .045;
      head.rotation.y = Math.sin(time * .65) * .045;
      eyes.forEach(eye => { eye.scaling.y = Math.sin(time * 1.35) > .995 ? .18 : 1; });
      meshes.forEach(mesh => { mesh.visibility = flash ? .45 : 1; });
    } };
  model.animate(0, false);
  return model;
}
