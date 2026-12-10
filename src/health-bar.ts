import { Color3, Mesh, MeshBuilder, StandardMaterial, type Scene, type TransformNode } from './babylon';

const palettes = new WeakMap<Scene, { background: StandardMaterial; fill: StandardMaterial }>();

/** World-space bars face the camera and remain hidden behind solid scenery. */
export function createHealthBar(parent: TransformNode, maxHealth: number) {
  const scene = parent.getScene();
  let palette = palettes.get(scene);
  if (!palette) {
    const make = (name: string, hex: string) => {
      const m = new StandardMaterial(name, scene);
      m.disableLighting = true; m.emissiveColor = Color3.FromHexString(hex); m.backFaceCulling = false;
      return m;
    };
    palette = { background: make('health-background', '#20242b'), fill: make('health-fill', '#6ee56d') };
    palettes.set(scene, palette);
  }
  const root = MeshBuilder.CreatePlane('zombie-health-bar', { width: .94, height: .13 }, scene);
  root.parent = parent; root.position.y = 1.72;
  root.billboardMode = Mesh.BILLBOARDMODE_ALL; root.material = palette.background; root.isPickable = false;
  const fill = MeshBuilder.CreatePlane('zombie-health-fill', { width: .86, height: .075 }, scene);
  fill.parent = root; fill.position.z = -.006; fill.material = palette.fill; fill.isPickable = false;
  const update = (health: number) => {
    const ratio = Math.max(0, Math.min(1, health / maxHealth));
    fill.scaling.x = ratio; fill.position.x = -.43 * (1 - ratio);
    root.setEnabled(health > 0);
  };
  update(maxHealth);
  return { root, fill, update };
}
