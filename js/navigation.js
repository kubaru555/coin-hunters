// Siatka ziemi jest współdzielona z symulacją multiplayer.
const { nodes, nearestNode } = buildNavigation(worlds.earth, playerSize);
const navigation = { nodes, distances: [], cooldown: 0, target: -1 };

function canStand(x, y, size = playerSize) { return canStandIn(activeWorld(), x, y, size); }
function clearRoute(...points) { return clearRouteIn(activeWorld(), playerSize, ...points); }

function updateNavigation(seconds, force = false) {
  navigation.cooldown -= seconds;
  if (!force && navigation.cooldown > 0) return;
  navigation.cooldown = 0.25;
  const center = playerCenter();
  const target = nearestNode(center.x, center.y);
  if (!force && target === navigation.target) return;
  navigation.target = target;
  navigation.distances = distanceField(nodes, [target]);
}
