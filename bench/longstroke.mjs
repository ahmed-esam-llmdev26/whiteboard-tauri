// Draws one long stroke (900 moves) and reports frame pacing plus time spent in paint.
import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: true,
  args: ['--no-sandbox','--disable-gpu','--hide-scrollbars'], defaultViewport: { width: 1600, height: 1000, deviceScaleFactor: 2 } });
const p = await b.newPage();
await p.goto('http://localhost:4173/?demo', { waitUntil: 'networkidle0' });
await sleep(1200);
await p.evaluate(() => {
  const s = window.__wb;
  s.removeObjects(s.doc.objects.map(o => o.id));
  const id = () => Math.random().toString(36).slice(2, 10);
  const now = Date.now();
  const objs = [];
  for (let i = 0; i < 300; i++) {
    const x = (i % 20) * 90, y = Math.floor(i / 20) * 90;
    objs.push({ id: id(), kind: i % 2 ? 'note' : 'shape', shape: 'rect', x, y, w: 80, h: 70,
      color: '#fff3b8', text: 'n' + i, stroke: '#1f6feb', fill: null, lineWidth: 2, createdAt: now });
  }
  s.addObjects(objs);
  window.__frames = [];
  let last = performance.now();
  const tick = (t) => { window.__frames.push(t - last); last = t; if (window.__rec) requestAnimationFrame(tick); };
  window.__rec = true;
  requestAnimationFrame(tick);
});
await p.mouse.move(200, 300);
await p.mouse.down();
for (let i = 0; i < 900; i++) {
  const t = i / 900;
  await p.mouse.move(200 + 1150 * t, 300 + Math.sin(t * Math.PI * 8) * 260);
  await sleep(2);
}
await p.mouse.up();
await sleep(200);
const frames = await p.evaluate(() => { window.__rec = false; return window.__frames; });
const sorted = [...frames].sort((a, b) => a - b);
const pct = (q) => sorted[Math.floor(sorted.length * q)];
console.log(JSON.stringify({
  frames: frames.length, median_ms: +pct(0.5).toFixed(2), p95_ms: +pct(0.95).toFixed(2),
  p99_ms: +pct(0.99).toFixed(2), max_ms: +sorted[sorted.length-1].toFixed(2),
  frames_over_20ms: frames.filter(f => f > 20).length,
  frames_over_33ms: frames.filter(f => f > 33).length,
  fps: +(1000 / (frames.reduce((a, b) => a + b, 0) / frames.length)).toFixed(1),
}));
await b.close();
