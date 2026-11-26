// ============================================================
// RECURSION ENGINE
// Pure computation — no DOM, no audio, no React
// Returns structured RecursionResult consumed by both
// the visualization and music engines.
// ============================================================

import type {
  RecursionNode,
  RecursionParameters,
  RecursionResult,
  AlgorithmType,
} from '@/types';

// ---- Safe node limit to prevent exponential OOM / UI freeze ----
const MAX_NODES = 1500;

interface IdCounter {
  next: number;
}

// ---- Deterministic seeded PRNG (Mulberry32) ----
function mulberry32(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Fibonacci Recursion ----
// Each node's value is sum of its two "parent" values (like fib sequence)
// Depth controls levels, branching factor controls children per node
function buildFibonacciTree(
  depth: number,
  maxDepth: number,
  branchingFactor: number,
  a: number,
  b: number,
  parentId: string | undefined,
  branchIndex: number,
  totalSiblings: number,
  pathFromRoot: number[],
  rand: () => number,
  variation: number,
  allNodes: RecursionNode[],
  idCounter: IdCounter
): RecursionNode {
  const id = `n-${idCounter.next++}`;
  const value = a + b;
  const noiseValue = value * (1 + (rand() - 0.5) * variation * 0.3);

  const node: RecursionNode = {
    id,
    depth,
    value: noiseValue,
    normalizedValue: 0, // set after all nodes built
    children: [],
    parent: parentId,
    branchIndex,
    totalSiblings,
    pathFromRoot,
  };
  allNodes.push(node);

  if (depth < maxDepth && allNodes.length < MAX_NODES) {
    const childCount = Math.max(2, Math.min(branchingFactor, 5));
    for (let i = 0; i < childCount; i++) {
      if (allNodes.length >= MAX_NODES) break;
      // Each branch produces slightly different fibonacci-like sequences
      const childA = i === 0 ? a : b;
      const childB = i === 0 ? b : a + b * (i * 0.5 + 0.5);
      const child = buildFibonacciTree(
        depth + 1,
        maxDepth,
        branchingFactor,
        childA,
        childB,
        id,
        i,
        childCount,
        pathFromRoot.concat(i),
        rand,
        variation,
        allNodes,
        idCounter
      );
      node.children.push(child);
    }
  }

  return node;
}

// ---- Fractal Tree (L-system inspired) ----
// Each node represents a branch; angle & length determine visuals
// Values encode the geometric progression
function buildFractalTree(
  depth: number,
  maxDepth: number,
  branchingFactor: number,
  angle: number,
  length: number,
  parentId: string | undefined,
  branchIndex: number,
  totalSiblings: number,
  pathFromRoot: number[],
  rand: () => number,
  variation: number,
  complexity: number,
  allNodes: RecursionNode[],
  idCounter: IdCounter
): RecursionNode {
  const id = `n-${idCounter.next++}`;
  // Length ratio decreases with depth (golden ratio-ish)
  const lengthRatio = 0.6 + complexity * 0.15;
  const childLength = length * lengthRatio;
  // Value encodes depth + branch position
  const value = length * Math.cos(angle * Math.PI / 180) + 1;
  const noiseValue = value * (1 + (rand() - 0.5) * variation * 0.2);

  const node: RecursionNode = {
    id,
    depth,
    value: Math.abs(noiseValue),
    normalizedValue: 0,
    children: [],
    parent: parentId,
    branchIndex,
    totalSiblings,
    pathFromRoot,
    angle,
    length: childLength,
  };
  allNodes.push(node);

  if (depth < maxDepth && allNodes.length < MAX_NODES) {
    const childCount = Math.max(2, Math.min(branchingFactor, 4));
    const spread = 25 + complexity * 30; // degrees
    for (let i = 0; i < childCount; i++) {
      if (allNodes.length >= MAX_NODES) break;
      const childAngle = angle + spread * (i - (childCount - 1) / 2) + (rand() - 0.5) * variation * 20;
      const child = buildFractalTree(
        depth + 1,
        maxDepth,
        branchingFactor,
        childAngle,
        childLength,
        id,
        i,
        childCount,
        pathFromRoot.concat(i),
        rand,
        variation,
        complexity,
        allNodes,
        idCounter
      );
      node.children.push(child);
    }
  }

  return node;
}

// ---- Harmonic Series Recursion ----
// Based on overtone series: f, 2f, 3f, 4f...
// Branching factor determines harmonic divisions
function buildHarmonicTree(
  depth: number,
  maxDepth: number,
  branchingFactor: number,
  fundamental: number,
  harmonic: number,
  parentId: string | undefined,
  branchIndex: number,
  totalSiblings: number,
  pathFromRoot: number[],
  rand: () => number,
  variation: number,
  allNodes: RecursionNode[],
  idCounter: IdCounter
): RecursionNode {
  const id = `n-${idCounter.next++}`;
  // Value = current harmonic frequency / fundamental (ratio)
  const value = fundamental * harmonic;
  const noiseValue = value * (1 + (rand() - 0.5) * variation * 0.15);

  const node: RecursionNode = {
    id,
    depth,
    value: noiseValue,
    normalizedValue: 0,
    children: [],
    parent: parentId,
    branchIndex,
    totalSiblings,
    pathFromRoot,
  };
  allNodes.push(node);

  if (depth < maxDepth && allNodes.length < MAX_NODES) {
    const childCount = Math.max(2, Math.min(branchingFactor, 5));
    for (let i = 0; i < childCount; i++) {
      if (allNodes.length >= MAX_NODES) break;
      // Each child adds one more harmonic overtone
      const childHarmonic = harmonic + i + 1;
      const child = buildHarmonicTree(
        depth + 1,
        maxDepth,
        branchingFactor,
        fundamental,
        childHarmonic,
        id,
        i,
        childCount,
        pathFromRoot.concat(i),
        rand,
        variation,
        allNodes,
        idCounter
      );
      node.children.push(child);
    }
  }

  return node;
}

// ---- Dragon Curve Recursion ----
// Based on paper folding sequence / dragon curve L-system
// Turn directions (L/R) encode musical left/right movement
function buildDragonCurve(
  depth: number,
  maxDepth: number,
  turnAccum: number,
  parentId: string | undefined,
  branchIndex: number,
  totalSiblings: number,
  pathFromRoot: number[],
  rand: () => number,
  variation: number,
  allNodes: RecursionNode[],
  idCounter: IdCounter
): RecursionNode {
  const id = `n-${idCounter.next++}`;
  // Dragon curve: paper folding sequence + accumulated turn direction creates melodic contour
  const dragonValue = paperFoldingSequence(depth + branchIndex + turnAccum);
  const contourValue = turnAccum + dragonValue * 1.5 + depth * 0.35;
  const noiseValue = contourValue * (1 + (rand() - 0.5) * variation * 0.2);

  const node: RecursionNode = {
    id,
    depth,
    value: noiseValue,
    normalizedValue: 0,
    children: [],
    parent: parentId,
    branchIndex,
    totalSiblings,
    pathFromRoot,
  };
  allNodes.push(node);

  if (depth < maxDepth && allNodes.length < MAX_NODES) {
    // Dragon curve is binary: left (+1) and right (-1) folds
    for (let i = 0; i < 2; i++) {
      if (allNodes.length >= MAX_NODES) break;
      const nextTurn = turnAccum + (i === 0 ? 1 : -1) * dragonValue;
      const child = buildDragonCurve(
        depth + 1,
        maxDepth,
        nextTurn,
        id,
        i,
        2,
        pathFromRoot.concat(i),
        rand,
        variation,
        allNodes,
        idCounter
      );
      node.children.push(child);
    }
  }

  return node;
}

function paperFoldingSequence(n: number): number {
  // Returns the nth value in the paper folding sequence
  // 1,1,0,1,1,0,0,1,1,1,0,0,1,0,0,...
  if (n <= 0) return 1;
  let pos = n;
  while (pos % 2 === 0) pos /= 2;
  return ((((pos - 1) / 2) % 2) === 0) ? 1 : -1;
}

// ---- Sierpinski Recursion ----
// Triangle subdivision: each triangle spawns 3 sub-triangles
// Values encode area ratios and position
function buildSierpinskiTree(
  depth: number,
  maxDepth: number,
  area: number,
  position: number, // 0=left, 1=right, 2=top
  parentId: string | undefined,
  branchIndex: number,
  totalSiblings: number,
  pathFromRoot: number[],
  rand: () => number,
  variation: number,
  allNodes: RecursionNode[],
  idCounter: IdCounter
): RecursionNode {
  const id = `n-${idCounter.next++}`;
  // Each recursive step halves the area
  const childArea = area * 0.25;
  const noiseValue = area * (1 + (rand() - 0.5) * variation * 0.1);

  const node: RecursionNode = {
    id,
    depth,
    value: noiseValue,
    normalizedValue: 0,
    children: [],
    parent: parentId,
    branchIndex,
    totalSiblings,
    pathFromRoot,
  };
  allNodes.push(node);

  if (depth < maxDepth && allNodes.length < MAX_NODES) {
    // 3 children: left, right, top sub-triangle
    for (let i = 0; i < 3; i++) {
      if (allNodes.length >= MAX_NODES) break;
      const child = buildSierpinskiTree(
        depth + 1,
        maxDepth,
        childArea,
        i,
        id,
        i,
        3,
        pathFromRoot.concat(i),
        rand,
        variation,
        allNodes,
        idCounter
      );
      node.children.push(child);
    }
  }

  return node;
}

// ---- Normalize values ----
function normalizeNodes(nodes: RecursionNode[], minVal: number, maxVal: number): void {
  const range = maxVal - minVal || 1;
  for (const node of nodes) {
    node.normalizedValue = (node.value - minVal) / range;
  }
}

// ---- Main computation function ----
export function computeRecursion(params: RecursionParameters): RecursionResult {
  const startTime = performance.now();
  const { algorithm, depth, branchingFactor, seed, complexity, variation, angle } = params;

  const rand = mulberry32(seed * 1000 + depth * 7 + branchingFactor * 13);
  const allNodes: RecursionNode[] = [];
  const idCounter: IdCounter = { next: 0 };

  let root: RecursionNode;

  switch (algorithm) {
    case 'fibonacci':
      root = buildFibonacciTree(
        0, depth, branchingFactor,
        1, 1,
        undefined, 0, 1, [],
        rand, variation, allNodes, idCounter
      );
      break;

    case 'fractal-tree':
      root = buildFractalTree(
        0, depth, branchingFactor,
        angle, 100,
        undefined, 0, 1, [],
        rand, variation, complexity, allNodes, idCounter
      );
      break;

    case 'harmonic-series':
      root = buildHarmonicTree(
        0, depth, branchingFactor,
        110, 1, // A2 = 110 Hz fundamental
        undefined, 0, 1, [],
        rand, variation, allNodes, idCounter
      );
      break;

    case 'dragon-curve':
      root = buildDragonCurve(
        0, Math.min(depth, 10), 0,
        undefined, 0, 1, [],
        rand, variation, allNodes, idCounter
      );
      break;

    case 'sierpinski':
      root = buildSierpinskiTree(
        0, depth, 10000, 0,
        undefined, 0, 1, [],
        rand, variation, allNodes, idCounter
      );
      break;

    default:
      root = buildFibonacciTree(
        0, depth, branchingFactor,
        1, 1,
        undefined, 0, 1, [],
        rand, variation, allNodes, idCounter
      );
  }

  // Compute stats safely without spread-operator stack limits
  let maxValue = -Infinity;
  let minValue = Infinity;
  let actualMaxDepth = 0;
  for (const node of allNodes) {
    if (node.value > maxValue) maxValue = node.value;
    if (node.value < minValue) minValue = node.value;
    if (node.depth > actualMaxDepth) actualMaxDepth = node.depth;
  }

  normalizeNodes(allNodes, minValue, maxValue);

  const depthCounts: number[] = [];
  for (const node of allNodes) {
    depthCounts[node.depth] = (depthCounts[node.depth] || 0) + 1;
  }

  const executionTimeMs = performance.now() - startTime;

  return {
    algorithm,
    parameters: params,
    root,
    nodes: allNodes,
    maxDepth: Math.max(1, actualMaxDepth),
    totalNodes: allNodes.length,
    maxValue,
    minValue,
    valueRange: maxValue - minValue,
    depthCounts,
    executionTimeMs,
  };
}

// ---- Default parameters per algorithm ----
export const DEFAULT_PARAMETERS: Record<AlgorithmType, RecursionParameters> = {
  'fibonacci': {
    algorithm: 'fibonacci',
    depth: 6,
    branchingFactor: 2,
    seed: 42,
    complexity: 0.5,
    variation: 0.2,
    angle: 30,
  },
  'fractal-tree': {
    algorithm: 'fractal-tree',
    depth: 7,
    branchingFactor: 2,
    seed: 137,
    complexity: 0.6,
    variation: 0.15,
    angle: 35,
  },
  'harmonic-series': {
    algorithm: 'harmonic-series',
    depth: 5,
    branchingFactor: 3,
    seed: 528,
    complexity: 0.4,
    variation: 0.1,
    angle: 30,
  },
  'dragon-curve': {
    algorithm: 'dragon-curve',
    depth: 8,
    branchingFactor: 2,
    seed: 1618,
    complexity: 0.5,
    variation: 0.05,
    angle: 90,
  },
  'sierpinski': {
    algorithm: 'sierpinski',
    depth: 5,
    branchingFactor: 3,
    seed: 314,
    complexity: 0.6,
    variation: 0.08,
    angle: 60,
  },
};

export const ALGORITHM_INFO: Record<AlgorithmType, { name: string; description: string; icon: string }> = {
  'fibonacci': {
    name: 'Fibonacci Tree',
    description: 'Branching sums create ever-growing melodic sequences, mapping additive growth to ascending harmony.',
    icon: '🌿',
  },
  'fractal-tree': {
    name: 'Fractal Tree',
    description: 'Self-similar branching patterns generate layered arpeggios and recursive motifs.',
    icon: '🌲',
  },
  'harmonic-series': {
    name: 'Harmonic Series',
    description: 'Overtone relationships from physics directly become chord voicings and timbral richness.',
    icon: '〰️',
  },
  'dragon-curve': {
    name: 'Dragon Curve',
    description: 'Paper-folding turns become melodic direction shifts, creating meditative wandering phrases.',
    icon: '🐉',
  },
  'sierpinski': {
    name: 'Sierpiński Triangle',
    description: 'Fractal self-similarity creates repeating rhythmic patterns at multiple time scales.',
    icon: '△',
  },
};
