import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { prewarmSongAudio } from '../components/game/AudioSnippetPlayer.tsx';
import { NEPALI_CATALOG_SEED } from '../data/nepaliCatalogSeed.ts';
import { backend, type AuthUser } from '../services/backend/index.ts';
import {
  DAILY_POINTS_BY_STEP,
  DAILY_SONG_COUNT,
  MAX_ATTEMPTS,
  type DailyAttemptRecord,
  type DailyRoundResult,
  type GameStatus,
  type GuessAttempt,
  type NepaliSong,
  type UserStats,
} from '../types/songless.ts';
import {
  createEmptyStats,
  evaluateSmartInput,
  getDailySongSet,
  getKathmanduDateKey,
  getPointsForAttempt,
  isPreviousKathmanduDay,
} from '../utils/gameHelpers.ts';
import {
  batchLookupItunesByIds,
  isApiBackendAvailable,
  markApiBackendStatus,
  type ResolvedItunesMeta,
} from '../utils/itunesClient.ts';

const ADMIN_EMAIL = 'sajandahal794@gmail.com';
const LOCAL_STATS_KEY = 'songlessnp_stats_v2';
const LOCAL_DAILY_KEY = 'songlessnp_daily_v2';
const LOCAL_PROFILE_KEY = 'songlessnp_profile_v2';

interface LocalProfilePayload {
  displayName: string;
  photoUrl: string;
}

function readLocalProfile(): LocalProfilePayload | null {
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeLocalProfile(p: LocalProfilePayload): void {
  try {
    localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(p));
  } catch {
    // Ignore quota issues
  }
}

interface LocalDailyPayload {
  dateKey: string;
  songIds: string[];
  currentRoundIndex: number;
  rounds: DailyRoundResult[];
  totalScore: number;
  completed: boolean;
}

interface SonglessContextValue {
  catalog: NepaliSong[];
  allCatalogSongs: NepaliSong[];
  catalogLoading: boolean;
  refreshCatalog: () => Promise<void>;
  dailyDateKey: string;
  dailySongs: NepaliSong[];
  dailyRoundIndex: number;
  dailyRounds: DailyRoundResult[];
  dailyTotalScore: number;
  dailyCompleted: boolean;
  dailyShowFinalResults: boolean;
  setDailyShowFinalResults: (open: boolean) => void;
  selectDailyRound: (index: number) => void;
  authReady: boolean;
  user: AuthUser | null;
  isAdmin: boolean;
  authError: string | null;
  stats: UserStats;
  isHowToPlayOpen: boolean;
  isProfileOpen: boolean;
  setHowToPlayOpen: (open: boolean) => void;
  setProfileOpen: (open: boolean) => void;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  updateUserProfile: (displayName: string, photoUrl: string) => Promise<void>;
  submitDailyGuess: (rawInput: string, selectedSong?: NepaliSong | null) => Promise<void>;
  skipDailyAttempt: () => Promise<void>;
  giveUpDailyRound: () => Promise<void>;
  advanceDailyRound: () => void;
  recordUnlimitedRound: (
    won: boolean,
    attemptsUsed: number,
    roundEarned: number,
    newSetScore: number,
    newRunStreak: number,
  ) => Promise<void>;
}

const SonglessContext = createContext<SonglessContextValue | null>(null);

function makeEmptyRounds(songIds: string[]): DailyRoundResult[] {
  return songIds.slice(0, DAILY_SONG_COUNT).map((songId) => ({
    songId,
    attempts: [],
    status: 'playing',
    score: 0,
  }));
}

function readLocalStats(): UserStats {
  try {
    const raw = localStorage.getItem(LOCAL_STATS_KEY);
    if (!raw) return createEmptyStats('guest');
    const parsed = JSON.parse(raw) as Partial<UserStats>;
    return {
      ...createEmptyStats('guest'),
      ...parsed,
      totalUnlimitedPoints: Number(parsed.totalUnlimitedPoints || 0),
      unlimitedGamesWon: Number(parsed.unlimitedGamesWon || 0),
      guessDistribution:
        Array.isArray(parsed.guessDistribution) &&
        parsed.guessDistribution.length === 5
          ? (parsed.guessDistribution as UserStats['guessDistribution'])
          : [0, 0, 0, 0, 0],
    };
  } catch {
    return createEmptyStats('guest');
  }
}

function writeLocalStats(stats: UserStats): void {
  try {
    localStorage.setItem(LOCAL_STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota issues
  }
}

function readLocalDaily(dateKey: string): LocalDailyPayload | null {
  try {
    const raw = localStorage.getItem(LOCAL_DAILY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalDailyPayload;
    if (
      parsed.dateKey !== dateKey ||
      !Array.isArray(parsed.songIds) ||
      parsed.songIds.length !== DAILY_SONG_COUNT ||
      !Array.isArray(parsed.rounds)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeLocalDaily(payload: LocalDailyPayload): void {
  try {
    localStorage.setItem(LOCAL_DAILY_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota issues
  }
}

export function SonglessProvider({ children }: { children: ReactNode }) {
  const [serverSongs, setServerSongs] = useState<NepaliSong[]>(NEPALI_CATALOG_SEED);
  const [firestoreSongs, setFirestoreSongs] = useState<NepaliSong[]>([]);
  const [itunesMetaMap, setItunesMetaMap] = useState<Record<string, ResolvedItunesMeta>>({});
  const [catalogLoading, setCatalogLoading] = useState(true);

  const initialDaily = useMemo(() => {
    const dk = getKathmanduDateKey();
    const ids = getDailySongSet(dk, NEPALI_CATALOG_SEED).map((s) => s.id);
    return { dateKey: dk, songIds: ids };
  }, []);

  const [dailyDateKey, setDailyDateKey] = useState(initialDaily.dateKey);
  const [dailySongIds, setDailySongIds] = useState<string[]>(initialDaily.songIds);
  const [dailyRoundIndex, setDailyRoundIndex] = useState(0);
  const [dailyRounds, setDailyRounds] = useState<DailyRoundResult[]>(() => {
    const local = readLocalDaily(initialDaily.dateKey);
    if (local && local.songIds.join(',') === initialDaily.songIds.join(',')) {
      return local.rounds;
    }
    return makeEmptyRounds(initialDaily.songIds);
  });
  const [dailyTotalScore, setDailyTotalScore] = useState(0);
  const [dailyCompleted, setDailyCompleted] = useState(false);
  const [dailyShowFinalResults, setDailyShowFinalResults] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [customProfile, setCustomProfile] = useState<LocalProfilePayload | null>(() => readLocalProfile());
  const [authError, setAuthError] = useState<string | null>(null);
  const [stats, setStats] = useState<UserStats>(() => readLocalStats());

  const [isHowToPlayOpen, setHowToPlayOpen] = useState(false);
  const [isProfileOpen, setProfileOpen] = useState(false);

  const isAdmin = useMemo(
    () =>
      Boolean(
        user?.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL,
      ),
    [user],
  );

  const effectiveUser = useMemo<AuthUser | null>(() => {
    if (!user) {
      if (customProfile?.displayName || customProfile?.photoUrl) {
        return {
          uid: 'guest',
          displayName: customProfile.displayName || 'Nepali Listener',
          email: null,
          photoUrl: customProfile.photoUrl || '',
          emailVerified: false,
        };
      }
      return null;
    }
    return {
      ...user,
      displayName: customProfile?.displayName || user.displayName,
      photoUrl: customProfile?.photoUrl || user.photoUrl,
    };
  }, [user, customProfile]);

  const applyDailySelection = useCallback(
    (dateKey: string, songIds: string[]) => {
      setDailyDateKey(dateKey);
      setDailySongIds(songIds);

      const local = readLocalDaily(dateKey);
      if (local && local.songIds.join(',') === songIds.join(',')) {
        setDailyRoundIndex(local.currentRoundIndex);
        setDailyRounds(local.rounds);
        setDailyTotalScore(local.totalScore);
        setDailyCompleted(local.completed);
        setDailyShowFinalResults(local.completed);
      } else {
        setDailyRoundIndex(0);
        setDailyRounds(makeEmptyRounds(songIds));
        setDailyTotalScore(0);
        setDailyCompleted(false);
        setDailyShowFinalResults(false);
      }
    },
    [],
  );

  const enrichMissingItunesMetadata = useCallback(
    async (songsToEnrich: NepaliSong[], priorityIds: string[]) => {
      const prioritySet = new Set(priorityIds);
      const priorityTrackIds: string[] = [];
      const remainingTrackIds: string[] = [];

      for (const s of songsToEnrich) {
        if (s.previewUrl || !s.itunesTrackId) continue;
        if (prioritySet.has(s.id)) {
          priorityTrackIds.push(s.itunesTrackId);
        } else {
          remainingTrackIds.push(s.itunesTrackId);
        }
      }

      if (priorityTrackIds.length > 0) {
        const pMap = await batchLookupItunesByIds(priorityTrackIds);
        if (pMap.size > 0) {
          setItunesMetaMap((prev) => {
            const next = { ...prev };
            for (const [trackId, meta] of pMap.entries()) {
              next[trackId] = meta;
            }
            return next;
          });
        }
      }

      if (remainingTrackIds.length > 0) {
        const restMap = await batchLookupItunesByIds(remainingTrackIds);
        if (restMap.size > 0) {
          setItunesMetaMap((prev) => {
            const next = { ...prev };
            for (const [trackId, meta] of restMap.entries()) {
              next[trackId] = meta;
            }
            return next;
          });
        }
      }
    },
    [],
  );

  const refreshCatalog = useCallback(
    async (includeInactive = isAdmin) => {
      try {
        const tryApi = isApiBackendAvailable();
        const [catRes, dailyRes, dbSongs] = await Promise.all([
          tryApi ? fetch('/api/catalog').catch(() => null) : Promise.resolve(null),
          tryApi ? fetch('/api/daily').catch(() => null) : Promise.resolve(null),
          backend.catalog.listSongs(includeInactive).catch(() => []),
        ]);

        let baseSongs = NEPALI_CATALOG_SEED;
        let gotServerCatalog = false;
        if (catRes?.ok && (catRes.headers.get('content-type') || '').includes('application/json')) {
          try {
            const catData = (await catRes.json()) as { songs?: NepaliSong[] };
            if (Array.isArray(catData.songs) && catData.songs.length > 0) {
              baseSongs = catData.songs;
              setServerSongs(catData.songs);
              gotServerCatalog = true;
            }
          } catch {
            // Fall back to seed catalog
          }
        } else if (tryApi && catRes) {
          markApiBackendStatus(false);
        }

        setFirestoreSongs(dbSongs);

        const activeMap = new Map<string, NepaliSong>();
        for (const s of baseSongs) {
          if (s.active !== false) activeMap.set(s.id, s);
        }
        for (const s of dbSongs) {
          if (s.active !== false) activeMap.set(s.id, s);
          else activeMap.delete(s.id);
        }
        const activePool = Array.from(activeMap.values());
        const mergedIds = new Set<string>(activeMap.keys());

        let resolvedDateKey = getKathmanduDateKey();
        let defaultDailyIds = getDailySongSet(resolvedDateKey, activePool).map((s) => s.id);

        if (
          gotServerCatalog &&
          dailyRes?.ok &&
          (dailyRes.headers.get('content-type') || '').includes('application/json')
        ) {
          try {
            const dailyData = (await dailyRes.json()) as {
              dateKey?: string;
              songIds?: string[];
            };
            if (
              dailyData.dateKey &&
              Array.isArray(dailyData.songIds) &&
              dailyData.songIds.length === DAILY_SONG_COUNT
            ) {
              resolvedDateKey = dailyData.dateKey;
              defaultDailyIds = dailyData.songIds;
            }
          } catch {
            // Keep deterministic client daily selection
          }
        }

        const customSchedule = await backend.catalog
          .getDailySchedule(resolvedDateKey)
          .catch(() => null);

        const effectiveIds =
          customSchedule &&
          customSchedule.songIds.length === DAILY_SONG_COUNT &&
          customSchedule.songIds.every((id) => mergedIds.has(id))
            ? customSchedule.songIds
            : defaultDailyIds;

        applyDailySelection(resolvedDateKey, effectiveIds);

        // Background-enrich previewUrl & artworkUrl via CORS-enabled iTunes lookup
        void enrichMissingItunesMetadata(activePool, effectiveIds);
      } catch {
        // Fallback cleanly to deterministic seed catalog
        const fallbackDate = getKathmanduDateKey();
        const fallbackIds = getDailySongSet(fallbackDate, NEPALI_CATALOG_SEED).map(
          (s) => s.id,
        );
        applyDailySelection(fallbackDate, fallbackIds);
        void enrichMissingItunesMetadata(NEPALI_CATALOG_SEED, fallbackIds);
      } finally {
        setCatalogLoading(false);
      }
    },
    [applyDailySelection, enrichMissingItunesMetadata, isAdmin],
  );

  useEffect(() => {
    void refreshCatalog(false);
  }, [refreshCatalog]);

  useEffect(() => {
    if (authReady && isAdmin) {
      void refreshCatalog(true);
    }
  }, [authReady, isAdmin, refreshCatalog]);

  const allCatalogSongs = useMemo(() => {
    const map = new Map<string, NepaliSong>();
    for (const s of serverSongs) {
      const itunesMeta = s.itunesTrackId ? itunesMetaMap[s.itunesTrackId] : undefined;
      map.set(s.id, {
        ...s,
        difficulty: s.difficulty || 'medium',
        previewUrl: s.previewUrl || itunesMeta?.previewUrl || null,
        artworkUrl: s.artworkUrl || itunesMeta?.artworkUrl || null,
        active: s.active !== false,
      });
    }
    for (const fsSong of firestoreSongs) {
      const existing = map.get(fsSong.id);
      const itunesMeta = fsSong.itunesTrackId
        ? itunesMetaMap[fsSong.itunesTrackId]
        : undefined;
      map.set(fsSong.id, {
        ...existing,
        ...fsSong,
        difficulty: fsSong.difficulty || existing?.difficulty || 'medium',
        artworkUrl:
          fsSong.artworkUrl || existing?.artworkUrl || itunesMeta?.artworkUrl || null,
        previewUrl:
          fsSong.previewUrl || existing?.previewUrl || itunesMeta?.previewUrl || null,
      });
    }
    return Array.from(map.values());
  }, [serverSongs, firestoreSongs, itunesMetaMap]);

  const catalog = useMemo(
    () => allCatalogSongs.filter((s) => s.active !== false),
    [allCatalogSongs],
  );

  useEffect(() => {
    const unsubscribe = backend.auth.subscribeAuth((nextUser, ready) => {
      setUser(nextUser);
      setAuthReady(ready);
      if (!nextUser) {
        setStats(readLocalStats());
      }
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    let active = true;

    async function syncUserCloudState(activeUser: AuthUser) {
      try {
        await backend.stats.upsertUserProfile(activeUser);
        const cloudStats = await backend.stats.getUserStats(activeUser.uid);
        const localStats = readLocalStats();

        let effectiveStats = cloudStats;
        if (!effectiveStats) {
          effectiveStats =
            localStats.gamesPlayed > 0
              ? { ...localStats, uid: activeUser.uid }
              : createEmptyStats(activeUser.uid);
          await backend.stats.saveUserStats(effectiveStats);
          await backend.leaderboard.syncLeaderboardEntry(activeUser, effectiveStats);
        }

        if (active) setStats(effectiveStats);

        if (dailyDateKey && dailySongIds.length === DAILY_SONG_COUNT) {
          const cloudDaily: DailyAttemptRecord | null =
            await backend.stats.getDailyAttempt(activeUser.uid, dailyDateKey);

          if (cloudDaily && cloudDaily.songIds.length === DAILY_SONG_COUNT) {
            if (active) {
              setDailyRoundIndex(cloudDaily.currentRoundIndex);
              setDailyRounds(cloudDaily.rounds);
              setDailyTotalScore(cloudDaily.totalScore);
              setDailyCompleted(cloudDaily.completed);
              setDailyShowFinalResults(cloudDaily.completed);
            }
          } else {
            const localDaily = readLocalDaily(dailyDateKey);
            if (
              localDaily &&
              localDaily.rounds.some((r) => r.attempts.length > 0)
            ) {
              await backend.stats.saveDailyAttempt({
                uid: activeUser.uid,
                dateKey: dailyDateKey,
                songIds: dailySongIds,
                currentRoundIndex: localDaily.currentRoundIndex,
                rounds: localDaily.rounds,
                totalScore: localDaily.totalScore,
                completed: localDaily.completed,
              });
            }
          }
        }
      } catch (err) {
        console.error('Failed to sync cloud state:', err);
      }
    }

    void syncUserCloudState(user);
    return () => {
      active = false;
    };
  }, [authReady, user, dailyDateKey, dailySongIds]);

  const dailySongs = useMemo(() => {
    return dailySongIds
      .map((id) => catalog.find((s) => s.id === id))
      .filter((s): s is NepaliSong => Boolean(s));
  }, [catalog, dailySongIds]);

  // Background prewarm all daily tracks so clicking Play on any round is instantaneous
  useEffect(() => {
    if (dailySongs.length === 0) return;
    const active = dailySongs[dailyRoundIndex];
    const next = dailySongs[dailyRoundIndex + 1];
    if (active) prewarmSongAudio(active);
    if (next) prewarmSongAudio(next);
  }, [dailySongs, dailyRoundIndex]);

  const signIn = useCallback(async () => {
    setAuthError(null);
    try {
      await backend.auth.signInWithGoogle();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to sign in right now.';
      setAuthError(msg);
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    await backend.auth.signOut();
  }, []);

  const updateUserProfile = useCallback(
    async (displayName: string, photoUrl: string) => {
      const cleanName = displayName.trim().slice(0, 48) || 'Nepali Listener';
      const cleanPhoto = photoUrl.trim().slice(0, 500);
      const payload: LocalProfilePayload = { displayName: cleanName, photoUrl: cleanPhoto };
      setCustomProfile(payload);
      writeLocalProfile(payload);

      if (user) {
        const nextAuthUser: AuthUser = {
          ...user,
          displayName: cleanName,
          photoUrl: cleanPhoto,
        };
        try {
          await backend.stats.upsertUserProfile(nextAuthUser);
          await backend.leaderboard.syncLeaderboardEntry(nextAuthUser, stats);
        } catch (err) {
          console.error('Failed to update cloud profile:', err);
        }
      }
    },
    [user, stats],
  );

  const persistDailyState = useCallback(
    async (
      nextRounds: DailyRoundResult[],
      nextRoundIndex: number,
      justSolvedAttemptIndex: number | null,
    ) => {
      if (!dailyDateKey || dailySongIds.length !== DAILY_SONG_COUNT) return;

      const nextTotalScore = nextRounds.reduce((sum, r) => sum + r.score, 0);
      const allRoundsDone = nextRounds.every((r) => r.status !== 'playing');

      setDailyRounds(nextRounds);
      setDailyRoundIndex(nextRoundIndex);
      setDailyTotalScore(nextTotalScore);
      setDailyCompleted(allRoundsDone);

      writeLocalDaily({
        dateKey: dailyDateKey,
        songIds: dailySongIds,
        currentRoundIndex: nextRoundIndex,
        rounds: nextRounds,
        totalScore: nextTotalScore,
        completed: allRoundsDone,
      });

      let updatedStats = stats;
      const curRound = nextRounds[nextRoundIndex];
      const roundJustFinished = curRound && curRound.status !== 'playing';

      if (roundJustFinished) {
        const wonRound = curRound.status === 'won';
        const nextDist = [
          ...stats.guessDistribution,
        ] as UserStats['guessDistribution'];
        if (
          wonRound &&
          justSolvedAttemptIndex !== null &&
          justSolvedAttemptIndex >= 0 &&
          justSolvedAttemptIndex < 5
        ) {
          nextDist[justSolvedAttemptIndex] += 1;
        }

        let nextStreak = stats.currentStreak;
        let nextMaxStreak = stats.maxStreak;
        let nextLastDaily = stats.lastDailyDate;
        let nextDailyBest = stats.dailyBestScore;
        let nextTotalDailyPoints = stats.totalDailyPoints;

        if (allRoundsDone && stats.lastDailyDate !== dailyDateKey) {
          const solvedAny = nextTotalScore > 0;
          const continued =
            solvedAny &&
            (isPreviousKathmanduDay(stats.lastDailyDate, dailyDateKey) ||
              stats.currentStreak === 0);
          nextStreak = solvedAny ? (continued ? stats.currentStreak + 1 : 1) : 0;
          nextMaxStreak = Math.max(stats.maxStreak, nextStreak);
          nextLastDaily = dailyDateKey;
          nextDailyBest = Math.max(stats.dailyBestScore, nextTotalScore);
          nextTotalDailyPoints = stats.totalDailyPoints + nextTotalScore;
        }

        updatedStats = {
          ...stats,
          uid: user?.uid || 'guest',
          gamesPlayed: stats.gamesPlayed + 1,
          gamesWon: stats.gamesWon + (wonRound ? 1 : 0),
          currentStreak: nextStreak,
          maxStreak: nextMaxStreak,
          lastDailyDate: nextLastDaily,
          dailyBestScore: nextDailyBest,
          totalDailyPoints: nextTotalDailyPoints,
          guessDistribution: nextDist,
        };
        setStats(updatedStats);
        writeLocalStats(updatedStats);
      }

      if (user) {
        try {
          await backend.stats.saveDailyAttempt({
            uid: user.uid,
            dateKey: dailyDateKey,
            songIds: dailySongIds,
            currentRoundIndex: nextRoundIndex,
            rounds: nextRounds,
            totalScore: nextTotalScore,
            completed: allRoundsDone,
          });
          if (roundJustFinished) {
            await backend.stats.saveUserStats(updatedStats);
            await backend.leaderboard.syncLeaderboardEntry(user, updatedStats);
          }
        } catch (err) {
          console.error('Failed to persist daily update:', err);
        }
      }
    },
    [dailyDateKey, dailySongIds, stats, user],
  );

  const submitDailyGuess = useCallback(
    async (rawInput: string, selectedSong?: NepaliSong | null) => {
      const currentRound = dailyRounds[dailyRoundIndex];
      const targetSong = dailySongs[dailyRoundIndex];
      if (!currentRound || !targetSong || currentRound.status !== 'playing') {
        return;
      }

      const evaluation = evaluateSmartInput(
        rawInput,
        targetSong,
        catalog,
        selectedSong,
      );
      const attemptIdx = currentRound.attempts.length;
      const attempt: GuessAttempt = {
        type: 'guess',
        ...(evaluation.matchedSong
          ? {
              songId: evaluation.matchedSong.id,
              title: evaluation.matchedSong.title,
              artist: evaluation.matchedSong.artist,
            }
          : { rawInput: rawInput.trim().slice(0, 120) }),
        match: evaluation.match,
      };

      const nextAttempts = [...currentRound.attempts, attempt];
      const nextStatus: GameStatus =
        evaluation.match === 'exact'
          ? 'won'
          : nextAttempts.length >= MAX_ATTEMPTS
            ? 'lost'
            : 'playing';
      const roundScore =
        nextStatus === 'won'
          ? getPointsForAttempt(attemptIdx, DAILY_POINTS_BY_STEP)
          : 0;

      const nextRounds = dailyRounds.map((r, i) =>
        i === dailyRoundIndex
          ? { ...r, attempts: nextAttempts, status: nextStatus, score: roundScore }
          : r,
      );

      await persistDailyState(
        nextRounds,
        dailyRoundIndex,
        nextStatus === 'won' ? attemptIdx : null,
      );
    },
    [catalog, dailyRoundIndex, dailyRounds, dailySongs, persistDailyState],
  );

  const skipDailyAttempt = useCallback(async () => {
    const currentRound = dailyRounds[dailyRoundIndex];
    if (!currentRound || currentRound.status !== 'playing') return;

    const nextAttempts: GuessAttempt[] = [
      ...currentRound.attempts,
      { type: 'skip', match: 'none' },
    ];
    const nextStatus: GameStatus =
      nextAttempts.length >= MAX_ATTEMPTS ? 'lost' : 'playing';

    const nextRounds = dailyRounds.map((r, i) =>
      i === dailyRoundIndex
        ? { ...r, attempts: nextAttempts, status: nextStatus, score: 0 }
        : r,
    );

    await persistDailyState(nextRounds, dailyRoundIndex, null);
  }, [dailyRoundIndex, dailyRounds, persistDailyState]);

  const giveUpDailyRound = useCallback(async () => {
    const currentRound = dailyRounds[dailyRoundIndex];
    if (!currentRound || currentRound.status !== 'playing') return;

    const nextAttempts: GuessAttempt[] = [
      ...currentRound.attempts,
      { type: 'skip', match: 'none' },
    ];
    const nextRounds = dailyRounds.map((r, i) =>
      i === dailyRoundIndex
        ? { ...r, attempts: nextAttempts, status: 'lost' as GameStatus, score: 0 }
        : r,
    );

    await persistDailyState(nextRounds, dailyRoundIndex, null);
  }, [dailyRoundIndex, dailyRounds, persistDailyState]);

  const advanceDailyRound = useCallback(() => {
    if (dailyRoundIndex < DAILY_SONG_COUNT - 1) {
      const nextIdx = dailyRoundIndex + 1;
      setDailyRoundIndex(nextIdx);
      if (dailyDateKey && dailySongIds.length === DAILY_SONG_COUNT) {
        writeLocalDaily({
          dateKey: dailyDateKey,
          songIds: dailySongIds,
          currentRoundIndex: nextIdx,
          rounds: dailyRounds,
          totalScore: dailyTotalScore,
          completed: dailyCompleted,
        });
      }
    } else {
      setDailyShowFinalResults(true);
    }
  }, [
    dailyCompleted,
    dailyDateKey,
    dailyRoundIndex,
    dailyRounds,
    dailySongIds,
    dailyTotalScore,
  ]);

  const selectDailyRound = useCallback(
    (index: number) => {
      if (index < 0 || index >= DAILY_SONG_COUNT) return;
      setDailyShowFinalResults(false);
      setDailyRoundIndex(index);
    },
    [],
  );

  const recordUnlimitedRound = useCallback(
    async (
      won: boolean,
      attemptsUsed: number,
      roundEarned: number,
      newSetScore: number,
      newRunStreak: number,
    ) => {
      const nextDist = [
        ...stats.guessDistribution,
      ] as UserStats['guessDistribution'];
      if (won && attemptsUsed >= 1 && attemptsUsed <= 5) {
        nextDist[attemptsUsed - 1] += 1;
      }

      const updatedStats: UserStats = {
        ...stats,
        uid: user?.uid || 'guest',
        gamesPlayed: stats.gamesPlayed + 1,
        gamesWon: stats.gamesWon + (won ? 1 : 0),
        unlimitedGamesWon: (stats.unlimitedGamesWon || 0) + (won ? 1 : 0),
        totalUnlimitedPoints:
          (stats.totalUnlimitedPoints || 0) + (won ? roundEarned : 0),
        unlimitedBestScore: Math.max(stats.unlimitedBestScore, newSetScore),
        unlimitedBestStreak: Math.max(stats.unlimitedBestStreak, newRunStreak),
        guessDistribution: nextDist,
      };

      setStats(updatedStats);
      writeLocalStats(updatedStats);

      if (user) {
        try {
          await backend.stats.saveUserStats(updatedStats);
          await backend.leaderboard.syncLeaderboardEntry(user, updatedStats);
        } catch (err) {
          console.error('Failed to sync unlimited stats:', err);
        }
      }
    },
    [stats, user],
  );

  const value = useMemo<SonglessContextValue>(
    () => ({
      catalog,
      allCatalogSongs,
      catalogLoading,
      refreshCatalog: () => refreshCatalog(isAdmin),
      dailyDateKey,
      dailySongs,
      dailyRoundIndex,
      dailyRounds,
      dailyTotalScore,
      dailyCompleted,
      dailyShowFinalResults,
      setDailyShowFinalResults,
      selectDailyRound,
      authReady,
      user: effectiveUser,
      isAdmin,
      authError,
      stats,
      isHowToPlayOpen,
      isProfileOpen,
      setHowToPlayOpen,
      setProfileOpen,
      signIn,
      signOut,
      updateUserProfile,
      submitDailyGuess,
      skipDailyAttempt,
      giveUpDailyRound,
      advanceDailyRound,
      recordUnlimitedRound,
    }),
    [
      catalog,
      allCatalogSongs,
      catalogLoading,
      refreshCatalog,
      isAdmin,
      dailyDateKey,
      dailySongs,
      dailyRoundIndex,
      dailyRounds,
      dailyTotalScore,
      dailyCompleted,
      dailyShowFinalResults,
      selectDailyRound,
      authReady,
      effectiveUser,
      authError,
      stats,
      isHowToPlayOpen,
      isProfileOpen,
      signIn,
      signOut,
      updateUserProfile,
      submitDailyGuess,
      skipDailyAttempt,
      giveUpDailyRound,
      advanceDailyRound,
      recordUnlimitedRound,
    ],
  );

  return (
    <SonglessContext.Provider value={value}>
      {children}
    </SonglessContext.Provider>
  );
}

export function useSongless(): SonglessContextValue {
  const ctx = useContext(SonglessContext);
  if (!ctx) {
    throw new Error('useSongless must be used inside SonglessProvider');
  }
  return ctx;
}
