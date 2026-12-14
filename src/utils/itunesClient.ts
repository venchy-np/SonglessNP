import type { NepaliSong } from '../types/songless.ts';

export interface ResolvedItunesMeta {
  previewUrl: string | null;
  artworkUrl: string | null;
}

interface ItunesRawItem {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  previewUrl?: string;
  artworkUrl100?: string;
}

const resolvedByTrackId = new Map<string, ResolvedItunesMeta>();
const resolvedBySongKey = new Map<string, ResolvedItunesMeta>();
const inFlightBatchIds = new Map<string, Promise<Map<string, ResolvedItunesMeta>>>();
const inFlightSongResolves = new Map<string, Promise<ResolvedItunesMeta>>();

let apiBackendAvailable: boolean | null =
  typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io')
    ? false
    : null;

export function isApiBackendAvailable(): boolean {
  return apiBackendAvailable !== false;
}

export function markApiBackendStatus(available: boolean): void {
  apiBackendAvailable = available;
}

export function isAllowedDirectAudioUrl(rawUrl?: string | null): rawUrl is string {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'audio-ssl.itunes.apple.com' ||
      host.endsWith('.mzstatic.com') ||
      host.endsWith('.itunes.apple.com') ||
      host === 'discoveryprovider.audius.co' ||
      host.endsWith('.audius.co')
    );
  } catch {
    return false;
  }
}

export function getCachedMetaByTrackId(trackId?: string): ResolvedItunesMeta | null {
  if (!trackId) return null;
  return resolvedByTrackId.get(trackId) ?? null;
}

export async function batchLookupItunesByIds(
  ids: string[],
): Promise<Map<string, ResolvedItunesMeta>> {
  const out = new Map<string, ResolvedItunesMeta>();
  const missing: string[] = [];

  for (const rawId of ids) {
    const id = rawId.trim();
    if (!/^\d+$/.test(id)) continue;
    const cached = resolvedByTrackId.get(id);
    if (cached && cached.previewUrl) {
      out.set(id, cached);
    } else if (!missing.includes(id)) {
      missing.push(id);
    }
  }

  if (missing.length === 0) return out;

  for (let i = 0; i < missing.length; i += 50) {
    const chunk = missing.slice(i, i + 50);
    const chunkKey = chunk.slice().sort().join(',');

    let chunkPromise = inFlightBatchIds.get(chunkKey);
    if (!chunkPromise) {
      chunkPromise = (async () => {
        const chunkMap = new Map<string, ResolvedItunesMeta>();
        try {
          const url = `https://itunes.apple.com/lookup?id=${chunk.join(',')}&entity=song`;
          const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
          if (res.ok) {
            const json = (await res.json()) as { results?: ItunesRawItem[] };
            for (const item of json.results || []) {
              if (!item.trackId || !isAllowedDirectAudioUrl(item.previewUrl)) continue;
              const idStr = String(item.trackId);
              const meta: ResolvedItunesMeta = {
                previewUrl: item.previewUrl,
                artworkUrl: item.artworkUrl100
                  ? item.artworkUrl100.replace('100x100bb', '300x300bb')
                  : null,
              };
              resolvedByTrackId.set(idStr, meta);
              chunkMap.set(idStr, meta);
            }
          }
        } catch {
          // Ignore transient iTunes lookup failures
        } finally {
          inFlightBatchIds.delete(chunkKey);
        }
        return chunkMap;
      })();
      inFlightBatchIds.set(chunkKey, chunkPromise);
    }

    const chunkResult = await chunkPromise;
    for (const [k, v] of chunkResult.entries()) {
      out.set(k, v);
    }
  }

  return out;
}

export async function searchItunesByTerm(term: string): Promise<ResolvedItunesMeta | null> {
  const cleanTerm = term.trim().slice(0, 150);
  if (!cleanTerm) return null;

  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(cleanTerm)}&media=music&entity=song&limit=6`;
    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return null;
    const json = (await res.json()) as { results?: ItunesRawItem[] };
    const match = (json.results || []).find((r) => isAllowedDirectAudioUrl(r.previewUrl));
    if (!match?.previewUrl) return null;
    return {
      previewUrl: match.previewUrl,
      artworkUrl: match.artworkUrl100
        ? match.artworkUrl100.replace('100x100bb', '300x300bb')
        : null,
    };
  } catch {
    return null;
  }
}

export async function resolveItunesSongMeta(song: {
  id: string;
  previewUrl?: string | null;
  artworkUrl?: string | null;
  itunesTrackId?: string;
  searchQuery?: string;
}): Promise<ResolvedItunesMeta> {
  if (isAllowedDirectAudioUrl(song.previewUrl)) {
    const direct: ResolvedItunesMeta = {
      previewUrl: song.previewUrl,
      artworkUrl: song.artworkUrl ?? null,
    };
    if (song.itunesTrackId) resolvedByTrackId.set(song.itunesTrackId, direct);
    resolvedBySongKey.set(song.id, direct);
    return direct;
  }

  if (song.itunesTrackId) {
    const byId = resolvedByTrackId.get(song.itunesTrackId);
    if (byId?.previewUrl) return byId;
  }

  const bySong = resolvedBySongKey.get(song.id);
  if (bySong?.previewUrl) return bySong;

  const inflightKey = `${song.id}:${song.itunesTrackId || ''}:${song.searchQuery || ''}`;
  const existing = inFlightSongResolves.get(inflightKey);
  if (existing) return existing;

  const task = (async (): Promise<ResolvedItunesMeta> => {
    try {
      if (song.itunesTrackId) {
        const map = await batchLookupItunesByIds([song.itunesTrackId]);
        const hit = map.get(song.itunesTrackId);
        if (hit?.previewUrl) {
          resolvedBySongKey.set(song.id, hit);
          return hit;
        }
      }

      if (song.searchQuery) {
        const hit = await searchItunesByTerm(song.searchQuery);
        if (hit?.previewUrl) {
          resolvedBySongKey.set(song.id, hit);
          return hit;
        }
      }

      return { previewUrl: null, artworkUrl: song.artworkUrl ?? null };
    } finally {
      inFlightSongResolves.delete(inflightKey);
    }
  })();

  inFlightSongResolves.set(inflightKey, task);
  return task;
}
