import { firebaseBackend } from './firebaseRepositories.ts';
import type { SonglessBackend } from './contracts.ts';

// Swap this single export to switch from Firebase to Supabase in future stages.
export const backend: SonglessBackend = firebaseBackend;

export type {
  AuthRepository,
  AuthUser,
  LeaderboardRepository,
  SaveDailyAttemptInput,
  SonglessBackend,
  UserStatsRepository,
} from './contracts.ts';
