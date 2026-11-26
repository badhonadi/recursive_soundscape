// ============================================================
// AUDIO PLAYER COMPONENT
// ============================================================

'use client';

import { memo } from 'react';
import { motion } from 'framer-motion';
import { Play, Pause, Square, RotateCcw, Repeat, Volume2, VolumeX, Download, RefreshCw, Loader2 } from 'lucide-react';
import { cn, formatDuration } from '@/lib/utils';
import type { MusicComposition } from '@/types';

interface AudioPlayerProps {
  composition: MusicComposition | null;
  isPlaying: boolean;
  isPaused: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  isLooping?: boolean;
  isExporting: boolean;
  exportProgress: number;
  error: string | null;
  onPlay: () => void;
  onPause: () => void;
  onStop: () => void;
  onReplay: () => void;
  onSeek?: (timeSeconds: number) => void;
  onVolumeChange: (v: number) => void;
  onMuteToggle: () => void;
  onLoopToggle?: () => void;
  onExport: () => void;
  onRegenerate?: () => void;
}

function AudioPlayer({
  composition,
  isPlaying,
  isPaused,
  currentTime,
  duration,
  volume,
  isMuted,
  isLooping = false,
  isExporting,
  exportProgress,
  error,
  onPlay,
  onPause,
  onStop,
  onReplay,
  onSeek,
  onVolumeChange,
  onMuteToggle,
  onLoopToggle,
  onExport,
  onRegenerate,
}: AudioPlayerProps) {
  const progress = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const hasComposition = !!composition;

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!hasComposition || !onSeek || duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(ratio * duration);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-white/10 bg-white/5 backdrop-blur-md p-5 space-y-4"
      style={{ boxShadow: '0 0 40px rgba(0,180,255,0.08), inset 0 1px 0 rgba(255,255,255,0.08)' }}
    >
      {/* Title */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-cyan-400/60 font-mono uppercase tracking-widest">Now Playing</p>
          <h3 className="text-white font-semibold text-sm truncate mt-0.5">
            {composition?.title ?? 'No composition generated'}
          </h3>
        </div>
        {composition && (
          <div className="flex gap-1 shrink-0 text-xs text-white/40 font-mono">
            <span className="bg-white/5 rounded px-2 py-0.5">{composition.key}</span>
            <span className="bg-white/5 rounded px-2 py-0.5">{composition.tempo} BPM</span>
          </div>
        )}
      </div>

      {/* Progress bar (clickable to seek) */}
      <div className="space-y-1">
        <div
          onClick={handleProgressClick}
          className={cn(
            'relative h-2.5 bg-white/10 rounded-full overflow-hidden group',
            hasComposition && onSeek ? 'cursor-pointer' : ''
          )}
          role="slider"
          aria-valuenow={Math.round(progress * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Seek playback progress"
        >
          <div
            className="absolute inset-0 origin-left rounded-full transition-transform duration-100 ease-linear will-change-transform"
            style={{
              transform: `scaleX(${progress})`,
              background: 'linear-gradient(90deg, #00d4ff, #7c3aed)',
            }}
          />
          {/* glow dot at head */}
          {isPlaying && (
            <div
              className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-cyan-400 shadow-glow-sm transition-[left] duration-100 ease-linear"
              style={{ left: `calc(${progress * 100}% - 6px)` }}
            />
          )}
        </div>
        <div className="flex justify-between text-xs text-white/30 font-mono">
          <span>{formatDuration(currentTime)}</span>
          <span>{formatDuration(duration)}</span>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Stop */}
        <button
          onClick={onStop}
          disabled={!hasComposition || (!isPlaying && !isPaused)}
          className={cn(
            'min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl transition-all duration-200',
            hasComposition && (isPlaying || isPaused)
              ? 'text-white/70 hover:text-white hover:bg-white/10'
              : 'text-white/20 cursor-not-allowed'
          )}
          aria-label="Stop"
          title="Stop"
        >
          <Square className="w-4 h-4" />
        </button>

        {/* Replay */}
        <button
          onClick={onReplay}
          disabled={!hasComposition}
          className={cn(
            'min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl transition-all duration-200',
            hasComposition
              ? 'text-white/70 hover:text-white hover:bg-white/10'
              : 'text-white/20 cursor-not-allowed'
          )}
          aria-label="Replay from start"
          title="Replay from start"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        {/* Loop */}
        {onLoopToggle && (
          <button
            onClick={onLoopToggle}
            disabled={!hasComposition}
            className={cn(
              'min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl transition-all duration-200',
              !hasComposition
                ? 'text-white/20 cursor-not-allowed'
                : isLooping
                  ? 'text-cyan-400 bg-cyan-500/15 border border-cyan-500/30'
                  : 'text-white/70 hover:text-white hover:bg-white/10'
            )}
            aria-label={isLooping ? 'Disable loop' : 'Enable loop'}
            aria-pressed={isLooping}
            title={isLooping ? 'Loop enabled' : 'Loop disabled'}
          >
            <Repeat className="w-4 h-4" />
          </button>
        )}

        {/* Play / Pause */}
        <button
          onClick={isPlaying ? onPause : onPlay}
          disabled={!hasComposition}
          className={cn(
            'flex-1 min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold text-sm transition-all duration-200',
            hasComposition
              ? 'bg-gradient-to-r from-cyan-500 to-violet-600 text-white hover:from-cyan-400 hover:to-violet-500 shadow-glow-md'
              : 'bg-white/5 text-white/30 cursor-not-allowed'
          )}
          aria-label={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? (
            <><Pause className="w-4 h-4" /> Pause</>
          ) : (
            <><Play className="w-4 h-4" /> {isPaused ? 'Resume' : 'Play'}</>
          )}
        </button>

        {/* Regenerate */}
        {onRegenerate && (
          <button
            onClick={onRegenerate}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-white/70 hover:text-white hover:bg-white/10 transition-all duration-200"
            aria-label="Regenerate"
            title="Regenerate"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Volume + Export row */}
      <div className="flex items-center gap-3">
        {/* Mute + Volume */}
        <div className="flex items-center gap-2 flex-1">
          <button
            onClick={onMuteToggle}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-white/50 hover:text-white transition-colors rounded-xl hover:bg-white/5"
            aria-label={isMuted ? 'Unmute' : 'Mute'}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <div className="flex-1 relative py-2">
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={isMuted ? 0 : volume}
              onChange={e => onVolumeChange(parseFloat(e.target.value))}
              className="w-full h-1.5 appearance-none bg-white/10 rounded-full cursor-pointer"
              style={{
                background: `linear-gradient(to right, #00d4ff ${(isMuted ? 0 : volume) * 100}%, rgba(255,255,255,0.1) ${(isMuted ? 0 : volume) * 100}%)`,
              }}
              aria-label="Volume"
            />
          </div>
        </div>

        {/* Export WAV */}
        <button
          onClick={onExport}
          disabled={!hasComposition || isExporting}
          className={cn(
            'min-h-[44px] flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all duration-200',
            hasComposition && !isExporting
              ? 'bg-white/8 hover:bg-white/15 text-white/80 hover:text-white border border-white/10'
              : 'opacity-40 cursor-not-allowed text-white/30'
          )}
          aria-label="Export WAV"
        >
          {isExporting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{Math.round(exportProgress * 100)}%</span>
            </>
          ) : (
            <>
              <Download className="w-4 h-4" />
              <span>WAV</span>
            </>
          )}
        </button>
      </div>

      {/* Error */}
      {error && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2"
        >
          ⚠ {error}
        </motion.div>
      )}
    </motion.div>
  );
}

export default memo(AudioPlayer);
