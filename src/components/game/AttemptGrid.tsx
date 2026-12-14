import { Check, Music2, X } from 'lucide-react';
import {
  DAILY_DURATIONS_SEC,
  DAILY_POINTS_BY_STEP,
  MAX_ATTEMPTS,
  type GuessAttempt,
} from '../../types/songless.ts';

interface AttemptGridProps {
  attempts: GuessAttempt[];
  activeIndex: number;
  isComplete: boolean;
  durations?: readonly number[];
  pointsByStep?: readonly number[];
}

export function AttemptGrid({
  attempts,
  activeIndex,
  isComplete,
  durations = DAILY_DURATIONS_SEC,
  pointsByStep = DAILY_POINTS_BY_STEP,
}: AttemptGridProps) {
  return (
    <div className="space-y-2" aria-label="Guess attempts">
      {Array.from({ length: MAX_ATTEMPTS }).map((_, idx) => {
        const attempt = attempts[idx];
        const isCurrent = !isComplete && idx === activeIndex;
        const snippetSec = durations[idx];
        const stepPoints = pointsByStep[idx];

        let rowStyle = 'bg-[#131814] border-[#232B24] text-[#727F75]';
        let content: React.ReactNode = null;

        if (isCurrent) {
          rowStyle = 'bg-[#171E18] border-[#2AC769]/55 text-[#EDF2EE]';
          content = (
            <div className="flex items-center justify-between w-full text-xs sm:text-sm">
              <span className="font-medium text-[#C8D3CA]">
                Clip {idx + 1}
              </span>
              <span className="font-mono tabular-nums text-xs text-[#3CE07E]">
                {snippetSec}s · {stepPoints} pts
              </span>
            </div>
          );
        }

        if (attempt) {
          const displayLabel = attempt.title
            ? `${attempt.title} - ${attempt.artist}`
            : attempt.rawInput || 'Guess';

          if (attempt.type === 'skip') {
            rowStyle = 'bg-[#262E28] border-[#313B33] text-[#EDF2EE]';
            content = (
              <span className="text-sm font-medium tracking-tight text-[#D7E0D9] truncate">
                Skipped
              </span>
            );
          } else if (attempt.match === 'exact') {
            rowStyle = 'bg-[#2AC769] border-[#3CE07E] text-[#07110A]';
            content = (
              <div className="flex items-center justify-center gap-1.5 min-w-0">
                <Check className="w-4 h-4 shrink-0 stroke-[2.5]" />
                <span className="text-sm font-semibold tracking-tight truncate">
                  {displayLabel}
                </span>
              </div>
            );
          } else if (attempt.match === 'artist') {
            rowStyle = 'bg-[#C97A14] border-[#E08E22] text-white';
            content = (
              <div className="flex items-center justify-center gap-1.5 min-w-0">
                <Music2 className="w-3.5 h-3.5 shrink-0" />
                <span className="text-sm font-semibold tracking-tight truncate">
                  {displayLabel}
                </span>
              </div>
            );
          } else {
            rowStyle = 'bg-[#C92A2A] border-[#E03131] text-white';
            content = (
              <div className="flex items-center justify-center gap-1.5 min-w-0">
                <X className="w-4 h-4 shrink-0 stroke-[2.25]" />
                <span className="text-sm font-semibold tracking-tight truncate">
                  {displayLabel}
                </span>
              </div>
            );
          }
        }

        return (
          <div
            key={idx}
            className={`min-h-[44px] h-[44px] px-4 rounded-lg border flex items-center justify-center transition-colors duration-150 ${rowStyle}`}
          >
            {content}
          </div>
        );
      })}
    </div>
  );
}
