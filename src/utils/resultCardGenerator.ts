import type { DailyRoundResult, GuessAttempt, NepaliSong } from '../types/songless.ts';

export interface DailyResultCardData {
  type: 'daily';
  dateKey: string;
  totalScore: number;
  streak: number;
  rounds: DailyRoundResult[];
  songs: NepaliSong[];
}

export interface UnlimitedResultCardData {
  type: 'unlimited';
  song: NepaliSong;
  difficultyLabel: string;
  scoreEarned: number;
  attempts: GuessAttempt[];
  status: 'won' | 'lost';
}

export type ResultCardData = DailyResultCardData | UnlimitedResultCardData;

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function loadImage(url?: string | null): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!url) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function generateResultCardImage(data: ResultCardData): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;

  const scale = 2; // 2x High-DPI for razor-sharp 16:9 rendering
  const width = 1280;
  const height = 720;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(scale, scale);

  // 1. Deep Dark Premium Background
  ctx.fillStyle = '#0D110E';
  ctx.fillRect(0, 0, width, height);

  // 2. Ambient Top Glow
  const glow = ctx.createRadialGradient(width / 2, 0, 20, width / 2, 0, 500);
  glow.addColorStop(0, 'rgba(42, 199, 105, 0.14)');
  glow.addColorStop(1, 'rgba(13, 17, 14, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // 3. Card Outer Border
  ctx.strokeStyle = '#222B24';
  ctx.lineWidth = 2;
  roundRect(ctx, 20, 20, width - 40, height - 40, 24);
  ctx.stroke();

  // 4. Header Brand
  ctx.fillStyle = '#2AC769';
  ctx.font = '800 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('SonglessNP', 52, 64);

  ctx.fillStyle = '#7C897F';
  ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('NEPALI MUSIC GUESSING GAME', 52, 84);

  // Divider
  ctx.strokeStyle = '#1D241F';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(52, 104);
  ctx.lineTo(width - 52, 104);
  ctx.stroke();

  if (data.type === 'daily') {
    // Daily Header Info
    ctx.fillStyle = '#8E9C91';
    ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(`TODAY'S CHALLENGE · ${data.dateKey}`, 52, 138);

    // Hard Mode Tag
    ctx.fillStyle = '#3CE07E';
    ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('⚡ HARD MODE (0.5s START)', width - 280, 138);

    // Score Summary
    ctx.fillStyle = '#EDF2EE';
    ctx.font = '800 36px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(`${data.totalScore}`, 52, 186);

    const scoreWidth = ctx.measureText(`${data.totalScore}`).width;
    ctx.fillStyle = '#6E7C72';
    ctx.font = '500 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(' / 500 PTS', 52 + scoreWidth + 4, 186);

    const solved = data.rounds.filter((r) => r.status === 'won').length;
    ctx.fillStyle = '#9FB0A3';
    ctx.font = '600 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(`Solved: ${solved}/5 · Streak: ${data.streak} 🔥`, width - 280, 186);

    // Load artwork for all 5 songs in parallel
    const artImages = await Promise.all(
      data.songs.slice(0, 5).map((s) => loadImage(s.artworkUrl)),
    );

    // 5 Horizontal Track Rows in 16:9 Grid
    let rowY = 212;
    const rowHeight = 84;
    const rowGap = 10;

    for (let i = 0; i < 5; i++) {
      const round = data.rounds[i];
      const song = data.songs[i];
      const img = artImages[i];
      if (!round || !song) continue;

      // Row background card
      ctx.fillStyle = '#141A15';
      ctx.strokeStyle = '#222B24';
      ctx.lineWidth = 1;
      roundRect(ctx, 52, rowY, width - 104, rowHeight, 14);
      ctx.fill();
      ctx.stroke();

      // Track Index
      ctx.fillStyle = '#7C897F';
      ctx.font = '700 14px monospace';
      ctx.fillText(`#${i + 1}`, 74, rowY + 48);

      // Song Cover Art Thumbnail
      const artX = 120;
      const artY = rowY + 12;
      const artSize = 60;
      ctx.save();
      roundRect(ctx, artX, artY, artSize, artSize, 10);
      ctx.clip();
      if (img) {
        ctx.drawImage(img, artX, artY, artSize, artSize);
      } else {
        ctx.fillStyle = '#1C221D';
        ctx.fillRect(artX, artY, artSize, artSize);
        ctx.fillStyle = '#2AC769';
        ctx.font = '700 18px sans-serif';
        ctx.fillText('🎵', artX + 18, artY + 36);
      }
      ctx.restore();

      // Cover Art Border
      ctx.strokeStyle = '#2A352E';
      ctx.lineWidth = 1;
      roundRect(ctx, artX, artY, artSize, artSize, 10);
      ctx.stroke();

      // Title & Artist
      ctx.fillStyle = '#EDF2EE';
      ctx.font = '700 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      const titleStr = song.title.length > 38 ? `${song.title.slice(0, 37)}…` : song.title;
      ctx.fillText(titleStr, 196, rowY + 38);

      ctx.fillStyle = '#94A097';
      ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      const artistStr = song.artist.length > 42 ? `${song.artist.slice(0, 41)}…` : song.artist;
      ctx.fillText(artistStr, 196, rowY + 60);

      // Score / Status
      const won = round.status === 'won';
      ctx.fillStyle = won ? '#3CE07E' : '#727F75';
      ctx.font = '700 14px monospace';
      const scoreLabel = won ? `+${round.score} pts` : 'Missed';
      ctx.fillText(scoreLabel, width - 280, rowY + 48);

      // Attempt dots (5 boxes)
      const boxSize = 12;
      const boxGap = 5;
      const boxesStartX = width - 180;
      const boxesY = rowY + 36;

      for (let b = 0; b < 5; b++) {
        const attempt = round.attempts[b];
        let boxColor = '#1F2721';
        let boxBorder = '#2B372E';
        if (attempt) {
          if (attempt.match === 'exact') {
            boxColor = '#2AC769';
            boxBorder = '#3CE07E';
          } else if (attempt.match === 'artist') {
            boxColor = '#F59E0B';
            boxBorder = '#FBBF24';
          } else if (attempt.type === 'skip') {
            boxColor = '#3F4D42';
            boxBorder = '#556659';
          } else {
            boxColor = '#EF4444';
            boxBorder = '#F87171';
          }
        }
        ctx.fillStyle = boxColor;
        ctx.strokeStyle = boxBorder;
        ctx.lineWidth = 1;
        roundRect(ctx, boxesStartX + b * (boxSize + boxGap), boxesY, boxSize, boxSize, 3);
        ctx.fill();
        ctx.stroke();
      }

      rowY += rowHeight + rowGap;
    }
  } else {
    // Unlimited Mode (16:9 layout with large featured song cover art on the right)
    ctx.fillStyle = '#8E9C91';
    ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(`UNLIMITED MODE · ${data.difficultyLabel.toUpperCase()} DIFFICULTY`, 52, 142);

    const won = data.status === 'won';
    ctx.fillStyle = won ? '#3CE07E' : '#F87171';
    ctx.font = '800 48px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(won ? `+${data.scoreEarned} PTS` : 'ROUND MISSED', 52, 204);

    ctx.fillStyle = '#9FB0A3';
    ctx.font = '500 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(
      won
        ? `Solved in ${data.attempts.length} ${data.attempts.length === 1 ? 'try' : 'tries'}`
        : 'Could not guess track within 5 attempts',
      52,
      236,
    );

    // Attempt Breakdown label & boxes
    ctx.fillStyle = '#94A097';
    ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('Attempt Breakdown:', 52, 300);

    const boxSize = 28;
    const boxGap = 10;
    for (let b = 0; b < 5; b++) {
      const attempt = data.attempts[b];
      let boxColor = '#1F2721';
      let boxBorder = '#2B372E';
      if (attempt) {
        if (attempt.match === 'exact') {
          boxColor = '#2AC769';
          boxBorder = '#3CE07E';
        } else if (attempt.match === 'artist') {
          boxColor = '#F59E0B';
          boxBorder = '#FBBF24';
        } else if (attempt.type === 'skip') {
          boxColor = '#3F4D42';
          boxBorder = '#556659';
        } else {
          boxColor = '#EF4444';
          boxBorder = '#F87171';
        }
      }
      ctx.fillStyle = boxColor;
      ctx.strokeStyle = boxBorder;
      ctx.lineWidth = 1.5;
      roundRect(ctx, 52 + b * (boxSize + boxGap), 320, boxSize, boxSize, 6);
      ctx.fill();
      ctx.stroke();
    }

    // Load featured song cover image
    const artImg = await loadImage(data.song.artworkUrl);

    // Right Side: Large Featured Song Card with Cover Art
    const cardX = 640;
    const cardY = 138;
    const cardW = width - 640 - 52;
    const cardH = height - 138 - 80;

    ctx.fillStyle = '#141A15';
    ctx.strokeStyle = '#222B24';
    ctx.lineWidth = 1.5;
    roundRect(ctx, cardX, cardY, cardW, cardH, 20);
    ctx.fill();
    ctx.stroke();

    const artSize = 160;
    const artX = cardX + (cardW - artSize) / 2;
    const artY = cardY + 24;

    ctx.save();
    roundRect(ctx, artX, artY, artSize, artSize, 16);
    ctx.clip();
    if (artImg) {
      ctx.drawImage(artImg, artX, artY, artSize, artSize);
    } else {
      ctx.fillStyle = '#1C221D';
      ctx.fillRect(artX, artY, artSize, artSize);
      ctx.fillStyle = '#2AC769';
      ctx.font = '700 36px sans-serif';
      ctx.fillText('🎵', artX + 60, artY + 98);
    }
    ctx.restore();

    ctx.strokeStyle = '#2D3A31';
    ctx.lineWidth = 1.5;
    roundRect(ctx, artX, artY, artSize, artSize, 16);
    ctx.stroke();

    // Song Title & Artist
    ctx.textAlign = 'center';
    ctx.fillStyle = '#EDF2EE';
    ctx.font = '800 22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const displayTitle = data.song.title.length > 28 ? `${data.song.title.slice(0, 27)}…` : data.song.title;
    ctx.fillText(displayTitle, cardX + cardW / 2, artY + artSize + 36);

    ctx.fillStyle = '#BAC6BD';
    ctx.font = '600 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const displayArtist = data.song.artist.length > 32 ? `${data.song.artist.slice(0, 31)}…` : data.song.artist;
    ctx.fillText(displayArtist, cardX + cardW / 2, artY + artSize + 60);

    ctx.fillStyle = '#727F75';
    ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(`${data.song.genre} · ${data.song.releaseYear}`, cardX + cardW / 2, artY + artSize + 82);
    ctx.textAlign = 'left';
  }

  // 6. Watermark Footer
  ctx.fillStyle = '#6E7C72';
  ctx.font = '500 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Can you guess Nepali songs in 0.5s? Play at SonglessNP', 52, height - 38);

  ctx.fillStyle = '#2AC769';
  ctx.font = '700 12px monospace';
  ctx.fillText('venchy-np.github.io/SonglessNP', width - 290, height - 38);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      resolve(blob);
    }, 'image/png');
  });
}

export async function downloadResultCardPng(
  data: ResultCardData,
  fileName?: string,
): Promise<boolean> {
  try {
    const blob = await generateResultCardImage(data);
    if (!blob) return false;

    const defaultName =
      data.type === 'daily'
        ? `songlessnp-daily-${data.dateKey}-16x9.png`
        : `songlessnp-${data.song.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-16x9.png`;

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName || defaultName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}
