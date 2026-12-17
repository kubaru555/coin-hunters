const multiplayer = (() => {
  const ui = id => document.querySelector('#' + id);
  const panel = ui('multiplayer');
  const boardPanel = document.querySelector('.game-board');
  const toolbar = document.querySelector('.game-toolbar');
  const pause = ui('pause-game');
  const menu = ui('room-menu');
  const socket = presence.socket;
  const skinButtons = new Map([...document.querySelectorAll('.skin-option')].map(button => [button.dataset.skin, button]));
  const labels = {
    lobby: 'Poczekalnia', wave: 'Fala zombie', break: 'Przerwa między falami',
    exploring: 'Zwiedzanie', battle: 'Walka drużynowa', results: 'Wyniki',
  };
  const teamLabel = { red: 'Czerwoni', blue: 'Niebiescy' };
  const teamColor = { red: '#ff7279', blue: '#7fcaff' };
  const results = { won: 'Park uratowany!', lost: 'Zombie wygrały tę rundę.', red: 'Wygrywają czerwoni!',
    blue: 'Wygrywają niebiescy!', draw: 'Remis.' };
  const activeStage = stage => ['wave', 'break', 'exploring', 'battle'].includes(stage);
  let active = false, roomId, state, previous, receivedAt, rooms = [], menuOpen = false;
  let watchId, lastSent = -Infinity, lastRoster = '', lastShop = '', waiting = false, status = '';
  let camera = { x: 0, y: 0 };
  const own = () => state?.members.find(member => member.id === socket?.id);
  const canControl = () => active && activeStage(state?.stage) && own()?.status === 'alive' && !menuOpen && !document.hidden;
  const setText = (node, value) => { if (node.textContent !== value) node.textContent = value; };
  function element(tag, label) {
    const node = document.createElement(tag);
    node.textContent = label;
    return node;
  }
  function button(label, action) {
    const node = element('button', label);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  }

  function showMessage(message) {
    status = message;
    setText(ui('room-status'), message);
  }

  function request(event, extra = {}, success) {
    if (!socket?.connected || !presence.joined) {
      showMessage('Dołącz przez nick, aby korzystać z multiplayera.');
      return;
    }
    const connection = socket.id;
    socket.timeout(5000).emit(event, { roomId, ...extra }, (error, reply) => {
      if (!socket.connected || socket.id !== connection) return;
      if (error || !reply?.ok) {
        showMessage(reply?.error || 'Serwer nie odpowiedział. Spróbuj ponownie.');
        success?.(null);
        return;
      }
      showMessage('');
      success?.(reply);
    });
  }

  function clearRoom(message = '') {
    roomId = state = previous = watchId = undefined;
    waiting = menuOpen = false;
    lastRoster = lastShop = '';
    ui('room-chat-log').replaceChildren();
    ui('room-chat').open = false;
    releaseControls();
    pointer.aiming = false;
    showMessage(message);
    refresh();
  }

  function selectMode(enable) {
    if (active === enable) return;
    gameAudio.stopAll();
    if (enable) {
      pauseGame();
      active = true;
      showMessage('');
      refresh();
      if (presence.joined) request('rooms:list', {}, reply => {
        if (reply) { rooms = reply.rooms; renderList(); }
      });
      return;
    }
    function returnToSolo() {
      clearRoom();
      active = false;
      presence.setRoomSkin(undefined);
      refresh();
      lastHud = lastShop = '';
      updateInterface();
    }
    if (waiting) return;
    if (roomId && socket?.connected) request('room:leave', {}, reply => { if (reply) returnToSolo(); });
    else returnToSolo();
  }

  function renderList() {
    const list = ui('room-list');
    if (!active || roomId) return;
    if (!presence.joined || !rooms.length) {
      list.replaceChildren(element('li', presence.joined ? 'Brak gier. Utwórz pokój, aby zagrać.' : 'Najpierw dołącz przez nick.'));
      return;
    }
    list.replaceChildren(...rooms.map(room => {
      const row = element('li', '');
      const summary = element('span', room.name + ' · ' + multiplayerModes[room.mode] + ' · '
        + room.count + '/' + roomCapacity + ' · ' + labels[room.stage]);
      const join = button('Dołącz', () => enter('room:join', { id: room.id }));
      join.setAttribute('aria-label', 'Dołącz do pokoju ' + room.name);
      join.disabled = waiting || room.count >= roomCapacity;
      row.append(summary, join);
      return row;
    }));
  }

  function enter(event, options) {
    if (roomId || waiting || !presence.joined) return;
    waiting = true;
    request(event, options, reply => {
      waiting = false;
      if (reply) {
        roomId = reply.id;
        gameAudio.unlock();
      }
      refresh();
    });
    refresh();
  }

  function refresh() {
    ui('solo-mode').setAttribute('aria-pressed', String(!active));
    ui('multi-mode').setAttribute('aria-pressed', String(active));
    panel.hidden = !active;
    const playing = activeStage(state?.stage);
    boardPanel.hidden = toolbar.hidden = active && !playing;
    if (!active) {
      menu.hidden = true;
      ui('game-status').hidden = false;
      nextWaveButton.hidden = false;
      setText(ui('shop-help'), 'Kup mocniejszą wyrzutnię albo ruszaj dalej z obecną. Możesz wyjść i zebrać pozostałe monety.');
      pause.textContent = 'Pauza';
      return;
    }
    ui('game-status').hidden = true;
    boardPanel.setAttribute('data-selecting', 'false');
    ui('game-overlay').hidden = true;
    menu.hidden = !playing || !menuOpen;
    pause.disabled = !playing;
    pause.textContent = 'Menu';
    ui('room-browser').hidden = Boolean(roomId);
    ui('room-panel').hidden = !state;
    ui('room-create').querySelector('button').disabled = !presence.joined || waiting;
    if (!state) {
      shop.hidden = true;
      renderList();
      return;
    }

    const player = own();
    if (!player) return;
    const lobby = state.stage === 'lobby';
    const host = state.host === player.id;
    const observing = playing && player.status !== 'alive' && player.status !== 'down';
    const nextWave = state.stage === 'break';
    const ready = ui('room-ready');
    setText(ui('room-title'), state.name + ' · ' + multiplayerModes[state.mode]);
    ui('room-settings').hidden = !lobby || !host;
    if (lobby && host && ui('room-setting').value !== state.mode) ui('room-setting').value = state.mode;
    ui('room-character').hidden = !lobby;
    ui('room-skin').disabled = player.ready;
    if (lobby && ui('room-skin').value !== presence.roomSkin) ui('room-skin').value = presence.roomSkin;
    ui('room-camera').hidden = !observing;
    ui('room-rematch').hidden = state.stage !== 'results';
    ready.hidden = !lobby && !nextWave;
    ready.disabled = (nextWave && player.world !== 'earth') || presence.skinPending;
    setText(ready, player.ready ? 'Cofnij gotowość' : nextWave ? 'Gotowy na kolejną falę' : 'Gotowy');
    let phase = labels[state.stage];
    if (state.stage === 'results') phase = results[state.result];
    if (lobby) phase = state.mode === 'teams' && state.members.length < 2
      ? 'Do walki potrzeba przynajmniej dwóch graczy.' : 'Gra zacznie się, gdy wszyscy będą gotowi.';
    if (nextWave) phase = 'Wróćcie na ziemię i zgłoście gotowość do następnej fali.';
    if (player.status === 'down') phase = 'Czekasz na ratunek · ' + Math.ceil(player.downMs / 1000)
      + ' s' + (player.rescue ? ' · ' + Math.round(player.rescue * 100) + '%' : '');
    if (observing) phase = state.mode === 'teams'
      ? 'Obserwujesz mecz. Zagrasz w rewanżu.' : 'Obserwujesz. Zagrasz od następnej fali.';
    setText(ui('room-phase'), phase);

    const roster = state.members.map(member => [member.id, member.ready, member.status, member.team, member.world]);
    const rosterKey = JSON.stringify([state.host, state.stage, roster]);
    if (rosterKey !== lastRoster) {
      lastRoster = rosterKey;
      ui('room-members').replaceChildren(...state.members.map(member => {
        const tags = [member.id === player.id ? 'Ty' : '', member.id === state.host ? 'gospodarz' : '',
          teamLabel[member.team], member.status === 'down' ? 'do uratowania' : '',
          playing && ['waiting', 'spectating'].includes(member.status) ? 'obserwuje' : '',
          playing && member.world === 'sky' ? 'niebo' : '', member.ready ? 'gotowy' : ''].filter(Boolean);
        const row = element('li', '');
        row.append(element('span', member.nick + (tags.length ? ' · ' + tags.join(' · ') : '')));
        if (lobby && host && member.id !== player.id) {
          const remove = button('Usuń', () => request('room:kick', { memberId: member.id }));
          remove.setAttribute('aria-label', 'Usuń gracza ' + member.nick);
          row.append(remove);
        }
        return row;
      }));
    }

    const clock = Math.ceil(state.remaining / 1000);
    const matchInfo = state.mode === 'coop' ? 'Fala ' + state.wave + '/5 · Zombie: ' + state.zombies.length
      : state.mode === 'teams' ? Math.floor(clock / 60) + ':' + String(clock % 60).padStart(2, '0')
      : player.world === 'sky' ? 'Niebo' : 'Ziemia';
    setText(hud, matchInfo + ' | ' + '♥'.repeat(player.health) + '♡'.repeat(5 - player.health)
      + (state.mode === 'teams' ? '' : ' | Monety: ' + player.coins) + ' | ' + weapons[player.weapon].name);
    const showShop = canControl() && player.world === 'earth' && (nextWave || state.stage === 'exploring')
      && insideBuilding(cabin, player.x + playerSize / 2, player.y + playerSize / 2);
    shop.hidden = !showShop;
    setText(ui('shop-help'), 'Wydajesz własne monety. Każdy gracz kupuje broń dla siebie.');
    nextWaveButton.hidden = true;
    const shopKey = player.weapon + ':' + player.coins;
    if (showShop && lastShop !== shopKey) {
      lastShop = shopKey;
      shopItems.replaceChildren(...weapons.map((weapon, index) => {
        const item = element('div', '');
        item.className = 'shop-item';
        const label = element('p', weapon.name + ' · ' + weapon.price + ' monet');
        const buy = button(index === player.weapon ? 'W użyciu' : 'Kup i wyposaż', () => request('room:buy', { index }));
        buy.disabled = index <= player.weapon || player.coins < weapon.price;
        item.append(label, buy);
        return item;
      }));
    }
    if (!status && !presence.joined) showMessage('Łączenie z serwerem…');
  }

  function release() {
    if (socket?.connected && roomId && activeStage(state?.stage)) {
      socket.emit('room:input', { roomId, x: 0, y: 0, angle: null, fire: false, use: false });
    }
  }

  function showMenu(open) {
    if (!activeStage(state?.stage)) return;
    menuOpen = open;
    releaseControls();
    release();
    refresh();
    if (open) ui('room-resume').focus();
    else pause.blur();
  }

  function controls(time) {
    if (!canControl() || time - lastSent < 1000 / 30 - 2 || !socket?.connected) return;
    lastSent = time;
    const direction = new Set([...pressedKeys].map(key => directions[key]));
    const player = own();
    const angle = pointer.aiming ? Math.atan2(pointer.y + camera.y - player.y - playerSize / 2,
      pointer.x + camera.x - player.x - playerSize / 2) : null;
    socket.volatile.emit('room:input', { roomId,
      x: Number(direction.has('right')) - Number(direction.has('left')),
      y: Number(direction.has('down')) - Number(direction.has('up')),
      angle, fire: pointer.down, use: pressedKeys.has('e'),
    });
  }

  function drawMember(member) {
    const x = member.x + playerSize / 2, y = member.y + playerSize / 2;
    const color = teamColor[member.team] || (member.id === socket.id ? '#ffe593' : '#f7f0dd');
    context.save();
    context.translate(x, y);
    if (member.status === 'down') context.globalAlpha = 0.6;
    drawOval(context, 0, 0, 18, 18, color);
    context.save();
    context.rotate(member.angle - Math.PI / 2);
    const sprite = skinButtons.get(member.skin)?.querySelector('canvas');
    if (sprite) context.drawImage(sprite, -14, -14, 28, 28);
    context.fillStyle = weapons[member.weapon].color;
    context.fillRect(8, 2, 5, 16);
    context.restore();
    context.font = 'bold 12px system-ui';
    context.textAlign = 'center';
    context.strokeStyle = '#17222c';
    context.lineWidth = 3;
    const tag = member.nick + (member.status === 'down' ? ' · E: ratuj' : '');
    context.strokeText(tag, 0, -23);
    context.fillStyle = color;
    context.fillText(tag, 0, -23);
    if (member.status === 'down') {
      context.fillStyle = '#182b26';
      context.fillRect(-18, 20, 36, 4);
      context.fillStyle = '#ffe593';
      context.fillRect(-18, 20, 36 * member.rescue, 4);
    }
    context.restore();
  }

  function arena() {
    context.fillStyle = '#263d3d';
    context.fillRect(0, 0, 960, 512);
    context.fillStyle = '#944b5244';
    context.fillRect(0, 0, 144, 512);
    context.fillStyle = '#40759855';
    context.fillRect(816, 0, 144, 512);
    for (const obstacle of worlds.arena.obstacles) {
      context.fillStyle = '#102025';
      context.fillRect(obstacle.x, obstacle.y, obstacle.w, obstacle.h + 4);
      context.fillStyle = '#58716b';
      context.fillRect(obstacle.x, obstacle.y, obstacle.w, obstacle.h);
    }
  }

  function drawUseHint(player, world, id) {
    if (!canControl() || id === 'arena') return;
    const x = player.x + playerSize / 2, y = player.y + playerSize / 2;
    const targets = state.members.filter(member => member.world === id && member.status === 'down')
      .map(member => ({ x: member.x + 14, y: member.y + 14, text: 'Przytrzymaj E, żeby ratować', priority: 0 }));
    for (const chest of state.chests) {
      if (chest.world === id && !chest.opened) targets.push({ ...chest, text: 'E — otwórz skrzynię', priority: 1 });
    }
    if (state.stage !== 'wave') targets.push({ ...world.portal, text: 'E — przejdź przez portal', priority: 1 });
    const target = targets.map(item => ({ ...item, distance: Math.hypot(x - item.x, y - item.y) }))
      .filter(item => item.distance <= 48 && !worldObstacles(world, x, y, item.x, item.y)
        .some(wall => segmentHit(x, y, item.x, item.y, wall) !== Infinity))
      .sort((a, b) => a.priority - b.priority || a.distance - b.distance)[0];
    if (!target) return;
    const left = Math.max(4, Math.min(board.width - 204, target.x - camera.x - 100));
    const top = Math.max(4, target.y - camera.y - 56);
    context.fillStyle = '#14282eef';
    context.fillRect(left, top, 200, 24);
    context.fillStyle = '#fff0b5';
    context.font = 'bold 12px system-ui';
    context.textAlign = 'center';
    context.fillText(target.text, left + 100, top + 16);
  }

  function render(time, seconds) {
    if (!activeStage(state?.stage)) return;
    const fraction = previous ? Math.max(0, Math.min(1, (performance.now() - receivedAt)
      / Math.max(1, state.time - previous.time))) : 1;
    function interpolate(current, old = []) {
      const positions = new Map(old.map(entity => [entity.id, entity]));
      return current.map(entity => {
        const prior = positions.get(entity.id);
        if (!prior || prior.world !== entity.world || !Number.isFinite(prior.x) || !Number.isFinite(entity.x)) return entity;
        return { ...entity, x: prior.x + (entity.x - prior.x) * fraction, y: prior.y + (entity.y - prior.y) * fraction };
      });
    }
    const members = interpolate(state.members, previous?.members);
    const player = members.find(member => member.id === socket.id);
    const focus = player && ['alive', 'down'].includes(player.status) ? player
      : members.find(member => member.id === watchId && member.status === 'alive')
      || members.find(member => member.status === 'alive');
    const id = focus?.world || (state.mode === 'teams' ? 'arena' : 'earth');
    const world = worlds[id];
    const axis = (position, screen, size) => size < screen ? (size - screen) / 2
      : Math.round(Math.max(0, Math.min(position + playerSize / 2 - screen / 2, size - screen)));
    camera = { x: axis(focus?.x ?? 0, board.width, world.width), y: axis(focus?.y ?? 0, board.height, world.height) };
    controls(time);
    context.fillStyle = id === 'sky' ? '#8ccce5' : '#263d3d';
    context.fillRect(0, 0, board.width, board.height);
    context.save();
    context.translate(-camera.x, -camera.y);
    if (id === 'arena') arena();
    else {
      context.drawImage(maps[id], 0, 0);
      drawInteractions({ portal: world.portal, chests: state.chests.filter(chest => chest.world === id) },
        id, state.stage !== 'wave');
      if (id === 'earth') for (const coin of state.coins) drawCoin(coin);
    }
    const actors = members.filter(member => member.world === id && ['alive', 'down'].includes(member.status))
      .map(member => ({ y: member.y + playerSize, draw: () => drawMember(member) }));
    if (id === 'earth') for (const zombie of interpolate(state.zombies, previous?.zombies)) {
      actors.push({ y: zombie.y + zombie.size, draw: () => drawZombie(zombie) });
    }
    if (id !== 'arena') {
      updateWildlife(seconds, id);
      for (const animal of world.animals) actors.push({ y: animal.y + animal.size, draw: () => drawAnimal(animal) });
    }
    actors.sort((a, b) => a.y - b.y).forEach(actor => actor.draw());
    if (id !== 'sky') for (const bullet of interpolate(state.bullets, previous?.bullets)) drawBullet(bullet);
    if (id === 'earth' && focus) for (const building of buildings) {
      if (!insideBuilding(building, focus.x + 14, focus.y + 14)) drawBuilding(context, building, true);
    }
    context.restore();
    if (player) drawUseHint(player, world, id);
  }

  ui('solo-mode').addEventListener('click', () => selectMode(false));
  ui('multi-mode').addEventListener('click', () => selectMode(true));
  ui('room-create').addEventListener('submit', event => {
    event.preventDefault();
    enter('room:create', { name: ui('room-name').value, mode: ui('room-mode').value });
  });
  ui('room-leave').addEventListener('click', () => request('room:leave', {}, reply => {
    if (reply) {
      gameAudio.stopAll();
      clearRoom();
    }
  }));
  ui('room-ready').addEventListener('click', () => {
    gameAudio.unlock();
    request('room:ready', { ready: !own()?.ready });
  });
  ui('room-rematch').addEventListener('click', () => request('room:rematch'));
  ui('room-setting').addEventListener('change', event => {
    request('room:mode', { mode: event.target.value }, () => refresh());
  });
  ui('room-skin').addEventListener('change', event => {
    presence.setRoomSkin(event.target.value);
    refresh();
  });
  ui('room-camera').addEventListener('click', () => {
    const candidates = state.members.filter(member => member.status === 'alive');
    if (!candidates.length) return;
    const current = Math.max(0, candidates.findIndex(member => member.id === watchId));
    watchId = candidates[(current + 1) % candidates.length].id;
  });
  pause.addEventListener('click', () => { if (active) showMenu(!menuOpen); });
  ui('room-resume').addEventListener('click', () => showMenu(false));
  if (socket) {
    for (const [id, label] of Object.entries(multiplayerModes)) for (const select of ['room-mode', 'room-setting']) {
      const option = element('option', label);
      option.value = id;
      ui(select).append(option);
    }
    for (const [id, skinButton] of skinButtons) {
      const option = element('option', skinButton.textContent.trim());
      option.value = id;
      ui('room-skin').append(option);
    }
    for (const [message, label] of Object.entries(multiplayerMessages)) {
      ui('room-messages').append(button(label, () => request('room:chat', { message })));
    }
    socket.on('presence:list', () => { if (active) refresh(); });
    socket.on('rooms:list', list => { rooms = list; if (active) renderList(); });
    socket.on('room:state', snapshot => {
      if (!active || snapshot.id !== roomId) return;
      if (state?.stage !== snapshot.stage || own()?.world !== snapshot.members.find(member => member.id === socket.id)?.world) {
        releaseControls();
        pointer.aiming = false;
      }
      if (!activeStage(snapshot.stage)) menuOpen = false;
      previous = state;
      state = snapshot;
      receivedAt = performance.now();
      refresh();
    });
    socket.on('room:removed', ({ id, reason }) => { if (id === roomId) clearRoom(reason); });
    socket.on('room:sound', ({ id, name, variant }) => { if (id === roomId && !menuOpen) gameAudio.play(name, variant, true); });
    socket.on('room:chat', ({ id, nick, message }) => {
      if (id !== roomId) return;
      const log = ui('room-chat-log');
      log.append(element('li', nick + ' · ' + multiplayerMessages[message]));
      if (log.children.length > 12) log.firstElementChild.remove();
      ui('room-chat').open = true;
    });
    socket.on('disconnect', () => {
      rooms = [];
      if (active) {
        gameAudio.stopAll();
        clearRoom('Połączenie przerwane. Po ponownym połączeniu wybierz pokój z listy.');
      }
    });
  }

  updateInterface();
  return { get active() { return active; }, canControl, release, render,
    interact() { if (canControl() && state.mode !== 'teams') request('room:interact'); },
    skinSynced() { if (active) refresh(); },
  };
})();
