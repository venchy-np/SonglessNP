import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  Database,
  LogIn,
  Pencil,
  Plus,
  Search,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BrandPulseIcon,
  PauseGlyph,
  PlayGlyph,
} from '../components/icons/SonglessIcons.tsx';
import { buildAudioProxyUrl } from '../components/game/AudioSnippetPlayer.tsx';
import { useSongless } from '../context/SonglessContext.tsx';
import {
  isAllowedDirectAudioUrl,
  isApiBackendAvailable,
  resolveItunesSongMeta,
} from '../utils/itunesClient.ts';
import { NEPALI_CATALOG_SEED } from '../data/nepaliCatalogSeed.ts';
import { backend } from '../services/backend/index.ts';
import type {
  DailySchedule,
  GenreCategory,
  ItunesTrackCandidate,
  NepaliSong,
  SongGenre,
} from '../types/songless.ts';
import { DAILY_SONG_COUNT } from '../types/songless.ts';

type AdminTab = 'catalog' | 'daily';

const SONG_GENRES: SongGenre[] = [
  'Indie & Acoustic',
  'Rock & Folk',
  'Pop & Evergreen',
  'Hip-Hop & Rap',
];

const FILTER_GENRES: GenreCategory[] = ['All', ...SONG_GENRES];

function slugifyId(title: string): string {
  const clean = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return `np-${clean || 'track'}-${Math.random().toString(36).slice(2, 6)}`;
}

function getNextKathmanduDate(baseDateKey: string, offsetDays: number): string {
  const [y, m, d] = baseDateKey.split('-').map(Number);
  if (!y || !m || !d) return baseDateKey;
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

interface SongDraft {
  id: string;
  title: string;
  artist: string;
  genre: SongGenre;
  releaseYear: number;
  aliasesText: string;
  searchQuery: string;
  previewUrl: string;
  artworkUrl: string;
  startOffsetSec: number;
  active: boolean;
  isEditingExisting: boolean;
}

function createEmptyDraft(): SongDraft {
  return {
    id: '',
    title: '',
    artist: '',
    genre: 'Indie & Acoustic',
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

  // Editor & iTunes live search state
  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState<SongDraft>(() => createEmptyDraft());
  const [itunesQuery, setItunesQuery] = useState('');
  const [itunesResults, setItunesResults] = useState<ItunesTrackCandidate[]>([]);
  const [itunesLoading, setItunesLoading] = useState(false);
  const [savingTrack, setSavingTrack] = useState(false);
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
  const [dailyPickerQuery, setDailyPickerQuery] = useState('');
  const [savingSchedule, setSavingSchedule] = useState(false);

  // Single shared audio audition player for the studio
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingPreviewKey, setPlayingPreviewKey] = useState<string | null>(null);

  const stopAudition = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
    }
    setPlayingPreviewKey(null);
  }, []);

  useEffect(() => {
    return () => {
      stopAudition();
    };
  }, [stopAudition]);

  const toggleAudition = async (
    key: string,
    song: {
      id: string;
      previewUrl?: string | null;
      itunesTrackId?: string;
      searchQuery?: string;
    },
    startSec = 0,
  ) => {
    if (playingPreviewKey === key) {
      stopAudition();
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

    if (!url) return;

    const audio = new Audio(url);
    audioRef.current = audio;
    setPlayingPreviewKey(key);
    audio.onended = () => setPlayingPreviewKey(null);
    audio.onerror = () => setPlayingPreviewKey(null);
    audio.onloadedmetadata = () => {
      if (startSec > 0 && startSec < (audio.duration || 30) - 1) {
        audio.currentTime = startSec;
      }
    };
    void audio.play().catch(() => {
      setPlayingPreviewKey(null);
    });
  };

  const loadSchedules = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const list = await backend.catalog.listDailySchedules(30);
      setSavedSchedules(list);
    } catch {
      // Handled by handleFirestoreError logging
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

  const filteredSongs = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    return allCatalogSongs.filter((song) => {
      if (genreFilter !== 'All' && song.genre !== genreFilter) return false;
      if (!q) return true;
      return (
        song.title.toLowerCase().includes(q) ||
        song.artist.toLowerCase().includes(q) ||
        song.id.toLowerCase().includes(q)
      );
    });
  }, [allCatalogSongs, genreFilter, searchFilter]);

  const dailyPickerPool = useMemo(() => {
    const q = dailyPickerQuery.trim().toLowerCase();
    return catalog.filter((song) => {
      if (scheduleSongIds.includes(song.id)) return false;
      if (!q) return true;
      return (
        song.title.toLowerCase().includes(q) ||
        song.artist.toLowerCase().includes(q) ||
        song.genre.toLowerCase().includes(q)
      );
    });
  }, [catalog, dailyPickerQuery, scheduleSongIds]);

  const activeCount = useMemo(
    () => allCatalogSongs.filter((s) => s.active !== false).length,
    [allCatalogSongs],
  );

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
          if (!item.previewUrl) continue;
          const key = item.previewUrl;
          if (seen.has(key)) continue;
          seen.add(key);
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
    setDraft((prev) => ({
      ...prev,
      id: prev.isEditingExisting ? prev.id : slugifyId(c.title),
      title: c.title,
      artist: c.artist,
      releaseYear: c.releaseYear,
      searchQuery: `${c.title} ${c.artist}`,
      previewUrl: c.previewUrl,
      artworkUrl: c.artworkUrl,
    }));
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
  };

  const handleSaveSong = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim() || !draft.artist.trim()) {
      setStatusBanner({ type: 'err', text: 'Track title and artist are required.' });
      return;
    }

    const finalId = (draft.id.trim() || slugifyId(draft.title))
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
        releaseYear: Number(draft.releaseYear) || new Date().getFullYear(),
        aliases,
        searchQuery: draft.searchQuery.trim() || `${draft.title} ${draft.artist}`,
        previewUrl: draft.previewUrl.trim() || null,
        artworkUrl: draft.artworkUrl.trim() || null,
        startOffsetSec: Number(draft.startOffsetSec) || 0,
        active: draft.active,
      });
      await refreshCatalog();
      setEditorOpen(false);
      setStatusBanner({
        type: 'ok',
        text: `Saved "${draft.title.trim()}" to Firestore catalog.`,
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

  const handleToggleSongActive = async (song: NepaliSong) => {
    try {
      await backend.catalog.saveSong({
        ...song,
        active: song.active === false,
      });
      await refreshCatalog();
      setStatusBanner({
        type: 'ok',
        text: `${song.title} is now ${song.active === false ? 'active' : 'hidden'}.`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update track.',
      });
    }
  };

  const handleDeleteSong = async (song: NepaliSong) => {
    try {
      await backend.catalog.deleteSong(song.id);
      setConfirmDeleteId(null);
      await refreshCatalog();
      setStatusBanner({
        type: 'ok',
        text: `Removed "${song.title}" from Firestore overrides.`,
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

  const handleFillRandomFive = () => {
    const pool = [...catalog];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    setScheduleSongIds(pool.slice(0, DAILY_SONG_COUNT).map((s) => s.id));
  };

  const moveScheduleSlot = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= scheduleSongIds.length) return;
    const next = [...scheduleSongIds];
    [next[index], next[target]] = [next[target], next[index]];
    setScheduleSongIds(next);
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

  const handleResetDailySchedule = async () => {
    if (!scheduleDate) return;
    setSavingSchedule(true);
    try {
      await backend.catalog.deleteDailySchedule(scheduleDate);
      await Promise.all([loadSchedules(), refreshCatalog()]);
      setScheduleSongIds([]);
      setScheduleNote('');
      setStatusBanner({
        type: 'ok',
        text: `Cleared custom lineup for ${scheduleDate}; reverted to automatic daily rotation.`,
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

  if (!authReady) {
    return (
      <main className="max-w-5xl mx-auto px-3.5 sm:px-6 pt-8 pb-28">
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
            <h1 className="text-xl font-bold text-[#EDF2EE]">
              SonglessNP Studio
            </h1>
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
    <main className="max-w-5xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6 pb-28 space-y-6">
      {/* Studio Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#222A24] pb-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#EDF2EE]">
            SonglessNP Studio
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#94A097]">
            <span className="font-mono tabular-nums text-[#3CE07E]">
              {activeCount} Active Tracks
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
            disabled={seeding}
            onClick={() => void handleSyncSeedCatalog()}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#151A16] hover:bg-[#1C221D] border border-[#273029] text-xs font-medium text-[#C8D3CA] flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Database className="w-3.5 h-3.5 text-[#2AC769]" />
            <span>{seeding ? 'Syncing...' : 'Sync Seed to Firestore'}</span>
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
      </div>

      {/* Mode Switch Tabs */}
      <div className="flex items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Studio workspace tabs"
          className="inline-flex items-center gap-1 p-1 bg-[#151A16] border border-[#262F28] rounded-xl"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'catalog'}
            onClick={() => setTab('catalog')}
            className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'catalog'
                ? 'bg-[#222923] text-[#EDF2EE]'
                : 'text-[#94A097] hover:text-[#EDF2EE]'
            }`}
          >
            Catalog Library
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'daily'}
            onClick={() => setTab('daily')}
            className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
              tab === 'daily'
                ? 'bg-[#222923] text-[#EDF2EE]'
                : 'text-[#94A097] hover:text-[#EDF2EE]'
            }`}
          >
            Daily Curator
          </button>
        </div>

        {playingPreviewKey && (
          <button
            type="button"
            onClick={stopAudition}
            className="min-h-[36px] px-3 py-1 rounded-lg bg-[#151A16] border border-[#2AC769]/40 text-xs text-[#3CE07E] flex items-center gap-1.5 cursor-pointer"
          >
            <PauseGlyph className="w-3.5 h-3.5" />
            <span>Stop Preview</span>
          </button>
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

      {/* TAB 1: CATALOG LIBRARY + ITUNES SEARCH */}
      {tab === 'catalog' && (
        <div className="space-y-5">
          {editorOpen && (
            <section className="bg-[#151A16] border border-[#28322A] rounded-xl p-4 sm:p-5 space-y-5">
              <div className="flex items-center justify-between gap-3 border-b border-[#222A24] pb-3">
                <h2 className="text-base font-bold text-[#EDF2EE]">
                  {draft.isEditingExisting ? 'Edit Track' : 'Add Nepali Track via iTunes'}
                </h2>
                <button
                  type="button"
                  aria-label="Close track editor"
                  onClick={() => setEditorOpen(false)}
                  className="min-h-[36px] min-w-[36px] rounded-lg text-[#94A097] hover:text-[#EDF2EE] hover:bg-[#1C221D] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Live iTunes Search Bar */}
              <div className="space-y-3">
                <form onSubmit={(e) => void handleItunesSearch(e)} className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[#727F75] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={itunesQuery}
                      onChange={(e) => setItunesQuery(e.target.value)}
                      placeholder="Search iTunes for Nepali track or artist (e.g. Sajjan Raj Vaidya)..."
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
                  <div className="bg-[#0A0D0B] border border-[#232B25] rounded-xl divide-y divide-[#1C221D] max-h-72 overflow-y-auto">
                    {itunesResults.map((cand) => {
                      const previewKey = `itunes-${cand.trackId}`;
                      const isAuditioning = playingPreviewKey === previewKey;
                      const previewSong = {
                        id: `preview-${cand.trackId}`,
                        previewUrl: cand.previewUrl,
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
                              <div className="text-xs text-[#94A097] truncate">
                                {cand.artist} · {cand.releaseYear}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              aria-label={isAuditioning ? 'Pause preview' : 'Preview audio'}
                              onClick={() => void toggleAudition(previewKey, previewSong)}
                              className="min-h-[36px] min-w-[36px] rounded-full bg-[#1C221D] hover:bg-[#242D26] text-[#EDF2EE] flex items-center justify-center cursor-pointer"
                            >
                              {isAuditioning ? (
                                <PauseGlyph className="w-4 h-4 text-[#3CE07E]" />
                              ) : (
                                <PlayGlyph className="w-4 h-4 ml-0.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => applyItunesCandidate(cand)}
                              className="min-h-[36px] px-3 rounded-lg bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] text-xs font-semibold cursor-pointer"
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
              <form onSubmit={(e) => void handleSaveSong(e)} className="space-y-4">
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
                    <label className="space-y-1.5 text-xs text-[#94A097]">
                      <span>Hook Start (sec, 0=Auto)</span>
                      <input
                        type="number"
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
                        className="w-full min-h-[42px] px-3 bg-[#0A0D0B] border border-[#273029] rounded-xl font-mono tabular-nums text-base sm:text-sm text-[#EDF2EE] focus:outline-none focus:border-[#2AC769]/75"
                      />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <label className="space-y-1.5 text-xs text-[#94A097]">
                    <span>Accepted Aliases (comma separated)</span>
                    <input
                      type="text"
                      value={draft.aliasesText}
                      onChange={(e) =>
                        setDraft({ ...draft, aliasesText: e.target.value })
                      }
                      placeholder="e.g. chithi bhitra, chitthi bhitra"
                      className="w-full min-h-[42px] px-3 bg-[#0A0D0B] border border-[#273029] rounded-xl text-base sm:text-sm text-[#EDF2EE] placeholder:text-[#5B685E] focus:outline-none focus:border-[#2AC769]/75"
                    />
                  </label>
                  <label className="space-y-1.5 text-xs text-[#94A097]">
                    <span>iTunes Search Query</span>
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

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#222A24]">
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

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditorOpen(false)}
                      className="min-h-[42px] px-4 rounded-xl bg-[#1B211C] hover:bg-[#222923] border border-[#273029] text-xs font-medium text-[#C8D3CA] cursor-pointer"
                    >
                      Cancel
                    </button>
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
          )}

          {/* Library Filter Strip */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#727F75] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                placeholder="Filter library by title, artist, or ID..."
                className="w-full min-h-[42px] pl-10 pr-3.5 bg-[#151A16] border border-[#262F28] focus:border-[#2AC769]/75 rounded-xl text-base sm:text-sm text-[#EDF2EE] placeholder:text-[#667369] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
              {FILTER_GENRES.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGenreFilter(g)}
                  className={`min-h-[38px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    genreFilter === g
                      ? 'bg-[#EDF2EE] text-[#0A0D0B] font-semibold'
                      : 'bg-[#151A16] text-[#94A097] border border-[#262F28] hover:text-[#EDF2EE]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          {/* Spotify-Style Tracklist Table */}
          <div className="bg-[#151A16] border border-[#262F28] rounded-xl overflow-hidden">
            <div className="hidden md:grid grid-cols-[44px_1fr_150px_70px_88px_132px] gap-3 px-4 py-2.5 border-b border-[#222A24] text-[11px] font-medium text-[#7C897F]">
              <span>#</span>
              <span>Track</span>
              <span>Genre</span>
              <span className="text-right">Year</span>
              <span className="text-right">Hook</span>
              <span className="text-right">Actions</span>
            </div>

            {filteredSongs.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#94A097]">
                No tracks match your filter.
              </div>
            ) : (
              <div className="divide-y divide-[#202721]">
                {filteredSongs.map((song, idx) => {
                  const previewKey = `lib-${song.id}`;
                  const isAuditioning = playingPreviewKey === previewKey;
                  const isSeedOnly = seedIdSet.has(song.id);

                  return (
                    <div
                      key={song.id}
                      className={`px-3.5 sm:px-4 py-2.5 flex flex-col md:grid md:grid-cols-[44px_1fr_150px_70px_88px_132px] md:items-center gap-2.5 md:gap-3 hover:bg-[#1B211C] transition-colors ${
                        song.active === false ? 'opacity-55' : ''
                      }`}
                    >
                      <div className="hidden md:flex items-center justify-center">
                        <button
                          type="button"
                          aria-label={isAuditioning ? 'Pause preview' : `Play ${song.title}`}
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
                              {idx + 1}
                            </span>
                          )}
                        </button>
                      </div>

                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          aria-label={isAuditioning ? 'Pause preview' : `Play ${song.title}`}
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

                        <div className="w-10 h-10 rounded-md bg-[#1C221D] overflow-hidden shrink-0 flex items-center justify-center">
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
                            <span className="md:hidden">
                              {' · '}
                              {song.genre} · {song.releaseYear}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="hidden md:block text-xs text-[#94A097] truncate">
                        {song.genre}
                      </div>

                      <div className="hidden md:block text-right font-mono text-xs tabular-nums text-[#94A097]">
                        {song.releaseYear}
                      </div>

                      <div className="hidden md:block text-right font-mono text-xs tabular-nums text-[#94A097]">
                        {song.startOffsetSec && song.startOffsetSec > 0
                          ? `${song.startOffsetSec}s`
                          : 'Auto'}
                      </div>

                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleSongActive(song)}
                          className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-medium border cursor-pointer ${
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
                              Delete?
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
          </div>
        </div>
      )}

      {/* TAB 2: DAILY LINEUP CURATOR */}
      {tab === 'daily' && (
        <div className="space-y-6">
          <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="flex flex-wrap items-end gap-2.5">
                <label className="space-y-1.5 text-xs text-[#94A097]">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#2AC769]" />
                    <span>Kathmandu Date (NPT)</span>
                  </span>
                  <input
                    type="date"
                    value={scheduleDate}
                    onChange={(e) => setScheduleDate(e.target.value)}
                    className="min-h-[42px] px-3 bg-[#0A0D0B] border border-[#273029] rounded-xl font-mono text-sm text-[#EDF2EE] focus:outline-none focus:border-[#2AC769]/75"
                  />
                </label>

                {dailyDateKey && (
                  <>
                    <button
                      type="button"
                      onClick={() => setScheduleDate(dailyDateKey)}
                      className="min-h-[42px] px-3 rounded-xl bg-[#1B211C] hover:bg-[#222923] border border-[#273029] text-xs font-medium text-[#C8D3CA] cursor-pointer"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setScheduleDate(getNextKathmanduDate(dailyDateKey, 1))
                      }
                      className="min-h-[42px] px-3 rounded-xl bg-[#1B211C] hover:bg-[#222923] border border-[#273029] text-xs font-medium text-[#C8D3CA] cursor-pointer"
                    >
                      Tomorrow
                    </button>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleFillRandomFive}
                  className="min-h-[42px] px-3.5 rounded-xl bg-[#1B211C] hover:bg-[#222923] border border-[#273029] text-xs font-medium text-[#EDF2EE] flex items-center gap-1.5 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5 text-[#2AC769]" />
                  <span>Auto-Fill 5</span>
                </button>
                <button
                  type="button"
                  disabled={
                    savingSchedule || scheduleSongIds.length !== DAILY_SONG_COUNT
                  }
                  onClick={() => void handleSaveDailySchedule()}
                  className="min-h-[42px] px-4 rounded-xl bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {savingSchedule ? 'Publishing...' : 'Publish Daily Lineup'}
                  </span>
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

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            {/* 5 Assigned Daily Slots */}
            <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#EDF2EE]">
                  Selected 5-Song Queue ({scheduleSongIds.length}/5)
                </h2>
                {savedSchedules.some((s) => s.dateKey === scheduleDate) && (
                  <button
                    type="button"
                    disabled={savingSchedule}
                    onClick={() => void handleResetDailySchedule()}
                    className="text-xs text-rose-300 hover:underline cursor-pointer"
                  >
                    Revert to Auto
                  </button>
                )}
              </div>

              {scheduleSongIds.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#94A097] border border-dashed border-[#262F28] rounded-xl">
                  No custom override for {scheduleDate || 'this date'}. Pick 5 tracks from the right or click Auto-Fill 5.
                </div>
              ) : (
                <div className="divide-y divide-[#202721]">
                  {scheduleSongIds.map((id, idx) => {
                    const song = allCatalogSongs.find((s) => s.id === id);
                    return (
                      <div
                        key={id}
                        className="py-2.5 flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono text-xs tabular-nums text-[#3CE07E] w-5 shrink-0">
                            #{idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[#EDF2EE] truncate">
                              {song?.title || id}
                            </div>
                            <div className="text-xs text-[#94A097] truncate">
                              {song?.artist || 'Missing track'}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            aria-label="Move up"
                            onClick={() => moveScheduleSlot(idx, -1)}
                            className="min-h-[32px] min-w-[32px] rounded-lg bg-[#1C221D] text-[#C8D3CA] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === scheduleSongIds.length - 1}
                            aria-label="Move down"
                            onClick={() => moveScheduleSlot(idx, 1)}
                            className="min-h-[32px] min-w-[32px] rounded-lg bg-[#1C221D] text-[#C8D3CA] flex items-center justify-center disabled:opacity-30 cursor-pointer"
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
                            className="min-h-[32px] min-w-[32px] rounded-lg bg-[#1C221D] hover:bg-rose-500/20 text-[#94A097] hover:text-rose-300 flex items-center justify-center cursor-pointer"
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

            {/* Catalog Picker for Daily */}
            <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-4 space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#727F75] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={dailyPickerQuery}
                  onChange={(e) => setDailyPickerQuery(e.target.value)}
                  placeholder="Search active songs to add..."
                  className="w-full min-h-[40px] pl-9 pr-3 bg-[#0A0D0B] border border-[#273029] rounded-xl text-sm text-[#EDF2EE] placeholder:text-[#667369] focus:outline-none focus:border-[#2AC769]/75"
                />
              </div>

              <div className="divide-y divide-[#202721] max-h-80 overflow-y-auto">
                {dailyPickerPool.slice(0, 30).map((song) => {
                  const full = scheduleSongIds.length >= DAILY_SONG_COUNT;
                  return (
                    <div
                      key={song.id}
                      className="py-2 flex items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#EDF2EE] truncate">
                          {song.title}
                        </div>
                        <div className="text-xs text-[#94A097] truncate">
                          {song.artist} · {song.genre}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={full}
                        onClick={() =>
                          setScheduleSongIds((prev) =>
                            prev.length < DAILY_SONG_COUNT
                              ? [...prev, song.id]
                              : prev,
                          )
                        }
                        className="min-h-[34px] px-3 rounded-lg bg-[#1C221D] hover:bg-[#2AC769] hover:text-[#07110A] text-xs font-medium text-[#EDF2EE] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 transition-colors"
                      >
                        + Add
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {savedSchedules.length > 0 && (
            <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-4 space-y-2">
              <div className="text-xs font-medium text-[#94A097]">
                Published Overrides
              </div>
              <div className="divide-y divide-[#202721]">
                {savedSchedules.map((sch) => (
                  <button
                    key={sch.dateKey}
                    type="button"
                    onClick={() => setScheduleDate(sch.dateKey)}
                    className="w-full py-2.5 flex items-center justify-between text-left hover:bg-[#1B211C] px-2 rounded-lg cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-xs tabular-nums text-[#3CE07E]">
                        {sch.dateKey}
                      </span>
                      <span className="text-xs text-[#C8D3CA] truncate">
                        {sch.note || 'Custom 5-song lineup'}
                      </span>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-[#7C897F] shrink-0">
                      5 songs
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
