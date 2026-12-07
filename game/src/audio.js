// Synthesised match sounds with WebAudio only — no audio files, no network.
// Everything is created lazily on the first user gesture so browsers allow it.
export function createAudio() {
  let ctx = null;
  let enabled = true;

  function ensure() {
    if (!ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        ctx = new AC();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const c = ensure();
    if (!c || !enabled) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, gain, filterFreq) {
    const c = ensure();
    if (!c || !enabled) return;
    const t = c.currentTime;
    const len = Math.floor(c.sampleRate * dur);
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(c.destination);
    src.start(t);
  }

  return {
    unlock() {
      ensure();
    },
    toggle() {
      enabled = !enabled;
      return enabled;
    },
    get enabled() {
      return enabled;
    },
    kick() {
      tone(140, 0.09, 'sine', 0.5, 60);
      noise(0.06, 0.25, 900);
    },
    whistle(long) {
      const c = ensure();
      if (!c || !enabled) return;
      tone(2350, long ? 0.7 : 0.28, 'square', 0.12);
      if (long) {
        setTimeout(() => tone(2350, 0.5, 'square', 0.12), 750);
        setTimeout(() => tone(2350, 0.8, 'square', 0.12), 1400);
      }
    },
    goal() {
      noise(1.6, 0.5, 1400);
      tone(523, 0.5, 'triangle', 0.25, 784);
      setTimeout(() => tone(659, 0.5, 'triangle', 0.25, 880), 120);
    },
    click() {
      tone(660, 0.06, 'sine', 0.2);
    },
    save() {
      noise(0.25, 0.35, 500);
      tone(220, 0.18, 'sine', 0.3, 110);
    },
  };
}
