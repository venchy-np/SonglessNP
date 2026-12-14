import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function UnlimitedPage() {
  const { catalog, stats, setHowToPlayOpen, recordUnlimitedRound } = useSongless();
  const playedIdsRef = useRef<Set<string>>(new Set());

  const [genre, setGenre] = useState<GenreCategory>('All');
  const [difficulty, setDifficulty] = useState<UnlimitedDifficulty>('medium');
  const [setNumber, setSetNumber] = useState(1);
  const [setSongs, setSetSongs] = useState<NepaliSong[]>([]);
  const [rounds, setRounds] = useState<DailyRoundResult[]>([]);
  const [roundIndex, setRoundIndex] = useState(0);
  const [showSummary, setShowSummary] = useState(false);

  const [sessionStreak, setSessionStreak] = useState(0);
  const [poolCycledNote, setPoolCycledNote] = useState(false);

  const diffConfig = DIFFICULTY_CONFIGS[difficulty];
  const setSize = Math.max(1, setSongs.length || UNLIMITED_SET_SONG_COUNT);
  const maxSetScore = (diffConfig.pointsByStep[0] ?? 150) * setSize;

  const genrePool = useMemo(() => {
    return genre === 'All'
      ? catalog
      : catalog.filter((s) => s.genre === genre);
  }, [catalog, genre]);

  const pickSongSet = useCallback(
    (pool: NepaliSong[], excludeIds: Set<string>): NepaliSong[] => {
      if (pool.length === 0) return [];
      const targetCount = Math.min(UNLIMITED_SET_SONG_COUNT, pool.length);

      let unplayed = shuffleArray(
        pool.filter((s) => !playedIdsRef.current.has(s.id) && !excludeIds.has(s.id)),
      );

      if (unplayed.length >= targetCount) {
        const chosen = unplayed.slice(0, targetCount);
        for (const s of chosen) playedIdsRef.current.add(s.id);
        setPoolCycledNote(false);
        return chosen;
      }

      const chosen = [...unplayed];
      for (const s of chosen) playedIdsRef.current.add(s.id);

      // Reset played history for this category pool and top up remaining slots
      for (const s of pool) {
        playedIdsRef.current.delete(s.id);
      }
      for (const s of chosen) {
        playedIdsRef.current.add(s.id);
      }
      if (pool.length > targetCount) {
        setPoolCycledNote(true);
      } else {
        setPoolCycledNote(false);
      }

      const chosenIds = new Set(chosen.map((s) => s.id));
      const refill = shuffleArray(
        pool.filter((s) => !chosenIds.has(s.id) && !excludeIds.has(s.id)),
      );
      for (const s of refill) {
        if (chosen.length >= targetCount) break;
        chosen.push(s);
        chosenIds.add(s.id);
        playedIdsRef.current.add(s.id);
      }

      // Edge fallback if pool is ultra-tiny and excludeIds prevented filling
      if (chosen.length < targetCount) {
        for (const s of shuffleArray(pool)) {
          if (chosen.length >= targetCount) break;
          if (!chosenIds.has(s.id)) {
            chosen.push(s);
            chosenIds.add(s.id);
            playedIdsRef.current.add(s.id);
          }
        }
      }

      return chosen;
    },
    [],
  );

  const startNextSet = useCallback(
    (pool: NepaliSong[], incrementSetCount: boolean) => {
      const prevIds = new Set(setSongs.map((s) => s.id));
      const nextSongs = pickSongSet(pool, prevIds);
      setSetSongs(nextSongs);
      setRounds(
        nextSongs.map((s) => ({
          songId: s.id,
          attempts: [],
          status: 'playing',
          score: 0,
        })),
      );
      setRoundIndex(0);
      setShowSummary(false);
      if (incrementSetCount) {
        setSetNumber((n) => n + 1);
      }
    },
    [pickSongSet, setSongs],
  );

  // Initialize first 5-song set once catalog is ready
  useEffect(() => {
    if (setSongs.length === 0 && genrePool.length > 0) {
      startNextSet(genrePool, false);
    }
  }, [genrePool, setSongs.length, startNextSet]);

  // Prewarm active & next song in the 5-round set for instant playback
  useEffect(() => {
    if (setSongs.length === 0) return;
    const maxSnippet = diffConfig.durationsSec[diffConfig.durationsSec.length - 1] ?? 15;
    const active = setSongs[roundIndex];
    const next = setSongs[roundIndex + 1];
    if (active) prewarmSongAudio(active, maxSnippet);
    if (next) prewarmSongAudio(next, maxSnippet);
  }, [setSongs, roundIndex, diffConfig]);

  const handleGenreChange = (nextGenre: GenreCategory) => {
    if (nextGenre === genre) return;
    setGenre(nextGenre);
    const nextPool =
      nextGenre === 'All'
        ? catalog
        : catalog.filter((s) => s.genre === nextGenre);
    const prevIds = new Set(setSongs.map((s) => s.id));
    const nextSongs = pickSongSet(nextPool, prevIds);
    setSetSongs(nextSongs);
    setRounds(
      nextSongs.map((s) => ({
        songId: s.id,
        attempts: [],
        status: 'playing',
        score: 0,
      })),
    );
    setRoundIndex(0);
    setShowSummary(false);
  };

  const handleDifficultyChange = (nextDiff: UnlimitedDifficulty) => {
    if (nextDiff === difficulty) return;
    setDifficulty(nextDiff);
    const untouchedSet = rounds.every(
      (r) => r.status === 'playing' && r.attempts.length === 0,
    );
    if (untouchedSet) {
      return;
    }
    startNextSet(genrePool, true);
  };

  const activeSong = setSongs[roundIndex] ?? null;
  const activeRound = rounds[roundIndex] ?? null;
  const setTotalScore = useMemo(
    () => rounds.reduce((sum, r) => sum + r.score, 0),
    [rounds],
  );
  const setCompleted =
    rounds.length > 0 && rounds.every((r) => r.status !== 'playing');

  const commitRoundUpdate = (
    nextAttempts: GuessAttempt[],
    nextStatus: GameStatus,
    earned: number,
  ) => {
    const nextRounds = rounds.map((r, i) =>
      i === roundIndex
        ? { ...r, attempts: nextAttempts, status: nextStatus, score: earned }
        : r,
    );
    setRounds(nextRounds);

    if (nextStatus !== 'playing') {
      const won = nextStatus === 'won';
      const nextStreak = won ? sessionStreak + 1 : 0;
      const nextSetScore = nextRounds.reduce((sum, r) => sum + r.score, 0);
      setSessionStreak(nextStreak);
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
    if (roundIndex < setSongs.length - 1) {
      setRoundIndex(roundIndex + 1);
      setShowSummary(false);
    } else {
      setShowSummary(true);
    }
  };

  const selectRound = (idx: number) => {
    if (idx < 0 || idx >= setSongs.length) return;
    setShowSummary(false);
    setRoundIndex(idx);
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
            <span className="font-mono tabular-nums">Set #{setNumber}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[#3CE07E]">
              {setTotalScore}/{maxSetScore} pts
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Streak {sessionStreak}</span>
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
          <span className="text-xs text-[#8A968D]">{diffConfig.description}</span>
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
      {setSongs.length > 0 && (
        <div className="flex items-center justify-between gap-2">
          <div className="grid grid-cols-5 gap-1.5 flex-1">
            {rounds.map((round, idx) => {
              const isCurrent = !showSummary && idx === roundIndex;
              let style = 'bg-[#141915] border-[#242D26] text-[#727F75]';
              if (round.status === 'won') {
                style = 'bg-[#2AC769]/15 border-[#2AC769]/50 text-[#3CE07E]';
              } else if (round.status === 'lost') {
                style = 'bg-[#C92A2A]/15 border-[#C92A2A]/45 text-rose-300';
              }
              if (isCurrent) {
                style += ' ring-1 ring-[#2AC769] text-[#EDF2EE]';
              }

              const canSwitch = round.status !== 'playing' || idx === roundIndex;

              return (
                <button
                  key={`${setNumber}-${round.songId}-${idx}`}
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

          {setCompleted && !showSummary && (
            <button
              type="button"
              onClick={() => setShowSummary(true)}
              className="min-h-[42px] sm:min-h-[38px] px-3.5 rounded-lg bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Summary
            </button>
          )}
        </div>
      )}

      {poolCycledNote && (
        <div className="text-xs text-[#94A097] bg-[#151A16] border border-[#262F28] rounded-xl px-3.5 py-2">
          You played every track in this category. Catalog reshuffled for fresh sets.
        </div>
      )}

      {showSummary && setSongs.length > 0 ? (
        <UnlimitedSetSummaryCard
          setNumber={setNumber}
          difficultyLabel={diffConfig.label}
          genre={genre}
          maxScore={maxSetScore}
          songs={setSongs}
          rounds={rounds}
          totalScore={setTotalScore}
          streak={sessionStreak}
          onReviewRound={selectRound}
          onNextSet={() => startNextSet(genrePool, true)}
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
          dailyRoundNumber={roundIndex + 1}
          dailyTotalRounds={setSongs.length}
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
