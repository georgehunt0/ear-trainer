// storage.js
// small wrapper to persist settings and progress in localStorage
const KEY_SETTINGS = 'guitar-ear-trainer-settings-v1';
const KEY_STATS = 'guitar-ear-trainer-stats-v1';

export function saveSettings(obj) {
  try { localStorage.setItem(KEY_SETTINGS, JSON.stringify(obj)); } catch (e) {}
}

export function loadSettings() {
  try { return JSON.parse(localStorage.getItem(KEY_SETTINGS) || '{}'); } catch (e) { return {}; }
}

export function saveStats(stats) {
  try { localStorage.setItem(KEY_STATS, JSON.stringify(stats)); } catch (e) {}
}

export function loadStats() {
  try { return JSON.parse(localStorage.getItem(KEY_STATS) || '{}'); } catch (e) { return {}; }
}

// update per-difficulty stats
export function recordResult(difficulty, correct) {
  const st = loadStats();
  st[difficulty] = st[difficulty] || { played: 0, correct: 0, bestStreak: 0 };
  st[difficulty].played += 1;
  if (correct) st[difficulty].correct += 1;
  saveStats(st);
  return st;
}