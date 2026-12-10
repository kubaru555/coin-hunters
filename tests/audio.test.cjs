const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function audioFixture(options = {}) {
  const nodes = new Map();
  const contexts = [];
  const saved = new Map(options.saved ? [['coin-hunters-audio', JSON.stringify(options.saved)]] : []);
  const game = { paused: false };
  const document = { hidden: false, querySelector(selector) {
    if (!nodes.has(selector)) nodes.set(selector, { listeners: {}, setAttribute(name, value) { this[name] = value; },
      addEventListener(name, callback) { this.listeners[name] = callback; }, blur() {} });
    return nodes.get(selector);
  } };
  function parameter() {
    return { value: 0, events: [],
      setValueAtTime(value, time) { this.events.push({ value, time }); },
      linearRampToValueAtTime(value, time) { this.events.push({ value, time }); },
      exponentialRampToValueAtTime(value, time) { this.events.push({ value, time }); },
      setTargetAtTime(value, time) { this.events.push({ value, time }); },
      cancelScheduledValues(time) { this.events = this.events.filter(event => event.time < time); } };
  }
  class Context {
    constructor() {
      if (options.constructorFails) throw new Error('device unavailable');
      contexts.push(this);
      this.currentTime = 0;
      this.state = options.suspended ? 'suspended' : 'running';
      this.oscillators = [];
      this.gains = [];
      this.destination = {};
    }
    createGain() {
      const gain = { gain: parameter(), connect() {}, disconnect() { this.disconnected = true; } };
      this.gains.push(gain);
      return gain;
    }
    createOscillator() {
      const oscillator = { frequency: parameter(), connect() {}, disconnect() { this.disconnected = true; },
        start(time) { if (options.startFails) throw new Error('start failed'); this.startTime = time; },
        stop(time) { if (this.startTime === undefined) throw new Error('not started'); this.stopTime = time; } };
      this.oscillators.push(oscillator);
      return oscillator;
    }
    resume() {
      if (options.resumeFails) return Promise.reject(new Error('blocked'));
      if (options.deferResume) return new Promise(resolve => { this.finishResume = () => { this.state = 'running'; resolve(); }; });
      this.state = 'running';
      return Promise.resolve();
    }
    advance(seconds) {
      this.currentTime += seconds;
      for (const oscillator of this.oscillators) if (!oscillator.ended && oscillator.stopTime <= this.currentTime) {
        oscillator.ended = true;
        oscillator.onended?.();
      }
    }
  }
  const window = {
    localStorage: {
      getItem(key) { if (options.storageFails) throw new Error('storage blocked'); return saved.get(key) || null; },
      setItem(key, value) { if (options.storageFails) throw new Error('storage blocked'); saved.set(key, value); },
    },
  };
  if (!options.unsupported) window.AudioContext = Context;
  const sandbox = vm.createContext({ window, document, game });
  const source = readFileSync(path.join(__dirname, '../src/audio.js'), 'utf8').replace('export function createAudio', 'function createAudio');
  vm.runInContext(source + '\nconst gameAudio = createAudio(game);', sandbox);
  return { audio: vm.runInContext('gameAudio', sandbox), nodes, contexts, game, document, saved };
}

test('audio is lazy, defaults to 25%, and plays short distinct effects including all three weapons', async () => {
  const app = audioFixture();
  assert.equal(app.contexts.length, 0);
  assert.equal(app.audio.play('shot'), false);
  assert.equal(app.nodes.get('#sound-volume').value, '25');
  await app.audio.unlock();
  const ctx = app.contexts[0];
  assert.equal(ctx.gains[0].gain.value, 0.25);
  const frequencies = [];
  for (let weapon = 0; weapon < 3; weapon++) {
    assert.equal(app.audio.play('shot', weapon), true);
    frequencies.push(ctx.oscillators.at(-1).frequency.events[0].value);
    ctx.advance(1);
  }
  assert.equal(new Set(frequencies).size, 3);
  for (const name of ['hit', 'hurt', 'coin', 'treasure', 'empty', 'portal', 'purchase', 'waveStart', 'waveEnd', 'won', 'lost']) {
    assert.equal(app.audio.play(name), true, name);
    const oscillator = ctx.oscillators.at(-1);
    assert.ok(oscillator.stopTime - oscillator.startTime < 1, name);
    ctx.advance(1);
    assert.equal(oscillator.disconnected, true, 'Zakończony efekt zwalnia węzły');
  }
});

test('volume and mute persist and stop active effects without a backlog', async () => {
  const app = audioFixture();
  await app.audio.unlock();
  const ctx = app.contexts[0];
  app.audio.play('portal');
  app.audio.setMuted(true);
  assert.ok(ctx.oscillators[0].stopTime <= 0.006);
  assert.equal(app.audio.play('coin'), false);
  app.audio.setVolume(45);
  const preferences = JSON.parse(app.saved.get('coin-hunters-audio'));
  assert.deepEqual(preferences, { volume: 45, muted: true });
  const restored = audioFixture({ saved: preferences });
  assert.equal(restored.nodes.get('#sound-volume').value, '45');
  assert.equal(restored.nodes.get('#sound-toggle')['aria-pressed'], 'false');
  app.audio.setMuted(false);
  ctx.advance(1);
  assert.equal(ctx.oscillators.length, 1, 'Włączenie dźwięku nie odtwarza zaległych efektów');
  app.audio.setVolume(0);
  assert.equal(app.audio.play('coin'), false);
  app.audio.setVolume(200);
  assert.equal(app.nodes.get('#sound-volume').value, '100');
});

test('eight voices and a 60 ms hit cooldown limit sound density; final signals take priority', async () => {
  const app = audioFixture();
  await app.audio.unlock();
  const ctx = app.contexts[0];
  assert.equal(app.audio.play('hit'), true);
  assert.equal(app.audio.play('hit'), false);
  ctx.advance(0.061);
  assert.equal(app.audio.play('hit'), true);
  ctx.advance(1);
  for (let i = 0; i < 8; i++) assert.equal(app.audio.play('portal'), true);
  assert.equal(app.audio.play('coin'), false);
  assert.equal(app.audio.play('won'), true);
  const final = ctx.oscillators.at(-1);
  const old = ctx.oscillators.slice(-9, -1);
  assert.ok(old.every(voice => voice.stopTime < final.startTime), 'Zakończenie czeka na wygaszenie poprzednich głosów');
  assert.equal(app.audio.play('coin'), false);
  ctx.advance(1);
  assert.equal(app.audio.play('coin'), true);
});

test('pause and hidden tabs stay silent; stopAll cancels pending first sounds', async () => {
  const app = audioFixture({ suspended: true, deferResume: true });
  const unlock = app.audio.unlock();
  app.audio.play('waveStart');
  app.audio.stopAll();
  const ctx = app.contexts[0];
  ctx.finishResume();
  await unlock;
  assert.equal(ctx.oscillators.length, 0);
  app.game.paused = true;
  assert.equal(app.audio.play('shot'), false);
  app.game.paused = false;
  app.document.hidden = true;
  assert.equal(app.audio.play('coin'), false);
});

test('first gesture resumes suspended audio and plays the start cue once', async () => {
  const app = audioFixture({ suspended: true, deferResume: true });
  const unlock = app.audio.unlock();
  app.audio.play('waveStart');
  const ctx = app.contexts[0];
  assert.equal(ctx.oscillators.length, 0);
  ctx.finishResume();
  await unlock;
  assert.equal(ctx.oscillators.length, 1);
});

test('missing audio, device failures, rejected resume, and blocked storage never break the game', async () => {
  for (const options of [{ unsupported: true }, { constructorFails: true }, { suspended: true, resumeFails: true }, { startFails: true }]) {
    const app = audioFixture(options);
    await app.audio.unlock();
    assert.equal(app.audio.play('coin'), false);
    assert.equal(app.nodes.get('#sound-toggle').disabled, true);
    assert.equal(app.nodes.get('#sound-status').hidden, false);
  }
  const app = audioFixture({ storageFails: true });
  await app.audio.unlock();
  assert.doesNotThrow(() => { app.audio.setVolume(50); app.audio.setMuted(true); app.audio.setMuted(false); });
  assert.equal(app.audio.play('coin'), true);
});
