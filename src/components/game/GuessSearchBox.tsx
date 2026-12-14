import { Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { NepaliSong } from '../../types/songless.ts';
import { filterSongsForSearch } from '../../utils/gameHelpers.ts';
import { emitGameplayActive } from '../layout/TopBar.tsx';

interface GuessSearchBoxProps {
  catalog: NepaliSong[];
  excludedSongIds: Set<string>;
  disabled: boolean;
  nextRevealLabel: string | null;
  onSubmitGuess: (rawInput: string, selectedSong?: NepaliSong | null) => void;
  onSkip?: () => void;
  onGiveUp?: () => void;
  skipLabel?: string;
}

export function GuessSearchBox({
  catalog,
  excludedSongIds,
  disabled,
  nextRevealLabel,
  onSubmitGuess,
  onSkip,
  onGiveUp,
  skipLabel,
}: GuessSearchBoxProps) {
  const [query, setQuery] = useState('');
  const [selectedSong, setSelectedSong] = useState<NepaliSong | null>(null);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const suggestions = useMemo(
    () => filterSongsForSearch(catalog, query, excludedSongIds),
    [catalog, query, excludedSongIds],
  );

  useEffect(() => {
    setHighlightedIndex(0);
  }, [suggestions.length]);

  useEffect(() => {
    const onClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const chooseSong = (song: NepaliSong) => {
    setSelectedSong(song);
    setQuery(`${song.title} - ${song.artist}`);
    setDropdownOpen(false);
  };

  const handleSubmit = () => {
    if (disabled) return;
    const trimmed = query.trim();
    if (!selectedSong && !trimmed) return;
    emitGameplayActive();
    onSubmitGuess(trimmed, selectedSong);
    setQuery('');
    setSelectedSong(null);
    setDropdownOpen(false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setDropdownOpen(true);
        setHighlightedIndex((prev) => (prev + 1) % suggestions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setDropdownOpen(true);
        setHighlightedIndex(
          (prev) => (prev - 1 + suggestions.length) % suggestions.length,
        );
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (dropdownOpen && suggestions[highlightedIndex] && !selectedSong) {
        chooseSong(suggestions[highlightedIndex]);
      } else {
        handleSubmit();
      }
    } else if (e.key === 'Escape') {
      setDropdownOpen(false);
    }
  };

  const hasInput = Boolean(selectedSong) || query.trim().length > 0;

  return (
    <div ref={containerRef} className="space-y-2.5">
      <div className="relative">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 flex items-center min-w-0">
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-[#7D8A80] absolute left-3.5 pointer-events-none"
            />
            <input
              type="text"
              value={query}
              disabled={disabled}
              onChange={(e) => {
                setQuery(e.target.value);
                setSelectedSong(null);
                setDropdownOpen(true);
              }}
              onFocus={() => {
                emitGameplayActive();
                if (query.trim().length > 0) setDropdownOpen(true);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Search a song"
              aria-label="Search Nepali song title or artist"
              aria-autocomplete="list"
              aria-expanded={dropdownOpen && suggestions.length > 0}
              className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 bg-[#161C17] border border-[#28312A] focus:border-[#2AC769] rounded-lg text-base sm:text-sm text-[#EDF2EE] placeholder:text-[#7D8A80] focus:outline-none transition-colors duration-150 disabled:opacity-50"
            />
          </div>

          {hasInput ? (
            <button
              type="button"
              disabled={disabled}
              onClick={handleSubmit}
              className="min-h-[46px] px-5 py-2.5 rounded-lg text-sm font-semibold bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2AC769]"
            >
              Submit
            </button>
          ) : (
            onSkip && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  emitGameplayActive();
                  onSkip();
                }}
                className="min-h-[46px] px-5 py-2.5 rounded-lg text-sm font-semibold bg-[#EDF2EE] hover:bg-white text-[#0A0D0B] whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2AC769]"
              >
                {skipLabel ?? 'Skip'}
              </button>
            )
          )}
        </div>

        {dropdownOpen && suggestions.length > 0 && (
          <ul
            role="listbox"
            className="absolute z-30 left-0 right-0 mt-1.5 bg-[#151A16] border border-[#2B352D] rounded-lg overflow-hidden shadow-2xl max-h-56 sm:max-h-64 overflow-y-auto divide-y divide-[#202721]"
          >
            {suggestions.map((song, idx) => {
              const active = idx === highlightedIndex;
              return (
                <li key={song.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => chooseSong(song)}
                    className={`w-full min-h-[46px] px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors duration-100 cursor-pointer ${
                      active
                        ? 'bg-[#2AC769]/15 text-[#EDF2EE]'
                        : 'text-[#D7E0D9] hover:bg-[#1C221D]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">
                        {song.title}
                      </div>
                      <div className="text-xs text-[#8A968D] truncate">
                        {song.artist}
                      </div>
                    </div>
                    <span className="hidden sm:inline-block text-xs text-[#727F75] whitespace-nowrap shrink-0">
                      {song.genre}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Quiet secondary strip: Skip hint / Pass */}
      <div className="flex items-center justify-between text-xs text-[#7D8A80] px-0.5">
        <span>
          {nextRevealLabel
            ? `Next clip: ${nextRevealLabel}`
            : 'Final attempt'}
        </span>

        <div className="flex items-center gap-3">
          {hasInput && onSkip && (
            <button
              type="button"
              disabled={disabled}
              onClick={onSkip}
              className="text-[#94A097] hover:text-[#EDF2EE] transition-colors whitespace-nowrap cursor-pointer"
            >
              {skipLabel ?? 'Skip'}
            </button>
          )}
          {onGiveUp && nextRevealLabel && (
            <button
              type="button"
              disabled={disabled}
              onClick={onGiveUp}
              className="text-[#7D8A80] hover:text-[#EDF2EE] transition-colors whitespace-nowrap cursor-pointer"
            >
              Pass
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
