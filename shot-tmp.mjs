import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'], defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
await page.goto('http://localhost:4173/?demo', { waitUntil: 'networkidle0' });
await sleep(1200);
await page.evaluate(() => {
    const store = window.__wb; const now = Date.now(); const id = () => Math.random().toString(36).slice(2, 10);
    store.setName('Photosynthesis');
    store.addObjects([
        { id: id(), kind: 'text', x: 140, y: 140, w: 720, text: 'Photosynthesis turns light into chemical energy', color: '#1f2933', fontSize: 30, bold: true, createdAt: now },
        { id: id(), kind: 'note', x: 140, y: 260, w: 240, h: 170, color: '#fff3b8', text: 'Inputs: light, carbon dioxide, water', createdAt: now },
        { id: id(), kind: 'note', x: 420, y: 260, w: 240, h: 170, color: '#d8f0d0', text: 'Outputs: glucose and oxygen', createdAt: now },
        { id: id(), kind: 'note', x: 700, y: 260, w: 240, h: 170, color: '#e3e8ff', text: 'Chloroplast holds the thylakoid membrane', createdAt: now },
    ]);
});
await sleep(1400);
await page.click('button[title="Settings"]');
await sleep(300);
await page.evaluate(() => [...document.querySelectorAll('.wb-menu-item')].find((n) => n.textContent.includes('Generate lesson')).click());
await sleep(500);
await page.click('.wb-lesson-generate');
await sleep(1600);
await page.screenshot({ path: '/downloads/lesson-panel.png' });
await browser.close();
