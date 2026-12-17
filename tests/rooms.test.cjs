const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
const { io } = require('socket.io-client');
const { createGameServer } = require('../server.cjs');

const request = (client, event, payload) => client.timeout(2000).emitWithAck(event, payload);
async function setup(t) {
  const server = createGameServer();
  server.httpServer.listen(0, '127.0.0.1');
  await once(server.httpServer, 'listening');
  const clients = [];
  t.after(async () => {
    clients.forEach(client => client.disconnect());
    await new Promise(resolve => server.io.close(resolve));
  });
  return async (joined = true) => {
    const client = io('http://127.0.0.1:' + server.httpServer.address().port, { forceNew: true });
    clients.push(client);
    client.on('room:state', state => { client.snapshot = state; });
    await once(client, 'connect');
    if (joined) assert.equal((await request(client, 'presence:join', { nick: 'gracz ' + clients.length, skin: 'wolf' })).ok, true);
    return client;
  };
}

async function until(predicate) {
  for (let i = 0; i < 100; i++) {
    if (predicate()) return;
    await delay(20);
  }
  assert.fail('Nie odebrano oczekiwanego stanu pokoju.');
}

test('public rooms isolate state and chat, validate membership and permissions, kick and transfer hosting', async t => {
  const connect = await setup(t);
  const a = await connect(), b = await connect(), c = await connect(), anonymous = await connect(false);
  assert.equal((await request(anonymous, 'rooms:list', {})).ok, false);
  assert.equal((await request(a, 'room:create', { name: 'A', mode: 'toString' })).ok, false);
  const { id } = await request(a, 'room:create', { name: 'A', mode: 'coop' });
  assert.equal((await request(b, 'room:join', { id })).ok, true);
  const { id: other } = await request(c, 'room:create', { name: 'B', mode: 'explore' });
  assert.equal(c.snapshot?.id, other);
  assert.equal((await request(c, 'room:ready', { roomId: id, ready: true })).ok, false);
  assert.equal((await request(b, 'room:mode', { roomId: id, mode: 'teams' })).ok, false);
  assert.equal((await request(b, 'room:kick', { roomId: id, memberId: a.id })).ok, false);
  assert.equal((await request(b, 'room:input', { roomId: id, x: 2, y: 0, fire: false, use: false })).ok, false);
  assert.equal((await request(b, 'room:buy', { roomId: id, index: '1' })).ok, false);
  assert.equal((await request(b, 'room:chat', { roomId: id, message: 'własny tekst' })).ok, false);
  const chat = once(b, 'room:chat');
  const otherChats = [];
  c.on('room:chat', item => otherChats.push(item));
  assert.equal((await request(a, 'room:chat', { roomId: id, message: 'help', nick: 'podszycie' })).ok, true);
  assert.equal((await chat)[0].nick, 'gracz 1');
  for (const message of ['ready', 'thanks']) assert.equal((await request(a, 'room:chat', { roomId: id, message })).ok, true);
  assert.equal((await request(a, 'room:chat', { roomId: id, message: 'shop' })).ok, false);
  assert.deepEqual(otherChats, []);
  const removed = once(b, 'room:removed');
  assert.equal((await request(a, 'room:kick', { roomId: id, memberId: b.id })).ok, true);
  assert.equal((await removed)[0].id, id);
  assert.equal((await request(b, 'room:join', { id })).ok, false);
  assert.equal((await request(c, 'room:leave', { roomId: other })).ok, true);
  assert.equal((await request(c, 'room:join', { id })).ok, true);
  a.disconnect();
  await until(() => c.snapshot?.host === c.id && c.snapshot.members.length === 1);
  const empty = once(b, 'rooms:list');
  c.disconnect();
  assert.deepEqual((await empty)[0], []);
  assert.deepEqual((await request(b, 'rooms:list', {})).rooms, []);
});

test('eight clients share one wave under continuous input and late joins wait after a disconnect', async t => {
  const connect = await setup(t);
  const clients = await Promise.all(Array.from({ length: 9 }, () => connect()));
  const [host, ...others] = clients;
  const { id } = await request(host, 'room:create', { mode: 'coop', name: 'Ośmioro' });
  for (const client of others.slice(0, 7)) assert.equal((await request(client, 'room:join', { id })).ok, true);
  assert.equal((await request(clients[8], 'room:join', { id })).ok, false);
  await Promise.all(clients.slice(0, 7).map(client => request(client, 'room:ready', { roomId: id, ready: true })));
  await until(() => host.snapshot?.members.filter(player => player.ready).length === 7);
  assert.equal(host.snapshot.stage, 'lobby');
  assert.equal((await request(clients[7], 'room:ready', { roomId: id, ready: true })).ok, true);
  await until(() => clients.slice(0, 8).every(client => client.snapshot?.stage === 'wave'));
  assert.equal(host.snapshot.zombies.length, 6);
  const start = host.snapshot.tick, ticks = new Set();
  host.on('room:state', state => ticks.add(state.tick));
  for (let frame = 0; frame < 60; frame++) {
    for (const client of clients.slice(0, 8)) client.volatile.emit('room:input', {
      roomId: id, x: 1, y: 0, angle: 0, fire: true, use: false, memberId: clients[8].id,
    });
    await delay(32);
  }
  assert.ok(host.snapshot.tick - start >= 40);
  assert.ok(ticks.size >= 18);
  assert.ok(host.snapshot.members.every(member => member.x > 150));
  clients[7].disconnect();
  await until(() => host.snapshot.members.length === 7);
  assert.equal((await request(clients[8], 'room:join', { id })).ok, true);
  await until(() => clients[8].snapshot?.members.some(member => member.id === clients[8].id && member.status === 'waiting'));
  assert.equal((await request(clients[8], 'room:ready', { roomId: id, ready: true })).ok, false);
});
