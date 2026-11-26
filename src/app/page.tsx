// ============================================================
// MAIN PAGE — Recursive Soundscapes
// ============================================================

'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Save, Sparkles } from 'lucide-react';
import dynamic from 'next/dynamic';

import RecursionControls from '@/components/RecursionControls';
import AudioPlayer from '@/components/AudioPlayer';
import RecursionStats from '@/components/RecursionStats';
import SavedSoundscapes from '@/components/SavedSoundscapes';

import { computeRecursion, DEFAULT_PARAMETERS } from '@/recursion/engine';
import { mapRecursionToMusic } from '@/music/mapper';
import { useAudioEngine } from '@/hooks/useAudioEngine';
import { useCompositions } from '@/hooks/useCompositions';
import { cn } from '@/lib/utils';

import type {
  RecursionParameters,
  RecursionResult,
  MusicComposition,
  MusicalKey,
  MusicalScale,
} from '@/types';

// Dynamic import for canvas (no SSR)
const VisualizationCanvas = dynamic(() => import('@/components/VisualizationCanvas'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center text-white/20 text-sm">
      Loading visualization…
    </div>
  ),
});

// ---- Header ----
function Header({ onSave, canSave, isSaving }: { onSave: () => void; canSave: boolean; isSaving: boolean }) {
  return (
    <header className="relative z-20 flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-white/5">
      <div className="flex items-center gap-3 min-w-0">
        <div className="relative shrink-0">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ background: 'linear-gradient(135deg, #00d4ff, #7c3aed)' }}>
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div className="absolute inset-0 rounded-lg blur-md opacity-50"
            style={{ background: 'linear-gradient(135deg, #00d4ff, #7c3aed)' }} />
        </div>
        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-bold tracking-tight truncate">
            <span className="gradient-text">Recursive Soundscapes</span>
          </h1>
          <p className="text-xs text-white/35 truncate">Mathematics → Recursion → Music → Relaxation</p>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <button
          onClick={onSave}
          disabled={!canSave || isSaving}
          className={cn(
            'min-h-[44px] flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all duration-200',
            canSave && !isSaving
              ? 'bg-white/8 hover:bg-white/15 border border-white/10 text-white/80 hover:text-white'
              : 'opacity-30 cursor-not-allowed text-white/30'
          )}
          aria-label="Save composition to MongoDB"
        >
          {isSaving ? (
            <span className="w-3.5 h-3.5 border border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <Save className="w-3.5 h-3.5" />
          )}
          Save
        </button>
      </div>
    </header>
  );
}

// ---- Toast notification ----
function Toast({ message, type }: { message: string; type: 'success' | 'error' | 'info' }) {
  const colors = { success: 'border-green-500/30 bg-green-500/15 text-green-300', error: 'border-rose-500/30 bg-rose-500/15 text-rose-300', info: 'border-cyan-500/30 bg-cyan-500/15 text-cyan-300' };
  return (
    <motion.div
      initial={{ opacity: 0, y: -12, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -12, scale: 0.95 }}
      className={cn('fixed top-20 right-4 z-50 max-w-[calc(100vw-2rem)] px-4 py-2.5 rounded-xl border text-sm font-medium backdrop-blur-md shadow-xl pointer-events-none', colors[type])}
    >
      {message}
    </motion.div>
  );
}

export default function HomePage() {
  // ---- State ----
  const [params, setParams] = useState<RecursionParameters>(DEFAULT_PARAMETERS['fibonacci']);
  const [musicalKey, setMusicalKey] = useState<MusicalKey>('D');
  const [musicalScale, setMusicalScale] = useState<MusicalScale>('pentatonic-major');
  const [tempo, setTempo] = useState(72);
  const [colorScheme, setColorScheme] = useState<'aurora' | 'ember' | 'ocean' | 'forest'>('aurora');
  const [showParticles, setShowParticles] = useState(true);

  const [result, setResult] = useState<RecursionResult | null>(null);
  const [composition, setComposition] = useState<MusicComposition | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  // ---- Hooks ----
  const { state: audioState, play, pause, stop, replay, seek, previewNote, setVolume, setMuted, setLooping, exportWav, subscribeToNotes } = useAudioEngine(composition);
  const { compositions, loading, error: dbError, dbAvailable, fetchCompositions, saveComposition, deleteComposition } = useCompositions();

  const [hasPendingChanges, setHasPendingChanges] = useState(false);

  const toastTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type });
    if (toastTimeout.current) clearTimeout(toastTimeout.current);
    toastTimeout.current = setTimeout(() => setToast(null), 3500);
  }, []);

  // ---- Generate ----
  const handleGenerate = useCallback(() => {
    if (isGenerating) return;
    setIsGenerating(true);
    stop();

    try {
      const recursionResult = computeRecursion(params);
      const music = mapRecursionToMusic(recursionResult, musicalScale, musicalKey, tempo);

      setResult(recursionResult);
      setComposition(music);
      setHasPendingChanges(false);
      showToast(`Generated "${music.title}" — ${recursionResult.totalNodes} nodes → ${music.notes.length} notes`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Generation failed', 'error');
    } finally {
      setIsGenerating(false);
    }
  }, [params, musicalKey, musicalScale, tempo, isGenerating, stop, showToast]);

  // ---- Auto-generate on first load ----
  useEffect(() => {
    handleGenerate();
    fetchCompositions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Save ----
  const handleSave = useCallback(async () => {
    if (!composition || !result || isSaving) return;
    setIsSaving(true);
    const saved = await saveComposition(composition, result.parameters, colorScheme);
    setIsSaving(false);
    if (saved) {
      showToast('Composition saved to MongoDB! 🎵', 'success');
    } else {
      showToast(dbAvailable === false ? 'MongoDB is offline. Start MongoDB to save.' : 'Save failed.', 'error');
    }
  }, [composition, result, colorScheme, isSaving, saveComposition, dbAvailable, showToast]);

  // ---- Load saved composition ----
  const handleLoadComposition = useCallback((
    loadedParams: RecursionParameters,
    key: MusicalKey,
    scale: MusicalScale,
    loadedTempo: number,
    loadedColorScheme?: string
  ) => {
    stop();
    setParams(loadedParams);
    setMusicalKey(key);
    setMusicalScale(scale);
    setTempo(loadedTempo);
    if (loadedColorScheme && ['aurora', 'ember', 'ocean', 'forest'].includes(loadedColorScheme)) {
      setColorScheme(loadedColorScheme as typeof colorScheme);
    }

    const recursionResult = computeRecursion(loadedParams);
    const music = mapRecursionToMusic(recursionResult, scale, key, loadedTempo);
    setResult(recursionResult);
    setComposition(music);
    setHasPendingChanges(false);
    showToast(`Loaded "${music.title}"`, 'success');
  }, [stop, showToast]);

  // ---- Params change ----
  const handleParamsChange = useCallback((partial: Partial<RecursionParameters>) => {
    setParams(prev => ({ ...prev, ...partial }));
    setHasPendingChanges(true);
  }, []);

  const handleMusicalKeyChange = useCallback((k: MusicalKey) => {
    setMusicalKey(k);
    setHasPendingChanges(true);
  }, []);

  const handleMusicalScaleChange = useCallback((s: MusicalScale) => {
    setMusicalScale(s);
    setHasPendingChanges(true);
  }, []);

  const handleTempoChange = useCallback((t: number) => {
    setTempo(t);
    setHasPendingChanges(true);
  }, []);

  const handleColorSchemeChange = useCallback((v: string) => {
    setColorScheme(v as 'aurora' | 'ember' | 'ocean' | 'forest');
  }, []);

  const handleNodeClick = useCallback((pitch?: string) => {
    if (pitch) previewNote(pitch);
  }, [previewNote]);

  const handleMuteToggle = useCallback(() => {
    setMuted(!audioState.isMuted);
  }, [setMuted, audioState.isMuted]);

  const handleLoopToggle = useCallback(() => {
    setLooping(!audioState.isLooping);
  }, [setLooping, audioState.isLooping]);

  // ---- Spacebar Play/Pause shortcut ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
      e.preventDefault();
      if (audioState.isPlaying) {
        pause();
      } else {
        play();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [audioState.isPlaying, play, pause]);

  return (
    <div className="relative min-h-screen bg-void overflow-hidden">
      {/* Ambient background */}
      <div className="fixed inset-0 z-0">
        <div className="absolute inset-0 bg-grid opacity-100" />
        <div className="absolute inset-0"
          style={{
            background: 'radial-gradient(ellipse 80% 60% at 50% 10%, rgba(0,180,255,0.06) 0%, transparent 60%)',
          }}
        />
        <div className="absolute inset-0"
          style={{
            background: 'radial-gradient(ellipse 60% 40% at 80% 80%, rgba(124,58,237,0.05) 0%, transparent 50%)',
          }}
        />
      </div>

      {/* Layout */}
      <div className="relative z-10 flex flex-col min-h-screen lg:h-screen lg:max-h-screen">
        {/* Header */}
        <Header
          onSave={handleSave}
          canSave={!!composition}
          isSaving={isSaving}
        />

        {/* Main content */}
        <div className="flex flex-col lg:flex-row flex-1 lg:overflow-hidden">
          {/* ---- LEFT SIDEBAR: Controls ---- */}
          <aside className="order-2 lg:order-1 w-full lg:w-80 xl:w-96 shrink-0 border-b lg:border-b-0 lg:border-r border-white/5 lg:overflow-y-auto p-4 space-y-4 bg-abyss/50">
            <RecursionControls
              params={params}
              musicalKey={musicalKey}
              musicalScale={musicalScale}
              tempo={tempo}
              colorScheme={colorScheme}
              isGenerating={isGenerating}
              hasPendingChanges={hasPendingChanges}
              onParamsChange={handleParamsChange}
              onMusicalKeyChange={handleMusicalKeyChange}
              onMusicalScaleChange={handleMusicalScaleChange}
              onTempoChange={handleTempoChange}
              onColorSchemeChange={handleColorSchemeChange}
              onGenerate={handleGenerate}
            />
          </aside>

          {/* ---- CENTER: Visualization + Player ---- */}
          <main className="order-1 lg:order-2 flex-1 flex flex-col lg:overflow-hidden">
            {/* Visualization */}
            <div className="flex-1 relative min-h-[320px] sm:min-h-[380px] lg:min-h-0 overflow-hidden">
              <VisualizationCanvas
                result={result}
                composition={composition}
                subscribeToNotes={subscribeToNotes}
                onNodeClick={handleNodeClick}
                colorScheme={colorScheme}
                showParticles={showParticles}
                className="absolute inset-0"
              />

              {/* Generating overlay */}
              <AnimatePresence>
                {isGenerating && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 flex items-center justify-center bg-void/60 backdrop-blur-sm"
                  >
                    <div className="text-center space-y-4">
                      <div className="relative mx-auto w-16 h-16">
                        <div className="absolute inset-0 rounded-full border-2 border-cyan-400/20 animate-ping" />
                        <div className="absolute inset-2 rounded-full border-2 border-cyan-400/40 animate-spin" />
                        <div className="absolute inset-4 rounded-full bg-cyan-400/20" />
                      </div>
                      <p className="text-cyan-400 font-medium">Computing recursion…</p>
                      <p className="text-white/40 text-sm">Building the tree and mapping to music</p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Corner info overlay */}
              {result && composition && (
                <div className="absolute top-4 left-4 flex flex-col gap-1">
                  <div className="glass-panel rounded-lg px-3 py-1.5 text-xs font-mono text-white/50">
                    {result.totalNodes} nodes · {composition.notes.length} notes · {Math.round(composition.duration)}s
                  </div>
                </div>
              )}
            </div>

            {/* Audio Player */}
            <div className="p-4 border-t border-white/5 bg-abyss/50">
              <AudioPlayer
                composition={composition}
                isPlaying={audioState.isPlaying}
                isPaused={audioState.isPaused}
                currentTime={audioState.currentTime}
                duration={audioState.duration}
                volume={audioState.volume}
                isMuted={audioState.isMuted}
                isLooping={audioState.isLooping}
                isExporting={audioState.isExporting}
                exportProgress={audioState.exportProgress}
                error={audioState.error}
                onPlay={play}
                onPause={pause}
                onStop={stop}
                onReplay={replay}
                onSeek={seek}
                onVolumeChange={setVolume}
                onMuteToggle={handleMuteToggle}
                onLoopToggle={handleLoopToggle}
                onExport={exportWav}
                onRegenerate={handleGenerate}
              />
            </div>
          </main>

          {/* ---- RIGHT SIDEBAR: Stats + Saved ---- */}
          <aside className="order-3 w-full lg:w-72 xl:w-80 shrink-0 border-t lg:border-t-0 lg:border-l border-white/5 lg:overflow-y-auto p-4 space-y-4 bg-abyss/50">
            <RecursionStats result={result} composition={composition} />
            <SavedSoundscapes
              compositions={compositions}
              loading={loading}
              error={dbError}
              dbAvailable={dbAvailable}
              onLoad={handleLoadComposition}
              onDelete={deleteComposition}
              onRefresh={fetchCompositions}
            />

            {/* Visual options */}
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs text-white/50 uppercase tracking-widest mb-3">Visualization</p>
              <label className="flex items-center justify-between cursor-pointer group">
                <span className="text-sm text-white/70 group-hover:text-white transition-colors">Particles</span>
                <button
                  onClick={() => setShowParticles(p => !p)}
                  className={cn(
                    'relative w-9 h-5 rounded-full transition-all duration-300',
                    showParticles ? 'bg-cyan-500' : 'bg-white/15'
                  )}
                  role="switch"
                  aria-checked={showParticles}
                  aria-label="Toggle particles"
                >
                  <span className={cn(
                    'absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform duration-300',
                    showParticles ? 'translate-x-4' : 'translate-x-0'
                  )} />
                </button>
              </label>
            </div>
          </aside>
        </div>
      </div>

      {/* Toast */}
      <AnimatePresence>
        {toast && <Toast key={toast.message} message={toast.message} type={toast.type} />}
      </AnimatePresence>
    </div>
  );
}
