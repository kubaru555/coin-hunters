const { worlds, houses, cabin, insideBuilding, worldObstacles } = require('./js/world.js');
const { overlaps, segmentHit, clearRouteIn, moveAlong, buildNavigation, distanceField } = require('./js/geometry.js');
const { playerSize, playerSpeed, weapons, waveSettings } = require('./js/rules.js');

const step = 1000 / 30;
const earth = worlds.earth;
const navigation = buildNavigation(earth, playerSize);
const box = entity => ({ x: entity.x, y: entity.y, w: entity.size, h: entity.size });
const center = entity => ({ x: entity.x + entity.size / 2, y: entity.y + entity.size / 2 });
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const alive = member => member.status === 'alive';
const neutral = { x: 0, y: 0, fire: false, use: false };

function shuffle(items, random) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function visible(world, a, b) {
  return !worldObstacles(world, a.x, a.y, b.x, b.y)
    .some(wall => segmentHit(a.x, a.y, b.x, b.y, wall) !== Infinity);
}

function spawn(member, world = 'earth', point = { x: 146, y: 370 }) {
  Object.assign(member, point, { world, status: 'alive', ready: false, health: 5, angle: Math.PI / 2,
    invulnerable: 0, revive: null, downUntil: 0, nextShot: 0, nextPickup: 0, input: neutral, inputUntil: 0 });
}

function memberFor(profile) {
  return { ...profile, size: playerSize, status: 'waiting', ready: false, team: null, coins: 0, weapon: 0, health: 0 };
}

function createMatch(mode = 'coop', random = Math.random) {
  const members = new Map();
  let stage = 'lobby', wave = 0, result = null, now = 0, deadline = 0, tick = 0, nextId = 0;
  let zombies = [], bullets = [], coins = [], chests = [], eliminations = [], distances = [], nextRoute = 0;
  let routes = [];
  const active = () => [...members.values()].filter(alive);
  const event = (member, name, variant) => member.notify?.(name, variant);

  function add(profile) {
    const member = memberFor(profile);
    members.set(member.id, member);
    if (stage === 'exploring' || stage === 'break') spawn(member);
    if (stage === 'lobby') resetReady();
    return member;
  }

  function remove(id) {
    members.delete(id);
    bullets = bullets.filter(bullet => bullet.owner !== id);
    if (stage === 'lobby') resetReady();
    checkOutcome();
    tryStart();
  }

  function resetReady() {
    for (const member of members.values()) member.ready = false;
  }

  function setMode(value) {
    if (stage !== 'lobby') return false;
    mode = value;
    resetReady();
    return true;
  }

  function ready(member, value) {
    if (stage !== 'lobby' && (stage !== 'break' || !alive(member) || member.world !== 'earth')) return false;
    member.ready = value;
    tryStart();
    return true;
  }

  function tryStart() {
    const roster = [...members.values()];
    if (roster.length < (mode === 'teams' ? 2 : 1) || !roster.every(member => member.ready)) return;
    if (stage === 'break') {
      if (roster.every(member => member.world === 'earth')) startWave();
      return;
    }
    if (stage !== 'lobby') return;
    if (mode === 'teams') {
      shuffle(roster, random).forEach((member, index) => {
        const red = index % 2 === 0;
        spawn(member, 'arena', { x: red ? 76 : 856, y: 82 + 106 * Math.floor(index / 2) });
        member.team = red ? 'red' : 'blue';
        member.angle = red ? 0 : Math.PI;
      });
      deadline = now + 300000;
      stage = 'battle';
      return;
    }

    roster.forEach(member => spawn(member));
    const rewards = shuffle([0, 0, 0, ...Array.from({ length: 3 }, () => 1 + Math.floor(random() * 3))], random);
    chests = houses.map((house, index) => ({
      x: house.x + 82, y: house.y + 45, reward: rewards[index], world: 'earth', opened: false,
    }));
    chests.push({ x: 470, y: 180, reward: 3, world: 'sky', opened: false });
    if (mode === 'explore') stage = 'exploring';
    else startWave();
  }

  function refreshRoutes(players) {
    const targets = players.map(member => {
      const point = center(member);
      return navigation.nearestNode(point.x, point.y);
    });
    if (targets.length !== routes.length || targets.some((target, i) => target !== routes[i])) {
      routes = targets;
      distances = distanceField(navigation.nodes, targets);
    }
    nextRoute = now + 250;
  }

  function startWave() {
    const players = active();
    const settings = waveSettings[wave++];
    stage = 'wave';
    resetReady();
    bullets = [];
    refreshRoutes(players);
    const centers = players.map(center);
    const candidates = navigation.nodes.filter((node, index) => distances[index] >= 0
      && !insideBuilding(cabin, node.x, node.y) && centers.every(point => distance(node, point) >= 200));
    for (const node of shuffle(candidates, random)) {
      if (zombies.length === settings.count) break;
      if (zombies.some(zombie => distance(center(zombie), node) < 32)) continue;
      zombies.push({ id: ++nextId, x: node.x - 14, y: node.y - 14, size: playerSize, flash: 0,
        health: settings.health, maxHealth: settings.health, speed: settings.speed });
    }
    for (const member of players) event(member, 'waveStart');
  }

  function finish(outcome) {
    stage = 'results';
    result = outcome;
    bullets = [];
    for (const member of members.values()) {
      if (member.status === 'down') {
        member.status = 'spectating';
        member.revive = null;
      }
      event(member, outcome === 'lost' ? 'lost' : outcome === 'won' ? 'won' : (member.team === outcome ? 'won' : 'lost'));
    }
  }

  function checkOutcome() {
    const players = active();
    if (stage === 'wave' && !players.length) finish('lost');
    if (stage !== 'battle') return;
    const teams = new Set(players.map(member => member.team));
    if (teams.size < 2) finish(teams.values().next().value || 'draw');
    else if (now >= deadline) finish('draw');
  }

  function completeWave() {
    if (wave === waveSettings.length) return finish('won');
    stage = 'break';
    bullets = [];
    resetReady();
    for (const member of members.values()) {
      if (alive(member)) member.health = Math.min(5, member.health + 1);
      else spawn(member);
      event(member, 'waveEnd');
    }
  }

  function rematch() {
    if (stage !== 'results') return false;
    stage = 'lobby';
    wave = 0;
    result = null;
    zombies = []; bullets = []; coins = []; chests = []; eliminations = [];
    for (const member of members.values()) {
      Object.assign(member, { status: 'waiting', ready: false, coins: 0, weapon: 0, health: 0, team: null, world: null });
    }
    return true;
  }

  function input(member, value) {
    if (!alive(member) || stage === 'lobby') return;
    member.input = value;
    member.inputUntil = now + 500;
  }

  function useLooseLoot(member, point, world) {
    if (member.world !== 'earth' || now < member.nextPickup) return;
    const coin = coins.filter(coin => distance(point, coin) <= 48 && visible(world, point, coin))
      .sort((a, b) => distance(point, a) - distance(point, b))[0];
    if (!coin) return;
    coins.splice(coins.indexOf(coin), 1);
    member.coins++;
    member.nextPickup = now + 150;
    event(member, 'coin');
  }

  function interact(member) {
    if (!alive(member) || !['wave', 'break', 'exploring'].includes(stage)) return false;
    const point = center(member), world = worlds[member.world];
    if (stage === 'wave' && [...members.values()].some(other => other.status === 'down'
      && distance(point, center(other)) <= 48 && visible(world, point, center(other)))) return true;
    const candidates = chests.filter(chest => chest.world === member.world && !chest.opened);
    if (stage !== 'wave') candidates.push(world.portal);
    const target = candidates.filter(item => distance(point, item) <= 48 && visible(world, point, item))
      .sort((a, b) => distance(point, a) - distance(point, b))[0];
    if (!target) return false;
    if (target === world.portal) {
      member.world = member.world === 'earth' ? 'sky' : 'earth';
      Object.assign(member, worlds[member.world].spawn, { input: neutral, ready: false });
      event(member, 'portal');
    } else {
      target.opened = true;
      member.coins += target.reward;
      event(member, target.reward ? 'treasure' : 'empty');
    }
    return true;
  }

  function buy(member, index) {
    if (!alive(member) || member.world !== 'earth' || !['break', 'exploring'].includes(stage)
      || !insideBuilding(cabin, center(member).x, center(member).y) || !weapons[index]
      || index <= member.weapon || member.coins < weapons[index].price) return false;
    member.coins -= weapons[index].price;
    member.weapon = index;
    event(member, 'purchase');
    return true;
  }

  function damage(member, amount, cooldown) {
    if (!alive(member) || now < member.invulnerable) return;
    member.health = Math.max(0, member.health - amount);
    member.invulnerable = now + cooldown;
    event(member, 'hurt');
    if (member.health) return;
    member.input = neutral;
    member.status = mode === 'coop' ? 'down' : 'spectating';
    member.downUntil = now + 30000;
  }

  function move(entity, dx, dy) {
    const world = worlds[entity.world || 'earth'];
    entity.x = moveAlong(world, 'x', dx, entity);
    entity.y = moveAlong(world, 'y', dy, entity);
  }

  function updatePlayers(players) {
    for (const member of players) {
      if (now >= member.inputUntil) member.input = neutral;
      const controls = member.input;
      const scale = playerSpeed / 30 / Math.max(1, Math.hypot(controls.x, controls.y));
      move(member, controls.x * scale, controls.y * scale);
      if (controls.angle !== undefined) member.angle = controls.angle;
      if ((stage === 'wave' || stage === 'battle') && controls.fire && now >= member.nextShot) {
        const { x, y } = center(member);
        bullets.push({ id: ++nextId, owner: member.id, team: member.team, x, y, angle: member.angle,
          weapon: member.weapon, expires: now + 2500 });
        member.nextShot = now + 300 - 0.001;
        event(member, 'shot', member.weapon);
      }
    }
  }

  function updateRescues(players) {
    const helping = new Set();
    for (const member of members.values()) {
      if (member.status !== 'down') continue;
      if (now >= member.downUntil) {
        member.status = 'spectating';
        member.revive = null;
        continue;
      }
      const point = center(member);
      const helpers = players.filter(other => alive(other) && other.input.use
        && distance(center(other), point) <= 48 && visible(earth, center(other), point));
      const helper = helpers.find(other => other.id === member.revive?.by && !helping.has(other.id))
        || helpers.find(other => !helping.has(other.id));
      if (!helper) {
        member.revive = null;
        continue;
      }
      helping.add(helper.id);
      if (member.revive?.by !== helper.id) member.revive = { by: helper.id, start: now };
      if (now - member.revive.start >= 3000 - 0.001) {
        member.status = 'alive';
        member.health = 3;
        member.invulnerable = now + 2000;
        member.revive = null;
      }
    }
    return helping;
  }

  function updateZombies(players) {
    if (now >= nextRoute) refreshRoutes(players);
    const points = players.map(center);
    for (const zombie of zombies) {
      zombie.flash = Math.max(0, zombie.flash - 1 / 30);
      const point = center(zombie);
      let target = [...points].sort((a, b) => distance(point, a) - distance(point, b))
        .find(candidate => clearRouteIn(earth, playerSize, point.x, point.y, candidate.x, candidate.y));
      if (target) zombie.waypoint = null;
      else {
        target = zombie.waypoint;
        if (!target || distance(point, target) < 0.05) {
          const index = navigation.nearestNode(point.x, point.y);
          const node = navigation.nodes[index];
          if (node) {
            target = distance(point, node) >= 0.05 ? node : navigation.nodes[node.neighbors.find(next =>
              distances[next] >= 0 && distances[next] < distances[index])];
          }
          zombie.waypoint = target;
        }
      }
      if (target && distance(point, target) > 0.01) {
        const scale = Math.min(1, zombie.speed / 30 / distance(point, target));
        move(zombie, (target.x - point.x) * scale, (target.y - point.y) * scale);
      }
      for (const member of players) if (overlaps(box(member), box(zombie))) damage(member, 1, 1000);
    }
  }

  function updateBullets(players) {
    const world = stage === 'battle' ? worlds.arena : earth;
    bullets = bullets.filter(bullet => {
      const x = bullet.x + Math.cos(bullet.angle) * 14, y = bullet.y + Math.sin(bullet.angle) * 14;
      let first = Infinity, target;
      for (const wall of worldObstacles(world, bullet.x, bullet.y, x, y, 3)) {
        first = Math.min(first, segmentHit(bullet.x, bullet.y, x, y, wall, 3));
      }
      const targets = stage === 'battle' ? players.filter(member => alive(member) && member.team !== bullet.team) : zombies;
      for (const entity of targets) {
        const hit = segmentHit(bullet.x, bullet.y, x, y, box(entity), 3);
        if (hit < first) { first = hit; target = entity; }
      }
      if (target) {
        const shooter = members.get(bullet.owner);
        if (shooter) event(shooter, 'hit');
        const amount = weapons[bullet.weapon].damage;
        if (stage === 'battle') {
          damage(target, amount, 0);
          if (!alive(target)) {
            eliminations.push({
              attacker: { nick: shooter.nick, team: shooter.team },
              victim: { nick: target.nick, team: target.team },
            });
          }
        } else {
          target.health -= amount;
          target.flash = 0.12;
          if (target.health <= 0) {
            zombies.splice(zombies.indexOf(target), 1);
            coins.push({ id: ++nextId, ...center(target), flight: null });
          }
        }
      }
      if (first !== Infinity || now >= bullet.expires || x < 0 || y < 0 || x > world.width || y > world.height) return false;
      Object.assign(bullet, { x, y });
      return true;
    });
  }

  function advance() {
    now = ++tick * step;
    if (stage === 'lobby') return;
    const players = active();
    updatePlayers(players);
    if (stage === 'results') return;
    if (stage === 'wave' && players.length) updateZombies(players);
    const helping = stage === 'wave' ? updateRescues(players) : new Set();
    for (const member of players) {
      if (alive(member) && member.input.use && !helping.has(member.id) && stage !== 'battle') {
        useLooseLoot(member, center(member), worlds[member.world]);
      }
    }
    if (stage === 'wave' || stage === 'battle') updateBullets(players);
    checkOutcome();
    if (stage === 'wave' && !zombies.length) completeWave();
  }

  function snapshot() {
    return {
      mode, stage, wave, result, tick, time: now,
      remaining: stage === 'battle' ? Math.max(0, deadline - now) : 0,
      eliminations: eliminations.slice(),
      members: [...members.values()].map(({ id, nick, skin, status, ready, team, world, x, y, angle, health, coins, weapon, revive, downUntil }) =>
        ({ id, nick, skin, status, ready, team, world, x, y, angle, health, coins, weapon,
          rescue: revive ? Math.min(1, (now - revive.start) / 3000) : 0,
          downMs: status === 'down' ? Math.max(0, downUntil - now) : 0 })),
      zombies: zombies.map(({ id, x, y, size, health, maxHealth, flash }) => ({ id, x, y, size, health, maxHealth, flash })),
      bullets: bullets.map(({ id, x, y, angle, weapon }) => ({ id, x, y, angle, weapon })),
      coins, chests: chests.map(({ x, y, world, opened }) => ({ x, y, world, opened })),
    };
  }

  return { members, get stage() { return stage; }, get mode() { return mode; }, add, remove,
    ready, setMode, rematch, input, interact, buy, advance, snapshot };
}

module.exports = { createMatch, step };
