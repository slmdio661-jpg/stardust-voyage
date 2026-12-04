// WebAudio procedural synthesizer for Stardust Voyage.
// Zero external audio files; supports safe browser autoplay unlock and mute toggle.

export function createAudioEngine() {
  let ctx = null;
  let muted = false;
  let thrustOsc = null;
  let thrustFilter = null;
  let thrustGain = null;

  /** Lazily initialize AudioContext on the first user gesture. */
  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  /** Build continuous low-pass ion engine hum node once. */
  function ensureThrustNodes(ac) {
    if (thrustOsc) return;
    thrustOsc = ac.createOscillator();
    thrustOsc.type = 'sawtooth';
    thrustOsc.frequency.value = 62;

    thrustFilter = ac.createBiquadFilter();
    thrustFilter.type = 'lowpass';
    thrustFilter.frequency.value = 180;
    thrustFilter.Q.value = 2.4;

    thrustGain = ac.createGain();
    thrustGain.gain.value = 0.0001;

    thrustOsc.connect(thrustFilter);
    thrustFilter.connect(thrustGain);
    thrustGain.connect(ac.destination);
    thrustOsc.start();
  }

  /** Smoothly modulate thruster hum based on active thrust power (0..1). */
  function setThrustLevel(power) {
    if (muted || !ctx) return;
    ensureThrustNodes(ctx);
    const now = ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, power));
    const targetGain = clamped > 0.03 ? 0.038 * clamped : 0.0001;
    const targetFreq = 54 + clamped * 44;
    const targetCutoff = 140 + clamped * 290;
    thrustGain.gain.setTargetAtTime(targetGain, now, 0.06);
    thrustOsc.frequency.setTargetAtTime(targetFreq, now, 0.07);
    thrustFilter.frequency.setTargetAtTime(targetCutoff, now, 0.07);
  }

  /** Sonar ping when scanning a celestial target (higher double-chirp if locked). */
  function playScanPing(locked = true) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const freqs = locked ? [660, 990] : [420];
    freqs.forEach((f, idx) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      const t0 = now + idx * 0.09;
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * 1.18, t0 + 0.16);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.085, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + 0.26);
    });
  }

  /** Crystalline metallic chime for ore extraction or station refuel. */
  function playMine() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const notes = [880, 1174.66, 1318.51];
    notes.forEach((f, idx) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.055;
      osc.frequency.setValueAtTime(f, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.075, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + 0.25);
    });
  }

  /** Warm major-9th arpeggio chord celebrating a new codex discovery. */
  function playDiscovery() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const chord = [392.0, 493.88, 587.33, 739.99, 880.0];
    chord.forEach((f, idx) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      const t0 = now + idx * 0.07;
      osc.frequency.setValueAtTime(f, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.07, t0 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.72);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + 0.76);
    });
  }

  /** Soft UI click for selecting navigation targets or buttons. */
  function playSelect() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.06);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  /** Subtle low warning pulse when fuel runs critical or ship fails. */
  function playWarning() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.linearRampToValueAtTime(135, now + 0.28);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (muted && thrustGain && ctx) {
      thrustGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03);
    }
    return muted;
  }

  function isMuted() {
    return muted;
  }

  return {
    unlock: ensureContext,
    setThrustLevel,
    playScanPing,
    playMine,
    playDiscovery,
    playSelect,
    playWarning,
    setMuted,
    isMuted,
  };
}
