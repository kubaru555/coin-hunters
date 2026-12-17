// Krótkie efekty 8-bit: jeden oscylator na efekt, bez plików i muzyki w tle.
const gameAudio = (() => {
  const toggle = document.querySelector('#sound-toggle');
  const slider = document.querySelector('#sound-volume');
  const output = document.querySelector('#sound-volume-value');
  const status = document.querySelector('#sound-status');
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  const storageKey = 'coin-hunters-audio';
  let available = Boolean(AudioContextClass);
  let volume = 25;
  let muted = false;
  let context;
  let master;
  let resuming;
  let pending;
  let finalUntil = 0;
  let lastHit = -Infinity;
  const voices = new Set();
  // [częstotliwość, czas w sekundach, końcowa częstotliwość (opcjonalna)]
  const effects = {
    shot: { notes: [[650, 0.09, 130]] },
    hit: { type: 'sawtooth', notes: [[150, 0.065, 65]] },
    hurt: { notes: [[230, 0.11, 100], [100, 0.1, 55]] },
    coin: { notes: [[988, 0.055], [1480, 0.085]] },
    treasure: { notes: [[523, 0.065], [659, 0.065], [784, 0.13]] },
    empty: { notes: [[220, 0.08], [165, 0.11]] },
    portal: { type: 'triangle', notes: [[180, 0.13, 1100], [1100, 0.13, 330]] },
    purchase: { notes: [[659, 0.07], [988, 0.07], [1319, 0.12]] },
    waveStart: { notes: [[392, 0.08], [523, 0.13]] },
    waveEnd: { notes: [[523, 0.07], [659, 0.07], [1047, 0.15]] },
    won: { notes: [[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.25]] },
    lost: { notes: [[392, 0.12], [294, 0.12], [196, 0.25, 98]] },
  };

  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey));
    if (saved && typeof saved.volume === 'number' && Number.isFinite(saved.volume)) {
      volume = Math.max(0, Math.min(100, saved.volume));
    }
    if (typeof saved?.muted === 'boolean') muted = saved.muted;
  } catch { /* Pamięć lokalna jest opcjonalna. */ }

  function refresh() {
    toggle.disabled = slider.disabled = !available;
    toggle.textContent = available ? `Dźwięk: ${muted ? 'wył.' : 'wł.'}` : 'Dźwięk niedostępny';
    toggle.setAttribute('aria-pressed', String(available && !muted));
    slider.value = String(volume);
    output.textContent = `${volume}%`;
    status.hidden = available;
    status.textContent = available ? '' : 'Efekty dźwiękowe są niedostępne. Możesz nadal grać.';
  }
  function save() {
    try { window.localStorage.setItem(storageKey, JSON.stringify({ volume, muted })); } catch { /* Bez zapisu też działamy. */ }
  }
  function updateGain() {
    if (!master) return;
    const now = context.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(muted ? 0 : volume / 100, now, 0.005);
  }
  function stopAll() {
    pending = undefined;
    finalUntil = 0;
    lastHit = -Infinity;
    for (const voice of voices) {
      try {
        const now = context.currentTime;
        voice.envelope.gain.cancelScheduledValues(now);
        voice.envelope.gain.setTargetAtTime(0, now, 0.001);
        voice.oscillator.stop(now + 0.006);
      } catch {
        voice.oscillator.disconnect();
        voice.envelope.disconnect();
        voices.delete(voice);
      }
    }
    // Węzły usuwamy dopiero w onended; limit obejmuje również wygaszanie.
  }
  function unavailable() {
    stopAll();
    available = false;
    refresh();
  }
  function unlock() {
    if (!available || muted || volume === 0 || document.hidden) return Promise.resolve(false);
    try {
      if (!context) {
        context = new AudioContextClass();
        master = context.createGain();
        master.gain.value = volume / 100;
        master.connect(context.destination);
      }
      if (context.state === 'running') return Promise.resolve(true);
      if (!resuming) {
        resuming = context.resume().then(() => {
          resuming = undefined;
          const next = pending;
          pending = undefined;
          if (context.state === 'running' && next) play(next.name, next.weapon, next.online);
          return context.state === 'running';
        }).catch(() => { resuming = undefined; unavailable(); return false; });
      }
      return resuming;
    } catch { unavailable(); return Promise.resolve(false); }
  }
  function play(name, weapon = 0, online = false) {
    if (!available || muted || volume === 0 || document.hidden || (!online && game.paused) || !effects[name] || !context) return false;
    if (context.state !== 'running') {
      // Tylko ostatni sygnał podczas odblokowywania, nigdy kolejka zaległych zdarzeń.
      if (resuming && (!['won', 'lost'].includes(pending?.name) || ['won', 'lost'].includes(name))) pending = { name, weapon, online };
      return false;
    }
    const now = context.currentTime;
    const final = name === 'won' || name === 'lost';
    if (!final && now < finalUntil) return false;
    if (name === 'hit' && now - lastHit < 0.06) return false;
    if (final) stopAll();
    // Dla zakończenia rezerwujemy głos nawet przy pełnym limicie: poczeka na wygaszenie.
    if (!final && voices.size >= 8) return false;
    try {
      const effect = effects[name];
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      const voice = { oscillator, envelope };
      const start = now + (final && voices.size ? 0.007 : 0);
      const pitch = name === 'shot' ? [1, 0.75, 0.5][weapon] || 1 : 1;
      oscillator.type = effect.type || 'square';
      envelope.gain.value = 0;
      oscillator.connect(envelope);
      envelope.connect(master);
      let time = start;
      for (const [frequency, duration, endFrequency] of effect.notes) {
        oscillator.frequency.setValueAtTime(frequency * pitch, time);
        if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency * pitch, time + duration);
        envelope.gain.setValueAtTime(0, time);
        envelope.gain.linearRampToValueAtTime(0.1, time + 0.004);
        envelope.gain.setValueAtTime(0.1, time + duration - 0.012);
        envelope.gain.linearRampToValueAtTime(0, time + duration);
        time += duration;
      }
      voices.add(voice);
      oscillator.onended = () => { voices.delete(voice); oscillator.disconnect(); envelope.disconnect(); };
      oscillator.start(start);
      oscillator.stop(time);
      if (name === 'hit') lastHit = now;
      if (final) finalUntil = time;
      return true;
    } catch { unavailable(); return false; }
  }
  function setVolume(value) {
    if (!Number.isFinite(Number(value))) return;
    volume = Math.max(0, Math.min(100, Number(value)));
    if (volume === 0) stopAll();
    updateGain(); save(); refresh();
  }
  function setMuted(value) {
    muted = Boolean(value);
    if (muted) stopAll();
    updateGain(); save(); refresh();
  }
  toggle.addEventListener('click', () => { setMuted(!muted); if (!muted) unlock(); toggle.blur(); });
  slider.addEventListener('input', () => { setVolume(slider.value); unlock(); });
  refresh();
  return { unlock, play, stopAll, setVolume, setMuted };
})();
