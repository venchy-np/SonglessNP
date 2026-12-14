import { AnimatePresence, motion } from 'motion/react';
import { useMemo } from 'react';
import {
  DAILY_DURATIONS_SEC,
  DAILY_POINTS_BY_STEP,
  type GameStatus,
  type GuessAttempt,
  type NepaliSong,
} from '../../types/songless.ts';
import { getUnlockedSeconds } from '../../utils/gameHelpers.ts';
import { AttemptGrid } from './AttemptGrid.tsx';
import { AudioSnippetPlayer } from './AudioSnippetPlayer.tsx';
import { GuessSearchBox } from './GuessSearchBox.tsx';
import { RoundResultCard } from './RoundResultCard.tsx';

interface SonglessBoardProps {
  song: NepaliSong;
  catalog: NepaliSong[];
  attempts: GuessAttempt[];
  status: GameStatus;
  scoreEarned: number;
  mode: 'daily' | 'unlimited';
  durations?: readonly number[];
  pointsByStep?: readonly number[];
  dailyRoundNumber?: number;
  dailyTotalRounds?: number;
  difficultyLabel?: string;
  onSubmitGuess: (rawInput: string, selectedSong?: NepaliSong | null) => void;
  onSkip: () => void;
  onGiveUp?: () => void;
  onNextSong?: () => void;
}

export function SonglessBoard({
  song,
  catalog,
  attempts,
  status,
  scoreEarned,
  mode,
  durations = DAILY_DURATIONS_SEC,
  pointsByStep = DAILY_POINTS_BY_STEP,
  dailyRoundNumber,
  dailyTotalRounds,
  difficultyLabel,
  onSubmitGuess,
  onSkip,
  onGiveUp,
  onNextSong,
}: SonglessBoardProps) {
  const isComplete = status !== 'playing';
  const unlockedSeconds = getUnlockedSeconds(attempts.length, status, durations);

  const excludedSongIds = useMemo(() => {
    const ids = new Set<string>();
    for (const a of attempts) {
      if (a.songId) ids.add(a.songId);
    }
    return ids;
  }, [attempts]);

  const nextIndex = attempts.length + 1;
  const nextRevealLabel =
    nextIndex < durations.length
      ? `${durations[nextIndex]}s (${pointsByStep[nextIndex]} pts)`
      : null;

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={song.id}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-4"
      >
        <AttemptGrid
          attempts={attempts}
          activeIndex={attempts.length}
          isComplete={isComplete}
          durations={durations}
          pointsByStep={pointsByStep}
        />

        <AudioSnippetPlayer
          songId={song.id}
          previewUrl={song.previewUrl}
          itunesTrackId={song.itunesTrackId}
          searchQuery={song.searchQuery}
          startOffsetSec={song.startOffsetSec}
          unlockedSeconds={unlockedSeconds}
          isComplete={isComplete}
          durations={durations}
        />

        {isComplete ? (
          <RoundResultCard
            song={song}
            status={status}
            attempts={attempts}
            scoreEarned={scoreEarned}
            mode={mode}
            dailyRoundNumber={dailyRoundNumber}
            dailyTotalRounds={dailyTotalRounds}
            difficultyLabel={difficultyLabel}
            onNextSong={onNextSong}
          />
        ) : (
          <GuessSearchBox
            catalog={catalog}
            excludedSongIds={excludedSongIds}
            disabled={isComplete}
            nextRevealLabel={nextRevealLabel}
            onSubmitGuess={onSubmitGuess}
            onSkip={onSkip}
            onGiveUp={onGiveUp}
          />
        )}
      </motion.div>
    </AnimatePresence>
  );
}
