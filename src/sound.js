// The coding soundtrack: a short generated loop per archetype, built with Web Audio. No files. On by default:
// browsers only let audio start from a tap or key press, so unlockAudio() runs inside the landing page's submit,
// and a story opened from a link starts its sound on the first tap instead.
let shared = null;
function audioContext() {
  if (!shared) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; shared = new AC(); }
  return shared;
}
export function unlockAudio() { const c = audioContext(); if (c && c.state === 'suspended') c.resume(); return c; }
export const audioReady = () => !!shared && shared.state === 'running';
const MOODS = {
  'night-owl': { bpm: 84, root: 45, chords: [[0, 3, 7, 10], [-4, 0, 3, 7], [-2, 2, 5, 9], [-5, -1, 2, 5]], wave: 'sawtooth', cutoff: 900, arp: true },
  'serial-builder': { bpm: 124, root: 52, chords: [[0, 4, 7, 11], [5, 9, 12, 16], [-3, 0, 4, 7], [7, 11, 14, 17]], wave: 'square', cutoff: 2200, arp: true },
  'open-source-hero': { bpm: 100, root: 50, chords: [[0, 4, 7, 12], [7, 11, 14, 19], [9, 12, 16, 21], [5, 9, 12, 17]], wave: 'triangle', cutoff: 3000, arp: false },
  'code-wizard': { bpm: 70, root: 48, chords: [[0, 7, 14, 19], [2, 9, 14, 21], [-3, 4, 11, 16], [5, 12, 17, 24]], wave: 'sine', cutoff: 1800, arp: false },
  default: { bpm: 96, root: 48, chords: [[0, 4, 7, 11], [-3, 0, 4, 7], [5, 9, 12, 16], [7, 11, 14, 17]], wave: 'triangle', cutoff: 2000, arp: true },
};
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

export function createSoundtrack(archetypeId) {
  const mood = MOODS[archetypeId] || MOODS.default;
  let ctx = null, master = null, timer = 0, step = 0, on = false;
  function schedule() {
    const beat = 60 / mood.bpm, t0 = ctx.currentTime + 0.05;
    const chord = mood.chords[Math.floor(step / 8) % mood.chords.length];
    if (step % 8 === 0) {
      for (const n of chord) {
        const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
        o.type = mood.wave; o.frequency.value = hz(mood.root + n); o.detune.value = (Math.random() - 0.5) * 12;
        f.type = 'lowpass'; f.frequency.value = mood.cutoff;
        g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.05, t0 + beat * 1.5); g.gain.linearRampToValueAtTime(0, t0 + beat * 8);
        o.connect(f).connect(g).connect(master); o.start(t0); o.stop(t0 + beat * 8 + 0.1);
      }
      const b = ctx.createOscillator(), bg = ctx.createGain();
      b.type = 'sine'; b.frequency.value = hz(mood.root - 12 + chord[0]);
      bg.gain.setValueAtTime(0.12, t0); bg.gain.exponentialRampToValueAtTime(0.001, t0 + beat * 4);
      b.connect(bg).connect(master); b.start(t0); b.stop(t0 + beat * 4);
    }
    if (mood.arp) {
      const n = chord[step % chord.length] + 12, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = hz(mood.root + n);
      g.gain.setValueAtTime(0.035, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + beat * 0.9);
      o.connect(g).connect(master); o.start(t0); o.stop(t0 + beat);
    }
    step++;
    timer = setTimeout(schedule, beat * 1000);
  }
  function set(next) {
    if (!ctx) {
      ctx = audioContext(); if (!ctx) return false;
      master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    }
    if (next === on) return on;
    on = next;
    if (on) { ctx.resume(); master.gain.setTargetAtTime(0.8, ctx.currentTime, 0.2); schedule(); }
    else { clearTimeout(timer); master.gain.setTargetAtTime(0, ctx.currentTime, 0.15); }
    return on;
  }
  return {
    get on() { return on; },
    set,
    toggle() { return set(!on); },
    stop() { clearTimeout(timer); on = false; if (master) { master.gain.setTargetAtTime(0, ctx.currentTime, 0.1); const m = master; setTimeout(() => m.disconnect(), 400); } master = null; ctx = null; },
  };
}
