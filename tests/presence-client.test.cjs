const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function clientFixture(withBackend = true) {
  const nodes = new Map();
  function element() {
    return { textContent: '', value: '', disabled: false, children: [], listeners: {},
      addEventListener(name, fn) { this.listeners[name] = fn; },
      replaceChildren() { this.children = []; }, append(child) { this.children.push(child); } };
  }
  const handlers = {};
  const requests = [];
  const timers = new Map();
  let timerId = 0;
  const socket = {
    id: 'session-1', connected: false,
    on(name, fn) { handlers[name] = fn; },
    timeout() { return this; },
    emit(name, payload, callback) { requests.push({ name, payload, callback }); },
    connect() { this.connected = true; handlers.connect(); },
  };
  const game = { stage: 'ready' };
  const selectedButton = { dataset: { skin: 'wolf' } };
  const document = {
    querySelector(selector) { if (!nodes.has(selector)) nodes.set(selector, element()); return nodes.get(selector); },
    querySelectorAll: () => [{ dataset: { skin: 'wolf' }, textContent: 'Wilk' }, { dataset: { skin: 'penguin' }, textContent: 'Pingwin' }],
    createElement: element,
  };
  const context = vm.createContext({ document, game, selectedButton,
    window: withBackend ? { io: () => socket } : {},
    setTimeout(fn) { timers.set(++timerId, fn); return timerId; }, clearTimeout(id) { timers.delete(id); } });
  context.getSelected = () => selectedButton;
  context.onChange = joined => { document.querySelector('#main-action').disabled = game.stage === 'ready' && !joined; };
  context.io = withBackend ? () => socket : undefined;
  const source = fs.readFileSync(path.join(__dirname, '../src/presence.js'), 'utf8').replace('export function createPresence', 'function createPresence');
  vm.runInContext(source + '\nconst presence = createPresence(game, getSelected, onChange, io);', context);
  function submit(nick) {
    nodes.get('#presence-nick').value = nick;
    nodes.get('#presence-form').listeners.submit({ preventDefault() {} });
  }
  function reply(request, data) { request.callback(null, data); }
  function approveJoin(nick = 'Kuba') {
    reply(requests.at(-1), { ok: true, player: { id: socket.id, nick, skin: requests.at(-1).payload.skin } });
  }
  return { nodes, requests, handlers, socket, game, selectedButton, submit, reply, approveJoin, timers,
    state: vm.runInContext('presence', context) };
}

test('start unlocks only after acknowledgement; nick and remote names render as text', () => {
  const app = clientFixture();
  assert.equal(app.nodes.get('#main-action').disabled, true);
  assert.equal(app.state.joined, false);
  app.submit('Kuba');
  assert.equal(app.nodes.get('#main-action').disabled, true);
  app.reply(app.requests[0], { ok: false, error: 'Niepoprawny nick' });
  assert.equal(app.state.joined, false);
  assert.equal(app.nodes.get('#presence-status').textContent, 'Niepoprawny nick');
  app.submit('<img src=x onerror=alert(1)>');
  app.approveJoin('Kuba');
  assert.equal(app.state.joined, true);
  assert.equal(app.nodes.get('#main-action').disabled, false);
  app.handlers['presence:list']([{ id: app.socket.id, nick: 'Kuba', skin: 'wolf' }, { id: 'other', nick: '<b>Ola</b>', skin: 'penguin' }]);
  assert.equal(app.nodes.get('#presence-count').textContent, '2');
  assert.equal(app.nodes.get('#presence-list').children[0].textContent, 'Kuba (Ty) — Wilk');
  assert.equal(app.nodes.get('#presence-list').children[1].textContent, '<b>Ola</b> — Pingwin');
});

test('character updates converge to the latest choice, including changes while joining', () => {
  const app = clientFixture();
  app.submit('Kuba');
  app.selectedButton.dataset.skin = 'penguin';
  app.state.skinChanged();
  app.approveJoin();
  assert.equal(app.requests[1].name, 'presence:update');
  assert.equal(app.requests[1].payload.skin, 'penguin');
  app.selectedButton.dataset.skin = 'wolf';
  app.state.skinChanged();
  app.reply(app.requests[1], { ok: true, player: { skin: 'penguin' } });
  assert.equal(app.requests[2].payload.skin, 'wolf');
  app.reply(app.requests[2], { ok: false, error: 'Limit', retryAfterMs: 200 });
  assert.equal(app.timers.size, 1);
  [...app.timers.values()][0]();
  assert.equal(app.requests[3].payload.skin, 'wolf');
});

test('disconnect clears presence; reconnect joins with the approved nick and current character', () => {
  const app = clientFixture();
  app.submit('  Kuba  ');
  app.approveJoin();
  app.handlers['presence:list']([{ id: app.socket.id, nick: 'Kuba', skin: 'wolf' }]);
  app.game.stage = 'wave';
  app.socket.connected = false;
  app.handlers.disconnect();
  assert.equal(app.state.joined, false);
  assert.equal(app.nodes.get('#presence-count').textContent, '0');
  assert.equal(app.nodes.get('#presence-list').children.length, 0);
  assert.equal(app.game.stage, 'wave');
  app.selectedButton.dataset.skin = 'penguin';
  app.socket.id = 'session-2';
  app.socket.connect();
  assert.equal(app.requests[1].payload.nick, 'Kuba');
  assert.equal(app.requests[1].payload.skin, 'penguin');
  app.approveJoin();
  assert.equal(app.state.joined, true);
});

test('a lost update acknowledgement still resynchronizes when the player returns to the original skin', () => {
  const app = clientFixture();
  app.submit('Kuba');
  app.approveJoin();
  app.selectedButton.dataset.skin = 'penguin';
  app.state.skinChanged();
  app.requests[1].callback(new Error('timeout'));
  app.selectedButton.dataset.skin = 'wolf';
  app.state.skinChanged();
  assert.equal(app.requests[2].name, 'presence:update');
  assert.equal(app.requests[2].payload.skin, 'wolf');
});

test('missing backend keeps start disabled with an actionable message', () => {
  const app = clientFixture(false);
  assert.equal(app.nodes.get('#main-action').disabled, true);
  assert.equal(app.nodes.get('#presence-join').disabled, true);
  assert.match(app.nodes.get('#presence-status').textContent, /Brak backendu/);
});
