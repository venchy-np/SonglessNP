import { ArrowRight, Check, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { GameStatus, GuessAttempt, NepaliSong } from '../../types/songless.ts';
import { buildUnlimitedShareText } from '../../utils/gameHelpers.ts';
import { BrandPulseIcon } from '../icons/SonglessIcons.tsx';

import { downloadResultCardPng } from '../../utils/resultCardGenerator.ts';

interface RoundResultCardProps {
  song: NepaliSong;
  status: Exclude<GameStatus, 'playing'>;
  attempts: GuessAttempt[];
  scoreEarned: number;
  mode: 'daily' | 'unlimited';
  dailyRoundNumber?: number;
  dailyTotalRounds?: number;
  difficultyLabel?: string;
  onNextSong?: () => void;
}

export function RoundResultCard({
  song,
  status,
  attempts,
  scoreEarned,
  mode,
  dailyRoundNumber = 1,
  dailyTotalRounds = 5,
  difficultyLabel = 'Medium',
  onNextSong,
}: RoundResultCardProps) {
  const [copied, setCopied] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [song.id, song.artworkUrl]);

  const handleCopyUnlimited = async () => {
    // 1. Download aesthetic minimalist PNG card
    void downloadResultCardPng({
      type: 'unlimited',
      song,
      difficultyLabel,
      scoreEarned,
      attempts,
      status,
    });

    // 2. Also copy share text to clipboard
    const text = buildUnlimitedShareText(
      difficultyLabel,
      `${song.title} — ${song.artist}`,
      scoreEarned,
      attempts.length,
      status,
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    }
  };

  const hasSetProgress = dailyTotalRounds > 1;
  const isLastRoundInSet = hasSetProgress && dailyRoundNumber >= dailyTotalRounds;

  return (
    <div className="bg-[#151A16] border border-[#273029] rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex items-start gap-3.5 sm:gap-4">
        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden bg-[#1C221D] border border-[#29322B] shrink-0 flex items-center justify-center">
          {song.artworkUrl && !imgFailed ? (
            <img
              src={song.artworkUrl}
              alt={`${song.title} cover art`}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <BrandPulseIcon className="w-7 h-7 text-[#2AC769]" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-xs font-medium ${
                status === 'won' ? 'text-[#3CE07E]' : 'text-rose-400'
              }`}
            >
              {status === 'won'
                ? `Solved in ${attempts.length} ${attempts.length === 1 ? 'try' : 'tries'}`
                : 'Round missed'}
            </span>
            <span className="font-mono tabular-nums text-xs font-semibold text-[#EDF2EE]">
              +{scoreEarned} pts
            </span>
          </div>

          <h3 className="text-base sm:text-lg font-bold text-[#EDF2EE] truncate">
            {song.title}
          </h3>
          <p className="text-sm text-[#BAC6BD] truncate">{song.artist}</p>
          <div className="flex items-center gap-2 text-xs text-[#727F75]">
            <span>{song.genre}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{song.releaseYear}</span>
          </div>
        </div>
      </div>

      <div className="pt-3 border-t border-[#242D26] flex flex-wrap items-center justify-between gap-3">
        {mode === 'daily' ? (
          <div className="text-xs text-[#94A097]">
            Song{' '}
            <span className="font-mono tabular-nums text-[#EDF2EE]">
              {dailyRoundNumber}/{dailyTotalRounds}
            </span>{' '}
            complete
          </div>
        ) : (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleCopyUnlimited()}
              className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium bg-[#1B211C] hover:bg-[#222923] text-[#EDF2EE] border border-[#273029] flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#3CE07E]" />
                  <span>Downloaded &amp; Copied!</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5 text-[#94A097]" />
                  <span>Share (PNG)</span>
                </>
              )}
            </button>
            {hasSetProgress && (
              <span className="text-xs text-[#94A097] font-mono tabular-nums">
                {dailyRoundNumber}/{dailyTotalRounds}
              </span>
            )}
          </div>
        )}

        {onNextSong && (
          <button
            type="button"
            onClick={onNextSong}
            className="ml-auto min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer"
          >
            <span>
              {hasSetProgress
                ? isLastRoundInSet
                  ? mode === 'daily'
                    ? 'View Final Results'
                    : 'View Set Summary'
                  : `Next Song (${dailyRoundNumber + 1}/${dailyTotalRounds})`
                : 'Next Song'}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
