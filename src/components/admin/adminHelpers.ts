import type {
  NepaliSong,
  SongGenre,
  UnlimitedDifficulty,
} from '../../types/songless.ts';

export const SONG_GENRES: SongGenre[] = [
  'Indie & Acoustic',
  'Rock & Folk',
  'Pop & Evergreen',
  'Hip-Hop & Rap',
];

export const SONG_DIFFICULTIES: UnlimitedDifficulty[] = ['easy', 'medium', 'hard'];

export const DIFFICULTY_TIER_LABELS: Record<UnlimitedDifficulty, string> = {
  easy: 'Easy (Popular)',
  medium: 'Medium (Moderate)',
  hard: 'Hard (Deep Cut)',
};

export const DIFFICULTY_SHORT_LABELS: Record<UnlimitedDifficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

export function slugifyTrackId(title: string): string {
  const clean = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return `np-${clean || 'track'}-${Math.random().toString(36).slice(2, 6)}`;
}

export function getOffsetKathmanduDate(baseDateKey: string, offsetDays: number): string {
  const [y, m, d] = baseDateKey.split('-').map(Number);
  if (!y || !m || !d) return baseDateKey;
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function formatShortDateChip(dateKey: string): {
  weekday: string;
  monthDay: string;
} {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return { weekday: '---', monthDay: dateKey };
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekday = dt.toLocaleDateString('en-US', {
    weekday: 'short',
    timeZone: 'UTC',
  });
  const monthDay = dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  return { weekday, monthDay };
}

/**
 * Generates common Romanized Nepali spelling variations for search matching
 * (e.g. "Phulbutte Sari" -> "fulbutte sari", "fulbute sari", etc.)
 */
export function generateRomanizedAliases(title: string, existingAliases: string[] = []): string[] {
  const base = title
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s*\[[^\]]*\]\s*/g, ' ')
    .replace(/\s+-\s+(acoustic|live|unplugged|remastered|lofi).*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  if (!base) return existingAliases;

  const candidates = new Set<string>(
    existingAliases.map((a) => a.trim().toLowerCase()).filter(Boolean),
  );

  const rawLower = title.trim().toLowerCase();
  if (base !== rawLower) {
    candidates.add(base);
  }

  const variants = [
    base.replace(/ph/g, 'f'),
    base.replace(/bh/g, 'v'),
    base.replace(/chh/g, 'ch'),
    base.replace(/aa+/g, 'a'),
    base.replace(/ee+/g, 'i'),
    base.replace(/oo+/g, 'u'),
    base
      .replace(/ph/g, 'f')
      .replace(/bh/g, 'v')
      .replace(/chh/g, 'ch')
      .replace(/aa+/g, 'a')
      .replace(/ee+/g, 'i')
      .replace(/oo+/g, 'u'),
  ];

  for (const v of variants) {
    const cleaned = v.replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    if (cleaned && cleaned !== rawLower) {
      candidates.add(cleaned);
    }
  }

  return Array.from(candidates).slice(0, 15);
}

/**
 * Selects a balanced 5-track lineup spanning multiple genres and popularity tiers.
 */
export function pickBalancedFiveSongs(catalog: NepaliSong[]): NepaliSong[] {
  const activePool = catalog.filter((s) => s.active !== false);
  if (activePool.length <= 5) return activePool;

  const shuffle = <T,>(arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  const targetTiers: UnlimitedDifficulty[] = ['easy', 'easy', 'medium', 'medium', 'hard'];
  const picked: NepaliSong[] = [];
  const usedIds = new Set<string>();
  const usedGenres = new Set<SongGenre>();
  const usedArtists = new Set<string>();

  for (const tier of targetTiers) {
    const tierPool = shuffle(
      activePool.filter((s) => s.difficulty === tier && !usedIds.has(s.id)),
    );
    const preferred =
      tierPool.find(
        (s) => !usedGenres.has(s.genre) && !usedArtists.has(s.artist.toLowerCase()),
      ) ||
      tierPool.find((s) => !usedArtists.has(s.artist.toLowerCase())) ||
      tierPool[0];

    if (preferred) {
      picked.push(preferred);
      usedIds.add(preferred.id);
      usedGenres.add(preferred.genre);
      usedArtists.add(preferred.artist.toLowerCase());
    }
  }

  if (picked.length < 5) {
    for (const candidate of shuffle(activePool)) {
      if (usedIds.has(candidate.id)) continue;
      picked.push(candidate);
      usedIds.add(candidate.id);
      if (picked.length === 5) break;
    }
  }

  return picked;
}

export function downloadCatalogJson(songs: NepaliSong[], dateKey: string): void {
  const payload = JSON.stringify(
    songs.map((s) => ({
      id: s.id,
      title: s.title,
      artist: s.artist,
      genre: s.genre,
      difficulty: s.difficulty,
      releaseYear: s.releaseYear,
      aliases: s.aliases,
      searchQuery: s.searchQuery,
      previewUrl: s.previewUrl,
      artworkUrl: s.artworkUrl,
      startOffsetSec: s.startOffsetSec ?? 0,
      active: s.active !== false,
    })),
    null,
    2,
  );
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `songlessnp-catalog-${dateKey || 'export'}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
