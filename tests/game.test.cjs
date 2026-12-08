// Bez pakietów: uruchom `node --test tests/game.test.cjs`.
// Prawdziwe skrypty gry, z atrapą DOM/Canvas i kontrolowanym zegarem.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');

function loadGame(joined = true) {
  const art = new Proxy({}, { get: (target, key) => target[key] ?? (() => {}) });
  art.createLinearGradient = art.createRadialGradient = () => ({ addColorStop() {} });
  function element() {
    return {
      textContent: '', hidden: false, disabled: false, children: [], listeners: {},
      width: 640, height: 384, clientWidth: 640, clientHeight: 384, clientLeft: 0,
      getContext: () => art, getBoundingClientRect: () => ({ left: 0, top: 0 }),
      setAttribute(key, value) { this[key] = value; },
      querySelector() { return element(); },
      addEventListener(name, callback) { this.listeners[name] = callback; },
      append(...children) { this.children.push(...children); },
      replaceChildren() { this.children = []; }, blur() {},
    };
  }
  const elements = new Map();
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const [, boardWidth, boardHeight] = html.match(/id="board" width="(\d+)" height="(\d+)"/);
  const skins = [...html.matchAll(/data-skin="([^"]+)"/g)]
    .map(([, skin]) => ({ ...element(), dataset: { skin } }));
  const document = {
    hidden: false, listeners: {},
    querySelector(selector) {
      if (selector.startsWith('.skin-option')) return skins[0];
      if (!elements.has(selector)) {
        const node = element();
        if (selector === '#board') Object.assign(node, {width: Number(boardWidth), height: Number(boardHeight), clientWidth: Number(boardWidth), clientHeight: Number(boardHeight)});
        elements.set(selector, node);
      }
      return elements.get(selector);
    },
    querySelectorAll: () => skins, createElement: element,
    addEventListener(name, callback) { this.listeners[name] = callback; },
  };
  const window = { listeners: {}, addEventListener(name, callback) { this.listeners[name] = callback; } };
  // Stałe ziarno daje odtwarzalne miejsca pojawiania się zombie.
  let seed = 2026;
  const math = Object.create(Math);
  math.random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 2 ** 32);
  const sandbox = vm.createContext({ document, window, Math: math,
    setTimeout, clearTimeout,
    Path2D: class { constructor() { return new Proxy({}, { get: () => () => {} }); } }, requestAnimationFrame() {} });
  for (const match of html.matchAll(/<script src="([^"]+)"/g)) {
    if (!match[1].startsWith('js/')) continue; // Klienta Socket.IO dostarcza backend.
    vm.runInContext(fs.readFileSync(path.join(root, match[1]), 'utf8'), sandbox, { filename: match[1] });
  }
  // Testy lokalnej symulacji używają potwierdzonej obecności; blokadę sprawdzamy osobno.
  if (joined) vm.runInContext('presence.joined = true; updateInterface()', sandbox);
  return {
    run: code => vm.runInContext(code, sandbox),
    value: code => JSON.parse(JSON.stringify(vm.runInContext(code, sandbox))),
    elements, skins, window, document,
  };
}

test('a new game requires presence; losing presence does not stop an ongoing run', () => {
  const app = loadGame(false);
  assert.equal(app.elements.get('#main-action').disabled, true);
  app.run('startWave()');
  assert.equal(app.value('game.stage'), 'ready');
  app.run('presence.joined = true; updateInterface(); startWave(); presence.joined = false; updateGame(0.05)');
  assert.equal(app.value('game.stage'), 'wave');
  assert.ok(app.value('game.elapsed') > 0);
  app.run('resetGame(); startWave()');
  assert.equal(app.value('game.stage'), 'ready');
});

test('typing in the nick input does not move the character or interact', () => {
  const app = loadGame();
  for (const key of ['w', 'a', 's', 'd', 'e', 'ArrowLeft']) {
    app.window.listeners.keydown({ key, target: { matches: () => true }, preventDefault() { assert.fail('typing was intercepted'); } });
  }
  assert.equal(app.value('pressedKeys.size'), 0);
});

test('sound effects follow successful game events once; cooldowns and rejected actions stay silent', () => {
  const app = loadGame(false);
  app.run(`const soundEvents = []; gameAudio.play = name => soundEvents.push(name);
    startWave(); buyWeapon(1); interact();`);
  assert.deepEqual(app.value('soundEvents'), []);
  app.run(`presence.joined = true; startWave(); pointer.down = true; updateCombat(0); updateCombat(0);
    pointer.down = false; bullets.length = 0;
    zombies.length = 0; zombies.push({x:player.x+40,y:player.y,size:28,health:2});
    bullets.push({x:player.x+54,y:player.y+14,angle:0,damage:1,life:1,weapon:0}); updateCombat(0);
    bullets.push({x:player.x+54,y:player.y+14,angle:0,damage:1,life:1,weapon:0}); updateCombat(0);
    coins[0].x = playerCenter().x; coins[0].y = playerCenter().y;
    pressedKeys.add('e'); updateLoot(0.25); updateLoot(0.25); pressedKeys.clear();`);
  assert.deepEqual(app.value('soundEvents'), ['waveStart', 'shot', 'hit', 'hit', 'coin']);
  app.run(`soundEvents.length = 0; completeWave(); player.x=780;player.y=90;game.coins=20;
    buyWeapon(1); buyWeapon(1);`);
  assert.deepEqual(app.value('soundEvents'), ['waveEnd', 'purchase']);
});

test('damage and final results do not duplicate cues; pause stops active sounds', () => {
  const app = loadGame();
  app.run(`const soundEvents = []; gameAudio.play = name => soundEvents.push(name);
    startWave(); soundEvents.length = 0; zombies.length = 0;
    zombies.push({x:player.x,y:player.y,size:28,health:999,maxHealth:999,speed:0,waypoint:null,flash:0});
    updateZombies(0); updateZombies(0);`);
  assert.deepEqual(app.value('soundEvents'), ['hurt']);
  app.run(`soundEvents.length = 0; game.health=1; game.invulnerable=0; updateZombies(0);`);
  assert.deepEqual(app.value('soundEvents'), ['lost']);
  app.run(`resetGame(); soundEvents.length = 0; game.wave=5; completeWave();`);
  assert.deepEqual(app.value('soundEvents'), ['won']);
  app.run(`let stops = 0; gameAudio.stopAll = () => stops++; pauseGame();`);
  assert.equal(app.value('stops'), 1);
});

test('chests sound once, empty and full differ, and portals sound on successful travel', () => {
  const app = loadGame();
  app.run(`const soundEvents = []; gameAudio.play = name => soundEvents.push(name);
    game.stage='break';
    for (const reward of [0, 3]) {
      const chest = worlds.sky.chests[0]; chest.opened=false; chest.reward=reward;
      activateWorld('sky'); player.x=chest.x-14;player.y=chest.y+10;
      interact(); interact();
    }`);
  assert.deepEqual(app.value('soundEvents'), ['empty', 'treasure']);
  app.run(`const portal = worlds.sky.portal; player.x=portal.x-14; player.y=portal.y-14; interact();`);
  assert.equal(app.value('soundEvents.at(-1)'), 'portal');
  assert.equal(app.value('game.world'), 'earth');
});

test('local scripts load in HTML order; all skins render, rotate and expose their mouth', () => {
  const app = loadGame();
  assert.equal(app.value('game.stage'), 'ready');
  for (const skin of app.skins) {
    skin.listeners.click();
    for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      app.run(`player.angle = ${angle}; narysujMape()`);
      const mouth = app.value('mouthPosition()');
      const center = app.value('playerCenter()');
      assert.ok(Math.hypot(mouth.x - center.x, mouth.y - center.y) <= 10);
    }
  }
});

test('every wave spawns its exact population in reachable, clear places away from the player', () => {
  const app = loadGame();
  for (let wave = 0; wave < 5; wave++) {
    app.run(`zombies.length = 0; spawnZombies(waveSettings[${wave}])`);
    assert.equal(app.value('zombies.length'), [6, 8, 10, 12, 14][wave]);
    assert.equal(app.value(`zombies.every(z => canStand(z.x,z.y) && z.health === ${wave + 3}
      && !isInsideCabin(z.x+14,z.y+14) && Math.hypot(z.x+14-playerCenter().x,z.y+14-playerCenter().y)>=200)`), true);
  }
});

test('zombies navigate around obstacles and through the cabin door without crossing walls', () => {
  const app = loadGame();
  for (const position of [[146, 370], [780, 90], [620, 600], [327, 347]]) {
    app.run(`resetGame(); player.x=${position[0]}; player.y=${position[1]}; spawnZombies(waveSettings[4]);
      game.stage='wave'; game.invulnerable=999;`);
    // Każdy przeciwnik ma dość czasu na dotarcie z dowolnej części mapy.
    app.run(`for(let step=0; step<4000; step++) {
      updateZombies(0.05);
      if (!zombies.every(z=>canStand(z.x,z.y))) throw new Error('Zombie w przeszkodzie');
    }`);
    const far = app.value('zombies.filter(z=>Math.hypot(z.x-player.x,z.y-player.y)>40).map(z=>({x:z.x,y:z.y}))');
    assert.equal(far.length, 0, `Nie dotarły do gracza ${position}: ${JSON.stringify(far)}`);
  }
});

test('swept projectiles stop at walls and the nearest zombie, dropping exactly one coin', () => {
  const app = loadGame();
  app.run(`game.stage='wave'; zombies.push(
    {x:200,y:370,size:28,health:1,maxHealth:1},
    {x:250,y:370,size:28,health:1,maxHealth:1});
    bullets.push({x:170,y:384,angle:0,damage:1,weapon:0,life:2}); updateCombat(0.3);`);
  assert.equal(app.value('zombies.length'), 1);
  assert.equal(app.value('zombies[0].x'), 250);
  assert.equal(app.value('coins.length'), 1);
  assert.equal(app.value('bullets.length'), 0);
  app.run(`zombies.length=0; coins.length=0;
    zombies.push({x:315,y:347,size:28,health:3,maxHealth:3});
    bullets.push({x:410,y:355,angle:Math.PI,damage:3,weapon:2,life:2}); updateCombat(0.3);`);
  assert.equal(app.value('zombies[0].health'), 3, 'Kamień x=355 musi zatrzymać pocisk');
  assert.equal(app.value('bullets.length'), 0);
  assert.equal(app.value('coins.length'), 0);
});

test('holding fire respects cooldown; stronger weapons deal their configured damage', () => {
  const app = loadGame();
  app.run(`let shotsFired=0; const originalPush=bullets.push.bind(bullets);
    bullets.push=(...shots)=>{shotsFired+=shots.length;return originalPush(...shots)};
    pointer.down=true; for(let i=0;i<60;i++) updateCombat(1/60)`);
  assert.equal(app.value('shotsFired'), 4);
  for (let weapon = 0; weapon < 3; weapon++) {
    app.run(`bullets.length=0; zombies.length=0; game.weapon=${weapon}; game.shotCooldown=0;
      player.angle=0; zombies.push({x:190,y:370,size:28,health:10,maxHealth:10});
      updateCombat(0.1);`);
    assert.equal(app.value('zombies[0].health'), 10 - (weapon + 1));
  }
});

test('E collects nearby coins once each, sequentially, and flight tracks the moving mouth after release', () => {
  const app = loadGame();
  app.run(`game.stage='break'; coins.push({x:180,y:384,flight:null},{x:185,y:384,flight:null},
    {x:500,y:384,flight:null}); updateLoot(0.05);`);
  assert.equal(app.value('game.coins'), 0);
  app.run(`pressedKeys.add('e'); updateLoot(0.05); pressedKeys.clear();
    player.x+=10; player.angle=1; updateLoot(0.05);`);
  assert.equal(app.value('coins.filter(c=>c.flight).length'), 1);
  app.run('for(let i=0;i<4;i++) updateLoot(0.05)');
  assert.equal(app.value('game.coins'), 1);
  assert.equal(app.value('floatingTexts.length'), 1);
  app.run(`pressedKeys.add('e'); for(let i=0;i<40;i++) updateLoot(0.05);`);
  assert.equal(app.value('game.coins'), 2);
  assert.equal(app.value('coins.length'), 1);
});

test('pickup flight finishes at victory, walls block pickup, and health never exceeds five', () => {
  const app = loadGame();
  app.run(`game.stage='break'; player.x=327; player.y=347;
    coins.push({x:388,y:360,flight:null}); pressedKeys.add('e'); updateLoot(0.05);`);
  assert.equal(app.value('coins[0].flight'), null);
  app.run(`coins.length=0; coins.push({x:338,y:360,flight:null}); updateLoot(0.05);
    game.stage='wave';game.wave=5;game.health=5;completeWave();
    for(let i=0;i<10;i++)updateGame(0.05);`);
  assert.equal(app.value('game.stage'), 'won');
  assert.equal(app.value('game.health'), 5);
  assert.equal(app.value('coins.length'), 0);
  assert.equal(app.value('game.coins'), 1);
});

test('contact removes one heart per second, death ends play, restart clears the previous run', () => {
  const app = loadGame();
  app.run(`startWave(); zombies.length=0; zombies.push({x:player.x,y:player.y,size:28,
    health:999,maxHealth:999,speed:0,waypoint:null,flash:0});
    updateGame(0.05); for(let i=0;i<10;i++) updateGame(0.05);`);
  assert.equal(app.value('game.health'), 4);
  app.run('for(let i=0;i<100;i++) updateGame(0.05)');
  assert.equal(app.value('game.stage'), 'lost');
  app.run(`game.weapon=2;game.owned.add(2); game.coins=12;
    coins.push({x:1,y:1}); floatingTexts.push({x:1,y:1,life:1});resetGame();startWave();`);
  assert.deepEqual(app.value('[game.health,game.coins,game.weapon,game.wave,coins.length,floatingTexts.length,bullets.length]'), [5, 0, 0, 1, 0, 0, 0]);
  assert.deepEqual(app.value('Array.from(game.owned)'), [0]);
});

test('blur and hidden document pause movement, attacks, damage, loot and timers; resume releases inputs', () => {
  const app = loadGame();
  app.run(`startWave(); pressedKeys.add('d'); pressedKeys.add('e'); pointer.down=true;`);
  app.window.listeners.blur();
  const snapshot = app.value('[player.x,player.y,game.health,game.elapsed,zombies,coins,bullets]');
  app.run('for(let i=0;i<50;i++) updateGame(0.05)');
  assert.deepEqual(app.value('[player.x,player.y,game.health,game.elapsed,zombies,coins,bullets]'), snapshot);
  assert.equal(app.value('pressedKeys.size'), 0);
  assert.equal(app.value('pointer.down'), false);
  app.elements.get('#main-action').listeners.click();
  assert.equal(app.value('game.paused'), false);
  app.document.hidden = true;
  app.document.listeners.visibilitychange();
  assert.equal(app.value('game.paused'), true);
});

test('five waves, collection and cabin purchases allow both upgrades before the finale', () => {
  const app = loadGame();
  app.run('startWave();');
  const log = [];
  for (let wave = 1; wave <= 5; wave++) {
    assert.equal(app.value('game.stage'), 'wave');
    assert.equal(app.value('zombies.length'), [6, 8, 10, 12, 14][wave - 1]);
    // Walka używa prawdziwych trafień i prawdziwych nagród, bez dopisywania pieniędzy.
    app.run(`for(const zombie of [...zombies]) {
      while(zombies.includes(zombie)) {
        bullets.push({x:zombie.x+14,y:zombie.y+14,angle:0,damage:weapons[game.weapon].damage,weapon:game.weapon,life:1});
        updateCombat(0);
      }
    }
    game.health=3; updateGame(0.01);`);
    assert.equal(app.value('game.health'), 4);
    if (wave === 5) break;
    assert.equal(app.value('game.stage'), 'break');
    app.run(`for(const coin of [...coins]) {
      player.x=coin.x-14; player.y=coin.y-14; pressedKeys.add('e');
      for(let tick=0;tick<12;tick++) updateLoot(0.05);
    } pressedKeys.clear();`);
    const before = app.value('game.coins');
    app.run('buyWeapon(1)');
    assert.equal(app.value('game.coins'), before, 'Brak zakupów poza chatką');
    app.run('player.x=780;player.y=90;updateInterface()');
    assert.equal(app.elements.get('#shop').hidden, false);
    if (wave === 1) {
      app.run('buyWeapon(2)');
      assert.equal(app.value('game.weapon'), 0, 'Nie stać na złotą wyrzutnię');
      app.run('buyWeapon(1);buyWeapon(1)');
      assert.equal(app.value('game.coins'), 0, 'Tylko jeden zakup za 6 monet');
      assert.equal(app.value('game.weapon'), 1);
    }
    if (wave === 3) {
      app.run('buyWeapon(2)');
      assert.equal(app.value('game.weapon'), 2);
      assert.equal(app.value('game.coins'), 4);
    }
    log.push(app.value('[game.wave,game.coins,game.weapon]'));
    app.elements.get('#next-wave').listeners.click();
  }
  assert.equal(app.value('game.stage'), 'won');
  assert.deepEqual(log, [[1, 0, 1], [2, 8, 1], [3, 4, 2], [4, 16, 2]]);
  app.elements.get('#main-action').listeners.click();
  assert.equal(app.value('game.stage'), 'ready');
  app.elements.get('#main-action').listeners.click();
  assert.equal(app.value('game.wave'), 1);
  assert.equal(app.value('game.coins'), 0);
});

test('threefold earth, all biomes, buildings and portal are reachable from the start', () => {
  const app=loadGame();
  assert.equal(app.value('worldWidth*worldHeight'),1280*768*3);
  app.run('updateNavigation(0,true)');
  assert.equal(app.value(`biomes.every(b=>navigation.nodes.some((n,i)=>n.x>b.x+30 && n.x<b.x+b.w-30 && n.y>b.y+30 && n.y<b.y+b.h-30 && navigation.distances[i]>=0))`),true);
  assert.equal(app.value(`buildings.every(b=>{const i=nearestNode(b.x+82,b.y+60);return i>=0 && navigation.distances[i]>=0})`),true);
  assert.equal(app.value('navigation.distances[nearestNode(650,200)]>=0'),true);
  assert.equal(app.value('canStand(146,370)'),true);
});

test('wildlife has the requested species counts, wanders within biomes and pauses', () => {
  const app=loadGame();
  assert.equal(app.value('worlds.earth.animals.length'),28);
  assert.equal(app.value('worlds.sky.animals.length'),3);
  assert.equal(app.value('biomes.every(b=>b.species.every((s,i)=>worlds.earth.animals.filter(a=>a.species===s).length===(i===2?1:3)))'),true);
  const before=app.value('worlds.earth.animals.map(a=>[a.x,a.y])');
  app.run(`for(let i=0;i<1200;i++) updateWildlife(.05)`);
  assert.notDeepEqual(app.value('worlds.earth.animals.map(a=>[a.x,a.y])'),before);
  assert.equal(app.value('worlds.earth.animals.every(a=>canStand(a.x,a.y,24) && biomeAt(a.x,a.y)===a.region)'),true);
  app.run('game.stage="wave";game.paused=true');
  const snapshot=app.value('worlds.earth.animals');app.run('updateGame(5)');
  assert.deepEqual(app.value('worlds.earth.animals'),snapshot);
});

test('chests assign exactly three empty houses, pay once, enforce range and walls, and reset', () => {
  const app=loadGame();
  assert.equal(app.value('worlds.earth.chests.filter(c=>c.reward===0).length'),3);
  assert.equal(app.value('worlds.earth.chests.every(c=>c.reward>=0 && c.reward<=3)'),true);
  app.run(`game.stage='break';const chest=worlds.earth.chests.find(c=>c.reward>0);
    player.x=chest.x-14;player.y=chest.y-14;const reward=chest.reward;interact();interact();`);
  assert.equal(app.value('game.coins===reward && chest.opened'),true);
  app.run(`resetGame();game.stage='break';const first=worlds.earth.chests[0];
    player.x=first.x-14;player.y=houses[0].y-28;interact();`);
  assert.equal(app.value('first.opened'),false,'Wall blocks access even within 48px');
  app.run('player.x=146;player.y=370;interact()');
  assert.equal(app.value('worlds.earth.chests.some(c=>c.opened)'),false);
  assert.equal(app.value('game.coins'),0);
});

test('portal freezes earth during waves, keeps purchases, limits sky and returns safely', () => {
  const app=loadGame();
  app.run(`startWave();game.coins=12;game.weapon=1;game.owned.add(1);
    bullets.push({x:200,y:384,angle:0,damage:1,weapon:0,life:2});
    coins.push({x:650,y:200,flight:{x:650,y:200,progress:.1}});
    floatingTexts.push({x:650,y:200,life:.8});player.x=636;player.y=186;`);
  const before=app.value('[zombies,bullets,coins,floatingTexts,worlds.earth.animals]');
  app.run(`interact();for(let i=0;i<50;i++) updateGame(.05);`);
  assert.equal(app.value('game.world'),'sky');
  assert.deepEqual(app.value('[zombies,bullets,coins,floatingTexts,worlds.earth.animals]'),before);
  assert.deepEqual(app.value('[game.coins,game.weapon,game.wave]'),[12,1,1]);
  assert.equal(app.value('canStand(0,0)'),false);
  assert.deepEqual(app.value('cameraPosition()'),{x:-160,y:-64});
  app.run('startWave()');assert.equal(app.value('game.wave'),1);
  app.run('player.x=456;player.y=166;interact();interact()');
  assert.equal(app.value('game.coins'),15);
  app.run('player.x=106;player.y=178;interact()');
  assert.equal(app.value('game.world'),'earth');
  assert.equal(app.value('canStand(player.x,player.y)'),true);
  app.run('updateGame(.05)');assert.notDeepEqual(app.value('bullets'),before[1]);
});

test('E press is edge triggered for portals; holding E does not bounce between worlds', () => {
  const app=loadGame();
  app.run("game.stage='break';player.x=636;player.y=186");
  const key={key:'e',repeat:false,preventDefault(){}};
  app.window.listeners.keydown(key);
  assert.equal(app.value('game.world'),'sky');
  app.window.listeners.keydown({...key,repeat:true});
  assert.equal(app.value('game.world'),'sky');
  app.window.listeners.keyup(key);app.window.listeners.keydown(key);
  assert.equal(app.value('game.world'),'earth');
});

test('character locks through play and pause, restart returns to selection; camera clamps', () => {
  const app=loadGame();app.skins[1].listeners.click();app.run('startWave()');
  app.skins[2].listeners.click();assert.equal(app.value('selectedButton.dataset.skin'),app.skins[1].dataset.skin);
  app.run('pauseGame()');app.skins[3].listeners.click();
  assert.equal(app.value('selectedButton.dataset.skin'),app.skins[1].dataset.skin);
  app.run("game.paused=false;finishGame('won')");app.elements.get('#main-action').listeners.click();
  assert.equal(app.value('game.stage'),'ready');app.skins[2].listeners.click();
  assert.equal(app.value('selectedButton.dataset.skin'),app.skins[2].dataset.skin);
  app.run('player.x=0;player.y=0');assert.deepEqual(app.value('cameraPosition()'),{x:0,y:0});
  app.run('player.x=1892;player.y=1508');assert.deepEqual(app.value('cameraPosition()'),{x:960,y:1024});
});


test('expanded board shows twice the area and scaled pointer coordinates match the camera', () => {
  const app = loadGame();
  assert.equal(app.value('board.width * board.height'), 2 * 640 * 384);
  const board = app.elements.get('#board');
  board.clientWidth = 480; board.clientHeight = 256; board.clientLeft = 2;
  board.getBoundingClientRect = () => ({left: 100, top: 50});
  board.listeners.pointermove({clientX: 342, clientY: 180});
  assert.deepEqual(app.value('[pointer.x, pointer.y]'), [480, 256]);
  board.listeners.pointerdown({button: 0, clientX: 582, clientY: 308, preventDefault() {}});
  assert.deepEqual(app.value('[pointer.x, pointer.y, pointer.down]'), [960, 512, true]);
  app.run('player.x=1000;player.y=800');
  assert.deepEqual(app.value('cameraPosition()'), {x: 534, y: 558});
});
