import type { SonglessBackend } from './contracts.ts';

/**
 * Supabase Adapter Blueprint
 * --------------------------
 * SonglessNP uses the SonglessBackend repository contracts so switching from Firebase
 * to Supabase requires only:
 * 1. Installing `@supabase/supabase-js` and setting `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`.
 * 2. Implementing the three adapters below against Supabase Auth & Postgres tables:
 *    - `profiles` (id uuid references auth.users, display_name, photo_url)
 *    - `user_stats` (user_id, games_played, games_won, current_streak, max_streak, last_daily_date, guess_distribution)
 *    - `daily_attempts` (id text PK `uid_dateKey`, user_id, date_key, song_id, attempts jsonb, status, solved_at_attempt)
 *    - `leaderboard` view/table ordered by games_won desc, current_streak desc
 * 3. Exporting `supabaseBackend` from `src/services/backend/index.ts`.
 */
export function createSupabaseBackendStub(): SonglessBackend {
  const notConfigured = () => {
    throw new Error(
      'Supabase adapter is not active yet. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY and switch provider in src/services/backend/index.ts.',
    );
  };

  return {
    providerName: 'supabase',
    auth: {
      subscribeAuth: () => () => {},
      signInWithGoogle: async () => notConfigured(),
      signOut: async () => notConfigured(),
    },
    stats: {
      upsertUserProfile: async () => notConfigured(),
      getUserStats: async () => notConfigured(),
      saveUserStats: async () => notConfigured(),
      getDailyAttempt: async () => notConfigured(),
      saveDailyAttempt: async () => notConfigured(),
    },
    leaderboard: {
      getTopLeaderboard: async () => notConfigured(),
      syncLeaderboardEntry: async () => notConfigured(),
    },
    catalog: {
      listSongs: async () => notConfigured(),
      saveSong: async () => notConfigured(),
      bulkSaveSongs: async () => notConfigured(),
      deleteSong: async () => notConfigured(),
      seedCatalog: async () => notConfigured(),
      getDailySchedule: async () => notConfigured(),
      listDailySchedules: async () => notConfigured(),
      saveDailySchedule: async () => notConfigured(),
      deleteDailySchedule: async () => notConfigured(),
    },
  };
}
