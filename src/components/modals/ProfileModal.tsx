import {
  Camera,
  Check,
  LogIn,
  LogOut,
  Pencil,
  SlidersHorizontal,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { useSongless } from '../../context/SonglessContext.tsx';

interface AvatarPreset {
  id: string;
  label: string;
  emoji: string;
  bgColor: string;
  dataUri: string;
}

const AVATAR_PRESETS: AvatarPreset[] = [
  {
    id: 'momo',
    label: 'Momo',
    emoji: '🥟',
    bgColor: '%232A2218',
    dataUri:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="16" fill="%232A2218"/><text x="16" y="22" font-size="18" text-anchor="middle">🥟</text></svg>',
  },
  {
    id: 'himalaya',
    label: 'Himalayas',
    emoji: '🏔️',
    bgColor: '%2318251C',
    dataUri:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="16" fill="%2318251C"/><text x="16" y="22" font-size="18" text-anchor="middle">🏔️</text></svg>',
  },
  {
    id: 'sarangi',
    label: 'Sarangi',
    emoji: '🎻',
    bgColor: '%23281E15',
    dataUri:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="16" fill="%23281E15"/><text x="16" y="22" font-size="18" text-anchor="middle">🎻</text></svg>',
  },
  {
    id: 'madal',
    label: 'Madal',
    emoji: '🥁',
    bgColor: '%23241C1A',
    dataUri:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="16" fill="%23241C1A"/><text x="16" y="22" font-size="18" text-anchor="middle">🥁</text></svg>',
  },
  {
    id: 'music',
    label: 'Music',
    emoji: '🎵',
    bgColor: '%23122B1C',
    dataUri:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="16" fill="%23122B1C"/><text x="16" y="22" font-size="18" text-anchor="middle">🎵</text></svg>',
  },
  {
    id: 'headphones',
    label: 'Headphones',
    emoji: '🎧',
    bgColor: '%2315202B',
    dataUri:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="16" fill="%2315202B"/><text x="16" y="22" font-size="18" text-anchor="middle">🎧</text></svg>',
  },
  {
    id: 'flower',
    label: 'Laligurans',
    emoji: '🌺',
    bgColor: '%232B1417',
    dataUri:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="16" fill="%232B1417"/><text x="16" y="22" font-size="18" text-anchor="middle">🌺</text></svg>',
  },
  {
    id: 'nepal',
    label: 'Nepal',
    emoji: '🇳🇵',
    bgColor: '%23161F1A',
    dataUri:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="16" fill="%23161F1A"/><text x="16" y="22" font-size="18" text-anchor="middle">🇳🇵</text></svg>',
  },
];

export function ProfileModal() {
  const {
    isProfileOpen,
    setProfileOpen,
    user,
    isAdmin,
    authReady,
    authError,
    stats,
    signIn,
    signOut,
    updateUserProfile,
  } = useSongless();

  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhotoUrl, setEditPhotoUrl] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [customUrlInput, setCustomUrlInput] = useState('');
  const [showCustomUrlBox, setShowCustomUrlBox] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isProfileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isProfileOpen, setProfileOpen]);

  useEffect(() => {
    if (isProfileOpen) {
      setEditName(user?.displayName || 'Nepali Listener');
      setEditPhotoUrl(user?.photoUrl || '');
      setCustomUrlInput('');
      setShowCustomUrlBox(false);
      setIsEditing(false);
      setSaveSuccess(false);
    }
  }, [isProfileOpen, user]);

  if (!isProfileOpen) return null;

  const winPct =
    stats.gamesPlayed > 0
      ? Math.round((stats.gamesWon / stats.gamesPlayed) * 100)
      : 0;
  const maxDist = Math.max(1, ...stats.guessDistribution);

  const handleStartEdit = () => {
    setEditName(user?.displayName || 'Nepali Listener');
    setEditPhotoUrl(user?.photoUrl || '');
    setIsEditing(true);
    setSaveSuccess(false);
  };

  const handleSaveProfile = async () => {
    const cleanName = editName.trim() || 'Nepali Listener';
    const cleanPhoto = editPhotoUrl.trim();
    setIsSaving(true);
    try {
      await updateUserProfile(cleanName, cleanPhoto);
      setSaveSuccess(true);
      window.setTimeout(() => {
        setIsEditing(false);
        setSaveSuccess(false);
      }, 700);
    } finally {
      setIsSaving(false);
    }
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Please select an image file (PNG, JPG, WebP).');
      return;
    }

    const reader = new FileReader();
    reader.onload = (loadEvt) => {
      const src = loadEvt.target?.result as string;
      const img = new Image();
      img.onload = () => {
        // Compress and scale down to clean square avatar
        const canvas = document.createElement('canvas');
        const size = 96;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const minDim = Math.min(img.width, img.height);
        const sx = (img.width - minDim) / 2;
        const sy = (img.height - minDim) / 2;
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);

        // Convert to compact JPEG data URL under 500 characters if possible or use clean data url
        const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
        if (dataUrl.length <= 500) {
          setEditPhotoUrl(dataUrl);
        } else {
          // If larger than 500 chars (Firestore rule limit), generate SVG emoji/letter avatar
          const initial = (cleanNameInitial(editName) || 'NP').slice(0, 2).toUpperCase();
          const safeSvg = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="16" fill="%232AC769"/><text x="16" y="21" font-size="14" font-weight="bold" fill="%2307110A" text-anchor="middle">${initial}</text></svg>`;
          setEditPhotoUrl(safeSvg);
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  };

  function cleanNameInitial(name: string): string {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`;
    return parts[0]?.[0] || 'N';
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => setProfileOpen(false)}
    >
      <div
        className="w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto bg-[#151A16] border border-[#28322A] rounded-2xl p-5 sm:p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4">
          <h2 id="profile-modal-title" className="text-lg font-bold text-[#EDF2EE]">
            {isEditing ? 'Edit Profile' : 'Profile & Statistics'}
          </h2>
          <button
            type="button"
            aria-label="Close Profile"
            onClick={() => setProfileOpen(false)}
            className="min-h-[44px] min-w-[44px] rounded-xl text-[#94A097] hover:text-[#EDF2EE] hover:bg-[#1C221D] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Profile Card / Edit Form */}
        <div className="p-3.5 sm:p-4 rounded-xl bg-[#0A0D0B] border border-[#242D26] space-y-3.5">
          {isEditing ? (
            <div className="space-y-4">
              {/* Picture Selector */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#94A097]">
                  Profile Picture
                </label>

                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-full bg-[#1C221D] border-2 border-[#2AC769]/50 overflow-hidden shrink-0 flex items-center justify-center">
                    {editPhotoUrl ? (
                      <img
                        src={editPhotoUrl}
                        alt="Preview"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <UserIcon className="w-6 h-6 text-[#2AC769]" />
                    )}
                  </div>

                  <div className="flex-1 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#1C221D] hover:bg-[#252D26] text-[#EDF2EE] border border-[#273029] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Upload</span>
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />

                    <button
                      type="button"
                      onClick={() => setShowCustomUrlBox((v) => !v)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#1C221D] hover:bg-[#252D26] text-[#C8D3CA] border border-[#273029] cursor-pointer"
                    >
                      <span>Image URL</span>
                    </button>
                  </div>
                </div>

                {showCustomUrlBox && (
                  <div className="flex gap-2 pt-1">
                    <input
                      type="url"
                      maxLength={500}
                      value={customUrlInput}
                      onChange={(e) => setCustomUrlInput(e.target.value)}
                      placeholder="https://...image.jpg"
                      className="flex-1 min-h-[38px] px-3 bg-[#151A16] border border-[#273029] focus:border-[#2AC769]/75 rounded-lg text-xs text-[#EDF2EE] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (customUrlInput.trim().length <= 500) {
                          setEditPhotoUrl(customUrlInput.trim());
                          setCustomUrlInput('');
                          setShowCustomUrlBox(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#2AC769] text-[#07110A] text-xs font-semibold cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                )}

                {/* 8 Curated Nepali Culture & Music Avatar Presets */}
                <div className="pt-1">
                  <div className="text-[11px] text-[#727F75] mb-1.5">
                    Or pick a Nepali icon preset:
                  </div>
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                    {AVATAR_PRESETS.map((preset) => {
                      const active = editPhotoUrl === preset.dataUri;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          title={preset.label}
                          onClick={() => setEditPhotoUrl(preset.dataUri)}
                          className={`h-10 rounded-xl flex items-center justify-center text-lg border transition-all cursor-pointer ${
                            active
                              ? 'border-[#2AC769] bg-[#2AC769]/20 scale-105'
                              : 'border-[#273029] bg-[#151A16] hover:bg-[#1C221D]'
                          }`}
                        >
                          <span>{preset.emoji}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Display Name Input */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="edit-profile-name" className="text-[#94A097] font-medium">
                    Display Name
                  </label>
                  <span className="font-mono text-[11px] text-[#727F75]">
                    {editName.length}/32
                  </span>
                </div>
                <input
                  id="edit-profile-name"
                  type="text"
                  maxLength={32}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Enter your name..."
                  className="w-full min-h-[42px] px-3.5 bg-[#151A16] border border-[#273029] focus:border-[#2AC769]/75 rounded-xl text-sm text-[#EDF2EE] focus:outline-none"
                />
              </div>

              {/* Edit Action Buttons */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-medium bg-[#151A16] hover:bg-[#1C221D] text-[#BAC6BD] border border-[#273029] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleSaveProfile()}
                  className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {saveSuccess ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Saved!</span>
                    </>
                  ) : (
                    <span>{isSaving ? 'Saving...' : 'Save Profile'}</span>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative group">
                  <div className="w-11 h-11 rounded-full bg-[#1C221D] overflow-hidden shrink-0 flex items-center justify-center border border-[#273029]">
                    {user?.photoUrl ? (
                      <img
                        src={user.photoUrl}
                        alt={user.displayName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <UserIcon className="w-5 h-5 text-[#2AC769]" />
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleStartEdit}
                    title="Change picture"
                    aria-label="Change profile picture"
                    className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#2AC769] text-[#07110A] flex items-center justify-center shadow-md cursor-pointer hover:scale-110 transition-transform"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#EDF2EE] truncate">
                      {user?.displayName || 'Nepali Listener'}
                    </span>
                    <button
                      type="button"
                      onClick={handleStartEdit}
                      title="Edit name"
                      aria-label="Edit display name"
                      className="text-[#727F75] hover:text-[#3CE07E] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="text-xs text-[#94A097] truncate">
                    {user?.email || (user ? 'Local player profile' : 'Guest session')}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleStartEdit}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#151A16] hover:bg-[#1C221D] text-[#C8D3CA] border border-[#273029] cursor-pointer"
                >
                  Edit
                </button>
                {user && user.uid !== 'guest' ? (
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#151A16] hover:bg-[#1C221D] text-[#C8D3CA] border border-[#273029] flex items-center gap-1 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!authReady}
                    onClick={() => void signIn()}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign In</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {authError && (
          <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
            {authError}
          </div>
        )}

        {isAdmin && (
          <Link
            to="/admin"
            onClick={() => setProfileOpen(false)}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#1B211C] hover:bg-[#222923] border border-[#2AC769]/35 text-xs font-semibold text-[#3CE07E] flex items-center justify-center gap-2 transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Open Admin Studio</span>
          </Link>
        )}

        {/* Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          <div className="p-3 rounded-xl bg-[#0A0D0B] border border-[#242D26]">
            <div className="font-mono text-lg font-bold tabular-nums text-[#EDF2EE]">
              {stats.dailyBestScore}
            </div>
            <div className="text-[11px] text-[#94A097] mt-0.5">Daily Best</div>
          </div>
          <div className="p-3 rounded-xl bg-[#0A0D0B] border border-[#242D26]">
            <div className="font-mono text-lg font-bold tabular-nums text-[#3CE07E]">
              {stats.unlimitedBestScore}
            </div>
            <div className="text-[11px] text-[#94A097] mt-0.5">Unlim. High</div>
          </div>
          <div className="p-3 rounded-xl bg-[#0A0D0B] border border-[#242D26]">
            <div className="font-mono text-lg font-bold tabular-nums text-[#EDF2EE]">
              {winPct}%
            </div>
            <div className="text-[11px] text-[#94A097] mt-0.5">Win Rate</div>
          </div>
          <div className="p-3 rounded-xl bg-[#0A0D0B] border border-[#242D26]">
            <div className="font-mono text-lg font-bold tabular-nums text-[#EDF2EE]">
              {stats.currentStreak}
            </div>
            <div className="text-[11px] text-[#94A097] mt-0.5">Streak</div>
          </div>
        </div>

        {/* Guess Distribution */}
        <div className="space-y-2">
          <div className="text-xs font-medium text-[#94A097]">
            Guess Distribution (Tries 1–5)
          </div>
          <div className="space-y-1.5">
            {stats.guessDistribution.map((count, idx) => {
              const widthPct = Math.max(8, Math.round((count / maxDist) * 100));
              return (
                <div key={idx} className="flex items-center gap-2.5 text-xs">
                  <span className="font-mono tabular-nums text-[#94A097] w-3">
                    {idx + 1}
                  </span>
                  <div className="flex-1 h-5 bg-[#0A0D0B] rounded overflow-hidden">
                    <div
                      className={`h-full px-2 flex items-center justify-end font-mono tabular-nums text-[11px] font-medium ${
                        count > 0
                          ? 'bg-[#2AC769]/85 text-[#07110A]'
                          : 'bg-[#1C221D] text-[#94A097]'
                      }`}
                      style={{ width: `${count > 0 ? widthPct : 8}%` }}
                    >
                      {count}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
