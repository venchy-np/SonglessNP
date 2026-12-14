import { useCallback, useEffect, useMemo, useState } from 'react';
import { prewarmSongAudio } from '../components/game/AudioSnippetPlayer.tsx';
import { SonglessBoard } from '../components/game/SonglessBoard.tsx';
import { UnlimitedSetSummaryCard } from '../components/game/UnlimitedSetSummaryCard.tsx';
import { useSongless } from '../context/SonglessContext.tsx';
import {
  DIFFICULTY_CONFIGS,
  MAX_ATTEMPTS,
  UNLIMITED_SET_SONG_COUNT,
  type DailyRoundResult,
  type GameStatus,
  type GenreCategory,
  type GuessAttempt,
  type NepaliSong,
  type UnlimitedDifficulty,
} from '../types/songless.ts';
import { evaluateSmartInput, getPointsForAttempt } from '../utils/gameHelpers.ts';

const GENRES: GenreCategory[] = [
  'All',
  'Indie & Acoustic',
  'Rock & Folk',
  'Pop & Evergreen',
  'Hip-Hop & Rap',
];

const DIFFICULTIES: UnlimitedDifficulty[] = ['easy', 'medium', 'hard'];

interface DifficultySessionState {
  setGenre: GenreCategory;
  setNumber: number;
  setSongs: NepaliSong[];
  rounds: DailyRoundResult[];
  roundIndex: number;
  showSummary: boolean;
  sessionStreak: number;
  poolCycledNote: boolean;
  playedIds: string[];
}

function createEmptySession(genre: GenreCategory = 'All'): DifficultySessionState {
  return {
    setGenre: genre,
    setNumber: 1,
    setSongs: [],
    rounds: [],
    roundIndex: 0,
    showSummary: false,
    sessionStreak: 0,
    poolCycledNote: false,
    playedIds: [],
  };
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pickSongSetForDifficulty(
  pool: NepaliSong[],
  existingPlayedIds: string[],
  hardExcludeIds: Set<string>,
  softExcludeIds: Set<string>,
): {
  songs: NepaliSong[];
  nextPlayedIds: string[];
  cycled: boolean;
} {
  if (pool.length === 0) {
    return { songs: [], nextPlayedIds: existingPlayedIds, cycled: false };
  }

  const targetCount = Math.min(UNLIMITED_SET_SONG_COUNT, pool.length);
  const playedSet = new Set(existingPlayedIds);
  const chosen: NepaliSong[] = [];
  const chosenIds = new Set<string>();

  const appendFrom = (candidates: NepaliSong[]) => {
    for (const s of candidates) {
      if (chosen.length >= targetCount) break;
      if (!chosenIds.has(s.id)) {
        chosen.push(s);
        chosenIds.add(s.id);
      }
    }
  };

  // 1. Prefer unplayed songs not in previous set of this difficulty and not active in other difficulties
  appendFrom(
    shuffleArray(
      pool.filter(
        (s) =>
          !playedSet.has(s.id) &&
          !hardExcludeIds.has(s.id) &&
          !softExcludeIds.has(s.id),
      ),
    ),
  );

  // 2. Top up from remaining unplayed songs not in previous set of this difficulty
  if (chosen.length < targetCount) {
    appendFrom(
      shuffleArray(
        pool.filter((s) => !playedSet.has(s.id) && !hardExcludeIds.has(s.id)),
      ),
    );
  }

  if (chosen.length >= targetCount) {
    for (const s of chosen) playedSet.add(s.id);
    return {
      songs: chosen,
      nextPlayedIds: Array.from(playedSet),
      cycled: false,
    };
  }

  // 3. Reshuffle played history for this pool and refill remaining slots
  for (const s of pool) {
    playedSet.delete(s.id);
  }
  for (const s of chosen) {
    playedSet.add(s.id);
  }

  appendFrom(
    shuffleArray(
      pool.filter(
        (s) =>
          !chosenIds.has(s.id) &&
          !hardExcludeIds.has(s.id) &&
          !softExcludeIds.has(s.id),
      ),
    ),
  );

  if (chosen.length < targetCount) {
    appendFrom(
      shuffleArray(
        pool.filter((s) => !chosenIds.has(s.id) && !hardExcludeIds.has(s.id)),
      ),
    );
  }

  if (chosen.length < targetCount) {
    appendFrom(shuffleArray(pool.filter((s) => !chosenIds.has(s.id))));
  }

  for (const s of chosen) {
    playedSet.add(s.id);
  }

  return {
    songs: chosen,
    nextPlayedIds: Array.from(playedSet),
    cycled: pool.length > targetCount,
  };
}

function buildRoundsForSongs(songs: NepaliSong[]): DailyRoundResult[] {
  return songs.map((s) => ({
    songId: s.id,
    attempts: [],
    status: 'playing',
    score: 0,
  }));
}

export function UnlimitedPage() {
  const { catalog, stats, setHowToPlayOpen, recordUnlimitedRound } = useSongless();

  const [genre, setGenre] = useState<GenreCategory>('All');
  const [difficulty, setDifficulty] = useState<UnlimitedDifficulty>('medium');
  const [sessions, setSessions] = useState<
    Record<UnlimitedDifficulty, DifficultySessionState>
  >(() => ({
    easy: createEmptySession('All'),
    medium: createEmptySession('All'),
    hard: createEmptySession('All'),
  }));

  const activeSession = sessions[difficulty];
  const diffConfig = DIFFICULTY_CONFIGS[difficulty];
  const setSize = Math.max(
    1,
    activeSession.setSongs.length || UNLIMITED_SET_SONG_COUNT,
  );
  const maxSetScore = (diffConfig.pointsByStep[0] ?? 150) * setSize;

  const getPoolForGenre = useCallback(
    (g: GenreCategory) =>
      g === 'All' ? catalog : catalog.filter((s) => s.genre === g),
    [catalog],
  );

  const getPoolForMode = useCallback(
    (diff: UnlimitedDifficulty, g: GenreCategory) => {
      const gPool = getPoolForGenre(g);
      const diffMatches = gPool.filter((s) => (s.difficulty ?? 'medium') === diff);
      return diffMatches.length > 0 ? diffMatches : gPool;
    },
    [getPoolForGenre],
  );

  const genrePool = useMemo(() => getPoolForGenre(genre), [getPoolForGenre, genre]);
  const activeTierPool = useMemo(
    () => getPoolForMode(difficulty, genre),
    [getPoolForMode, difficulty, genre],
  );

  // Bootstrap distinct 5-song sets independently for Easy, Medium, and Hard once catalog loads
  useEffect(() => {
    if (catalog.length === 0) return;

    setSessions((prev) => {
      const needsInit = DIFFICULTIES.some(
        (d) => prev[d].setSongs.length === 0,
      );
      if (!needsInit) return prev;

      const next = { ...prev };
      const claimedIds = new Set<string>();

      for (const d of DIFFICULTIES) {
        if (next[d].setSongs.length > 0) {
          for (const s of next[d].setSongs) claimedIds.add(s.id);
        }
      }

      for (const d of DIFFICULTIES) {
        if (next[d].setSongs.length > 0) continue;
        const pool = getPoolForMode(d, next[d].setGenre);
        if (pool.length === 0) continue;

        const picked = pickSongSetForDifficulty(
          pool,
          next[d].playedIds,
          new Set<string>(),
          claimedIds,
        );
        for (const s of picked.songs) claimedIds.add(s.id);

        next[d] = {
          ...next[d],
          setSongs: picked.songs,
          rounds: buildRoundsForSongs(picked.songs),
          roundIndex: 0,
          showSummary: false,
          poolCycledNote: picked.cycled,
          playedIds: picked.nextPlayedIds,
        };
      }

      return next;
    });
  }, [catalog.length, getPoolForMode]);

  // Prewarm active & next song in the active difficulty's set
  useEffect(() => {
    if (activeSession.setSongs.length === 0) return;
    const maxSnippet =
      diffConfig.durationsSec[diffConfig.durationsSec.length - 1] ?? 15;
    const active = activeSession.setSongs[activeSession.roundIndex];
    const next = activeSession.setSongs[activeSession.roundIndex + 1];
    if (active) prewarmSongAudio(active, maxSnippet);
    if (next) prewarmSongAudio(next, maxSnippet);
  }, [activeSession.setSongs, activeSession.roundIndex, diffConfig]);

  const startNextSetForDifficulty = useCallback(
    (
      targetDiff: UnlimitedDifficulty,
      targetGenre: GenreCategory,
      incrementSetCount: boolean,
    ) => {
      const pool = getPoolForMode(targetDiff, targetGenre);
      setSessions((prev) => {
        const current = prev[targetDiff];
        const prevIds = new Set(current.setSongs.map((s) => s.id));
        const otherActiveIds = new Set<string>();
        for (const d of DIFFICULTIES) {
          if (d === targetDiff) continue;
          for (const s of prev[d].setSongs) otherActiveIds.add(s.id);
        }

        const picked = pickSongSetForDifficulty(
          pool,
          current.playedIds,
          prevIds,
          otherActiveIds,
        );

        return {
          ...prev,
          [targetDiff]: {
            ...current,
            setGenre: targetGenre,
            setNumber: incrementSetCount ? current.setNumber + 1 : current.setNumber,
            setSongs: picked.songs,
            rounds: buildRoundsForSongs(picked.songs),
            roundIndex: 0,
            showSummary: false,
            poolCycledNote: picked.cycled,
            playedIds: picked.nextPlayedIds,
          },
        };
      });
    },
    [getPoolForMode],
  );

  const handleGenreChange = (nextGenre: GenreCategory) => {
    if (nextGenre === genre) return;
    setGenre(nextGenre);
    startNextSetForDifficulty(difficulty, nextGenre, false);
  };

  const handleDifficultyChange = (nextDiff: UnlimitedDifficulty) => {
    if (nextDiff === difficulty) return;
    setDifficulty(nextDiff);

    // If the target difficulty hasn't been initialized yet or is on a different genre filter,
    // roll a fresh distinct set matching the active genre filter for that difficulty.
    const targetSession = sessions[nextDiff];
    if (targetSession.setSongs.length === 0 || targetSession.setGenre !== genre) {
      startNextSetForDifficulty(nextDiff, genre, false);
    }
  };

  const activeSong = activeSession.setSongs[activeSession.roundIndex] ?? null;
  const activeRound = activeSession.rounds[activeSession.roundIndex] ?? null;
  const setTotalScore = useMemo(
    () => activeSession.rounds.reduce((sum, r) => sum + r.score, 0),
    [activeSession.rounds],
  );
  const setCompleted =
    activeSession.rounds.length > 0 &&
    activeSession.rounds.every((r) => r.status !== 'playing');

  const commitRoundUpdate = (
    nextAttempts: GuessAttempt[],
    nextStatus: GameStatus,
    earned: number,
  ) => {
    const targetDiff = difficulty;
    const targetRoundIndex = activeSession.roundIndex;

    const updatedRounds = activeSession.rounds.map((r, i) =>
      i === targetRoundIndex
        ? { ...r, attempts: nextAttempts, status: nextStatus, score: earned }
        : r,
    );

    const won = nextStatus === 'won';
    const nextStreak =
      nextStatus !== 'playing'
        ? won
          ? activeSession.sessionStreak + 1
          : 0
        : activeSession.sessionStreak;
    const nextSetScore = updatedRounds.reduce((sum, r) => sum + r.score, 0);

    setSessions((prev) => {
      const current = prev[targetDiff];
      const nextRounds = current.rounds.map((r, i) =>
        i === targetRoundIndex
          ? { ...r, attempts: nextAttempts, status: nextStatus, score: earned }
          : r,
      );
      return {
        ...prev,
        [targetDiff]: {
          ...current,
          rounds: nextRounds,
          sessionStreak: nextStreak,
        },
      };
    });

    if (nextStatus !== 'playing') {
      void recordUnlimitedRound(
        won,
        nextAttempts.length,
        earned,
        nextSetScore,
        nextStreak,
      );
    }
  };

  const handleSubmitGuess = (
    rawInput: string,
    selectedSong?: NepaliSong | null,
  ) => {
    if (!activeSong || !activeRound || activeRound.status !== 'playing') return;

    const evaluation = evaluateSmartInput(
      rawInput,
      activeSong,
      catalog,
      selectedSong,
    );
    const attemptIdx = activeRound.attempts.length;
    const nextAttempts: GuessAttempt[] = [
      ...activeRound.attempts,
      {
        type: 'guess',
        ...(evaluation.matchedSong
          ? {
              songId: evaluation.matchedSong.id,
              title: evaluation.matchedSong.title,
              artist: evaluation.matchedSong.artist,
            }
          : { rawInput: rawInput.trim().slice(0, 120) }),
        match: evaluation.match,
      },
    ];

    if (evaluation.match === 'exact') {
      const earned = getPointsForAttempt(attemptIdx, diffConfig.pointsByStep);
      commitRoundUpdate(nextAttempts, 'won', earned);
    } else if (nextAttempts.length >= MAX_ATTEMPTS) {
      commitRoundUpdate(nextAttempts, 'lost', 0);
    } else {
      commitRoundUpdate(nextAttempts, 'playing', 0);
    }
  };

  const handleSkip = () => {
    if (!activeSong || !activeRound || activeRound.status !== 'playing') return;
    const nextAttempts: GuessAttempt[] = [
      ...activeRound.attempts,
      { type: 'skip', match: 'none' },
    ];
    const nextStatus: GameStatus =
      nextAttempts.length >= MAX_ATTEMPTS ? 'lost' : 'playing';
    commitRoundUpdate(nextAttempts, nextStatus, 0);
  };

  const handleGiveUp = () => {
    if (!activeSong || !activeRound || activeRound.status !== 'playing') return;
    const nextAttempts: GuessAttempt[] = [
      ...activeRound.attempts,
      { type: 'skip', match: 'none' },
    ];
    commitRoundUpdate(nextAttempts, 'lost', 0);
  };

  const advanceRound = () => {
    setSessions((prev) => {
      const current = prev[difficulty];
      if (current.roundIndex < current.setSongs.length - 1) {
        return {
          ...prev,
          [difficulty]: {
            ...current,
            roundIndex: current.roundIndex + 1,
            showSummary: false,
          },
        };
      }
      return {
        ...prev,
        [difficulty]: {
          ...current,
          showSummary: true,
        },
      };
    });
  };

  const selectRound = (idx: number) => {
    if (idx < 0 || idx >= activeSession.setSongs.length) return;
    setSessions((prev) => ({
      ...prev,
      [difficulty]: {
        ...prev[difficulty],
        showSummary: false,
        roundIndex: idx,
      },
    }));
  };

  const openSummary = () => {
    setSessions((prev) => ({
      ...prev,
      [difficulty]: {
        ...prev[difficulty],
        showSummary: true,
      },
    }));
  };

  return (
    <main className="max-w-3xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6 pb-24 sm:pb-28 space-y-5 sm:space-y-6">
      {/* Header matching Today's Challenge */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#222A24] pb-3.5 sm:pb-4">
        <div className="space-y-1 min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#EDF2EE]">
            Unlimited Mode
          </h1>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#8A968D]">
            <span className="text-[#3CE07E] font-medium">
              {diffConfig.label} Mode
            </span>
            <span aria-hidden="true">·</span>
            <span>Starts at {diffConfig.durationsSec[0]}s</span>
            <span aria-hidden="true">·</span>
            <span>{setSize} Nepali Songs</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Set #{activeSession.setNumber}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[#3CE07E]">
              {setTotalScore}/{maxSetScore} pts
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Streak {activeSession.sessionStreak}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Best {Math.max(stats.unlimitedBestScore, setTotalScore)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setHowToPlayOpen(true)}
          className="min-h-[36px] flex items-center text-xs font-medium text-[#8A968D] hover:text-[#EDF2EE] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          How to Play
        </button>
      </div>

      {/* Difficulty & Genre Controls */}
      <div className="space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
          <div
            role="radiogroup"
            aria-label="Difficulty"
            className="w-full sm:w-auto grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-[#141915] border border-[#242D26] rounded-lg"
          >
            {DIFFICULTIES.map((d) => {
              const cfg = DIFFICULTY_CONFIGS[d];
              const active = difficulty === d;
              return (
                <button
                  key={d}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => handleDifficultyChange(d)}
                  className={`min-h-[38px] sm:min-h-[34px] px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#2AC769] text-[#07110A] font-semibold'
                      : 'text-[#94A097] hover:text-[#EDF2EE]'
                  }`}
                >
                  {cfg.label}
                </button>
              );
            })}
          </div>
          <span className="text-xs text-[#8A968D]">
            {diffConfig.description} · {activeTierPool.length} tracks
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Nepali music genre filter"
          className="flex items-center gap-1 p-1 bg-[#141915] border border-[#242D26] rounded-lg overflow-x-auto no-scrollbar"
        >
          {GENRES.map((g) => {
            const active = g === genre;
            return (
              <button
                key={g}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleGenreChange(g)}
                className={`flex-1 sm:flex-initial min-h-[38px] sm:min-h-[34px] px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                  active
                    ? 'bg-[#232B24] text-[#EDF2EE] font-semibold'
                    : 'text-[#8A968D] hover:text-[#EDF2EE]'
                }`}
              >
                {g}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5-Song Set Progress Bar (mirrors Today's Challenge) */}
      {activeSession.setSongs.length > 0 && (
        <div className="flex items-center justify-between gap-2">
          <div className="grid grid-cols-5 gap-1.5 flex-1">
            {activeSession.rounds.map((round, idx) => {
              const isCurrent =
                !activeSession.showSummary && idx === activeSession.roundIndex;
              let style = 'bg-[#141915] border-[#242D26] text-[#727F75]';
              if (round.status === 'won') {
                style = 'bg-[#2AC769]/15 border-[#2AC769]/50 text-[#3CE07E]';
              } else if (round.status === 'lost') {
                style = 'bg-[#C92A2A]/15 border-[#C92A2A]/45 text-rose-300';
              }
              if (isCurrent) {
                style += ' ring-1 ring-[#2AC769] text-[#EDF2EE]';
              }

              const canSwitch =
                round.status !== 'playing' || idx === activeSession.roundIndex;

              return (
                <button
                  key={`${difficulty}-${activeSession.setNumber}-${round.songId}-${idx}`}
                  type="button"
                  disabled={!canSwitch}
                  onClick={() => selectRound(idx)}
                  className={`min-h-[42px] sm:min-h-[38px] px-1.5 sm:px-2 rounded-lg border text-xs font-mono tabular-nums flex items-center justify-center gap-1 transition-colors ${style} ${
                    canSwitch ? 'cursor-pointer' : 'cursor-default opacity-70'
                  }`}
                >
                  <span>#{idx + 1}</span>
                  {round.status !== 'playing' && (
                    <span className="hidden sm:inline text-[10px]">
                      · {round.score}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {setCompleted && !activeSession.showSummary && (
            <button
              type="button"
              onClick={openSummary}
              className="min-h-[42px] sm:min-h-[38px] px-3.5 rounded-lg bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Summary
            </button>
          )}
        </div>
      )}

      {activeSession.poolCycledNote && (
        <div className="text-xs text-[#94A097] bg-[#151A16] border border-[#262F28] rounded-xl px-3.5 py-2">
          You played every track in this category. Catalog reshuffled for fresh sets.
        </div>
      )}

      {activeSession.showSummary && activeSession.setSongs.length > 0 ? (
        <UnlimitedSetSummaryCard
          setNumber={activeSession.setNumber}
          difficultyLabel={diffConfig.label}
          genre={genre}
          maxScore={maxSetScore}
          songs={activeSession.setSongs}
          rounds={activeSession.rounds}
          totalScore={setTotalScore}
          streak={activeSession.sessionStreak}
          onReviewRound={selectRound}
          onNextSet={() => startNextSetForDifficulty(difficulty, genre, true)}
        />
      ) : activeSong && activeRound ? (
        <SonglessBoard
          song={activeSong}
          catalog={genrePool}
          attempts={activeRound.attempts}
          status={activeRound.status}
          scoreEarned={activeRound.score}
          mode="unlimited"
          durations={diffConfig.durationsSec}
          pointsByStep={diffConfig.pointsByStep}
          dailyRoundNumber={activeSession.roundIndex + 1}
          dailyTotalRounds={activeSession.setSongs.length}
          difficultyLabel={diffConfig.label}
          onSubmitGuess={handleSubmitGuess}
          onSkip={handleSkip}
          onGiveUp={handleGiveUp}
          onNextSong={advanceRound}
        />
      ) : (
        <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-8 text-center text-sm text-[#94A097]">
          No tracks found in this genre.
        </div>
      )}
    </main>
  );
}
