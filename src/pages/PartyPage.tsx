import {
  ArrowRight,
  Check,
  Copy,
  Crown,
  RotateCcw,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AudioSnippetPlayer } from '../components/game/AudioSnippetPlayer.tsx';
import { GuessSearchBox } from '../components/game/GuessSearchBox.tsx';
import {
  BrandPulseIcon,
  PartyIcon,
  PlayGlyph,
  RanksIcon,
} from '../components/icons/SonglessIcons.tsx';
import { useSongless } from '../context/SonglessContext.tsx';
import type {
  GenreCategory,
  NepaliSong,
  PartyRoomState,
  PartyServerMessage,
} from '../types/songless.ts';
import { evaluateSmartInput } from '../utils/gameHelpers.ts';

const GENRES: GenreCategory[] = [
  'All',
  'Indie & Acoustic',
  'Rock & Folk',
  'Pop & Evergreen',
  'Hip-Hop & Rap',
];

const PARTY_DURATIONS_SEC = [1, 3, 6, 12, 20] as const;

export function PartyPage() {
  const { catalog, user } = useSongless();
  const wsRef = useRef<WebSocket | null>(null);

  const [playerName, setPlayerName] = useState(() => user?.displayName || '');
  const [joinCode, setJoinCode] = useState('');
  const [selectedGenre, setSelectedGenre] = useState<GenreCategory>('All');
  const [totalRounds, setTotalRounds] = useState(5);

  const [room, setRoom] = useState<PartyRoomState | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [wrongGuessFlash, setWrongGuessFlash] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [remainingSec, setRemainingSec] = useState(0);

  useEffect(() => {
    if (user?.displayName && !playerName) {
      setPlayerName(user.displayName);
    }
  }, [user?.displayName, playerName]);

  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    setWrongGuessFlash(null);
  }, [room?.currentRound, room?.phase]);

  useEffect(() => {
    if (!room || room.phase !== 'PLAYING' || !room.roundStartedAt) {
      setRemainingSec(0);
      return;
    }
    const update = () => {
      const endAt = (room.roundStartedAt ?? 0) + room.roundDurationMs;
      setRemainingSec(Math.max(0, Math.ceil((endAt - Date.now()) / 1000)));
    };
    update();
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, [room]);

  const connectAndSend = (payload: Record<string, unknown>) => {
    setErrorMsg(null);

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
      return;
    }

    setConnecting(true);
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(`${protocol}//${window.location.host}/ws/party`);
    wsRef.current = socket;

    socket.onopen = () => {
      setConnecting(false);
      socket.send(JSON.stringify(payload));
    };

    socket.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string) as PartyServerMessage;
        if (msg.type === 'room_state') {
          setRoom(msg.room);
          setPlayerId(msg.playerId);
          setErrorMsg(null);
        } else if (msg.type === 'error') {
          setErrorMsg(msg.message);
        }
      } catch {
        setErrorMsg('Received invalid room update.');
      }
    };

    socket.onerror = () => {
      setConnecting(false);
      setErrorMsg('Unable to connect to Party server.');
    };

    socket.onclose = () => {
      setConnecting(false);
      wsRef.current = null;
    };
  };

  const handleCreateRoom = () => {
    const cleanName = playerName.trim() || 'Host';
    connectAndSend({
      type: 'create_room',
      playerName: cleanName,
      genre: selectedGenre,
      totalRounds,
    });
  };

  const handleJoinRoom = () => {
    const cleanCode = joinCode.trim().toUpperCase();
    if (!cleanCode) {
      setErrorMsg('Enter a 6-character room code.');
      return;
    }
    const cleanName = playerName.trim() || 'Player';
    connectAndSend({
      type: 'join_room',
      roomCode: cleanCode,
      playerName: cleanName,
    });
  };

  const leaveRoom = () => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setRoom(null);
    setPlayerId(null);
    setErrorMsg(null);
  };

  const me = useMemo(
    () => room?.players.find((p) => p.id === playerId) ?? null,
    [room, playerId],
  );

  const partyUnlockedSec = useMemo(() => {
    if (!room || room.phase !== 'PLAYING') return 30;
    const elapsed = Math.max(0, room.roundDurationMs / 1000 - remainingSec);
    if (elapsed < 4) return 1;
    if (elapsed < 9) return 3;
    if (elapsed < 15) return 6;
    if (elapsed < 22) return 12;
    return 20;
  }, [room, remainingSec]);

  const sortedPlayers = useMemo(() => {
    if (!room) return [];
    return [...room.players].sort((a, b) => b.score - a.score);
  }, [room]);

  const currentPartySong = useMemo(
    () =>
      room?.currentSongId
        ? catalog.find((s) => s.id === room.currentSongId) ?? null
        : null,
    [catalog, room?.currentSongId],
  );

  const handlePartyGuess = (
    rawInput: string,
    selectedSong?: NepaliSong | null,
  ) => {
    if (!room?.currentSongId) return;
    const targetSong = catalog.find((s) => s.id === room.currentSongId);
    if (!targetSong) return;

    const evaluation = evaluateSmartInput(
      rawInput,
      targetSong,
      catalog,
      selectedSong,
    );

    if (evaluation.match === 'exact') {
      setWrongGuessFlash(null);
      connectAndSend({ type: 'submit_guess', songId: targetSong.id });
    } else if (evaluation.match === 'artist') {
      setWrongGuessFlash('Right artist — keep trying for the song title.');
      connectAndSend({
        type: 'submit_guess',
        songId: evaluation.matchedSong?.id || 'wrong',
      });
    } else {
      setWrongGuessFlash('Not quite — listen as more audio unlocks.');
      connectAndSend({
        type: 'submit_guess',
        songId: evaluation.matchedSong?.id || 'wrong',
      });
    }
  };

  const copyRoomCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  if (!room) {
    return (
      <main className="max-w-3xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6 pb-24 sm:pb-28 space-y-5 sm:space-y-6">
        <div className="border-b border-[#222A24] pb-3.5 sm:pb-4 space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#EDF2EE]">
            Party Mode
          </h1>
          <p className="text-xs sm:text-sm text-[#94A097]">
            Private rooms for up to 10 players with synchronized Nepali tracks and live scoring.
          </p>
        </div>

        <div className="space-y-4">
          <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-4 sm:p-5 space-y-3">
            <label
              htmlFor="party-player-name"
              className="block text-xs font-medium text-[#94A097]"
            >
              Your Display Name
            </label>
            <input
              id="party-player-name"
              type="text"
              maxLength={24}
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              placeholder="Enter your name..."
              className="w-full min-h-[44px] px-3.5 py-2 bg-[#0A0D0B] border border-[#273029] focus:border-[#2AC769]/75 rounded-xl text-base sm:text-sm text-[#EDF2EE] placeholder:text-[#727F75] focus:outline-none"
            />
          </div>

          {errorMsg && (
            <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/35 rounded-xl px-3.5 py-2.5">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
            <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="space-y-4">
                <h2 className="text-base font-semibold text-[#EDF2EE]">
                  Create Private Room
                </h2>
                <div className="space-y-2">
                  <label
                    htmlFor="party-genre"
                    className="block text-xs text-[#94A097]"
                  >
                    Category
                  </label>
                  <select
                    id="party-genre"
                    value={selectedGenre}
                    onChange={(e) =>
                      setSelectedGenre(e.target.value as GenreCategory)
                    }
                    className="w-full min-h-[44px] sm:min-h-[42px] px-3 bg-[#0A0D0B] border border-[#273029] rounded-xl text-base sm:text-sm text-[#EDF2EE] focus:outline-none focus:border-[#2AC769]/75"
                  >
                    {GENRES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label
                    htmlFor="party-rounds"
                    className="block text-xs text-[#94A097]"
                  >
                    Rounds
                  </label>
                  <select
                    id="party-rounds"
                    value={totalRounds}
                    onChange={(e) => setTotalRounds(Number(e.target.value))}
                    className="w-full min-h-[44px] sm:min-h-[42px] px-3 bg-[#0A0D0B] border border-[#273029] rounded-xl text-base sm:text-sm text-[#EDF2EE] focus:outline-none focus:border-[#2AC769]/75"
                  >
                    <option value={3}>3 Rounds</option>
                    <option value={5}>5 Rounds</option>
                    <option value={8}>8 Rounds</option>
                    <option value={10}>10 Rounds</option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={connecting}
                onClick={handleCreateRoom}
                className="w-full min-h-[46px] sm:min-h-[44px] px-4 py-2.5 rounded-xl bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {connecting ? 'Connecting...' : 'Create Room'}
              </button>
            </div>

            <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="space-y-4">
                <h2 className="text-base font-semibold text-[#EDF2EE]">
                  Join With Code
                </h2>
                <div className="space-y-2">
                  <label
                    htmlFor="party-code-input"
                    className="block text-xs text-[#94A097]"
                  >
                    Room Code
                  </label>
                  <input
                    id="party-code-input"
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="e.g. KATH72"
                    className="w-full min-h-[44px] sm:min-h-[42px] px-3.5 bg-[#0A0D0B] border border-[#273029] focus:border-[#2AC769]/75 rounded-xl font-mono text-base sm:text-sm uppercase tracking-widest text-[#EDF2EE] placeholder:text-[#566358] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={connecting}
                onClick={handleJoinRoom}
                className="w-full min-h-[46px] sm:min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1B211C] hover:bg-[#222923] text-[#EDF2EE] border border-[#273029] text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                Join Room
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-3xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6 pb-24 sm:pb-28 space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#222A24] pb-3.5 sm:pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <h1 className="text-xl sm:text-2xl font-bold text-[#EDF2EE]">
              Room <span className="font-mono text-[#3CE07E]">{room.code}</span>
            </h1>
            <button
              type="button"
              onClick={() => void copyRoomCode()}
              className="min-h-[38px] px-2.5 py-1 rounded-lg text-xs bg-[#151A16] hover:bg-[#1C221D] border border-[#273029] text-[#C8D3CA] flex items-center gap-1.5 cursor-pointer"
            >
              {copiedCode ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#3CE07E]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#94A097]">
            <span>{room.genre}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Round {Math.max(1, room.currentRound)}/{room.totalRounds}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {room.players.length}/10 players
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={leaveRoom}
          className="min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium text-[#C8D3CA] bg-[#151A16] hover:bg-[#1C221D] border border-[#273029] cursor-pointer"
        >
          Leave Room
        </button>
      </div>

      {room.phase === 'LOBBY' && (
        <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-4 sm:p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#EDF2EE]">
              <PartyIcon className="w-4 h-4 text-[#2AC769]" />
              <span>Players in Lobby ({room.players.length}/10)</span>
            </div>
            <span className="text-xs text-[#94A097]">
              Code <span className="font-mono text-[#EDF2EE]">{room.code}</span>
            </span>
          </div>

          <ul className="divide-y divide-[#202721]">
            {room.players.map((p) => (
              <li
                key={p.id}
                className="py-2.5 flex items-center justify-between text-sm"
              >
                <span className="text-[#EDF2EE] font-medium">{p.name}</span>
                {p.isHost && (
                  <span className="inline-flex items-center gap-1 text-xs text-[#3CE07E]">
                    <Crown className="w-3.5 h-3.5" />
                    <span>Host</span>
                  </span>
                )}
              </li>
            ))}
          </ul>

          {me?.isHost ? (
            <button
              type="button"
              onClick={() => connectAndSend({ type: 'start_game' })}
              className="w-full min-h-[46px] rounded-xl bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <PlayGlyph className="w-4 h-4" />
              <span>Start Match</span>
            </button>
          ) : (
            <div className="text-center text-xs text-[#94A097] py-2">
              Waiting for host to start the match...
            </div>
          )}
        </div>
      )}

      {room.phase === 'PLAYING' && room.currentSongId && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-[#94A097]">
            <span>Listen and submit your fastest correct guess</span>
            <span className="font-mono tabular-nums text-sm font-semibold text-[#3CE07E]">
              {remainingSec}s left
            </span>
          </div>

          <AudioSnippetPlayer
            songId={room.currentSongId}
            previewUrl={currentPartySong?.previewUrl}
            itunesTrackId={currentPartySong?.itunesTrackId}
            searchQuery={currentPartySong?.searchQuery}
            startOffsetSec={currentPartySong?.startOffsetSec}
            unlockedSeconds={partyUnlockedSec}
            isComplete={Boolean(me?.isCorrectThisRound || me?.hasSkippedThisRound)}
            durations={PARTY_DURATIONS_SEC}
          />

          {wrongGuessFlash && !me?.isCorrectThisRound && (
            <div className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/35 rounded-xl px-3.5 py-2">
              {wrongGuessFlash}
            </div>
          )}

          {me?.isCorrectThisRound ? (
            <div className="bg-[#2AC769]/12 border border-[#2AC769]/40 rounded-xl p-4 text-sm text-[#DCFCE7]">
              Locked in! You earned{' '}
              <span className="font-mono tabular-nums font-semibold text-[#3CE07E]">
                +{me.roundPointsEarned}
              </span>{' '}
              points. Waiting for other players...
            </div>
          ) : me?.hasSkippedThisRound ? (
            <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-4 text-sm text-[#94A097]">
              You skipped this round. Waiting for round end...
            </div>
          ) : (
            <GuessSearchBox
              catalog={
                room.genre === 'All'
                  ? catalog
                  : catalog.filter((s) => s.genre === room.genre)
              }
              excludedSongIds={new Set()}
              disabled={false}
              nextRevealLabel={null}
              skipLabel="Skip Round"
              onSubmitGuess={handlePartyGuess}
              onSkip={() => connectAndSend({ type: 'skip_round' })}
            />
          )}

          <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-4 space-y-2">
            <div className="text-xs font-medium text-[#94A097]">Live Scoreboard</div>
            <div className="divide-y divide-[#202721]">
              {sortedPlayers.map((p) => (
                <div
                  key={p.id}
                  className="py-2 flex items-center justify-between text-sm"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[#EDF2EE] truncate">{p.name}</span>
                    {p.isCorrectThisRound && (
                      <span className="text-xs text-[#3CE07E]">Solved</span>
                    )}
                    {!p.isCorrectThisRound && p.hasSkippedThisRound && (
                      <span className="text-xs text-[#727F75]">Skipped</span>
                    )}
                  </div>
                  <span className="font-mono tabular-nums text-[#C8D3CA]">
                    {p.score}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {room.phase === 'REVEAL' && room.lastReveal && (
        <div className="space-y-4">
          <div className="bg-[#151A16] border border-[#273029] rounded-xl p-4 sm:p-5 flex items-start gap-3.5 sm:gap-4">
            <div className="w-16 h-16 rounded-xl bg-[#1C221D] overflow-hidden shrink-0 flex items-center justify-center">
              {room.lastReveal.song.artworkUrl ? (
                <img
                  src={room.lastReveal.song.artworkUrl}
                  alt={room.lastReveal.song.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <BrandPulseIcon className="w-6 h-6 text-[#2AC769]" />
              )}
            </div>
            <div className="min-w-0 space-y-1">
              <div className="text-xs font-medium text-[#3CE07E]">
                Round {room.currentRound} Answer
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-[#EDF2EE] truncate">
                {room.lastReveal.song.title}
              </h2>
              <p className="text-sm text-[#BAC6BD] truncate">
                {room.lastReveal.song.artist}
              </p>
              <div className="text-xs text-[#94A097]">
                {room.lastReveal.correctPlayers.length > 0
                  ? `Solved by: ${room.lastReveal.correctPlayers.join(', ')}`
                  : 'No one guessed this track'}
              </div>
            </div>
          </div>

          <AudioSnippetPlayer
            songId={room.lastReveal.song.id}
            previewUrl={room.lastReveal.song.previewUrl}
            itunesTrackId={room.lastReveal.song.itunesTrackId}
            searchQuery={room.lastReveal.song.searchQuery}
            startOffsetSec={room.lastReveal.song.startOffsetSec}
            unlockedSeconds={30}
            isComplete={true}
            durations={PARTY_DURATIONS_SEC}
          />

          <div className="bg-[#151A16] border border-[#262F28] rounded-xl p-4 space-y-2">
            <div className="text-xs font-medium text-[#94A097]">Scoreboard</div>
            <div className="divide-y divide-[#202721]">
              {sortedPlayers.map((p, idx) => (
                <div
                  key={p.id}
                  className="py-2 flex items-center justify-between text-sm"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono tabular-nums text-xs text-[#727F75] w-4">
                      {idx + 1}.
                    </span>
                    <span className="text-[#EDF2EE]">{p.name}</span>
                  </div>
                  <span className="font-mono tabular-nums text-[#EDF2EE]">
                    {p.score} pts
                  </span>
                </div>
              ))}
            </div>
          </div>

          {me?.isHost ? (
            <button
              type="button"
              onClick={() => connectAndSend({ type: 'next_round' })}
              className="w-full min-h-[46px] rounded-xl bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>
                {room.currentRound >= room.totalRounds
                  ? 'Reveal Final Winner'
                  : 'Next Round'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <div className="text-center text-xs text-[#94A097] py-2">
              Waiting for host to advance...
            </div>
          )}
        </div>
      )}

      {room.phase === 'PODIUM' && (
        <div className="bg-[#151A16] border border-[#273029] rounded-xl p-5 sm:p-6 space-y-5">
          <div className="space-y-1">
            <div className="text-xs font-medium text-[#3CE07E] flex items-center gap-1.5">
              <RanksIcon className="w-3.5 h-3.5" />
              <span>Match Winner</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#EDF2EE]">
              {sortedPlayers[0]?.name || 'Winner'} ·{' '}
              <span className="font-mono tabular-nums text-[#3CE07E]">
                {sortedPlayers[0]?.score ?? 0} pts
              </span>
            </h2>
          </div>

          <div className="divide-y divide-[#202721]">
            {sortedPlayers.map((p, idx) => (
              <div
                key={p.id}
                className="py-3 flex items-center justify-between text-sm"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono tabular-nums text-xs text-[#94A097] w-5">
                    #{idx + 1}
                  </span>
                  <span className="font-medium text-[#EDF2EE]">{p.name}</span>
                </div>
                <span className="font-mono tabular-nums font-semibold text-[#3CE07E]">
                  {p.score} pts
                </span>
              </div>
            ))}
          </div>

          {me?.isHost && (
            <button
              type="button"
              onClick={() => connectAndSend({ type: 'play_again' })}
              className="w-full min-h-[46px] rounded-xl bg-[#2AC769] hover:bg-[#36D677] text-[#07110A] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Play Again</span>
            </button>
          )}
        </div>
      )}
    </main>
  );
}
