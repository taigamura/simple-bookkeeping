// Renders widgets.html (HTML recreation of the 1.2 SwiftUI widgets) to raw/<lang>-5-widgets.png.
// Needs: cd / && python3 -m http.server 8791 --bind 127.0.0.1 &   (Firefox; Chromium screenshots hang on this box)
import { createRequire } from 'module';
const require = createRequire(process.env.PW_ROOT ? process.env.PW_ROOT + '/' : '/home/taigamura/dev/simple-bookkeeping/');
const { firefox } = require('@playwright/test');
const here = new URL('.', import.meta.url).pathname;
const b = await firefox.launch();
const ctx = await b.newContext({ viewport: { width: 440, height: 956 }, deviceScaleFactor: 3 });
const p = await ctx.newPage();
for (const lang of ['en', 'ja']) {
  await p.goto(`http://127.0.0.1:8791${here}widgets.html?lang=${lang}&v=${Date.now()}`);
  await p.waitForSelector('body[data-ready="1"]');
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(500);
  const out = `${here}../raw/${lang}-5-widgets.png`;
  await p.screenshot({ path: out });
  console.log('saved', out);
}
await b.close();
