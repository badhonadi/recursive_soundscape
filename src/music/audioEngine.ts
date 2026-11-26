// ============================================================
// TONE.JS AUDIO ENGINE
// Client-side only — handles all synthesis and playback
// ============================================================

import type { MusicComposition, MusicalNote, HarmonyEvent } from '@/types';

// Dynamic import guard for SSR
let Tone: typeof import('tone') | null = null;

export interface AudioEngineState {
  isInitialized: boolean;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
}

export type AudioEventCallback = (event: {
  type: 'note' | 'chord' | 'timeupdate' | 'ended' | 'error';
  data?: unknown;
}) => void;

class AudioEngine {
  private initialized = false;
  private playing = false;
  private looping = false;
  private endTimeout: ReturnType<typeof setTimeout> | null = null;
  private startTime = 0;
  private rafId: number | null = null;
  private callbacks: AudioEventCallback[] = [];
  private composition: MusicComposition | null = null;
  private currentTimeSeconds = 0;
  private nextNoteIdx = 0;
  private lastTimeEmitMs = 0;

  // Tone.js instruments
  private padSynth: import('tone').PolySynth | null = null;
  private bassSynth: import('tone').MonoSynth | null = null;
  private arpSynth: import('tone').PolySynth | null = null;
  private ambientOsc: import('tone').Oscillator | null = null;
  private masterVolume: import('tone').Volume | null = null;
  private reverb: import('tone').Reverb | null = null;
  private delay: import('tone').FeedbackDelay | null = null;
  private limiter: import('tone').Limiter | null = null;

  async initialize(): Promise<void> {
    if (this.initialized) return;

    try {
      Tone = await import('tone');

      // Master effects chain
      this.limiter = new Tone.Limiter(-3).toDestination();
      this.masterVolume = new Tone.Volume(-6).connect(this.limiter);
      this.reverb = new Tone.Reverb({ decay: 4, wet: 0.4 }).connect(this.masterVolume);
      this.delay = new Tone.FeedbackDelay({ delayTime: '8n', feedback: 0.3, wet: 0.2 }).connect(this.reverb);

      // Pad synth — warm, sustained pads
      this.padSynth = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'sine' },
        envelope: { attack: 1.2, decay: 0.5, sustain: 0.8, release: 3 },
        volume: -8,
      }).connect(this.reverb);

      // Bass synth — deep, slow bass
      this.bassSynth = new Tone.MonoSynth({
        oscillator: { type: 'sine' },
        envelope: { attack: 0.8, decay: 0.3, sustain: 0.9, release: 2.5 },
        filterEnvelope: {
          attack: 0.5,
          decay: 0.3,
          sustain: 0.8,
          release: 1.5,
          baseFrequency: 80,
          octaves: 2,
        },
        volume: -6,
      }).connect(this.masterVolume);

      // Arp synth — plucky arpeggio
      this.arpSynth = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.02, decay: 0.4, sustain: 0.1, release: 1.2 },
        volume: -14,
      }).connect(this.delay);

      this.initialized = true;
    } catch (err) {
      console.error('Audio engine initialization failed:', err);
      throw new Error('Audio initialization failed. Please allow audio in your browser.');
    }
  }

  async startAudioContext(): Promise<void> {
    if (!Tone) await this.initialize();
    await Tone!.start();
  }

  setVolume(vol: number): void {
    // vol: 0-1
    if (this.masterVolume) {
      this.masterVolume.volume.value = vol <= 0 ? -Infinity : (vol - 1) * 40;
    }
  }

  setMuted(muted: boolean): void {
    if (this.masterVolume) {
      this.masterVolume.mute = muted;
    }
  }

  setLooping(looping: boolean): void {
    this.looping = looping;
  }

  async seek(timeSeconds: number): Promise<void> {
    if (!this.composition) return;
    const clamped = Math.max(0, Math.min(this.composition.duration, timeSeconds));
    const wasPlaying = this.playing;
    if (wasPlaying) {
      this.pause();
    }
    this.currentTimeSeconds = clamped;
    this.emit({
      type: 'timeupdate',
      data: { currentTime: clamped, duration: this.composition.duration },
    });
    if (wasPlaying) {
      await this.play(undefined, false);
    }
  }

  on(callback: AudioEventCallback): () => void {
    this.callbacks.push(callback);
    return () => {
      this.callbacks = this.callbacks.filter(cb => cb !== callback);
    };
  }

  private emit(event: Parameters<AudioEventCallback>[0]) {
    this.callbacks.forEach(cb => cb(event));
  }

  async loadComposition(composition: MusicComposition): Promise<void> {
    this.stop();
    this.composition = composition;
    this.currentTimeSeconds = 0;
  }

  async play(composition?: MusicComposition, fromStart = false): Promise<void> {
    if (!this.initialized) await this.initialize();
    await this.startAudioContext();

    const isSameComp = !composition || composition.id === this.composition?.id;
    const resumeOffset = !fromStart && isSameComp && this.currentTimeSeconds > 0 && this.currentTimeSeconds < (this.composition?.duration ?? 0)
      ? this.currentTimeSeconds
      : 0;

    if (composition) {
      this.composition = composition;
    }
    if (!this.composition) return;

    this.stop(); // clear any existing schedule
    this.currentTimeSeconds = resumeOffset;
    this.playing = true;
    this.startTime = Tone!.now() + 0.1 - resumeOffset; // align timeline with resumeOffset

    const comp = this.composition;
    const now = Tone!.now() + 0.1;
    const remainingDuration = Math.max(1, comp.duration - resumeOffset);

    // Schedule ambient drone for remaining duration
    this.scheduleAmbient(comp.ambientFrequency, remainingDuration, now);

    // Schedule harmony (chords) at or after resumeOffset
    for (const chord of comp.harmony) {
      if (chord.time + chord.duration > resumeOffset) {
        const shiftedChord: HarmonyEvent = {
          ...chord,
          time: Math.max(0, chord.time - resumeOffset),
          duration: chord.time < resumeOffset ? chord.time + chord.duration - resumeOffset : chord.duration,
        };
        this.scheduleChord(shiftedChord, now);
      }
    }

    // Schedule melody notes at or after resumeOffset
    this.nextNoteIdx = comp.notes.length;
    for (let i = 0; i < comp.notes.length; i++) {
      const note = comp.notes[i];
      if (note.time >= resumeOffset) {
        if (i < this.nextNoteIdx) this.nextNoteIdx = i;
        this.scheduleNote(note, now - resumeOffset);
      }
    }

    this.lastTimeEmitMs = 0;

    // Start time-update & visual note-sync loop
    this.startTimeUpdateLoop(comp.duration);

    // Schedule end (loop seamlessly if enabled)
    this.endTimeout = setTimeout(() => {
      if (this.playing) {
        if (this.looping) {
          this.play(undefined, true);
        } else {
          this.playing = false;
          this.currentTimeSeconds = 0;
          this.emit({ type: 'ended' });
          this.stopAmbient();
        }
      }
    }, (remainingDuration + 1) * 1000);
  }

  async replay(): Promise<void> {
    await this.play(undefined, true);
  }

  async previewNote(pitch: string, duration = 0.8): Promise<void> {
    if (!this.initialized) await this.initialize();
    await this.startAudioContext();
    try {
      this.arpSynth?.triggerAttackRelease(pitch, duration, Tone!.now(), 0.65);
    } catch {}
  }

  private scheduleAmbient(freq: number, duration: number, now: number): void {
    if (!Tone || !this.masterVolume) return;

    // Drone: warm sine at fundamental with smooth 1.5s fade-in and fade-out
    this.ambientOsc = new Tone.Oscillator({
      frequency: freq,
      type: 'sine',
      volume: -60,
    }).connect(this.reverb!);

    this.ambientOsc.start(now).stop(now + duration + 2);
    this.ambientOsc.volume.rampTo(-28, 1.5, now);
    if (duration > 3) {
      this.ambientOsc.volume.rampTo(-60, 1.5, now + duration);
    }
  }

  private stopAmbient(): void {
    try {
      this.ambientOsc?.stop();
      this.ambientOsc?.dispose();
      this.ambientOsc = null;
    } catch {}
  }

  private scheduleChord(chord: HarmonyEvent, now: number): void {
    if (!this.padSynth || !Tone) return;

    const triggerTime = now + chord.time;
    const duration = chord.duration * 0.9; // slight gap

    try {
      this.padSynth.triggerAttackRelease(
        chord.chord,
        duration,
        triggerTime,
        0.3 // soft velocity for pads
      );
    } catch {}
  }

  private scheduleNote(note: MusicalNote, now: number): void {
    if (!Tone) return;

    const triggerTime = now + note.time;
    const duration = note.duration * 0.85;
    const velocity = note.velocity;

    try {
      switch (note.instrument) {
        case 'pad':
          this.padSynth?.triggerAttackRelease(note.pitch, duration, triggerTime, velocity * 0.5);
          break;
        case 'bell':
          this.arpSynth?.triggerAttackRelease(note.pitch, Math.min(duration, 1.5), triggerTime, velocity * 0.7);
          break;
        case 'bass':
          this.bassSynth?.triggerAttackRelease(note.pitch, duration, triggerTime, velocity);
          break;
        case 'arp':
          this.arpSynth?.triggerAttackRelease(note.pitch, duration, triggerTime, velocity);
          break;
        default:
          this.arpSynth?.triggerAttackRelease(note.pitch, duration, triggerTime, velocity * 0.6);
      }
    } catch {}
  }

  private startTimeUpdateLoop(duration: number): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);

    const update = (frameNow: number) => {
      if (!this.playing || !Tone) return;

      this.currentTimeSeconds = Math.min(
        duration,
        Math.max(0, Tone.now() - this.startTime)
      );

      // Emit visual note events in frame-accurate sync (zero setTimeouts)
      const notes = this.composition?.notes;
      if (notes) {
        while (this.nextNoteIdx < notes.length && notes[this.nextNoteIdx].time <= this.currentTimeSeconds) {
          this.emit({ type: 'note', data: notes[this.nextNoteIdx] });
          this.nextNoteIdx++;
        }
      }

      // Throttle React state timeupdate to ~10Hz to avoid 60fps React re-renders
      if (frameNow - this.lastTimeEmitMs >= 100 || this.currentTimeSeconds >= duration) {
        this.lastTimeEmitMs = frameNow;
        this.emit({ type: 'timeupdate', data: { currentTime: this.currentTimeSeconds, duration } });
      }

      if (this.currentTimeSeconds < duration) {
        this.rafId = requestAnimationFrame(update);
      }
    };

    this.rafId = requestAnimationFrame(update);
  }

  pause(): void {
    if (!this.playing) return;
    this.playing = false;

    // Silence everything
    this.padSynth?.releaseAll();
    this.arpSynth?.releaseAll();
    this.bassSynth?.triggerRelease();
    this.stopAmbient();

    this.clearScheduled();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  stop(): void {
    this.playing = false;
    this.currentTimeSeconds = 0;

    this.padSynth?.releaseAll();
    this.arpSynth?.releaseAll();
    this.bassSynth?.triggerRelease();
    this.stopAmbient();

    this.clearScheduled();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private clearScheduled(): void {
    if (this.endTimeout !== null) {
      clearTimeout(this.endTimeout);
      this.endTimeout = null;
    }
    try { Tone?.Transport.cancel(); } catch {}
  }

  getCurrentTime(): number { return this.currentTimeSeconds; }
  isPlaying(): boolean { return this.playing; }

  // ---- WAV Export ----
  async exportWav(composition: MusicComposition): Promise<Blob> {
    if (!Tone) await this.initialize();

    // Use OfflineContext to render the composition
    const sampleRate = 44100;
    const channels = 2;
    const durationSecs = composition.duration + 2;

    const offlineBuffer = await Tone!.Offline(async () => {
      const ToneLib = Tone!;
      const vol = new ToneLib.Volume(-6).toDestination();
      const rev = new ToneLib.Reverb({ decay: 3, wet: 0.35 }).connect(vol);
      const dly = new ToneLib.FeedbackDelay({ delayTime: '8n', feedback: 0.25, wet: 0.15 }).connect(rev);

      const pad = new ToneLib.PolySynth(ToneLib.Synth, {
        oscillator: { type: 'sine' },
        envelope: { attack: 1.2, decay: 0.5, sustain: 0.8, release: 3 },
        volume: -8,
      }).connect(rev);

      const arp = new ToneLib.PolySynth(ToneLib.Synth, {
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.02, decay: 0.4, sustain: 0.1, release: 1.2 },
        volume: -14,
      }).connect(dly);

      const bass = new ToneLib.MonoSynth({
        oscillator: { type: 'sine' },
        envelope: { attack: 0.8, decay: 0.3, sustain: 0.9, release: 2.5 },
        volume: -6,
      }).connect(vol);

      const drone = new ToneLib.Oscillator({
        frequency: composition.ambientFrequency,
        type: 'sine',
        volume: -30,
      }).connect(rev);
      drone.start(0).stop(composition.duration + 1.5);

      // Schedule all notes
      for (const chord of composition.harmony) {
        pad.triggerAttackRelease(chord.chord, chord.duration * 0.9, chord.time, 0.3);
      }

      for (const note of composition.notes) {
        const dur = note.duration * 0.85;
        const vel = note.velocity;
        try {
          if (note.instrument === 'bass') {
            bass.triggerAttackRelease(note.pitch, dur, note.time, vel);
          } else if (note.instrument === 'arp' || note.instrument === 'bell') {
            arp.triggerAttackRelease(note.pitch, dur, note.time, vel);
          } else {
            pad.triggerAttackRelease(note.pitch, dur, note.time, vel * 0.5);
          }
        } catch {}
      }
    }, durationSecs, channels, sampleRate);

    // ToneAudioBuffer wraps the native AudioBuffer
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const nativeBuffer: AudioBuffer = (offlineBuffer as any).get?.() ?? offlineBuffer;

    // Convert AudioBuffer to WAV blob
    return audioBufferToWav(nativeBuffer);
  }

  dispose(): void {
    this.stop();
    this.padSynth?.dispose();
    this.bassSynth?.dispose();
    this.arpSynth?.dispose();
    this.ambientOsc?.dispose();
    this.masterVolume?.dispose();
    this.reverb?.dispose();
    this.delay?.dispose();
    this.limiter?.dispose();
    this.initialized = false;
  }
}

// ---- WAV encoding ----
function audioBufferToWav(buffer: AudioBuffer | { numberOfChannels: number; sampleRate: number; length: number; getChannelData: (ch: number) => Float32Array }): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const format = 1; // PCM
  const bitDepth = 16;
  const numSamples = buffer.length;
  const blockAlign = (numChannels * bitDepth) / 8;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;
  const bufferSize = 44 + dataSize;

  const arrayBuffer = new ArrayBuffer(bufferSize);
  const view = new DataView(arrayBuffer);

  // RIFF header
  writeString(view, 0, 'RIFF');
  view.setUint32(4, bufferSize - 8, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, format, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeString(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  // Audio data — interleaved
  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = buffer.getChannelData(ch)[i];
      const clamped = Math.max(-1, Math.min(1, sample));
      view.setInt16(offset, clamped * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

function writeString(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

// Singleton
export const audioEngine = new AudioEngine();
export default audioEngine;
export type { AudioEngine };
