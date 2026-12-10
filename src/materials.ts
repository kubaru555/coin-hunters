import { Color3, Scene, StandardMaterial } from './babylon';

const palettes = new WeakMap<Scene, Map<string, StandardMaterial>>();
export function material(scene: Scene, color: string) {
  let palette = palettes.get(scene);
  if (!palette) { palette = new Map(); palettes.set(scene, palette); }
  let mat = palette.get(color);
  if (!mat) {
    mat = new StandardMaterial(color, scene);
    mat.diffuseColor = Color3.FromHexString(color);
    mat.specularColor.setAll(.08);
    palette.set(color, mat);
  }
  return mat;
}
