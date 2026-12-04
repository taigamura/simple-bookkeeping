/**
 * qrCode — a tiny, dependency-free QR encoder for the recap receipt's App Store
 * link (R-C). Byte mode, error-correction level M, versions 1–6 (up to 106
 * bytes), automatic mask choice by the standard penalty rules. Enough for a
 * URL; not a general-purpose encoder (no numeric/kanji modes, no version-info
 * block, which only starts at version 7).
 *
 * Algorithm follows ISO/IEC 18004 as laid out in Project Nayuki's reference
 * QR generator (MIT); rewritten here in a reduced form.
 */

/** Square module grid, row-major: `modules[y][x]` true = dark. */
export type QrMatrix = boolean[][];

// Level M tables, indexed by version (index 0 unused).
const EC_PER_BLOCK = [0, 10, 16, 26, 18, 24, 16];
const NUM_BLOCKS = [0, 1, 1, 1, 2, 2, 4];
const ALIGN: number[][] = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34]];
const MAX_VERSION = 6;
/** Format bits for level M are 00. */
const ECL_M_BITS = 0;

const sizeOf = (version: number) => version * 4 + 17;

function rawModules(version: number): number {
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const n = Math.floor(version / 7) + 2;
    result -= (25 * n - 10) * n - 55;
  }
  return result;
}

const totalCodewords = (version: number) => Math.floor(rawModules(version) / 8);
const dataCodewords = (version: number) =>
  totalCodewords(version) - EC_PER_BLOCK[version] * NUM_BLOCKS[version];

// ---- Reed–Solomon over GF(2^8) with the 0x11D polynomial

function gfMul(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

function rsDivisor(degree: number): number[] {
  const result = new Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMul(result[j], root);
      if (j + 1 < degree) result[j] ^= result[j + 1];
    }
    root = gfMul(root, 0x02);
  }
  return result;
}

function rsRemainder(data: number[], divisor: number[]): number[] {
  const result = new Array<number>(divisor.length).fill(0);
  for (const b of data) {
    const factor = b ^ (result.shift() as number);
    result.push(0);
    divisor.forEach((coef, i) => {
      result[i] ^= gfMul(coef, factor);
    });
  }
  return result;
}

// ---- codewords

function utf8(text: string): number[] {
  const out: number[] = [];
  const encoded = unescape(encodeURIComponent(text));
  for (let i = 0; i < encoded.length; i++) out.push(encoded.charCodeAt(i));
  return out;
}

function dataCodewordsFor(bytes: number[], version: number): number[] {
  const bits: number[] = [];
  const push = (value: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  push(0b0100, 4); // byte mode
  push(bytes.length, version <= 9 ? 8 : 16);
  for (const b of bytes) push(b, 8);
  const capacity = dataCodewords(version) * 8;
  push(0, Math.min(4, capacity - bits.length)); // terminator
  push(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < capacity; pad ^= 0xec ^ 0x11) push(pad, 8);
  const words: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let w = 0;
    for (let j = 0; j < 8; j++) w = (w << 1) | bits[i + j];
    words.push(w);
  }
  return words;
}

function interleaveWithEc(data: number[], version: number): number[] {
  const numBlocks = NUM_BLOCKS[version];
  const ecLen = EC_PER_BLOCK[version];
  const raw = totalCodewords(version);
  const numShort = numBlocks - (raw % numBlocks);
  const shortLen = Math.floor(raw / numBlocks);
  const divisor = rsDivisor(ecLen);
  const blocks: number[][] = [];
  for (let i = 0, k = 0; i < numBlocks; i++) {
    const len = shortLen - ecLen + (i < numShort ? 0 : 1);
    const dat = data.slice(k, k + len);
    k += len;
    const ec = rsRemainder(dat, divisor);
    if (i < numShort) dat.push(0); // placeholder so all blocks align
    blocks.push(dat.concat(ec));
  }
  const result: number[] = [];
  for (let i = 0; i < blocks[0].length; i++) {
    blocks.forEach((block, j) => {
      if (i !== shortLen - ecLen || j >= numShort) result.push(block[i]);
    });
  }
  return result;
}

// ---- matrix

interface Grid {
  size: number;
  dark: boolean[][];
  fn: boolean[][];
}

function newGrid(size: number): Grid {
  const make = () => Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  return { size, dark: make(), fn: make() };
}

function setFn(g: Grid, x: number, y: number, dark: boolean) {
  g.dark[y][x] = dark;
  g.fn[y][x] = true;
}

function drawFormat(g: Grid, mask: number) {
  const data = (ECL_M_BITS << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const bits = ((data << 10) | rem) ^ 0x5412;
  const bit = (i: number) => ((bits >>> i) & 1) !== 0;
  const s = g.size;
  for (let i = 0; i <= 5; i++) setFn(g, 8, i, bit(i));
  setFn(g, 8, 7, bit(6));
  setFn(g, 8, 8, bit(7));
  setFn(g, 7, 8, bit(8));
  for (let i = 9; i < 15; i++) setFn(g, 14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) setFn(g, s - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) setFn(g, 8, s - 15 + i, bit(i));
  setFn(g, 8, s - 8, true); // the always-dark module
}

function drawFunctionPatterns(g: Grid, version: number) {
  const s = g.size;
  for (let i = 0; i < s; i++) {
    setFn(g, 6, i, i % 2 === 0);
    setFn(g, i, 6, i % 2 === 0);
  }
  const finder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || x >= s || y < 0 || y >= s) continue;
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        setFn(g, x, y, d !== 2 && d !== 4);
      }
    }
  };
  finder(3, 3);
  finder(s - 4, 3);
  finder(3, s - 4);
  const align = ALIGN[version];
  const n = align.length;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          setFn(g, align[i] + dx, align[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
  }
  drawFormat(g, 0); // reserve; real bits drawn after masking
}

function drawCodewords(g: Grid, words: number[]) {
  const s = g.size;
  let i = 0;
  for (let right = s - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < s; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? s - 1 - vert : vert;
        if (!g.fn[y][x] && i < words.length * 8) {
          g.dark[y][x] = ((words[i >>> 3] >>> (7 - (i & 7))) & 1) !== 0;
          i++;
        }
      }
    }
  }
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function applyMask(g: Grid, mask: number) {
  const f = MASKS[mask];
  for (let y = 0; y < g.size; y++) {
    for (let x = 0; x < g.size; x++) {
      if (!g.fn[y][x] && f(x, y)) g.dark[y][x] = !g.dark[y][x];
    }
  }
}

/** Standard penalty score (rules N1–N4); lower is better. */
function penalty(g: Grid): number {
  const s = g.size;
  let score = 0;
  const line = (get: (i: number) => boolean) => {
    let run = 1;
    for (let i = 1; i <= s; i++) {
      if (i < s && get(i) === get(i - 1)) run++;
      else {
        if (run >= 5) score += run - 2;
        run = 1;
      }
    }
    // Finder-like 1:1:3:1:1 with 4 light modules on either side.
    for (let i = 0; i + 7 <= s; i++) {
      const p = [true, false, true, true, true, false, true];
      if (!p.every((v, k) => get(i + k) === v)) continue;
      const lightBefore = [1, 2, 3, 4].every((k) => i - k < 0 || !get(i - k));
      const lightAfter = [0, 1, 2, 3].every((k) => i + 7 + k >= s || !get(i + 7 + k));
      if (lightBefore || lightAfter) score += 40;
    }
  };
  for (let y = 0; y < s; y++) line((x) => g.dark[y][x]);
  for (let x = 0; x < s; x++) line((y) => g.dark[y][x]);
  for (let y = 0; y < s - 1; y++) {
    for (let x = 0; x < s - 1; x++) {
      const c = g.dark[y][x];
      if (c === g.dark[y][x + 1] && c === g.dark[y + 1][x] && c === g.dark[y + 1][x + 1]) score += 3;
    }
  }
  let dark = 0;
  for (const row of g.dark) for (const v of row) if (v) dark++;
  const total = s * s;
  score += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
  return score;
}

/** Encodes `text` (UTF-8, byte mode, level M). Throws past version 6. */
export function encodeQr(text: string): QrMatrix {
  const bytes = utf8(text);
  let version = 1;
  while (version <= MAX_VERSION && 4 + 8 + bytes.length * 8 > dataCodewords(version) * 8) version++;
  if (version > MAX_VERSION) throw new Error('qrCode: text too long');
  const words = interleaveWithEc(dataCodewordsFor(bytes, version), version);

  let best: Grid | null = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const g = newGrid(sizeOf(version));
    drawFunctionPatterns(g, version);
    drawCodewords(g, words);
    applyMask(g, mask);
    drawFormat(g, mask);
    const score = penalty(g);
    if (score < bestScore) {
      best = g;
      bestScore = score;
    }
  }
  return best!.dark;
}
