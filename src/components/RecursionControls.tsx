// ============================================================
// RECURSION PARAMETER CONTROLS
// ============================================================

'use client';

import { memo, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Zap } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { RecursionParameters, AlgorithmType, MusicalScale, MusicalKey } from '@/types';
import { ALGORITHM_INFO, DEFAULT_PARAMETERS } from '@/recursion/engine';

const ALGORITHMS: AlgorithmType[] = ['fibonacci', 'fractal-tree', 'harmonic-series', 'dragon-curve', 'sierpinski'];
const SCALES: MusicalScale[] = ['pentatonic-major', 'pentatonic-minor', 'major', 'natural-minor', 'dorian', 'lydian', 'whole-tone'];
const KEYS: MusicalKey[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Db', 'Eb', 'Gb', 'Ab', 'Bb'];

interface ControlsProps {
  params: RecursionParameters;
  musicalKey: MusicalKey;
  musicalScale: MusicalScale;
  tempo: number;
  colorScheme: string;
  isGenerating: boolean;
  hasPendingChanges?: boolean;
  onParamsChange: (p: Partial<RecursionParameters>) => void;
  onMusicalKeyChange: (k: MusicalKey) => void;
  onMusicalScaleChange: (s: MusicalScale) => void;
  onTempoChange: (t: number) => void;
  onColorSchemeChange: (c: string) => void;
  onGenerate: () => void;
}

function Slider({
  label, value, min, max, step = 1,
  onChange, formatValue, hint,
}: {
  label: string; value: number; min: number; max: number; step?: number;
  onChange: (v: number) => void; formatValue?: (v: number) => string; hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between items-baseline">
        <label className="text-xs font-medium text-white/60">{label}</label>
        <span className="text-xs font-mono text-cyan-400">{formatValue ? formatValue(value) : value}</span>
      </div>
      <div className="py-1.5">
        <input
          type="range" min={min} max={max} step={step} value={value}
          onChange={e => onChange(Number(e.target.value))}
          className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
          style={{
            background: `linear-gradient(to right, #00d4ff ${((value - min) / (max - min)) * 100}%, rgba(255,255,255,0.1) ${((value - min) / (max - min)) * 100}%)`,
          }}
          aria-label={label}
        />
      </div>
      {hint && <p className="text-xs text-white/30">{hint}</p>}
    </div>
  );
}

function Select<T extends string>({
  label, value, options, onChange, renderOption,
}: {
  label: string; value: T; options: T[];
  onChange: (v: T) => void; renderOption?: (v: T) => string;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-white/60">{label}</label>
      <select
        value={value}
        onChange={e => onChange(e.target.value as T)}
        className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white/90 focus:outline-none focus:border-cyan-500/50 focus:bg-white/8 transition-colors cursor-pointer"
        aria-label={label}
      >
        {options.map(opt => (
          <option key={opt} value={opt} className="bg-gray-900">
            {renderOption ? renderOption(opt) : opt}
          </option>
        ))}
      </select>
    </div>
  );
}

function RecursionControls({
  params, musicalKey, musicalScale, tempo, colorScheme, isGenerating, hasPendingChanges = false,
  onParamsChange, onMusicalKeyChange, onMusicalScaleChange, onTempoChange, onColorSchemeChange, onGenerate,
}: ControlsProps) {
  const setAlgorithm = useCallback((alg: AlgorithmType) => {
    const defaults = DEFAULT_PARAMETERS[alg];
    onParamsChange({ ...defaults });
  }, [onParamsChange]);

  const colorSchemes = [
    { id: 'aurora', label: 'Aurora', color: '#00d4ff' },
    { id: 'ember', label: 'Ember', color: '#ff6b35' },
    { id: 'ocean', label: 'Ocean', color: '#00ffcc' },
    { id: 'forest', label: 'Forest', color: '#90ee90' },
  ];

  const info = ALGORITHM_INFO[params.algorithm];

  return (
    <div className="space-y-5">
      {/* Algorithm selector */}
      <div>
        <p className="text-xs font-medium text-white/60 mb-2">Recursive Algorithm</p>
        <div className="grid grid-cols-1 gap-2">
          {ALGORITHMS.map(alg => {
            const algInfo = ALGORITHM_INFO[alg];
            const isSelected = params.algorithm === alg;
            return (
              <button
                key={alg}
                onClick={() => setAlgorithm(alg)}
                className={cn(
                  'w-full text-left px-3 py-2.5 rounded-xl border transition-all duration-200',
                  isSelected
                    ? 'border-cyan-500/50 bg-cyan-500/10 text-white'
                    : 'border-white/5 bg-white/3 text-white/60 hover:border-white/15 hover:text-white/80'
                )}
                aria-pressed={isSelected}
              >
                <div className="flex items-center gap-2">
                  <span className="text-base">{algInfo.icon}</span>
                  <span className="text-sm font-medium">{algInfo.name}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Algorithm description */}
        <motion.p
          key={params.algorithm}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-2 text-xs text-white/35 leading-relaxed"
        >
          {info.description}
        </motion.p>
      </div>

      {/* Recursion Parameters */}
      <div className="space-y-3 p-3 rounded-xl bg-white/3 border border-white/5">
        <p className="text-xs font-medium text-white/50 uppercase tracking-widest">Recursion</p>
        <Slider
          label="Depth" value={params.depth} min={2} max={10} step={1}
          onChange={v => onParamsChange({ depth: v })}
          hint="Deeper = more notes, wider range"
        />
        <Slider
          label="Branching Factor" value={params.branchingFactor} min={2} max={5} step={1}
          onChange={v => onParamsChange({ branchingFactor: v })}
          hint="Children per node"
        />
        <Slider
          label="Seed" value={params.seed} min={1} max={9999} step={1}
          onChange={v => onParamsChange({ seed: v })}
          hint="Same seed = same composition"
        />
        <Slider
          label="Complexity" value={params.complexity} min={0} max={1} step={0.01}
          onChange={v => onParamsChange({ complexity: v })}
          formatValue={v => `${Math.round(v * 100)}%`}
        />
        <Slider
          label="Variation" value={params.variation} min={0} max={0.5} step={0.01}
          onChange={v => onParamsChange({ variation: v })}
          formatValue={v => `${Math.round(v * 100)}%`}
          hint="Controlled musical randomness"
        />
        {(params.algorithm === 'fractal-tree' || params.algorithm === 'sierpinski') && (
          <Slider
            label="Branch Angle" value={params.angle} min={10} max={70} step={1}
            onChange={v => onParamsChange({ angle: v })}
            formatValue={v => `${v}°`}
          />
        )}
      </div>

      {/* Musical Parameters */}
      <div className="space-y-3 p-3 rounded-xl bg-white/3 border border-white/5">
        <p className="text-xs font-medium text-white/50 uppercase tracking-widest">Music</p>
        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Key" value={musicalKey} options={KEYS}
            onChange={onMusicalKeyChange}
          />
          <Select
            label="Scale" value={musicalScale} options={SCALES}
            onChange={onMusicalScaleChange}
            renderOption={s => s.replace(/-/g, ' ')}
          />
        </div>
        <Slider
          label="Tempo" value={tempo} min={40} max={140} step={1}
          onChange={onTempoChange}
          formatValue={v => `${v} BPM`}
          hint="Base tempo (algorithm adjusts)"
        />
      </div>

      {/* Color Scheme */}
      <div>
        <p className="text-xs font-medium text-white/60 mb-2">Visual Theme</p>
        <div className="grid grid-cols-4 gap-2">
          {colorSchemes.map(cs => (
            <button
              key={cs.id}
              onClick={() => onColorSchemeChange(cs.id)}
              className={cn(
                'flex flex-col items-center gap-1.5 p-2 rounded-xl border transition-all duration-200',
                colorScheme === cs.id
                  ? 'border-white/30 bg-white/10'
                  : 'border-white/5 hover:border-white/15'
              )}
              aria-pressed={colorScheme === cs.id}
              aria-label={cs.label}
            >
              <div
                className="w-5 h-5 rounded-full"
                style={{ background: cs.color, boxShadow: `0 0 10px ${cs.color}60` }}
              />
              <span className="text-xs text-white/50">{cs.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Generate Button */}
      <motion.button
        onClick={onGenerate}
        disabled={isGenerating}
        whileTap={{ scale: 0.98 }}
        className={cn(
          'w-full py-4 rounded-xl font-bold text-base tracking-wide transition-all duration-300 relative overflow-hidden',
          isGenerating
            ? 'opacity-70 cursor-wait'
            : hasPendingChanges
              ? 'ring-2 ring-cyan-400/70 hover:scale-[1.01] active:scale-[0.99]'
              : 'hover:scale-[1.01] active:scale-[0.99]'
        )}
        style={{
          background: 'linear-gradient(135deg, #0088ff 0%, #7c3aed 50%, #d946ef 100%)',
          boxShadow: isGenerating ? 'none' : '0 0 30px rgba(124, 58, 237, 0.4), 0 4px 20px rgba(0,0,0,0.3)',
        }}
        aria-label={isGenerating ? 'Generating...' : hasPendingChanges ? 'Apply changes and generate soundscape' : 'Generate soundscape'}
      >
        {isGenerating ? (
          <span className="flex items-center justify-center gap-2">
            <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
            Generating…
          </span>
        ) : (
          <span className="flex items-center justify-center gap-2">
            <Zap className="w-5 h-5" />
            {hasPendingChanges ? 'Apply & Generate' : 'Generate Soundscape'}
          </span>
        )}

        {/* Shimmer overlay */}
        {!isGenerating && (
          <motion.div
            className="absolute inset-0 opacity-0 hover:opacity-100 transition-opacity"
            style={{
              background: 'linear-gradient(105deg, transparent 40%, rgba(255,255,255,0.15) 50%, transparent 60%)',
            }}
            animate={{ x: ['-100%', '200%'] }}
            transition={{ duration: 1.5, repeat: Infinity, repeatDelay: 2 }}
          />
        )}
      </motion.button>
    </div>
  );
}

export default memo(RecursionControls);
