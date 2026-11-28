/*
 * Sound effects, synthesised with the Web Audio API (no audio files).
 * EE.Sound.play(name) plays one effect; EE.Sound.forLog(text) picks the
 * effect for an engine log line. Browsers only allow audio after the first
 * click or key press, so nothing plays before that.
 */
(function (root) {
  'use strict';

  const KEY = 'fr-sound';
  let ctx = null;
  let master = null;
  let muted = false;
  try { muted = localStorage.getItem(KEY) === 'off'; } catch (e) { /* storage unavailable */ }

  function unlock() {
    if (!ctx) {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
  }
  ['pointerdown', 'keydown'].forEach((ev) => root.addEventListener(ev, unlock, { capture: true }));

  const ready = () => ctx && ctx.state === 'running' && !muted;

  /** A single oscillator note with a quick attack and exponential decay. */
  function tone({ freq, to, type = 'sine', dur = 0.15, vol = 0.3, at = 0 }) {
    const t0 = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  let noiseBuf = null;
  /** A burst of filtered white noise (rattles, knocks, swishes). */
  function noise({ dur = 0.05, vol = 0.3, at = 0, freq = 2000, to, q = 1, filter = 'bandpass' }) {
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t0 = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t0);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(master);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + dur + 0.02);
  }

  const notes = (list, opts) => list.forEach((freq, i) => tone({ ...opts, freq, at: (opts.at || 0) + i * (opts.gap || 0.08) }));

  const SOUNDS = {
    // Dice shaken for `ms`, then two clacks as they land.
    dice(ms = 800) {
      const shake = (ms / 1000) * 0.78;
      for (let t = 0; t < shake; t += 0.035 + Math.random() * 0.045) {
        noise({ at: t, dur: 0.03, vol: 0.22, freq: 2600 + Math.random() * 1800, q: 3 });
      }
      [shake + 0.02, shake + 0.11].forEach((at) => {
        noise({ at, dur: 0.06, vol: 0.5, freq: 1700, q: 2 });
        tone({ at, freq: 260, type: 'triangle', dur: 0.05, vol: 0.18 });
      });
    },
    step(n = 0) { tone({ freq: n % 2 ? 1180 : 940, type: 'triangle', dur: 0.06, vol: 0.14 }); },
    hop() { tone({ freq: 300, to: 900, type: 'sine', dur: 0.25, vol: 0.2 }); },
    doubles() { notes([1568, 2093, 2637], { type: 'triangle', dur: 0.12, vol: 0.12, gap: 0.06 }); },
    coin() { tone({ freq: 1319, type: 'square', dur: 0.08, vol: 0.08 }); tone({ freq: 1976, type: 'square', dur: 0.35, vol: 0.08, at: 0.08 }); },
    pay() { tone({ freq: 440, to: 220, type: 'triangle', dur: 0.28, vol: 0.28 }); tone({ freq: 330, to: 160, type: 'triangle', dur: 0.32, vol: 0.2, at: 0.08 }); },
    buy() { notes([523, 659, 784, 1047], { type: 'triangle', dur: 0.14, vol: 0.22, gap: 0.07 }); SOUNDS.coin(); },
    build() {
      [0, 0.13].forEach((at) => {
        noise({ at, dur: 0.06, vol: 0.5, freq: 380, filter: 'lowpass' });
        tone({ at, freq: 170, to: 90, dur: 0.12, vol: 0.4 });
      });
    },
    hotel() { SOUNDS.build(); notes([784, 1047, 1319], { type: 'triangle', dur: 0.18, vol: 0.18, gap: 0.08, at: 0.3 }); },
    sell() { notes([784, 587, 440], { type: 'triangle', dur: 0.12, vol: 0.2, gap: 0.08 }); },
    card() { noise({ dur: 0.28, vol: 0.28, freq: 700, to: 3500, q: 0.8 }); tone({ freq: 880, type: 'sine', dur: 0.2, vol: 0.1, at: 0.22 }); },
    jail() { [0, 1, 2, 3].forEach((i) => tone({ freq: i % 2 ? 660 : 880, type: 'square', dur: 0.14, vol: 0.07, at: i * 0.15 })); },
    free() { tone({ freq: 523, to: 1047, dur: 0.32, vol: 0.22 }); },
    bid() { tone({ freq: 1200, dur: 0.06, vol: 0.15 }); },
    gavel() { [0, 0.16].forEach((at) => { noise({ at, dur: 0.07, vol: 0.55, freq: 600, filter: 'lowpass' }); tone({ at, freq: 220, dur: 0.1, vol: 0.25 }); }); },
    deal() { tone({ freq: 784, dur: 0.16, vol: 0.22 }); tone({ freq: 1175, dur: 0.3, vol: 0.22, at: 0.12 }); },
    nope() { tone({ freq: 190, type: 'square', dur: 0.14, vol: 0.09 }); tone({ freq: 140, type: 'square', dur: 0.24, vol: 0.09, at: 0.15 }); },
    notify() { tone({ freq: 988, dur: 0.12, vol: 0.18 }); tone({ freq: 1319, dur: 0.22, vol: 0.18, at: 0.1 }); },
    turn() { tone({ freq: 660, dur: 0.1, vol: 0.12 }); tone({ freq: 880, dur: 0.16, vol: 0.12, at: 0.09 }); },
    bankrupt() { tone({ freq: 320, to: 70, type: 'sawtooth', dur: 0.9, vol: 0.16 }); },
    win() {
      notes([523, 659, 784], { type: 'triangle', dur: 0.14, vol: 0.25, gap: 0.13 });
      tone({ freq: 1047, type: 'triangle', dur: 0.6, vol: 0.25, at: 0.39 });
      tone({ freq: 1319, type: 'triangle', dur: 0.6, vol: 0.15, at: 0.39 });
    },
  };

  // Engine log line (with {p:N}-style placeholders) → effect. First match wins.
  const LOG_RULES = [
    [/wins the game/, 'win'],
    [/is bankrupt/, 'bankrupt'],
    [/caught speeding|goes to \{s:10\}/, 'jail'],
    [/leaves \{s:10\}|uses a card to leave/, 'free'],
    [/draws \{deck:/, 'card'],
    [/passes \{s:0\} and collects/, 'coin'],
    [/builds a hotel/, 'hotel'],
    [/builds a house/, 'build'],
    [/ buys | at auction for/, 'buy'],
    [/sells a building|mortgages /, 'sell'],
    [/pays off the mortgage/, 'coin'],
    [/goes up for auction/, 'gavel'],
    [/ bids /, 'bid'],
    [/accepts the trade/, 'deal'],
    [/rejects the trade/, 'nope'],
    [/proposes a trade/, 'notify'],
    [/ collects | receives /, 'coin'],
    [/ pays /, 'pay'],
  ];

  function forLog(text) {
    const hit = LOG_RULES.find(([re]) => re.test(text));
    return hit ? hit[1] : null;
  }

  const Sound = {
    play(name, arg) {
      if (!ready() || !SOUNDS[name]) return;
      try { SOUNDS[name](arg); } catch (e) { /* audio glitch: ignore */ }
    },
    /** Play the effects for a batch of log lines, a little apart, at most `max` of them. */
    playLogs(lines, max = 3) {
      const names = [];
      for (const l of lines) {
        const n = forLog(l);
        if (n && !names.includes(n)) names.push(n);
      }
      names.slice(0, max).forEach((n, i) => setTimeout(() => Sound.play(n), i * 260));
    },
    forLog,
    get muted() { return muted; },
    toggle() {
      muted = !muted;
      try { localStorage.setItem(KEY, muted ? 'off' : 'on'); } catch (e) { /* storage unavailable */ }
      unlock();
      if (!muted) Sound.play('turn');
      return muted;
    },
  };

  (root.EE = root.EE || {}).Sound = Sound;
})(this);
