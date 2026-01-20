// app.js - main UI and application logic
import { buildFretboard, generateCandidates, pickQuestion } from './notes.js';
import { initAudio, playPluck, playTone, setMuted } from './audio.js';
import { loadSettings, saveSettings, loadStats, recordResult } from './storage.js';

initAudio();

const DEFAULT_SETTINGS = {
  choicesCount: 6,
  difficulty: 'multi',
  includeAccidentals: true,
  octaveAware: false,
  strings: [1,2,3,4,5,6],
  fretMin: 0,
  fretMax: 12,
  timedMode: false,
  timedSeconds: 60,
  muted: false
};

let settings = Object.assign({}, DEFAULT_SETTINGS, loadSettings());
let stats = loadStats();
let currentQuestion = null;
let currentChoices = [];
let round = { total: 0, correct: 0, streak: 0 };
let timer = null;
let timeLeft = 0;

function $(id) { return document.getElementById(id); }

function initUI() {
  // wire controls
  const choicesCount = $('choicesCount');
  choicesCount.value = settings.choicesCount;
  choicesCount.addEventListener('change', e => { settings.choicesCount = +e.target.value; saveSettings(settings); });

  const difficulty = $('difficulty');
  difficulty.value = settings.difficulty;
  difficulty.addEventListener('change', e => { settings.difficulty = e.target.value; saveSettings(settings); });

  const includeAcc = $('includeAccidentals');
  includeAcc.checked = settings.includeAccidentals;
  includeAcc.addEventListener('change', e => { settings.includeAccidentals = e.target.checked; saveSettings(settings); });

  const octave = $('octaveAware');
  octave.checked = settings.octaveAware;
  octave.addEventListener('change', e => { settings.octaveAware = e.target.checked; saveSettings(settings); });

  // strings toggles
  const stringSelectors = $('stringSelectors');
  stringSelectors.innerHTML = '';
  for (const s of [6,5,4,3,2,1]) {
    const btn = document.createElement('button');
    btn.textContent = 'String ' + s;
    btn.dataset.string = s;
    if (settings.strings.includes(s)) btn.classList.add('active');
    btn.addEventListener('click', () => {
      const sNum = +btn.dataset.string;
      if (settings.strings.includes(sNum)) {
        settings.strings = settings.strings.filter(x => x !== sNum);
        btn.classList.remove('active');
      } else {
        settings.strings.push(sNum);
        btn.classList.add('active');
      }
      saveSettings(settings);
    });
    stringSelectors.appendChild(btn);
  }

  $('fretMin').value = settings.fretMin;
  $('fretMax').value = settings.fretMax;
  $('fretMin').addEventListener('change', e => { settings.fretMin = Math.max(0, Math.min(24, +e.target.value)); saveSettings(settings); });
  $('fretMax').addEventListener('change', e => { settings.fretMax = Math.max(0, Math.min(24, +e.target.value)); saveSettings(settings); });

  $('timedMode').checked = settings.timedMode;
  $('timedSeconds').value = settings.timedSeconds;
  $('timedMode').addEventListener('change', e => { settings.timedMode = e.target.checked; saveSettings(settings); updateTimeDisplay(); });
  $('timedSeconds').addEventListener('change', e => { settings.timedSeconds = Math.max(10, +e.target.value); saveSettings(settings); updateTimeDisplay(); });

  $('playNoteBtn').addEventListener('click', playTargetNote);
  $('nextBtn').addEventListener('click', nextQuestion);
  $('resetBtn').addEventListener('click', resetStats);
  $('toggleSoundBtn').addEventListener('click', toggleMute);

  // keyboard input - note names A..G, # and b allowed, Enter to play
  document.addEventListener('keydown', (e) => {
    if (/^[a-gA-G]$/.test(e.key)) {
      // attempt to match a choice starting with that letter
      const letter = e.key.toUpperCase();
      const btn = Array.from(document.querySelectorAll('.choice-btn')).find(b => b.textContent.trim().startsWith(letter));
      if (btn) btn.click();
    } else if (e.key === 'Enter') {
      playTargetNote();
    } else if (e.key === ' '){
      // space to play
      e.preventDefault();
      playTargetNote();
    }
  });

  updateUI();
  nextQuestion();
  renderProgress();
}

function updateUI() {
  $('score').textContent = `${round.correct}`;
  const accuracy = round.total ? Math.round((round.correct / round.total) * 100) : 0;
  $('accuracy').textContent = `${accuracy}%`;
  $('streak').textContent = `${round.streak}`;
  $('roundInfo').textContent = `${round.total}`;
  updateTimeDisplay();
}

function updateTimeDisplay() {
  const el = $('timeLeft');
  if (settings.timedMode && timeLeft > 0) {
    el.textContent = `${timeLeft}s`;
  } else if (settings.timedMode) {
    el.textContent = `${settings.timedSeconds}s`;
  } else {
    el.textContent = '--';
  }
}

function getCandidates() {
  return generateCandidates({
    difficulty: settings.difficulty,
    includeAccidentals: settings.includeAccidentals,
    octaveAware: settings.octaveAware,
    strings: settings.strings,
    fretMin: settings.fretMin,
    fretMax: settings.fretMax
  });
}

function nextQuestion() {
  clearFeedback();
  const candidates = getCandidates();
  const { target, choices } = pickQuestion(candidates, settings.choicesCount);
  currentQuestion = target;
  currentChoices = choices;
  renderChoices(choices);
  // if timed mode, start timer when first question shows
  if (settings.timedMode && !timer) startTimer(settings.timedSeconds);
  // autoplay option: we don't autoplay by default
}

function renderChoices(choices) {
  const container = $('choicesContainer');
  container.innerHTML = '';
  for (const c of choices) {
    const btn = document.createElement('button');
    btn.className = 'choice-btn';
    btn.textContent = c.label;
    btn.dataset.id = c.id;
    btn.addEventListener('click', () => {
      handleGuess(c);
    });
    container.appendChild(btn);
  }
}

function handleGuess(choice) {
  const correct = choice.id === currentQuestion.id;
  showFeedback(correct, choice);
  // update stats
  round.total += 1;
  if (correct) {
    round.correct += 1;
    round.streak += 1;
    // visual highlight on choice
    markChoice(choice.id, 'correct');
  } else {
    round.streak = 0;
    markChoice(choice.id, 'wrong');
    // also mark correct
    markChoice(currentQuestion.id, 'correct');
  }
  updateUI();
  recordResult(settings.difficulty, correct);
  renderProgress();
  // auto next after short delay
  setTimeout(() => {
    if (!settings.timedMode || timeLeft > 0) nextQuestion();
  }, 700);
}

function markChoice(id, cls) {
  for (const btn of document.querySelectorAll('.choice-btn')) {
    if (btn.dataset.id == id) {
      btn.classList.add(cls);
    }
  }
}

function showFeedback(correct, choice) {
  const fb = $('feedback');
  if (correct) {
    fb.textContent = `Correct — ${choice.label}`;
    fb.classList.remove('muted');
    fb.classList.add('correct');
  } else {
    fb.textContent = `Incorrect — was ${currentQuestion.label}`;
    fb.classList.remove('muted');
    fb.classList.add('wrong');
  }
}

function clearFeedback() {
  const fb = $('feedback');
  fb.textContent = 'Listen & identify';
  fb.className = 'feedback muted';
}

function playTargetNote() {
  // resume audio context if suspended
  if (window.AudioContext && window.AudioContext.prototype.resume) {
    if (typeof audioCtx !== 'undefined' && audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }
  if (!currentQuestion) return;
  // use audio.playPluck
  try {
    playPluck(currentQuestion.freq, 1.2, 0.95);
  } catch (e) {
    // fallback simple tone
    playTone(currentQuestion.freq, 1.0, 0.9);
  }
}

function resetStats() {
  if (!confirm('Reset stored stats and best streaks?')) return;
  localStorage.clear();
  stats = {};
  round = { total: 0, correct: 0, streak: 0 };
  updateUI();
  renderProgress();
  alert('Stats cleared.');
}

function toggleMute() {
  settings.muted = !settings.muted;
  setMuted(settings.muted);
  saveSettings(settings);
  $('toggleSoundBtn').textContent = settings.muted ? 'Unmute' : 'Mute';
}

function startTimer(seconds) {
  timeLeft = seconds;
  timer = setInterval(() => {
    timeLeft--;
    updateTimeDisplay();
    if (timeLeft <= 0) {
      clearInterval(timer);
      timer = null;
      // round over - show results
      alert(`Time's up! Score: ${round.correct} / ${round.total} (${Math.round(round.total? round.correct/round.total*100:0)}%)`);
      // reset counters for next round
      round = { total: 0, correct: 0, streak: 0 };
      updateUI();
    }
  }, 1000);
}

function renderProgress() {
  const el = $('progressList');
  const st = loadStats();
  el.innerHTML = '';
  const difficulties = ['single','multi','full'];
  difficulties.forEach(d => {
    const div = document.createElement('div');
    const s = st[d] || { played:0, correct:0, bestStreak:0 };
    const acc = s.played ? Math.round(s.correct / s.played * 100) : 0;
    div.innerHTML = `<strong>${d}</strong>: played ${s.played} • correct ${s.correct} • accuracy ${acc}%`;
    el.appendChild(div);
  });
}

// initial setup
document.addEventListener('DOMContentLoaded', () => {
  // sync mute label
  $('toggleSoundBtn').textContent = settings.muted ? 'Unmute' : 'Mute';
  setMuted(settings.muted);
  initUI();
});