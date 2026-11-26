// ============================================================
// VISUALIZATION CANVAS COMPONENT
// ============================================================

'use client';

import { memo, useEffect, useRef, useState, useCallback } from 'react';
import { VisualizationEngine, type HoveredNodeInfo } from '@/visualization/engine';
import type { RecursionResult, MusicComposition } from '@/types';

interface VisualizationCanvasProps {
  result: RecursionResult | null;
  composition: MusicComposition | null;
  subscribeToNotes: (listener: (nodeId: string) => void) => () => void;
  onNodeClick?: (pitch?: string) => void;
  colorScheme?: 'aurora' | 'ember' | 'ocean' | 'forest';
  showParticles?: boolean;
  className?: string;
}

function VisualizationCanvas({
  result,
  composition,
  subscribeToNotes,
  onNodeClick,
  colorScheme = 'aurora',
  showParticles = true,
  className = '',
}: VisualizationCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<VisualizationEngine | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hoveredIdRef = useRef<string | null>(null);
  const [hoveredNode, setHoveredNode] = useState<HoveredNodeInfo | null>(null);

  // Initialize engine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new VisualizationEngine({
      width: canvas.clientWidth || 800,
      height: canvas.clientHeight || 600,
      colorScheme: 'aurora',
      showParticles: true,
      animationSpeed: 1,
    });

    engine.attach(canvas);
    engineRef.current = engine;

    return () => {
      engine.detach();
      engineRef.current = null;
    };
  }, []);

  // Handle resize with HiDPI DPR support (rAF-scheduled to prevent ResizeObserver loop warnings)
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let rafId: number | null = null;
    const observer = new ResizeObserver(entries => {
      const entry = entries[entries.length - 1];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (width <= 0 || height <= 0) return;

      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.round(width);
        const h = Math.round(height);
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
          engineRef.current?.updateConfig({ width: w, height: h }, dpr);
        }
      });
    });

    observer.observe(container);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  // Load new recursion result
  useEffect(() => {
    if (result && engineRef.current) {
      engineRef.current.loadResult(result, composition ?? undefined);
    }
  }, [result, composition]);

  // Update color scheme
  useEffect(() => {
    engineRef.current?.updateConfig({ colorScheme, showParticles });
  }, [colorScheme, showParticles]);

  // Subscribe directly to audio note events (0 React re-renders per note)
  useEffect(() => {
    return subscribeToNotes((nodeId: string) => {
      engineRef.current?.activateNode(nodeId);
    });
  }, [subscribeToNotes]);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    if (!canvas || !engine) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hit = engine.hitTestNode(x, y);
    const nextId = hit?.id ?? null;
    if (nextId !== hoveredIdRef.current) {
      hoveredIdRef.current = nextId;
      setHoveredNode(hit);
    }
  }, []);

  const handlePointerLeave = useCallback(() => {
    engineRef.current?.clearHover();
    if (hoveredIdRef.current !== null) {
      hoveredIdRef.current = null;
      setHoveredNode(null);
    }
  }, []);

  const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    if (!canvas || !engine) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hit = engine.hitTestNode(x, y);
    if (hit) {
      engine.activateNode(hit.id);
      onNodeClick?.(hit.pitch);
    }
  }, [onNodeClick]);

  return (
    <div ref={containerRef} className={`relative w-full h-full ${className}`}>
      <canvas
        ref={canvasRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onClick={handleClick}
        className={`w-full h-full ${hoveredNode ? 'cursor-pointer' : 'cursor-crosshair'}`}
        style={{ display: 'block' }}
        aria-label="Interactive recursive soundscape visualization"
        role="img"
      />
      {hoveredNode && (
        <div
          className="pointer-events-none absolute z-20 glass-panel rounded-lg px-2.5 py-1.5 text-xs font-mono text-white/90 shadow-glow-sm"
          style={{
            left: Math.min(Math.max(12, hoveredNode.x + 12), (containerRef.current?.clientWidth ?? 400) - 180),
            top: Math.max(12, hoveredNode.y - 44),
          }}
        >
          <div className="text-cyan-400">Depth {hoveredNode.depth} · val {(hoveredNode.normalizedValue * 100).toFixed(0)}%</div>
          <div className="text-white/60">
            {hoveredNode.pitch ? `${hoveredNode.pitch} (${hoveredNode.instrument}) — click to chime` : 'Structural node — click to pulse'}
          </div>
        </div>
      )}
    </div>
  );
}

export default memo(VisualizationCanvas);
