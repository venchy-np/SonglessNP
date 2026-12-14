import { Check, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { DailyRoundResult, NepaliSong } from '../../types/songless.ts';
import {
  buildDailyShareText,
  formatCountdown,
  getMsUntilKathmanduMidnight,
} from '../../utils/gameHelpers.ts';
import { BrandPulseIcon } from '../icons/SonglessIcons.tsx';

import { downloadResultCardPng } from '../../utils/resultCardGenerator.ts';

interface DailyFinalResultsCardProps {
  dateKey: string;
  songs: NepaliSong[];
  rounds: DailyRoundResult[];
  totalScore: number;
  streak: number;
  onReviewRound: (index: number) => void;
}

export function DailyFinalResultsCard({
  dateKey,
  songs,
  rounds,
  totalScore,
  streak,
  onReviewRound,
}: DailyFinalResultsCardProps) {
  const [copied, setCopied] = useState(false);
  const [countdownMs, setCountdownMs] = useState(() =>
    getMsUntilKathmanduMidnight(),
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdownMs(getMsUntilKathmanduMidnight());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const solvedCount = rounds.filter((r) => r.status === 'won').length;

  const handleShare = async () => {
    // 1. Download aesthetic minimalist PNG result card
    void downloadResultCardPng({
      type: 'daily',
      dateKey,
      totalScore,
      streak,
      rounds,
      songs,
    });

    // 2. Also copy text format to clipboard
    const text = buildDailyShareText(dateKey, rounds, totalScore);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    }
  };

  return (
    <div className="bg-[#151A16] border border-[#273029] rounded-xl p-4 sm:p-6 space-y-5 sm:space-y-6">
      {/* Score Summary Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#242D26] pb-4 sm:pb-5">
        <div className="space-y-1">
          <div className="text-xs font-medium text-[#3CE07E]">
            Daily Challenge Complete · {dateKey}
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#EDF2EE] font-mono tabular-nums">
            {totalScore} <span className="text-lg font-medium text-[#727F75]">/ 500</span>
          </h2>
        </div>

        <div className="flex items-center gap-5 text-right">
          <div>
            <div className="font-mono tabular-nums text-lg font-bold text-[#EDF2EE]">
              {solvedCount}/5
            </div>
            <div className="text-xs text-[#94A097]">Solved</div>
          </div>
          <div>
            <div className="font-mono tabular-nums text-lg font-bold text-[#3CE07E]">
              {streak}
            </div>
            <div className="text-xs text-[#94A097]">Streak</div>
          </div>
        </div>
      </div>

      {/* 5-Song Breakdown */}
      <div className="space-y-2">
        <div className="text-xs font-medium text-[#94A097]">
          Today&apos;s 5 Nepali Tracks (tap any track to listen)
        </div>
        <div className="divide-y divide-[#202721] border border-[#262F28] rounded-xl overflow-hidden bg-[#0A0D0B]">
          {rounds.map((round, idx) => {
            const song = songs[idx];
            if (!song) return null;
            return (
              <button
                key={song.id}
                type="button"
                onClick={() => onReviewRound(idx)}
                className="w-full min-h-[56px] px-3 sm:px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#151A16] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <span className="font-mono tabular-nums text-xs text-[#727F75] w-4 shrink-0">
                    {idx + 1}.
                  </span>
                  <div className="w-9 h-9 rounded-lg bg-[#1C221D] overflow-hidden shrink-0 flex items-center justify-center">
                    {song.artworkUrl ? (
                      <img
                        src={song.artworkUrl}
                        alt={song.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <BrandPulseIcon className="w-4 h-4 text-[#2AC769]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#EDF2EE] truncate">
                      {song.title}
                    </div>
                    <div className="text-xs text-[#94A097] truncate">
                      {song.artist}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div
                    className={`font-mono tabular-nums text-sm font-semibold ${
                      round.score > 0 ? 'text-[#3CE07E]' : 'text-[#727F75]'
                    }`}
                  >
                    +{round.score}
                  </div>
                  <div className="text-[11px] text-[#727F75]">
                    {round.status === 'won'
                      ? `${round.attempts.length} ${round.attempts.length === 1 ? 'try' : 'tries'}`
                      : 'Missed'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer Actions & Kathmandu Midnight Countdown */}
      <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="text-xs text-[#94A097]">
          Next daily set in{' '}
          <span className="font-mono tabular-nums text-[#EDF2EE]">
            {formatCountdown(countdownMs)}
          </span>{' '}
          (Nepal Time)
        </div>

        <div className="flex items-center gap-2.5 sm:ml-auto">
          <Link
            to="/unlimited"
            className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 rounded-xl text-xs font-medium bg-[#1B211C] hover:bg-[#222923] text-[#EDF2EE] border border-[#273029] flex items-center justify-center whitespace-nowrap"
          >
            Play Unlimited
          </Link>

          <button
            type="button"
            onClick={() => void handleShare()}
            className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4" />
                <span>Downloaded &amp; Copied!</span>
              </>
            ) : (
              <>
                <Share2 className="w-4 h-4" />
                <span>Share Results (PNG)</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
