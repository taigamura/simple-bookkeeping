/**
 * The receipt as printable lines (R-C). One model feeds both renderers: the
 * on-screen `RecapReceipt` (and, through it, the native Skia snapshot) and the
 * web canvas export in `recapCanvas.ts`, so the downloaded PNG can't drift
 * from the preview's copy.
 *
 * Layout constants are in receipt units: the receipt is drawn on a 270 × 480
 * (9:16) grid and every renderer scales that by its own width.
 */
import type { MonthlyRecap } from '../domain/recap';
import { yen } from '../domain';
import { strings, type Strings } from '../i18n';
import { encodeQr, type QrMatrix } from './qrCode';

export const APP_STORE_URL = 'https://apps.apple.com/app/id6788700694';

/** Export size (px), 9:16. */
export const EXPORT_WIDTH = 1080;
export const EXPORT_HEIGHT = 1920;

/** The receipt's own grid; renderers scale by `width / RECEIPT.width`. */
export const RECEIPT = {
  width: 270,
  height: 480,
  /** Paper inset from the frame edge. */
  padX: 20,
  padY: 24,
  /** Inside the paper. */
  innerX: 16,
  innerTop: 20,
  innerBottom: 16,
  /** Zig-zag tooth pitch and depth along the paper's top and bottom edges. */
  tooth: 10,
  rowHeight: 17,
  qr: 52,
} as const;

/**
 * Receipt colours are fixed, not themed: it is paper on the brand blue in
 * both appearances, because the exported image must look the same whoever
 * shares it.
 */
export const RECEIPT_COLORS = {
  frame: '#1E2499',
  paper: '#FBFAF5',
  ink: '#16161A',
  muted: '#6E6E77',
  accent: '#2B33E8',
  perforation: 'rgba(22,22,26,.28)',
} as const;

export interface ReceiptLine {
  label: string;
  /** The percentage / count / vibe column. */
  value: string;
  /** Yen column, present only when amounts are shown. */
  amount?: string;
  muted?: boolean;
  /** True for the category share lines (the e2e sums them to 100). */
  percent?: boolean;
}

export interface ReceiptModel {
  header: string;
  title: string;
  serial: string;
  /** Category lines (top 5 + other); empty for a month with no spending. */
  lines: ReceiptLine[];
  /** Shown in place of `lines` when there is no spending. */
  empty: string | null;
  /** Only with amounts shown. */
  total: ReceiptLine | null;
  stats: ReceiptLine[];
  thanks: string;
  scan: string;
  qr: QrMatrix;
}

let qrCache: QrMatrix | null = null;
const appStoreQr = () => (qrCache ??= encodeQr(APP_STORE_URL));

export function vibeText(recap: MonthlyRecap, s: Strings = strings): string {
  switch (recap.vibe.kind) {
    case 'era':
      return s.recap.vibeEra(recap.vibe.category);
    case 'balanced':
      return s.recap.vibeBalanced;
    case 'quiet':
      return s.recap.vibeQuiet;
  }
}

export function receiptModel(
  recap: MonthlyRecap,
  showAmounts: boolean,
  symbol: string,
  s: Strings = strings,
): ReceiptModel {
  const money = (n: number) => (showAmounts ? yen(n, symbol) : undefined);
  const lines: ReceiptLine[] = recap.rows.map((row) => ({
    label: row.category.toUpperCase(),
    value: `${row.percent}%`,
    amount: money(row.total),
    percent: true,
  }));
  if (recap.other) {
    lines.push({
      label: s.recap.other,
      value: `${recap.other.percent}%`,
      amount: money(recap.other.total),
      muted: true,
      percent: true,
    });
  }
  return {
    header: s.recap.header,
    title: s.recap.monthTitle(recap.y, recap.m),
    serial: `NO. ${recap.y}-${String(recap.m + 1).padStart(2, '0')}`,
    lines,
    empty: lines.length === 0 ? s.recap.empty : null,
    total: showAmounts
      ? { label: s.recap.total, value: '', amount: yen(recap.expenseTotal, symbol) }
      : null,
    stats: [
      { label: s.recap.daysLogged, value: `${recap.daysLogged}/${recap.daysTotal}` },
      { label: s.recap.vibe, value: vibeText(recap, s) },
    ],
    thanks: s.recap.thanks,
    scan: s.recap.scan,
    qr: appStoreQr(),
  };
}

/** `suito-receipt-2026-06.png` */
export const receiptFilename = (recap: Pick<MonthlyRecap, 'y' | 'm'>) =>
  `suito-receipt-${recap.y}-${String(recap.m + 1).padStart(2, '0')}.png`;
