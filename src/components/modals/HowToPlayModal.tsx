import { Check, Minus, Music2, X } from 'lucide-react';
import { useEffect } from 'react';
import { useSongless } from '../../context/SonglessContext.tsx';

export function HowToPlayModal() {
  const { isHowToPlayOpen, setHowToPlayOpen } = useSongless();

  useEffect(() => {
    if (!isHowToPlayOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHowToPlayOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isHowToPlayOpen, setHowToPlayOpen]);

  if (!isHowToPlayOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-play-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => setHowToPlayOpen(false)}
    >
      <div
        className="w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto bg-[#151A16] border border-[#28322A] rounded-2xl p-5 sm:p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4">
          <h2 id="how-to-play-title" className="text-lg font-bold text-[#EDF2EE]">
            How to Play SonglessNP
          </h2>
          <button
            type="button"
            aria-label="Close How to Play"
            onClick={() => setHowToPlayOpen(false)}
            className="min-h-[44px] min-w-[44px] rounded-xl text-[#94A097] hover:text-[#EDF2EE] hover:bg-[#1C221D] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ol className="space-y-3 text-sm text-[#C8D3CA] leading-relaxed">
          <li className="flex gap-3">
            <span className="font-mono text-xs text-[#3CE07E] pt-0.5 shrink-0">01.</span>
            <span>
              <strong className="text-[#EDF2EE] font-semibold">Today&apos;s Challenge</strong> runs in{' '}
              <strong className="text-[#3CE07E] font-semibold">Hard Mode</strong> with{' '}
              <strong className="text-[#EDF2EE] font-semibold">5 Nepali songs</strong>, starting with an ultra-short{' '}
              <strong className="text-[#EDF2EE] font-semibold">0.5-second</strong> snippet for up to{' '}
              <strong className="text-[#EDF2EE] font-semibold">100 pts</strong> per song (500 daily max).
            </span>
          </li>
          <li className="flex gap-3">
            <span className="font-mono text-xs text-[#3CE07E] pt-0.5 shrink-0">02.</span>
            <span>
              Revealing more audio (<span className="font-mono text-xs text-[#EDF2EE]">0.5s → 1s → 2s → 4s → 8s</span>) makes guessing easier but reduces points by 20 per step.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="font-mono text-xs text-[#3CE07E] pt-0.5 shrink-0">03.</span>
            <span>
              Smart matching understands capitalization, punctuation, and Romanized Nepali variations—or pick directly from autocomplete.
            </span>
          </li>
          <li className="flex gap-3">
            <span className="font-mono text-xs text-[#3CE07E] pt-0.5 shrink-0">04.</span>
            <span>
              Daily songs reset at midnight Nepal Time (Asia/Kathmandu). Play Unlimited 5-round sets (Easy, Medium, Hard) or Party Mode anytime.
            </span>
          </li>
        </ol>

        <div className="pt-3 border-t border-[#242D26] space-y-2.5 text-xs">
          <div className="text-[#94A097] font-medium">Attempt indicators</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="px-3 py-2 rounded-xl bg-[#2AC769]/12 border border-[#2AC769]/40 text-[#3CE07E] flex items-center gap-2">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>Exact track match</span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-300 flex items-center gap-2">
              <Music2 className="w-3.5 h-3.5 shrink-0" />
              <span>Right artist</span>
            </div>
            <div className="px-3 py-2 rounded-xl bg-[#1C221D] border border-[#273029] text-[#94A097] flex items-center gap-2">
              <Minus className="w-3.5 h-3.5 shrink-0" />
              <span>Skipped step</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setHowToPlayOpen(false)}
          className="w-full min-h-[46px] rounded-xl bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] text-sm font-semibold transition-colors cursor-pointer"
        >
          Start Listening
        </button>
      </div>
    </div>
  );
}
