// ============================================================
// RECURSION STATS PANEL
// ============================================================

'use client';

import { memo } from 'react';
import { motion } from 'framer-motion';
import type { RecursionResult, MusicComposition } from '@/types';
import { ALGORITHM_INFO } from '@/recursion/engine';

interface RecursionStatsProps {
  result: RecursionResult | null;
  composition: MusicComposition | null;
}

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="text-center">
      <div className="text-lg font-bold text-white font-mono">{value}</div>
      <div className="text-xs text-white/40">{label}</div>
      {sub && <div className="text-xs text-cyan-400/60">{sub}</div>}
    </div>
  );
}

function MappingArrow({ from, to }: { from: string; to: string }) {
  return (
    <div className="flex items-center gap-2 text-xs py-1">
      <span className="text-white/50 flex-shrink-0 w-28 text-right">{from}</span>
      <span className="text-cyan-400/50">→</span>
      <span className="text-cyan-300/80">{to}</span>
    </div>
  );
}

function RecursionStats({ result, composition }: RecursionStatsProps) {
  if (!result || !composition) return null;

  const info = ALGORITHM_INFO[result.algorithm];
  const maxDepthCount = Math.max(1, ...result.depthCounts);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-white/10 bg-white/5 backdrop-blur-md p-4 space-y-4"
    >
      {/* Algorithm info */}
      <div className="flex items-center gap-2">
        <span className="text-xl">{info.icon}</span>
        <div>
          <p className="text-sm font-semibold text-white">{info.name}</p>
          <p className="text-xs text-white/40">Computed in {result.executionTimeMs.toFixed(1)}ms</p>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-4 gap-3 py-2 border-y border-white/5">
        <Stat label="Nodes" value={result.totalNodes} />
        <Stat label="Depth" value={result.maxDepth} />
        <Stat label="Notes" value={composition.notes.length} />
        <Stat label="Duration" value={`${Math.round(composition.duration)}s`} />
      </div>

      {/* Recursion → Music mapping */}
      <div>
        <p className="text-xs text-white/40 uppercase tracking-widest mb-2">Recursion → Music Mapping</p>
        <div className="space-y-0.5">
          <MappingArrow from="node depth" to="pitch octave range" />
          <MappingArrow from="branching factor" to="rhythmic complexity" />
          <MappingArrow from="node value" to="scale degree selection" />
          <MappingArrow from="sibling index" to="timing offset" />
          <MappingArrow from="depth level" to="instrument type" />
          <MappingArrow from="depth transitions" to="chord changes" />
        </div>
      </div>

      {/* Depth distribution */}
      <div>
        <p className="text-xs text-white/40 uppercase tracking-widest mb-2">Nodes per Depth</p>
        <div className="flex items-end gap-1 h-10">
          {result.depthCounts.map((count, depth) => {
            const height = (count / maxDepthCount) * 100;
            return (
              <div
                key={depth}
                className="flex-1 rounded-t-sm transition-all duration-500"
                style={{
                  height: `${height}%`,
                  background: `hsl(${200 - depth * 15}, 80%, ${50 + depth * 2}%)`,
                  opacity: 0.8,
                }}
                title={`Depth ${depth}: ${count} nodes`}
              />
            );
          })}
        </div>
        <div className="flex justify-between text-xs text-white/20 mt-1">
          <span>0</span>
          <span>{result.maxDepth}</span>
        </div>
      </div>
    </motion.div>
  );
}

export default memo(RecursionStats);
