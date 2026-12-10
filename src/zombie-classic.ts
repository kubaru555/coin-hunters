import { Mesh, MeshBuilder, Scene, TransformNode } from './babylon';
import { material } from './materials';
import type { CharacterModel } from './characters';

/** Variant 1: a skinny, lopsided gap-toothed zombie in a torn purple jacket. */
export function createZombieClassic(scene: Scene, name = 'zombie-classic'): CharacterModel {
  const root = new TransformNode(name, scene);
  root.metadata = { archetype: 'classic', designVariant: 1 };
  const skin = '#b2bd55', shade = '#8d9c43', purple = '#79445e', brown = '#785239';
  const joints: TransformNode[] = [root];
  function pivot(label: string, xyz: number[], parent: TransformNode = root) {
    const node = new TransformNode(label, scene); node.position.set(xyz[0], xyz[1], xyz[2]);
    node.parent = parent; joints.push(node); return node;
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
  const torso = pivot('classic-torso', [0, 0, 0]);
  oval('jacket-back', [.43, .48, .35], [0, .63, -.015], purple, torso);
  oval('striped-shirt', [.29, .43, .045], [0, .62, .175], '#ead7ab', torso);
  for (let i = 0; i < 5; i++) {
    const y = .455 + i * .085;
    const width = .265 * Math.sqrt(Math.max(0, 1 - ((y - .62) / .22) ** 2));
    oval('shirt-stripe', [width, .035, .025], [0, y, .204], '#8f7655', torso);
  }
  for (const side of [-1, 1]) {
    const lapel = box('jacket-lapel', [.105, .39, .05], [side * .145, .64, .19], purple, torso);
    lapel.rotation.z = side * -.18;
    const hem = box('ragged-hem', [.065, .13, .045], [side * .17, .425, .18], purple, torso); hem.rotation.z = side * .4;
  }
  oval('jacket-button', [.055, .055, .025], [.15, .55, .227], '#d1a569', torso);
  const jacketPatch = pivot('jacket-patch', [-.17, .52, .207], torso); jacketPatch.rotation.z = .14;
  box('patch', [.085, .105, .025], [0, 0, 0], '#b17f85', jacketPatch);
  for (const y of [-.04, 0, .04]) box('patch-thread', [.12, .012, .012], [0, y, .018], '#e2c89d', jacketPatch);
  oval('shorts', [.36, .24, .31], [0, .365, 0], brown, torso);

  const head = pivot('classic-head', [0, 1.075, .035], torso);
  box('large-angular-head', [.43, .40, .32], [0, .005, 0], skin, head);
  oval('jaw', [.39, .26, .29], [0, -.125, .04], skin, head);
  const eyes: TransformNode[] = [];
  for (const side of [-1, 1]) {
    oval('ear', [.11, .145, .08], [side * .245, -.045, -.005], skin, head);
    oval('ear-fold', [.055, .075, .018], [side * .25, -.04, .042], shade, head);
    const eye = pivot('classic-eye', [side * .105, .045, .18], head); eyes.push(eye);
    const large = side < 0;
    oval('eye-white', [large ? .18 : .125, large ? .205 : .145, .05], [0, 0, 0], '#fff0cd', eye);
    oval('eye-pupil', [large ? .058 : .045, large ? .078 : .06, .021], [-side * .018, .008, .030], '#36382b', eye);
    oval('eye-glint', [.018, .022, .012], [-side * .018 - .010, .025, .042], '#fff7dd', eye);
    const brow = box('crooked-brow', [large ? .18 : .125, .035, .035], [side * .11, large ? .18 : .145, .185], '#636c36', head);
    brow.rotation.z = side * -.23;
    oval('nostril', [.025, .042, .015], [side * .027, -.075, .205], '#586431', head);
    oval('cheek-spot', [.035, .045, .015], [side * .17, -.12, .18], shade, head);
  }
  oval('open-smile', [.235, .15, .028], [0, -.175, .207], '#4a3c35', head);
  const tooth = box('single-tooth', [.07, .083, .032], [.055, -.126, .235], '#fff0cb', head); tooth.rotation.z = -.12;
  oval('tongue', [.10, .032, .022], [-.025, -.218, .228], '#a76168', head);
  for (let i = 0; i < 3; i++) {
    const hair = pivot('hair-strand', [-.08 + i * .075, .205, -.025], head); hair.rotation.z = -.65 + i * .65;
    oval('hair', [.025, .145, .025], [0, .065, 0], '#67432f', hair);
    const tip = oval('hair-tip', [.025, .09, .025], [.018, .16, 0], '#67432f', hair); tip.rotation.z = -.6;
  }
  for (let i = 0; i < 3; i++) {
    const stitch = box('forehead-stitch', [.02, .055, .018], [.12 + i * .035, .20 - i * .027, .17], '#8b6341', head); stitch.rotation.z = .65;
  }

  const legs: TransformNode[] = [], knees: TransformNode[] = [], arms: TransformNode[] = [], elbows: TransformNode[] = [];
  for (const side of [-1, 1]) {
    const hip = pivot(`${side < 0 ? 'left' : 'right'}-classic-hip`, [side * .105, .38, 0]); legs.push(hip);
    oval('short-leg', [.17, .14, .21], [0, -.035, 0], brown, hip);
    oval('skinny-thigh', [.095, .23, .10], [0, -.09, .005], skin, hip);
    const knee = pivot('classic-knee', [0, -.19, .005], hip); knees.push(knee);
    oval('shin', [.08, .18, .09], [0, -.06, .01], skin, knee);
    oval('loose-sock', [.105, .075, .12], [0, -.07, .01], '#e7d3a9', knee);
    if (side > 0) oval('sock-stripe', [.108, .018, .123], [0, -.07, .012], '#ac6558', knee);
    const shoeColor = side < 0 ? '#9a4c46' : '#446f73';
    oval('mismatched-shoe', [.18, .12, .28], [0, -.12, .065], shoeColor, knee);
    oval('shoe-sole', [.185, .042, .285], [0, -.159, .065], '#c8b58c', knee);
    oval('toe-cap', [.16, .08, .10], [0, -.12, .175], '#e3d1a9', knee);
    for (let i = 0; i < 2; i++) box('shoe-lace', [.12, .012, .025], [0, -.07, .055 + i * .045], '#f0d9b0', knee);
    if (side < 0) {
      box('shorts-patch', [.08, .07, .025], [0, -.035, .115], '#c59a53', hip);
      for (const x of [-.035, .035]) box('shorts-thread', [.012, .09, .012], [x, -.035, .133], '#e8d0a4', hip);
    }
    const arm = pivot(`${side < 0 ? 'left' : 'right'}-classic-shoulder`, [side * .25, .79, .005], torso); arms.push(arm);
    oval('ragged-sleeve', [.14, .16, .17], [0, -.04, 0], purple, arm);
    oval('skinny-upper-arm', [.075, .27, .09], [0, -.12, .005], skin, arm);
    const elbow = pivot('classic-elbow', [0, -.235, .005], arm); elbows.push(elbow);
    oval('thin-forearm', [.067, .26, .08], [0, -.115, .01], skin, elbow);
    oval('open-hand', [.13, .13, .075], [0, -.26, .03], skin, elbow);
    for (let finger = -1; finger <= 1; finger++) {
      oval('long-finger', [.032, .13, .04], [finger * .05, -.34, .03], skin, elbow);
      oval('curled-fingertip', [.035, .05, .06], [finger * .05, -.395, .05], skin, elbow);
    }
    const thumb = oval('thumb', [.035, .11, .045], [-side * .085, -.285, .035], skin, elbow); thumb.rotation.z = side * -.5;
    oval('arm-spot', [.028, .05, .014], [.018, -.12, .056], shade, elbow);
  }
  const gun = box('unused-weapon-anchor', [.01, .01, .01], [0, .5, 0], purple, root); gun.setEnabled(false);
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
  let phase = .6, weight = 0;
  const model: CharacterModel = { root, legs, arms, gun, gait: 'shuffle', focusHeight: 1.3, aimPitch: 0,
    animate(time, moving, airborne = false, flash = false, _recoil = 0, _aiming = false, dt = 1 / 60) {
      const speed = typeof moving === 'boolean' ? Number(moving) : Math.max(0, Math.min(1, moving));
      weight += (speed - weight) * (1 - Math.exp(-dt * 10));
      phase += dt * 10.5 * Math.max(.15, speed);
      const sway = Math.sin(phase), stride = weight * (airborne ? .12 : 1);
      legs.forEach((leg, i) => {
        const cycle = Math.sin(phase + i * Math.PI);
        leg.rotation.x = airborne ? -.30 : cycle * stride * .53;
        knees[i].rotation.x = airborne ? .65 : Math.max(0, -cycle) * stride * .45;
      });
      arms.forEach((arm, i) => {
        arm.rotation.x = (i === 0 ? -.15 : -.45) - Math.sin(phase + i * Math.PI) * stride * .30;
        arm.rotation.z = (i === 0 ? .12 : -.16) + sway * stride * .035;
        elbows[i].rotation.x = (i === 0 ? -.12 : -.8) + Math.cos(phase + i) * stride * .13;
      });
      torso.position.y = Math.abs(Math.sin(phase * 2)) * stride * .035 + Math.sin(time * 2.2) * .009;
      torso.rotation.x = .055 + Math.sin(phase * 2) * stride * .025;
      torso.rotation.z = sway * stride * .055;
      head.rotation.z = -.085 + Math.sin(phase + .5) * stride * .055;
      head.rotation.x = Math.sin(time * 1.8) * .025;
      eyes.forEach(eye => { eye.scaling.y = Math.sin(time * 1.6 + .5) > .994 ? .18 : 1; });
      meshes.forEach(mesh => { mesh.visibility = flash ? .45 : 1; });
    } };
  model.animate(0, false);
  return model;
}
