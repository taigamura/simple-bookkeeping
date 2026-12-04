/**
 * shareImage (native) — snapshots a mounted view with Skia's
 * `makeImageFromView`, redraws it onto an exact-size raster surface (so the
 * file is `width × height` px whatever the device's pixel ratio), writes the
 * PNG to the cache dir and opens the system share sheet. Sibling of
 * `shareFile.ts`; the web build resolves `shareImage.web.ts` instead.
 *
 * Skia is required lazily (as `ui/AiOrb.tsx` does) so it only loads when a
 * share actually happens and never under jest.
 *
 * Returns false when nothing could be captured (view not laid out yet, or a
 * Skia failure) so the caller can stay quiet rather than share a blank image.
 */
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { RefObject } from 'react';
import type { View } from 'react-native';

export interface ShareImageOptions {
  filename: string;
  width: number;
  height: number;
  /** Native: the view to snapshot. */
  view: RefObject<View | null>;
  /** Web only: draws the same image onto a 2D canvas. Unused here. */
  drawWeb?: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
}

export async function shareImage({ filename, width, height, view }: ShareImageOptions): Promise<boolean> {
  const { Skia, makeImageFromView } =
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
  const snapshot = await makeImageFromView(view as RefObject<View>);
  if (!snapshot) return false;

  const surface = Skia.Surface.Make(width, height);
  if (!surface) return false;
  const canvas = surface.getCanvas();
  const paint = Skia.Paint();
  canvas.drawImageRect(
    snapshot,
    Skia.XYWHRect(0, 0, snapshot.width(), snapshot.height()),
    Skia.XYWHRect(0, 0, width, height),
    paint,
  );
  surface.flush();
  const base64 = surface.makeImageSnapshot().encodeToBase64();

  const file = new File(Paths.cache, filename);
  file.create({ overwrite: true });
  file.write(base64, { encoding: 'base64' });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType: 'image/png', UTI: 'public.png' });
  }
  return true;
}
