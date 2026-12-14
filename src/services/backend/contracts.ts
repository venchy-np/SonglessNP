import type {
  DailyAttemptRecord,
  DailyRoundResult,
  DailySchedule,
  LeaderboardEntry,
  LeaderboardTab,
  NepaliSong,
  UserProfile,
  UserStats,
} from '../../types/songless.ts';

export interface AuthUser {
  uid: string;
  displayName: string;
  email: string | null;
  photoUrl: string;
  emailVerified: boolean;
}

export interface AuthRepository {
  subscribeAuth(callback: (user: AuthUser | null, ready: boolean) => void): () => void;
  signInWithGoogle(): Promise<AuthUser>;
  signOut(): Promise<void>;
}

export interface SaveDailyAttemptInput {
  uid: string;
  dateKey: string;
  songIds: string[];
  currentRoundIndex: number;
  rounds: DailyRoundResult[];
  totalScore: number;
  completed: boolean;
}

export interface UserStatsRepository {
  upsertUserProfile(user: AuthUser): Promise<UserProfile>;
  getUserStats(uid: string): Promise<UserStats | null>;
  saveUserStats(stats: UserStats): Promise<void>;
  getDailyAttempt(uid: string, dateKey: string): Promise<DailyAttemptRecord | null>;
  saveDailyAttempt(input: SaveDailyAttemptInput): Promise<void>;
}

export interface LeaderboardRepository {
  getTopLeaderboard(mode?: LeaderboardTab, maxRows?: number): Promise<LeaderboardEntry[]>;
  syncLeaderboardEntry(user: AuthUser, stats: UserStats): Promise<void>;
}

export interface CatalogRepository {
  listSongs(includeInactive?: boolean): Promise<NepaliSong[]>;
  saveSong(song: NepaliSong): Promise<void>;
  bulkSaveSongs(songs: NepaliSong[]): Promise<number>;
  deleteSong(songId: string): Promise<void>;
  seedCatalog(songs: NepaliSong[]): Promise<number>;
  getDailySchedule(dateKey: string): Promise<DailySchedule | null>;
  listDailySchedules(maxRows?: number): Promise<DailySchedule[]>;
  saveDailySchedule(schedule: DailySchedule, uid: string): Promise<void>;
  deleteDailySchedule(dateKey: string): Promise<void>;
}

export interface SonglessBackend {
  providerName: 'firebase' | 'supabase';
  auth: AuthRepository;
  stats: UserStatsRepository;
  leaderboard: LeaderboardRepository;
  catalog: CatalogRepository;
}
