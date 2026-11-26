// ============================================================
// MUSIC MAPPING ENGINE
// Transforms RecursionResult → MusicComposition
//
// MAPPING RULES:
// - recursion depth        → pitch range (deep=low, shallow=high)
// - branch count           → rhythmic complexity / note density
// - node normalizedValue   → note selection within scale
// - branch direction       → melody direction (ascending/descending)
// - depth transitions      → chord changes
// - sibling index          → rhythmic offset / syncopation
// - total node count       → composition duration
// - algorithm type         → scale/key personality
// ============================================================

import type {
  RecursionResult,
  RecursionNode,
  MusicComposition,
  MusicalNote,
  HarmonyEvent,
  MusicalScale,
  MusicalKey,
  InstrumentType,
  AlgorithmType,
} from '@/types';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

// ---- Scale definitions (semitone intervals from root) ----
const SCALES: Record<MusicalScale, number[]> = {
  'pentatonic-major': [0, 2, 4, 7, 9],
  'pentatonic-minor': [0, 3, 5, 7, 10],
  'major': [0, 2, 4, 5, 7, 9, 11],
  'natural-minor': [0, 2, 3, 5, 7, 8, 10],
  'dorian': [0, 2, 3, 5, 7, 9, 10],
  'lydian': [0, 2, 4, 6, 7, 9, 11],
  'whole-tone': [0, 2, 4, 6, 8, 10],
};

// ---- Key to MIDI root ----
const KEY_MIDI: Record<MusicalKey, number> = {
  'C': 60, 'C#': 61, 'Db': 61, 'D': 62, 'D#': 63, 'Eb': 63,
  'E': 64, 'F': 65, 'F#': 66, 'Gb': 66, 'G': 67, 'G#': 68,
  'Ab': 68, 'A': 69, 'A#': 70, 'Bb': 70, 'B': 71,
};

// ---- Chord progressions per algorithm ----
const CHORD_PROGRESSIONS: Record<AlgorithmType, number[][]> = {
  'fibonacci':       [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]],     // I-IV-V-I
  'fractal-tree':    [[0, 4, 7], [9, 12, 16], [5, 9, 12], [2, 5, 9]],     // I-vi-IV-ii
  'harmonic-series': [[0, 7, 12], [5, 9, 14], [3, 7, 12], [0, 4, 9]],    // pure 5ths
  'dragon-curve':    [[0, 3, 7], [5, 8, 12], [3, 7, 10], [0, 3, 7]],     // minor
  'sierpinski':      [[0, 4, 7, 11], [5, 9, 12, 16], [7, 11, 14, 17], [0, 4, 7, 11]], // 7th chords
};

// ---- Algorithm → musical personality ----
const ALGORITHM_MUSIC_PROFILE: Record<AlgorithmType, {
  defaultScale: MusicalScale;
  defaultKey: MusicalKey;
  baseOctave: number;
  octaveRange: number;
  tempoMultiplier: number;
  ambientFreq: number;
  noteSpacingFactor: number;
}> = {
  'fibonacci': {
    defaultScale: 'pentatonic-major',
    defaultKey: 'D',
    baseOctave: 3,
    octaveRange: 3,
    tempoMultiplier: 1.0,
    ambientFreq: 110,  // A2
    noteSpacingFactor: 0.8,
  },
  'fractal-tree': {
    defaultScale: 'lydian',
    defaultKey: 'G',
    baseOctave: 3,
    octaveRange: 3,
    tempoMultiplier: 0.85,
    ambientFreq: 98,   // G2
    noteSpacingFactor: 0.7,
  },
  'harmonic-series': {
    defaultScale: 'major',
    defaultKey: 'A',
    baseOctave: 2,
    octaveRange: 4,
    tempoMultiplier: 0.75,
    ambientFreq: 110,  // A2
    noteSpacingFactor: 0.9,
  },
  'dragon-curve': {
    defaultScale: 'dorian',
    defaultKey: 'E',
    baseOctave: 3,
    octaveRange: 2,
    tempoMultiplier: 0.7,
    ambientFreq: 82.4, // E2
    noteSpacingFactor: 1.1,
  },
  'sierpinski': {
    defaultScale: 'pentatonic-minor',
    defaultKey: 'F',
    baseOctave: 3,
    octaveRange: 3,
    tempoMultiplier: 0.9,
    ambientFreq: 87.3, // F2
    noteSpacingFactor: 0.75,
  },
};

// ---- MIDI to pitch string ----
function midiToPitch(midi: number): string {
  const octave = Math.floor(midi / 12) - 1;
  const note = NOTE_NAMES[midi % 12];
  return `${note}${octave}`;
}

// ---- Get scale note at degree ----
function getScaleNote(
  degree: number,
  scale: MusicalScale,
  rootMidi: number,
  octaveOffset: number = 0
): number {
  const intervals = SCALES[scale];
  const len = intervals.length;
  const octave = Math.floor(degree / len) + octaveOffset;
  const intervalIdx = ((degree % len) + len) % len;
  return rootMidi + intervals[intervalIdx] + octave * 12;
}

// ---- Map normalizedValue to scale degree ----
function valueToDegree(
  normalizedValue: number,
  scale: MusicalScale,
  octaveRange: number
): number {
  const intervals = SCALES[scale];
  const totalDegrees = intervals.length * octaveRange;
  return Math.floor(normalizedValue * totalDegrees);
}

// ---- Determine instrument based on depth and node type ----
function getInstrument(
  node: RecursionNode,
  maxDepth: number,
): InstrumentType {
  const relativeDepth = node.depth / maxDepth;
  if (relativeDepth < 0.15) return 'bass';
  if (relativeDepth < 0.35) return 'pad';
  if (relativeDepth > 0.8) return 'arp';
  if (node.children.length === 0) return 'bell'; // leaves
  return 'pad';
}

// ---- Note duration based on depth ----
function getNoteDuration(
  node: RecursionNode,
  maxDepth: number,
  baseTempo: number
): number {
  const beatDuration = 60 / baseTempo;
  const relativeDepth = node.depth / maxDepth;
  // Deep nodes = shorter notes (faster); shallow = longer (slower)
  const beats = relativeDepth < 0.2 ? 4 : relativeDepth < 0.5 ? 2 : relativeDepth < 0.8 ? 1 : 0.5;
  return beats * beatDuration;
}

// ---- Note velocity based on depth and position ----
function getNoteVelocity(
  node: RecursionNode,
  maxDepth: number
): number {
  const relativeDepth = node.depth / maxDepth;
  // Shallow nodes are louder (structural), deep nodes quieter (detail)
  const baseVelocity = 0.9 - relativeDepth * 0.5;
  // Leaves are slightly accented
  const leafBoost = node.children.length === 0 ? 0.1 : 0;
  return Math.min(1, Math.max(0.1, baseVelocity + leafBoost));
}

// ---- Generate melody notes ----
// Samples evenly across the entire recursion tree and unfolds them
// over a relaxing, musically paced timeline (typically 28-48 seconds).
function generateMelodyNotes(
  result: RecursionResult,
  scale: MusicalScale,
  rootMidi: number,
  profile: typeof ALGORITHM_MUSIC_PROFILE[AlgorithmType],
  baseTempo: number
): MusicalNote[] {
  const notes: MusicalNote[] = [];
  const totalNodes = result.nodes.length;
  if (totalNodes === 0) return notes;

  // Target 48-110 well-spaced notes depending on tree size for a calm, uncluttered soundscape
  const targetNotes = Math.min(totalNodes, Math.max(36, Math.round(40 + Math.sqrt(totalNodes) * 2.2)));
  const stride = totalNodes / targetNotes;
  const beatDuration = 60 / baseTempo;

  // Phrase pacing: each selected node advances on a gentle subdivided beat grid
  // with subtle syncopation from its recursive pathFromRoot
  const stepBeats = 0.5 * profile.noteSpacingFactor;
  let currentBeat = 0.5;

  for (let idx = 0; idx < targetNotes; idx++) {
    const nodeIndex = Math.min(totalNodes - 1, Math.floor(idx * stride));
    const node = result.nodes[nodeIndex];

    const degree = valueToDegree(
      node.normalizedValue,
      scale,
      profile.octaveRange
    );

    // Depth determines octave: shallow = grounded/low, mid = warm, deep = crystalline/high
    const depthRatio = node.depth / Math.max(1, result.maxDepth);
    const octaveOffset = Math.floor(depthRatio * (profile.octaveRange - 1));

    const midi = getScaleNote(degree, scale, rootMidi - 12, octaveOffset);
    const clampedMidi = Math.max(36, Math.min(96, midi));

    const instrument = getInstrument(node, result.maxDepth);
    const duration = getNoteDuration(node, result.maxDepth, baseTempo);
    const velocity = getNoteVelocity(node, result.maxDepth);

    // Subtle recursive swing from branchIndex so sibling branches weave in time
    const branchSwing = (node.branchIndex / Math.max(1, node.totalSiblings)) * 0.25;
    // Occasional breathing rest every 8 notes for relaxation
    const phraseRest = idx > 0 && idx % 8 === 0 ? 0.75 : 0;
    currentBeat += stepBeats + phraseRest;

    const time = (currentBeat + branchSwing) * beatDuration;

    notes.push({
      pitch: midiToPitch(clampedMidi),
      midi: clampedMidi,
      duration,
      velocity,
      time,
      instrument,
      depth: node.depth,
      nodeId: node.id,
    });
  }

  // Sort by time
  notes.sort((a, b) => a.time - b.time);

  return notes;
}

// ---- Generate harmony events ----
function generateHarmony(
  result: RecursionResult,
  scale: MusicalScale,
  rootMidi: number,
  algorithm: AlgorithmType,
  baseTempo: number,
  totalDuration: number
): HarmonyEvent[] {
  const harmony: HarmonyEvent[] = [];
  const progression = CHORD_PROGRESSIONS[algorithm];
  const beatDuration = 60 / baseTempo;
  const chordDuration = beatDuration * 8; // chord changes every 8 beats

  const chordCount = Math.ceil(totalDuration / chordDuration);

  for (let i = 0; i < chordCount; i++) {
    const chordIndex = i % progression.length;
    const chordIntervals = progression[chordIndex];

    const chordNotes = chordIntervals.map(interval => {
      const midi = rootMidi - 12 + interval; // one octave below melody
      return midiToPitch(Math.max(24, Math.min(108, midi)));
    });

    harmony.push({
      time: i * chordDuration,
      chord: chordNotes,
      duration: chordDuration,
      depth: 0,
    });
  }

  return harmony;
}

// ---- Main mapping function ----
export function mapRecursionToMusic(
  result: RecursionResult,
  overrideScale?: MusicalScale,
  overrideKey?: MusicalKey,
  overrideTempo?: number
): MusicComposition {
  const profile = ALGORITHM_MUSIC_PROFILE[result.algorithm];
  const scale = overrideScale ?? profile.defaultScale;
  const key = overrideKey ?? profile.defaultKey;
  const baseTempo = Math.round(
    (overrideTempo ?? 72) * profile.tempoMultiplier
  );
  const rootMidi = KEY_MIDI[key];

  // Generate melody notes from recursion nodes
  const notes = generateMelodyNotes(result, scale, rootMidi, profile, baseTempo);

  let maxEnd = 0;
  for (const n of notes) {
    const end = n.time + n.duration;
    if (end > maxEnd) maxEnd = end;
  }
  const totalDuration = notes.length > 0 ? maxEnd + 4 : 30;

  // Generate harmony
  const harmony = generateHarmony(
    result, scale, rootMidi,
    result.algorithm, baseTempo, totalDuration
  );

  const title = generateTitle(result.algorithm, result.parameters.seed, key);

  return {
    id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `comp-${Date.now()}`,
    title,
    key,
    scale,
    tempo: baseTempo,
    duration: totalDuration,
    notes,
    harmony,
    ambientFrequency: profile.ambientFreq,
    parameters: result.parameters,
    createdAt: new Date(),
    algorithm: result.algorithm,
    nodeCount: result.totalNodes,
    maxDepth: result.maxDepth,
  };
}

function generateTitle(
  algorithm: AlgorithmType,
  seed: number,
  key: MusicalKey
): string {
  const adjectives = ['Luminous', 'Ethereal', 'Cascading', 'Infinite', 'Harmonic', 'Drifting', 'Celestial'];
  const nouns = ['Branches', 'Echoes', 'Depths', 'Spirals', 'Waves', 'Patterns', 'Fractals'];
  const adj = adjectives[seed % adjectives.length];
  const noun = nouns[(seed * 7) % nouns.length];
  return `${adj} ${noun} in ${key}`;
}

export { ALGORITHM_MUSIC_PROFILE, SCALES, KEY_MIDI, midiToPitch };
