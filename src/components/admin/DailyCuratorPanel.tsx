import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  Copy,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  BrandPulseIcon,
  PauseGlyph,
  PlayGlyph,
} from '../icons/SonglessIcons.tsx';
import type {
  DailySchedule,
  GenreCategory,
  NepaliSong,
  UnlimitedDifficulty,
} from '../../types/songless.ts';
import { DAILY_SONG_COUNT, DIFFICULTY_CONFIGS } from '../../types/songless.ts';
import { getDailySongSet } from '../../utils/gameHelpers.ts';
import {
  formatShortDateChip,
  getOffsetKathmanduDate,
  pickBalancedFiveSongs,
  SONG_DIFFICULTIES,
  SONG_GENRES,
} from './adminHelpers.ts';

interface AuditionTarget {
  id: string;
  previewUrl?: string | null;
  searchQuery?: string;
  title?: string;
  artist?: string;
  artworkUrl?: string | null;
}

interface DailyCuratorPanelProps {
  dailyDateKey: string;
  scheduleDate: string;
  setScheduleDate: (d: string) => void;
  scheduleSongIds: string[];
  setScheduleSongIds: React.Dispatch<React.SetStateAction<string[]>>;
  scheduleNote: string;
  setScheduleNote: (note: string) => void;
  savedSchedules: DailySchedule[];
  allCatalogSongs: NepaliSong[];
  catalog: NepaliSong[];
  savingSchedule: boolean;
  onSaveDailySchedule: () => void;
  onResetDailySchedule: (targetDate?: string) => void;
  playingPreviewKey: string | null;
  onToggleAudition: (key: string, song: AuditionTarget, startSec?: number) => void;
}

export function DailyCuratorPanel({
  dailyDateKey,
  scheduleDate,
  setScheduleDate,
  scheduleSongIds,
  setScheduleSongIds,
  scheduleNote,
  setScheduleNote,
  savedSchedules,
  allCatalogSongs,
  catalog,
  savingSchedule,
  onSaveDailySchedule,
  onResetDailySchedule,
  playingPreviewKey,
  onToggleAudition,
}: DailyCuratorPanelProps) {
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerGenre, setPickerGenre] = useState<GenreCategory>('All');
  const [pickerTier, setPickerTier] = useState<'all' | UnlimitedDifficulty>('all');

  const songById = useMemo(
    () => new Map(allCatalogSongs.map((s) => [s.id, s])),
    [allCatalogSongs],
  );

  const savedByDate = useMemo(
    () => new Map(savedSchedules.map((s) => [s.dateKey, s])),
    [savedSchedules],
  );

  const upcomingDates = useMemo(() => {
    const base = dailyDateKey || scheduleDate;
    if (!base) return [];
    return Array.from({ length: 7 }, (_, i) => {
      const dateKey = getOffsetKathmanduDate(base, i);
      const { weekday, monthDay } = formatShortDateChip(dateKey);
      return {
        dateKey,
        label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : weekday,
        monthDay,
        hasOverride: savedByDate.has(dateKey),
      };
    });
  }, [dailyDateKey, scheduleDate, savedByDate]);

  const autoRotationSongs = useMemo(() => {
    if (!scheduleDate) return [];
    return getDailySongSet(scheduleDate, catalog);
  }, [catalog, scheduleDate]);

  const pickerPool = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    const selectedSet = new Set(scheduleSongIds);
    return catalog.filter((song) => {
      if (selectedSet.has(song.id)) return false;
      if (pickerGenre !== 'All' && song.genre !== pickerGenre) return false;
      if (pickerTier !== 'all' && song.difficulty !== pickerTier) return false;
      if (!q) return true;
      return (
        song.title.toLowerCase().includes(q) ||
        song.artist.toLowerCase().includes(q) ||
        song.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [catalog, pickerGenre, pickerQuery, pickerTier, scheduleSongIds]);

  const handleFillBalancedFive = () => {
    setScheduleSongIds(pickBalancedFiveSongs(catalog).map((s) => s.id));
  };

  const handleFillRandomFive = () => {
    const pool = [...catalog];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    setScheduleSongIds(pool.slice(0, DAILY_SONG_COUNT).map((s) => s.id));
  };

  const handleLoadAutoRotation = () => {
    setScheduleSongIds(autoRotationSongs.map((s) => s.id));
  };

  const handleCopyFromSaved = (sourceDateKey: string) => {
    const source = savedByDate.get(sourceDateKey);
    if (!source) return;
    setScheduleSongIds([...source.songIds]);
    if (source.note && !scheduleNote) {
      setScheduleNote(source.note);
    }
  };

  const moveSlot = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= scheduleSongIds.length) return;
    const next = [...scheduleSongIds];
    [next[index], next[target]] = [next[target], next[index]];
    setScheduleSongIds(next);
  };

  const isCustomOverrideSaved = savedByDate.has(scheduleDate);

  return (
    <div className="space-y-5">
      {/* 7-Day Schedule Quick Strip */}
      {upcomingDates.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {upcomingDates.map((d) => {
            const active = d.dateKey === scheduleDate;
            return (
              <button
                key={d.dateKey}
                type="button"
                onClick={() => setScheduleDate(d.dateKey)}
                className={`text-left px-3 py-2.5 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1C241E] border-[#2AC769] text-[#EDF2EE]'
                    : 'bg-[#151A16] border-[#262F28] text-[#94A097] hover:bg-[#1B211C] hover:text-[#EDF2EE]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold truncate">
                    {d.label}
                  </span>
                  <span
                    className={`font-mono text-[10px] ${
                      d.hasOverride ? 'text-[#3CE07E]' : 'text-[#667369]'
                    }`}
                  >
                    {d.hasOverride ? 'Custom' : 'Auto'}
                  </span>
                </div>
                <div className="font-mono text-xs tabular-nums text-[#EDF2EE] mt-0.5">
                  {d.monthDay}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Controls & Action Header */}
      <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-2.5">
            <label className="space-y-1.5 text-xs text-[#94A097]">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#2AC769]" />
                <span>Jump to Date (NPT)</span>
              </span>
              <input
                type="date"
                value={scheduleDate}
                onChange={(e) => setScheduleDate(e.target.value)}
                className="min-h-[42px] px-3 bg-[#0A0D0B] border border-[#273029] rounded-xl font-mono text-sm text-[#EDF2EE] focus:outline-none focus:border-[#2AC769]/75"
              />
            </label>

            {savedSchedules.length > 0 && (
              <label className="space-y-1.5 text-xs text-[#94A097]">
                <span className="flex items-center gap-1.5">
                  <Copy className="w-3.5 h-3.5 text-[#7C897F]" />
                  <span>Copy From</span>
                </span>
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) handleCopyFromSaved(e.target.value);
                  }}
                  className="min-h-[42px] px-3 bg-[#0A0D0B] border border-[#273029] rounded-xl text-xs text-[#EDF2EE] focus:outline-none focus:border-[#2AC769]/75"
                >
                  <option value="">Select saved date...</option>
                  {savedSchedules
                    .filter((s) => s.dateKey !== scheduleDate)
                    .map((s) => (
                      <option key={s.dateKey} value={s.dateKey}>
                        {s.dateKey}
                        {s.note ? ` · ${s.note.slice(0, 24)}` : ''}
                      </option>
                    ))}
                </select>
              </label>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleFillBalancedFive}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#1B211C] hover:bg-[#222923] border border-[#273029] text-xs font-medium text-[#EDF2EE] flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#2AC769]" />
              <span>Balanced 5</span>
            </button>
            <button
              type="button"
              onClick={handleFillRandomFive}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#1B211C] hover:bg-[#222923] border border-[#273029] text-xs font-medium text-[#EDF2EE] flex items-center gap-1.5 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5 text-[#94A097]" />
              <span>Random 5</span>
            </button>
            <button
              type="button"
              disabled={savingSchedule || scheduleSongIds.length !== DAILY_SONG_COUNT}
              onClick={onSaveDailySchedule}
              className="min-h-[42px] px-4 rounded-xl bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{savingSchedule ? 'Publishing...' : 'Publish Lineup'}</span>
            </button>
          </div>
        </div>

        <input
          type="text"
          maxLength={200}
          value={scheduleNote}
          onChange={(e) => setScheduleNote(e.target.value)}
          placeholder="Optional theme note for this day (e.g. Classic Pokhara Rock Special)..."
          className="w-full min-h-[42px] px-3.5 bg-[#0A0D0B] border border-[#273029] rounded-xl text-base sm:text-sm text-[#EDF2EE] placeholder:text-[#667369] focus:outline-none focus:border-[#2AC769]/75"
        />
      </div>

      {/* Queue + Picker */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* 5 Assigned Slots (or Auto Rotation Preview) */}
        <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#EDF2EE]">
                Lineup Queue ({scheduleSongIds.length}/5)
              </h2>
              <p className="text-[11px] text-[#7C897F] font-mono tabular-nums">
                {scheduleDate} · {isCustomOverrideSaved ? 'Custom override active' : 'Using automatic rotation'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {scheduleSongIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setScheduleSongIds([])}
                  className="text-xs text-[#94A097] hover:text-[#EDF2EE] cursor-pointer"
                >
                  Clear
                </button>
              )}
              {isCustomOverrideSaved && (
                <button
                  type="button"
                  disabled={savingSchedule}
                  onClick={() => onResetDailySchedule(scheduleDate)}
                  className="text-xs text-rose-300 hover:underline cursor-pointer"
                >
                  Revert to Auto
                </button>
              )}
            </div>
          </div>

          {scheduleSongIds.length === 0 ? (
            <div className="space-y-3">
              <div className="bg-[#0A0D0B] border border-[#232B25] rounded-xl p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#C8D3CA]">
                    Automatic Rotation Preview for {scheduleDate}
                  </span>
                  <button
                    type="button"
                    onClick={handleLoadAutoRotation}
                    className="min-h-[32px] px-3 rounded-lg bg-[#1C221D] hover:bg-[#2AC769] hover:text-[#07110A] text-xs font-medium text-[#3CE07E] cursor-pointer transition-colors"
                  >
                    Customize These 5
                  </button>
                </div>
                <div className="divide-y divide-[#1A201B]">
                  {autoRotationSongs.map((song, idx) => {
                    const previewKey = `auto-${song.id}`;
                    const isPlaying = playingPreviewKey === previewKey;
                    return (
                      <div
                        key={song.id}
                        className="py-2 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono text-xs tabular-nums text-[#7C897F] w-5">
                            #{idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-[#EDF2EE] truncate">
                              {song.title}
                            </div>
                            <div className="text-[11px] text-[#7C897F] truncate">
                              {song.artist} · {DIFFICULTY_CONFIGS[song.difficulty || 'medium'].label}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label={isPlaying ? 'Pause' : `Preview ${song.title}`}
                          onClick={() =>
                            onToggleAudition(previewKey, song, song.startOffsetSec ?? 0)
                          }
                          className="min-h-[32px] min-w-[32px] rounded-full bg-[#151A16] hover:bg-[#1C221D] text-[#3CE07E] flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          {isPlaying ? (
                            <PauseGlyph className="w-3.5 h-3.5" />
                          ) : (
                            <PlayGlyph className="w-3.5 h-3.5 ml-0.5" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
              <p className="text-[11px] text-[#7C897F] text-center">
                Pick 5 tracks from the right, click Balanced 5, or click Customize These 5 above.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#202721]">
              {scheduleSongIds.map((id, idx) => {
                const song = songById.get(id);
                const previewKey = `queue-${id}`;
                const isPlaying = playingPreviewKey === previewKey;
                return (
                  <div
                    key={id}
                    className="py-2.5 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-xs tabular-nums text-[#3CE07E] w-5 shrink-0">
                        #{idx + 1}
                      </span>
                      <div className="w-9 h-9 rounded-md bg-[#0A0D0B] overflow-hidden shrink-0 flex items-center justify-center">
                        {song?.artworkUrl ? (
                          <img
                            src={song.artworkUrl}
                            alt={song.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <BrandPulseIcon className="w-3.5 h-3.5 text-[#2AC769]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#EDF2EE] truncate">
                          {song?.title || id}
                        </div>
                        <div className="text-xs text-[#94A097] truncate">
                          {song
                            ? `${song.artist} · ${song.genre} · ${DIFFICULTY_CONFIGS[song.difficulty || 'medium'].label}`
                            : 'Missing or hidden track'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {song && (
                        <button
                          type="button"
                          aria-label={isPlaying ? 'Pause' : `Preview ${song.title}`}
                          onClick={() =>
                            onToggleAudition(previewKey, song, song.startOffsetSec ?? 0)
                          }
                          className="min-h-[34px] min-w-[34px] rounded-lg bg-[#1C221D] text-[#3CE07E] flex items-center justify-center cursor-pointer"
                        >
                          {isPlaying ? (
                            <PauseGlyph className="w-3.5 h-3.5" />
                          ) : (
                            <PlayGlyph className="w-3.5 h-3.5 ml-0.5" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={idx === 0}
                        aria-label="Move up"
                        onClick={() => moveSlot(idx, -1)}
                        className="min-h-[34px] min-w-[34px] rounded-lg bg-[#1C221D] text-[#C8D3CA] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === scheduleSongIds.length - 1}
                        aria-label="Move down"
                        onClick={() => moveSlot(idx, 1)}
                        className="min-h-[34px] min-w-[34px] rounded-lg bg-[#1C221D] text-[#C8D3CA] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Remove from queue"
                        onClick={() =>
                          setScheduleSongIds((prev) =>
                            prev.filter((item) => item !== id),
                          )
                        }
                        className="min-h-[34px] min-w-[34px] rounded-lg bg-[#1C221D] hover:bg-rose-500/20 text-[#94A097] hover:text-rose-300 flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Filterable Song Picker */}
        <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#727F75] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder="Search active songs..."
                className="w-full min-h-[40px] pl-9 pr-3 bg-[#0A0D0B] border border-[#273029] rounded-xl text-base sm:text-sm text-[#EDF2EE] placeholder:text-[#667369] focus:outline-none focus:border-[#2AC769]/75"
              />
            </div>
            <select
              value={pickerGenre}
              onChange={(e) => setPickerGenre(e.target.value as GenreCategory)}
              className="min-h-[40px] px-2.5 bg-[#0A0D0B] border border-[#273029] rounded-xl text-xs text-[#EDF2EE] focus:outline-none"
            >
              <option value="All">All Genres</option>
              {SONG_GENRES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <select
              value={pickerTier}
              onChange={(e) =>
                setPickerTier(e.target.value as 'all' | UnlimitedDifficulty)
              }
              className="min-h-[40px] px-2.5 bg-[#0A0D0B] border border-[#273029] rounded-xl text-xs text-[#EDF2EE] focus:outline-none"
            >
              <option value="all">All Tiers</option>
              {SONG_DIFFICULTIES.map((d) => (
                <option key={d} value={d}>
                  {DIFFICULTY_CONFIGS[d].label}
                </option>
              ))}
            </select>
          </div>

          <div className="divide-y divide-[#202721] max-h-96 overflow-y-auto">
            {pickerPool.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#7C897F]">
                No matching tracks left to add.
              </div>
            ) : (
              pickerPool.slice(0, 45).map((song) => {
                const full = scheduleSongIds.length >= DAILY_SONG_COUNT;
                const previewKey = `picker-${song.id}`;
                const isPlaying = playingPreviewKey === previewKey;
                return (
                  <div
                    key={song.id}
                    className="py-2 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        aria-label={isPlaying ? 'Pause' : `Preview ${song.title}`}
                        onClick={() =>
                          onToggleAudition(previewKey, song, song.startOffsetSec ?? 0)
                        }
                        className="w-8 h-8 rounded-full bg-[#1C221D] hover:bg-[#242D26] text-[#3CE07E] flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        {isPlaying ? (
                          <PauseGlyph className="w-3.5 h-3.5" />
                        ) : (
                          <PlayGlyph className="w-3.5 h-3.5 ml-0.5" />
                        )}
                      </button>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#EDF2EE] truncate">
                          {song.title}
                        </div>
                        <div className="text-xs text-[#94A097] truncate">
                          {song.artist} · {song.genre} ·{' '}
                          {DIFFICULTY_CONFIGS[song.difficulty || 'medium'].label}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={full}
                      onClick={() =>
                        setScheduleSongIds((prev) =>
                          prev.length < DAILY_SONG_COUNT ? [...prev, song.id] : prev,
                        )
                      }
                      className="min-h-[34px] px-3 rounded-lg bg-[#1C221D] hover:bg-[#2AC769] hover:text-[#07110A] text-xs font-medium text-[#EDF2EE] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 transition-colors"
                    >
                      + Add
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Published Custom Overrides */}
      {savedSchedules.length > 0 && (
        <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[#C8D3CA]">
              Published Custom Lineups ({savedSchedules.length})
            </h3>
          </div>
          <div className="divide-y divide-[#202721]">
            {savedSchedules.map((sch) => (
              <div
                key={sch.dateKey}
                className="py-2.5 flex items-center justify-between gap-3 px-2 rounded-lg hover:bg-[#1B211C]"
              >
                <button
                  type="button"
                  onClick={() => setScheduleDate(sch.dateKey)}
                  className="flex-1 flex items-center justify-between text-left min-w-0 cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-xs tabular-nums text-[#3CE07E] shrink-0">
                      {sch.dateKey}
                    </span>
                    <span className="text-xs text-[#C8D3CA] truncate">
                      {sch.note || 'Custom 5-song lineup'}
                    </span>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-[#7C897F] shrink-0 ml-2">
                    {sch.songIds.length} songs
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Delete override for ${sch.dateKey}`}
                  onClick={() => onResetDailySchedule(sch.dateKey)}
                  className="min-h-[32px] min-w-[32px] rounded-lg bg-[#1C221D] hover:bg-rose-500/20 text-[#94A097] hover:text-rose-300 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
