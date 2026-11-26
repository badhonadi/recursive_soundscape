// ============================================================
// CORE TYPE DEFINITIONS
// ============================================================

// ---- Recursion Types ----

export type AlgorithmType = 'fibonacci' | 'fractal-tree' | 'harmonic-series' | 'dragon-curve' | 'sierpinski';

export interface RecursionParameters {
  algorithm: AlgorithmType;
  depth: number;          // 1-12
  branchingFactor: number; // 2-5
  seed: number;           // 1-9999
  complexity: number;     // 0-1 float
  variation: number;      // 0-1 float - controlled randomness
  angle: number;          // degrees, relevant for tree/fractal
}

export interface RecursionNode {
  id: string;
  depth: number;
  value: number;
  normalizedValue: number; // 0-1
  children: RecursionNode[];
  parent?: string;
  branchIndex: number;    // which child of parent
  totalSiblings: number;
  pathFromRoot: number[]; // sequence of branch indices
  x?: number;             // canvas position
  y?: number;
  angle?: number;
  length?: number;
}

export interface RecursionResult {
  algorithm: AlgorithmType;
  parameters: RecursionParameters;
  root: RecursionNode;
  nodes: RecursionNode[];     // flat list, BFS order
  maxDepth: number;
  totalNodes: number;
  maxValue: number;
  minValue: number;
  valueRange: number;
  depthCounts: number[];      // nodes per depth level
  executionTimeMs: number;
}

// ---- Music Types ----

export type MusicalScale = 
  | 'pentatonic-major'
  | 'pentatonic-minor'
  | 'major'
  | 'natural-minor'
  | 'dorian'
  | 'lydian'
  | 'whole-tone';

export type MusicalKey = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B' |
  'C#' | 'D#' | 'F#' | 'G#' | 'A#' |
  'Db' | 'Eb' | 'Gb' | 'Ab' | 'Bb';

export type InstrumentType = 'pad' | 'bell' | 'bass' | 'arp' | 'ambient';

export interface MusicalNote {
  pitch: string;          // e.g. "C4", "G#3"
  midi: number;           // 0-127
  duration: number;       // in seconds
  velocity: number;       // 0-1
  time: number;           // seconds from start
  instrument: InstrumentType;
  depth: number;          // which recursion depth generated this
  nodeId: string;
}

export interface HarmonyEvent {
  time: number;
  chord: string[];        // array of pitch strings
  duration: number;
  depth: number;
}

export interface MusicComposition {
  id: string;
  title: string;
  key: MusicalKey;
  scale: MusicalScale;
  tempo: number;          // BPM
  duration: number;       // total seconds
  notes: MusicalNote[];
  harmony: HarmonyEvent[];
  ambientFrequency: number; // Hz for drone/ambient
  parameters: RecursionParameters;
  createdAt: Date;
  algorithm: AlgorithmType;
  nodeCount: number;
  maxDepth: number;
}

// ---- Visualization Types ----

export interface VisualizationNode {
  id: string;
  x: number;
  y: number;
  radius: number;
  depth: number;
  value: number;
  normalizedValue: number;
  opacity: number;
  color: string;
  glowIntensity: number;
  children: string[];
  parent?: string;
  angle?: number;
  length?: number;
  isActive: boolean;      // currently playing
  activationTime?: number; // when it was activated (for decay)
}

export interface VisualizationState {
  nodes: VisualizationNode[];
  edges: Array<{ from: string; to: string; opacity: number }>;
  bounds: { width: number; height: number };
  currentTime: number;
  activeNodeIds: Set<string>;
}

// ---- Composition (MongoDB document) ----

export interface SavedComposition {
  _id?: string;
  title: string;
  algorithm: AlgorithmType;
  recursionParameters: RecursionParameters;
  musicalParameters: {
    key: MusicalKey;
    scale: MusicalScale;
    tempo: number;
    duration: number;
    ambientFrequency: number;
  };
  visualizationSettings?: {
    colorScheme: string;
    showParticles: boolean;
    animationSpeed: number;
  };
  audioMetadata?: {
    totalNotes: number;
    maxDepth: number;
    nodeCount: number;
  };
  createdAt: Date;
  updatedAt: Date;
  sessionId: string;
}

// ---- App State ----

export type AppPhase = 'idle' | 'configuring' | 'generating' | 'playing' | 'paused' | 'stopped';

export interface PlayerState {
  phase: AppPhase;
  currentTime: number;
  duration: number;
  volume: number;         // 0-1
  tempo: number;          // BPM multiplier
  isMuted: boolean;
  isLooping: boolean;
}

// ---- API Response Types ----

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface CompositionListResponse {
  compositions: SavedComposition[];
  total: number;
}
