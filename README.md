# Recursive Soundscapes

> **Turn a recursive function into a relaxing musical experience.**
> 
> *Hackathon entry for "Recursive Soundscapes" — where mathematics becomes music.*

---

## 🌊 Concept

Recursive Soundscapes is an immersive creative-coding application that transforms the behaviour of real recursive algorithms into relaxing, procedurally generated musical compositions. Every note, chord, and rhythm is computed directly from the structure of the recursive tree — not randomly, but deterministically, through carefully designed musical mappings.

The core thesis: **recursion has natural musical structure**. Branching depth maps to pitch range. Node density maps to rhythm. Sibling relationships map to harmony. Watch the fractal grow and hear it simultaneously unfold into sound.

---

## 🎵 Features

| Feature | Description |
|---------|-------------|
| **5 Recursive Algorithms** | Fibonacci, Fractal Tree, Harmonic Series, Dragon Curve, Sierpiński |
| **Real-time Visualization** | Animated Canvas rendering of the full recursive tree |
| **Procedural Music** | Multi-layer synthesis: melody, harmony, bass, arp, ambient drone |
| **Audio Controls** | Play, Pause, Stop, Volume, Mute |
| **WAV Export** | Full offline rendering and download of the composition |
| **MongoDB Persistence** | Save, retrieve and reload compositions with all parameters |
| **Deterministic** | Same seed + same parameters = identical composition every time |
| **Relaxing Defaults** | Pentatonic scales, consonant chords, slow tempos by default |

---

## 🧬 Recursive Algorithms

### 1. Fibonacci Tree
Classic additive recursion. Each node's value is the sum of its parent values, creating ever-growing sequences. Maps beautifully to ascending melodic phrases with harmonic convergence.

### 2. Fractal Tree  
L-system inspired branching. Each branch divides by an angle, creating self-similar structures. The golden-ratio length decay maps to pitch decay, giving a sense of natural scale.

### 3. Harmonic Series
Rooted in physics: overtone relationships (f, 2f, 3f, 4f...). Each recursive level adds a harmonic overtone. Maps directly to chord voicings — the recursion *is* the music theory.

### 4. Dragon Curve
Paper-folding sequence (binary recursion). Turn directions (L/R) encode melodic direction: left = descend, right = ascend. Creates meditative wandering phrases.

### 5. Sierpiński Triangle  
Ternary fractal subdivision. Area ratios map to note velocities. Self-similarity at multiple scales creates repeating rhythmic patterns at different time horizons.

---

## 🎼 Recursion → Music Mapping

| Recursion Property | Musical Property |
|-------------------|-----------------|
| **node depth** | pitch octave (deep = low, shallow = high) |
| **normalizedValue** | scale degree selection within octave |
| **branching factor** | rhythmic complexity / children per beat group |
| **sibling index** | timing offset / syncopation |
| **depth level** | instrument type (bass → pad → arp → bell) |
| **leaf nodes** | accented bell notes |
| **depth transitions** | chord changes (I → IV → V → I) |
| **path from root** | temporal position in composition |
| **algorithm type** | scale/key personality and tempo multiplier |

---

## 🏗️ Architecture

```
src/
  app/              # Next.js App Router
    api/
      compositions/ # CRUD API routes
      health/       # DB health check
    page.tsx         # Main application page
    layout.tsx
    globals.css
  
  components/       # React components
    VisualizationCanvas.tsx   # Canvas visualization
    AudioPlayer.tsx           # Playback controls
    RecursionControls.tsx     # Parameter controls
    RecursionStats.tsx        # Stats + mapping display
    SavedSoundscapes.tsx      # Library panel
  
  recursion/        # Core recursion engine
    engine.ts       # 5 algorithms, pure computation
  
  music/            # Audio system
    mapper.ts       # Recursion → Music mapping
    audioEngine.ts  # Tone.js synthesis + WAV export
  
  visualization/    # Canvas rendering
    engine.ts       # 2D canvas visualization engine
  
  hooks/            # React hooks
    useAudioEngine.ts   # Audio state management
    useCompositions.ts  # MongoDB CRUD
  
  lib/              # Utilities
    db.ts           # MongoDB/Mongoose connection
    utils.ts        # Helper functions
  
  types/            # TypeScript types
    index.ts
```

---

## 🗄️ MongoDB Schema

### Collection: `compositions`

```typescript
{
  title: string,                      // "Luminous Branches in D"
  algorithm: string,                  // "fibonacci" | "fractal-tree" | ...
  recursionParameters: {
    depth: number,                    // 1-12
    branchingFactor: number,          // 2-5
    seed: number,                     // 1-9999
    complexity: number,               // 0-1
    variation: number,                // 0-1
    angle: number,                    // degrees
  },
  musicalParameters: {
    key: string,                      // "D", "G#", etc.
    scale: string,                    // "pentatonic-major", etc.
    tempo: number,                    // BPM
    duration: number,                 // seconds
    ambientFrequency: number,         // Hz for drone
  },
  visualizationSettings: {
    colorScheme: string,              // "aurora" | "ember" | "ocean" | "forest"
    showParticles: boolean,
    animationSpeed: number,
  },
  audioMetadata: {
    totalNotes: number,
    maxDepth: number,
    nodeCount: number,
  },
  sessionId: string,                  // anonymous session identifier
  createdAt: Date,
  updatedAt: Date,
}
```

---

## 🚀 Local Installation

### Prerequisites

- **Node.js** 18+ and npm
- **MongoDB** (local or Atlas)

### 1. Install MongoDB (if not installed)

**Windows:**
```bash
# Download from: https://www.mongodb.com/try/download/community
# Or use MongoDB Atlas (free tier) for a cloud connection
```

**macOS:**
```bash
brew tap mongodb/brew
brew install mongodb-community
brew services start mongodb-community
```

**Linux:**
```bash
sudo apt-get install -y mongodb
sudo systemctl start mongodb
```

### 2. Clone and install

```bash
cd "Recursive Soundscape"
npm install
```

### 3. Configure environment

```bash
# Copy the example env file
cp .env.example .env.local

# Edit .env.local — set your MongoDB URI
# Local:  MONGODB_URI=mongodb://localhost:27017/recursive-soundscapes
# Atlas:  MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/recursive-soundscapes
```

### 4. Run

```bash
npm run dev
```

Open **http://localhost:3000** 🎵

---

## 🎮 How to Use

1. **Choose Algorithm** — Select from 5 recursive algorithms in the left sidebar
2. **Configure Parameters** — Adjust depth, branching, seed, complexity
3. **Set Musical Style** — Choose key, scale, and tempo
4. **Click "Generate Soundscape"** — Watch the tree build and the composition form
5. **Press Play** — Hear your recursion become music
6. **Save** — Click the Save button to store in MongoDB
7. **Export WAV** — Click WAV to download the full composition

---

## 🎛️ Performance Considerations

- **Computation**: Recursion computed synchronously but yielded via `setTimeout(0)` to unblock UI
- **Rendering**: Canvas 2D with `requestAnimationFrame`, no React DOM elements per node
- **Audio**: Tone.js OfflineContext for WAV rendering, scheduled events for playback
- **Notes limit**: Capped at 200 melody notes to prevent performance degradation
- **Memoization**: Result cached in state; recomputed only on explicit generate
- **Bundle**: Tone.js lazy-loaded client-side only (no SSR)

---

## AI Coding Agent Transparency

AI coding agents were used during development of this project.

The chronological prompt log and corresponding agent responses are available in:

[`docs/AI_PROMPT_LOG.md`](docs/AI_PROMPT_LOG.md)

> **Transparency Note:** Prompts 003–005 and all subsequent interactions (starting from Prompt 006) include complete prompt text (and complete verbatim agent responses from Prompt 006 onward). Earlier historical records from initial project creation — specifically the remainder of Prompt 001 beyond its opening lines, Prompt 002, and verbatim agent responses for Prompts 001–005 — are not available in the current workspace and are explicitly marked as missing/summarized in [`docs/AI_PROMPT_LOG.md`](docs/AI_PROMPT_LOG.md).

---

## 📐 Architecture Deep Dive

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for detailed technical documentation.

---

## 🔧 Available Scripts

```bash
npm run dev        # Start development server
npm run build      # Build for production
npm run start      # Start production server
npm run lint       # Run ESLint
npm run type-check # TypeScript type checking
```

---

## 🌐 Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `MONGODB_URI` | MongoDB connection string | `mongodb://localhost:27017/recursive-soundscapes` |
| `MONGODB_DB` | Database name | `recursive-soundscapes` |

---

## ⚠️ Notes

- Audio requires a user gesture (click) to start — browser security requirement
- WAV export uses OfflineContext rendering — may take 5-30 seconds depending on composition length
- If MongoDB is unavailable, the app still works; saving/loading is disabled with a clear warning
- All music synthesis happens in the browser — no server-side audio

---

*Built for the "Recursive Soundscapes" hackathon.*
