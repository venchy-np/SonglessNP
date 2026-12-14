import { Search, SkipForward } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { NepaliSong } from '../../types/songless.ts';
import { filterSongsForSearch } from '../../utils/gameHelpers.ts';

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
    setQuery(`${song.title} — ${song.artist}`);
    setDropdownOpen(false);
  };

  const handleSubmit = () => {
    if (disabled) return;
    const trimmed = query.trim();
    if (!selectedSong && !trimmed) return;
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

  return (
    <div ref={containerRef} className="space-y-3">
      <div className="relative">
        <div className="relative flex items-center">
          <Search
            aria-hidden="true"
            className="w-4 h-4 text-[#727F75] absolute left-3.5 pointer-events-none"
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
              if (query.trim().length > 0) setDropdownOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Type or select a Nepali song or artist..."
            aria-label="Search Nepali song title or artist"
            aria-autocomplete="list"
            aria-expanded={dropdownOpen && suggestions.length > 0}
            className="w-full min-h-[46px] pl-10 pr-4 py-2.5 bg-[#151A16] border border-[#273029] focus:border-[#2AC769]/75 rounded-xl text-base sm:text-sm text-[#EDF2EE] placeholder:text-[#727F75] focus:outline-none transition-colors duration-150 disabled:opacity-50"
          />
        </div>

        {dropdownOpen && suggestions.length > 0 && (
          <ul
            role="listbox"
            className="absolute z-20 left-0 right-0 mt-1.5 bg-[#151A16] border border-[#2B352D] rounded-xl overflow-hidden shadow-2xl max-h-56 sm:max-h-64 overflow-y-auto"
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
                      <div className="text-xs text-[#94A097] truncate">
                        {song.artist}
                      </div>
                    </div>
                    <span className="hidden xs:inline-block sm:inline-block text-xs text-[#727F75] whitespace-nowrap shrink-0">
                      {song.genre}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="flex items-center justify-between sm:justify-start gap-2">
          {onSkip && (
            <button
              type="button"
              disabled={disabled}
              onClick={onSkip}
              className="flex-1 sm:flex-initial min-h-[44px] px-3.5 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium bg-[#151A16] hover:bg-[#1C221D] text-[#D7E0D9] border border-[#273029] flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2AC769]"
            >
              <SkipForward className="w-4 h-4 text-[#94A097] shrink-0" />
              <span>
                {skipLabel ??
                  (nextRevealLabel
                    ? `Reveal ${nextRevealLabel}`
                    : 'Skip Song (0 pts)')}
              </span>
            </button>
          )}

          {onGiveUp && nextRevealLabel && (
            <button
              type="button"
              disabled={disabled}
              onClick={onGiveUp}
              className="min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium text-[#94A097] hover:text-[#EDF2EE] bg-[#151A16]/50 sm:bg-transparent border border-[#242D26] sm:border-transparent whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              Pass
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={disabled || (!selectedSong && query.trim().length === 0)}
          onClick={handleSubmit}
          className="w-full sm:w-auto sm:ml-auto min-h-[46px] sm:min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2AC769]"
        >
          Submit Guess
        </button>
      </div>
    </div>
  );
}
