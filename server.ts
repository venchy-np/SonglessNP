import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { NEPALI_CATALOG_SEED } from './src/data/nepaliCatalogSeed.ts';
import {
  DAILY_SONG_COUNT,
  type GenreCategory,
  type ItunesTrackCandidate,
  type NepaliSong,
  type PartyPhase,
  type PartyPlayer,
  type PartyRoomState,
} from './src/types/songless.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

interface ResolvedTrackCache {
  previewUrl: string | null;
  artworkUrl: string | null;
  resolvedAt: number;
}

interface CachedAudioBytes {
  buffer: Buffer;
  contentType: string;
  cachedAt: number;
}

const trackCache = new Map<string, ResolvedTrackCache>();
const audioBytesCache = new Map<string, CachedAudioBytes>();
const inFlightAudioFetches = new Map<string, Promise<CachedAudioBytes | null>>();
const inFlightItunesQueries = new Map<string, Promise<ItunesResult[]>>();
const dynamicTrackMeta = new Map<string, { searchQuery?: string; previewUrl?: string }>();

const TRACK_CACHE_FILE = '/tmp/songlessnp-track-cache-v3.json';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const AUDIO_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_AUDIO_CACHE_ENTRIES = 80;

let itunesQueueTail: Promise<void> = Promise.resolve();
let itunesRateLimitedUntil = 0;
let catalogLookupPromise: Promise<void> | null = null;

function loadDiskTrackCache(): void {
  try {
    if (!fs.existsSync(TRACK_CACHE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(TRACK_CACHE_FILE, 'utf8')) as Record<
      string,
      ResolvedTrackCache
    >;
    const now = Date.now();
    for (const [id, entry] of Object.entries(raw)) {
      if (entry?.previewUrl && now - entry.resolvedAt < CACHE_TTL_MS) {
        trackCache.set(id, entry);
      }
    }
  } catch {
    // Ignore corrupted cache file
  }
}

function saveDiskTrackCache(): void {
  try {
    const out: Record<string, ResolvedTrackCache> = {};
    for (const [id, entry] of trackCache.entries()) {
      if (entry.previewUrl) out[id] = entry;
    }
    fs.writeFileSync(TRACK_CACHE_FILE, JSON.stringify(out));
  } catch {
    // Ignore write failure
  }
}

loadDiskTrackCache();

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isAllowedAudioPreviewUrl(rawUrl: string): boolean {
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

interface ItunesResult {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  releaseDate?: string;
  previewUrl?: string;
  artworkUrl100?: string;
  trackTimeMillis?: number;
}

async function batchLookupItunesIds(ids: string[]): Promise<Map<string, ItunesResult>> {
  const out = new Map<string, ItunesResult>();
  const cleanIds = Array.from(
    new Set(ids.map((id) => id.trim()).filter((id) => /^\d+$/.test(id))),
  );
  if (cleanIds.length === 0) return out;

  for (let i = 0; i < cleanIds.length; i += 50) {
    const chunk = cleanIds.slice(i, i + 50);
    try {
      const url = `https://itunes.apple.com/lookup?id=${chunk.join(',')}&entity=song`;
      const response = await fetch(url, {
        headers: { 'User-Agent': 'SonglessNP/1.0' },
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) continue;
      const payload = (await response.json()) as { results?: ItunesResult[] };
      for (const item of payload.results || []) {
        if (
          item.trackId &&
          item.previewUrl &&
          isAllowedAudioPreviewUrl(item.previewUrl)
        ) {
          out.set(String(item.trackId), item);
        }
      }
    } catch {
      // Ignore transient lookup chunk failure
    }
  }
  return out;
}

async function searchAppleMusicWeb(term: string, limit = 12): Promise<ItunesResult[]> {
  const cleanTerm = term.trim().slice(0, 150);
  if (!cleanTerm) return [];

  try {
    const url = `https://music.apple.com/us/search?term=${encodeURIComponent(cleanTerm)}`;
    const response = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) return [];
    const html = await response.text();
    const match = html.match(
      /<script[^>]*id="serialized-server-data"[^>]*>([\s\S]*?)<\/script>/,
    );
    if (!match) return [];

    const data = JSON.parse(match[1]) as unknown;
    const orderedIds: string[] = [];
    const seen = new Set<string>();

    const walk = (node: unknown, inSongSection: boolean) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        for (const item of node) walk(item, inSongSection);
        return;
      }
      const obj = node as Record<string, unknown>;
      const objId = typeof obj.id === 'string' ? obj.id.toLowerCase() : '';
      const nextInSong =
        inSongSection ||
        objId.includes('song') ||
        objId.includes('track') ||
        objId.includes('top');

      const playParams = obj.playParams as Record<string, unknown> | undefined;
      if (playParams && playParams.id && /^\d+$/.test(String(playParams.id))) {
        const idStr = String(playParams.id);
        if (
          (playParams.kind === 'song' || nextInSong) &&
          !seen.has(idStr)
        ) {
          seen.add(idStr);
          orderedIds.push(idStr);
        }
      }

      const contentDescriptor = obj.contentDescriptor as
        | { identifiers?: { storeAdamID?: string | number } }
        | undefined;
      const adamId = contentDescriptor?.identifiers?.storeAdamID;
      if (adamId && /^\d+$/.test(String(adamId)) && nextInSong) {
        const idStr = String(adamId);
        if (!seen.has(idStr)) {
          seen.add(idStr);
          orderedIds.push(idStr);
        }
      }

      for (const value of Object.values(obj)) {
        if (orderedIds.length >= 30) break;
        walk(value, nextInSong);
      }
    };

    walk(data, false);
    if (orderedIds.length === 0) return [];

    const lookupTarget = orderedIds.slice(0, Math.min(Math.max(limit * 2, 12), 30));
    const lookupMap = await batchLookupItunesIds(lookupTarget);
    const results: ItunesResult[] = [];
    for (const id of lookupTarget) {
      const item = lookupMap.get(id);
      if (item) results.push(item);
      if (results.length >= limit) break;
    }
    return results;
  } catch {
    return [];
  }
}

async function fetchItunesResults(term: string, limit = 10): Promise<ItunesResult[]> {
  const cleanTerm = term.trim().slice(0, 150);
  if (!cleanTerm) return [];

  const clampedLimit = Math.min(Math.max(1, limit), 25);
  const dedupeKey = `${cleanTerm.toLowerCase()}::${clampedLimit}`;
  const existingFlight = inFlightItunesQueries.get(dedupeKey);
  if (existingFlight) return existingFlight;

  const task = new Promise<ItunesResult[]>((resolve) => {
    itunesQueueTail = itunesQueueTail
      .catch(() => undefined)
      .then(async () => {
        const webResults = await searchAppleMusicWeb(cleanTerm, clampedLimit);
        if (webResults.length > 0) {
          return webResults;
        }

        if (Date.now() >= itunesRateLimitedUntil) {
          try {
            const url = `https://itunes.apple.com/search?term=${encodeURIComponent(cleanTerm)}&media=music&entity=song&limit=${clampedLimit}`;
            const response = await fetch(url, {
              signal: AbortSignal.timeout(6500),
            });
            if (response.status === 429 || response.status === 403) {
              itunesRateLimitedUntil = Date.now() + 60_000;
            } else if (response.ok) {
              const payload = (await response.json()) as { results?: ItunesResult[] };
              const filtered = (payload.results || []).filter(
                (r) => Boolean(r.previewUrl) && isAllowedAudioPreviewUrl(r.previewUrl!),
              );
              await new Promise((r) => setTimeout(r, 250));
              if (filtered.length > 0) {
                return filtered;
              }
            }
          } catch {
            // Fall through
          }
        }
        return [];
      })
      .then(resolve, () => resolve([]));
  }).finally(() => {
    inFlightItunesQueries.delete(dedupeKey);
  });

  inFlightItunesQueries.set(dedupeKey, task);
  return task;
}

function scoreItunesMatch(item: ItunesResult, song: NepaliSong): number {
  const rTitle = normalizeText(item.trackName || '');
  const rArtist = normalizeText(item.artistName || '');
  const normTitle = normalizeText(song.title);
  const normArtist = normalizeText(song.artist);
  let score = 0;

  if (rTitle === normTitle) score += 8;
  else if (normTitle && (rTitle.includes(normTitle) || normTitle.includes(rTitle))) score += 4;

  for (const alias of song.aliases || []) {
    const normAlias = normalizeText(alias);
    if (!normAlias) continue;
    if (rTitle === normAlias) score += 6;
    else if (rTitle.includes(normAlias)) score += 3;
  }

  if (rArtist === normArtist) score += 7;
  else {
    const firstWord = normArtist.split(' ')[0];
    if (firstWord && firstWord.length > 2 && rArtist.includes(firstWord)) {
      score += 3;
    }
  }

  // Prefer non-karaoke / original mixes
  const rawLower = (item.trackName || '').toLowerCase();
  if (rawLower.includes('karaoke') || rawLower.includes('tribute')) {
    score -= 10;
  }
  return score;
}

async function resolveItunesTrack(
  song: Pick<
    NepaliSong,
    'id' | 'title' | 'artist' | 'aliases' | 'searchQuery' | 'previewUrl' | 'artworkUrl' | 'itunesTrackId'
  >,
): Promise<ResolvedTrackCache> {
  if (song.previewUrl && isAllowedAudioPreviewUrl(song.previewUrl)) {
    const cached: ResolvedTrackCache = {
      previewUrl: song.previewUrl,
      artworkUrl: song.artworkUrl ?? null,
      resolvedAt: Date.now(),
    };
    trackCache.set(song.id, cached);
    return cached;
  }

  const existing = trackCache.get(song.id);
  if (existing && existing.previewUrl && Date.now() - existing.resolvedAt < CACHE_TTL_MS) {
    return existing;
  }

  try {
    if (song.itunesTrackId) {
      const map = await batchLookupItunesIds([song.itunesTrackId]);
      const item = map.get(song.itunesTrackId);
      if (item?.previewUrl) {
        const artwork = item.artworkUrl100
          ? item.artworkUrl100.replace('100x100bb', '300x300bb')
          : song.artworkUrl ?? null;
        const resolved: ResolvedTrackCache = {
          previewUrl: item.previewUrl,
          artworkUrl: artwork,
          resolvedAt: Date.now(),
        };
        trackCache.set(song.id, resolved);
        saveDiskTrackCache();
        return resolved;
      }
    }

    let results = await fetchItunesResults(song.searchQuery, 10);
    if (results.length === 0 && song.title && song.artist) {
      results = await fetchItunesResults(`${song.title} ${song.artist}`, 10);
    }

    let best: ItunesResult | null = null;
    let bestScore = -999;

    const fullSong: NepaliSong = {
      id: song.id,
      title: song.title,
      artist: song.artist,
      genre: 'Indie & Acoustic',
      difficulty: 'medium',
      releaseYear: 2020,
      aliases: song.aliases || [],
      searchQuery: song.searchQuery,
    };

    for (const item of results) {
      const score = scoreItunesMatch(item, fullSong);
      if (score > bestScore) {
        bestScore = score;
        best = item;
      }
    }

    if (!best && results.length > 0) {
      best = results[0];
    }

    const artwork = best?.artworkUrl100
      ? best.artworkUrl100.replace('100x100bb', '300x300bb')
      : song.artworkUrl ?? null;

    const resolved: ResolvedTrackCache = {
      previewUrl: best?.previewUrl ?? null,
      artworkUrl: artwork,
      resolvedAt: Date.now(),
    };
    trackCache.set(song.id, resolved);
    if (resolved.previewUrl) {
      saveDiskTrackCache();
    }
    return resolved;
  } catch {
    return {
      previewUrl: existing?.previewUrl ?? null,
      artworkUrl: existing?.artworkUrl ?? song.artworkUrl ?? null,
      resolvedAt: Date.now() - CACHE_TTL_MS + 30_000,
    };
  }
}

async function getCachedAudioBytes(
  cacheKey: string,
  previewUrl: string,
): Promise<CachedAudioBytes | null> {
  const cached = audioBytesCache.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < AUDIO_CACHE_TTL_MS) {
    // Refresh LRU order
    audioBytesCache.delete(cacheKey);
    audioBytesCache.set(cacheKey, cached);
    return cached;
  }

  const inFlight = inFlightAudioFetches.get(cacheKey);
  if (inFlight) return inFlight;

  const task = (async (): Promise<CachedAudioBytes | null> => {
    try {
      const upstream = await fetch(previewUrl, {
        headers: { 'User-Agent': 'SonglessNP/1.0' },
        signal: AbortSignal.timeout(12000),
      });
      if (!upstream.ok || !upstream.body) return null;

      // Read up to 2.5 MB so full 30s AAC/MP3 previews never truncate
      const MAX_BYTES = 2_500_000;
      const reader = upstream.body.getReader();
      const chunks: Buffer[] = [];
      let totalBytes = 0;
      while (totalBytes < MAX_BYTES) {
        const { done, value } = await reader.read();
        if (done || !value) break;
        const buf = Buffer.from(value);
        chunks.push(buf);
        totalBytes += buf.length;
      }
      void reader.cancel().catch(() => undefined);

      const buffer = Buffer.concat(chunks);
      if (buffer.length === 0) return null;
      const contentType = upstream.headers.get('content-type') || 'audio/mp4';
      const entry: CachedAudioBytes = {
        buffer,
        contentType,
        cachedAt: Date.now(),
      };
      if (audioBytesCache.size >= MAX_AUDIO_CACHE_ENTRIES) {
        const oldestKey = audioBytesCache.keys().next().value;
        if (oldestKey) audioBytesCache.delete(oldestKey);
      }
      audioBytesCache.set(cacheKey, entry);
      return entry;
    } catch {
      return null;
    } finally {
      inFlightAudioFetches.delete(cacheKey);
    }
  })();

  inFlightAudioFetches.set(cacheKey, task);
  return task;
}

async function prewarmTrackWithAudio(song: NepaliSong): Promise<void> {
  const resolved = await resolveItunesTrack(song);
  if (resolved.previewUrl) {
    await getCachedAudioBytes(`${song.id}:${resolved.previewUrl}`, resolved.previewUrl);
  }
}

async function resolveAllSeedTracks(): Promise<void> {
  const now = Date.now();
  const missingWithId = NEPALI_CATALOG_SEED.filter((s) => {
    if (!s.itunesTrackId) return false;
    const cached = trackCache.get(s.id);
    return !cached || !cached.previewUrl || now - cached.resolvedAt >= CACHE_TTL_MS;
  });

  if (missingWithId.length > 0) {
    const ids = missingWithId.map((s) => s.itunesTrackId!).filter(Boolean);
    const lookupMap = await batchLookupItunesIds(ids);
    let updated = 0;
    for (const song of missingWithId) {
      const item = song.itunesTrackId ? lookupMap.get(song.itunesTrackId) : undefined;
      if (item?.previewUrl) {
        const artwork = item.artworkUrl100
          ? item.artworkUrl100.replace('100x100bb', '300x300bb')
          : song.artworkUrl ?? null;
        trackCache.set(song.id, {
          previewUrl: item.previewUrl,
          artworkUrl: artwork,
          resolvedAt: Date.now(),
        });
        updated += 1;
      }
    }
    if (updated > 0) {
      saveDiskTrackCache();
    }
  }

  for (const song of NEPALI_CATALOG_SEED) {
    const cached = trackCache.get(song.id);
    if (!cached?.previewUrl) {
      await resolveItunesTrack(song);
    }
  }
}

async function prewarmCatalog(): Promise<void> {
  if (!catalogLookupPromise) {
    catalogLookupPromise = resolveAllSeedTracks();
  }
  await catalogLookupPromise;

  const dailySongs = getDailySongSet(getKathmanduDateKey());
  for (const song of dailySongs) {
    await prewarmTrackWithAudio(song);
  }
}

function getKathmanduDateKey(now = new Date()): string {
  // Asia/Kathmandu is UTC+5:45 (345 minutes)
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
  const npt = new Date(utcMs + 345 * 60_000);
  const year = npt.getFullYear();
  const month = String(npt.getMonth() + 1).padStart(2, '0');
  const day = String(npt.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function getDailySongSet(dateKey: string): NepaliSong[] {
  const pool = [...NEPALI_CATALOG_SEED];
  let state = hashSeed(`songlessnp-daily-v2-${dateKey}`);
  const nextRand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  return pool.slice(0, DAILY_SONG_COUNT);
}

// ---------- Party Mode Room Engine (Max 10 Players) ----------
interface InternalPartyPlayer extends PartyPlayer {
  ws: WebSocket;
}

interface InternalPartyRoom {
  code: string;
  phase: PartyPhase;
  genre: GenreCategory;
  totalRounds: number;
  currentRound: number;
  roundStartedAt: number | null;
  roundDurationMs: number;
  currentSongId: string | null;
  usedSongIds: Set<string>;
  players: Map<string, InternalPartyPlayer>;
  lastReveal: PartyRoomState['lastReveal'];
  timer: NodeJS.Timeout | null;
}

const partyRooms = new Map<string, InternalPartyRoom>();
const ROUND_DURATION_MS = 30_000;
const MAX_PARTY_PLAYERS = 10;

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return partyRooms.has(code) ? generateRoomCode() : code;
}

function serializeRoom(room: InternalPartyRoom): PartyRoomState {
  return {
    code: room.code,
    phase: room.phase,
    genre: room.genre,
    totalRounds: room.totalRounds,
    currentRound: room.currentRound,
    roundStartedAt: room.roundStartedAt,
    roundDurationMs: room.roundDurationMs,
    currentSongId: room.phase === 'PLAYING' ? room.currentSongId : null,
    players: Array.from(room.players.values()).map(({ ws: _ws, ...p }) => p),
    lastReveal: room.lastReveal,
  };
}

function broadcastRoom(room: InternalPartyRoom): void {
  const state = serializeRoom(room);
  for (const player of room.players.values()) {
    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(
        JSON.stringify({
          type: 'room_state',
          room: state,
          playerId: player.id,
        }),
      );
    }
  }
}

function pickPartySong(room: InternalPartyRoom): NepaliSong {
  const genrePool =
    room.genre === 'All'
      ? NEPALI_CATALOG_SEED
      : NEPALI_CATALOG_SEED.filter((s) => s.genre === room.genre);
  const unused = genrePool.filter((s) => !room.usedSongIds.has(s.id));
  const pool = unused.length > 0 ? unused : genrePool;
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  room.usedSongIds.add(chosen.id);
  return chosen;
}

function endPartyRound(room: InternalPartyRoom): void {
  if (room.timer) {
    clearTimeout(room.timer);
    room.timer = null;
  }
  if (room.phase !== 'PLAYING' || !room.currentSongId) return;

  const song =
    NEPALI_CATALOG_SEED.find((s) => s.id === room.currentSongId) ||
    NEPALI_CATALOG_SEED[0];
  const cached = trackCache.get(song.id);
  const enrichedSong: NepaliSong = {
    ...song,
    previewUrl: cached?.previewUrl ?? song.previewUrl ?? null,
    artworkUrl: cached?.artworkUrl ?? song.artworkUrl ?? null,
    hasPreview: Boolean(cached?.previewUrl || song.previewUrl),
  };

  const correctPlayers = Array.from(room.players.values())
    .filter((p) => p.isCorrectThisRound)
    .map((p) => p.name);

  room.lastReveal = {
    song: enrichedSong,
    correctPlayers,
  };
  room.phase = 'REVEAL';
  broadcastRoom(room);
}

async function startPartyRound(room: InternalPartyRoom): Promise<void> {
  if (room.timer) {
    clearTimeout(room.timer);
    room.timer = null;
  }

  const song = pickPartySong(room);
  await prewarmTrackWithAudio(song);

  room.currentRound += 1;
  room.currentSongId = song.id;
  room.phase = 'PLAYING';
  room.roundStartedAt = Date.now();
  room.roundDurationMs = ROUND_DURATION_MS;
  room.lastReveal = null;

  for (const player of room.players.values()) {
    player.hasGuessedThisRound = false;
    player.isCorrectThisRound = false;
    player.hasSkippedThisRound = false;
    player.roundPointsEarned = 0;
  }

  room.timer = setTimeout(() => {
    endPartyRound(room);
  }, ROUND_DURATION_MS);

  broadcastRoom(room);
}

async function createServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      cachedTracks: trackCache.size,
      cachedAudioBuffers: audioBytesCache.size,
    });
  });

  app.get('/api/catalog', async (_req, res) => {
    if (!catalogLookupPromise) {
      catalogLookupPromise = resolveAllSeedTracks();
    }
    await Promise.race([
      catalogLookupPromise,
      new Promise((r) => setTimeout(r, 4000)),
    ]);

    const items = NEPALI_CATALOG_SEED.map((song) => {
      const cached = trackCache.get(song.id);
      const previewUrl = cached?.previewUrl ?? song.previewUrl ?? null;
      const artworkUrl = cached?.artworkUrl ?? song.artworkUrl ?? null;
      return {
        ...song,
        previewUrl,
        artworkUrl,
        hasPreview: Boolean(previewUrl),
      };
    });
    res.json({ songs: items });
  });

  app.get('/api/daily', (_req, res) => {
    const dateKey = getKathmanduDateKey();
    const dailySongs = getDailySongSet(dateKey);
    // Prewarm sequentially in background without blocking initial page load
    void (async () => {
      for (const s of dailySongs) {
        await prewarmTrackWithAudio(s);
      }
    })();
    res.json({
      dateKey,
      songIds: dailySongs.map((s) => s.id),
    });
  });

  app.get('/api/itunes/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 12;
    if (!q || q.length < 2) {
      res.json({ candidates: [] });
      return;
    }

    try {
      const raw = await fetchItunesResults(q, Number.isFinite(limit) ? limit : 12);
      const seen = new Set<string>();
      const candidates: ItunesTrackCandidate[] = [];

      for (const item of raw) {
        if (!item.previewUrl || !isAllowedAudioPreviewUrl(item.previewUrl)) continue;
        const key = `${item.trackId ?? item.previewUrl}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const releaseYearRaw = item.releaseDate
          ? Number.parseInt(item.releaseDate.slice(0, 4), 10)
          : new Date().getFullYear();

        candidates.push({
          trackId: item.trackId ?? Math.floor(Math.random() * 1_000_000),
          title: (item.trackName || 'Unknown Track').trim(),
          artist: (item.artistName || 'Unknown Artist').trim(),
          album: (item.collectionName || '').trim(),
          releaseYear:
            Number.isFinite(releaseYearRaw) && releaseYearRaw >= 1950 && releaseYearRaw <= 2035
              ? releaseYearRaw
              : new Date().getFullYear(),
          previewUrl: item.previewUrl,
          artworkUrl: item.artworkUrl100
            ? item.artworkUrl100.replace('100x100bb', '300x300bb')
            : '',
          durationMs: item.trackTimeMillis ?? 30000,
        });
      }

      res.json({ candidates });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('429') || msg.includes('rate limited')) {
        res.status(429).json({
          error: 'iTunes search is cooling down. Please retry in a few seconds.',
        });
        return;
      }
      res.status(502).json({ error: 'Unable to query iTunes catalog right now.' });
    }
  });

  app.get('/api/audio/:songId', async (req, res) => {
    const songId = req.params.songId.slice(0, 64);
    const seedSong = NEPALI_CATALOG_SEED.find((s) => s.id === songId);
    const queryPreviewUrl =
      typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const querySearch =
      typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 200) : '';

    if (queryPreviewUrl && isAllowedAudioPreviewUrl(queryPreviewUrl)) {
      dynamicTrackMeta.set(songId, {
        ...dynamicTrackMeta.get(songId),
        previewUrl: queryPreviewUrl,
      });
    } else if (querySearch) {
      dynamicTrackMeta.set(songId, {
        ...dynamicTrackMeta.get(songId),
        searchQuery: querySearch,
      });
    }

    let previewUrl: string | null = null;
    if (queryPreviewUrl && isAllowedAudioPreviewUrl(queryPreviewUrl)) {
      previewUrl = queryPreviewUrl;
    } else if (seedSong) {
      const resolved = await resolveItunesTrack(seedSong);
      previewUrl = resolved.previewUrl;
    } else {
      const meta = dynamicTrackMeta.get(songId);
      if (meta?.previewUrl && isAllowedAudioPreviewUrl(meta.previewUrl)) {
        previewUrl = meta.previewUrl;
      } else if (meta?.searchQuery || querySearch) {
        const q = querySearch || meta?.searchQuery || songId;
        const resolved = await resolveItunesTrack({
          id: songId,
          title: q,
          artist: '',
          aliases: [],
          searchQuery: q,
        });
        previewUrl = resolved.previewUrl;
      }
    }

    if (!previewUrl) {
      res.status(404).json({ error: 'Preview unavailable' });
      return;
    }

    let audioEntry = await getCachedAudioBytes(`${songId}:${previewUrl}`, previewUrl);
    if (!audioEntry && seedSong) {
      trackCache.delete(songId);
      const freshResolved = await resolveItunesTrack({
        ...seedSong,
        previewUrl: null,
      });
      if (freshResolved.previewUrl && freshResolved.previewUrl !== previewUrl) {
        audioEntry = await getCachedAudioBytes(
          `${songId}:${freshResolved.previewUrl}`,
          freshResolved.previewUrl,
        );
      }
    }
    if (!audioEntry) {
      res.status(502).json({ error: 'Unable to fetch audio preview' });
      return;
    }

    const total = audioEntry.buffer.length;
    res.setHeader('Content-Type', audioEntry.contentType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=3600');

    const rangeHeader = req.headers.range;
    if (rangeHeader) {
      const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
      if (match) {
        const start = match[1] ? Number.parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(total - 1, Number.parseInt(match[2], 10)) : total - 1;
        if (Number.isFinite(start) && Number.isFinite(end) && start <= end && start < total) {
          const chunk = audioEntry.buffer.subarray(start, end + 1);
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', String(chunk.length));
          res.send(chunk);
          return;
        }
      }
    }

    res.status(200);
    res.setHeader('Content-Length', String(total));
    res.send(audioEntry.buffer);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build missing');
      }
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/party' });

  wss.on('connection', (ws) => {
    let attachedRoomCode: string | null = null;
    let attachedPlayerId: string | null = null;

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type: string;
          roomCode?: string;
          playerName?: string;
          genre?: GenreCategory;
          totalRounds?: number;
          songId?: string;
          guessCorrect?: boolean;
        };

        const safeName = (msg.playerName || 'Player').trim().slice(0, 24) || 'Player';

        if (msg.type === 'create_room') {
          const code = generateRoomCode();
          const playerId = `p-${Math.random().toString(36).slice(2, 9)}`;
          const room: InternalPartyRoom = {
            code,
            phase: 'LOBBY',
            genre: msg.genre || 'All',
            totalRounds: Math.min(Math.max(Number(msg.totalRounds || 5), 3), 10),
            currentRound: 0,
            roundStartedAt: null,
            roundDurationMs: ROUND_DURATION_MS,
            currentSongId: null,
            usedSongIds: new Set(),
            players: new Map(),
            lastReveal: null,
            timer: null,
          };
          room.players.set(playerId, {
            id: playerId,
            name: safeName,
            score: 0,
            hasGuessedThisRound: false,
            isCorrectThisRound: false,
            hasSkippedThisRound: false,
            roundPointsEarned: 0,
            isHost: true,
            ws,
          });
          partyRooms.set(code, room);
          attachedRoomCode = code;
          attachedPlayerId = playerId;
          broadcastRoom(room);
          return;
        }

        if (msg.type === 'join_room') {
          const code = (msg.roomCode || '').trim().toUpperCase();
          const room = partyRooms.get(code);
          if (!room) {
            ws.send(
              JSON.stringify({
                type: 'error',
                message: 'Room not found. Check the code and try again.',
              }),
            );
            return;
          }
          if (room.players.size >= MAX_PARTY_PLAYERS) {
            ws.send(
              JSON.stringify({
                type: 'error',
                message: `Room is full (max ${MAX_PARTY_PLAYERS} players).`,
              }),
            );
            return;
          }
          const playerId = `p-${Math.random().toString(36).slice(2, 9)}`;
          room.players.set(playerId, {
            id: playerId,
            name: safeName,
            score: 0,
            hasGuessedThisRound: false,
            isCorrectThisRound: false,
            hasSkippedThisRound: false,
            roundPointsEarned: 0,
            isHost: false,
            ws,
          });
          attachedRoomCode = code;
          attachedPlayerId = playerId;
          broadcastRoom(room);
          return;
        }

        if (!attachedRoomCode || !attachedPlayerId) return;
        const room = partyRooms.get(attachedRoomCode);
        if (!room) return;
        const player = room.players.get(attachedPlayerId);
        if (!player) return;

        if (msg.type === 'start_game' && player.isHost && room.phase === 'LOBBY') {
          room.currentRound = 0;
          room.usedSongIds.clear();
          await startPartyRound(room);
          return;
        }

        if (
          msg.type === 'submit_guess' &&
          room.phase === 'PLAYING' &&
          !player.isCorrectThisRound
        ) {
          player.hasGuessedThisRound = true;
          if (msg.songId && msg.songId === room.currentSongId) {
            const elapsed = room.roundStartedAt
              ? Date.now() - room.roundStartedAt
              : ROUND_DURATION_MS;
            const ratio = Math.max(0, 1 - elapsed / room.roundDurationMs);
            const points = Math.round(40 + ratio * 60);
            player.isCorrectThisRound = true;
            player.roundPointsEarned = points;
            player.score += points;
          }

          const allDone = Array.from(room.players.values()).every(
            (p) => p.isCorrectThisRound || p.hasSkippedThisRound,
          );
          if (allDone) {
            endPartyRound(room);
          } else {
            broadcastRoom(room);
          }
          return;
        }

        if (
          msg.type === 'skip_round' &&
          room.phase === 'PLAYING' &&
          !player.isCorrectThisRound
        ) {
          player.hasSkippedThisRound = true;
          const allDone = Array.from(room.players.values()).every(
            (p) => p.isCorrectThisRound || p.hasSkippedThisRound,
          );
          if (allDone) {
            endPartyRound(room);
          } else {
            broadcastRoom(room);
          }
          return;
        }

        if (msg.type === 'next_round' && player.isHost && room.phase === 'REVEAL') {
          if (room.currentRound >= room.totalRounds) {
            room.phase = 'PODIUM';
            broadcastRoom(room);
          } else {
            await startPartyRound(room);
          }
          return;
        }

        if (msg.type === 'play_again' && player.isHost && room.phase === 'PODIUM') {
          room.phase = 'LOBBY';
          room.currentRound = 0;
          room.lastReveal = null;
          room.usedSongIds.clear();
          for (const p of room.players.values()) {
            p.score = 0;
            p.hasGuessedThisRound = false;
            p.isCorrectThisRound = false;
            p.hasSkippedThisRound = false;
            p.roundPointsEarned = 0;
          }
          broadcastRoom(room);
        }
      } catch {
        ws.send(JSON.stringify({ type: 'error', message: 'Invalid party message.' }));
      }
    });

    ws.on('close', () => {
      if (!attachedRoomCode || !attachedPlayerId) return;
      const room = partyRooms.get(attachedRoomCode);
      if (!room) return;
      const wasHost = room.players.get(attachedPlayerId)?.isHost;
      room.players.delete(attachedPlayerId);

      if (room.players.size === 0) {
        if (room.timer) clearTimeout(room.timer);
        partyRooms.delete(attachedRoomCode);
        return;
      }

      if (wasHost) {
        const nextHost = room.players.values().next().value;
        if (nextHost) nextHost.isHost = true;
      }
      broadcastRoom(room);
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SonglessNP listening on http://localhost:${PORT}`);
    void prewarmCatalog();
  });
}

void createServer();
