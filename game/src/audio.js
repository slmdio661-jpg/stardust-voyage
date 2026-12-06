/**
 * 《星尘远航 · Stardust Voyage》 v3 — Pure WebAudio Procedural Sound Engine
 *
 * Synthesizes all spacecraft thruster audio, navigation ticks, deep-scan sonar
 * sweeps, discovery harmonics, extraction pulses, hazard warnings, anomaly
 * decision confirmations, close-orbit view transitions, and beacon fanfares
 * with zero external audio files or network dependencies.
 */

function getAudioContextCtor() {
  if (typeof window === 'undefined') return null;
  return window.AudioContext || window.webkitAudioContext || null;
}

/**
 * Create a self-contained WebAudio procedural synthesizer.
 */
export function createAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let thrustGain = null;
  let thrustFilter = null;
  let thrustOsc = null;
  let muted = false;
  let initialized = false;
  let unavailable = false;

  /**
   * Lazily construct the AudioContext, master bus, and continuous thruster bed.
   * Fails safely with zero uncaught errors when WebAudio is unavailable or blocked.
   */
  function ensureContext() {
    if (unavailable) return null;
    if (initialized) return ctx;
    const AudioCtx = getAudioContextCtor();
    if (!AudioCtx) {
      unavailable = true;
      return null;
    }

    try {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.32;
      masterGain.connect(ctx.destination);

      // Build continuous low-pass filtered noise + sub-bass bed for ship thrusters
      const sampleRate = ctx.sampleRate || 44100;
      const noiseBuffer = ctx.createBuffer(1, Math.floor(sampleRate * 1.5), sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let seed = 1337;
      for (let i = 0; i < data.length; i += 1) {
        seed = (seed * 16807) % 2147483647;
        data[i] = (seed / 1073741823.5 - 1) * 0.55;
      }

      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;

      thrustFilter = ctx.createBiquadFilter();
      thrustFilter.type = 'lowpass';
      thrustFilter.frequency.value = 180;
      thrustFilter.Q.value = 1.4;

      thrustGain = ctx.createGain();
      thrustGain.gain.value = 0.0001;

      thrustOsc = ctx.createOscillator();
      thrustOsc.type = 'triangle';
      thrustOsc.frequency.value = 54;

      const subGain = ctx.createGain();
      subGain.gain.value = 0.28;

      noiseSource.connect(thrustFilter);
      thrustOsc.connect(subGain);
      subGain.connect(thrustFilter);
      thrustFilter.connect(thrustGain);
      thrustGain.connect(masterGain);

      noiseSource.start();
      thrustOsc.start();
      initialized = true;
    } catch {
      ctx = null;
      masterGain = null;
      thrustGain = null;
      thrustFilter = null;
      thrustOsc = null;
      initialized = false;
      unavailable = true;
    }
    return ctx;
  }

  /**
   * Schedule a shaped oscillator note on the master bus.
   */
  function playTone({
    freq = 440,
    endFreq = null,
    type = 'sine',
    duration = 0.16,
    volume = 0.22,
    delay = 0,
    attack = 0.012,
  }) {
    if (muted || unavailable) return;
    const ac = ensureContext();
    if (!ac || !masterGain || ac.state !== 'running') return;

    try {
      const now = Number.isFinite(ac.currentTime) ? ac.currentTime : 0;
      const start = now + Math.max(0, delay);
      const safeDur = Math.max(0.02, duration);
      const stop = start + safeDur;

      const osc = ac.createOscillator();
      const gain = ac.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), start);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), stop);
      }

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(
        Math.max(0.0002, volume),
        start + Math.min(attack, safeDur * 0.45),
      );
      gain.gain.exponentialRampToValueAtTime(0.0001, stop);

      osc.connect(gain);
      gain.connect(masterGain);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // Ignore already-disconnected nodes
        }
      };
      osc.start(start);
      osc.stop(stop + 0.02);
    } catch {
      // Never propagate WebAudio errors into gameplay loop
    }
  }

  function unlock() {
    if (unavailable) return;
    try {
      const ac = ensureContext();
      if (ac && ac.state === 'suspended') {
        const promise = ac.resume();
        if (promise && typeof promise.catch === 'function') {
          promise.catch(() => {});
        }
      }
    } catch {
      // Ignore suspended/autoplay rejections in headless browsers
    }
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (masterGain && ctx && ctx.state !== 'closed') {
      try {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.32, ctx.currentTime, 0.03);
      } catch {
        // Ignore AudioParam timing errors
      }
    }
  }

  function isMuted() {
    return muted;
  }

  function toggleMute() {
    setMuted(!muted);
    return muted;
  }

  function setThrustLevel(level) {
    if (unavailable || !ctx || !thrustGain || !thrustFilter || ctx.state !== 'running') return;
    try {
      const clamped = muted ? 0 : Math.max(0, Math.min(1, Number(level) || 0));
      const now = ctx.currentTime;
      thrustGain.gain.setTargetAtTime(clamped * 0.22, now, 0.06);
      thrustFilter.frequency.setTargetAtTime(140 + clamped * 440, now, 0.08);
      if (thrustOsc) {
        thrustOsc.frequency.setTargetAtTime(48 + clamped * 34, now, 0.08);
      }
    } catch {
      // Ignore WebAudio scheduling errors
    }
  }

  function playSelect() {
    playTone({ freq: 580, endFreq: 760, type: 'sine', duration: 0.08, volume: 0.14 });
  }

  function playScanStart() {
    playTone({ freq: 340, endFreq: 680, type: 'sine', duration: 0.24, volume: 0.16 });
    playTone({ freq: 510, endFreq: 1020, type: 'triangle', duration: 0.22, volume: 0.10, delay: 0.06 });
  }

  function playDiscovery() {
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((hz, idx) => {
      playTone({
        freq: hz,
        type: 'triangle',
        duration: 0.34,
        volume: 0.17 - idx * 0.02,
        delay: idx * 0.075,
      });
    });
  }

  function playMine() {
    playTone({ freq: 240, endFreq: 390, type: 'sawtooth', duration: 0.12, volume: 0.11 });
    playTone({ freq: 480, endFreq: 660, type: 'triangle', duration: 0.15, volume: 0.13, delay: 0.05 });
  }

  function playWarning() {
    playTone({ freq: 440, endFreq: 310, type: 'sawtooth', duration: 0.14, volume: 0.16 });
    playTone({ freq: 420, endFreq: 280, type: 'sawtooth', duration: 0.16, volume: 0.16, delay: 0.17 });
  }

  function playChoice() {
    playTone({ freq: 440, endFreq: 554.37, type: 'sine', duration: 0.16, volume: 0.16 });
    playTone({ freq: 659.25, endFreq: 880, type: 'triangle', duration: 0.24, volume: 0.15, delay: 0.09 });
  }

  function playViewSwitch() {
    playTone({ freq: 290, endFreq: 580, type: 'sine', duration: 0.18, volume: 0.14 });
    playTone({ freq: 580, endFreq: 430, type: 'triangle', duration: 0.16, volume: 0.10, delay: 0.07 });
  }

  function playBeaconWin() {
    const fanfare = [392.0, 523.25, 659.25, 783.99, 987.77, 1174.66];
    fanfare.forEach((hz, idx) => {
      playTone({
        freq: hz,
        type: idx % 2 === 0 ? 'triangle' : 'sine',
        duration: 0.56,
        volume: 0.18,
        delay: idx * 0.095,
      });
    });
  }

  return {
    unlock,
    setMuted,
    isMuted,
    toggleMute,
    setThrustLevel,
    playSelect,
    playScanStart,
    playDiscovery,
    playMine,
    playWarning,
    playChoice,
    playViewSwitch,
    playBeaconWin,
  };
}
