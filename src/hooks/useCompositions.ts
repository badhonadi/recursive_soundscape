// ============================================================
// CUSTOM HOOK: useCompositions (MongoDB CRUD)
// ============================================================

'use client';

import { useState, useCallback, useRef } from 'react';
import { getOrCreateSessionId } from '@/lib/utils';
import type { SavedComposition, MusicComposition, RecursionParameters, ApiResponse } from '@/types';

export function useCompositions() {
  const [compositions, setCompositions] = useState<SavedComposition[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dbAvailable, setDbAvailable] = useState<boolean | null>(null);
  const fetchingRef = useRef(false);

  const getHeaders = useCallback(() => ({
    'x-session-id': typeof window !== 'undefined' ? getOrCreateSessionId() : 'ssr',
    'Content-Type': 'application/json',
  }), []);

  const checkHealth = useCallback(async () => {
    try {
      const res = await fetch('/api/health');
      setDbAvailable(res.ok);
    } catch {
      setDbAvailable(false);
    }
  }, []);

  const fetchCompositions = useCallback(async () => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/compositions', { headers: getHeaders() });
      const json: ApiResponse<{ compositions: SavedComposition[]; total: number }> = await res.json();
      if (json.success && json.data) {
        setCompositions(json.data.compositions);
        setTotal(json.data.total);
        setDbAvailable(true);
      } else {
        setError(json.error ?? 'Failed to load compositions');
        if (res.status === 503) setDbAvailable(false);
      }
    } catch {
      setError('Network error while loading compositions');
      setDbAvailable(false);
    } finally {
      fetchingRef.current = false;
      setLoading(false);
    }
  }, [getHeaders]);

  const saveComposition = useCallback(async (
    comp: MusicComposition,
    params: RecursionParameters,
    colorScheme: string = 'aurora'
  ): Promise<SavedComposition | null> => {
    setError(null);
    try {
      const payload = {
        title: comp.title,
        algorithm: comp.algorithm,
        recursionParameters: params,
        musicalParameters: {
          key: comp.key,
          scale: comp.scale,
          tempo: comp.tempo,
          duration: comp.duration,
          ambientFrequency: comp.ambientFrequency,
        },
        visualizationSettings: {
          colorScheme,
          showParticles: true,
          animationSpeed: 1,
        },
        audioMetadata: {
          totalNotes: comp.notes.length,
          maxDepth: comp.maxDepth,
          nodeCount: comp.nodeCount,
        },
      };

      const res = await fetch('/api/compositions', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });

      const json: ApiResponse<SavedComposition> = await res.json();
      if (json.success && json.data) {
        setCompositions(prev => [json.data!, ...prev]);
        setTotal(prev => prev + 1);
        setDbAvailable(true);
        return json.data;
      } else {
        setError(json.error ?? 'Failed to save composition');
        if (res.status === 503) setDbAvailable(false);
        return null;
      }
    } catch {
      setError('Network error while saving composition');
      return null;
    }
  }, [getHeaders]);

  const deleteComposition = useCallback(async (id: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/compositions/${id}`, {
        method: 'DELETE',
        headers: getHeaders(),
      });
      if (res.ok) {
        setCompositions(prev => prev.filter(c => c._id !== id));
        setTotal(prev => Math.max(0, prev - 1));
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [getHeaders]);

  return {
    compositions,
    total,
    loading,
    error,
    dbAvailable,
    fetchCompositions,
    saveComposition,
    deleteComposition,
    checkHealth,
  };
}
