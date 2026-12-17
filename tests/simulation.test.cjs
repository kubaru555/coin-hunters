const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createMatch } = require('../simulation.cjs');
const { worlds } = require('../js/world.js');
const { canStandIn, clearRouteIn } = require('../js/geometry.js');

const controls = { x: 0, y: 0, fire: false, use: false };
function setup(mode = 'coop', count = 2) {
  let seed = 41;
  const match = createMatch(mode, () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32));
  const players = Array.from({ length: count }, (_, i) => match.add({ id: String(i), nick: 'Gracz ' + i, skin: 'wolf' }));
  players.forEach(player => match.ready(player, true));
  return { match, players };
}

function ticks(match, count, input) {
  for (let i = 0; i < count; i++) {
    input?.();
    match.advance();
  }
}

function knockDown(match, player) {
  const zombie = match.snapshot().zombies[0];
  Object.assign(player, { x: zombie.x, y: zombie.y, health: 1, invulnerable: 0 });
  match.advance();
  assert.equal(player.status, 'down');
}

function clearWave(match, player) {
  const earth = worlds.earth;
  player.invulnerable = Infinity;
  for (let tick = 0; match.stage === 'wave' && tick < 3000; tick++) {
    const zombie = match.snapshot().zombies[0];
    const angles = Array.from({ length: 16 }, (_, i) => i * Math.PI / 8);
    const target = angles.map(angle => ({
      x: zombie.x - 25 * Math.cos(angle), y: zombie.y - 25 * Math.sin(angle), angle,
    })).find(point => canStandIn(earth, point.x, point.y, 28)
      && clearRouteIn(earth, 4, point.x + 14, point.y + 14, zombie.x + 14, zombie.y + 14));
    assert.ok(target, 'Zombie has a clear point nearby');
    Object.assign(player, target);
    match.input(player, { ...controls, angle: target.angle, fire: true });
    match.advance();
  }
  assert.notEqual(match.stage, 'wave', 'Wave ends after all enemies die');
}

test('co-op keeps five original waves; late joins wait and the next wave requires everyone back and ready', () => {
  const { match, players: [a, b] } = setup();
  const late = match.add({ id: 'late', nick: 'Późny', skin: 'wolf' });
  assert.equal(late.status, 'waiting');
  assert.equal(match.ready(late, true), false);
  Object.assign(a, { x: 622, y: 186 });
  assert.equal(match.interact(a), false);
  for (const [index, count] of [6, 8, 10, 12, 14].entries()) {
    const current = match.snapshot();
    assert.equal(current.wave, index + 1);
    assert.equal(current.zombies.length, count);
    assert.ok(current.zombies.every(zombie => zombie.health === index + 3));
    clearWave(match, a);
    if (index === 4) break;
    assert.equal(late.status, 'alive');
    if (index === 0) {
      Object.assign(a, { x: 622, y: 186 });
      assert.equal(match.interact(a), true);
      assert.equal(a.world, 'sky');
      assert.equal(b.world, 'earth');
      assert.equal(match.ready(a, true), false);
      assert.equal(match.interact(a), true);
      assert.equal(a.world, 'earth');
    }
    match.ready(b, true);
    match.ready(late, true);
    assert.equal(match.stage, 'break');
    match.ready(a, true);
  }
  assert.equal(match.snapshot().result, 'won');
  assert.equal(match.rematch(), true);
  assert.equal(match.stage, 'lobby');
  assert.ok([...match.members.values()].every(player => !player.ready && player.coins === 0));
});

test('zombies can knock players down; rescue resets on release and on timeout; losing the last survivor ends the game', () => {
  const { match, players: [a, b] } = setup();
  knockDown(match, b);
  Object.assign(a, { x: b.x, y: b.y, invulnerable: Infinity });
  const rescue = () => match.input(a, { ...controls, use: true });
  ticks(match, 70, rescue);
  match.input(a, controls);
  match.advance();
  assert.equal(match.snapshot().members[1].rescue, 0);
  ticks(match, 89, rescue);
  assert.equal(b.status, 'down');
  ticks(match, 2, rescue);
  assert.equal(b.status, 'alive');
  assert.equal(b.health, 3);
  assert.ok(b.invulnerable >= match.snapshot().time + 1900);
  knockDown(match, b);
  ticks(match, 901);
  assert.equal(b.status, 'spectating');
  clearWave(match, a);
  assert.equal(b.health, 5);
  match.ready(a, true);
  match.ready(b, true);
  knockDown(match, b);
  match.remove(a.id);
  assert.equal(match.snapshot().result, 'lost');
});

test('co-op ignores friendly fire and each loose coin rewards one collector', () => {
  const { match, players: [a, b] } = setup();
  Object.assign(a, { x: 146, y: 370 });
  Object.assign(b, { x: 180, y: 370, invulnerable: 0 });
  ticks(match, 18, () => match.input(a, { ...controls, fire: true, angle: 0 }));
  assert.equal(b.health, 5);
  clearWave(match, a);
  const coin = match.snapshot().coins[0];
  Object.assign(a, { x: coin.x - 14, y: coin.y - 14 });
  Object.assign(b, { x: a.x, y: a.y });
  match.input(a, { ...controls, use: true });
  match.input(b, { ...controls, use: true });
  match.advance();
  assert.equal(a.coins + b.coins, 1);
  assert.equal(match.snapshot().coins.some(item => item.id === coin.id), false);
});

test('exploration accepts newcomers immediately and shares chests while purchases use personal money', () => {
  const { match, players: [a, b] } = setup('explore');
  assert.equal(match.add({ id: 'late' }).status, 'alive');
  for (const player of [a, b]) Object.assign(player, { x: 456, y: 166, world: 'sky' });
  assert.equal(match.interact(a), true);
  assert.equal(match.interact(b), false);
  assert.equal(a.coins, 3);
  assert.equal(b.coins, 0);
  a.coins = 6;
  assert.equal(match.buy(a, 1), false);
  Object.assign(a, { x: 780, y: 110, world: 'earth' });
  assert.equal(match.buy(a, 1), true);
  assert.equal(a.coins, 0);
  assert.equal(a.weapon, 1);
  assert.equal(b.weapon, 0);
  assert.equal(match.snapshot().zombies.length, 0);
});

test('teams are balanced, friendly fire is ignored, elimination wins and an undecided match draws after five minutes', () => {
  const { match, players } = setup('teams', 5);
  const red = players.filter(p => p.team === 'red');
  const blue = players.filter(p => p.team === 'blue');
  assert.equal(red.length, 3);
  assert.equal(blue.length, 2);
  assert.ok(players.every(p => p.health === 5 && p.weapon === 0));
  const [shooter, ally] = red;
  Object.assign(shooter, { x: 60, y: 40 });
  Object.assign(ally, { x: 110, y: 40 });
  blue.forEach((player, index) => Object.assign(player, { x: 160 + index * 45, y: 40 }));
  ticks(match, 119, () => match.input(shooter, { ...controls, fire: true, angle: 0 }));
  assert.equal(ally.health, 5);
  assert.ok(blue.every(player => player.status === 'spectating'));
  const result = match.snapshot();
  assert.equal(result.result, 'red');
  assert.deepEqual(result.eliminations.map(({ attacker, victim }) => [attacker.nick, victim.nick]),
    blue.map(player => [shooter.nick, player.nick]));
  const start = shooter.x;
  const eliminatedX = blue[0].x;
  ticks(match, 20, () => {
    match.input(shooter, { ...controls, x: 1, fire: true });
    match.input(blue[0], { ...controls, x: 1 });
  });
  assert.ok(shooter.x > start);
  assert.equal(blue[0].x, eliminatedX);
  assert.equal(match.snapshot().bullets.length, 0);
  assert.equal(match.snapshot().result, 'red');
  assert.deepEqual(match.snapshot().eliminations, result.eliminations);
  assert.equal(match.rematch(), true);
  assert.deepEqual(match.snapshot().eliminations, []);
  players.forEach(player => match.ready(player, true));
  ticks(match, 9000);
  assert.equal(match.snapshot().result, 'draw');
});

test('stale input stops movement and firing', () => {
  const { match, players: [player] } = setup('coop', 1);
  let shots = 0;
  player.notify = name => { if (name === 'shot') shots++; };
  match.input(player, { ...controls, x: -1, angle: Math.PI, fire: true });
  ticks(match, 30);
  const stopped = player.x;
  const fired = shots;
  assert.ok(stopped < 146);
  assert.ok(fired > 0);
  ticks(match, 30);
  assert.equal(player.x, stopped);
  assert.equal(shots, fired);
});
