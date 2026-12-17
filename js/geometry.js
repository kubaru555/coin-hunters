if (typeof module !== "undefined" && module.exports) {
  var { worldObstacles } = require("./world.js");
}

// Wspólna geometria ruchu, pocisków i wyznaczania drogi.
function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x
    && a.y < b.y + b.h && a.y + a.h > b.y;
}

function canStandIn(world, x, y, size) {
  return x >= 0 && y >= 0 && x + size <= world.width && y + size <= world.height
    && !worldObstacles(world,x,y,x+size,y+size).some(obstacle => overlaps({ x, y, w: size, h: size }, obstacle));
}

// Parametr pierwszego trafienia na odcinku, także przy szybkim pocisku.
function segmentHit(x1, y1, x2, y2, rect, padding = 0) {
  let enter = 0;
  let exit = 1;
  for (const [start, delta, min, max] of [
    [x1, x2 - x1, rect.x - padding, rect.x + rect.w + padding],
    [y1, y2 - y1, rect.y - padding, rect.y + rect.h + padding],
  ]) {
    if (Math.abs(delta) < 0.000001) {
      if (start < min || start > max) return Infinity;
    } else {
      const a = (min - start) / delta;
      const b = (max - start) / delta;
      enter = Math.max(enter, Math.min(a, b));
      exit = Math.min(exit, Math.max(a, b));
      if (enter > exit) return Infinity;
    }
  }
  return enter;
}

function clearRouteIn(world, size, x1, y1, x2, y2) {
  // Stykanie się bokiem ze ścianą jest dozwolone, tak jak w kolizjach ruchu.
  return !worldObstacles(world,x1,y1,x2,y2,size/2).some(obstacle => segmentHit(x1, y1, x2, y2, obstacle, size / 2 - 0.001) !== Infinity);
}

function moveAlong(world, axis, distance, entity) {
  const horizontal = axis === 'x';
  const otherAxis = horizontal ? 'y' : 'x';
  const size = horizontal ? 'w' : 'h';
  const otherSize = horizontal ? 'h' : 'w';
  const limit = (horizontal ? world.width : world.height) - entity.size;
  const start = entity[axis];
  const side = entity[otherAxis];
  let end = Math.max(0, Math.min(start + distance, limit));
  const sweepStart = Math.min(start, end);
  const sweepEnd = Math.max(start, end) + entity.size;
  const nearby = worldObstacles(world,
    horizontal ? sweepStart : side,
    horizontal ? side : sweepStart,
    horizontal ? sweepEnd : side + entity.size,
    horizontal ? side + entity.size : sweepEnd,
  );

  // Zatrzymaj gracza na najbliższej krawędzi przeszkody na tej osi.
  for (const obstacle of nearby) {
    if (side + entity.size <= obstacle[otherAxis] || side >= obstacle[otherAxis] + obstacle[otherSize]) continue;
    const near = obstacle[axis] - entity.size;
    const far = obstacle[axis] + obstacle[size];
    if (distance > 0 && start <= near) end = Math.min(end, near);
    if (distance < 0 && start >= far) end = Math.max(end, far);
  }
  return end;
}

function buildNavigation(world, size, step = 16) {
  const nodes = [];
  const gridColumns = world.width / step;
  const gridRows = world.height / step;
  for (let row = 0; row < gridRows; row++) {
    for (let column = 0; column < gridColumns; column++) {
      const x = column * step + step / 2;
      const y = row * step + step / 2;
      nodes.push({ x, y, neighbors: [], walkable: canStandIn(world, x - size / 2, y - size / 2, size) });
    }
  }
  nodes.forEach((node, index) => {
    if (!node.walkable) return;
    const column = index % gridColumns;
    const candidates = [index - gridColumns, index + gridColumns];
    if (column > 0) candidates.push(index - 1);
    if (column < gridColumns - 1) candidates.push(index + 1);
    for (const next of candidates) {
      const neighbor = nodes[next];
      if (neighbor?.walkable && clearRouteIn(world, size, node.x, node.y, neighbor.x, neighbor.y)) node.neighbors.push(next);
    }
  });

  function nearestNode(x, y) {
    const column = Math.floor(x / step);
    const row = Math.floor(y / step);
    const candidates = [];
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const c = column + dx;
        const r = row + dy;
        if (c < 0 || c >= gridColumns || r < 0 || r >= gridRows) continue;
        const index = r * gridColumns + c;
        const node = nodes[index];
        if (node.walkable) candidates.push({ index, distance: (x - node.x) ** 2 + (y - node.y) ** 2 });
      }
    }
    candidates.sort((a, b) => a.distance - b.distance);
    for (const { index } of candidates) {
      const node = nodes[index];
      if (clearRouteIn(world, size, x, y, node.x, node.y)) return index;
    }
    return -1;
  }
  return { nodes, nearestNode };
}

function distanceField(nodes, targets) {
  const distances = new Array(nodes.length).fill(-1);
  const queue = [...new Set(targets.filter(target => target >= 0))];
  for (const target of queue) distances[target] = 0;
  for (let head = 0; head < queue.length; head++) {
    const index = queue[head];
    for (const next of nodes[index].neighbors) {
      if (distances[next] !== -1) continue;
      distances[next] = distances[index] + 1;
      queue.push(next);
    }
  }
  return distances;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { overlaps, segmentHit, canStandIn, clearRouteIn, moveAlong, buildNavigation, distanceField };
}
