/**
 * Web export of the recap receipt (R-C): draws `ReceiptModel` onto a 2D
 * canvas with the same 270-unit layout `RecapReceipt` uses, scaled to the
 * canvas width. Web has no Skia view snapshot (CanvasKit is kept out of the
 * web bundle), and a DOM-to-image library is off the table, so the PNG is
 * re-drawn here from the shared model instead. Positions approximate RN's
 * text metrics; the copy and numbers are identical by construction.
 */
import { mono } from '../theme';
import { RECEIPT, RECEIPT_COLORS as C, type ReceiptLine, type ReceiptModel } from './recapModel';

type Ctx = CanvasRenderingContext2D;

export function drawReceipt(ctx: Ctx, model: ReceiptModel, width: number, height: number) {
  const s = width / RECEIPT.width;
  const u = (n: number) => n * s;
  ctx.save();
  ctx.fillStyle = C.frame;
  ctx.fillRect(0, 0, width, height);

  // Paper with zig-zag top and bottom edges.
  const x0 = u(RECEIPT.padX);
  const x1 = width - u(RECEIPT.padX);
  const y0 = u(RECEIPT.padY);
  const y1 = height - u(RECEIPT.padY);
  const pitch = u(RECEIPT.tooth);
  const depth = pitch / 2;
  ctx.beginPath();
  ctx.moveTo(x0, y0 + depth);
  for (let x = x0; x < x1; x += pitch) {
    ctx.lineTo(Math.min(x + pitch / 2, x1), y0);
    ctx.lineTo(Math.min(x + pitch, x1), y0 + depth);
  }
  ctx.lineTo(x1, y1 - depth);
  for (let x = x1; x > x0; x -= pitch) {
    ctx.lineTo(Math.max(x - pitch / 2, x0), y1);
    ctx.lineTo(Math.max(x - pitch, x0), y1 - depth);
  }
  ctx.closePath();
  ctx.fillStyle = C.paper;
  ctx.fill();

  const left = x0 + u(RECEIPT.innerX);
  const right = x1 - u(RECEIPT.innerX);
  const mid = width / 2;
  ctx.textBaseline = 'top';

  const font = (family: string, size: number, tracking = 0) => {
    ctx.font = `${u(size)}px ${family}`;
    (ctx as Ctx & { letterSpacing?: string }).letterSpacing = `${u(tracking)}px`;
  };

  let y = y0 + u(RECEIPT.innerTop);
  ctx.textAlign = 'center';
  font(mono.semibold, 7.5, 1.3);
  ctx.fillStyle = C.accent;
  ctx.fillText(model.header, mid, y);
  y += u(10 + 6);
  font(mono.bold, 19, -0.4);
  ctx.fillStyle = C.ink;
  ctx.fillText(model.title, mid, y);
  y += u(25 + 3);
  font(mono.regular, 7.5, 0.8);
  ctx.fillStyle = C.muted;
  ctx.fillText(model.serial, mid, y);
  y += u(10);

  const perforation = (at: number) => {
    ctx.fillStyle = C.perforation;
    const n = 26;
    const dash = u(4);
    const gap = (right - left - n * dash) / (n - 1);
    for (let i = 0; i < n; i++) ctx.fillRect(left + i * (dash + gap), at, dash, Math.max(1, u(1)));
  };
  y += u(10);
  perforation(y);
  y += u(11);

  const row = (line: ReceiptLine, top: number, strong = false) => {
    const cy = top + u(RECEIPT.rowHeight) / 2;
    ctx.textBaseline = 'middle';
    const color = line.muted ? C.muted : C.ink;
    const amountW = line.amount !== undefined ? u(64) : 0;
    let valueLeft = right - amountW;
    if (line.amount !== undefined) {
      font(mono.medium, 10);
      ctx.textAlign = 'right';
      ctx.fillStyle = color;
      ctx.fillText(line.amount, right, cy);
    }
    if (line.value !== '') {
      font(strong || !line.muted ? mono.bold : mono.medium, 10);
      ctx.textAlign = 'right';
      ctx.fillStyle = color;
      ctx.fillText(line.value, right - amountW, cy);
      valueLeft = right - amountW - ctx.measureText(line.value).width - u(6);
    }
    font(mono.medium, 10);
    ctx.textAlign = 'left';
    ctx.fillStyle = color;
    ctx.fillText(line.label, left, cy);
    const labelRight = left + ctx.measureText(line.label).width + u(6);
    font(mono.regular, 10);
    ctx.fillStyle = C.perforation;
    const dot = ctx.measureText('.').width;
    for (let x = labelRight; x + dot <= valueLeft; x += dot) ctx.fillText('.', x, cy);
    ctx.textBaseline = 'top';
  };

  if (model.empty !== null) {
    font(mono.medium, 10);
    ctx.textAlign = 'center';
    ctx.fillStyle = C.muted;
    ctx.fillText(model.empty, mid, y + u(3));
    y += u(RECEIPT.rowHeight);
  }
  for (const line of model.lines) {
    row(line, y);
    y += u(RECEIPT.rowHeight);
  }
  if (model.total) {
    y += u(3);
    ctx.fillStyle = C.perforation;
    ctx.fillRect(left, y, right - left, Math.max(1, u(0.75)));
    row(model.total, y + u(1), true);
    y += u(RECEIPT.rowHeight + 1);
  }
  y += u(10);
  perforation(y);
  y += u(11);
  for (const line of model.stats) {
    row(line, y, true);
    y += u(RECEIPT.rowHeight);
  }

  // Footer, anchored to the paper's bottom like the flex spacer does on screen.
  const qr = u(RECEIPT.qr);
  const footerTop = y1 - u(RECEIPT.innerBottom) - qr;
  perforation(footerTop - u(11));
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(left, footerTop, qr, qr);
  const n = model.qr.length + 4;
  const cell = qr / n;
  ctx.fillStyle = C.ink;
  model.qr.forEach((r, ry) =>
    r.forEach((dark, rx) => {
      if (dark) ctx.fillRect(left + (rx + 2) * cell, footerTop + (ry + 2) * cell, cell + 0.5, cell + 0.5);
    }),
  );
  const tx = left + qr + u(12);
  let ty = footerTop + (qr - u(35)) / 2;
  ctx.textAlign = 'left';
  font(mono.bold, 8.5, 1);
  ctx.fillStyle = C.ink;
  ctx.fillText(model.thanks, tx, ty);
  ty += u(14);
  font(mono.regular, 7, 0.6);
  ctx.fillStyle = C.muted;
  ctx.fillText(model.scan, tx, ty);
  ty += u(12);
  ctx.fillText('apps.apple.com', tx, ty);
  ctx.restore();
}
