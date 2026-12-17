const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { io } = require('socket.io-client');
const { createGameServer } = require('../server.cjs');

async function setup(t) {
  const { httpServer, io: server } = createGameServer();
  httpServer.listen(0, '127.0.0.1');
  await once(httpServer, 'listening');
  const url = `http://127.0.0.1:${httpServer.address().port}`;
  const clients = [];
  t.after(async () => {
    for (const client of clients) client.disconnect();
    await new Promise(resolve => server.close(resolve));
  });
  async function connect() {
    const client = io(url, { autoConnect: false, forceNew: true });
    clients.push(client);
    const connected = once(client, 'connect');
    client.connect();
    await connected;
    return client;
  }
  return { url, connect };
}
const request = (client, event, data) => client.timeout(2000).emitWithAck(event, data);
function nextList(client) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { client.off('presence:list', receive); reject(new Error('Brak aktualizacji listy')); }, 2000);
    function receive(players) { clearTimeout(timer); resolve(players); }
    client.once('presence:list', receive);
  });
}

test('public files and matching Socket.IO client are served; private paths stay inaccessible', async t => {
  const { url } = await setup(t);
  assert.deepEqual(await (await fetch(`${url}/health`)).json(), { status: 'ok' });
  for (const file of ['/', '/index.html', '/css/style.css', '/js/presence.js', '/js/multiplayer.js', '/socket.io/socket.io.js']) {
    assert.equal((await fetch(url + file)).status, 200, file);
  }
  for (const file of ['/server.cjs', '/rooms.cjs', '/simulation.cjs', '/package.json', '/package-lock.json', '/render.yaml', '/README.md', '/tests/game.test.cjs', '/.git/config', '/.env', '/node_modules/express/package.json', '/js/../server.cjs']) {
    assert.equal((await fetch(url + file)).status, 404, file);
  }
});

test('two sessions with equal nicknames see joins, character changes, departures and reconnections', async t => {
  const { connect } = await setup(t);
  const a = await connect();
  let list = nextList(a);
  assert.equal((await request(a, 'presence:join', { nick: '  Kuba  ', skin: 'wolf' })).ok, true);
  assert.deepEqual(await list, [{ id: a.id, nick: 'Kuba', skin: 'wolf' }]);
  const b = await connect();
  list = nextList(a);
  const bList = nextList(b);
  assert.equal((await request(b, 'presence:join', { nick: 'Kuba', skin: 'penguin' })).ok, true);
  const both = await list;
  assert.deepEqual(await bList, both);
  assert.equal(both.length, 2);
  assert.notEqual(both[0].id, both[1].id);
  list = nextList(a);
  await request(b, 'presence:update', { skin: 'portos' });
  assert.equal((await list)[1].skin, 'portos');
  list = nextList(a);
  const oldId = b.id;
  b.disconnect();
  assert.equal((await list).length, 1);
  const connected = once(b, 'connect');
  b.connect();
  await connected;
  list = nextList(a);
  await request(b, 'presence:join', { nick: 'Kuba', skin: 'portos' });
  assert.equal((await list).length, 2);
  assert.notEqual(b.id, oldId);
  list = nextList(a);
  await request(b, 'presence:join', { nick: 'Kuba', skin: 'portos' });
  assert.equal((await list).length, 2, 'Ponowione dołączenie nie duplikuje sesji');
});

test('invalid input, unjoined updates and excessive requests cannot alter presence', async t => {
  const { connect } = await setup(t);
  const client = await connect();
  assert.equal((await request(client, 'presence:update', { skin: 'wolf' })).ok, false);
  for (const data of [null, [], { nick: 'Kuba', skin: 'unknown' }, { nick: ' ', skin: 'wolf' }, { nick: 'x'.repeat(25), skin: 'wolf' }, { nick: 'Ku\nba', skin: 'wolf' }, { nick: 12, skin: 'wolf' }]) {
    assert.equal((await request(client, 'presence:join', data)).ok, false);
  }
  const list = nextList(client);
  await request(client, 'presence:join', { nick: 'OK', skin: 'wolf' });
  assert.equal((await list).length, 1);
  await request(client, 'presence:update', { skin: 'bear' });
  const limited = await request(client, 'presence:update', { skin: 'penguin' });
  assert.equal(limited.ok, false);
  assert.ok(limited.retryAfterMs > 0);
});
