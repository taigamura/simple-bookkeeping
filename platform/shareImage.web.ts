/**
 * shareImage (web) — no Skia view snapshot on web (CanvasKit stays out of the
 * bundle), so the caller's `drawWeb` paints the image onto a canvas and the
 * PNG downloads like the CSV export does (`shareFile.ts`).
 */
import type { ShareImageOptions } from './shareImage';

export type { ShareImageOptions } from './shareImage';

export async function shareImage({ filename, width, height, drawWeb }: ShareImageOptions): Promise<boolean> {
  if (!drawWeb || typeof document === 'undefined') return false;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  // Canvas text needs the webfonts resolved, or it silently falls back.
  await document.fonts?.ready;
  drawWeb(ctx, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
