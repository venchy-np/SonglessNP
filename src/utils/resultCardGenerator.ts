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

export function generateResultCardImage(data: ResultCardData): Promise<Blob | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(null);
      return;
    }

    const scale = 2; // High-DPI 2x scale for razor-sharp rendering on Retina/mobile
    const width = 640;
    const height = data.type === 'daily' ? 760 : 620;

    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      resolve(null);
      return;
    }

    ctx.scale(scale, scale);

    // Deep modern dark background
    ctx.fillStyle = '#0D110E';
    ctx.fillRect(0, 0, width, height);

    // Subtle ambient glow at top
    const glow = ctx.createRadialGradient(width / 2, 0, 10, width / 2, 0, 400);
    glow.addColorStop(0, 'rgba(42, 199, 105, 0.12)');
    glow.addColorStop(1, 'rgba(13, 17, 14, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    // Outer subtle card border
    ctx.strokeStyle = '#222B24';
    ctx.lineWidth = 1.5;
    roundRect(ctx, 16, 16, width - 32, height - 32, 20);
    ctx.stroke();

    // Top Header: SonglessNP Brand Pulse
    ctx.fillStyle = '#2AC769';
    ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('SonglessNP', 40, 56);

    ctx.fillStyle = '#7C897F';
    ctx.font = '500 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('NEPALI MUSIC GUESSING GAME', 40, 74);

    // Divider
    ctx.strokeStyle = '#1D241F';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(40, 92);
    ctx.lineTo(width - 40, 92);
    ctx.stroke();

    if (data.type === 'daily') {
      // Daily Mode Headline
      ctx.fillStyle = '#8E9C91';
      ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(`TODAY'S CHALLENGE · ${data.dateKey}`, 40, 122);

      // Hard Mode Tag
      ctx.fillStyle = '#2AC769';
      ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText('HARD MODE (0.5s START)', width - 200, 122);

      // Big Score Display
      ctx.fillStyle = '#EDF2EE';
      ctx.font = '800 44px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(`${data.totalScore}`, 40, 172);

      const scoreWidth = ctx.measureText(`${data.totalScore}`).width;
      ctx.fillStyle = '#6E7C72';
      ctx.font = '500 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(' / 500 PTS', 40 + scoreWidth + 4, 172);

      // Solved & Streak info
      const solved = data.rounds.filter((r) => r.status === 'won').length;
      ctx.fillStyle = '#9FB0A3';
      ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(`Solved: ${solved}/5 · Streak: ${data.streak} 🔥`, 40, 202);

      // 5-Track Breakdown Container
      let currentY = 226;
      for (let i = 0; i < 5; i++) {
        const round = data.rounds[i];
        const song = data.songs[i];
        if (!round || !song) continue;

        // Card row background
        ctx.fillStyle = '#141A15';
        ctx.strokeStyle = '#222B24';
        ctx.lineWidth = 1;
        roundRect(ctx, 40, currentY, width - 80, 72, 12);
        ctx.fill();
        ctx.stroke();

        // Song index & title
        ctx.fillStyle = '#7C897F';
        ctx.font = '700 12px monospace';
        ctx.fillText(`${i + 1}.`, 54, currentY + 28);

        ctx.fillStyle = '#EDF2EE';
        ctx.font = '700 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        const titleStr = song.title.length > 28 ? `${song.title.slice(0, 27)}…` : song.title;
        ctx.fillText(titleStr, 76, currentY + 28);

        ctx.fillStyle = '#94A097';
        ctx.font = '500 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        const artistStr = song.artist.length > 30 ? `${song.artist.slice(0, 29)}…` : song.artist;
        ctx.fillText(artistStr, 76, currentY + 48);

        // Score tag
        const won = round.status === 'won';
        ctx.fillStyle = won ? '#3CE07E' : '#727F75';
        ctx.font = '700 13px monospace';
        const scoreLabel = won ? `+${round.score} pts` : 'Missed';
        ctx.fillText(scoreLabel, width - 130, currentY + 28);

        // 5 Attempt tiles
        const boxSize = 10;
        const boxGap = 4;
        const boxesStartX = width - 130;
        const boxesY = currentY + 40;

        for (let b = 0; b < 5; b++) {
          const attempt = round.attempts[b];
          let boxColor = '#1F2721';
          if (attempt) {
            if (attempt.match === 'exact') boxColor = '#2AC769';
            else if (attempt.match === 'artist') boxColor = '#F59E0B';
            else if (attempt.type === 'skip') boxColor = '#3F4D42';
            else boxColor = '#EF4444';
          }
          ctx.fillStyle = boxColor;
          roundRect(ctx, boxesStartX + b * (boxSize + boxGap), boxesY, boxSize, boxSize, 2);
          ctx.fill();
        }

        currentY += 82;
      }
    } else {
      // Unlimited Mode Headline
      ctx.fillStyle = '#8E9C91';
      ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(`UNLIMITED MODE · ${data.difficultyLabel.toUpperCase()} DIFFICULTY`, 40, 126);

      const won = data.status === 'won';
      ctx.fillStyle = won ? '#3CE07E' : '#F87171';
      ctx.font = '800 42px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(won ? `+${data.scoreEarned} PTS` : 'ROUND MISSED', 40, 178);

      ctx.fillStyle = '#9FB0A3';
      ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(
        won
          ? `Solved in ${data.attempts.length} ${data.attempts.length === 1 ? 'try' : 'tries'}`
          : 'Could not guess track within 5 attempts',
        40,
        206,
      );

      // Featured Song Card
      ctx.fillStyle = '#141A15';
      ctx.strokeStyle = '#222B24';
      ctx.lineWidth = 1;
      roundRect(ctx, 40, 230, width - 80, 150, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#EDF2EE';
      ctx.font = '800 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(data.song.title, 60, 275);

      ctx.fillStyle = '#BAC6BD';
      ctx.font = '500 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(data.song.artist, 60, 305);

      ctx.fillStyle = '#727F75';
      ctx.font = '500 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(`${data.song.genre} · ${data.song.releaseYear}`, 60, 335);

      // Attempt visual tiles
      ctx.fillStyle = '#94A097';
      ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText('Attempt Breakdown:', 40, 420);

      const boxSize = 22;
      const boxGap = 8;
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
        roundRect(ctx, 40 + b * (boxSize + boxGap), 435, boxSize, boxSize, 4);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Modern Aesthetic Watermark Footer
    ctx.fillStyle = '#6E7C72';
    ctx.font = '500 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('Can you guess Nepali songs in 0.5s? Play at SonglessNP', 40, height - 38);

    ctx.fillStyle = '#2AC769';
    ctx.font = '600 11px monospace';
    ctx.fillText('songlessnp.com', width - 145, height - 38);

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
        ? `songlessnp-daily-${data.dateKey}.png`
        : `songlessnp-${data.song.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;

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
