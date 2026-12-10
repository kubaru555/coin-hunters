import * as core from '@recast-navigation/core';
import * as generators from '@recast-navigation/generators';
import { CreateNavigationPluginAsync } from '@babylonjs/addons/navigation/factory/factory.single-thread';
import type { Mesh } from '@babylonjs/core';

export async function buildNavigation(meshes: Mesh[]) {
  // wasm-compat embeds the WASM locally; no runtime CDN or worker headers.
  await core.init();
  const nav = await CreateNavigationPluginAsync({ instance: { ...core, ...generators } });
  for (const mesh of meshes) mesh.computeWorldMatrix(true);
  const result = nav.createNavMesh(meshes, {
    cs: .15, ch: .08, walkableSlopeAngle: 40, walkableHeight: 14,
    walkableClimb: 3, walkableRadius: 3, maxEdgeLen: 40,
    maxSimplificationError: 1.1, minRegionArea: 5, mergeRegionArea: 20,
    maxVertsPerPoly: 6, detailSampleDist: 6, detailSampleMaxError: 1,
    tileSize: 0, maxObstacles: 0,
  });
  if (!result) throw new Error('Nie udało się przygotować dróg przeciwników.');
  nav.setDefaultQueryExtent({ x: 2, y: 3, z: 2 });
  return nav;
}
