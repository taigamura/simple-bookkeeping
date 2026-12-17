/**
 * Guard for the 1.2.0 SIGABRT (pm suito-1217-1): a completion callback passed
 * to `withAppTiming`/`withAppSpring` is NOT auto-workletized by the babel
 * plugin (it only knows Reanimated's own names). Without `'worklet'` it runs on
 * the iOS UI thread as a Remote Function guard that throws, and the throw
 * aborts the app. Web and jest run it on JS, so only this static scan catches
 * it. See theme/motion.ts "Completion callbacks must say 'worklet'".
 */
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '..');
const SOURCE_DIRS = ['nav', 'screens', 'ui', 'theme', 'platform', 'modules', 'domain'];

function sourceFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : sourceFiles(p);
    return /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

/** Text of the call starting at `open` (index of its '('), balanced. */
function callText(src: string, open: number): string {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '(') depth++;
    else if (src[i] === ')' && --depth === 0) return src.slice(open, i + 1);
  }
  return src.slice(open);
}

export function unworkletizedCallbacks(file: string, src: string): string[] {
  const bad: string[] = [];
  const call = /\bwithApp(Timing|Spring)\s*\(/g;
  let m: RegExpExecArray | null;
  while ((m = call.exec(src))) {
    const text = callText(src, m.index + m[0].length - 1);
    const body = /(=>\s*\{|function\s*\w*\s*\([^)]*\)\s*\{)/.exec(text);
    if (!body) continue;
    const rest = text
      .slice(body.index + body[0].length)
      .replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '')
      .trimStart();
    if (!/^['"]worklet['"]/.test(rest)) {
      bad.push(`${path.relative(ROOT, file)}:${src.slice(0, m.index).split('\n').length}`);
    }
  }
  return bad;
}

describe('animation completion callbacks', () => {
  it('flags a callback without the worklet directive', () => {
    expect(
      unworkletizedCallbacks('x.ts', 'v.value = withAppTiming(0, {}, (f) => {\n  if (f) go();\n});'),
    ).toHaveLength(1);
    expect(
      unworkletizedCallbacks('x.ts', "v.value = withAppTiming(0, {}, (f) => {\n  // why\n  'worklet';\n});"),
    ).toHaveLength(0);
  });

  it("every withAppTiming/withAppSpring callback in the app starts with 'worklet'", () => {
    const bad = SOURCE_DIRS.flatMap((d) => sourceFiles(path.join(ROOT, d))).flatMap((f) =>
      unworkletizedCallbacks(f, fs.readFileSync(f, 'utf8')),
    );
    expect(bad).toEqual([]);
  });
});
