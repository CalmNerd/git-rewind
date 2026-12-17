// Shoots promo/intro.html into numbered JPEG frames, one fixed step of virtual time per frame, then encodes an MP4.
// usage: (serve the repo root on :8765) node promo/render.cjs [out.mp4] [fps=60] [maxSeconds]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const { spawnSync } = require('child_process');
const [out = 'git-rewind-intro.mp4', fpsArg = '60', maxArg] = process.argv.slice(2);
const fps = +fpsArg, dt = 1000 / fps;
const vtime = fs.readFileSync(path.join(__dirname, 'vtime.js'), 'utf8');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'intro-'));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.addInitScript(vtime);
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  await page.route(/cloudflareinsights/, (r) => r.abort());
  await page.goto('http://localhost:8765/promo/intro.html');
  const stepAll = async (ms) => {
    for (const f of page.frames()) { try { await f.evaluate((ms) => window.__vt && window.__vt.step(ms), ms); } catch (e) {} }
  };
  for (let i = 0; i < 400 && !(await page.evaluate(() => window.__ready === true)); i++) { await stepAll(dt); await page.waitForTimeout(40); }
  // let the stories settle a moment, then start the film clock from zero
  for (let i = 0; i < 30; i++) { await stepAll(dt); await page.waitForTimeout(10); }
  await page.evaluate(() => window.__restart());
  const total = Math.min(await page.evaluate(() => window.__total), +maxArg > 0 ? +maxArg : 1e9);
  const frames = Math.ceil(total * fps), t0 = Date.now();
  for (let f = 0; f < frames; f++) {
    await stepAll(dt);
    await page.screenshot({ path: path.join(dir, `f_${String(f).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 94 });
    if (f % 120 === 0) console.log(`frame ${f}/${frames} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  fs.writeFileSync(out.replace(/\.mp4$/, '') + '.cues.json', JSON.stringify(await page.evaluate(() => window.__cues || []), null, 1));
  await browser.close();
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(fps), '-i', path.join(dir, 'f_%05d.jpg'),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(1);
  console.log('wrote', out, 'frames in', dir);
})();
