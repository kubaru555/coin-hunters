// Obecność jest niezależna od lokalnej symulacji gry.
const presence = (() => {
  const form = document.querySelector('#presence-form');
  const nickInput = document.querySelector('#presence-nick');
  const joinButton = document.querySelector('#presence-join');
  const status = document.querySelector('#presence-status');
  const list = document.querySelector('#presence-list');
  const count = document.querySelector('#presence-count');
  const names = Object.fromEntries([...document.querySelectorAll('.skin-option')]
    .map(button => [button.dataset.skin, button.textContent.trim()]));
  let roomSkin;
  const desiredSkin = () => roomSkin || selectedButton.dataset.skin;
  const state = { joined: false, skinChanged: () => syncSkin(),
    setRoomSkin(skin) { roomSkin = skin; syncSkin(); },
    get roomSkin() { return desiredSkin(); },
  };
  Object.defineProperties(state, {
    socket: { get: () => socket },
    skinPending: { get: () => updating || (state.joined && confirmedSkin !== desiredSkin()) },
  });
  let socket;
  let lastNick = '';
  let confirmedSkin = '';
  let joining = false;
  let updating = false;
  let retryTimer;

  function refresh(message) {
    status.textContent = message;
    joinButton.disabled = !socket?.connected || joining || state.joined;
    nickInput.readOnly = Boolean(lastNick) || joining;
    document.querySelector('#main-action').disabled = game.stage === 'ready' && !state.joined;
  }
  function request(event, payload, callback) {
    if (!socket?.connected) return;
    const connectionId = socket.id;
    socket.timeout(5000).emit(event, payload, (error, response) => {
      if (!socket.connected || socket.id !== connectionId) return;
      callback(error ? { ok: false, error: 'Serwer nie odpowiedział. Spróbuj ponownie.' } : response);
    });
  }
  function syncSkin() {
    clearTimeout(retryTimer);
    if (!state.joined || updating || confirmedSkin === desiredSkin()) return;
    updating = true;
    const skin = desiredSkin();
    request('presence:update', { skin }, response => {
      updating = false;
      if (!response?.ok) {
        // Po timeoutcie serwer mógł przyjąć zmianę mimo utraty potwierdzenia.
        confirmedSkin = '';
        refresh(response?.error || 'Nie udało się zaktualizować postaci.');
        retryTimer = setTimeout(syncSkin, response?.retryAfterMs || 1500);
        return;
      }
      confirmedSkin = response.player.skin;
      refresh(`Połączono jako ${lastNick}.`);
      syncSkin();
      if (typeof multiplayer !== 'undefined') multiplayer.skinSynced();
    });
  }
  function join(nick) {
    if (!socket?.connected || joining) return;
    joining = true;
    refresh('Dołączanie…');
    request('presence:join', { nick, skin: desiredSkin() }, response => {
      joining = false;
      if (!response?.ok) {
        refresh(response?.error || 'Nie udało się dołączyć.');
        if (lastNick) retryTimer = setTimeout(() => join(lastNick), response?.retryAfterMs || 1500);
        return;
      }
      lastNick = response.player.nick;
      nickInput.value = lastNick;
      confirmedSkin = response.player.skin;
      state.joined = true;
      refresh(`Połączono jako ${lastNick}.`);
      syncSkin();
    });
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!state.joined) join(nickInput.value);
  });
  if (typeof window.io !== 'function') {
    refresh('Brak backendu. Otwórz grę pod adresem serwera Node.js lub Render, aby dołączyć.');
    return state;
  }
  socket = window.io({ autoConnect: false });
  socket.on('connect', () => {
    refresh('Połączono z serwerem. Wpisz nick i kliknij „Dołącz”.');
    if (lastNick) join(lastNick);
  });
  function offline(message) {
    clearTimeout(retryTimer);
    state.joined = false;
    joining = updating = false;
    list.replaceChildren();
    count.textContent = '0';
    refresh(message);
  }
  socket.on('disconnect', () => offline('Utracono połączenie. Ponawiam łączenie…'));
  socket.on('connect_error', () => offline('Brak połączenia z backendem. Ponawiam łączenie… Serwer może się wybudzać.'));
  socket.on('presence:list', players => {
    if (!state.joined) return;
    list.replaceChildren();
    count.textContent = String(players.length);
    for (const player of players) {
      const item = document.createElement('li');
      item.textContent = `${player.nick}${player.id === socket.id ? ' (Ty)' : ''} — ${names[player.skin] || player.skin}`;
      list.append(item);
    }
  });
  socket.connect();
  return state;
})();
