// Sound, all synthesised: an engine hum that follows the revs, countdown beeps, a contact thud
// and a finish jingle. Nothing is loaded; the context starts on the first input, as browsers
// require, and M mutes it.

export function createAudio() {
  let context = null;
  let engine = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (context !== null) return true;
    try {
      context = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return false;
    }
    engine = context.createOscillator();
    engine.type = 'sawtooth';
    engineGain = context.createGain();
    engineGain.gain.value = 0;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engine.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(context.destination);
    engine.start();
    return true;
  }

  function beep(frequency, seconds, gain) {
    if (!ensure() || muted) return;
    const osc = context.createOscillator();
    const amp = context.createGain();
    osc.type = 'square';
    osc.frequency.value = frequency;
    amp.gain.setValueAtTime(gain, context.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, context.currentTime + seconds);
    osc.connect(amp);
    amp.connect(context.destination);
    osc.start();
    osc.stop(context.currentTime + seconds);
  }

  return {
    unlock() { ensure(); if (context && context.state === 'suspended') context.resume(); },
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    countdownLight() { beep(440, 0.12, 0.08); },
    go() { beep(880, 0.35, 0.12); },
    lap() { beep(660, 0.1, 0.06); },
    contact() { beep(90, 0.14, 0.16); },
    finish() { beep(523, 0.14, 0.1); setTimeout(() => beep(784, 0.22, 0.1), 140); },
    /** The engine note: pitch and loudness track speed, silent when muted or not racing. */
    engineNote(speedShare, racing) {
      if (context === null || engine === null) return;
      const target = muted || !racing ? 0 : 0.015 + speedShare * 0.05;
      engineGain.gain.setTargetAtTime(target, context.currentTime, 0.06);
      engine.frequency.setTargetAtTime(55 + speedShare * 190, context.currentTime, 0.06);
    },
  };
}
