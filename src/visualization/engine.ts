// ============================================================
// CANVAS VISUALIZATION ENGINE
// High-performance Canvas 2D recursive tree visualization
// Optimized with offscreen glow sprites, O(1) node/note maps,
// zero per-frame gradient/array allocations, and in-place particles.
// ============================================================

import type { RecursionResult, RecursionNode, MusicComposition, MusicalNote } from '@/types';

export interface VisualizationConfig {
  width: number;
  height: number;
  colorScheme: 'aurora' | 'ember' | 'ocean' | 'forest';
  showParticles: boolean;
  animationSpeed: number;
}

interface DrawNode {
  id: string;
  x: number;
  y: number;
  radius: number;
  depth: number;
  normalizedValue: number;
  color: string;
  children: DrawNode[];
  angle: number;
  length: number;
  fromX?: number;
  fromY?: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  radius: number;
  color: string;
}

const MAX_PARTICLES = 240;
const ACTIVE_DURATION_MS = 1800;

const COLOR_SCHEMES = {
  aurora: {
    depths: [
      '#00d4ff', '#00b4ff', '#0088ff',
      '#5c4dff', '#8b5cf6', '#a855f7',
      '#d946ef', '#ec4899', '#f472b6',
    ],
    glow: 'rgba(0, 212, 255, ',
    particle: '#00d4ff',
    edge: 'rgba(0, 180, 255, 0.8)',
  },
  ember: {
    depths: [
      '#ff6b35', '#f7931e', '#ffd700',
      '#ff4500', '#dc143c', '#8b0000',
      '#ff69b4', '#daa520', '#cd853f',
    ],
    glow: 'rgba(255, 107, 53, ',
    particle: '#ffd700',
    edge: 'rgba(255, 165, 0, 0.8)',
  },
  ocean: {
    depths: [
      '#00ffcc', '#00e6a8', '#00ccaa',
      '#0099cc', '#0077aa', '#005577',
      '#00ff99', '#33ccff', '#66eecc',
    ],
    glow: 'rgba(0, 255, 204, ',
    particle: '#00ffcc',
    edge: 'rgba(0, 200, 170, 0.8)',
  },
  forest: {
    depths: [
      '#90ee90', '#228b22', '#006400',
      '#32cd32', '#7cfc00', '#adff2f',
      '#9acd32', '#66cdaa', '#3cb371',
    ],
    glow: 'rgba(144, 238, 144, ',
    particle: '#90ee90',
    edge: 'rgba(50, 205, 50, 0.8)',
  },
};

export interface HoveredNodeInfo {
  id: string;
  depth: number;
  normalizedValue: number;
  x: number;
  y: number;
  pitch?: string;
  instrument?: string;
}

export class VisualizationEngine {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private rafId: number | null = null;
  private drawNodes: DrawNode[] = [];
  private flatNodes: DrawNode[] = [];
  private nodeMap: Map<string, DrawNode> = new Map();
  private noteMap: Map<string, MusicalNote> = new Map();
  private particles: Particle[] = [];
  private config: VisualizationConfig;
  private activeNodes: Map<string, number> = new Map();
  private hoveredNodeId: string | null = null;
  private dpr: number = 1;
  private startTime: number = 0;
  private animProgress: number = 0;
  private isBuilding: boolean = false;
  private buildDuration: number = 1800;
  private result: RecursionResult | null = null;
  private composition: MusicComposition | null = null;
  private scheme: typeof COLOR_SCHEMES['aurora'];

  // Cached gradients & offscreen glow sprites
  private cachedBgGrad: CanvasGradient | null = null;
  private cachedTimeGrad: CanvasGradient | null = null;
  private cachedGradWidth = 0;
  private cachedGradHeight = 0;
  private idleGlowSprite: HTMLCanvasElement | null = null;
  private activeGlowSprite: HTMLCanvasElement | null = null;
  private spriteScheme: string | null = null;
  private isHidden = false;

  constructor(config: VisualizationConfig) {
    this.config = config;
    this.scheme = COLOR_SCHEMES[config.colorScheme];
    this.startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  private handleVisibilityChange = (): void => {
    this.isHidden = document.hidden;
    if (!this.isHidden && this.canvas && this.rafId === null) {
      this.startRender();
    }
  };

  attach(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.invalidateGradients();
    this.ensureGlowSprites();
    if (typeof document !== 'undefined') {
      this.isHidden = document.hidden;
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    this.startRender();
  }

  detach(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    this.canvas = null;
    this.ctx = null;
    this.cachedBgGrad = null;
    this.cachedTimeGrad = null;
  }

  loadResult(result: RecursionResult, composition?: MusicComposition): void {
    this.result = result;
    this.composition = composition ?? null;

    this.noteMap.clear();
    if (composition) {
      for (const note of composition.notes) {
        if (!this.noteMap.has(note.nodeId)) {
          this.noteMap.set(note.nodeId, note);
        }
      }
    }

    this.rebuildTree(result);
    this.particles.length = 0;
    this.activeNodes.clear();
    this.startTime = performance.now();
    this.isBuilding = true;
    this.animProgress = 0;
  }

  private rebuildTree(result: RecursionResult): void {
    this.drawNodes = this.buildDrawTree(result);
    this.flatNodes = [];
    this.nodeMap.clear();

    // Flatten back-to-front (children before parent) so draw() is a non-recursive loop
    const collect = (node: DrawNode) => {
      for (let i = 0; i < node.children.length; i++) {
        collect(node.children[i]);
      }
      this.flatNodes.push(node);
      this.nodeMap.set(node.id, node);
    };
    for (let i = 0; i < this.drawNodes.length; i++) {
      collect(this.drawNodes[i]);
    }
  }

  activateNode(nodeId: string): void {
    const now = performance.now();
    this.activeNodes.set(nodeId, now + ACTIVE_DURATION_MS);

    const node = this.nodeMap.get(nodeId);
    if (node && this.config.showParticles) {
      this.spawnParticles(node.x, node.y, node.color, 6);
    }
  }

  updateConfig(config: Partial<VisualizationConfig>, dpr?: number): void {
    const prevWidth = this.config.width;
    const prevHeight = this.config.height;
    const prevScheme = this.config.colorScheme;

    this.config = { ...this.config, ...config };
    if (dpr !== undefined) this.dpr = dpr;
    this.scheme = COLOR_SCHEMES[this.config.colorScheme];

    if (this.config.width !== prevWidth || this.config.height !== prevHeight) {
      this.invalidateGradients();
    }
    if (this.config.colorScheme !== prevScheme) {
      this.ensureGlowSprites();
    }
    if (this.result && (this.config.width !== prevWidth || this.config.height !== prevHeight || this.config.colorScheme !== prevScheme)) {
      this.rebuildTree(this.result);
    }
    if ((this.config.width !== prevWidth || this.config.height !== prevHeight) && this.canvas && this.ctx) {
      this.draw(performance.now());
    }
  }

  hitTestNode(cssX: number, cssY: number): HoveredNodeInfo | null {
    let best: DrawNode | null = null;
    let bestDistSq = Infinity;

    const nodes = this.flatNodes;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const dx = cssX - n.x;
      const dy = cssY - n.y;
      const hitRadius = Math.max(12, n.radius * 2.2);
      const distSq = dx * dx + dy * dy;
      if (distSq <= hitRadius * hitRadius && distSq < bestDistSq) {
        best = n;
        bestDistSq = distSq;
      }
    }

    if (!best) {
      this.hoveredNodeId = null;
      return null;
    }

    this.hoveredNodeId = best.id;
    const mappedNote = this.noteMap.get(best.id);
    return {
      id: best.id,
      depth: best.depth,
      normalizedValue: best.normalizedValue,
      x: best.x,
      y: best.y,
      pitch: mappedNote?.pitch,
      instrument: mappedNote?.instrument,
    };
  }

  clearHover(): void {
    this.hoveredNodeId = null;
  }

  private invalidateGradients(): void {
    this.cachedBgGrad = null;
    this.cachedTimeGrad = null;
    this.cachedGradWidth = 0;
    this.cachedGradHeight = 0;
  }

  private ensureGlowSprites(): void {
    if (typeof document === 'undefined') return;
    if (this.spriteScheme === this.config.colorScheme && this.idleGlowSprite && this.activeGlowSprite) {
      return;
    }
    this.spriteScheme = this.config.colorScheme;
    this.idleGlowSprite = this.createGlowSprite(64, 0.55, 0.18);
    this.activeGlowSprite = this.createGlowSprite(96, 0.95, 0.4);
  }

  private createGlowSprite(size: number, innerAlpha: number, midAlpha: number): HTMLCanvasElement {
    const offscreen = document.createElement('canvas');
    offscreen.width = size;
    offscreen.height = size;
    const octx = offscreen.getContext('2d');
    if (octx) {
      const half = size / 2;
      const grd = octx.createRadialGradient(half, half, 0, half, half, half);
      grd.addColorStop(0, `${this.scheme.glow}${innerAlpha})`);
      grd.addColorStop(0.4, `${this.scheme.glow}${midAlpha})`);
      grd.addColorStop(1, `${this.scheme.glow}0)`);
      octx.fillStyle = grd;
      octx.fillRect(0, 0, size, size);
    }
    return offscreen;
  }

  private getNodeColor(depth: number, maxDepth: number): string {
    const idx = Math.floor((depth / Math.max(1, maxDepth)) * (this.scheme.depths.length - 1));
    return this.scheme.depths[Math.min(idx, this.scheme.depths.length - 1)];
  }

  private buildDrawTree(result: RecursionResult): DrawNode[] {
    const { width, height } = this.config;
    const maxDepth = result.maxDepth;
    const algorithm = result.algorithm;

    const roots: DrawNode[] = [];

    if (algorithm === 'fractal-tree') {
      const root = this.buildFractalTreeLayout(
        result.root,
        width / 2,
        height * 0.88,
        -90,
        Math.min(width, height) * 0.22,
        maxDepth,
        result.parameters.angle,
        width / 2,
        height * 0.96
      );
      roots.push(root);
    } else if (algorithm === 'sierpinski') {
      const root = this.buildSierpinskiLayout(
        result.root,
        width / 2,
        height * 0.5,
        Math.min(width, height) * 0.4,
        maxDepth
      );
      roots.push(root);
    } else if (algorithm === 'fibonacci') {
      const root = this.buildFibonacciPhyllotaxisLayout(
        result.root,
        width / 2,
        height / 2,
        Math.min(width, height) * 0.42,
        maxDepth,
        result.totalNodes
      );
      roots.push(root);
    } else if (algorithm === 'dragon-curve') {
      const root = this.buildDragonCurveLayout(
        result.root,
        width / 2,
        height * 0.55,
        0,
        Math.min(width, height) * 0.28,
        maxDepth
      );
      roots.push(root);
    } else {
      const root = this.buildRadialLayout(
        result.root,
        width / 2,
        height / 2,
        0,
        Math.PI * 2,
        Math.min(width, height) * 0.38,
        maxDepth
      );
      roots.push(root);
    }

    return roots;
  }

  private buildFibonacciPhyllotaxisLayout(
    rootNode: RecursionNode,
    cx: number,
    cy: number,
    maxRadius: number,
    maxDepth: number,
    totalNodes: number
  ): DrawNode {
    const goldenAngle = Math.PI * (3 - Math.sqrt(5)); // ~137.508 deg
    let index = 0;

    const build = (node: RecursionNode, fromX?: number, fromY?: number): DrawNode => {
      const i = index++;
      const r = i === 0 ? 0 : maxRadius * Math.sqrt(i / Math.max(1, totalNodes));
      const theta = i * goldenAngle;
      const x = cx + Math.cos(theta) * r;
      const y = cy + Math.sin(theta) * r;
      const color = this.getNodeColor(node.depth, maxDepth);
      const radius = Math.max(2, 10 - node.depth * 0.9);

      const drawNode: DrawNode = {
        id: node.id,
        x, y,
        radius,
        depth: node.depth,
        normalizedValue: node.normalizedValue,
        color,
        children: [],
        angle: (theta * 180) / Math.PI,
        length: r,
        fromX,
        fromY,
      };

      for (let c = 0; c < node.children.length; c++) {
        drawNode.children.push(build(node.children[c], x, y));
      }
      return drawNode;
    };

    return build(rootNode);
  }

  private buildDragonCurveLayout(
    node: RecursionNode,
    x: number,
    y: number,
    angleRad: number,
    stepLen: number,
    maxDepth: number,
    fromX?: number,
    fromY?: number
  ): DrawNode {
    const color = this.getNodeColor(node.depth, maxDepth);
    const radius = Math.max(2, 9.5 - node.depth * 0.75);

    const drawNode: DrawNode = {
      id: node.id,
      x, y,
      radius,
      depth: node.depth,
      normalizedValue: node.normalizedValue,
      color,
      children: [],
      angle: (angleRad * 180) / Math.PI,
      length: stepLen,
      fromX,
      fromY,
    };

    if (node.children.length > 0) {
      const nextLen = stepLen * 0.72;
      const turnSign = node.depth % 2 === 0 ? 1 : -1;
      for (let i = 0; i < node.children.length; i++) {
        const delta = (i === 0 ? -Math.PI / 4 : Math.PI / 4) * turnSign;
        const childAngle = angleRad + delta;
        const childX = x + Math.cos(childAngle) * stepLen;
        const childY = y + Math.sin(childAngle) * stepLen;
        drawNode.children.push(
          this.buildDragonCurveLayout(node.children[i], childX, childY, childAngle, nextLen, maxDepth, x, y)
        );
      }
    }

    return drawNode;
  }

  private buildFractalTreeLayout(
    node: RecursionNode,
    x: number,
    y: number,
    angle: number,
    length: number,
    maxDepth: number,
    baseSpread: number = 30,
    fromX?: number,
    fromY?: number
  ): DrawNode {
    const color = this.getNodeColor(node.depth, maxDepth);
    const radius = Math.max(2, 10 - node.depth * 0.9);
    const lengthRatio = 0.68;

    const drawNode: DrawNode = {
      id: node.id,
      x, y,
      radius,
      depth: node.depth,
      normalizedValue: node.normalizedValue,
      color,
      children: [],
      angle,
      length,
      fromX,
      fromY,
    };

    if (node.children.length > 0) {
      const childLen = length * lengthRatio;
      const spread = baseSpread + (1 - node.normalizedValue) * 15;
      const childCount = node.children.length;

      for (let i = 0; i < childCount; i++) {
        const child = node.children[i];
        const angleOffset = spread * (i - (childCount - 1) / 2);
        const childAngle = angle + angleOffset;
        const rad = (childAngle * Math.PI) / 180;
        const childX = x + Math.cos(rad) * length;
        const childY = y + Math.sin(rad) * length;
        drawNode.children.push(
          this.buildFractalTreeLayout(child, childX, childY, childAngle, childLen, maxDepth, baseSpread, x, y)
        );
      }
    }

    return drawNode;
  }

  private buildRadialLayout(
    node: RecursionNode,
    cx: number,
    cy: number,
    startAngle: number,
    arcSize: number,
    radius: number,
    maxDepth: number,
    fromX?: number,
    fromY?: number
  ): DrawNode {
    const color = this.getNodeColor(node.depth, maxDepth);
    const nodeRadius = Math.max(2, 12 - node.depth * 1.2);
    const angle = startAngle + arcSize / 2;
    const dist = node.depth === 0 ? 0 : (radius * node.depth) / maxDepth;
    const x = cx + Math.cos(angle) * dist;
    const y = cy + Math.sin(angle) * dist;

    const drawNode: DrawNode = {
      id: node.id,
      x, y,
      radius: nodeRadius,
      depth: node.depth,
      normalizedValue: node.normalizedValue,
      color,
      children: [],
      angle: (angle * 180) / Math.PI,
      length: dist,
      fromX,
      fromY,
    };

    if (node.children.length > 0) {
      const childArcSize = arcSize / node.children.length;
      for (let i = 0; i < node.children.length; i++) {
        const childStart = startAngle + i * childArcSize;
        drawNode.children.push(
          this.buildRadialLayout(node.children[i], cx, cy, childStart, childArcSize, radius, maxDepth, x, y)
        );
      }
    }

    return drawNode;
  }

  private buildSierpinskiLayout(
    node: RecursionNode,
    cx: number,
    cy: number,
    size: number,
    maxDepth: number,
    fromX?: number,
    fromY?: number
  ): DrawNode {
    const color = this.getNodeColor(node.depth, maxDepth);
    const nodeRadius = Math.max(2, 10 - node.depth * 0.8);

    const drawNode: DrawNode = {
      id: node.id,
      x: cx, y: cy,
      radius: nodeRadius,
      depth: node.depth,
      normalizedValue: node.normalizedValue,
      color,
      children: [],
      angle: 0,
      length: size,
      fromX,
      fromY,
    };

    if (node.children.length >= 3) {
      const h = (size * Math.sqrt(3)) / 2;
      const childSize = size / 2;
      const positions = [
        { x: cx - size / 2, y: cy + h / 3 },
        { x: cx + size / 2, y: cy + h / 3 },
        { x: cx, y: cy - (2 * h) / 3 },
      ];
      for (let i = 0; i < 3; i++) {
        if (node.children[i]) {
          drawNode.children.push(
            this.buildSierpinskiLayout(node.children[i], positions[i].x, positions[i].y, childSize, maxDepth, cx, cy)
          );
        }
      }
    }

    return drawNode;
  }

  private spawnParticles(x: number, y: number, color: string, count: number): void {
    const available = MAX_PARTICLES - this.particles.length;
    const toSpawn = Math.min(count, available);
    if (toSpawn <= 0) return;

    for (let i = 0; i < toSpawn; i++) {
      const angle = (Math.PI * 2 * i) / toSpawn + Math.random() * 0.5;
      const speed = 0.5 + Math.random() * 1.5;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        maxLife: 50 + Math.random() * 50,
        radius: 2 + Math.random() * 2.5,
        color,
      });
    }
  }

  private startRender(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);

    const render = (now: number) => {
      if (this.isHidden || !this.canvas) {
        this.rafId = null;
        return;
      }
      this.draw(now);
      this.rafId = requestAnimationFrame(render);
    };

    this.rafId = requestAnimationFrame(render);
  }

  private draw(now: number): void {
    const ctx = this.ctx;
    const canvas = this.canvas;
    if (!ctx || !canvas) return;

    const { width, height } = this.config;
    if (width <= 0 || height <= 0) return;

    // Expire active nodes without setTimeout overhead
    if (this.activeNodes.size > 0) {
      this.activeNodes.forEach((expiry, id) => {
        if (now >= expiry) this.activeNodes.delete(id);
      });
    }

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalAlpha = 1;

    if (this.isBuilding) {
      this.animProgress = Math.min(1, (now - this.startTime) / this.buildDuration);
      if (this.animProgress >= 1) this.isBuilding = false;
    }

    // Background fill
    ctx.fillStyle = '#020408';
    ctx.fillRect(0, 0, width, height);

    // Cached radial background glow
    if (!this.cachedBgGrad || this.cachedGradWidth !== width || this.cachedGradHeight !== height) {
      const bgGrad = ctx.createRadialGradient(
        width / 2, height / 2, 0,
        width / 2, height / 2, Math.min(width, height) * 0.6
      );
      bgGrad.addColorStop(0, 'rgba(10, 31, 58, 0.5)');
      bgGrad.addColorStop(1, 'rgba(2, 4, 8, 0)');
      this.cachedBgGrad = bgGrad;

      const timeGrad = ctx.createLinearGradient(0, height - 2, width, height - 2);
      timeGrad.addColorStop(0, 'transparent');
      timeGrad.addColorStop(0.5, '#00d4ff');
      timeGrad.addColorStop(1, 'transparent');
      this.cachedTimeGrad = timeGrad;

      this.cachedGradWidth = width;
      this.cachedGradHeight = height;
    }

    ctx.fillStyle = this.cachedBgGrad;
    ctx.fillRect(0, 0, width, height);

    if (this.flatNodes.length === 0) {
      this.drawEmptyState(ctx, width, height, now);
      return;
    }

    const maxDepth = this.result?.maxDepth ?? 8;
    const progress = this.animProgress;
    const nodes = this.flatNodes;

    // Pass 1: Edges (single strokeStyle, no per-edge save/restore)
    ctx.strokeStyle = this.scheme.edge;
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (node.fromX === undefined || node.fromY === undefined) continue;

      const nodeRevealThreshold = node.depth / maxDepth;
      if (progress < nodeRevealThreshold * 0.8) continue;

      const revealAlpha = Math.min(1, (progress - nodeRevealThreshold * 0.8) / 0.2);
      const isActive = this.activeNodes.has(node.id) || this.hoveredNodeId === node.id;
      const baseAlpha = Math.max(0.05, 0.4 - node.depth * 0.04);
      const finalAlpha = Math.min(1, baseAlpha * revealAlpha + (isActive ? 0.4 : 0));

      ctx.globalAlpha = finalAlpha;
      ctx.lineWidth = Math.max(0.3, 1.8 - node.depth * 0.18);
      ctx.beginPath();
      ctx.moveTo(node.fromX, node.fromY);
      ctx.lineTo(node.x, node.y);
      ctx.stroke();
    }

    // Pass 2: Nodes + pre-rendered glow sprites (zero createRadialGradient per frame)
    const idleSprite = this.idleGlowSprite;
    const activeSprite = this.activeGlowSprite;
    const pulseBase = now * 0.001;

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const nodeRevealThreshold = node.depth / maxDepth;
      if (progress < nodeRevealThreshold * 0.8) continue;

      const revealAlpha = Math.min(1, (progress - nodeRevealThreshold * 0.8) / 0.2);
      const expiry = this.activeNodes.get(node.id);
      const isHovered = this.hoveredNodeId === node.id;
      const activity = isHovered
        ? 1
        : expiry !== undefined
          ? Math.max(0, Math.min(1, (expiry - now) / ACTIVE_DURATION_MS))
          : 0;

      const pulse = Math.sin(pulseBase + node.depth * 0.5) * 0.15;
      const baseRadius = node.radius * (1 + pulse * 0.1);
      const radius = baseRadius + activity * node.radius;

      ctx.globalAlpha = revealAlpha;

      // Blit pre-rendered glow sprite
      const sprite = activity > 0.05 ? activeSprite : idleSprite;
      if (sprite) {
        const glowSize = radius * (3 + activity * 3.5);
        ctx.drawImage(sprite, node.x - glowSize, node.y - glowSize, glowSize * 2, glowSize * 2);
      }

      // Core node
      ctx.fillStyle = node.color;
      ctx.beginPath();
      ctx.arc(node.x, node.y, radius, 0, Math.PI * 2);
      ctx.fill();

      // Expanding harmonic ripple ring for active notes
      if (activity > 0.05 && !isHovered) {
        const rippleProgress = 1 - activity;
        const rippleRadius = radius + rippleProgress * (18 + node.radius * 2);
        ctx.globalAlpha = activity * 0.55;
        ctx.strokeStyle = node.color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(node.x, node.y, rippleRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = revealAlpha;
      }

      // White specular highlight for larger nodes
      if (radius > 3.2) {
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.beginPath();
        ctx.arc(node.x - radius * 0.25, node.y - radius * 0.25, radius * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Pass 3: Particles (in-place swap-and-pop, clamped radius)
    if (this.config.showParticles && this.particles.length > 0) {
      this.updateAndDrawParticles(ctx);
    }

    // Pass 4: Audio progress / bottom pulse indicator
    this.drawTimeIndicator(ctx, width, height, now);
    ctx.globalAlpha = 1;
  }

  private drawEmptyState(ctx: CanvasRenderingContext2D, width: number, height: number, now: number): void {
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.001);
    ctx.save();
    ctx.globalAlpha = 0.3 + pulse * 0.3;
    ctx.strokeStyle = '#00d4ff';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 10]);

    for (let r = 50; r < Math.min(width, height) / 2; r += 60) {
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, r * (0.9 + pulse * 0.1), 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();

    ctx.globalAlpha = 0.5 + pulse * 0.3;
    ctx.fillStyle = '#00d4ff';
    ctx.font = '14px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Configure recursion and generate to begin', width / 2, height / 2);
    ctx.globalAlpha = 1;
  }

  private updateAndDrawParticles(ctx: CanvasRenderingContext2D): void {
    let i = 0;
    while (i < this.particles.length) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.02;
      p.vx *= 0.98;
      p.life -= 1 / p.maxLife;

      if (p.life <= 0) {
        // Swap-and-pop removal: O(1), zero array allocation
        this.particles[i] = this.particles[this.particles.length - 1];
        this.particles.pop();
        continue;
      }

      const r = p.radius * p.life;
      if (r > 0.05) {
        ctx.globalAlpha = p.life * 0.8;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      i++;
    }
  }

  private drawTimeIndicator(ctx: CanvasRenderingContext2D, width: number, height: number, now: number): void {
    if (!this.cachedTimeGrad) return;
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.002);
    ctx.globalAlpha = 0.3 + pulse * 0.2;
    ctx.strokeStyle = this.cachedTimeGrad;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, height - 1);
    ctx.lineTo(width, height - 1);
    ctx.stroke();
  }
}
