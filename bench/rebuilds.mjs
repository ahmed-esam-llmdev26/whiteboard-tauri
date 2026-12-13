import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: true,
  args: ['--no-sandbox','--disable-gpu','--hide-scrollbars'], defaultViewport: { width: 1600, height: 1000, deviceScaleFactor: 2 } });
const p = await b.newPage();
await p.goto('http://localhost:4173/?demo', { waitUntil: 'networkidle0' });
await sleep(1000);
await p.evaluate(() => {
  const s = window.__wb;
  s.removeObjects(s.doc.objects.map(o => o.id));
  const id = () => Math.random().toString(36).slice(2, 10);
  const now = Date.now();
  s.addObjects(Array.from({ length: 300 }, (_, i) => ({ id: id(), kind: 'note', x: (i % 20) * 90, y: Math.floor(i / 20) * 90, w: 80, h: 70, color: '#fff3b8', text: 'n' + i, createdAt: now })));
  window.__wbRebuilds = 0;
});
await sleep(800);
await p.evaluate(() => { window.__wbRebuilds = 0; });
await p.mouse.move(200, 300);
await p.mouse.down();
for (let i = 0; i < 400; i++) {
  const t = i / 400;
  await p.mouse.move(200 + 1150 * t, 300 + Math.sin(t * Math.PI * 8) * 260);
  await sleep(2);
}
await p.mouse.up();
await sleep(200);
console.log('cache rebuilds during the stroke:', await p.evaluate(() => window.__wbRebuilds));
await b.close();
