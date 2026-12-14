export type GenreCategory =
  | 'All'
  | 'Indie & Acoustic'
  | 'Rock & Folk'
  | 'Pop & Evergreen'
  | 'Hip-Hop & Rap';

export type SongGenre = Exclude<GenreCategory, 'All'>;

export type UnlimitedDifficulty = 'easy' | 'medium' | 'hard';

export interface NepaliSong {
  id: string;
  title: string;
  artist: string;
  genre: SongGenre;
  difficulty: UnlimitedDifficulty;
  releaseYear: number;
  aliases: string[];
  searchQuery: string;
  previewUrl?: string | null;
  artworkUrl?: string | null;
  itunesTrackId?: string;
  startOffsetSec?: number;
  active?: boolean;
  hasPreview?: boolean;
}

export interface DailySchedule {
  dateKey: string;
  songIds: string[];
  note: string;
  updatedBy?: string;
}

export interface ItunesTrackCandidate {
  trackId: number;
  title: string;
  artist: string;
  album: string;
  releaseYear: number;
  previewUrl: string;
  artworkUrl: string;
  durationMs: number;
}

export type MatchType = 'none' | 'artist' | 'exact';

export interface GuessAttempt {
  type: 'skip' | 'guess';
  songId?: string;
  title?: string;
  artist?: string;
  rawInput?: string;
  match: MatchType;
}

export type GameStatus = 'playing' | 'won' | 'lost';

export const DAILY_SONG_COUNT = 5;
export const UNLIMITED_SET_SONG_COUNT = 5;
export const MAX_ATTEMPTS = 5;

export const DAILY_DURATIONS_SEC = [0.5, 1, 2, 4, 8] as const;
export const DAILY_POINTS_BY_STEP = [100, 80, 60, 40, 20] as const;

export interface DifficultyConfig {
  id: UnlimitedDifficulty;
  label: string;
  description: string;
  durationsSec: readonly [number, number, number, number, number];
  pointsByStep: readonly [number, number, number, number, number];
}

export const DIFFICULTY_CONFIGS: Record<UnlimitedDifficulty, DifficultyConfig> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    description: 'Popular hits · starts at 3s · max 100 pts',
    durationsSec: [3, 6, 10, 15, 22],
    pointsByStep: [100, 80, 60, 40, 20],
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    description: 'Moderate cuts · starts at 1s · max 150 pts',
    durationsSec: [1, 2, 4, 8, 15],
    pointsByStep: [150, 120, 90, 60, 30],
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    description: 'Deep cuts & classics · starts at 0.5s · max 200 pts',
    durationsSec: [0.5, 1, 2, 4, 8],
    pointsByStep: [200, 160, 120, 80, 40],
  },
};

export interface DailyRoundResult {
  songId: string;
  attempts: GuessAttempt[];
  status: GameStatus;
  score: number;
}

export interface DailyAttemptRecord {
  id: string;
  uid: string;
  dateKey: string;
  songIds: string[];
  currentRoundIndex: number;
  rounds: DailyRoundResult[];
  totalScore: number;
  completed: boolean;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  photoUrl: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserStats {
  uid: string;
  gamesPlayed: number;
  gamesWon: number;
  currentStreak: number;
  maxStreak: number;
  lastDailyDate: string;
  dailyBestScore: number;
  totalDailyPoints: number;
  unlimitedBestScore: number;
  unlimitedBestStreak: number;
  totalUnlimitedPoints: number;
  unlimitedGamesWon: number;
  guessDistribution: [number, number, number, number, number];
  updatedAt?: unknown;
}

export type LeaderboardTab = 'daily' | 'unlimited';

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  photoUrl: string;
  currentStreak: number;
  maxStreak: number;
  gamesWon: number;
  gamesPlayed: number;
  dailyBestScore: number;
  totalDailyPoints: number;
  unlimitedBestScore: number;
  unlimitedBestStreak: number;
  totalUnlimitedPoints: number;
  unlimitedGamesWon: number;
  updatedAt?: unknown;
}

export type PartyPhase = 'LOBBY' | 'PLAYING' | 'REVEAL' | 'PODIUM';

export interface PartyPlayer {
  id: string;
  name: string;
  score: number;
  hasGuessedThisRound: boolean;
  isCorrectThisRound: boolean;
  hasSkippedThisRound: boolean;
  roundPointsEarned: number;
  isHost: boolean;
}

export interface PartyRoundReveal {
  song: NepaliSong;
  correctPlayers: string[];
}

export interface PartyRoomState {
  code: string;
  phase: PartyPhase;
  genre: GenreCategory;
  totalRounds: number;
  currentRound: number;
  roundStartedAt: number | null;
  roundDurationMs: number;
  currentSongId: string | null;
  players: PartyPlayer[];
  lastReveal: PartyRoundReveal | null;
}

export type PartyServerMessage =
  | { type: 'room_state'; room: PartyRoomState; playerId: string }
  | { type: 'error'; message: string };
