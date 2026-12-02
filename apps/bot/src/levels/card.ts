import { createCanvas, loadImage, type Image } from '@napi-rs/canvas';
import {
  normalizeHex,
  opacityToAlpha,
  resolveCardStyle,
  type LevelCardStyle,
} from '@betterbot/discord';

export interface LevelCardInput {
  username: string;
  avatarUrl: string;
  level: number;
  current: number;
  needed: number;
  rank: number;
  /** Estilo propio del miembro, si tiene uno configurado. */
  userCard?: LevelCardStyle | null;
  /** Estilo del servidor, usado como respaldo. */
  serverCard?: LevelCardStyle | null;
}

const WIDTH = 800;
const HEIGHT = 220;

async function fetchImage(url: string | null | undefined): Promise<Image | null> {
  if (!url) {
    return null;
  }

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) {
      return null;
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    return await loadImage(buffer);
  } catch {
    return null;
  }
}

function clipCircle(
  context: ReturnType<ReturnType<typeof createCanvas>['getContext']>,
  x: number,
  y: number,
  radius: number,
) {
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.closePath();
  context.clip();
}

/**
 * Genera la tarjeta de nivel como PNG. El estilo se resuelve con
 * `resolveCardStyle`, de modo que el fondo y los colores del miembro tienen
 * prioridad y el resto se hereda del servidor.
 */
export async function renderLevelCard(input: LevelCardInput): Promise<Buffer> {
  const style = resolveCardStyle(input.userCard ?? null, input.serverCard ?? null);
  const accent = normalizeHex(style.accent, '#eef1f6');
  const barColor = normalizeHex(style.color, '#5865f2');

  const canvas = createCanvas(WIDTH, HEIGHT);
  const context = canvas.getContext('2d');

  const gradient = context.createLinearGradient(0, 0, WIDTH, HEIGHT);
  gradient.addColorStop(0, '#12151d');
  gradient.addColorStop(1, '#1c2040');
  context.fillStyle = gradient;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  const background = await fetchImage(style.background);
  if (background) {
    context.save();
    context.globalAlpha = opacityToAlpha(style.opacity);
    context.drawImage(background, 0, 0, WIDTH, HEIGHT);
    context.restore();
  }

  context.fillStyle = '#191d27';
  context.fillRect(24, 24, WIDTH - 48, HEIGHT - 48);

  const avatar = await fetchImage(input.avatarUrl);
  const centerX = 110;
  const centerY = HEIGHT / 2;

  context.save();
  clipCircle(context, centerX, centerY, 64);
  if (avatar) {
    context.drawImage(avatar, centerX - 64, centerY - 64, 128, 128);
  } else {
    context.fillStyle = barColor;
    context.fillRect(centerX - 64, centerY - 64, 128, 128);
    context.fillStyle = accent;
    context.font = 'bold 48px sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(input.username.slice(0, 1).toUpperCase(), centerX, centerY);
  }
  context.restore();

  context.strokeStyle = barColor;
  context.lineWidth = 4;
  context.beginPath();
  context.arc(centerX, centerY, 64, 0, Math.PI * 2);
  context.stroke();

  context.fillStyle = accent;
  context.font = 'bold 34px sans-serif';
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  context.fillText(input.username.slice(0, 24), 210, 88);

  context.fillStyle = '#9aa4b5';
  context.font = '20px sans-serif';
  context.fillText(`Nivel ${input.level}`, 210, 122);
  context.fillText(`Puesto #${input.rank}`, 380, 122);

  const barX = 210;
  const barY = 150;
  const barWidth = WIDTH - 210 - 60;
  const barHeight = 22;
  const ratio = input.needed > 0 ? Math.min(1, input.current / input.needed) : 0;

  context.fillStyle = '#232833';
  context.beginPath();
  context.roundRect(barX, barY, barWidth, barHeight, 11);
  context.fill();

  if (ratio > 0) {
    context.fillStyle = barColor;
    context.beginPath();
    context.roundRect(barX, barY, Math.max(barHeight, barWidth * ratio), barHeight, 11);
    context.fill();
  }

  context.fillStyle = '#9aa4b5';
  context.font = '16px sans-serif';
  context.fillText(`${input.current} / ${input.needed} XP`, barX, barY + 50);

  return canvas.encode('png');
}
