import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DAILY_DURATIONS_SEC, type NepaliSong } from '../../types/songless.ts';
import {
  isAllowedDirectAudioUrl,
  isApiBackendAvailable,
  markApiBackendStatus,
  resolveItunesSongMeta,
} from '../../utils/itunesClient.ts';
import { PauseGlyph, PlayGlyph, VolumeIcon } from '../icons/SonglessIcons.tsx';
import { emitGameplayActive } from '../layout/TopBar.tsx';

interface AudioSnippetPlayerProps {
  songId: string;
  previewUrl?: string | null;
  itunesTrackId?: string;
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
const directUrlCache = new Map<string, string>();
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

interface SongAudioLookupInput {
  id: string;
  previewUrl?: string | null;
  itunesTrackId?: string;
  searchQuery?: string;
}

async function fetchDirectPreviewUrl(song: SongAudioLookupInput): Promise<string | null> {
  if (isAllowedDirectAudioUrl(song.previewUrl)) {
    directUrlCache.set(song.id, song.previewUrl);
    return song.previewUrl;
  }
  const existing = directUrlCache.get(song.id);
  if (existing && isAllowedDirectAudioUrl(existing)) {
    return existing;
  }
  const resolved = await resolveItunesSongMeta({
    id: song.id,
    previewUrl: song.previewUrl,
    itunesTrackId: song.itunesTrackId,
    searchQuery: song.searchQuery,
  });
  if (resolved.previewUrl) {
    directUrlCache.set(song.id, resolved.previewUrl);
    return resolved.previewUrl;
  }
  return null;
}

async function fetchAudioArrayBuffer(song: SongAudioLookupInput): Promise<ArrayBuffer | null> {
  if (isApiBackendAvailable()) {
    try {
      const proxyUrl = buildAudioProxyUrl(song.id, song.previewUrl, song.searchQuery);
      const res = await fetch(proxyUrl);
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (res.ok && !ct.includes('text/html')) {
        return await res.arrayBuffer();
      }
      if (res.status === 404 || ct.includes('text/html')) {
        markApiBackendStatus(false);
      }
    } catch {
      // Fall through to direct iTunes CORS fetch
    }
  }

  const directUrl = await fetchDirectPreviewUrl(song);
  if (!directUrl) return null;

  try {
    const res = await fetch(directUrl);
    if (!res.ok) return null;
    return await res.arrayBuffer();
  } catch {
    return null;
  }
}

async function decodeTrackAudio(
  cacheKey: string,
  song: SongAudioLookupInput,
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
      const arrayBuf = await fetchAudioArrayBuffer(song);
      if (!arrayBuf || arrayBuf.byteLength === 0) return null;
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
  song: Pick<NepaliSong, 'id' | 'previewUrl' | 'itunesTrackId' | 'searchQuery'>,
  maxSnippetSec = 15,
): void {
  const cacheKey = `${song.id}:${song.previewUrl || song.itunesTrackId || ''}`;
  void decodeTrackAudio(cacheKey, song, maxSnippetSec);
}

export function AudioSnippetPlayer({
  songId,
  previewUrl,
  itunesTrackId,
  searchQuery,
  startOffsetSec,
  unlockedSeconds,
  isComplete,
  durations = DAILY_DURATIONS_SEC,
}: AudioSnippetPlayerProps) {
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const htmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const htmlStopTimerRef = useRef<number | null>(null);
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

  const songLookup = useMemo<SongAudioLookupInput>(
    () => ({ id: songId, previewUrl, itunesTrackId, searchQuery }),
    [songId, previewUrl, itunesTrackId, searchQuery],
  );
  const cacheKey = useMemo(
    () => `${songId}:${previewUrl || itunesTrackId || ''}`,
    [songId, previewUrl, itunesTrackId],
  );

  const stopPlayback = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (htmlStopTimerRef.current !== null) {
      window.clearTimeout(htmlStopTimerRef.current);
      htmlStopTimerRef.current = null;
    }
    if (htmlAudioRef.current) {
      try {
        htmlAudioRef.current.pause();
        htmlAudioRef.current.src = '';
      } catch {
        // Ignore
      }
      htmlAudioRef.current = null;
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
    void decodeTrackAudio(cacheKey, songLookup, timelineMax).then((entry) => {
      if (cancelled || activeKeyRef.current !== cacheKey) return;
      if (entry) {
        setIsDecodedReady(true);
        setAudioError(null);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [cacheKey, songLookup, stopPlayback, timelineMax]);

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
    if (htmlAudioRef.current) {
      htmlAudioRef.current.muted = muted;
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

  const startHtmlAudioFallback = useCallback(
    async (directUrl: string): Promise<boolean> => {
      stopPlayback();
      return new Promise<boolean>((resolve) => {
        const audio = new Audio(directUrl);
        audio.muted = muted;
        audio.preload = 'auto';
        htmlAudioRef.current = audio;

        let settled = false;
        const finishStart = async () => {
          if (settled || activeKeyRef.current !== cacheKey) return;
          settled = true;
          try {
            const offset = isComplete
              ? 0
              : Math.min(
                  typeof startOffsetSec === 'number' && startOffsetSec > 0 ? startOffsetSec : 2,
                  Math.max(0, (audio.duration || 30) - effectiveLimit - 0.1),
                );
            if (offset > 0 && Number.isFinite(offset)) {
              audio.currentTime = offset;
            }
            await audio.play();
            playStartPerfRef.current = performance.now();
            setIsPlaying(true);
            setAudioError(null);
            rafRef.current = requestAnimationFrame(() => tickProgress(effectiveLimit));
            htmlStopTimerRef.current = window.setTimeout(() => {
              stopPlayback();
            }, effectiveLimit * 1000);
            resolve(true);
          } catch {
            stopPlayback();
            resolve(false);
          }
        };

        audio.onloadedmetadata = () => {
          void finishStart();
        };
        audio.onended = () => {
          stopPlayback();
        };
        audio.onerror = () => {
          if (!settled) {
            settled = true;
            stopPlayback();
            resolve(false);
          }
        };
      });
    },
    [cacheKey, effectiveLimit, isComplete, muted, startOffsetSec, stopPlayback, tickProgress],
  );

  const togglePlay = useCallback(async () => {
    if (isPlaying) {
      stopPlayback();
      return;
    }
    if (isLoadingAudio) return;
    emitGameplayActive();

    const ctx = getSharedAudioContext();
    if (ctx && ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Continue and attempt decode/play
      }
    }

    setAudioError(null);
    const cachedEntry = decodedCache.get(cacheKey);
    if (ctx && cachedEntry) {
      startBufferPlayback(ctx, cachedEntry);
      return;
    }

    setIsLoadingAudio(true);
    const entry = ctx
      ? await decodeTrackAudio(cacheKey, songLookup, timelineMax)
      : null;
    if (activeKeyRef.current !== cacheKey) {
      setIsLoadingAudio(false);
      return;
    }

    if (ctx && entry) {
      setIsLoadingAudio(false);
      setIsDecodedReady(true);
      startBufferPlayback(ctx, entry);
      return;
    }

    // Fallback to direct HTML5 Audio element if Web Audio fetch/decode fails
    const directUrl = await fetchDirectPreviewUrl(songLookup);
    if (activeKeyRef.current !== cacheKey) {
      setIsLoadingAudio(false);
      return;
    }
    if (directUrl) {
      const ok = await startHtmlAudioFallback(directUrl);
      setIsLoadingAudio(false);
      if (ok) return;
    } else {
      setIsLoadingAudio(false);
    }

    setAudioError('Original preview could not load. Tap Play to retry.');
  }, [
    cacheKey,
    isLoadingAudio,
    isPlaying,
    songLookup,
    startBufferPlayback,
    startHtmlAudioFallback,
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
  const markerLeftPct = Math.min(96, Math.max(4, unlockedPct));

  return (
    <div className="pt-2 pb-1 space-y-4">
      {/* Threshold Label + Downward Pointer + Segmented Timeline */}
      <div className="space-y-1.5">
        <div className="relative h-6 select-none">
          <div
            className="absolute bottom-0 -translate-x-1/2 flex flex-col items-center transition-[left] duration-200"
            style={{ left: `${markerLeftPct}%` }}
          >
            <span className="text-xs font-semibold font-mono tabular-nums text-[#EDF2EE] leading-none">
              {isComplete ? '30s' : `${unlockedSeconds}s`}
            </span>
            <svg
              aria-hidden="true"
              viewBox="0 0 10 6"
              className="w-2.5 h-1.5 mt-1 text-[#EDF2EE] fill-current"
            >
              <path d="M0 0h10L5 6z" />
            </svg>
          </div>
        </div>

        <div className="relative h-4 sm:h-4.5 bg-[#1B221D] border border-[#29322B] rounded-md overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 bg-[#323C34] transition-[width] duration-200"
            style={{ width: `${unlockedPct}%` }}
          />
          <div
            className="absolute inset-y-0 left-0 bg-[#EDF2EE]"
            style={{ width: `${progressPct}%` }}
          />

          {!isComplete &&
            durations.slice(0, -1).map((sec) => {
              const left = (sec / timelineMax) * 100;
              return (
                <span
                  key={sec}
                  aria-hidden="true"
                  className="absolute inset-y-0 w-[2px] bg-[#0E120F]"
                  style={{ left: `${left}%` }}
                />
              );
            })}
        </div>
      </div>

      {/* Centered Flat Green Play/Pause Circle */}
      <div className="flex items-center justify-between gap-4 px-1">
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="min-h-[44px] min-w-[44px] rounded-xl text-[#8A968D] hover:text-[#EDF2EE] hover:bg-[#181E19] flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2AC769]"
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
          className="h-14 w-14 rounded-full bg-[#2AC769] hover:bg-[#36D677] active:scale-[0.96] disabled:opacity-80 text-[#07110A] flex items-center justify-center transition-transform duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2AC769] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E120F]"
        >
          {isLoadingAudio ? (
            <Loader2 className="w-6 h-6 animate-spin" />
          ) : isPlaying ? (
            <PauseGlyph className="w-6 h-6" />
          ) : (
            <PlayGlyph className="w-6 h-6 ml-0.5" />
          )}
        </button>

        <div className="min-w-[44px] text-right font-mono text-xs tabular-nums text-[#8A968D]">
          {elapsedSec.toFixed(1)}s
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
