// ============================================================
// SAVED SOUNDSCAPES PANEL
// ============================================================

'use client';

import { memo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Trash2, Music, ChevronDown, ChevronUp, Database, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SavedComposition, RecursionParameters, MusicalKey, MusicalScale } from '@/types';

interface SavedSoundscapesProps {
  compositions: SavedComposition[];
  loading: boolean;
  error: string | null;
  dbAvailable: boolean | null;
  onLoad: (params: RecursionParameters, key: MusicalKey, scale: MusicalScale, tempo: number, colorScheme?: string) => void;
  onDelete: (id: string) => void;
  onRefresh: () => void;
}

function AlgorithmBadge({ algorithm }: { algorithm: string }) {
  const colors: Record<string, string> = {
    'fibonacci': 'bg-green-500/15 text-green-400 border-green-500/20',
    'fractal-tree': 'bg-blue-500/15 text-blue-400 border-blue-500/20',
    'harmonic-series': 'bg-yellow-500/15 text-yellow-400 border-yellow-500/20',
    'dragon-curve': 'bg-purple-500/15 text-purple-400 border-purple-500/20',
    'sierpinski': 'bg-pink-500/15 text-pink-400 border-pink-500/20',
  };
  const icons: Record<string, string> = {
    'fibonacci': '🌿', 'fractal-tree': '🌲',
    'harmonic-series': '〰️', 'dragon-curve': '🐉', 'sierpinski': '△',
  };

  return (
    <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border', colors[algorithm] ?? 'bg-white/5 text-white/40 border-white/10')}>
      <span>{icons[algorithm] ?? '◦'}</span>
      {algorithm.replace(/-/g, ' ')}
    </span>
  );
}

function SavedSoundscapes({
  compositions, loading, error, dbAvailable,
  onLoad, onDelete, onRefresh,
}: SavedSoundscapesProps) {
  const [expanded, setExpanded] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    await onDelete(id);
    setDeletingId(null);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="rounded-2xl border border-white/10 bg-white/5 backdrop-blur-md overflow-hidden"
    >
      {/* Header */}
      <button
        onClick={() => { setExpanded(e => !e); if (!expanded) onRefresh(); }}
        className="w-full flex items-center justify-between p-4 hover:bg-white/5 transition-colors"
        aria-expanded={expanded}
      >
        <div className="flex items-center gap-2">
          <Music className="w-4 h-4 text-cyan-400" />
          <span className="text-sm font-semibold text-white/80">Saved Soundscapes</span>
          {compositions.length > 0 && (
            <span className="text-xs bg-cyan-500/20 text-cyan-400 rounded-full px-2 py-0.5">
              {compositions.length}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {/* DB status */}
          <span className={cn(
            'flex items-center gap-1 text-xs',
            dbAvailable === null ? 'text-white/30' :
            dbAvailable ? 'text-green-400' : 'text-rose-400'
          )}>
            <Database className="w-3 h-3" />
            {dbAvailable === null ? 'checking' : dbAvailable ? 'connected' : 'offline'}
          </span>
          {expanded ? <ChevronUp className="w-4 h-4 text-white/40" /> : <ChevronDown className="w-4 h-4 text-white/40" />}
        </div>
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0 }}
            animate={{ height: 'auto' }}
            exit={{ height: 0 }}
            className="overflow-hidden"
          >
            <div className="border-t border-white/5 p-3 space-y-2 max-h-72 overflow-y-auto">
              {/* DB offline warning */}
              {dbAvailable === false && (
                <div className="flex items-start gap-2 text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg p-2.5">
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span>MongoDB is offline. Start MongoDB to save and retrieve compositions.</span>
                </div>
              )}

              {/* Error */}
              {error && !error.includes('MongoDB') && (
                <p className="text-xs text-rose-400 px-1">{error}</p>
              )}

              {/* Loading */}
              {loading && (
                <div className="flex items-center justify-center py-6 text-white/30 text-xs">
                  <span className="w-4 h-4 border border-white/20 border-t-white/60 rounded-full animate-spin mr-2" />
                  Loading…
                </div>
              )}

              {/* Empty */}
              {!loading && compositions.length === 0 && !error && (
                <div className="text-center py-6 text-white/25 text-xs">
                  <Music className="w-6 h-6 mx-auto mb-2 opacity-30" />
                  No saved soundscapes yet.<br />
                  Generate and save your first one!
                </div>
              )}

              {/* List */}
              {!loading && compositions.map(comp => (
                <motion.div
                  key={comp._id}
                  layout
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="flex items-start gap-2 p-2.5 rounded-xl bg-white/3 hover:bg-white/8 border border-white/5 hover:border-white/10 transition-all duration-200 group"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-white/80 truncate">{comp.title}</p>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      <AlgorithmBadge algorithm={comp.algorithm} />
                      <span className="text-xs text-white/30">{comp.musicalParameters.key} · {comp.musicalParameters.tempo} BPM</span>
                    </div>
                    <p className="text-xs text-white/25 mt-1">
                      {new Date(comp.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    <button
                      onClick={() => onLoad(
                        { ...comp.recursionParameters, algorithm: comp.algorithm } as RecursionParameters,
                        comp.musicalParameters.key as MusicalKey,
                        comp.musicalParameters.scale as MusicalScale,
                        comp.musicalParameters.tempo,
                        comp.visualizationSettings?.colorScheme
                      )}
                      className="text-xs text-cyan-400 hover:text-cyan-300 transition-colors px-2 py-1 rounded-lg hover:bg-cyan-500/10"
                    >
                      Load
                    </button>
                    <button
                      onClick={() => comp._id && handleDelete(comp._id)}
                      disabled={deletingId === comp._id}
                      className="text-white/20 hover:text-rose-400 transition-colors p-1 rounded-lg hover:bg-rose-500/10"
                      aria-label="Delete"
                    >
                      {deletingId === comp._id
                        ? <span className="w-3 h-3 border border-white/30 border-t-white/70 rounded-full animate-spin inline-block" />
                        : <Trash2 className="w-3.5 h-3.5" />
                      }
                    </button>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export default memo(SavedSoundscapes);
