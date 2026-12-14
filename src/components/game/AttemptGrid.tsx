import { Check, Minus, Music2, X } from 'lucide-react';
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

        let rowStyle = 'bg-[#151A16] border-[#232B24] text-[#727F75]';
        let statusNode = (
          <span className="font-mono text-xs tabular-nums text-[#727F75]">
            {snippetSec}s · {stepPoints} pts
          </span>
        );
        let labelNode = <span className="text-sm text-[#566358]">—</span>;

        if (isCurrent) {
          rowStyle = 'bg-[#1A211B] border-[#2AC769]/45 text-[#EDF2EE]';
          labelNode = (
            <span className="text-sm text-[#EDF2EE] font-medium">
              Listening to {snippetSec}s preview
            </span>
          );
          statusNode = (
            <span className="font-mono text-xs tabular-nums text-[#3CE07E]">
              +{stepPoints} pts
            </span>
          );
        }

        if (attempt) {
          const displayLabel = attempt.title
            ? `${attempt.title} — ${attempt.artist}`
            : attempt.rawInput || 'Guess';

          if (attempt.type === 'skip') {
            rowStyle = 'bg-[#151A16] border-[#262F28] text-[#94A097]';
            labelNode = <span className="text-sm text-[#94A097]">Skipped</span>;
            statusNode = (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#94A097]">
                <Minus className="w-3.5 h-3.5" />
                <span>Skip</span>
              </span>
            );
          } else if (attempt.match === 'exact') {
            rowStyle = 'bg-[#2AC769]/12 border-[#2AC769]/50 text-[#DCFCE7]';
            labelNode = (
              <span className="text-sm font-medium text-[#EDF2EE] truncate">
                {displayLabel}
              </span>
            );
            statusNode = (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#3CE07E] shrink-0 font-mono tabular-nums">
                <Check className="w-3.5 h-3.5" />
                <span>+{stepPoints} pts</span>
              </span>
            );
          } else if (attempt.match === 'artist') {
            rowStyle = 'bg-amber-500/10 border-amber-500/40 text-amber-100';
            labelNode = (
              <span className="text-sm text-[#EDF2EE] truncate">
                {displayLabel}
              </span>
            );
            statusNode = (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 shrink-0">
                <Music2 className="w-3.5 h-3.5" />
                <span>Artist</span>
              </span>
            );
          } else {
            rowStyle = 'bg-rose-500/10 border-rose-500/35 text-rose-100';
            labelNode = (
              <span className="text-sm text-[#D7E0D9] truncate">
                {displayLabel}
              </span>
            );
            statusNode = (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-400 shrink-0">
                <X className="w-3.5 h-3.5" />
                <span>Miss</span>
              </span>
            );
          }
        }

        return (
          <div
            key={idx}
            className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 transition-colors duration-150 ${rowStyle}`}
          >
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <span className="font-mono text-xs tabular-nums text-[#727F75] w-4 shrink-0">
                {idx + 1}.
              </span>
              <div className="min-w-0 truncate">{labelNode}</div>
            </div>
            <div className="shrink-0">{statusNode}</div>
          </div>
        );
      })}
    </div>
  );
}
