import {
  Check,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  LogIn,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  DIFFICULTY_SHORT_LABELS,
  downloadCatalogJson,
  generateRomanizedAliases,
  slugifyTrackId,
  SONG_DIFFICULTIES,
  SONG_GENRES,
} from '../components/admin/adminHelpers.ts';
import { DailyCuratorPanel } from '../components/admin/DailyCuratorPanel.tsx';
import {
  createEmptyDraft,
  TrackEditorPanel,
  type SongDraft,
} from '../components/admin/TrackEditorPanel.tsx';
import { buildAudioProxyUrl } from '../components/game/AudioSnippetPlayer.tsx';
import {
  BrandPulseIcon,
  PauseGlyph,
  PlayGlyph,
} from '../components/icons/SonglessIcons.tsx';
import { useSongless } from '../context/SonglessContext.tsx';
import { NEPALI_CATALOG_SEED } from '../data/nepaliCatalogSeed.ts';
import { backend } from '../services/backend/index.ts';
import type {
  DailySchedule,
  GenreCategory,
  ItunesTrackCandidate,
  NepaliSong,
  SongGenre,
  UnlimitedDifficulty,
} from '../types/songless.ts';
import { DAILY_SONG_COUNT, DIFFICULTY_CONFIGS } from '../types/songless.ts';
import {
  isAllowedDirectAudioUrl,
  isApiBackendAvailable,
  resolveItunesSongMeta,
} from '../utils/itunesClient.ts';

type AdminTab = 'catalog' | 'daily' | 'health';
type DifficultyFilter = 'all' | UnlimitedDifficulty;
type StatusFilter =
  | 'all'
  | 'active'
  | 'hidden'
  | 'missing-preview'
  | 'missing-artwork'
  | 'custom-hook'
  | 'no-aliases';
type SortKey =
  | 'default'
  | 'title-asc'
  | 'artist-asc'
  | 'year-desc'
  | 'year-asc'
  | 'tier';

const FILTER_GENRES: GenreCategory[] = ['All', ...SONG_GENRES];
const PAGE_SIZE = 40;

interface AuditionMeta {
  key: string;
  title: string;
  artist: string;
  artworkUrl?: string | null;
}

export function AdminPage() {
  const {
    user,
    authReady,
    isAdmin,
    signIn,
    allCatalogSongs,
    catalog,
    dailyDateKey,
    refreshCatalog,
  } = useSongless();

  const [tab, setTab] = useState<AdminTab>('catalog');
  const [searchFilter, setSearchFilter] = useState('');
  const [genreFilter, setGenreFilter] = useState<GenreCategory>('All');
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortKey>('default');
  const [page, setPage] = useState(0);
  const [showAllRows, setShowAllRows] = useState(false);

  // Bulk selection state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkGenreTarget, setBulkGenreTarget] = useState<SongGenre>('Indie & Acoustic');
  const [bulkBusy, setBulkBusy] = useState(false);

  // Editor & iTunes live search state
  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState<SongDraft>(() => createEmptyDraft());
  const [itunesQuery, setItunesQuery] = useState('');
  const [itunesResults, setItunesResults] = useState<ItunesTrackCandidate[]>([]);
  const [itunesLoading, setItunesLoading] = useState(false);
  const [savingTrack, setSavingTrack] = useState(false);
  const [inlineSavingId, setInlineSavingId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Daily scheduler state
  const [scheduleDate, setScheduleDate] = useState('');
  const [scheduleSongIds, setScheduleSongIds] = useState<string[]>([]);
  const [scheduleNote, setScheduleNote] = useState('');
  const [savedSchedules, setSavedSchedules] = useState<DailySchedule[]>([]);
  const [savingSchedule, setSavingSchedule] = useState(false);

  // Shared studio audition player with scrub & timed snippet testing
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const snippetTimerRef = useRef<number | null>(null);
  const [auditionMeta, setAuditionMeta] = useState<AuditionMeta | null>(null);
  const [auditionPaused, setAuditionPaused] = useState(false);
  const [auditionTime, setAuditionTime] = useState(0);
  const [auditionDuration, setAuditionDuration] = useState(30);

  const playingPreviewKey = auditionMeta && !auditionPaused ? auditionMeta.key : null;

  const clearSnippetTimer = useCallback(() => {
    if (snippetTimerRef.current !== null) {
      window.clearTimeout(snippetTimerRef.current);
      snippetTimerRef.current = null;
    }
  }, []);

  const stopAudition = useCallback(() => {
    clearSnippetTimer();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    setAuditionMeta(null);
    setAuditionPaused(false);
    setAuditionTime(0);
  }, [clearSnippetTimer]);

  useEffect(() => {
    return () => {
      stopAudition();
    };
  }, [stopAudition]);

  const toggleAudition = useCallback(
    async (
      key: string,
      song: {
        id: string;
        previewUrl?: string | null;
        itunesTrackId?: string;
        searchQuery?: string;
        title?: string;
        artist?: string;
        artworkUrl?: string | null;
      },
      startSec = 0,
      maxPlaySec?: number,
    ) => {
      if (auditionMeta?.key === key && audioRef.current && !maxPlaySec) {
        if (audioRef.current.paused) {
          setAuditionPaused(false);
          void audioRef.current.play().catch(() => stopAudition());
        } else {
          audioRef.current.pause();
          setAuditionPaused(true);
        }
        return;
      }

      stopAudition();

      let url = '';
      if (isAllowedDirectAudioUrl(song.previewUrl)) {
        url = song.previewUrl;
      } else if (isApiBackendAvailable()) {
        url = buildAudioProxyUrl(song.id, song.previewUrl, song.searchQuery);
      } else {
        const meta = await resolveItunesSongMeta(song);
        url = meta.previewUrl || '';
      }

      if (!url) {
        setStatusBanner({
          type: 'err',
          text: `No playable audio preview available for "${song.title || song.id}".`,
        });
        return;
      }

      const audio = new Audio(url);
      audioRef.current = audio;
      setAuditionMeta({
        key,
        title: song.title || song.id,
        artist: song.artist || 'Nepali Track',
        artworkUrl: song.artworkUrl || null,
      });
      setAuditionPaused(false);
      setAuditionTime(startSec);
      setAuditionDuration(30);

      audio.ontimeupdate = () => {
        setAuditionTime(audio.currentTime);
      };
      audio.onended = () => {
        stopAudition();
      };
      audio.onerror = () => {
        stopAudition();
      };
      audio.onloadedmetadata = () => {
        const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 30;
        setAuditionDuration(dur);
        if (startSec > 0 && startSec < dur - 0.5) {
          audio.currentTime = startSec;
        }
      };

      try {
        await audio.play();
        if (maxPlaySec && maxPlaySec > 0) {
          clearSnippetTimer();
          snippetTimerRef.current = window.setTimeout(() => {
            stopAudition();
          }, maxPlaySec * 1000);
        }
      } catch {
        stopAudition();
      }
    },
    [auditionMeta, clearSnippetTimer, stopAudition],
  );

  const handleSeekAudition = (nextSec: number) => {
    if (!audioRef.current) return;
    clearSnippetTimer();
    audioRef.current.currentTime = nextSec;
    setAuditionTime(nextSec);
  };

  const loadSchedules = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const list = await backend.catalog.listDailySchedules(30);
      setSavedSchedules(list);
    } catch {
      // Logged in handleFirestoreError
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      void loadSchedules();
    }
  }, [isAdmin, loadSchedules]);

  useEffect(() => {
    if (!scheduleDate && dailyDateKey) {
      setScheduleDate(dailyDateKey);
    }
  }, [dailyDateKey, scheduleDate]);

  useEffect(() => {
    if (!isAdmin || !scheduleDate) return;
    const match = savedSchedules.find((s) => s.dateKey === scheduleDate);
    if (match) {
      setScheduleSongIds(match.songIds);
      setScheduleNote(match.note);
    } else {
      setScheduleSongIds([]);
      setScheduleNote('');
    }
  }, [isAdmin, scheduleDate, savedSchedules]);

  const seedIdSet = useMemo(
    () => new Set(NEPALI_CATALOG_SEED.map((s) => s.id)),
    [],
  );

  // Catalog stats & breakdown matrix
  const catalogMetrics = useMemo(() => {
    const activeSongs = allCatalogSongs.filter((s) => s.active !== false);
    const hiddenCount = allCatalogSongs.length - activeSongs.length;
    const easyCount = activeSongs.filter((s) => s.difficulty === 'easy').length;
    const mediumCount = activeSongs.filter((s) => s.difficulty === 'medium').length;
    const hardCount = activeSongs.filter((s) => s.difficulty === 'hard').length;
    const missingPreviewCount = allCatalogSongs.filter(
      (s) => !s.previewUrl && !s.itunesTrackId,
    ).length;
    const missingArtworkCount = allCatalogSongs.filter((s) => !s.artworkUrl).length;
    const customHookCount = allCatalogSongs.filter(
      (s) => (s.startOffsetSec ?? 0) > 0,
    ).length;
    const noAliasesCount = allCatalogSongs.filter(
      (s) => !s.aliases || s.aliases.length === 0,
    ).length;

    const genreCounts: Record<GenreCategory, number> = {
      All: allCatalogSongs.length,
      'Indie & Acoustic': 0,
      'Rock & Folk': 0,
      'Pop & Evergreen': 0,
      'Hip-Hop & Rap': 0,
    };

    const matrix = SONG_GENRES.map((genre) => {
      const inGenre = allCatalogSongs.filter((s) => s.genre === genre);
      genreCounts[genre] = inGenre.length;
      const activeInGenre = inGenre.filter((s) => s.active !== false);
      return {
        genre,
        easy: activeInGenre.filter((s) => s.difficulty === 'easy').length,
        medium: activeInGenre.filter((s) => s.difficulty === 'medium').length,
        hard: activeInGenre.filter((s) => s.difficulty === 'hard').length,
        hidden: inGenre.length - activeInGenre.length,
        totalActive: activeInGenre.length,
      };
    });

    return {
      total: allCatalogSongs.length,
      activeCount: activeSongs.length,
      hiddenCount,
      easyCount,
      mediumCount,
      hardCount,
      missingPreviewCount,
      missingArtworkCount,
      customHookCount,
      noAliasesCount,
      genreCounts,
      matrix,
    };
  }, [allCatalogSongs]);

  const filteredSongs = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    const list = allCatalogSongs.filter((song) => {
      if (genreFilter !== 'All' && song.genre !== genreFilter) return false;
      if (difficultyFilter !== 'all' && song.difficulty !== difficultyFilter) {
        return false;
      }
      if (statusFilter === 'active' && song.active === false) return false;
      if (statusFilter === 'hidden' && song.active !== false) return false;
      if (
        statusFilter === 'missing-preview' &&
        (Boolean(song.previewUrl) || Boolean(song.itunesTrackId))
      ) {
        return false;
      }
      if (statusFilter === 'missing-artwork' && Boolean(song.artworkUrl)) {
        return false;
      }
      if (statusFilter === 'custom-hook' && (song.startOffsetSec ?? 0) <= 0) {
        return false;
      }
      if (statusFilter === 'no-aliases' && song.aliases && song.aliases.length > 0) {
        return false;
      }
      if (!q) return true;
      return (
        song.title.toLowerCase().includes(q) ||
        song.artist.toLowerCase().includes(q) ||
        song.id.toLowerCase().includes(q) ||
        song.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });

    if (sortBy === 'default') return list;

    const sorted = [...list];
    const tierOrder: Record<UnlimitedDifficulty, number> = {
      easy: 0,
      medium: 1,
      hard: 2,
    };
    sorted.sort((a, b) => {
      if (sortBy === 'title-asc') return a.title.localeCompare(b.title);
      if (sortBy === 'artist-asc') return a.artist.localeCompare(b.artist);
      if (sortBy === 'year-desc') return b.releaseYear - a.releaseYear;
      if (sortBy === 'year-asc') return a.releaseYear - b.releaseYear;
      if (sortBy === 'tier') {
        return (
          tierOrder[a.difficulty || 'medium'] - tierOrder[b.difficulty || 'medium']
        );
      }
      return 0;
    });
    return sorted;
  }, [
    allCatalogSongs,
    difficultyFilter,
    genreFilter,
    searchFilter,
    sortBy,
    statusFilter,
  ]);

  // Reset pagination when filters change
  useEffect(() => {
    setPage(0);
  }, [searchFilter, genreFilter, difficultyFilter, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredSongs.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const visibleSongs = useMemo(() => {
    if (showAllRows) return filteredSongs;
    const start = safePage * PAGE_SIZE;
    return filteredSongs.slice(start, start + PAGE_SIZE);
  }, [filteredSongs, safePage, showAllRows]);

  const allFilteredSelected =
    filteredSongs.length > 0 &&
    filteredSongs.every((s) => selectedIds.has(s.id));

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredSongs.map((s) => s.id)));
    }
  };

  const handleBulkUpdate = async (
    patchFn: (song: NepaliSong) => NepaliSong,
    description: string,
  ) => {
    const targets = allCatalogSongs.filter((s) => selectedIds.has(s.id));
    if (targets.length === 0) return;
    setBulkBusy(true);
    setStatusBanner(null);
    try {
      const updated = targets.map(patchFn);
      const count = await backend.catalog.bulkSaveSongs(updated);
      await refreshCatalog();
      setSelectedIds(new Set());
      setStatusBanner({
        type: 'ok',
        text: `Updated ${count} tracks (${description}).`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Bulk update failed.',
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleQuickPatchSong = async (
    song: NepaliSong,
    patch: Partial<NepaliSong>,
    message: string,
  ) => {
    setInlineSavingId(song.id);
    try {
      await backend.catalog.saveSong({ ...song, ...patch });
      await refreshCatalog();
      setStatusBanner({ type: 'ok', text: message });
    } catch (err) {
      setStatusBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update track.',
      });
    } finally {
      setInlineSavingId(null);
    }
  };

  const handleItunesSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = itunesQuery.trim();
    if (q.length < 2) return;
    setItunesLoading(true);
    setStatusBanner(null);
    try {
      const [serverRes, browserRes] = await Promise.allSettled([
        fetch(`/api/itunes/search?q=${encodeURIComponent(q)}&limit=10`),
        fetch(
          `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=10`,
        ),
      ]);

      const merged: ItunesTrackCandidate[] = [];
      const seen = new Set<string>();

      if (browserRes.status === 'fulfilled' && browserRes.value.ok) {
        const bJson = (await browserRes.value.json()) as {
          results?: {
            trackId?: number;
            trackName?: string;
            artistName?: string;
            collectionName?: string;
            releaseDate?: string;
            previewUrl?: string;
            artworkUrl100?: string;
            trackTimeMillis?: number;
          }[];
        };
        for (const item of bJson.results || []) {
          if (!item.previewUrl || seen.has(item.previewUrl)) continue;
          seen.add(item.previewUrl);
          const yr = item.releaseDate
            ? Number.parseInt(item.releaseDate.slice(0, 4), 10)
            : new Date().getFullYear();
          merged.push({
            trackId: item.trackId ?? Math.floor(Math.random() * 1_000_000),
            title: (item.trackName || 'Unknown Track').trim(),
            artist: (item.artistName || 'Unknown Artist').trim(),
            album: (item.collectionName || '').trim(),
            releaseYear: Number.isFinite(yr) ? yr : new Date().getFullYear(),
            previewUrl: item.previewUrl,
            artworkUrl: item.artworkUrl100
              ? item.artworkUrl100.replace('100x100bb', '300x300bb')
              : '',
            durationMs: item.trackTimeMillis ?? 30000,
          });
        }
      }

      if (serverRes.status === 'fulfilled' && serverRes.value.ok) {
        const sJson = (await serverRes.value.json()) as {
          candidates?: ItunesTrackCandidate[];
        };
        for (const c of sJson.candidates || []) {
          if (!c.previewUrl || seen.has(c.previewUrl)) continue;
          seen.add(c.previewUrl);
          merged.push(c);
        }
      }

      setItunesResults(merged);
      if (merged.length === 0) {
        setStatusBanner({
          type: 'err',
          text: `No audio previews matched "${q}". Try another spelling.`,
        });
      }
    } catch {
      setStatusBanner({
        type: 'err',
        text: 'Unable to reach music catalog search right now.',
      });
    } finally {
      setItunesLoading(false);
    }
  };

  const applyItunesCandidate = (c: ItunesTrackCandidate) => {
    setDraft((prev) => {
      const existingAliases = prev.aliasesText
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean);
      const suggestedAliases = generateRomanizedAliases(c.title, existingAliases);
      return {
        ...prev,
        id: prev.isEditingExisting ? prev.id : slugifyTrackId(c.title),
        title: c.title,
        artist: c.artist,
        releaseYear: c.releaseYear,
        aliasesText: suggestedAliases.join(', '),
        searchQuery: `${c.title} ${c.artist}`,
        previewUrl: c.previewUrl,
        artworkUrl: c.artworkUrl,
      };
    });
  };

  const openNewTrackEditor = () => {
    setDraft(createEmptyDraft());
    setItunesResults([]);
    setItunesQuery('');
    setEditorOpen(true);
    setStatusBanner(null);
  };

  const openEditTrack = (song: NepaliSong) => {
    setDraft({
      id: song.id,
      title: song.title,
      artist: song.artist,
      genre: song.genre,
      difficulty: song.difficulty || 'medium',
      releaseYear: song.releaseYear,
      aliasesText: (song.aliases || []).join(', '),
      searchQuery: song.searchQuery,
      previewUrl: song.previewUrl || '',
      artworkUrl: song.artworkUrl || '',
      startOffsetSec: song.startOffsetSec ?? 0,
      active: song.active !== false,
      isEditingExisting: true,
    });
    setItunesQuery(`${song.title} ${song.artist}`);
    setItunesResults([]);
    setEditorOpen(true);
    setStatusBanner(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveSong = async (addAnother = false) => {
    if (!draft.title.trim() || !draft.artist.trim()) {
      setStatusBanner({ type: 'err', text: 'Track title and artist are required.' });
      return;
    }

    const finalId = (draft.id.trim() || slugifyTrackId(draft.title))
      .replace(/[^a-zA-Z0-9_\-]/g, '-')
      .slice(0, 64);
    const aliases = draft.aliasesText
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean);

    setSavingTrack(true);
    setStatusBanner(null);
    try {
      await backend.catalog.saveSong({
        id: finalId,
        title: draft.title.trim(),
        artist: draft.artist.trim(),
        genre: draft.genre,
        difficulty: draft.difficulty,
        releaseYear: Number(draft.releaseYear) || new Date().getFullYear(),
        aliases,
        searchQuery: draft.searchQuery.trim() || `${draft.title} ${draft.artist}`,
        previewUrl: draft.previewUrl.trim() || null,
        artworkUrl: draft.artworkUrl.trim() || null,
        startOffsetSec: Number(draft.startOffsetSec) || 0,
        active: draft.active,
      });
      await refreshCatalog();
      const savedTitle = draft.title.trim();
      if (addAnother) {
        setDraft(createEmptyDraft());
        setItunesResults([]);
        setItunesQuery('');
      } else {
        setEditorOpen(false);
      }
      setStatusBanner({
        type: 'ok',
        text: `Saved "${savedTitle}" to Firestore catalog.`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save track.',
      });
    } finally {
      setSavingTrack(false);
    }
  };

  const handleDeleteSong = async (song: NepaliSong) => {
    try {
      await backend.catalog.deleteSong(song.id);
      setConfirmDeleteId(null);
      await refreshCatalog();
      setStatusBanner({
        type: 'ok',
        text: `Removed "${song.title}" from Firestore catalog.`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to delete track.',
      });
    }
  };

  const handleSyncSeedCatalog = async () => {
    setSeeding(true);
    setStatusBanner(null);
    try {
      const added = await backend.catalog.seedCatalog(allCatalogSongs);
      await refreshCatalog();
      setStatusBanner({
        type: 'ok',
        text:
          added > 0
            ? `Synced ${added} tracks into Firestore.`
            : 'All catalog tracks are already synced in Firestore.',
      });
    } catch (err) {
      setStatusBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to sync seed catalog.',
      });
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveDailySchedule = async () => {
    if (!user || !scheduleDate || scheduleSongIds.length !== DAILY_SONG_COUNT) {
      return;
    }
    setSavingSchedule(true);
    setStatusBanner(null);
    try {
      await backend.catalog.saveDailySchedule(
        {
          dateKey: scheduleDate,
          songIds: scheduleSongIds,
          note: scheduleNote.trim(),
        },
        user.uid,
      );
      await Promise.all([loadSchedules(), refreshCatalog()]);
      setStatusBanner({
        type: 'ok',
        text: `Published 5-song lineup for ${scheduleDate}.`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to publish lineup.',
      });
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleResetDailySchedule = async (targetDate = scheduleDate) => {
    if (!targetDate) return;
    setSavingSchedule(true);
    try {
      await backend.catalog.deleteDailySchedule(targetDate);
      await Promise.all([loadSchedules(), refreshCatalog()]);
      if (targetDate === scheduleDate) {
        setScheduleSongIds([]);
        setScheduleNote('');
      }
      setStatusBanner({
        type: 'ok',
        text: `Cleared custom lineup for ${targetDate}; reverted to automatic daily rotation.`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to clear schedule.',
      });
    } finally {
      setSavingSchedule(false);
    }
  };

  const jumpToLibraryFilter = (opts: {
    genre?: GenreCategory;
    difficulty?: DifficultyFilter;
    status?: StatusFilter;
  }) => {
    setGenreFilter(opts.genre ?? 'All');
    setDifficultyFilter(opts.difficulty ?? 'all');
    setStatusFilter(opts.status ?? 'all');
    setTab('catalog');
  };

  if (!authReady) {
    return (
      <main className="max-w-6xl mx-auto px-3.5 sm:px-6 pt-8 pb-28">
        <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-8 text-center text-sm text-[#94A097]">
          Checking studio session...
        </div>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="max-w-lg mx-auto px-4 pt-10 pb-28">
        <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-6 space-y-5 text-center">
          <div className="w-11 h-11 rounded-full bg-[#1C221D] border border-[#273029] mx-auto flex items-center justify-center">
            <BrandPulseIcon className="w-5 h-5 text-[#2AC769]" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-[#EDF2EE]">SonglessNP Studio</h1>
            <p className="text-xs sm:text-sm text-[#94A097]">
              {user
                ? `Signed in as ${user.email || user.displayName}. This console is restricted to verified curator access.`
                : 'Sign in with the verified curator Google account to manage tracks and Daily Challenge schedules.'}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
            {!user && (
              <button
                type="button"
                onClick={() => void signIn()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Google Sign In</span>
              </button>
            )}
            <Link
              to="/"
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1B211C] hover:bg-[#222923] border border-[#273029] text-[#EDF2EE] text-sm font-medium flex items-center justify-center"
            >
              Back to Game
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-6xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6 pb-28 space-y-5">
      {/* Studio Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#222A24] pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#EDF2EE]">
            SonglessNP Studio
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#94A097]">
            <span className="font-mono tabular-nums text-[#3CE07E]">
              {catalogMetrics.activeCount} Active
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {catalogMetrics.hiddenCount} Hidden
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {savedSchedules.length} Scheduled Days
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{user?.email}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadCatalogJson(allCatalogSongs, dailyDateKey)}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#151A16] hover:bg-[#1C221D] border border-[#273029] text-xs font-medium text-[#C8D3CA] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#94A097]" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleSyncSeedCatalog()}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#151A16] hover:bg-[#1C221D] border border-[#273029] text-xs font-medium text-[#C8D3CA] flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Database className="w-3.5 h-3.5 text-[#2AC769]" />
            <span>{seeding ? 'Syncing...' : 'Sync Seed'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTab('catalog');
              openNewTrackEditor();
            }}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Track</span>
          </button>
        </div>
      </header>

      {/* Workspace Tabs + Audition Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Studio workspace tabs"
          className="inline-flex items-center gap-1 p-1 bg-[#151A16] border border-[#262F28] rounded-xl overflow-x-auto no-scrollbar"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'catalog'}
            onClick={() => setTab('catalog')}
            className={`min-h-[38px] px-3.5 sm:px-4 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'catalog'
                ? 'bg-[#222923] text-[#EDF2EE]'
                : 'text-[#94A097] hover:text-[#EDF2EE]'
            }`}
          >
            Catalog Library{' '}
            <span className="font-mono tabular-nums text-[#7C897F] ml-1">
              ({allCatalogSongs.length})
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'daily'}
            onClick={() => setTab('daily')}
            className={`min-h-[38px] px-3.5 sm:px-4 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'daily'
                ? 'bg-[#222923] text-[#EDF2EE]'
                : 'text-[#94A097] hover:text-[#EDF2EE]'
            }`}
          >
            Daily Curator{' '}
            <span className="font-mono tabular-nums text-[#7C897F] ml-1">
              ({savedSchedules.length})
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'health'}
            onClick={() => setTab('health')}
            className={`min-h-[38px] px-3.5 sm:px-4 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'health'
                ? 'bg-[#222923] text-[#EDF2EE]'
                : 'text-[#94A097] hover:text-[#EDF2EE]'
            }`}
          >
            Catalog Health
          </button>
        </div>

        {auditionMeta && (
          <div className="flex items-center gap-3 px-3 py-1.5 rounded-xl bg-[#151A16] border border-[#2AC769]/40 min-w-0 sm:max-w-md w-full sm:w-auto">
            <button
              type="button"
              aria-label={auditionPaused ? 'Resume preview' : 'Pause preview'}
              onClick={() => {
                if (!audioRef.current) return;
                if (auditionPaused) {
                  setAuditionPaused(false);
                  void audioRef.current.play().catch(() => stopAudition());
                } else {
                  audioRef.current.pause();
                  setAuditionPaused(true);
                }
              }}
              className="w-8 h-8 rounded-full bg-[#2AC769] text-[#07110A] flex items-center justify-center shrink-0 cursor-pointer"
            >
              {auditionPaused ? (
                <PlayGlyph className="w-3.5 h-3.5 ml-0.5" />
              ) : (
                <PauseGlyph className="w-3.5 h-3.5" />
              )}
            </button>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#EDF2EE] truncate">
                  {auditionMeta.title}
                </span>
                <span className="font-mono text-[11px] tabular-nums text-[#3CE07E] shrink-0">
                  {auditionTime.toFixed(1)}s / {auditionDuration.toFixed(0)}s
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={auditionDuration}
                step={0.1}
                value={Math.min(auditionTime, auditionDuration)}
                onChange={(e) => handleSeekAudition(Number(e.target.value))}
                aria-label="Seek audio preview"
                className="w-full h-1.5 accent-[#2AC769] cursor-pointer block"
              />
            </div>
            <button
              type="button"
              aria-label="Stop preview"
              onClick={stopAudition}
              className="min-h-[30px] min-w-[30px] rounded-lg text-[#94A097] hover:text-[#EDF2EE] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {statusBanner && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs border flex items-center justify-between gap-3 ${
            statusBanner.type === 'ok'
              ? 'bg-[#2AC769]/10 border-[#2AC769]/40 text-[#DCFCE7]'
              : 'bg-rose-500/10 border-rose-500/35 text-rose-300'
          }`}
        >
          <span>{statusBanner.text}</span>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setStatusBanner(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* TAB 1: CATALOG LIBRARY */}
      {tab === 'catalog' && (
        <div className="space-y-4">
          {editorOpen && (
            <TrackEditorPanel
              draft={draft}
              setDraft={setDraft}
              itunesQuery={itunesQuery}
              setItunesQuery={setItunesQuery}
              itunesResults={itunesResults}
              itunesLoading={itunesLoading}
              onItunesSearch={(e) => void handleItunesSearch(e)}
              onApplyItunesCandidate={applyItunesCandidate}
              savingTrack={savingTrack}
              onSave={(addAnother) => void handleSaveSong(addAnother)}
              onClose={() => setEditorOpen(false)}
              playingPreviewKey={playingPreviewKey}
              auditionTime={auditionTime}
              auditionDuration={auditionDuration}
              onToggleAudition={(k, s, startSec, maxPlaySec) =>
                void toggleAudition(k, s, startSec, maxPlaySec)
              }
            />
          )}

          {/* Quick Clickable Tier Overview Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => setDifficultyFilter('all')}
              className={`text-left px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer ${
                difficultyFilter === 'all'
                  ? 'bg-[#1A221C] border-[#2AC769]/55'
                  : 'bg-[#151A16] border-[#262F28] hover:bg-[#1B211C]'
              }`}
            >
              <div className="text-[11px] text-[#94A097]">Active Pool</div>
              <div className="font-mono text-lg font-bold tabular-nums text-[#EDF2EE]">
                {catalogMetrics.activeCount}
                <span className="text-xs font-normal text-[#667369] ml-1">
                  /{catalogMetrics.total}
                </span>
              </div>
            </button>

            {(
              [
                {
                  tier: 'easy' as UnlimitedDifficulty,
                  label: 'Easy · Popular',
                  count: catalogMetrics.easyCount,
                  tone: 'text-[#3CE07E]',
                },
                {
                  tier: 'medium' as UnlimitedDifficulty,
                  label: 'Medium · Moderate',
                  count: catalogMetrics.mediumCount,
                  tone: 'text-amber-300',
                },
                {
                  tier: 'hard' as UnlimitedDifficulty,
                  label: 'Hard · Deep Cuts',
                  count: catalogMetrics.hardCount,
                  tone: 'text-rose-300',
                },
              ] as const
            ).map((item) => {
              const selected = difficultyFilter === item.tier;
              return (
                <button
                  key={item.tier}
                  type="button"
                  onClick={() =>
                    setDifficultyFilter(selected ? 'all' : item.tier)
                  }
                  className={`text-left px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#1A221C] border-[#2AC769]'
                      : 'bg-[#151A16] border-[#262F28] hover:bg-[#1B211C]'
                  }`}
                >
                  <div className="text-[11px] text-[#94A097]">{item.label}</div>
                  <div
                    className={`font-mono text-lg font-bold tabular-nums ${item.tone}`}
                  >
                    {item.count}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Search, Status, Sort & Genre Strip */}
          <div className="space-y-2.5">
            <div className="flex flex-col md:flex-row md:items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#727F75] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="Search title, artist, alias, or ID..."
                  className="w-full min-h-[42px] pl-10 pr-9 bg-[#151A16] border border-[#262F28] focus:border-[#2AC769]/75 rounded-xl text-base sm:text-sm text-[#EDF2EE] placeholder:text-[#667369] focus:outline-none"
                />
                {searchFilter && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearchFilter('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7C897F] hover:text-[#EDF2EE] p-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <select
                  aria-label="Filter by track status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                  className="min-h-[42px] px-3 bg-[#151A16] border border-[#262F28] rounded-xl text-xs text-[#EDF2EE] focus:outline-none focus:border-[#2AC769]/75"
                >
                  <option value="all">Status: All</option>
                  <option value="active">Active Only</option>
                  <option value="hidden">Hidden Only</option>
                  <option value="custom-hook">Custom Hook Offset</option>
                  <option value="no-aliases">No Aliases</option>
                  <option value="missing-preview">Missing Audio Preview</option>
                  <option value="missing-artwork">Missing Artwork</option>
                </select>

                <select
                  aria-label="Sort catalog"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortKey)}
                  className="min-h-[42px] px-3 bg-[#151A16] border border-[#262F28] rounded-xl text-xs text-[#EDF2EE] focus:outline-none focus:border-[#2AC769]/75"
                >
                  <option value="default">Sort: Catalog Order</option>
                  <option value="title-asc">Sort: Title A–Z</option>
                  <option value="artist-asc">Sort: Artist A–Z</option>
                  <option value="year-desc">Sort: Year (Newest)</option>
                  <option value="year-asc">Sort: Year (Oldest)</option>
                  <option value="tier">Sort: Popularity Tier</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
                {FILTER_GENRES.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGenreFilter(g)}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      genreFilter === g
                        ? 'bg-[#EDF2EE] text-[#0A0D0B] font-semibold'
                        : 'bg-[#151A16] text-[#94A097] border border-[#262F28] hover:text-[#EDF2EE]'
                    }`}
                  >
                    {g}{' '}
                    <span className="font-mono tabular-nums opacity-70 ml-1">
                      {catalogMetrics.genreCounts[g]}
                    </span>
                  </button>
                ))}
              </div>

              {(searchFilter ||
                genreFilter !== 'All' ||
                difficultyFilter !== 'all' ||
                statusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchFilter('');
                    setGenreFilter('All');
                    setDifficultyFilter('all');
                    setStatusFilter('all');
                  }}
                  className="text-xs text-[#3CE07E] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Reset filters
                </button>
              )}
            </div>
          </div>

          {/* Bulk Selection Action Bar */}
          {selectedIds.size > 0 && (
            <div className="bg-[#1A221C] border border-[#2AC769]/50 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-xs">
                <span className="font-mono font-semibold tabular-nums text-[#3CE07E]">
                  {selectedIds.size} selected
                </span>
                <button
                  type="button"
                  onClick={toggleSelectAllFiltered}
                  className="text-[#C8D3CA] hover:text-[#EDF2EE] underline cursor-pointer"
                >
                  {allFilteredSelected
                    ? 'Deselect all'
                    : `Select all ${filteredSongs.length} filtered`}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className="text-[#94A097] hover:text-[#EDF2EE] cursor-pointer"
                >
                  Clear
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-[#94A097]">Set Tier:</span>
                {SONG_DIFFICULTIES.map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    disabled={bulkBusy}
                    onClick={() =>
                      void handleBulkUpdate(
                        (s) => ({ ...s, difficulty: tier }),
                        `Tier → ${DIFFICULTY_CONFIGS[tier].label}`,
                      )
                    }
                    className="min-h-[32px] px-2.5 rounded-lg bg-[#0A0D0B] hover:bg-[#242D26] border border-[#273029] text-xs font-medium text-[#EDF2EE] cursor-pointer disabled:opacity-50"
                  >
                    {DIFFICULTY_SHORT_LABELS[tier]}
                  </button>
                ))}

                <div className="flex items-center gap-1 ml-1">
                  <select
                    aria-label="Bulk genre target"
                    value={bulkGenreTarget}
                    onChange={(e) => setBulkGenreTarget(e.target.value as SongGenre)}
                    className="min-h-[32px] px-2 rounded-lg bg-[#0A0D0B] border border-[#273029] text-xs text-[#EDF2EE]"
                  >
                    {SONG_GENRES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() =>
                      void handleBulkUpdate(
                        (s) => ({ ...s, genre: bulkGenreTarget }),
                        `Genre → ${bulkGenreTarget}`,
                      )
                    }
                    className="min-h-[32px] px-2.5 rounded-lg bg-[#0A0D0B] hover:bg-[#242D26] border border-[#273029] text-xs font-medium text-[#EDF2EE] cursor-pointer disabled:opacity-50"
                  >
                    Set Genre
                  </button>
                </div>

                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    void handleBulkUpdate(
                      (s) => ({ ...s, active: true }),
                      'Activated',
                    )
                  }
                  className="min-h-[32px] px-2.5 rounded-lg bg-[#2AC769]/15 hover:bg-[#2AC769]/25 border border-[#2AC769]/40 text-xs font-medium text-[#3CE07E] cursor-pointer disabled:opacity-50"
                >
                  Activate
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() =>
                    void handleBulkUpdate(
                      (s) => ({ ...s, active: false }),
                      'Hidden',
                    )
                  }
                  className="min-h-[32px] px-2.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/35 text-xs font-medium text-rose-300 cursor-pointer disabled:opacity-50"
                >
                  Hide
                </button>
              </div>
            </div>
          )}

          {/* High-Density Tracklist Table with Inline Quick Controls */}
          <div className="bg-[#151A16] border border-[#262F28] rounded-xl overflow-hidden">
            <div className="hidden md:grid grid-cols-[36px_40px_1fr_152px_138px_56px_68px_136px] gap-2.5 px-4 py-2.5 border-b border-[#222A24] text-[11px] font-medium text-[#7C897F] items-center">
              <input
                type="checkbox"
                checked={allFilteredSelected}
                onChange={toggleSelectAllFiltered}
                aria-label="Select all filtered tracks"
                className="w-4 h-4 accent-[#2AC769] cursor-pointer"
              />
              <span>#</span>
              <span>Track</span>
              <span>Genre</span>
              <span>Popularity Tier</span>
              <span className="text-right">Year</span>
              <span className="text-right">Hook</span>
              <span className="text-right">Actions</span>
            </div>

            {visibleSongs.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm text-[#94A097]">
                  No tracks match your current filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchFilter('');
                    setGenreFilter('All');
                    setDifficultyFilter('all');
                    setStatusFilter('all');
                  }}
                  className="min-h-[38px] px-4 rounded-xl bg-[#1C221D] hover:bg-[#242D26] border border-[#273029] text-xs font-medium text-[#EDF2EE] cursor-pointer"
                >
                  Show All Tracks
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#202721]">
                {visibleSongs.map((song, idx) => {
                  const globalIdx = showAllRows ? idx : safePage * PAGE_SIZE + idx;
                  const previewKey = `lib-${song.id}`;
                  const isAuditioning = playingPreviewKey === previewKey;
                  const isSeedOnly = seedIdSet.has(song.id);
                  const isChecked = selectedIds.has(song.id);
                  const isSavingRow = inlineSavingId === song.id;

                  return (
                    <div
                      key={song.id}
                      className={`px-3.5 sm:px-4 py-2.5 flex flex-col md:grid md:grid-cols-[36px_40px_1fr_152px_138px_56px_68px_136px] md:items-center gap-2.5 hover:bg-[#1B211C] transition-colors ${
                        song.active === false ? 'opacity-55' : ''
                      } ${isChecked ? 'bg-[#19221B]' : ''}`}
                    >
                      {/* Checkbox (Desktop) */}
                      <div className="hidden md:flex items-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectOne(song.id)}
                          aria-label={`Select ${song.title}`}
                          className="w-4 h-4 accent-[#2AC769] cursor-pointer"
                        />
                      </div>

                      {/* Play / Track Index (Desktop) */}
                      <div className="hidden md:flex items-center justify-center">
                        <button
                          type="button"
                          aria-label={
                            isAuditioning ? 'Pause preview' : `Play ${song.title}`
                          }
                          onClick={() =>
                            void toggleAudition(
                              previewKey,
                              song,
                              song.startOffsetSec ?? 0,
                            )
                          }
                          className="w-8 h-8 rounded-full hover:bg-[#242D26] flex items-center justify-center text-[#94A097] hover:text-[#3CE07E] cursor-pointer"
                        >
                          {isAuditioning ? (
                            <PauseGlyph className="w-4 h-4 text-[#3CE07E]" />
                          ) : (
                            <span className="font-mono text-xs tabular-nums">
                              {globalIdx + 1}
                            </span>
                          )}
                        </button>
                      </div>

                      {/* Track Info + Mobile Controls */}
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectOne(song.id)}
                          aria-label={`Select ${song.title}`}
                          className="md:hidden w-4 h-4 accent-[#2AC769] shrink-0 cursor-pointer"
                        />
                        <button
                          type="button"
                          aria-label={
                            isAuditioning ? 'Pause preview' : `Play ${song.title}`
                          }
                          onClick={() =>
                            void toggleAudition(
                              previewKey,
                              song,
                              song.startOffsetSec ?? 0,
                            )
                          }
                          className="md:hidden w-9 h-9 rounded-full bg-[#1C221D] text-[#3CE07E] flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          {isAuditioning ? (
                            <PauseGlyph className="w-4 h-4" />
                          ) : (
                            <PlayGlyph className="w-4 h-4 ml-0.5" />
                          )}
                        </button>

                        <div className="w-10 h-10 rounded-md bg-[#0A0D0B] overflow-hidden shrink-0 flex items-center justify-center">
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

                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-[#EDF2EE] truncate">
                            {song.title}
                          </div>
                          <div className="text-xs text-[#94A097] truncate">
                            {song.artist}
                            {song.aliases.length > 0 && (
                              <span className="hidden md:inline text-[#667369] font-mono text-[11px] tabular-nums">
                                {' · '}
                                {song.aliases.length} aliases
                              </span>
                            )}
                            <span className="md:hidden font-mono tabular-nums">
                              {' · '}
                              {song.genre} · {song.releaseYear}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Inline Genre Selector */}
                      <div className="flex items-center justify-between md:block gap-2">
                        <select
                          aria-label={`Genre for ${song.title}`}
                          disabled={isSavingRow}
                          value={song.genre}
                          onChange={(e) => {
                            const nextGenre = e.target.value as SongGenre;
                            void handleQuickPatchSong(
                              song,
                              { genre: nextGenre },
                              `${song.title} genre set to ${nextGenre}.`,
                            );
                          }}
                          className="w-full md:w-[146px] min-h-[34px] px-2 rounded-lg bg-[#0A0D0B] border border-[#252E27] hover:border-[#2AC769]/50 text-xs text-[#C8D3CA] focus:outline-none cursor-pointer disabled:opacity-50"
                        >
                          {SONG_GENRES.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>

                        {/* Mobile Tier Quick Switcher */}
                        <div className="flex md:hidden items-center bg-[#0A0D0B] border border-[#252E27] rounded-lg p-0.5 shrink-0">
                          {SONG_DIFFICULTIES.map((tier) => {
                            const active = (song.difficulty || 'medium') === tier;
                            return (
                              <button
                                key={tier}
                                type="button"
                                disabled={isSavingRow}
                                onClick={() => {
                                  if (!active) {
                                    void handleQuickPatchSong(
                                      song,
                                      { difficulty: tier },
                                      `${song.title} tier → ${DIFFICULTY_SHORT_LABELS[tier]}.`,
                                    );
                                  }
                                }}
                                className={`min-h-[30px] px-2 rounded-md text-[11px] font-medium cursor-pointer ${
                                  active
                                    ? tier === 'easy'
                                      ? 'bg-[#2AC769] text-[#07110A] font-semibold'
                                      : tier === 'hard'
                                        ? 'bg-rose-500 text-white font-semibold'
                                        : 'bg-amber-400 text-[#07110A] font-semibold'
                                    : 'text-[#94A097]'
                                }`}
                              >
                                {tier[0].toUpperCase()}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Desktop Inline 1-Click Popularity Tier Selector */}
                      <div className="hidden md:inline-flex items-center bg-[#0A0D0B] border border-[#252E27] rounded-lg p-0.5 w-fit">
                        {SONG_DIFFICULTIES.map((tier) => {
                          const active = (song.difficulty || 'medium') === tier;
                          return (
                            <button
                              key={tier}
                              type="button"
                              disabled={isSavingRow}
                              onClick={() => {
                                if (!active) {
                                  void handleQuickPatchSong(
                                    song,
                                    { difficulty: tier },
                                    `${song.title} tier → ${DIFFICULTY_SHORT_LABELS[tier]}.`,
                                  );
                                }
                              }}
                              className={`min-h-[28px] px-2 rounded-md text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                                active
                                  ? tier === 'easy'
                                    ? 'bg-[#2AC769]/20 text-[#3CE07E] font-semibold'
                                    : tier === 'hard'
                                      ? 'bg-rose-500/20 text-rose-300 font-semibold'
                                      : 'bg-amber-500/20 text-amber-300 font-semibold'
                                  : 'text-[#7C897F] hover:text-[#EDF2EE]'
                              }`}
                            >
                              {DIFFICULTY_SHORT_LABELS[tier]}
                            </button>
                          );
                        })}
                      </div>

                      {/* Year */}
                      <div className="hidden md:block text-right font-mono text-xs tabular-nums text-[#94A097]">
                        {song.releaseYear}
                      </div>

                      {/* Hook Offset Button */}
                      <div className="hidden md:flex justify-end">
                        <button
                          type="button"
                          onClick={() => openEditTrack(song)}
                          title="Click to adjust snippet hook start offset"
                          className={`font-mono text-xs tabular-nums hover:underline cursor-pointer ${
                            song.startOffsetSec && song.startOffsetSec > 0
                              ? 'text-[#3CE07E]'
                              : 'text-[#7C897F]'
                          }`}
                        >
                          {song.startOffsetSec && song.startOffsetSec > 0
                            ? `${song.startOffsetSec}s`
                            : 'Auto'}
                        </button>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={isSavingRow}
                          onClick={() =>
                            void handleQuickPatchSong(
                              song,
                              { active: song.active === false },
                              `${song.title} is now ${song.active === false ? 'active' : 'hidden'}.`,
                            )
                          }
                          className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-medium border cursor-pointer disabled:opacity-50 ${
                            song.active === false
                              ? 'bg-[#0A0D0B] border-[#273029] text-[#94A097]'
                              : 'bg-[#2AC769]/10 border-[#2AC769]/35 text-[#3CE07E]'
                          }`}
                        >
                          {song.active === false ? 'Hidden' : 'Active'}
                        </button>
                        <button
                          type="button"
                          aria-label={`Edit ${song.title}`}
                          onClick={() => openEditTrack(song)}
                          className="min-h-[34px] min-w-[34px] rounded-lg bg-[#1C221D] hover:bg-[#242D26] text-[#C8D3CA] flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {!isSeedOnly &&
                          (confirmDeleteId === song.id ? (
                            <button
                              type="button"
                              onClick={() => void handleDeleteSong(song)}
                              className="min-h-[34px] px-2 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[11px] font-semibold cursor-pointer"
                            >
                              Confirm
                            </button>
                          ) : (
                            <button
                              type="button"
                              aria-label={`Delete ${song.title}`}
                              onClick={() => setConfirmDeleteId(song.id)}
                              className="min-h-[34px] min-w-[34px] rounded-lg bg-[#1C221D] hover:bg-rose-500/15 text-[#94A097] hover:text-rose-300 flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pagination Footer */}
            {filteredSongs.length > PAGE_SIZE && (
              <div className="px-4 py-3 border-t border-[#222A24] flex flex-wrap items-center justify-between gap-3 text-xs text-[#94A097]">
                <span className="font-mono tabular-nums">
                  Showing{' '}
                  {showAllRows
                    ? `1–${filteredSongs.length}`
                    : `${safePage * PAGE_SIZE + 1}–${Math.min((safePage + 1) * PAGE_SIZE, filteredSongs.length)}`}{' '}
                  of {filteredSongs.length}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAllRows((v) => !v)}
                    className="min-h-[34px] px-3 rounded-lg bg-[#1C221D] hover:bg-[#242D26] text-xs text-[#C8D3CA] cursor-pointer"
                  >
                    {showAllRows ? `Paginate (${PAGE_SIZE}/page)` : 'Show All'}
                  </button>

                  {!showAllRows && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={safePage === 0}
                        aria-label="Previous page"
                        onClick={() => setPage((p) => Math.max(0, p - 1))}
                        className="min-h-[34px] min-w-[34px] rounded-lg bg-[#1C221D] hover:bg-[#242D26] text-[#C8D3CA] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="font-mono tabular-nums px-2">
                        {safePage + 1}/{totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages - 1}
                        aria-label="Next page"
                        onClick={() =>
                          setPage((p) => Math.min(totalPages - 1, p + 1))
                        }
                        className="min-h-[34px] min-w-[34px] rounded-lg bg-[#1C221D] hover:bg-[#242D26] text-[#C8D3CA] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: DAILY LINEUP CURATOR */}
      {tab === 'daily' && (
        <DailyCuratorPanel
          dailyDateKey={dailyDateKey}
          scheduleDate={scheduleDate}
          setScheduleDate={setScheduleDate}
          scheduleSongIds={scheduleSongIds}
          setScheduleSongIds={setScheduleSongIds}
          scheduleNote={scheduleNote}
          setScheduleNote={setScheduleNote}
          savedSchedules={savedSchedules}
          allCatalogSongs={allCatalogSongs}
          catalog={catalog}
          savingSchedule={savingSchedule}
          onSaveDailySchedule={() => void handleSaveDailySchedule()}
          onResetDailySchedule={(target) => void handleResetDailySchedule(target)}
          playingPreviewKey={playingPreviewKey}
          onToggleAudition={(k, s, startSec) =>
            void toggleAudition(k, s, startSec)
          }
        />
      )}

      {/* TAB 3: CATALOG HEALTH & DISTRIBUTION MATRIX */}
      {tab === 'health' && (
        <div className="space-y-5">
          {/* Distribution Matrix (Genre × Popularity Tier) */}
          <div className="bg-[#151A16] border border-[#262F28] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#222A24] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#EDF2EE]">
                  Unlimited &amp; Catalog Balance Matrix
                </h2>
                <p className="text-xs text-[#7C897F]">
                  Click any cell to open those exact tracks in Catalog Library.
                </p>
              </div>
              <span className="font-mono text-xs tabular-nums text-[#3CE07E]">
                {catalogMetrics.activeCount} Playable Tracks
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#222A24] text-[11px] font-medium text-[#7C897F]">
                    <th className="py-2.5 px-4">Genre</th>
                    <th className="py-2.5 px-4 text-right">Easy</th>
                    <th className="py-2.5 px-4 text-right">Medium</th>
                    <th className="py-2.5 px-4 text-right">Hard</th>
                    <th className="py-2.5 px-4 text-right">Hidden</th>
                    <th className="py-2.5 px-4 text-right">Active Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#202721] text-xs">
                  {catalogMetrics.matrix.map((row) => (
                    <tr key={row.genre} className="hover:bg-[#1B211C]">
                      <td className="py-3 px-4 font-medium text-[#EDF2EE]">
                        <button
                          type="button"
                          onClick={() =>
                            jumpToLibraryFilter({ genre: row.genre, status: 'active' })
                          }
                          className="hover:text-[#3CE07E] cursor-pointer text-left"
                        >
                          {row.genre}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <button
                          type="button"
                          onClick={() =>
                            jumpToLibraryFilter({
                              genre: row.genre,
                              difficulty: 'easy',
                              status: 'active',
                            })
                          }
                          className="text-[#3CE07E] hover:underline cursor-pointer"
                        >
                          {row.easy}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <button
                          type="button"
                          onClick={() =>
                            jumpToLibraryFilter({
                              genre: row.genre,
                              difficulty: 'medium',
                              status: 'active',
                            })
                          }
                          className="text-amber-300 hover:underline cursor-pointer"
                        >
                          {row.medium}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        <button
                          type="button"
                          onClick={() =>
                            jumpToLibraryFilter({
                              genre: row.genre,
                              difficulty: 'hard',
                              status: 'active',
                            })
                          }
                          className="text-rose-300 hover:underline cursor-pointer"
                        >
                          {row.hard}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#7C897F]">
                        <button
                          type="button"
                          onClick={() =>
                            jumpToLibraryFilter({
                              genre: row.genre,
                              status: 'hidden',
                            })
                          }
                          className="hover:underline cursor-pointer"
                        >
                          {row.hidden}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-[#EDF2EE]">
                        {row.totalActive}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[#0A0D0B] font-semibold text-xs border-t border-[#262F28]">
                    <td className="py-3 px-4 text-[#C8D3CA]">All Genres</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#3CE07E]">
                      {catalogMetrics.easyCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-300">
                      {catalogMetrics.mediumCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-rose-300">
                      {catalogMetrics.hardCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#94A097]">
                      {catalogMetrics.hiddenCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#EDF2EE]">
                      {catalogMetrics.activeCount}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Diagnostic Checks */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                label: 'Custom Hook Offsets',
                value: catalogMetrics.customHookCount,
                hint: 'Tracks starting past 0s intro',
                status: 'custom-hook' as StatusFilter,
                ok: true,
              },
              {
                label: 'Missing Audio URL',
                value: catalogMetrics.missingPreviewCount,
                hint: 'No direct preview or iTunes ID',
                status: 'missing-preview' as StatusFilter,
                ok: catalogMetrics.missingPreviewCount === 0,
              },
              {
                label: 'Missing Cover Art',
                value: catalogMetrics.missingArtworkCount,
                hint: 'Uses fallback Songless emblem',
                status: 'missing-artwork' as StatusFilter,
                ok: catalogMetrics.missingArtworkCount === 0,
              },
              {
                label: 'No Romanized Aliases',
                value: catalogMetrics.noAliasesCount,
                hint: 'Tracks without alternate spellings',
                status: 'no-aliases' as StatusFilter,
                ok: catalogMetrics.noAliasesCount === 0,
              },
            ].map((diag) => (
              <button
                key={diag.label}
                type="button"
                onClick={() => jumpToLibraryFilter({ status: diag.status })}
                className="text-left bg-[#151A16] hover:bg-[#1B211C] border border-[#262F28] rounded-xl p-4 space-y-1 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#94A097]">{diag.label}</span>
                  {diag.ok && <Check className="w-3.5 h-3.5 text-[#3CE07E]" />}
                </div>
                <div className="font-mono text-2xl font-bold tabular-nums text-[#EDF2EE]">
                  {diag.value}
                </div>
                <div className="text-[11px] text-[#7C897F]">{diag.hint}</div>
              </button>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
