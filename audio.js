// audio.js
// Web Audio helper: plucked string (Karplus-Strong) with gain envelope
let audioCtx = null;
let masterGain = null;
let muted = false;

export function initAudio() {
  if (audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = 0.9; // global volume
  masterGain.connect(audioCtx.destination);
}

export function setMuted(v) {
  muted = !!v;
  if (masterGain) masterGain.gain.value = muted ? 0 : 0.9;
}

// Karplus-Strong plucked string algorithm
export function playPluck(frequency = 440, duration = 1.3, velocity = 0.9) {
  if (!audioCtx) initAudio();
  if (!audioCtx) return;
  const sr = audioCtx.sampleRate;
  const length = Math.round(sr / frequency);
  // create buffer for the string
  const noiseBuffer = audioCtx.createBuffer(1, length, sr);
  const data = noiseBuffer.getChannelData(0);
  // fill with noise
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (Math.random() * 0.9 + 0.1);
  // create buffer source and a looped delay for Karplus-Strong effect
  const noiseSrc = audioCtx.createBufferSource();
  noiseSrc.buffer = noiseBuffer;
  noiseSrc.loop = true;

  // create a delay line using a ScriptProcessor-like approach with a Feedback Delay
  // Simpler: we use a buffer source into a DelayNode with lowpass via Biquad and feedback with GainNode
  const delay = audioCtx.createDelay();
  delay.delayTime.value = 1.0 / frequency;

  const lowpass = audioCtx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 5000;

  const feedback = audioCtx.createGain();
  feedback.gain.value = 0.998; // decay

  const amp = audioCtx.createGain();
  amp.gain.value = velocity * 0.8;

  // routing: noiseSrc -> delay -> lowpass -> feedback -> delay
  // tap output from delay -> amp -> masterGain
  noiseSrc.connect(delay);
  delay.connect(lowpass);
  lowpass.connect(feedback);
  feedback.connect(delay);

  delay.connect(amp);
  amp.connect(masterGain);

  // envelope: fade out
  const now = audioCtx.currentTime;
  amp.gain.cancelScheduledValues(now);
  amp.gain.setValueAtTime(velocity, now);
  amp.gain.exponentialRampToValueAtTime(0.001, now + duration);

  // connect and schedule stop
  noiseSrc.start(now);
  noiseSrc.stop(now + duration + 0.05);
}

// fallback simple sine tone if needed (short)
export function playTone(frequency = 440, duration = 1.0, velocity = 0.8) {
  if (!audioCtx) initAudio();
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = 'triangle';
  osc.frequency.value = frequency;
  g.gain.value = velocity * 0.001;
  g.gain.setValueAtTime(0, audioCtx.currentTime);
  g.gain.linearRampToValueAtTime(velocity * 0.12, audioCtx.currentTime + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(g);
  g.connect(masterGain);
  osc.start();
  osc.stop(audioCtx.currentTime + duration + 0.05);
}