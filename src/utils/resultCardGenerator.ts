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

export interface UnlimitedSetResultCardData {
  type: 'unlimited-set';
  setNumber: number;
  difficultyLabel: string;
  genre: string;
  maxScore: number;
  totalScore: number;
  streak: number;
  rounds: DailyRoundResult[];
  songs: NepaliSong[];
}

export type ResultCardData =
  | DailyResultCardData
  | UnlimitedResultCardData
  | UnlimitedSetResultCardData;

const FONT_DISPLAY = '"Outfit", "DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const FONT_SANS = '"DM Sans", "Outfit", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

const PALETTE = {
  bgBase: '#060D08',
  textPrimary: '#EFF4F0',
  textSecondary: '#8E9C93',
  textMuted: '#728077',
  accent: '#45DA82',
  accentBright: '#54EE93',
  cardBg: 'rgba(8, 15, 10, 0.72)',
  cardBorder: '#1E2C23',
  rowDivider: '#17211A',
  kpiDivider: '#27342C',
  footerLine: '#233128',
  missRed: '#E05B5B',
  artistAmber: '#DF922D',
  skipGray: '#7E8C83',
};

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function measureTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  tracking: number,
): number {
  if (!text.length) return 0;
  let total = 0;
  for (let i = 0; i < text.length; i++) {
    total += ctx.measureText(text[i]).width;
    if (i < text.length - 1) total += tracking;
  }
  return total;
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  tracking: number,
  align: 'left' | 'center' | 'right' = 'left',
): number {
  const totalWidth = measureTrackedText(ctx, text, tracking);
  let cursorX = x;
  if (align === 'center') {
    cursorX = x - totalWidth / 2;
  } else if (align === 'right') {
    cursorX = x - totalWidth;
  }

  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    ctx.fillText(ch, cursorX, y);
    cursorX += ctx.measureText(ch).width + tracking;
  }
  ctx.textAlign = prevAlign;
  return totalWidth;
}

function loadSingleImage(url: string, timeoutMs = 4500): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    let settled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';

    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    img.onload = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(img);
      }
    };

    img.onerror = () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(null);
      }
    };

    img.src = url;
  });
}

async function loadArtworkImage(
  url?: string | null,
  preferHighRes = false,
): Promise<HTMLImageElement | null> {
  if (!url) return null;
  if (preferHighRes && /300x300bb/.test(url)) {
    const hiResUrl = url.replace(/300x300bb/, '600x600bb');
    const hiResImg = await loadSingleImage(hiResUrl);
    if (hiResImg) return hiResImg;
  }
  return loadSingleImage(url);
}

function drawArtworkFallback(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
) {
  ctx.fillStyle = '#131D16';
  ctx.fillRect(x, y, size, size);

  const cx = x + size / 2;
  const cy = y + size / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(69, 218, 130, 0.14)';
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.34, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = PALETTE.accent;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(2, size * 0.045);

  const s = size / 48;
  ctx.beginPath();
  ctx.moveTo(x + 15 * s, y + 29 * s);
  ctx.quadraticCurveTo(x + 24 * s, y + 27.4 * s, x + 33 * s, y + 30.2 * s);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x + 17 * s, y + 22.8 * s);
  ctx.quadraticCurveTo(x + 24.8 * s, y + 21.2 * s, x + 32.4 * s, y + 24 * s);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x + 19 * s, y + 16.8 * s);
  ctx.quadraticCurveTo(x + 25.2 * s, y + 15.6 * s, x + 31.6 * s, y + 17.8 * s);
  ctx.stroke();
  ctx.restore();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  size: number,
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) {
    ctx.drawImage(img, x, y, size, size);
    return;
  }
  const srcSize = Math.min(iw, ih);
  const sx = (iw - srcSize) / 2;
  const sy = (ih - srcSize) / 2;
  ctx.drawImage(img, sx, sy, srcSize, srcSize, x, y, size, size);
}

/**
 * Draws the atmospheric deep-emerald 9:16 backdrop and the signature
 * top-left and bottom-right luminous emerald-glass circular arcs.
 */
function drawBackdropAndArcs(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
) {
  // Base dark obsidian forest fill
  ctx.fillStyle = PALETTE.bgBase;
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient deep emerald corner & upper-right washes
  const upperRightGlow = ctx.createRadialGradient(920, 420, 20, 920, 420, 860);
  upperRightGlow.addColorStop(0, 'rgba(18, 72, 38, 0.42)');
  upperRightGlow.addColorStop(0.5, 'rgba(10, 44, 23, 0.16)');
  upperRightGlow.addColorStop(1, 'rgba(6, 13, 8, 0)');
  ctx.fillStyle = upperRightGlow;
  ctx.fillRect(0, 0, width, height);

  const lowerLeftGlow = ctx.createRadialGradient(140, 1780, 20, 140, 1780, 740);
  lowerLeftGlow.addColorStop(0, 'rgba(14, 58, 31, 0.30)');
  lowerLeftGlow.addColorStop(0.55, 'rgba(8, 34, 18, 0.12)');
  lowerLeftGlow.addColorStop(1, 'rgba(6, 13, 8, 0)');
  ctx.fillStyle = lowerLeftGlow;
  ctx.fillRect(0, 0, width, height);

  // 1. Top-Left Outer Translucent Emerald Glass Arc
  ctx.save();
  const tlOuterCx = 42;
  const tlOuterCy = -132;
  const tlOuterR = 572;
  const tlOuterGrad = ctx.createRadialGradient(
    tlOuterCx,
    tlOuterCy,
    180,
    tlOuterCx,
    tlOuterCy,
    tlOuterR,
  );
  tlOuterGrad.addColorStop(0, 'rgba(7, 22, 13, 0.04)');
  tlOuterGrad.addColorStop(0.65, 'rgba(16, 62, 34, 0.14)');
  tlOuterGrad.addColorStop(1, 'rgba(34, 128, 70, 0.25)');
  ctx.fillStyle = tlOuterGrad;
  ctx.beginPath();
  ctx.arc(tlOuterCx, tlOuterCy, tlOuterR, 0, Math.PI * 2);
  ctx.fill();

  const tlOuterStroke = ctx.createLinearGradient(0, 440, 600, 0);
  tlOuterStroke.addColorStop(0, 'rgba(54, 174, 100, 0.08)');
  tlOuterStroke.addColorStop(0.45, 'rgba(68, 210, 124, 0.34)');
  tlOuterStroke.addColorStop(1, 'rgba(84, 240, 146, 0.68)');
  ctx.strokeStyle = tlOuterStroke;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(tlOuterCx, tlOuterCy, tlOuterR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 2. Top-Left Inner Luminous Emerald Glass Arc
  ctx.save();
  const tlInnerCx = -12;
  const tlInnerCy = -108;
  const tlInnerR = 398;
  const tlInnerGrad = ctx.createRadialGradient(
    tlInnerCx,
    tlInnerCy,
    80,
    tlInnerCx,
    tlInnerCy,
    tlInnerR,
  );
  tlInnerGrad.addColorStop(0, 'rgba(8, 28, 16, 0.30)');
  tlInnerGrad.addColorStop(0.55, 'rgba(20, 82, 44, 0.36)');
  tlInnerGrad.addColorStop(0.88, 'rgba(42, 152, 84, 0.44)');
  tlInnerGrad.addColorStop(1, 'rgba(72, 222, 132, 0.56)');
  ctx.fillStyle = tlInnerGrad;
  ctx.beginPath();
  ctx.arc(tlInnerCx, tlInnerCy, tlInnerR, 0, Math.PI * 2);
  ctx.fill();

  const tlInnerStroke = ctx.createLinearGradient(0, 290, 385, 0);
  tlInnerStroke.addColorStop(0, 'rgba(72, 224, 134, 0.72)');
  tlInnerStroke.addColorStop(0.55, 'rgba(92, 245, 152, 0.92)');
  tlInnerStroke.addColorStop(1, 'rgba(64, 212, 124, 0.52)');
  ctx.strokeStyle = tlInnerStroke;
  ctx.lineWidth = 2.5;
  ctx.shadowColor = 'rgba(69, 218, 130, 0.52)';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.arc(tlInnerCx, tlInnerCy, tlInnerR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 3. Bottom-Right Outer Subtle Arc
  ctx.save();
  const brOuterCx = 1132;
  const brOuterCy = 2262;
  const brOuterR = 550;
  const brOuterGrad = ctx.createRadialGradient(
    brOuterCx,
    brOuterCy,
    240,
    brOuterCx,
    brOuterCy,
    brOuterR,
  );
  brOuterGrad.addColorStop(0, 'rgba(7, 22, 13, 0.05)');
  brOuterGrad.addColorStop(1, 'rgba(32, 120, 66, 0.22)');
  ctx.fillStyle = brOuterGrad;
  ctx.beginPath();
  ctx.arc(brOuterCx, brOuterCy, brOuterR, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(66, 204, 120, 0.24)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(brOuterCx, brOuterCy, brOuterR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 4. Bottom-Right Primary Luminous Emerald Glass Arc
  ctx.save();
  const brInnerCx = 1142;
  const brInnerCy = 2260;
  const brInnerR = 512;
  const brInnerGrad = ctx.createRadialGradient(
    brInnerCx,
    brInnerCy,
    180,
    brInnerCx,
    brInnerCy,
    brInnerR,
  );
  brInnerGrad.addColorStop(0, 'rgba(8, 28, 16, 0.28)');
  brInnerGrad.addColorStop(0.6, 'rgba(22, 86, 46, 0.36)');
  brInnerGrad.addColorStop(0.9, 'rgba(44, 158, 88, 0.48)');
  brInnerGrad.addColorStop(1, 'rgba(78, 232, 138, 0.58)');
  ctx.fillStyle = brInnerGrad;
  ctx.beginPath();
  ctx.arc(brInnerCx, brInnerCy, brInnerR, 0, Math.PI * 2);
  ctx.fill();

  const brStroke = ctx.createLinearGradient(710, 1920, 1080, 1750);
  brStroke.addColorStop(0, 'rgba(68, 214, 126, 0.55)');
  brStroke.addColorStop(0.5, 'rgba(92, 245, 152, 0.92)');
  brStroke.addColorStop(1, 'rgba(70, 218, 128, 0.65)');
  ctx.strokeStyle = brStroke;
  ctx.lineWidth = 2.5;
  ctx.shadowColor = 'rgba(69, 218, 130, 0.5)';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.arc(brInnerCx, brInnerCy, brInnerR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws the minimalist calendar vector icon matching the reference design.
 */
function drawCalendarIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const bodyY = y + size * 0.14;
  const bodyH = size * 0.86;
  roundRect(ctx, x, bodyY, size, bodyH, 5);
  ctx.stroke();

  // Top binder rings
  const ringTop = y;
  const ringBottom = bodyY + size * 0.14;
  ctx.beginPath();
  ctx.moveTo(x + size * 0.3, ringTop);
  ctx.lineTo(x + size * 0.3, ringBottom);
  ctx.moveTo(x + size * 0.7, ringTop);
  ctx.lineTo(x + size * 0.7, ringBottom);
  ctx.stroke();

  // Header divider line
  const headerLineY = bodyY + bodyH * 0.32;
  ctx.beginPath();
  ctx.moveTo(x, headerLineY);
  ctx.lineTo(x + size, headerLineY);
  ctx.stroke();

  // Minimalist 3x2 date dots inside
  const dotR = 1.4;
  const cols = [0.28, 0.5, 0.72];
  const rows = [0.56, 0.78];
  for (const ry of rows) {
    for (const rx of cols) {
      ctx.beginPath();
      ctx.arc(x + size * rx, bodyY + bodyH * ry, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawTopHeroSection(
  ctx: CanvasRenderingContext2D,
  width: number,
  subtitleLabel: string,
  metaLabel: string,
) {
  const cardRightX = width - 68; // 1012
  const textLeftX = 112;

  // Top-right "by venchy" credit
  ctx.fillStyle = 'rgba(216, 226, 219, 0.74)';
  ctx.font = `500 22px ${FONT_SANS}`;
  drawTrackedText(ctx, 'by venchy', cardRightX, 92, 6, 'right');

  // Two-line Hero Title: "Guess Music" / "By Snippets"
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.textPrimary;
  ctx.font = `600 84px ${FONT_DISPLAY}`;
  ctx.fillText('Guess Music', textLeftX, 468);

  const byText = 'By ';
  ctx.fillStyle = PALETTE.textPrimary;
  ctx.fillText(byText, textLeftX, 558);
  const byW = ctx.measureText(byText).width;

  ctx.fillStyle = PALETTE.accent;
  ctx.fillText('Snippets', textLeftX + byW, 558);

  // Tracked uppercase subtitle + fading emerald rule
  ctx.fillStyle = PALETTE.textSecondary;
  ctx.font = `500 23px ${FONT_SANS}`;
  const subW = drawTrackedText(ctx, subtitleLabel, textLeftX, 634, 9.5, 'left');

  const ruleStartX = textLeftX + subW + 34;
  const ruleEndX = cardRightX;
  if (ruleEndX > ruleStartX + 40) {
    const ruleY = 625;
    const ruleGrad = ctx.createLinearGradient(ruleStartX, ruleY, ruleEndX, ruleY);
    ruleGrad.addColorStop(0, 'rgba(69, 218, 130, 0.78)');
    ruleGrad.addColorStop(0.45, 'rgba(69, 218, 130, 0.25)');
    ruleGrad.addColorStop(1, 'rgba(69, 218, 130, 0)');
    ctx.strokeStyle = ruleGrad;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ruleStartX, ruleY);
    ctx.lineTo(ruleEndX, ruleY);
    ctx.stroke();
  }

  // Calendar icon + Date / Mode label
  drawCalendarIcon(ctx, textLeftX, 678, 28, '#839188');
  ctx.fillStyle = '#9AA89F';
  ctx.font = `500 26px ${FONT_SANS}`;
  ctx.fillText(fitText(ctx, metaLabel, cardRightX - (textLeftX + 46)), textLeftX + 46, 702);
}

function drawFooterTagline(ctx: CanvasRenderingContext2D, width: number) {
  const centerX = width / 2;
  const y = 1728;
  const leftEdge = 68;
  const rightEdge = width - 68;

  ctx.fillStyle = '#85938A';
  ctx.font = `500 20px ${FONT_SANS}`;
  const textW = drawTrackedText(
    ctx,
    'HOW WELL DO YOU KNOW MUSIC?',
    centerX,
    y,
    6.5,
    'center',
  );

  const lineY = y - 7;
  const gap = 28;
  ctx.strokeStyle = PALETTE.footerLine;
  ctx.lineWidth = 1.5;

  ctx.beginPath();
  ctx.moveTo(leftEdge, lineY);
  ctx.lineTo(centerX - textW / 2 - gap, lineY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(centerX + textW / 2 + gap, lineY);
  ctx.lineTo(rightEdge, lineY);
  ctx.stroke();
}

function getAttemptOutcomeMeta(attempt?: GuessAttempt) {
  if (!attempt) {
    return {
      color: PALETTE.textMuted,
      dot: '#26332B',
      label: 'Unused',
    };
  }
  if (attempt.match === 'exact') {
    return {
      color: PALETTE.accent,
      dot: PALETTE.accent,
      label: 'Exact Match',
    };
  }
  if (attempt.match === 'artist') {
    return {
      color: PALETTE.artistAmber,
      dot: PALETTE.artistAmber,
      label: 'Artist Match',
    };
  }
  if (attempt.type === 'skip') {
    return {
      color: PALETTE.skipGray,
      dot: '#515E55',
      label: 'Skipped',
    };
  }
  return {
    color: PALETTE.missRed,
    dot: PALETTE.missRed,
    label: 'Wrong Guess',
  };
}

export async function generateResultCardImage(data: ResultCardData): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;

  try {
    await document.fonts?.ready;
  } catch {
    // Proceed with fallback fonts if font loading status is unavailable
  }

  const scale = 2; // 2160x3840 crisp 9:16 Instagram Story resolution
  const width = 1080;
  const height = 1920;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(scale, scale);

  // Backdrop & emerald glass arcs
  drawBackdropAndArcs(ctx, width, height);

  if (data.type === 'daily' || data.type === 'unlimited-set') {
    const isDaily = data.type === 'daily';
    const maxScore = isDaily ? 500 : data.maxScore;
    const subtitleLabel = isDaily ? 'DAILY CHALLENGE' : 'UNLIMITED MODE';
    const metaLabel = isDaily
      ? data.dateKey
      : `Set #${data.setNumber} · ${data.difficultyLabel} · ${data.genre}`;

    drawTopHeroSection(ctx, width, subtitleLabel, metaLabel);

    // 3-Column KPI Strip (x = 68..1012)
    const cardX = 68;
    const cardW = width - cardX * 2; // 944
    const div1X = 492;
    const div2X = 796;
    const divTop = 796;
    const divBottom = 892;

    ctx.strokeStyle = PALETTE.kpiDivider;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(div1X, divTop);
    ctx.lineTo(div1X, divBottom);
    ctx.moveTo(div2X, divTop);
    ctx.lineTo(div2X, divBottom);
    ctx.stroke();

    // KPI 1: Total Score / Max
    const col1Center = (cardX + div1X) / 2;
    const scoreStr = `${data.totalScore}`;
    const denomStr = ` / ${maxScore}`;

    ctx.font = `700 60px ${FONT_DISPLAY}`;
    const scoreW = ctx.measureText(scoreStr).width;
    ctx.font = `500 39px ${FONT_DISPLAY}`;
    const denomW = ctx.measureText(denomStr).width;
    const kpi1StartX = col1Center - (scoreW + denomW) / 2;

    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.textPrimary;
    ctx.font = `700 60px ${FONT_DISPLAY}`;
    ctx.fillText(scoreStr, kpi1StartX, 858);

    ctx.fillStyle = PALETTE.textMuted;
    ctx.font = `500 39px ${FONT_DISPLAY}`;
    ctx.fillText(denomStr, kpi1StartX + scoreW, 858);

    // KPI 2: Solved / Total
    const solved = data.rounds.filter((r) => r.status === 'won').length;
    const totalTracks = Math.max(1, data.songs.length);
    const col2Center = (div1X + div2X) / 2;

    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.textPrimary;
    ctx.font = `600 42px ${FONT_DISPLAY}`;
    ctx.fillText(`${solved}/${totalTracks}`, col2Center, 836);

    ctx.fillStyle = PALETTE.textSecondary;
    ctx.font = `500 22px ${FONT_SANS}`;
    ctx.fillText('Solved', col2Center, 876);

    // KPI 3: Streak
    const col3Center = (div2X + cardX + cardW) / 2;
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `600 42px ${FONT_DISPLAY}`;
    ctx.fillText(`${data.streak}`, col3Center, 836);

    ctx.fillStyle = PALETTE.textSecondary;
    ctx.font = `500 22px ${FONT_SANS}`;
    ctx.fillText('Streak', col3Center, 876);
    ctx.textAlign = 'left';

    // 5-Track Unified Container
    const listY = 928;
    const listH = 710;
    const listRadius = 34;

    ctx.fillStyle = PALETTE.cardBg;
    ctx.strokeStyle = PALETTE.cardBorder;
    ctx.lineWidth = 1.5;
    roundRect(ctx, cardX, listY, cardW, listH, listRadius);
    ctx.fill();
    ctx.stroke();

    const artImages = await Promise.all(
      data.songs.slice(0, 5).map((s) => loadArtworkImage(s.artworkUrl, false)),
    );

    const rowCount = 5;
    const rowH = listH / rowCount; // 142

    for (let i = 0; i < data.songs.length && i < rowCount; i++) {
      const round = data.rounds[i];
      const song = data.songs[i];
      const img = artImages[i];
      const rowTop = listY + i * rowH;

      // Internal hairline divider between rows
      if (i > 0) {
        ctx.strokeStyle = PALETTE.rowDivider;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cardX + 24, rowTop);
        ctx.lineTo(cardX + cardW - 24, rowTop);
        ctx.stroke();
      }

      if (!round || !song) continue;

      // Track index ("1." .. "5.")
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.textMuted;
      ctx.font = `500 26px ${FONT_SANS}`;
      ctx.fillText(`${i + 1}.`, 114, rowTop + rowH / 2 + 1);
      ctx.textBaseline = 'alphabetic';

      // Rounded square album artwork
      const artSize = 96;
      const artX = 202;
      const artY = rowTop + (rowH - artSize) / 2;

      ctx.save();
      roundRect(ctx, artX, artY, artSize, artSize, 14);
      ctx.clip();
      if (img) {
        drawCoverImage(ctx, img, artX, artY, artSize);
      } else {
        drawArtworkFallback(ctx, artX, artY, artSize);
      }
      ctx.restore();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
      ctx.lineWidth = 1;
      roundRect(ctx, artX, artY, artSize, artSize, 14);
      ctx.stroke();

      // Song Title & Artist
      const textX = artX + artSize + 48;
      const rightEdgeX = cardX + cardW - 44; // 968
      const scoreReserve = 136;
      const textMaxW = rightEdgeX - scoreReserve - textX;

      ctx.fillStyle = PALETTE.textPrimary;
      ctx.font = `600 29px ${FONT_SANS}`;
      ctx.fillText(fitText(ctx, song.title, textMaxW), textX, rowTop + 61);

      ctx.fillStyle = '#7E8C83';
      ctx.font = `400 23px ${FONT_SANS}`;
      ctx.fillText(fitText(ctx, song.artist, textMaxW), textX, rowTop + 98);

      // Right-aligned score (+N) & outcome ("N try/tries" or "Missed")
      const won = round.status === 'won';
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.accent;
      ctx.font = `600 28px ${FONT_SANS}`;
      ctx.fillText(`+${round.score}`, rightEdgeX, rowTop + 61);

      ctx.fillStyle = '#7E8C83';
      ctx.font = `500 22px ${FONT_SANS}`;
      const outcomeText = won
        ? `${round.attempts.length} ${round.attempts.length === 1 ? 'try' : 'tries'}`
        : 'Missed';
      ctx.fillText(outcomeText, rightEdgeX, rowTop + 98);
      ctx.textAlign = 'left';
    }
  } else {
    // Single-Round Unlimited Mode — Matching 9:16 Architecture
    const won = data.status === 'won';
    const metaLabel = `${data.difficultyLabel} · ${data.song.genre} · ${data.song.releaseYear}`;
    drawTopHeroSection(ctx, width, 'UNLIMITED MODE', metaLabel);

    const cardX = 68;
    const cardW = width - cardX * 2; // 944
    const div1X = 492;
    const div2X = 796;
    const divTop = 796;
    const divBottom = 892;

    ctx.strokeStyle = PALETTE.kpiDivider;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(div1X, divTop);
    ctx.lineTo(div1X, divBottom);
    ctx.moveTo(div2X, divTop);
    ctx.lineTo(div2X, divBottom);
    ctx.stroke();

    // KPI 1: Score Earned / Max
    const col1Center = (cardX + div1X) / 2;
    const maxRoundScore =
      data.difficultyLabel.toLowerCase() === 'hard'
        ? 200
        : data.difficultyLabel.toLowerCase() === 'medium'
          ? 150
          : 100;
    const scoreStr = `${data.scoreEarned}`;
    const denomStr = ` / ${maxRoundScore}`;

    ctx.font = `700 60px ${FONT_DISPLAY}`;
    const scoreW = ctx.measureText(scoreStr).width;
    ctx.font = `500 39px ${FONT_DISPLAY}`;
    const denomW = ctx.measureText(denomStr).width;
    const kpi1StartX = col1Center - (scoreW + denomW) / 2;

    ctx.fillStyle = PALETTE.textPrimary;
    ctx.font = `700 60px ${FONT_DISPLAY}`;
    ctx.fillText(scoreStr, kpi1StartX, 858);

    ctx.fillStyle = PALETTE.textMuted;
    ctx.font = `500 39px ${FONT_DISPLAY}`;
    ctx.fillText(denomStr, kpi1StartX + scoreW, 858);

    // KPI 2: Attempts
    const col2Center = (div1X + div2X) / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.textPrimary;
    ctx.font = `600 42px ${FONT_DISPLAY}`;
    ctx.fillText(`${data.attempts.length}/5`, col2Center, 836);

    ctx.fillStyle = PALETTE.textSecondary;
    ctx.font = `500 22px ${FONT_SANS}`;
    ctx.fillText('Attempts', col2Center, 876);

    // KPI 3: Result
    const col3Center = (div2X + cardX + cardW) / 2;
    ctx.fillStyle = won ? PALETTE.accent : PALETTE.missRed;
    ctx.font = `600 38px ${FONT_DISPLAY}`;
    ctx.fillText(won ? 'Solved' : 'Missed', col3Center, 836);

    ctx.fillStyle = PALETTE.textSecondary;
    ctx.font = `500 22px ${FONT_SANS}`;
    ctx.fillText('Result', col3Center, 876);
    ctx.textAlign = 'left';

    // Central Unified Container
    const listY = 928;
    const listH = 710;
    const listRadius = 34;

    ctx.fillStyle = PALETTE.cardBg;
    ctx.strokeStyle = PALETTE.cardBorder;
    ctx.lineWidth = 1.5;
    roundRect(ctx, cardX, listY, cardW, listH, listRadius);
    ctx.fill();
    ctx.stroke();

    // Top Track Showcase Header (220px tall)
    const headerH = 220;
    const artImg = await loadArtworkImage(data.song.artworkUrl, true);
    const artSize = 148;
    const artX = cardX + 46;
    const artY = listY + (headerH - artSize) / 2;

    ctx.save();
    roundRect(ctx, artX, artY, artSize, artSize, 18);
    ctx.clip();
    if (artImg) {
      drawCoverImage(ctx, artImg, artX, artY, artSize);
    } else {
      drawArtworkFallback(ctx, artX, artY, artSize);
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.lineWidth = 1;
    roundRect(ctx, artX, artY, artSize, artSize, 18);
    ctx.stroke();

    const infoX = artX + artSize + 36;
    const infoMaxW = cardX + cardW - 46 - infoX;

    ctx.fillStyle = PALETTE.accent;
    ctx.font = `600 20px ${FONT_SANS}`;
    ctx.fillText(
      won
        ? `SOLVED IN ${data.attempts.length} ${data.attempts.length === 1 ? 'TRY' : 'TRIES'}`
        : 'ROUND MISSED',
      infoX,
      listY + 72,
    );

    ctx.fillStyle = PALETTE.textPrimary;
    ctx.font = `600 36px ${FONT_DISPLAY}`;
    ctx.fillText(fitText(ctx, data.song.title, infoMaxW), infoX, listY + 120);

    ctx.fillStyle = PALETTE.textSecondary;
    ctx.font = `500 25px ${FONT_SANS}`;
    ctx.fillText(fitText(ctx, data.song.artist, infoMaxW), infoX, listY + 160);

    // 5 Attempt Rows below showcase
    const rowsTop = listY + headerH;
    const attemptRowH = (listH - headerH) / 5; // 98px

    for (let i = 0; i < 5; i++) {
      const rowTop = rowsTop + i * attemptRowH;
      const attempt = data.attempts[i];
      const meta = getAttemptOutcomeMeta(attempt);

      ctx.strokeStyle = PALETTE.rowDivider;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cardX + 24, rowTop);
      ctx.lineTo(cardX + cardW - 24, rowTop);
      ctx.stroke();

      const midY = rowTop + attemptRowH / 2 + 1;
      ctx.textBaseline = 'middle';

      ctx.fillStyle = PALETTE.textMuted;
      ctx.font = `500 24px ${FONT_SANS}`;
      ctx.fillText(`${i + 1}.`, 114, midY);

      // Status dot indicator
      ctx.fillStyle = meta.dot;
      ctx.beginPath();
      ctx.arc(176, midY - 1, 7, 0, Math.PI * 2);
      ctx.fill();

      // Guess text or placeholder
      const guessLabel = attempt
        ? attempt.type === 'skip'
          ? 'Skipped clip'
          : attempt.title && attempt.artist
            ? `${attempt.title} — ${attempt.artist}`
            : attempt.title || attempt.rawInput || 'Submitted guess'
        : '—';
      ctx.fillStyle = attempt ? PALETTE.textPrimary : PALETTE.textMuted;
      ctx.font = `500 25px ${FONT_SANS}`;
      ctx.fillText(fitText(ctx, guessLabel, 520), 206, midY);

      // Right-aligned outcome label
      ctx.textAlign = 'right';
      ctx.fillStyle = meta.color;
      ctx.font = `600 24px ${FONT_SANS}`;
      ctx.fillText(meta.label, cardX + cardW - 44, midY);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }
  }

  drawFooterTagline(ctx, width);

  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => {
        resolve(blob);
      }, 'image/png');
    } catch {
      resolve(null);
    }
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
        ? `songlessnp-daily-${data.dateKey}-9x16.png`
        : data.type === 'unlimited-set'
          ? `songlessnp-unlimited-set-${data.setNumber}-9x16.png`
          : `songlessnp-${data.song.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-9x16.png`;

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
