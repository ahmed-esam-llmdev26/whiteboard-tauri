// Main-thread cost of drawing one long stroke: CDP Performance metrics, no app instrumentation.
import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: true,
  args: ['--no-sandbox','--disable-gpu','--hide-scrollbars','--enable-precise-memory-info'], defaultViewport: { width: 1600, height: 1000, deviceScaleFactor: 2 } });
const p = await b.newPage();
const cdp = await p.target().createCDPSession();
await cdp.send('Performance.enable');
await p.goto('http://localhost:4173/?demo', { waitUntil: 'networkidle0' });
await sleep(1200);
const objects = await p.evaluate(() => {
  const s = window.__wb;
  s.removeObjects(s.doc.objects.map(o => o.id));
  const id = () => Math.random().toString(36).slice(2, 10);
  const now = Date.now();
  const objs = [];
  for (let i = 0; i < 300; i++) {
    const x = (i % 20) * 90, y = Math.floor(i / 20) * 90;
    objs.push(i % 2
      ? { id: id(), kind: 'note', x, y, w: 80, h: 70, color: '#fff3b8', text: 'n' + i, createdAt: now }
      : { id: id(), kind: 'shape', shape: 'rect', x, y, w: 80, h: 60, stroke: '#1f6feb', fill: null, lineWidth: 2, createdAt: now });
  }
  s.addObjects(objs);
  return s.doc.objects.length;
});
await sleep(900);
const read = async () => {
  const { metrics } = await cdp.send('Performance.getMetrics');
  const m = Object.fromEntries(metrics.map((x) => [x.name, x.value]));
  return { task: m.TaskDuration, script: m.ScriptDuration, layout: m.LayoutDuration, heap: m.JSHeapUsedSize };
};
const before = await read();
await p.mouse.move(200, 300);
await p.mouse.down();
for (let i = 0; i < 900; i++) {
  const t = i / 900;
  await p.mouse.move(200 + 1150 * t, 300 + Math.sin(t * Math.PI * 8) * 260);
  await sleep(2);
}
await p.mouse.up();
await sleep(300);
const after = await read();
const ms = (v) => +(v * 1000).toFixed(1);
console.log(JSON.stringify({
  objects,
  task_ms: ms(after.task - before.task),
  script_ms: ms(after.script - before.script),
  layout_ms: ms(after.layout - before.layout),
  heap_growth_mb: +((after.heap - before.heap) / 1048576).toFixed(2),
  per_frame_task_ms: +(ms(after.task - before.task) / 900).toFixed(3),
}));
await b.close();
