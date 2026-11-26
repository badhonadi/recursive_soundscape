# Architecture — Recursive Soundscapes

## Overview

Recursive Soundscapes is built as a Next.js 14 application using the App Router, with client-side Web Audio synthesis via Tone.js and MongoDB persistence via Mongoose.

## Data Flow

```
User Input (RecursionControls)
        ↓
RecursionParameters
        ↓
computeRecursion() [src/recursion/engine.ts]
        ↓
RecursionResult {nodes[], root, stats}
        ↓
mapRecursionToMusic() [src/music/mapper.ts]
        ↓
MusicComposition {notes[], harmony[], tempo, key, scale}
        ↓
    /         \
AudioEngine    VisualizationEngine
(Tone.js)     (Canvas 2D)
    ↓               ↓
Sound events    Visual frame
    ↓
activeNodeId → VisualizationEngine.activateNode()
        ↓
Save flow:
User clicks Save
        ↓
useCompositions.saveComposition()
        ↓
POST /api/compositions
        ↓
MongoDB (compositions collection)
```

---

## Recursion Engine (`src/recursion/engine.ts`)

Pure TypeScript computation module. No DOM, no audio, no React.

### Algorithms

Each algorithm recursively builds a tree of `RecursionNode` objects:

```typescript
interface RecursionNode {
  id: string;        // Deterministic node ID (e.g., "n-0", "n-1")
  depth: number;     // distance from root
  value: number;     // algorithm-specific scalar
  normalizedValue: number;  // 0-1, used for music mapping
  children: RecursionNode[];
  branchIndex: number;
  totalSiblings: number;
  pathFromRoot: number[];   // sequence of branch indices
}
```

**Fibonacci Tree** — additive recursion (a + b at each node), branching creates different summation paths. PRNG adds controlled variation.

**Fractal Tree** — geometric branching with angle + length. Each level scales length by `0.6 + complexity*0.15`. Golden-ratio-like length decay.

**Harmonic Series** — overtone sequence (f × 1, 2, 3, 4...). Each node stores the harmonic ratio, mapping directly to musical intervals.

**Dragon Curve** — binary paper-folding sequence. Node values are ±1 based on the mathematical paper-folding sequence, encoding turn direction.

**Sierpiński** — ternary subdivision. Area halved at each level. 3 children per node matching the 3 sub-triangles of the geometric fractal.

---

## Music Mapping Engine (`src/music/mapper.ts`)

Transforms `RecursionResult` → `MusicComposition` through deterministic musical rules.

### Scale System

7 scales defined as semitone intervals from root:
- Pentatonic Major/Minor (5-note, inherently relaxing)
- Major, Natural Minor (7-note Western scales)
- Dorian, Lydian (modal, interesting character)
- Whole-Tone (atonal, dreamy)

### Key-to-MIDI mapping

Standard chromatic mapping (C4 = MIDI 60).

### Note Generation

For each recursion node:

1. **Scale degree** = `floor(normalizedValue × scale.length × octaveRange)`
2. **Octave** = `baseOctave + floor(depth / maxDepth × octaveRange)`
3. **Instrument** = depth-relative: bass (deep) → pad → arp → bell (shallow leaf)
4. **Duration** = inversely proportional to depth: deep nodes = shorter notes
5. **Velocity** = inversely proportional to depth: deep nodes = quieter
6. **Time** = path-encoded: each branch index adds a time offset scaled by depth

### Harmony Generation

Chord progressions per algorithm, scheduled every 8 beats. Chords are voiced one octave below melody.

### Algorithm Personalities

Each algorithm has a musical profile:
- Default scale/key chosen for musical fit
- Tempo multiplier (Dragon Curve is slower, more meditative)
- Ambient drone frequency (usually the fundamental bass note)
- Note spacing factor (affects density)

---

## Audio Engine (`src/music/audioEngine.ts`)

Client-side only Tone.js synthesis system.

### Instrument Design

| Instrument | Tone.js Type | Character |
|-----------|-------------|-----------|
| **pad** | PolySynth(Synth) | Long attack (1.2s), sine wave, reverb-heavy |
| **bell** | PolySynth(Synth) (via `arpSynth`) | Triangle wave, quick attack, delay-treated accent |
| **bass** | MonoSynth | Sine + filter envelope, slow attack |
| **arp** | PolySynth(Synth) | Triangle wave, quick attack, short sustain |
| **ambient** | Oscillator | Pure sine drone, very quiet |

### Effects Chain

```
Instruments
     ↓
FeedbackDelay (8n, 30% feedback, 20% wet)
     ↓
Reverb (4s decay, 40% wet)
     ↓
Volume (master, -6dB)
     ↓
Limiter (-3dBFS)
     ↓
AudioDestination
```

### Scheduling

Notes are scheduled using Tone.js absolute times (`Tone.now() + offset`). The look-ahead is 100ms. A `requestAnimationFrame` loop updates `currentTime` for the progress bar.

### WAV Export

Uses `Tone.Offline()` to render the full composition into an `AudioBuffer` at 44.1kHz/16-bit stereo, then encodes it as a valid RIFF/WAV file entirely in JavaScript (no server round-trip).

---

## Visualization Engine (`src/visualization/engine.ts`)

Canvas 2D rendering engine. No React DOM elements per node.

### Layout Algorithms

- **Fractal Tree** — recursive angle-based layout: root at bottom, branches fan upward with angle spread controlled by complexity
- **Sierpiński** — equilateral triangle subdivision with recursive positioning
- **Fibonacci** — golden-angle ($\approx 137.508^\circ$) phyllotaxis spiral layout
- **Dragon Curve** — alternating $\pm 45^\circ$ paper-folding fractal layout
- **Harmonic Series** — radial layout: BFS-ordered nodes at radius proportional to depth, angular position proportional to subtree arc

### Rendering Pipeline

1. Clear canvas with deep space background
2. Draw radial glow behind tree
3. Recursively draw edges (back to front)
4. Recursively draw node glows + cores
5. Update and draw particles
6. Draw subtle time indicator at bottom

### Progressive Reveal Animation

Nodes appear depth-by-depth over 2 seconds using an `animProgress` (0→1) parameter. Node's reveal threshold = `depth / maxDepth × 0.8`.

### Audio Reactivity

When `activateNode(id)` is called (triggered by audio note event), the node gets a glow boost and spawns particles. Activation decays over 2 seconds.

### Color Schemes

4 schemes (aurora, ember, ocean, forest), each with:
- Depth-mapped node colors (array of 9 colors)
- Glow color (RGBA base)
- Edge color
- Particle color

---

## MongoDB Architecture (`src/lib/db.ts`)

### Connection Pooling

Uses Next.js global cache pattern to prevent connection exhaustion during hot reload:

```typescript
const cache = global.mongooseCache ?? { conn: null, promise: null };
```

Connection created once, reused across requests. 5-second timeouts for local connectivity.

### Schema

Single `compositions` collection. Indexes on `sessionId + createdAt` for fast user-scoped listing.

### Session Management

Anonymous sessions identified by a UUID stored in `localStorage`, passed as `x-session-id` header. No authentication required — clean and extensible if auth is added later.

### API Routes

| Route | Methods | Description |
|-------|---------|-------------|
| `/api/compositions` | GET, POST | List and create |
| `/api/compositions/[id]` | GET, PUT, DELETE | Single composition |
| `/api/health` | GET | DB connectivity check |

All routes validate input, sanitize strings, and return structured `ApiResponse<T>`.

---

## Frontend Architecture

### Component Tree

```
page.tsx (HomePage)
├── Header
├── aside (left) — RecursionControls
├── main
│   ├── VisualizationCanvas
│   │   └── VisualizationEngine (Canvas)
│   └── AudioPlayer
└── aside (right)
    ├── RecursionStats
    ├── SavedSoundscapes
    └── Visualization options
```

### State Management

No global state library. State lives in `HomePage` and flows down via props:

- `params` — recursion parameters
- `result` — computed RecursionResult
- `composition` — computed MusicComposition
- `audioState` — from `useAudioEngine` hook
- `compositions` — from `useCompositions` hook

### Hooks

- `useAudioEngine(composition)` — wraps AudioEngine singleton, manages play/pause/export state
- `useCompositions()` — CRUD operations against MongoDB API, manages db availability state

### Performance

- `VisualizationCanvas` dynamically imported (no SSR)
- Canvas engine uses `requestAnimationFrame` directly (not React state)
- Generation yielded via `setTimeout(0)` to prevent UI freeze
- Note count capped at 200 for performance
- Tone.js lazy-loaded client-side only
