import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: true,
  args: ['--no-sandbox','--disable-gpu','--hide-scrollbars'], defaultViewport: { width: 1600, height: 1000, deviceScaleFactor: 2 } });
const p = await b.newPage();
const cdp = await p.target().createCDPSession();
await p.goto('http://localhost:4173/?demo', { waitUntil: 'networkidle0' });
await sleep(1000);
await p.evaluate(() => {
  const s = window.__wb;
  s.removeObjects(s.doc.objects.map(o => o.id));
  const id = () => Math.random().toString(36).slice(2, 10);
  const now = Date.now();
  s.addObjects(Array.from({ length: 300 }, (_, i) => ({ id: id(), kind: 'note', x: (i % 20) * 90, y: Math.floor(i / 20) * 90, w: 80, h: 70, color: '#fff3b8', text: 'n' + i, createdAt: now })));
});
await sleep(700);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
await cdp.send('Profiler.start');
await p.mouse.move(200, 300);
await p.mouse.down();
for (let i = 0; i < 600; i++) {
  const t = i / 600;
  await p.mouse.move(200 + 1150 * t, 300 + Math.sin(t * Math.PI * 8) * 260);
  await sleep(2);
}
await p.mouse.up();
const { profile } = await cdp.send('Profiler.stop');
const self = new Map();
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
for (const node of profile.nodes) {
  const name = (node.callFrame.functionName || '(anonymous)') + ' @ ' + (node.callFrame.url || '').split('/').pop();
  self.set(name, (self.get(name) || 0) + (node.hitCount || 0));
}
const total = [...self.values()].reduce((a, b) => a + b, 0);
console.log([...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)
  .map(([name, hits]) => `${((hits / total) * 100).toFixed(1)}%  ${name}`).join('\n'));
await b.close();
