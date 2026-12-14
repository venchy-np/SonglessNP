import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  DailyAttemptRecord,
  DailyRoundResult,
  DailySchedule,
  GuessAttempt,
  LeaderboardEntry,
  LeaderboardTab,
  NepaliSong,
  SongGenre,
  UnlimitedDifficulty,
  UserProfile,
  UserStats,
} from '../../types/songless.ts';
import { NEPALI_CATALOG_SEED } from '../../data/nepaliCatalogSeed.ts';
import { sanitizeSongDifficulty } from '../../utils/gameHelpers.ts';
import type {
  AuthRepository,
  AuthUser,
  CatalogRepository,
  LeaderboardRepository,
  SaveDailyAttemptInput,
  SonglessBackend,
  UserStatsRepository,
} from './contracts.ts';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from './firebaseClient.ts';

const SEED_DIFFICULTY_BY_ID = new Map<string, UnlimitedDifficulty>(
  NEPALI_CATALOG_SEED.map((s) => [s.id, s.difficulty]),
);

function sanitizeDisplayName(name: string | null | undefined): string {
  const cleaned = (name || 'Nepali Listener').trim().slice(0, 64);
  return cleaned.length > 0 ? cleaned : 'Nepali Listener';
}

function sanitizePhotoUrl(url: string | null | undefined): string {
  if (!url) return '';
  return url.trim().slice(0, 512);
}

function sanitizeUid(uid: string): string {
  return uid.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
}

function sanitizeSongId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 64);
}

function sanitizeGenre(genre: unknown): SongGenre {
  if (
    genre === 'Indie & Acoustic' ||
    genre === 'Rock & Folk' ||
    genre === 'Pop & Evergreen' ||
    genre === 'Hip-Hop & Rap'
  ) {
    return genre;
  }
  return 'Indie & Acoustic';
}

function toAuthUser(user: User): AuthUser {
  return {
    uid: user.uid,
    displayName: sanitizeDisplayName(user.displayName),
    email: user.email ? user.email.slice(0, 160) : null,
    photoUrl: sanitizePhotoUrl(user.photoURL),
    emailVerified: user.emailVerified,
  };
}

function sanitizeAttempts(attempts: GuessAttempt[]): GuessAttempt[] {
  return attempts.slice(0, 5).map((a) => ({
    type: a.type === 'skip' ? 'skip' : 'guess',
    ...(a.songId ? { songId: a.songId.slice(0, 32) } : {}),
    ...(a.title ? { title: a.title.slice(0, 120) } : {}),
    ...(a.artist ? { artist: a.artist.slice(0, 120) } : {}),
    ...(a.rawInput ? { rawInput: a.rawInput.slice(0, 120) } : {}),
    match: a.match === 'exact' || a.match === 'artist' ? a.match : 'none',
  }));
}

function sanitizeRounds(rounds: DailyRoundResult[]): DailyRoundResult[] {
  return rounds.slice(0, 5).map((r) => ({
    songId: r.songId.slice(0, 32),
    attempts: sanitizeAttempts(r.attempts),
    status: r.status === 'won' || r.status === 'lost' ? r.status : 'playing',
    score: Math.max(0, Math.min(100, Math.floor(r.score || 0))),
  }));
}

function sanitizeGuessDistribution(
  dist: number[],
): [number, number, number, number, number] {
  const out: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  for (let i = 0; i < 5; i++) {
    const val = Number(dist[i] || 0);
    out[i] = Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
  }
  return out;
}

const googleProvider = new GoogleAuthProvider();

const firebaseAuthRepo: AuthRepository = {
  subscribeAuth(callback) {
    void testFirestoreConnection();
    return onAuthStateChanged(auth, (user) => {
      callback(user ? toAuthUser(user) : null, true);
    });
  },
  async signInWithGoogle() {
    const cred = await signInWithPopup(auth, googleProvider);
    return toAuthUser(cred.user);
  },
  async signOut() {
    await firebaseSignOut(auth);
  },
};

const firebaseStatsRepo: UserStatsRepository = {
  async upsertUserProfile(user) {
    const uid = sanitizeUid(user.uid);
    const path = `users/${uid}`;
    const ref = doc(db, 'users', uid);
    try {
      const snap = await getDoc(ref);
      const displayName = sanitizeDisplayName(user.displayName);
      const photoUrl = sanitizePhotoUrl(user.photoUrl);
      const email = (user.email || '').slice(0, 160);

      if (!snap.exists()) {
        await setDoc(ref, {
          uid,
          displayName,
          email,
          photoUrl,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(
          ref,
          {
            uid,
            displayName,
            email,
            photoUrl,
            createdAt: snap.data().createdAt ?? serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
      }

      return { uid, displayName, photoUrl };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async getUserStats(uid) {
    const safeUid = sanitizeUid(uid);
    const path = `userStats/${safeUid}`;
    try {
      const snap = await getDoc(doc(db, 'userStats', safeUid));
      if (!snap.exists()) return null;
      const data = snap.data();
      return {
        uid: safeUid,
        gamesPlayed: Number(data.gamesPlayed || 0),
        gamesWon: Number(data.gamesWon || 0),
        currentStreak: Number(data.currentStreak || 0),
        maxStreak: Number(data.maxStreak || 0),
        lastDailyDate: String(data.lastDailyDate || ''),
        dailyBestScore: Number(data.dailyBestScore || 0),
        totalDailyPoints: Number(data.totalDailyPoints || 0),
        unlimitedBestScore: Number(data.unlimitedBestScore || 0),
        unlimitedBestStreak: Number(data.unlimitedBestStreak || 0),
        totalUnlimitedPoints: Number(data.totalUnlimitedPoints || 0),
        unlimitedGamesWon: Number(data.unlimitedGamesWon || 0),
        guessDistribution: sanitizeGuessDistribution(
          Array.isArray(data.guessDistribution) ? data.guessDistribution : [],
        ),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  },

  async saveUserStats(stats) {
    const safeUid = sanitizeUid(stats.uid);
    const path = `userStats/${safeUid}`;
    try {
      const gamesPlayed = Math.max(0, Math.floor(stats.gamesPlayed));
      const gamesWon = Math.min(gamesPlayed, Math.max(0, Math.floor(stats.gamesWon)));
      const unlimitedGamesWon = Math.min(
        gamesPlayed,
        Math.max(0, Math.floor(stats.unlimitedGamesWon || 0)),
      );
      await setDoc(doc(db, 'userStats', safeUid), {
        uid: safeUid,
        gamesPlayed,
        gamesWon,
        currentStreak: Math.max(0, Math.floor(stats.currentStreak)),
        maxStreak: Math.max(0, Math.floor(stats.maxStreak)),
        lastDailyDate: stats.lastDailyDate.slice(0, 16),
        dailyBestScore: Math.max(0, Math.min(500, Math.floor(stats.dailyBestScore))),
        totalDailyPoints: Math.max(0, Math.floor(stats.totalDailyPoints)),
        unlimitedBestScore: Math.max(0, Math.floor(stats.unlimitedBestScore)),
        unlimitedBestStreak: Math.max(0, Math.floor(stats.unlimitedBestStreak)),
        totalUnlimitedPoints: Math.max(0, Math.floor(stats.totalUnlimitedPoints || 0)),
        unlimitedGamesWon,
        guessDistribution: sanitizeGuessDistribution(stats.guessDistribution),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async getDailyAttempt(uid, dateKey) {
    const safeUid = sanitizeUid(uid);
    const attemptId = `${safeUid}_v2_${dateKey.replace(/[^0-9\-]/g, '').slice(0, 10)}`;
    const path = `dailyAttempts/${attemptId}`;
    try {
      const snap = await getDoc(doc(db, 'dailyAttempts', attemptId));
      if (!snap.exists()) return null;
      const data = snap.data();
      if (!Array.isArray(data.songIds) || !Array.isArray(data.rounds)) {
        return null;
      }
      return {
        id: attemptId,
        uid: safeUid,
        dateKey: String(data.dateKey || dateKey),
        songIds: data.songIds as string[],
        currentRoundIndex: Number(data.currentRoundIndex || 0),
        rounds: data.rounds as DailyRoundResult[],
        totalScore: Number(data.totalScore || 0),
        completed: Boolean(data.completed),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  },

  async saveDailyAttempt(input: SaveDailyAttemptInput) {
    const safeUid = sanitizeUid(input.uid);
    const safeDate = input.dateKey.replace(/[^0-9\-]/g, '').slice(0, 10);
    const attemptId = `${safeUid}_v2_${safeDate}`;
    const path = `dailyAttempts/${attemptId}`;
    try {
      await setDoc(doc(db, 'dailyAttempts', attemptId), {
        uid: safeUid,
        dateKey: safeDate,
        songIds: input.songIds.slice(0, 5).map((s) => s.slice(0, 32)),
        currentRoundIndex: Math.max(0, Math.min(4, Math.floor(input.currentRoundIndex))),
        rounds: sanitizeRounds(input.rounds),
        totalScore: Math.max(0, Math.min(500, Math.floor(input.totalScore))),
        completed: Boolean(input.completed),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },
};

const firebaseLeaderboardRepo: LeaderboardRepository = {
  async getTopLeaderboard(mode: LeaderboardTab = 'daily', maxRows = 50) {
    const path = 'leaderboard';
    const orderField = mode === 'unlimited' ? 'totalUnlimitedPoints' : 'totalDailyPoints';
    try {
      const q = query(
        collection(db, 'leaderboard'),
        orderBy(orderField, 'desc'),
        limit(Math.min(maxRows, 50)),
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid || d.id),
          displayName: sanitizeDisplayName(data.displayName),
          photoUrl: sanitizePhotoUrl(data.photoUrl),
          currentStreak: Number(data.currentStreak || 0),
          maxStreak: Number(data.maxStreak || 0),
          gamesWon: Number(data.gamesWon || 0),
          gamesPlayed: Number(data.gamesPlayed || 0),
          dailyBestScore: Number(data.dailyBestScore || 0),
          totalDailyPoints: Number(data.totalDailyPoints || 0),
          unlimitedBestScore: Number(data.unlimitedBestScore || 0),
          unlimitedBestStreak: Number(data.unlimitedBestStreak || 0),
          totalUnlimitedPoints: Number(data.totalUnlimitedPoints || 0),
          unlimitedGamesWon: Number(data.unlimitedGamesWon || 0),
        } satisfies LeaderboardEntry;
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async syncLeaderboardEntry(user, stats) {
    const safeUid = sanitizeUid(user.uid);
    const path = `leaderboard/${safeUid}`;
    try {
      const gamesPlayed = Math.max(0, Math.floor(stats.gamesPlayed));
      const gamesWon = Math.min(gamesPlayed, Math.max(0, Math.floor(stats.gamesWon)));
      await setDoc(doc(db, 'leaderboard', safeUid), {
        uid: safeUid,
        displayName: sanitizeDisplayName(user.displayName),
        photoUrl: sanitizePhotoUrl(user.photoUrl),
        currentStreak: Math.max(0, Math.floor(stats.currentStreak)),
        maxStreak: Math.max(0, Math.floor(stats.maxStreak)),
        gamesWon,
        gamesPlayed,
        dailyBestScore: Math.max(0, Math.min(500, Math.floor(stats.dailyBestScore))),
        totalDailyPoints: Math.max(0, Math.floor(stats.totalDailyPoints)),
        unlimitedBestScore: Math.max(0, Math.floor(stats.unlimitedBestScore || 0)),
        unlimitedBestStreak: Math.max(0, Math.floor(stats.unlimitedBestStreak || 0)),
        totalUnlimitedPoints: Math.max(0, Math.floor(stats.totalUnlimitedPoints || 0)),
        unlimitedGamesWon: Math.max(0, Math.floor(stats.unlimitedGamesWon || 0)),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },
};

const firebaseCatalogRepo: CatalogRepository = {
  async listSongs(includeInactive = false) {
    const path = 'songs';
    try {
      const q = includeInactive
        ? query(collection(db, 'songs'), limit(500))
        : query(
            collection(db, 'songs'),
            where('active', '==', true),
            limit(500),
          );
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        const id = String(data.id || d.id);
        const resolvedDifficulty =
          data.difficulty === 'easy' ||
          data.difficulty === 'medium' ||
          data.difficulty === 'hard'
            ? data.difficulty
            : (SEED_DIFFICULTY_BY_ID.get(id) ?? 'medium');
        return {
          id,
          title: String(data.title || '').trim(),
          artist: String(data.artist || '').trim(),
          genre: sanitizeGenre(data.genre),
          difficulty: resolvedDifficulty,
          releaseYear: Number(data.releaseYear || 2020),
          aliases: Array.isArray(data.aliases)
            ? data.aliases.map((a) => String(a)).slice(0, 20)
            : [],
          searchQuery: String(data.searchQuery || `${data.title} ${data.artist}`),
          previewUrl: data.previewUrl ? String(data.previewUrl) : null,
          artworkUrl: data.artworkUrl ? String(data.artworkUrl) : null,
          startOffsetSec: Number(data.startOffsetSec || 0),
          active: data.active !== false,
          hasPreview: Boolean(data.previewUrl),
        } satisfies NepaliSong;
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async saveSong(song) {
    const safeId = sanitizeSongId(song.id);
    const path = `songs/${safeId}`;
    const ref = doc(db, 'songs', safeId);
    try {
      const existing = await getDoc(ref);
      const aliases = (song.aliases || [])
        .map((a) => a.trim().slice(0, 120))
        .filter(Boolean)
        .slice(0, 20);
      const releaseYear = Math.min(
        2035,
        Math.max(1950, Math.floor(Number(song.releaseYear) || 2020)),
      );
      const startOffsetSec = Math.min(
        29,
        Math.max(0, Number(song.startOffsetSec || 0)),
      );

      await setDoc(ref, {
        id: safeId,
        title: song.title.trim().slice(0, 160),
        artist: song.artist.trim().slice(0, 160),
        genre: sanitizeGenre(song.genre),
        difficulty: sanitizeSongDifficulty(song.difficulty),
        releaseYear,
        aliases,
        searchQuery: (song.searchQuery || `${song.title} ${song.artist}`)
          .trim()
          .slice(0, 200),
        previewUrl: (song.previewUrl || '').trim().slice(0, 512),
        artworkUrl: (song.artworkUrl || '').trim().slice(0, 512),
        startOffsetSec,
        active: song.active !== false,
        createdAt: existing.exists()
          ? existing.data().createdAt ?? serverTimestamp()
          : serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async bulkSaveSongs(songs) {
    if (songs.length === 0) return 0;
    const path = 'songs';
    try {
      const existingSnap = await getDocs(query(collection(db, 'songs'), limit(500)));
      const existingById = new Map(existingSnap.docs.map((d) => [d.id, d.data()]));
      let savedCount = 0;

      for (let i = 0; i < songs.length; i += 20) {
        const chunk = songs.slice(i, i + 20);
        const batch = writeBatch(db);
        for (const song of chunk) {
          const safeId = sanitizeSongId(song.id);
          if (!safeId) continue;
          const existing = existingById.get(safeId);
          const aliases = (song.aliases || [])
            .map((a) => a.trim().slice(0, 120))
            .filter(Boolean)
            .slice(0, 20);
          const releaseYear = Math.min(
            2035,
            Math.max(1950, Math.floor(Number(song.releaseYear) || 2020)),
          );
          const startOffsetSec = Math.min(
            29,
            Math.max(0, Number(song.startOffsetSec || 0)),
          );

          batch.set(doc(db, 'songs', safeId), {
            id: safeId,
            title: song.title.trim().slice(0, 160),
            artist: song.artist.trim().slice(0, 160),
            genre: sanitizeGenre(song.genre),
            difficulty: sanitizeSongDifficulty(song.difficulty),
            releaseYear,
            aliases,
            searchQuery: (song.searchQuery || `${song.title} ${song.artist}`)
              .trim()
              .slice(0, 200),
            previewUrl: (song.previewUrl || '').trim().slice(0, 512),
            artworkUrl: (song.artworkUrl || '').trim().slice(0, 512),
            startOffsetSec,
            active: song.active !== false,
            createdAt: existing?.createdAt ?? serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          savedCount += 1;
        }
        await batch.commit();
      }
      return savedCount;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deleteSong(songId) {
    const safeId = sanitizeSongId(songId);
    const path = `songs/${safeId}`;
    try {
      await deleteDoc(doc(db, 'songs', safeId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async seedCatalog(songs) {
    const path = 'songs';
    try {
      const existingSnap = await getDocs(query(collection(db, 'songs'), limit(500)));
      const existingById = new Map(existingSnap.docs.map((d) => [d.id, d.data()]));
      const toUpsert = songs.filter((s) => {
        const existing = existingById.get(s.id);
        if (!existing) return true;
        return (
          existing.difficulty !== 'easy' &&
          existing.difficulty !== 'medium' &&
          existing.difficulty !== 'hard'
        );
      });
      let syncedCount = 0;

      for (let i = 0; i < toUpsert.length; i += 20) {
        const chunk = toUpsert.slice(i, i + 20);
        const batch = writeBatch(db);
        for (const s of chunk) {
          const safeId = sanitizeSongId(s.id);
          const existing = existingById.get(safeId);
          batch.set(doc(db, 'songs', safeId), {
            id: safeId,
            title: s.title.trim().slice(0, 160),
            artist: s.artist.trim().slice(0, 160),
            genre: sanitizeGenre(s.genre),
            difficulty: sanitizeSongDifficulty(s.difficulty),
            releaseYear: Math.min(2035, Math.max(1950, Math.floor(s.releaseYear || 2020))),
            aliases: (s.aliases || []).slice(0, 20),
            searchQuery: s.searchQuery.trim().slice(0, 200),
            previewUrl: (s.previewUrl || '').trim().slice(0, 512),
            artworkUrl: (s.artworkUrl || '').trim().slice(0, 512),
            startOffsetSec: Math.min(29, Math.max(0, Number(s.startOffsetSec || 0))),
            active: s.active !== false,
            createdAt: existing?.createdAt ?? serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          syncedCount += 1;
        }
        await batch.commit();
      }
      return syncedCount;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async getDailySchedule(dateKey) {
    const safeDate = dateKey.replace(/[^0-9\-]/g, '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(safeDate)) return null;
    const path = `dailySchedules/${safeDate}`;
    try {
      const snap = await getDoc(doc(db, 'dailySchedules', safeDate));
      if (!snap.exists()) return null;
      const data = snap.data();
      if (!Array.isArray(data.songIds) || data.songIds.length !== 5) return null;
      return {
        dateKey: String(data.dateKey || safeDate),
        songIds: data.songIds.map((id) => String(id)),
        note: String(data.note || ''),
        updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  },

  async listDailySchedules(maxRows = 30) {
    const path = 'dailySchedules';
    try {
      const q = query(
        collection(db, 'dailySchedules'),
        orderBy('dateKey', 'desc'),
        limit(Math.min(maxRows, 50)),
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          dateKey: String(data.dateKey || d.id),
          songIds: Array.isArray(data.songIds)
            ? data.songIds.map((id) => String(id)).slice(0, 5)
            : [],
          note: String(data.note || ''),
          updatedBy: data.updatedBy ? String(data.updatedBy) : undefined,
        } satisfies DailySchedule;
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async saveDailySchedule(schedule, uid) {
    const safeDate = schedule.dateKey.replace(/[^0-9\-]/g, '').slice(0, 10);
    const safeUid = sanitizeUid(uid);
    const path = `dailySchedules/${safeDate}`;
    try {
      await setDoc(doc(db, 'dailySchedules', safeDate), {
        dateKey: safeDate,
        songIds: schedule.songIds.slice(0, 5).map((id) => sanitizeSongId(id)),
        note: (schedule.note || '').trim().slice(0, 200),
        updatedBy: safeUid,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deleteDailySchedule(dateKey) {
    const safeDate = dateKey.replace(/[^0-9\-]/g, '').slice(0, 10);
    const path = `dailySchedules/${safeDate}`;
    try {
      await deleteDoc(doc(db, 'dailySchedules', safeDate));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },
};

export const firebaseBackend: SonglessBackend = {
  providerName: 'firebase',
  auth: firebaseAuthRepo,
  stats: firebaseStatsRepo,
  leaderboard: firebaseLeaderboardRepo,
  catalog: firebaseCatalogRepo,
};
