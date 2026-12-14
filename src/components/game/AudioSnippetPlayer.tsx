import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DAILY_DURATIONS_SEC, type NepaliSong } from '../../types/songless.ts';
import { PauseGlyph, PlayGlyph, VolumeIcon } from '../icons/SonglessIcons.tsx';

interface AudioSnippetPlayerProps {
  songId: string;
  previewUrl?: string | null;
  searchQuery?: string;
  startOffsetSec?: number;
  unlockedSeconds: number;
  isComplete: boolean;
  durations?: readonly number[];
}

interface DecodedTrackEntry {
  buffer: AudioBuffer;
  bestStartByMax: Map<number, number>;
}

const decodedCache = new Map<string, DecodedTrackEntry>();
const inFlightDecodes = new Map<string, Promise<DecodedTrackEntry | null>>();
let sharedAudioCtx: AudioContext | null = null;

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAudioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (Ctx) {
      sharedAudioCtx = new Ctx();
    }
  }
  return sharedAudioCtx;
}

export function buildAudioProxyUrl(
  songId: string,
  previewUrl?: string | null,
  searchQuery?: string,
): string {
  const params = new URLSearchParams();
  if (previewUrl) params.set('url', previewUrl);
  if (searchQuery) params.set('q', searchQuery);
  const qs = params.toString();
  return `/api/audio/${encodeURIComponent(songId)}${qs ? `?${qs}` : ''}`;
}

/**
 * Analyzes the 30s preview buffer to skip silent/slow intros and find a vibrant,
 * recognizable musical onset/hook window with enough remaining audio for reveals.
 */
function findBestGuessOffset(buffer: AudioBuffer, maxSnippetSec: number): number {
  const sampleRate = buffer.sampleRate;
  const data = buffer.getChannelData(0);
  const totalSec = buffer.duration;
  const reserveSec = Math.min(Math.max(maxSnippetSec, 8), Math.max(0, totalSec - 0.5));
  const maxScanSec = Math.max(0, totalSec - reserveSec);

  if (maxScanSec < 1) return 0;

  const frameSec = 0.2;
  const samplesPerFrame = Math.floor(sampleRate * frameSec);
  const numFrames = Math.floor((maxScanSec * sampleRate) / samplesPerFrame);
  if (numFrames < 5) return 0;

  const rmsValues = new Float32Array(numFrames);
  let peakRms = 0;

  for (let f = 0; f < numFrames; f++) {
    const start = f * samplesPerFrame;
    let sumSq = 0;
    const step = 4;
    let count = 0;
    for (let i = start; i < start + samplesPerFrame && i < data.length; i += step) {
      const s = data[i];
      sumSq += s * s;
      count++;
    }
    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    rmsValues[f] = rms;
    if (rms > peakRms) peakRms = rms;
  }

  if (peakRms < 0.01) return 0;

  // Skip the first 0.6s (3 frames) to avoid abrupt intro fades when strong hooks exist later
  const startFrame = numFrames > 15 ? 3 : 0;
  const lookaheadFrames = 10;
  let bestFrame = startFrame;
  let bestScore = -1;

  for (let f = startFrame; f < numFrames; f++) {
    if (rmsValues[f] < peakRms * 0.35) continue;

    let energySum = 0;
    let counted = 0;
    for (let k = 0; k < lookaheadFrames && f + k < numFrames; k++) {
      energySum += rmsValues[f + k];
      counted++;
    }
    const avgEnergy = counted > 0 ? energySum / counted : 0;
    const prevRms = f > 0 ? rmsValues[f - 1] : 0;
    const onsetBonus = rmsValues[f] > prevRms * 1.2 ? peakRms * 0.14 : 0;
    const score = avgEnergy + onsetBonus;

    if (score > bestScore) {
      bestScore = score;
      bestFrame = f;
    }
  }

  const chosenSec = Math.max(0, bestFrame * frameSec - 0.04);
  return Math.min(chosenSec, maxScanSec);
}

function getBestStartForLimit(entry: DecodedTrackEntry, maxSnippetSec: number): number {
  const bucket = Math.ceil(maxSnippetSec);
  const existing = entry.bestStartByMax.get(bucket);
  if (typeof existing === 'number') return existing;
  const computed = findBestGuessOffset(entry.buffer, bucket);
  entry.bestStartByMax.set(bucket, computed);
  return computed;
}

async function decodeTrackAudio(
  cacheKey: string,
  audioUrl: string,
  maxSnippetSec: number,
): Promise<DecodedTrackEntry | null> {
  const cached = decodedCache.get(cacheKey);
  if (cached) return cached;

  const existingFlight = inFlightDecodes.get(cacheKey);
  if (existingFlight) return existingFlight;

  const ctx = getSharedAudioContext();
  if (!ctx) return null;

  const task = (async (): Promise<DecodedTrackEntry | null> => {
    try {
      const res = await fetch(audioUrl);
      if (!res.ok) return null;
      const arrayBuf = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf);
      const entry: DecodedTrackEntry = {
        buffer: decoded,
        bestStartByMax: new Map(),
      };
      getBestStartForLimit(entry, maxSnippetSec);
      if (decodedCache.size >= 40) {
        const firstKey = decodedCache.keys().next().value;
        if (firstKey) decodedCache.delete(firstKey);
      }
      decodedCache.set(cacheKey, entry);
      return entry;
    } catch {
      return null;
    } finally {
      inFlightDecodes.delete(cacheKey);
    }
  })();

  inFlightDecodes.set(cacheKey, task);
  return task;
}

export function prewarmSongAudio(
  song: Pick<NepaliSong, 'id' | 'previewUrl' | 'searchQuery'>,
  maxSnippetSec = 15,
): void {
  const url = buildAudioProxyUrl(song.id, song.previewUrl, song.searchQuery);
  const cacheKey = `${song.id}:${song.previewUrl || ''}`;
  void decodeTrackAudio(cacheKey, url, maxSnippetSec);
}

export function AudioSnippetPlayer({
  songId,
  previewUrl,
  searchQuery,
  startOffsetSec,
  unlockedSeconds,
  isComplete,
  durations = DAILY_DURATIONS_SEC,
}: AudioSnippetPlayerProps) {
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const playStartPerfRef = useRef<number>(0);
  const activeKeyRef = useRef<string>('');

  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [isDecodedReady, setIsDecodedReady] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [muted, setMuted] = useState(false);

  const timelineMax = durations[durations.length - 1] ?? 15;
  const effectiveLimit = isComplete ? 30 : unlockedSeconds;
  const displayMax = isComplete ? 30 : timelineMax;

  const audioUrl = useMemo(
    () => buildAudioProxyUrl(songId, previewUrl, searchQuery),
    [songId, previewUrl, searchQuery],
  );
  const cacheKey = useMemo(
    () => `${songId}:${previewUrl || ''}`,
    [songId, previewUrl],
  );

  const stopPlayback = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.onended = null;
        sourceNodeRef.current.stop();
        sourceNodeRef.current.disconnect();
      } catch {
        // Already stopped
      }
      sourceNodeRef.current = null;
    }
    if (gainNodeRef.current) {
      try {
        gainNodeRef.current.disconnect();
      } catch {
        // Ignore
      }
      gainNodeRef.current = null;
    }
    setIsPlaying(false);
    setElapsedSec(0);
  }, []);

  // Immediately pre-decode original audio in background on mount/song change
  useEffect(() => {
    activeKeyRef.current = cacheKey;
    stopPlayback();
    setAudioError(null);
    setIsLoadingAudio(false);

    const cached = decodedCache.get(cacheKey);
    if (cached) {
      setIsDecodedReady(true);
      return;
    }

    setIsDecodedReady(false);
    let cancelled = false;
    void decodeTrackAudio(cacheKey, audioUrl, timelineMax).then((entry) => {
      if (cancelled || activeKeyRef.current !== cacheKey) return;
      if (entry) {
        setIsDecodedReady(true);
        setAudioError(null);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [audioUrl, cacheKey, stopPlayback, timelineMax]);

  useEffect(() => {
    return () => {
      stopPlayback();
    };
  }, [stopPlayback]);

  useEffect(() => {
    if (gainNodeRef.current && sharedAudioCtx) {
      gainNodeRef.current.gain.setValueAtTime(
        muted ? 0 : 1,
        sharedAudioCtx.currentTime,
      );
    }
  }, [muted]);

  const tickProgress = useCallback(
    (limitSec: number) => {
      const elapsed = (performance.now() - playStartPerfRef.current) / 1000;
      if (elapsed >= limitSec) {
        stopPlayback();
        return;
      }
      setElapsedSec(elapsed);
      rafRef.current = requestAnimationFrame(() => tickProgress(limitSec));
    },
    [stopPlayback],
  );

  const startBufferPlayback = useCallback(
    (ctx: AudioContext, entry: DecodedTrackEntry) => {
      stopPlayback();

      const maxAllowedStart = Math.max(0, entry.buffer.duration - effectiveLimit - 0.05);
      const rawStart =
        typeof startOffsetSec === 'number' && startOffsetSec > 0
          ? startOffsetSec
          : getBestStartForLimit(entry, timelineMax);
      const startOffset = isComplete ? 0 : Math.min(rawStart, maxAllowedStart);
      const availableDur = Math.max(0.2, entry.buffer.duration - startOffset);
      const playDuration = Math.min(effectiveLimit, availableDur);

      const source = ctx.createBufferSource();
      source.buffer = entry.buffer;

      const gain = ctx.createGain();
      const now = ctx.currentTime;
      const targetVol = muted ? 0 : 1;

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(targetVol, now + 0.015);
      if (playDuration > 0.1) {
        gain.gain.setValueAtTime(targetVol, now + playDuration - 0.04);
        gain.gain.linearRampToValueAtTime(0.001, now + playDuration);
      }

      source.connect(gain);
      gain.connect(ctx.destination);

      sourceNodeRef.current = source;
      gainNodeRef.current = gain;

      playStartPerfRef.current = performance.now();
      setIsPlaying(true);
      setAudioError(null);

      source.onended = () => {
        if (sourceNodeRef.current === source) {
          stopPlayback();
        }
      };

      source.start(0, startOffset, playDuration);
      rafRef.current = requestAnimationFrame(() => tickProgress(playDuration));
    },
    [effectiveLimit, isComplete, muted, startOffsetSec, stopPlayback, tickProgress, timelineMax],
  );

  const togglePlay = useCallback(async () => {
    if (isPlaying) {
      stopPlayback();
      return;
    }
    if (isLoadingAudio) return;

    const ctx = getSharedAudioContext();
    if (!ctx) {
      setAudioError('Audio playback is unavailable in this browser.');
      return;
    }

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Continue and attempt decode/play
      }
    }

    setAudioError(null);
    const cachedEntry = decodedCache.get(cacheKey);
    if (cachedEntry) {
      startBufferPlayback(ctx, cachedEntry);
      return;
    }

    setIsLoadingAudio(true);
    const entry = await decodeTrackAudio(cacheKey, audioUrl, timelineMax);
    if (activeKeyRef.current !== cacheKey) return;
    setIsLoadingAudio(false);

    if (!entry) {
      setAudioError('Original preview could not load. Tap Play to retry.');
      return;
    }

    setIsDecodedReady(true);
    startBufferPlayback(ctx, entry);
  }, [
    audioUrl,
    cacheKey,
    isLoadingAudio,
    isPlaying,
    startBufferPlayback,
    stopPlayback,
    timelineMax,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      void togglePlay();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay]);

  const unlockedPct = Math.min(100, (effectiveLimit / displayMax) * 100);
  const progressPct = Math.min(100, (elapsedSec / displayMax) * 100);

  return (
    <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-4 sm:p-5 space-y-4">
      {/* Progressive Timeline */}
      <div className="space-y-2">
        <div className="relative h-2.5 bg-[#0A0D0B] border border-[#242D26] rounded-full overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 bg-[#2C362E] transition-[width] duration-200"
            style={{ width: `${unlockedPct}%` }}
          />
          <div
            className="absolute inset-y-0 left-0 bg-[#2AC769]"
            style={{ width: `${progressPct}%` }}
          />

          {!isComplete &&
            durations.slice(0, -1).map((sec) => {
              const left = (sec / timelineMax) * 100;
              return (
                <span
                  key={sec}
                  aria-hidden="true"
                  className="absolute inset-y-0 w-px bg-[#0A0D0B]/90"
                  style={{ left: `${left}%` }}
                />
              );
            })}
        </div>

        <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#94A097]">
          <span>{elapsedSec.toFixed(1)}s</span>
          <span>
            {isComplete
              ? 'Full 30.0s preview unlocked'
              : `Unlocked: ${unlockedSeconds}s of ${timelineMax}s`}
          </span>
        </div>
      </div>

      {/* Minimalist Player Controls (Play/Pause only) */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="min-h-[44px] min-w-[44px] rounded-xl border border-[#273029] bg-[#1B211C] hover:bg-[#222923] text-[#C8D3CA] flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2AC769]"
        >
          <VolumeIcon muted={muted} />
        </button>

        <button
          type="button"
          onClick={() => void togglePlay()}
          disabled={isLoadingAudio}
          aria-label={
            isLoadingAudio
              ? 'Loading original preview'
              : isPlaying
                ? 'Stop snippet'
                : 'Play snippet'
          }
          title={
            isLoadingAudio
              ? 'Loading original preview'
              : isDecodedReady
                ? 'Play instant snippet'
                : 'Play snippet'
          }
          className="h-14 w-14 rounded-full bg-[#2AC769] hover:bg-[#36D677] active:scale-[0.96] disabled:opacity-80 text-[#07110A] flex items-center justify-center transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2AC769] focus-visible:ring-offset-2 focus-visible:ring-offset-[#151A16]"
        >
          {isLoadingAudio ? (
            <Loader2 className="w-6 h-6 animate-spin" />
          ) : isPlaying ? (
            <PauseGlyph className="w-6 h-6" />
          ) : (
            <PlayGlyph className="w-6 h-6 ml-0.5" />
          )}
        </button>

        <div className="min-w-[44px] text-right font-mono text-xs tabular-nums text-[#7C897F]">
          {isComplete ? '30s' : `${unlockedSeconds}s`}
        </div>
      </div>

      {audioError && (
        <div className="text-center text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-1.5">
          {audioError}
        </div>
      )}
    </div>
  );
}
