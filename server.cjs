const express = require('express');
const { createServer } = require('node:http');
const path = require('node:path');
const { readdirSync } = require('node:fs');
const { Server } = require('socket.io');
const { registerRooms } = require('./rooms.cjs');

const skins = new Set(['wolf', 'duck', 'bear', 'dinosaur', 'portos', 'penguin']);

function createGameServer() {
  const app = express();
  app.disable('x-powered-by');
  const httpServer = createServer(app);
  const io = new Server(httpServer, { maxHttpBufferSize: 4096 });
  const players = new Map();
  const rooms = registerRooms(io);
  // Tylko jawnie publiczne zasoby; nigdy express.static na katalogu repozytorium.
  const publicFiles = ['/index.html', '/css/style.css', ...readdirSync(path.join(__dirname, 'js'))
    .filter(name => /^[a-z]+\.js$/.test(name)).map(name => `/js/${name}`)];
  app.get('/health', (_request, response) => response.json({ status: 'ok' }));
  app.get('/', (_request, response) => response.sendFile(path.join(__dirname, 'index.html')));
  for (const file of publicFiles) {
    app.get(file, (_request, response) => response.sendFile(path.join(__dirname, file)));
  }
  app.use((_request, response) => response.status(404).type('text').send('Nie znaleziono pliku.'));

  function broadcast() {
    io.to('presence').emit('presence:list', [...players.values()]);
  }

  io.on('connection', socket => {
    rooms.attach(socket, () => players.get(socket.id));
    let windowStart = Date.now();
    let requests = 0;
    function handle(event, action) {
      socket.on(event, (payload, acknowledge) => {
        const reply = typeof acknowledge === 'function' ? acknowledge : () => {};
        const now = Date.now();
        if (now - windowStart >= 10000) { windowStart = now; requests = 0; }
        if (++requests > 10) {
          reply({ ok: false, error: 'Zbyt wiele zmian. Spróbuj za chwilę.', retryAfterMs: 10000 - (now - windowStart) });
          return;
        }
        if (!payload || typeof payload !== 'object' || Array.isArray(payload) || !skins.has(payload.skin)) {
          reply({ ok: false, error: 'Wybierz postać dostępną w grze.' });
          return;
        }
        action(payload, reply);
      });
    }
    handle('presence:join', (payload, reply) => {
      const nick = typeof payload.nick === 'string' ? payload.nick.trim() : '';
      if (!nick || [...nick].length > 24 || /\p{Cc}/u.test(nick)) {
        reply({ ok: false, error: 'Nick musi mieć 1–24 znaki, bez znaków sterujących.' });
        return;
      }
      if (socket.data.roomId) return reply({ ok: false, error: 'Najpierw opuść pokój.' });
      const player = { id: socket.id, nick, skin: payload.skin };
      players.set(socket.id, player);
      socket.join('presence');
      reply({ ok: true, player });
      broadcast();
      rooms.sendList(socket);
    });
    handle('presence:update', (payload, reply) => {
      const player = players.get(socket.id);
      if (!player) { reply({ ok: false, error: 'Najpierw dołącz przez nick.' }); return; }
      if (!rooms.updateSkin(socket, payload.skin)) return reply({ ok: false, error: 'Postać można zmienić w poczekalni.' });
      player.skin = payload.skin;
      reply({ ok: true, player });
      broadcast();
    });
    socket.on('disconnect', () => {
      if (players.delete(socket.id)) broadcast();
    });
  });
  return { httpServer, io };
}

if (require.main === module) {
  const { httpServer, io } = createGameServer();
  httpServer.listen(Number(process.env.PORT || 3000), '0.0.0.0', () => {
    console.log(`Coin Hunters: port ${httpServer.address().port}`);
  });
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => io.close());
}

module.exports = { createGameServer };
