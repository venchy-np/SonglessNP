import {
  DAILY_DURATIONS_SEC,
  DAILY_POINTS_BY_STEP,
  DAILY_SONG_COUNT,
  type DailyRoundResult,
  type GameStatus,
  type MatchType,
  type NepaliSong,
  type UnlimitedDifficulty,
  type UserStats,
} from '../types/songless.ts';

export function sanitizeSongDifficulty(value: unknown): UnlimitedDifficulty {
  if (value === 'easy' || value === 'medium' || value === 'hard') {
    return value;
  }
  return 'medium';
}

export function normalizeQuery(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes common Romanized Nepali spelling variations so inputs like
 * "phulbutte sari", "fulbute sari", "hatarindai batasindai", "jowan"/"jovan",
 * "chhekyo"/"chekyo", or "kasari vanu" match cleanly.
 */
export function normalizeNepaliRomanized(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/chh/g, 'ch')
    .replace(/ph/g, 'f')
    .replace(/bh/g, 'v')
    .replace(/w/g, 'v')
    .replace(/sh/g, 's')
    .replace(/th/g, 't')
    .replace(/dh/g, 'd')
    .replace(/kh/g, 'k')
    .replace(/gh/g, 'g')
    .replace(/jh/g, 'j')
    .replace(/aa+/g, 'a')
    .replace(/ee+|ii+/g, 'i')
    .replace(/oo+|uu+/g, 'u')
    .replace(/(.)\1+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array<number>(b.length + 1);

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost,
      );
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

function isRomanizedCloseMatch(input: string, target: string): boolean {
  const normA = normalizeNepaliRomanized(input);
  const normB = normalizeNepaliRomanized(target);
  if (!normA || !normB) return false;
  if (normA === normB) return true;

  const compactA = normA.replace(/\s+/g, '');
  const compactB = normB.replace(/\s+/g, '');
  if (compactA === compactB) return true;

  if (compactB.length >= 6) {
    const allowedEdits = compactB.length >= 11 ? 2 : 1;
    if (levenshtein(compactA, compactB) <= allowedEdits) {
      return true;
    }
  }
  return false;
}

export function evaluateSongGuess(
  guessSong: NepaliSong,
  targetSong: NepaliSong,
): MatchType {
  if (guessSong.id === targetSong.id) {
    return 'exact';
  }
  if (
    normalizeNepaliRomanized(guessSong.artist) ===
    normalizeNepaliRomanized(targetSong.artist)
  ) {
    return 'artist';
  }
  return 'none';
}

export function evaluateSmartInput(
  rawInput: string,
  targetSong: NepaliSong,
  catalog: NepaliSong[],
  selectedSong?: NepaliSong | null,
): { match: MatchType; matchedSong?: NepaliSong } {
  if (selectedSong) {
    return {
      match: evaluateSongGuess(selectedSong, targetSong),
      matchedSong: selectedSong,
    };
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { match: 'none' };
  }

  // Strip optional "Title — Artist" or "Title - Artist" suffix
  const parts = trimmed.split(/\s+[—-]\s+/);
  const titleCandidate = parts[0] || trimmed;

  const targetCandidates = [targetSong.title, ...targetSong.aliases];
  if (targetCandidates.some((t) => isRomanizedCloseMatch(titleCandidate, t))) {
    return { match: 'exact', matchedSong: targetSong };
  }

  if (
    isRomanizedCloseMatch(trimmed, `${targetSong.title} ${targetSong.artist}`)
  ) {
    return { match: 'exact', matchedSong: targetSong };
  }

  // Check if user typed a known song from the catalog
  const catalogMatch = catalog.find((s) =>
    [s.title, ...s.aliases].some((t) => isRomanizedCloseMatch(titleCandidate, t)),
  );
  if (catalogMatch) {
    return {
      match: evaluateSongGuess(catalogMatch, targetSong),
      matchedSong: catalogMatch,
    };
  }

  // Check if user typed just the target artist's name
  if (isRomanizedCloseMatch(trimmed, targetSong.artist)) {
    return { match: 'artist' };
  }

  return { match: 'none' };
}

export function getUnlockedSeconds(
  attemptsCount: number,
  status: GameStatus,
  durations: readonly number[] = DAILY_DURATIONS_SEC,
): number {
  if (status !== 'playing') {
    return 30;
  }
  const index = Math.min(attemptsCount, durations.length - 1);
  return durations[index];
}

export function getPointsForAttempt(
  attemptIndex: number,
  pointsSchedule: readonly number[] = DAILY_POINTS_BY_STEP,
): number {
  return pointsSchedule[attemptIndex] ?? 0;
}

export function filterSongsForSearch(
  songs: NepaliSong[],
  queryText: string,
  excludedIds: Set<string>,
): NepaliSong[] {
  const q = normalizeNepaliRomanized(queryText);
  if (!q) return [];
  const terms = q.split(' ').filter(Boolean);

  return songs
    .filter((song) => !excludedIds.has(song.id))
    .filter((song) => {
      const haystack = normalizeNepaliRomanized(
        `${song.title} ${song.artist} ${song.aliases.join(' ')}`,
      );
      const rawHaystack = normalizeQuery(
        `${song.title} ${song.artist} ${song.aliases.join(' ')}`,
      );
      return (
        terms.every((t) => haystack.includes(t)) ||
        normalizeQuery(queryText)
          .split(' ')
          .filter(Boolean)
          .every((t) => rawHaystack.includes(t))
      );
    })
    .slice(0, 8);
}

export function buildDailyShareText(
  dateKey: string,
  rounds: DailyRoundResult[],
  totalScore: number,
): string {
  const icons = Array.from({ length: DAILY_SONG_COUNT }).map((_, i) => {
    const r = rounds[i];
    if (!r) return '⬜';
    if (r.status === 'won') return r.score === 100 ? '🟩' : '🟨';
    return '🟥';
  });

  return `SonglessNP ${dateKey} · ${totalScore}/500\n🎵 ${icons.join(' ')}`;
}

export function buildUnlimitedShareText(
  difficultyLabel: string,
  songTitle: string,
  score: number,
  attemptsCount: number,
  status: GameStatus,
): string {
  const result = status === 'won' ? `+${score} pts (${attemptsCount}/5)` : 'Missed';
  return `SonglessNP Unlimited (${difficultyLabel})\n${songTitle} · ${result}`;
}

export function buildUnlimitedSetShareText(
  setNumber: number,
  difficultyLabel: string,
  rounds: DailyRoundResult[],
  totalScore: number,
  maxScore: number,
): string {
  const icons = rounds.map((r) => {
    if (r.status === 'won') {
      return r.attempts.length === 1 ? '🟩' : '🟨';
    }
    return '🟥';
  });

  return `SonglessNP Unlimited Set #${setNumber} (${difficultyLabel}) · ${totalScore}/${maxScore}\n${icons.join(' ')}`;
}

export function getMsUntilKathmanduMidnight(now = new Date()): number {
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
  const nptMs = utcMs + 345 * 60_000;
  const nptDate = new Date(nptMs);
  const nextMidnightNpt = new Date(nptMs);
  nextMidnightNpt.setHours(24, 0, 0, 0);
  return Math.max(0, nextMidnightNpt.getTime() - nptDate.getTime());
}

export function formatCountdown(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

export function createEmptyStats(uid: string): UserStats {
  return {
    uid,
    gamesPlayed: 0,
    gamesWon: 0,
    currentStreak: 0,
    maxStreak: 0,
    lastDailyDate: '',
    dailyBestScore: 0,
    totalDailyPoints: 0,
    unlimitedBestScore: 0,
    unlimitedBestStreak: 0,
    totalUnlimitedPoints: 0,
    unlimitedGamesWon: 0,
    guessDistribution: [0, 0, 0, 0, 0],
  };
}

export function isPreviousKathmanduDay(
  prevDateKey: string,
  currentDateKey: string,
): boolean {
  if (!prevDateKey || !currentDateKey) return false;
  const prev = new Date(`${prevDateKey}T00:00:00Z`);
  const curr = new Date(`${currentDateKey}T00:00:00Z`);
  const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86_400_000);
  return diffDays === 1;
}

export function getKathmanduDateKey(now = new Date()): string {
  // Asia/Kathmandu is UTC+5:45 (345 minutes)
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
  const npt = new Date(utcMs + 345 * 60_000);
  const year = npt.getFullYear();
  const month = String(npt.getMonth() + 1).padStart(2, '0');
  const day = String(npt.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function hashDailySeed(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getDailySongSet(dateKey: string, songs: NepaliSong[]): NepaliSong[] {
  const activePool = songs.filter((s) => s.active !== false);
  const pool = [...(activePool.length >= DAILY_SONG_COUNT ? activePool : songs)];
  if (pool.length <= DAILY_SONG_COUNT) return pool;

  let state = hashDailySeed(`songlessnp-daily-v3-${dateKey}`);
  const nextRand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  // Mix Easy, Normal (medium), and Hard every day (2-2-1 or 1-2-2)
  const fifthTier: UnlimitedDifficulty = nextRand() < 0.65 ? 'easy' : 'hard';
  const tierSlots: UnlimitedDifficulty[] = ['easy', 'medium', 'hard', 'medium', fifthTier];
  for (let i = tierSlots.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [tierSlots[i], tierSlots[j]] = [tierSlots[j], tierSlots[i]];
  }

  const picked: NepaliSong[] = [];
  const usedIds = new Set<string>();
  const usedArtists = new Set<string>();
  const usedGenres = new Set<string>();

  const pickFrom = (candidates: NepaliSong[]): NepaliSong | undefined =>
    candidates.find(
      (s) =>
        !usedIds.has(s.id) &&
        !usedArtists.has(s.artist.toLowerCase()) &&
        !usedGenres.has(s.genre),
    ) ||
    candidates.find(
      (s) => !usedIds.has(s.id) && !usedArtists.has(s.artist.toLowerCase()),
    ) ||
    candidates.find((s) => !usedIds.has(s.id));

  for (const tier of tierSlots) {
    const tierCandidates = pool.filter(
      (s) => (s.difficulty || 'medium') === tier && !usedIds.has(s.id),
    );
    const chosen = pickFrom(tierCandidates) || pickFrom(pool);
    if (chosen) {
      picked.push(chosen);
      usedIds.add(chosen.id);
      usedArtists.add(chosen.artist.toLowerCase());
      usedGenres.add(chosen.genre);
    }
  }

  return picked;
}


