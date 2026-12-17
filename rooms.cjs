const { performance } = require('node:perf_hooks');
const { createMatch, step } = require('./simulation.cjs');
const { multiplayerModes, multiplayerMessages, roomCapacity } = require('./js/protocol.js');

const validMode = mode => typeof mode === 'string' && Object.hasOwn(multiplayerModes, mode);
const fail = error => ({ ok: false, error });
const channel = room => 'game:' + room.id;

function registerRooms(io) {
  const rooms = new Map();
  let nextId = 0;
  let previous = performance.now(), pending = 0;
  const list = () => [...rooms.values()].map(({ id, name, match }) => ({
    id, name, mode: match.mode, stage: match.stage, count: match.members.size,
  }));
  function listChanged() { io.to('presence').emit('rooms:list', list()); }
  function state(room, volatile = false) {
    const target = io.to(channel(room));
    (volatile ? target.volatile : target).emit('room:state', {
      id: room.id, name: room.name, host: room.host, ...room.match.snapshot(),
    });
  }

  const timer = setInterval(() => {
    const current = performance.now();
    pending = rooms.size ? Math.min(pending + current - previous, 250) : 0;
    previous = current;
    while (pending >= step) {
      pending -= step;
      for (const room of rooms.values()) {
        const before = room.match.stage;
        room.match.advance();
        if (before !== room.match.stage) {
          listChanged();
          state(room);
        } else if (['wave', 'break', 'exploring', 'battle'].includes(before) && ++room.frame % 2 === 0) {
          state(room, true);
        }
      }
    }
  }, 16);
  timer.unref();
  io.httpServer.once('close', () => clearInterval(timer));

  function leave(socket, reason) {
    const room = rooms.get(socket.data.roomId);
    if (!room) return;
    delete socket.data.roomId;
    socket.leave(channel(room));
    if (reason) socket.emit('room:removed', { id: room.id, reason });
    room.match.remove(socket.id);
    if (!room.match.members.size) rooms.delete(room.id);
    else {
      if (room.host === socket.id) room.host = room.match.members.keys().next().value;
      state(room);
    }
    listChanged();
  }

  function join(socket, profile, room) {
    if (room.match.members.size >= roomCapacity) return fail('Pokój jest pełny.');
    if (socket.data.blockedRooms?.has(room.id)) return fail('Gospodarz usunął Cię z tego pokoju.');
    socket.data.roomId = room.id;
    socket.join(channel(room));
    room.match.add({ ...profile, notify: (name, variant) => socket.volatile.emit('room:sound', { id: room.id, name, variant }) });
    return { ok: true, id: room.id };
  }

  function attach(socket, getProfile) {
    const limits = new Map();
    function allow(group, max, interval) {
      const now = performance.now();
      const bucket = limits.get(group) || { at: now, tokens: max };
      bucket.tokens = Math.min(max, bucket.tokens + (now - bucket.at) * max / interval);
      bucket.at = now;
      limits.set(group, bucket);
      if (bucket.tokens < 1) return false;
      bucket.tokens--;
      return true;
    }

    function handle(name, action, { group = 'rooms', max = 12, interval = 5000, needsRoom = true } = {}) {
      socket.on(name, (payload, callback) => {
        const reply = typeof callback === 'function' ? callback : () => {};
        if (!allow(group, max, interval)) return reply(fail('Za dużo akcji. Spróbuj za chwilę.'));
        const profile = getProfile();
        if (!profile) return reply(fail('Najpierw dołącz przez nick.'));
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return reply(fail('Nieprawidłowa akcja.'));
        const room = rooms.get(socket.data.roomId);
        if (needsRoom && (!room || payload.roomId !== room.id)) return reply(fail('Nie jesteś w tym pokoju.'));
        action(payload, reply, room, profile);
      });
    }

    function membership(reply, response, room) {
      reply(response);
      if (response.ok) { state(room); listChanged(); }
    }

    handle('rooms:list', (_data, reply) => reply({ ok: true, rooms: list() }), { needsRoom: false });
    handle('room:create', ({ name, mode }, reply, existing, profile) => {
      if (existing) return reply(fail('Najpierw opuść obecny pokój.'));
      name = typeof name === 'string' ? name.trim() : '';
      if (!name || [...name].length > 32 || /[\p{Cc}\p{Cf}]/u.test(name) || !validMode(mode)) {
        return reply(fail('Podaj nazwę pokoju (1–32 znaki) i wybierz tryb.'));
      }
      if (rooms.size >= 32) return reply(fail('Lista pokoi jest pełna.'));
      const room = { id: String(++nextId), name, host: socket.id, frame: 0, match: createMatch(mode) };
      rooms.set(room.id, room);
      membership(reply, join(socket, profile, room), room);
    }, { needsRoom: false });
    handle('room:join', ({ id }, reply, existing, profile) => {
      if (existing) return reply(fail('Najpierw opuść obecny pokój.'));
      const room = rooms.get(id);
      if (!room) return reply(fail('Tego pokoju już nie ma.'));
      membership(reply, join(socket, profile, room), room);
    }, { needsRoom: false });
    handle('room:leave', (_data, reply) => {
      leave(socket);
      reply({ ok: true });
    }, { group: 'leave', max: 4, interval: 1000 });
    handle('room:mode', ({ mode }, reply, room) => {
      if (socket.id !== room.host || !validMode(mode) || !room.match.setMode(mode)) {
        return reply(fail('Tylko gospodarz może zmienić tryb w poczekalni.'));
      }
      membership(reply, { ok: true }, room);
    });
    handle('room:kick', ({ memberId }, reply, room) => {
      const target = io.sockets.sockets.get(memberId);
      if (socket.id !== room.host || room.match.stage !== 'lobby' || !target
        || target === socket || target.data.roomId !== room.id) return reply(fail('Nie można usunąć tego gracza.'));
      target.data.blockedRooms ||= new Set();
      for (const id of target.data.blockedRooms) if (!rooms.has(id)) target.data.blockedRooms.delete(id);
      target.data.blockedRooms.add(room.id);
      leave(target, 'Gospodarz usunął Cię z pokoju.');
      reply({ ok: true });
    });
    handle('room:ready', ({ ready }, reply, room) => {
      if (typeof ready !== 'boolean' || !room.match.ready(room.match.members.get(socket.id), ready)) {
        return reply(fail('Gotowość można zgłosić w poczekalni lub na ziemi między falami.'));
      }
      membership(reply, { ok: true }, room);
    });
    handle('room:rematch', (_data, reply, room) => {
      if (!room.match.rematch()) return reply(fail('Runda jeszcze trwa.'));
      membership(reply, { ok: true }, room);
    });
    handle('room:input', ({ x, y, angle, fire, use }, reply, room) => {
      if (![-1, 0, 1].includes(x) || ![-1, 0, 1].includes(y)
        || (angle !== null && (!Number.isFinite(angle) || Math.abs(angle) > Math.PI))
        || typeof fire !== 'boolean' || typeof use !== 'boolean') return reply(fail('Nieprawidłowe sterowanie.'));
      room.match.input(room.match.members.get(socket.id), { x, y, angle: angle ?? undefined, fire, use });
    }, { group: 'input', max: 45, interval: 1000 });
    handle('room:interact', (_data, reply, room) => {
      room.match.interact(room.match.members.get(socket.id));
      reply({ ok: true });
    }, { group: 'interaction', max: 8, interval: 1000 });
    handle('room:buy', ({ index }, reply, room) => {
      if (!Number.isInteger(index) || !room.match.buy(room.match.members.get(socket.id), index)) {
        return reply(fail('Nie możesz teraz kupić tej broni.'));
      }
      reply({ ok: true });
    });
    handle('room:chat', ({ message }, reply, room, profile) => {
      if (typeof message !== 'string' || !Object.hasOwn(multiplayerMessages, message)) {
        return reply(fail('Wybierz gotowy komunikat.'));
      }
      io.to(channel(room)).emit('room:chat', { id: room.id, nick: profile.nick, message });
      reply({ ok: true });
    }, { group: 'chat', max: 3, interval: 5000 });

    socket.on('disconnect', () => leave(socket));
  }

  return { attach, sendList(socket) { socket.emit('rooms:list', list()); }, updateSkin(socket, skin) {
    const room = rooms.get(socket.data.roomId);
    if (!room) return true;
    if (room.match.stage !== 'lobby') return false;
    room.match.members.get(socket.id).skin = skin;
    state(room);
    return true;
  } };
}

module.exports = { registerRooms };
