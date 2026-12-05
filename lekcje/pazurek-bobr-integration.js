/* Shared adapter for the three Pazurek presentations. Loaded after the classic lesson script. */
(() => {
  const next = document.getElementById('next');
  const feedback = document.getElementById('feedback');
  const presentation = document.getElementById('presentation');
  const originalRender = render;
  const visited = new Set();
  const embedded = window.parent !== window;
  let bridge = null, finished = false, connected = !embedded;
  const status = document.createElement('p');
  status.id = 'bobr-progress';
  status.setAttribute('role', 'status');
  status.style.cssText = 'color:#b4c6df;font-size:14px;overflow-wrap:anywhere';
  feedback.after(status);
  function sync() {
    if (!presentation.hidden && (!scenes[i].choices.length || demonstrated[i])) {
      if (!visited.has(i)) { visited.add(i); bridge?.mark(i); }
    }
    const missing = scenes.map((_, n) => n).filter(n => !visited.has(n));
    status.textContent = `Ukończone slajdy: ${visited.size} / ${scenes.length}`;
    const pending = scenes[i].choices.length > 0 && !demonstrated[i];
    next.disabled = pending;
    if (pending && !presentation.hidden) {
      status.textContent += ` • Najpierw kliknij „${scenes[i].choices[0]}”, aby przejść dalej.`;
    }
    if (i === scenes.length - 1) {
      next.textContent = finished ? 'Ukończono ✓' : 'Zakończ prezentację ✓';
      next.disabled = pending || finished || missing.length > 0 || !connected;
      if (missing.length && !presentation.hidden) status.textContent += ` • Wróć do slajdów: ${missing.map(n => n+1).join(', ')} i uruchom demonstracje.`;
    }
    if (finished) feedback.textContent = embedded ? 'Prezentacja ukończona. Wróć do Bobra i przejdź do zadań.' : 'Prezentacja ukończona. Brawo!';
  }
  render = function () { originalRender(); sync(); };
  next.onclick = () => {
    if (scenes[i].choices.length && !demonstrated[i]) return;
    if (i !== scenes.length - 1) { go(i + 1); return; }
    if (finished || visited.size !== scenes.length || !connected) return;
    if (bridge && !bridge.finish()) return;
    finished = true; stop(); sync();
  };
  function reset() {
    connected = true;
    stop(); visited.clear(); demonstrated = {}; finished = false; i = 0;
    presentation.hidden = true;
    document.getElementById('intro').hidden = false;
    document.getElementById('sound').hidden = true;
    document.getElementById('start').textContent = 'Rozpocznij prezentację →';
    render();
  }
  render();
  // file:// standalone needs no ES module or parent communication.
  if (location.protocol === 'file:' && !embedded) return;
  import('./bobr-tutorial-bridge.js').then(({createTutorialBridge}) => {
    bridge = createTutorialBridge({
      allowedParentOrigins: ['https://bobr-uczy.vercel.app', 'http://localhost:3005', 'http://localhost:3015'],
      total: scenes.length,
      onAttempt: reset
    });
    for (const n of visited) bridge.mark(n);
    sync();
  }).catch(() => {
    if (embedded) status.textContent = 'Nie udało się połączyć z Bobrem. Odśwież prezentację.';
  });
})();
