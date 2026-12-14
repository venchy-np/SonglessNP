import { RotateCcw, Search, Sparkles, X } from 'lucide-react';
import type React from 'react';
import {
  BrandPulseIcon,
  PauseGlyph,
  PlayGlyph,
} from '../icons/SonglessIcons.tsx';
import type {
  ItunesTrackCandidate,
  SongGenre,
  UnlimitedDifficulty,
} from '../../types/songless.ts';
import {
  DIFFICULTY_TIER_LABELS,
  generateRomanizedAliases,
  SONG_DIFFICULTIES,
  SONG_GENRES,
} from './adminHelpers.ts';

export interface SongDraft {
  id: string;
  title: string;
  artist: string;
  genre: SongGenre;
  difficulty: UnlimitedDifficulty;
  releaseYear: number;
  aliasesText: string;
  searchQuery: string;
  previewUrl: string;
  artworkUrl: string;
  startOffsetSec: number;
  active: boolean;
  isEditingExisting: boolean;
}

export function createEmptyDraft(): SongDraft {
  return {
    id: '',
    title: '',
    artist: '',
    genre: 'Indie & Acoustic',
    difficulty: 'medium',
    releaseYear: new Date().getFullYear(),
    aliasesText: '',
    searchQuery: '',
    previewUrl: '',
    artworkUrl: '',
    startOffsetSec: 0,
    active: true,
    isEditingExisting: false,
  };
}

interface AuditionTarget {
  id: string;
  previewUrl?: string | null;
  searchQuery?: string;
  title?: string;
  artist?: string;
  artworkUrl?: string | null;
}

interface TrackEditorPanelProps {
  draft: SongDraft;
  setDraft: React.Dispatch<React.SetStateAction<SongDraft>>;
  itunesQuery: string;
  setItunesQuery: (q: string) => void;
  itunesResults: ItunesTrackCandidate[];
  itunesLoading: boolean;
  onItunesSearch: (e?: React.FormEvent) => void;
  onApplyItunesCandidate: (c: ItunesTrackCandidate) => void;
  savingTrack: boolean;
  onSave: (addAnother: boolean) => void;
  onClose: () => void;
  playingPreviewKey: string | null;
  auditionTime: number;
  auditionDuration: number;
  onToggleAudition: (
    key: string,
    song: AuditionTarget,
    startSec?: number,
    maxPlaySec?: number,
  ) => void;
}

export function TrackEditorPanel({
  draft,
  setDraft,
  itunesQuery,
  setItunesQuery,
  itunesResults,
  itunesLoading,
  onItunesSearch,
  onApplyItunesCandidate,
  savingTrack,
  onSave,
  onClose,
  playingPreviewKey,
  auditionTime,
  auditionDuration,
  onToggleAudition,
}: TrackEditorPanelProps) {
  const hookKey = `editor-hook-${draft.id || 'new'}`;
  const isTestingHook = playingPreviewKey === hookKey;
  const totalSec = auditionDuration > 0 ? auditionDuration : 30;
  const offsetPct = Math.min(100, Math.max(0, (draft.startOffsetSec / totalSec) * 100));
  const playheadPct = isTestingHook
    ? Math.min(100, Math.max(0, (auditionTime / totalSec) * 100))
    : offsetPct;

  const auditionTarget: AuditionTarget = {
    id: draft.id || 'new-track',
    previewUrl: draft.previewUrl || null,
    searchQuery: draft.searchQuery || `${draft.title} ${draft.artist}`.trim(),
    title: draft.title || 'New Track',
    artist: draft.artist || 'Artist',
    artworkUrl: draft.artworkUrl || null,
  };

  const canAudition = Boolean(
    draft.previewUrl.trim() || draft.searchQuery.trim() || (draft.title.trim() && draft.artist.trim()),
  );

  const handleGenerateAliases = () => {
    const current = draft.aliasesText
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean);
    const next = generateRomanizedAliases(draft.title, current);
    setDraft((prev) => ({ ...prev, aliasesText: next.join(', ') }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(false);
  };

  return (
    <section className="bg-[#151A16] border border-[#28322A] rounded-xl p-4 sm:p-5 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-[#222A24] pb-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-[#0A0D0B] border border-[#273029] overflow-hidden shrink-0 flex items-center justify-center">
            {draft.artworkUrl ? (
              <img
                src={draft.artworkUrl}
                alt={draft.title || 'Track artwork'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <BrandPulseIcon className="w-4 h-4 text-[#2AC769]" />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#EDF2EE] truncate">
              {draft.isEditingExisting
                ? `Edit Track · ${draft.title || draft.id}`
                : 'Add Nepali Track'}
            </h2>
            <p className="text-xs text-[#7C897F] font-mono tabular-nums truncate">
              {draft.id || 'ID auto-generated on save'}
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Close track editor"
          onClick={onClose}
          className="min-h-[38px] min-w-[38px] rounded-lg text-[#94A097] hover:text-[#EDF2EE] hover:bg-[#1C221D] flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Live iTunes Search Bar */}
      <div className="space-y-3">
        <form onSubmit={onItunesSearch} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#727F75] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={itunesQuery}
              onChange={(e) => setItunesQuery(e.target.value)}
              placeholder="Search iTunes to auto-fill title, artwork & 30s audio (e.g. Sajjan Raj Vaidya)..."
              className="w-full min-h-[44px] pl-10 pr-3.5 bg-[#0A0D0B] border border-[#273029] focus:border-[#2AC769]/75 rounded-xl text-base sm:text-sm text-[#EDF2EE] placeholder:text-[#667369] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={itunesLoading || itunesQuery.trim().length < 2}
            className="min-h-[44px] px-4 rounded-xl bg-[#1C221D] hover:bg-[#242D26] border border-[#2B352D] text-xs font-semibold text-[#EDF2EE] whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            {itunesLoading ? 'Searching...' : 'Search iTunes'}
          </button>
        </form>

        {itunesResults.length > 0 && (
          <div className="bg-[#0A0D0B] border border-[#232B25] rounded-xl divide-y divide-[#1C221D] max-h-64 overflow-y-auto">
            {itunesResults.map((cand) => {
              const previewKey = `itunes-${cand.trackId}`;
              const isAuditioning = playingPreviewKey === previewKey;
              const previewSong: AuditionTarget = {
                id: `preview-${cand.trackId}`,
                previewUrl: cand.previewUrl,
                title: cand.title,
                artist: cand.artist,
                artworkUrl: cand.artworkUrl,
              };
              return (
                <div
                  key={cand.trackId}
                  className="p-2.5 flex items-center justify-between gap-3 hover:bg-[#151A16]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-md bg-[#1C221D] overflow-hidden shrink-0 flex items-center justify-center">
                      {cand.artworkUrl ? (
                        <img
                          src={cand.artworkUrl}
                          alt={cand.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <BrandPulseIcon className="w-4 h-4 text-[#2AC769]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#EDF2EE] truncate">
                        {cand.title}
                      </div>
                      <div className="text-xs text-[#94A097] truncate font-mono tabular-nums">
                        {cand.artist} · {cand.releaseYear}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      aria-label={isAuditioning ? 'Pause preview' : 'Preview audio'}
                      onClick={() => onToggleAudition(previewKey, previewSong)}
                      className="min-h-[38px] min-w-[38px] rounded-full bg-[#1C221D] hover:bg-[#242D26] text-[#EDF2EE] flex items-center justify-center cursor-pointer"
                    >
                      {isAuditioning ? (
                        <PauseGlyph className="w-4 h-4 text-[#3CE07E]" />
                      ) : (
                        <PlayGlyph className="w-4 h-4 ml-0.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onApplyItunesCandidate(cand)}
                      className="min-h-[38px] px-3 rounded-lg bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] text-xs font-semibold cursor-pointer"
                    >
                      Use Track
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Track Metadata Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label className="space-y-1.5 text-xs text-[#94A097]">
            <span>Song Title</span>
            <input
              type="text"
              required
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              className="w-full min-h-[42px] px-3 bg-[#0A0D0B] border border-[#273029] rounded-xl text-base sm:text-sm text-[#EDF2EE] focus:outline-none focus:border-[#2AC769]/75"
            />
          </label>
          <label className="space-y-1.5 text-xs text-[#94A097]">
            <span>Artist</span>
            <input
              type="text"
              required
              value={draft.artist}
              onChange={(e) => setDraft({ ...draft, artist: e.target.value })}
              className="w-full min-h-[42px] px-3 bg-[#0A0D0B] border border-[#273029] rounded-xl text-base sm:text-sm text-[#EDF2EE] focus:outline-none focus:border-[#2AC769]/75"
            />
          </label>
          <label className="space-y-1.5 text-xs text-[#94A097]">
            <span>Genre</span>
            <select
              value={draft.genre}
              onChange={(e) =>
                setDraft({ ...draft, genre: e.target.value as SongGenre })
              }
              className="w-full min-h-[42px] px-3 bg-[#0A0D0B] border border-[#273029] rounded-xl text-base sm:text-sm text-[#EDF2EE] focus:outline-none focus:border-[#2AC769]/75"
            >
              {SONG_GENRES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1.5 text-xs text-[#94A097]">
              <span>Popularity Tier</span>
              <select
                value={draft.difficulty}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    difficulty: e.target.value as UnlimitedDifficulty,
                  })
                }
                className="w-full min-h-[42px] px-3 bg-[#0A0D0B] border border-[#273029] rounded-xl text-base sm:text-sm text-[#EDF2EE] focus:outline-none focus:border-[#2AC769]/75"
              >
                {SONG_DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {DIFFICULTY_TIER_LABELS[d]}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 text-xs text-[#94A097]">
              <span>Release Year</span>
              <input
                type="number"
                min={1950}
                max={2035}
                value={draft.releaseYear}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    releaseYear: Number(e.target.value) || 2020,
                  })
                }
                className="w-full min-h-[42px] px-3 bg-[#0A0D0B] border border-[#273029] rounded-xl font-mono tabular-nums text-base sm:text-sm text-[#EDF2EE] focus:outline-none focus:border-[#2AC769]/75"
              />
            </label>
          </div>
        </div>

        {/* Interactive Hook Offset Studio */}
        <div className="bg-[#0A0D0B] border border-[#242D26] rounded-xl p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-[#EDF2EE]">
                Snippet Hook Start Offset
              </div>
              <div className="text-[11px] text-[#7C897F]">
                Choose where the 0.5s → 8s game snippet starts (0s = Auto intro)
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setDraft((p) => ({
                    ...p,
                    startOffsetSec: Math.max(0, Number((p.startOffsetSec - 1).toFixed(1))),
                  }))
                }
                className="min-h-[34px] px-2.5 rounded-lg bg-[#151A16] hover:bg-[#1C221D] border border-[#273029] font-mono text-xs text-[#C8D3CA] cursor-pointer"
              >
                -1s
              </button>
              <span className="min-w-[60px] text-center font-mono text-xs tabular-nums text-[#3CE07E]">
                {draft.startOffsetSec > 0 ? `${draft.startOffsetSec}s` : 'Auto (0s)'}
              </span>
              <button
                type="button"
                onClick={() =>
                  setDraft((p) => ({
                    ...p,
                    startOffsetSec: Math.min(28, Number((p.startOffsetSec + 1).toFixed(1))),
                  }))
                }
                className="min-h-[34px] px-2.5 rounded-lg bg-[#151A16] hover:bg-[#1C221D] border border-[#273029] font-mono text-xs text-[#C8D3CA] cursor-pointer"
              >
                +1s
              </button>
              {draft.startOffsetSec > 0 && (
                <button
                  type="button"
                  aria-label="Reset hook offset to 0"
                  onClick={() => setDraft((p) => ({ ...p, startOffsetSec: 0 }))}
                  className="min-h-[34px] min-w-[34px] rounded-lg bg-[#151A16] hover:bg-[#1C221D] border border-[#273029] text-[#94A097] flex items-center justify-center cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <input
              type="range"
              min={0}
              max={28}
              step={0.5}
              value={draft.startOffsetSec}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  startOffsetSec: Number(e.target.value) || 0,
                })
              }
              aria-label="Hook start offset seconds"
              className="w-full accent-[#2AC769] cursor-pointer"
            />
            <div className="relative h-2 rounded bg-[#18201A] overflow-hidden">
              <div
                className="absolute top-0 bottom-0 w-1 bg-[#2AC769]"
                style={{ left: `calc(${offsetPct}% - 2px)` }}
              />
              {isTestingHook && (
                <div
                  className="absolute top-0 bottom-0 bg-[#3CE07E]/45"
                  style={{
                    left: `${offsetPct}%`,
                    width: `${Math.max(1, playheadPct - offsetPct)}%`,
                  }}
                />
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {[0.5, 1, 3].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  disabled={!canAudition}
                  onClick={() =>
                    onToggleAudition(
                      hookKey,
                      auditionTarget,
                      draft.startOffsetSec,
                      sec,
                    )
                  }
                  className="min-h-[34px] px-3 rounded-lg bg-[#151A16] hover:bg-[#1C221D] border border-[#273029] text-xs font-mono tabular-nums text-[#EDF2EE] cursor-pointer disabled:opacity-40"
                >
                  Test {sec}s
                </button>
              ))}
              <button
                type="button"
                disabled={!canAudition}
                onClick={() =>
                  onToggleAudition(hookKey, auditionTarget, draft.startOffsetSec)
                }
                className="min-h-[34px] px-3 rounded-lg bg-[#2AC769]/15 hover:bg-[#2AC769]/25 border border-[#2AC769]/40 text-xs font-medium text-[#3CE07E] flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                {isTestingHook ? (
                  <>
                    <PauseGlyph className="w-3.5 h-3.5" />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    <PlayGlyph className="w-3.5 h-3.5" />
                    <span>Play from Hook</span>
                  </>
                )}
              </button>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[#7C897F]">
              {isTestingHook
                ? `${auditionTime.toFixed(1)}s / ${totalSec.toFixed(0)}s`
                : '0.0s / 30s'}
            </span>
          </div>
        </div>

        {/* Aliases & Search Query */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5 text-xs text-[#94A097]">
            <div className="flex items-center justify-between">
              <span>Accepted Aliases (comma separated)</span>
              <button
                type="button"
                disabled={!draft.title.trim()}
                onClick={handleGenerateAliases}
                className="text-[11px] font-medium text-[#3CE07E] hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <Sparkles className="w-3 h-3" />
                <span>Auto-Generate</span>
              </button>
            </div>
            <input
              type="text"
              value={draft.aliasesText}
              onChange={(e) =>
                setDraft({ ...draft, aliasesText: e.target.value })
              }
              placeholder="e.g. chithi bhitra, chitthi bhitra"
              className="w-full min-h-[42px] px-3 bg-[#0A0D0B] border border-[#273029] rounded-xl text-base sm:text-sm text-[#EDF2EE] placeholder:text-[#5B685E] focus:outline-none focus:border-[#2AC769]/75"
            />
          </div>
          <label className="space-y-1.5 text-xs text-[#94A097]">
            <span>iTunes Fallback Search Query</span>
            <input
              type="text"
              value={draft.searchQuery}
              onChange={(e) =>
                setDraft({ ...draft, searchQuery: e.target.value })
              }
              placeholder="Title + Artist"
              className="w-full min-h-[42px] px-3 bg-[#0A0D0B] border border-[#273029] rounded-xl text-base sm:text-sm text-[#EDF2EE] focus:outline-none focus:border-[#2AC769]/75"
            />
          </label>
        </div>

        {/* Direct Media URLs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label className="space-y-1.5 text-xs text-[#94A097]">
            <span>Audio Preview URL (direct .m4a / iTunes preview)</span>
            <input
              type="url"
              value={draft.previewUrl}
              onChange={(e) =>
                setDraft({ ...draft, previewUrl: e.target.value })
              }
              placeholder="https://audio-ssl.itunes.apple.com/..."
              className="w-full min-h-[42px] px-3 bg-[#0A0D0B] border border-[#273029] rounded-xl font-mono text-xs text-[#C8D3CA] placeholder:text-[#5B685E] focus:outline-none focus:border-[#2AC769]/75"
            />
          </label>
          <label className="space-y-1.5 text-xs text-[#94A097]">
            <span>Cover Artwork URL</span>
            <input
              type="url"
              value={draft.artworkUrl}
              onChange={(e) =>
                setDraft({ ...draft, artworkUrl: e.target.value })
              }
              placeholder="https://is1-ssl.mzstatic.com/..."
              className="w-full min-h-[42px] px-3 bg-[#0A0D0B] border border-[#273029] rounded-xl font-mono text-xs text-[#C8D3CA] placeholder:text-[#5B685E] focus:outline-none focus:border-[#2AC769]/75"
            />
          </label>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#222A24]">
          <label className="inline-flex items-center gap-2 text-xs text-[#C8D3CA] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.active}
              onChange={(e) =>
                setDraft({ ...draft, active: e.target.checked })
              }
              className="w-4 h-4 accent-[#2AC769]"
            />
            <span>Active in playable Daily &amp; Unlimited pools</span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 rounded-xl bg-[#1B211C] hover:bg-[#222923] border border-[#273029] text-xs font-medium text-[#C8D3CA] cursor-pointer"
            >
              Cancel
            </button>
            {!draft.isEditingExisting && (
              <button
                type="button"
                disabled={savingTrack}
                onClick={() => onSave(true)}
                className="min-h-[42px] px-4 rounded-xl bg-[#1C221D] hover:bg-[#242D26] border border-[#2B352D] text-xs font-semibold text-[#EDF2EE] cursor-pointer disabled:opacity-50"
              >
                {savingTrack ? 'Saving...' : 'Save & Add Another'}
              </button>
            )}
            <button
              type="submit"
              disabled={savingTrack}
              className="min-h-[42px] px-5 rounded-xl bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {savingTrack ? 'Saving...' : 'Save Track'}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
