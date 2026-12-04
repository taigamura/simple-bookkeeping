import { encodeQr } from './qrCode';

const APP_STORE = 'https://apps.apple.com/app/id6788700694';

/**
 * Golden matrix for the App Store link, cross-checked module-for-module
 * against an independent encoder (toqr 0.1.1, level M) when this was written.
 */
const GOLDEN = [
  '#######.#.#.#.#..###..#######',
  '#.....#.#....#....#...#.....#',
  '#.###.#..#..##..#.###.#.###.#',
  '#.###.#.#..#.#.###.#..#.###.#',
  '#.###.#..##.##.#.#.#..#.###.#',
  '#.....#....###..#..##.#.....#',
  '#######.#.#.#.#.#.#.#.#######',
  '........##.##....###.........',
  '#.##.###..#.#....##...#..#.##',
  '....##.#..#.#.#....####.#...#',
  '####..#.###.#...##...##.#.##.',
  '#..#.#..#.#.##.#............#',
  '.....####..##..###.....#.##..',
  '#.#.#.....##.###.###..#...###',
  '...#.##...##..#.#..#..#...###',
  '...#...####..#.#..###...#..#.',
  '#.#...#.##.....##..###..##.#.',
  '.#####..#.##.#.###...#.#.###.',
  '#.######..##...#.#..##..#.#..',
  '..##....####.....##....#..#..',
  '.####.##.#.###.#.##########..',
  '........#....##..##.#...#####',
  '#######.#.##.#..##.##.#.##.#.',
  '#.....#.##.....#..#.#...##.#.',
  '#.###.#..#....####..#####.#..',
  '#.###.#.#.#...##.#..##..##..#',
  '#.###.#.##..#.#.#.#.##.#..#.#',
  '#.....#..#.#.#..#.#.##.###.#.',
  '#######.##...#..#..##..#...#.',
];

const render = (m: boolean[][]) => m.map((row) => row.map((v) => (v ? '#' : '.')).join(''));

describe('encodeQr', () => {
  it('encodes the App Store link as a 29×29 (version 3-M) symbol matching the golden', () => {
    expect(render(encodeQr(APP_STORE))).toEqual(GOLDEN);
  });

  it('draws the three finder patterns', () => {
    const m = encodeQr('HELLO');
    const size = m.length;
    expect(size).toBe(21);
    for (const [ox, oy] of [
      [0, 0],
      [size - 7, 0],
      [0, size - 7],
    ]) {
      expect(m[oy][ox]).toBe(true);
      expect(m[oy + 1][ox + 1]).toBe(false);
      expect(m[oy + 3][ox + 3]).toBe(true);
    }
  });

  it('grows the version with the payload and rejects past version 6', () => {
    expect(encodeQr('a'.repeat(60)).length).toBe(33);
    expect(encodeQr('x'.repeat(100)).length).toBe(41);
    expect(() => encodeQr('x'.repeat(200))).toThrow();
  });
});
