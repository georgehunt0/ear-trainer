// notes.js
// Exports utilities to generate notes and fretboard mapping
export const STANDARD_TUNING = [
  { string: 6, name: 'E2' }, // low E (string 6)
  { string: 5, name: 'A2' },
  { string: 4, name: 'D3' },
  { string: 3, name: 'G3' },
  { string: 2, name: 'B3' },
  { string: 1, name: 'E4' }  // high E (string 1)
];

const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOTE_NAMES_FLAT  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

// convert note name with octave to midi number: C0 = 12
export function noteNameToMidi(note) {
  const m = note.match(/^([A-G])([#b]?)(-?\d+)$/);
  if (!m) throw new Error('Invalid note: ' + note);
  let [_, letter, acc, octave] = m;
  octave = parseInt(octave, 10);
  const names = NOTE_NAMES_SHARP;
  // find index of letter+acc in sharp/flat maps
  let idx = names.findIndex(n => n === letter + (acc || ''));
  if (idx === -1) {
    // try flat map
    idx = NOTE_NAMES_FLAT.findIndex(n => n === letter + (acc || ''));
  }
  const midi = 12 + idx + octave * 12;
  return midi;
}

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToName(midi, preferSharps = true) {
  const octave = Math.floor(midi / 12) - 1;
  const idx = midi % 12;
  const name = (preferSharps ? NOTE_NAMES_SHARP : NOTE_NAMES_FLAT)[idx];
  return `${name}${octave}`;
}

// Build the fretboard: returns [{string, fret, midi, name, freq}, ...]
export function buildFretboard(tuning = STANDARD_TUNING, maxFret = 12, useSharps = true) {
  const board = [];
  for (const s of tuning) {
    const baseMidi = noteNameToMidi(s.name);
    for (let fret = 0; fret <= maxFret; fret++) {
      const midi = baseMidi + fret;
      const nameWithOct = midiToName(midi, useSharps);
      board.push({
        string: s.string,
        fret,
        midi,
        nameWithOct,
        name: nameWithOct.replace(/\d+/, ''), // note name without octave
        freq: midiToFreq(midi)
      });
    }
  }
  return board;
}

// Generate candidate notes based on settings:
// settings: { difficulty: 'single'|'multi'|'full', includeAccidentals, octaveAware, strings: [1..6], fretMin, fretMax }
export function generateCandidates(settings) {
  const { difficulty, includeAccidentals, octaveAware, strings, fretMin, fretMax } = settings;
  let maxFret = Math.max(fretMax, fretMin);
  const board = buildFretboard(STANDARD_TUNING, maxFret, includeAccidentals);
  // filter by fret range
  let pool = board.filter(n => n.fret >= fretMin && n.fret <= fretMax);
  // filter by strings selection if provided
  if (Array.isArray(strings) && strings.length > 0) {
    pool = pool.filter(n => strings.includes(n.string));
  } else {
    // difficulty implied constraints:
    if (difficulty === 'single') {
      // choose one picked string (default string 1 high E)
      pool = pool.filter(n => n.string === 1);
    } else if (difficulty === 'multi') {
      // keep only strings 1-3 or 2-4 range to avoid full fretboard; we choose 1-4
      pool = pool.filter(n => n.string >= 1 && n.string <= 4);
    } // full => no extra filter
  }
  // If accidentals not allowed, filter out sharps/flats
  if (!includeAccidentals) {
    pool = pool.filter(n => !n.nameWithOct.includes('#') && !n.nameWithOct.includes('b'));
  }
  // Map to displayable items depending on octave awareness:
  if (octaveAware) {
    // keep as distinct midi names (C4 vs C5)
    return pool.map(p => ({ id: p.midi, label: p.nameWithOct, midi: p.midi, freq: p.freq, string: p.string, fret: p.fret }));
  } else {
    // collapse all octaves to name only, prefer the first occurrence for freq
    const map = new Map();
    for (const p of pool) {
      const key = p.name; // name without octave
      if (!map.has(key)) {
        map.set(key, { id: key, label: key, midi: p.midi, freq: p.freq, string: p.string, fret: p.fret });
      }
    }
    return Array.from(map.values());
  }
}

// Choose the target note and generate choices array
export function pickQuestion(candidates, choicesCount = 6) {
  if (!candidates || candidates.length === 0) throw new Error('No candidates to choose from');
  // target
  const target = candidates[Math.floor(Math.random() * candidates.length)];
  // Build choices (unique labels)
  const pool = candidates.slice();
  // Ensure target present
  const choices = [target];
  // Shuffle and pick additional unique labels
  shuffleArray(pool);
  for (const p of pool) {
    if (choices.length >= choicesCount) break;
    // avoid same label (when octaveAware=false, id may be label)
    if (p.id === target.id) continue;
    if (!choices.find(c => c.id === p.id)) choices.push(p);
  }
  // If not enough unique options, duplicate won't happen but we guard:
  while (choices.length < choicesCount) {
    choices.push(pool[Math.floor(Math.random() * pool.length)]);
  }
  // Shuffle final choices
  shuffleArray(choices);
  return { target, choices };
}

// simple Fisher-Yates shuffle
export function shuffleArray(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
}