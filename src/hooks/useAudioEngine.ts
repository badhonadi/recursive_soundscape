// ============================================================
// CUSTOM HOOK: useAudioEngine
// ============================================================

'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import type { MusicComposition } from '@/types';

interface AudioState {
  isPlaying: boolean;
  isPaused: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  isLooping: boolean;
  isExporting: boolean;
  exportProgress: number;
  error: string | null;
}

export function useAudioEngine(composition: MusicComposition | null) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const engineRef = useRef<any>(null);
  const noteListenersRef = useRef<Set<(nodeId: string) => void>>(new Set());
  const [state, setState] = useState<AudioState>({
    isPlaying: false,
    isPaused: false,
    currentTime: 0,
    duration: composition?.duration ?? 0,
    volume: 0.8,
    isMuted: false,
    isLooping: false,
    isExporting: false,
    exportProgress: 0,
    error: null,
  });

  // Initialize engine
  useEffect(() => {
    let mounted = true;
    let unsubscribe: (() => void) | undefined;

    import('@/music/audioEngine').then(({ audioEngine }) => {
      if (!mounted) return;
      engineRef.current = audioEngine;

      unsubscribe = audioEngine.on((event) => {
        if (!mounted) return;
        if (event.type === 'timeupdate') {
          const data = event.data as { currentTime: number; duration: number };
          setState(prev => ({ ...prev, currentTime: data.currentTime, duration: data.duration }));
        } else if (event.type === 'ended') {
          setState(prev => ({ ...prev, isPlaying: false, isPaused: false, currentTime: 0 }));
        } else if (event.type === 'note') {
          const note = event.data as { nodeId: string };
          noteListenersRef.current.forEach(fn => fn(note.nodeId));
        } else if (event.type === 'error') {
          setState(prev => ({ ...prev, error: 'Audio error occurred', isPlaying: false }));
        }
      });
    });

    return () => {
      mounted = false;
      unsubscribe?.();
    };
  }, []);

  // Update duration when composition changes
  useEffect(() => {
    setState(prev => ({
      ...prev,
      duration: composition?.duration ?? 0,
      currentTime: 0,
      isPlaying: false,
      isPaused: false,
    }));
  }, [composition]);

  const subscribeToNotes = useCallback((listener: (nodeId: string) => void) => {
    noteListenersRef.current.add(listener);
    return () => {
      noteListenersRef.current.delete(listener);
    };
  }, []);

  const play = useCallback(async () => {
    if (!engineRef.current || !composition) return;
    try {
      setState(prev => ({ ...prev, error: null }));
      await engineRef.current.play(composition);
      setState(prev => ({ ...prev, isPlaying: true, isPaused: false }));
    } catch (err) {
      setState(prev => ({
        ...prev,
        error: err instanceof Error ? err.message : 'Failed to start audio',
        isPlaying: false,
      }));
    }
  }, [composition]);

  const pause = useCallback(() => {
    engineRef.current?.pause();
    setState(prev => ({ ...prev, isPlaying: false, isPaused: true }));
  }, []);

  const stop = useCallback(() => {
    engineRef.current?.stop();
    setState(prev => ({ ...prev, isPlaying: false, isPaused: false, currentTime: 0 }));
  }, []);

  const replay = useCallback(async () => {
    if (!engineRef.current || !composition) return;
    try {
      setState(prev => ({ ...prev, error: null, currentTime: 0 }));
      await engineRef.current.play(composition, true);
      setState(prev => ({ ...prev, isPlaying: true, isPaused: false }));
    } catch (err) {
      setState(prev => ({
        ...prev,
        error: err instanceof Error ? err.message : 'Failed to replay audio',
        isPlaying: false,
      }));
    }
  }, [composition]);

  const previewNote = useCallback(async (pitch: string) => {
    if (!engineRef.current) return;
    await engineRef.current.previewNote(pitch);
  }, []);

  const setVolume = useCallback((vol: number) => {
    engineRef.current?.setVolume(vol);
    setState(prev => ({ ...prev, volume: vol }));
  }, []);

  const setMuted = useCallback((muted: boolean) => {
    engineRef.current?.setMuted(muted);
    setState(prev => ({ ...prev, isMuted: muted }));
  }, []);

  const setLooping = useCallback((looping: boolean) => {
    engineRef.current?.setLooping(looping);
    setState(prev => ({ ...prev, isLooping: looping }));
  }, []);

  const seek = useCallback(async (timeSeconds: number) => {
    if (!engineRef.current) return;
    await engineRef.current.seek(timeSeconds);
  }, []);

  const exportWav = useCallback(async () => {
    if (!engineRef.current || !composition) return;

    setState(prev => ({ ...prev, isExporting: true, exportProgress: 0, error: null }));

    const progressInterval = setInterval(() => {
      setState(prev => ({
        ...prev,
        exportProgress: Math.min(prev.exportProgress + 0.08, 0.9),
      }));
    }, 500);

    try {
      const blob = await engineRef.current.exportWav(composition);

      setState(prev => ({ ...prev, exportProgress: 1 }));

      const { downloadBlob } = await import('@/lib/utils');
      const filename = `${composition.title.replace(/[^a-z0-9]/gi, '_')}.wav`;
      downloadBlob(blob, filename);

      setTimeout(() => {
        setState(prev => ({ ...prev, isExporting: false, exportProgress: 0 }));
      }, 1000);
    } catch (err) {
      setState(prev => ({
        ...prev,
        isExporting: false,
        exportProgress: 0,
        error: err instanceof Error ? err.message : 'Export failed',
      }));
    } finally {
      clearInterval(progressInterval);
    }
  }, [composition]);

  return { state, play, pause, stop, replay, seek, previewNote, setVolume, setMuted, setLooping, exportWav, subscribeToNotes };
}
