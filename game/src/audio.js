// EMBERLINE GP — all sound is synthesised with WebAudio: no audio files.
// Engine hum follows speed, skids hiss, boost whooshes, and the countdown,
// lap and finish cues are short oscillator phrases.
export function makeAudio() {
  const state = {
    ctx: null, master: null, engineOsc: null, engineOsc2: null,
    engineGain: null, skidSrc: null, skidGain: null, muted: false,
    started: false,
  };

  function ensure() {
    if (state.ctx) {
      if (state.ctx.state === 'suspended') state.ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      state.ctx = new AC();
      state.master = state.ctx.createGain();
      state.master.gain.value = state.muted ? 0 : 0.5;
      state.master.connect(state.ctx.destination);
      // Engine: two detuned saws through a low-pass filter.
      state.engineOsc = state.ctx.createOscillator();
      state.engineOsc.type = 'sawtooth';
      state.engineOsc2 = state.ctx.createOscillator();
      state.engineOsc2.type = 'square';
      const filter = state.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      state.engineGain = state.ctx.createGain();
      state.engineGain.gain.value = 0;
      state.engineOsc.connect(filter);
      state.engineOsc2.connect(filter);
      filter.connect(state.engineGain);
      state.engineGain.connect(state.master);
      state.engineOsc.start();
      state.engineOsc2.start();
      // Skid: looped filtered noise.
      const len = state.ctx.sampleRate;
      const buf = state.ctx.createBuffer(1, len, state.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      state.skidSrc = state.ctx.createBufferSource();
      state.skidSrc.buffer = buf;
      state.skidSrc.loop = true;
      const bp = state.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100;
      bp.Q.value = 0.8;
      state.skidGain = state.ctx.createGain();
      state.skidGain.gain.value = 0;
      state.skidSrc.connect(bp);
      bp.connect(state.skidGain);
      state.skidGain.connect(state.master);
      state.skidSrc.start();
      state.started = true;
      return true;
    } catch {
      return false;
    }
  }

  function blip(freq, dur, type, vol, when = 0) {
    if (!state.ctx || state.muted) return;
    const t = state.ctx.currentTime + when;
    const o = state.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = state.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(state.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  return {
    ensure,
    setMuted(m) {
      state.muted = m;
      if (state.master) state.master.gain.value = m ? 0 : 0.5;
    },
    isMuted() { return state.muted; },
    /** Called every frame while racing: engine pitch + skid loudness. */
    update(speedRatio, skid, racing) {
      if (!state.ctx || state.muted) return;
      const t = state.ctx.currentTime;
      const rpm = 55 + speedRatio * 165;
      state.engineOsc.frequency.setTargetAtTime(rpm, t, 0.05);
      state.engineOsc2.frequency.setTargetAtTime(rpm * 1.5 + 3, t, 0.05);
      state.engineGain.gain.setTargetAtTime(racing ? 0.05 + speedRatio * 0.05 : 0, t, 0.08);
      state.skidGain.gain.setTargetAtTime(Math.min(0.14, skid * 0.16), t, 0.06);
    },
    countBeep(final) {
      if (!ensure()) return;
      blip(final ? 880 : 440, final ? 0.5 : 0.18, 'sine', 0.25);
    },
    lapChime() {
      if (!ensure()) return;
      blip(660, 0.16, 'triangle', 0.22);
      blip(990, 0.22, 'triangle', 0.22, 0.12);
    },
    boost() {
      if (!ensure()) return;
      const t = state.ctx.currentTime;
      const o = state.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(220, t);
      o.frequency.exponentialRampToValueAtTime(920, t + 0.5);
      const g = state.ctx.createGain();
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      o.connect(g); g.connect(state.master);
      o.start(t); o.stop(t + 0.6);
    },
    bump() {
      if (!ensure()) return;
      blip(90, 0.14, 'sine', 0.3);
    },
    fanfare() {
      if (!ensure()) return;
      [523, 659, 784, 1047].forEach((f, i) => blip(f, 0.34, 'triangle', 0.22, i * 0.14));
    },
  };
}
