// Nimmt die Präsentation Bild für Bild als MP4 auf (deterministisch, unabhängig von der Rechenleistung).
//
//   npm run video                       → public/media/gra-praesentation.mp4 (1920×1080, 30 fps)
//   npm run video -- --seconds 20       → nur die ersten 20 s (Probe)
//   npm run video -- --fps 25 --out film.mp4 --browser chrome
//
// Voraussetzungen: ffmpeg im PATH, Microsoft Edge oder Google Chrome installiert.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
};
const FPS = +arg('fps', 30);
const WIDTH = +arg('width', 1920);
const HEIGHT = +arg('height', 1080);
const LIMIT = +arg('seconds', Infinity);
const OUT = resolve(root, arg('out', 'public/media/gra-praesentation.mp4'));
const BROWSER = arg('browser', 'msedge');
const PORT = +arg('port', 0); // 0 = freien Port wählen
const URL_PUBLIC = arg('url', process.env.PUBLIC_URL ?? '');
if (!URL_PUBLIC) console.warn('Hinweis: ohne --url https://… zeigt das Schlusskapitel keinen QR-Code.');

mkdirSync(dirname(OUT), { recursive: true });

// Eigener Server mit leerem Datenverzeichnis, damit die Aufnahme nichts verändert
const server = spawn(process.execPath, [join(root, 'server.js')], {
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: join(root, '.record-data'), ADMIN_TOKEN: '', PUBLIC_URL: URL_PUBLIC },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const port = await new Promise((ok, fail) => {
  server.stdout.on('data', (d) => {
    const m = String(d).match(/localhost:(\d+)/);
    if (m) ok(+m[1]);
  });
  server.on('exit', (code) => fail(new Error(`Server beendet (Code ${code})`)));
});

const browser = await chromium.launch({
  channel: BROWSER,
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--use-angle=d3d11', '--force-device-scale-factor=1'],
});
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.error('Seitenfehler:', e.message));
await page.goto(`http://127.0.0.1:${port}/?record`);
await page.waitForFunction(() => window.__film, null, { timeout: 30000 });
await page.evaluate(() => document.fonts.ready);
const total = await page.evaluate(() => window.__film.total);
const frames = Math.ceil(Math.min(LIMIT, total + 30) * FPS);
console.log(`Film ca. ${total.toFixed(0)} s → bis zu ${frames} Bilder, ${WIDTH}×${HEIGHT} @ ${FPS} fps`);

const ffmpeg = spawn('ffmpeg', [
  '-y', '-loglevel', 'error',
  '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
  OUT,
], { stdio: ['pipe', 'inherit', 'inherit'] });

const t0 = Date.now();
let n = 0;
for (; n < frames; n++) {
  const done = await page.evaluate((dt) => {
    window.__film.step(dt);
    return window.__film.done;
  }, 1 / FPS);
  const jpg = await page.screenshot({ type: 'jpeg', quality: 92 });
  if (!ffmpeg.stdin.write(jpg)) await new Promise((ok) => ffmpeg.stdin.once('drain', ok));
  if (n % (FPS * 10) === 0) {
    const info = await page.evaluate(() => window.__film.chapter);
    const rate = (n + 1) / ((Date.now() - t0) / 1000);
    console.log(`${(n / FPS).toFixed(0).padStart(4)} s  ${info ?? ''}  (${rate.toFixed(1)} Bilder/s, Rest ca. ${((frames - n) / rate / 60).toFixed(1)} min)`);
  }
  if (done) {
    // Schlussbild noch 2 s stehen lassen
    for (let k = 0; k < FPS * 2; k++) ffmpeg.stdin.write(jpg);
    n++;
    break;
  }
}
ffmpeg.stdin.end();
await new Promise((ok) => ffmpeg.on('close', ok));
await browser.close();
server.kill();
(await import('node:fs')).rmSync(join(root, '.record-data'), { recursive: true, force: true });
console.log(`Fertig: ${OUT} (${(n / FPS).toFixed(1)} s Film, Aufnahme ${((Date.now() - t0) / 60000).toFixed(1)} min)`);
