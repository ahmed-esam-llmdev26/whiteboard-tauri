import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: true,
  args: ['--no-sandbox','--disable-gpu','--hide-scrollbars'], defaultViewport: { width: 1600, height: 1000, deviceScaleFactor: 2 } });
const p = await b.newPage();
await p.goto('http://localhost:4173/?demo', { waitUntil: 'networkidle0' });
await sleep(900);
await p.evaluate(() => { window.__wbBakes = 0; window.__wbRebuilds = 0; });
await p.mouse.move(200, 300);
await p.mouse.down();
for (let i = 0; i < 400; i++) { const t = i / 400; await p.mouse.move(200 + 1150 * t, 300 + Math.sin(t * Math.PI * 8) * 260); await sleep(2); }
await p.mouse.up();
await sleep(200);
console.log(JSON.stringify(await p.evaluate(() => ({ bakes: window.__wbBakes, rebuilds: window.__wbRebuilds, points: window.__wb.doc.objects.filter(o => o.kind === 'ink').length }))));
await b.close();
