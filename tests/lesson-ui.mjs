// Drives the built app: opens the lesson panel, writes a lesson for the open
// board, and checks the panel shows a summary, five questions and the notice
// that says the model is not installed (a browser tab has no model).
import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'], defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(String(error.message)));

await page.goto('http://localhost:4173/?demo', { waitUntil: 'networkidle0' });
await sleep(1200);

await page.evaluate(() => {
    const store = window.__wb;
    const now = Date.now();
    const id = () => Math.random().toString(36).slice(2, 10);
    store.setName('Photosynthesis');
    store.addObjects([
        { id: id(), kind: 'text', x: 120, y: 120, w: 700, text: 'Photosynthesis turns light into chemical energy', color: '#1f2933', fontSize: 30, bold: true, createdAt: now },
        { id: id(), kind: 'note', x: 120, y: 240, w: 220, h: 160, color: '#fff3b8', text: 'Inputs: light, carbon dioxide, water', createdAt: now },
        { id: id(), kind: 'note', x: 380, y: 240, w: 220, h: 160, color: '#d8f0d0', text: 'Outputs: glucose and oxygen', createdAt: now },
        { id: id(), kind: 'note', x: 640, y: 240, w: 220, h: 160, color: '#e3e8ff', text: 'Chloroplast holds the thylakoid membrane', createdAt: now },
    ]);
});
await sleep(1400);

await page.click('button[title="Settings"]');
await sleep(300);
const opened = await page.evaluate(() => {
    const item = [...document.querySelectorAll('.wb-menu-item')].find((node) => node.textContent.includes('Generate lesson'));
    if (!item) return false;
    item.click();
    return true;
});
if (!opened) throw new Error('the settings menu has no lesson entry');
await sleep(500);

const before = await page.evaluate(() => ({
    panel: Boolean(document.querySelector('.wb-lesson-panel')),
    install: document.querySelector('.wb-lesson-install')?.textContent ?? '',
}));
if (!before.panel) throw new Error('the lesson panel did not open');

await page.click('.wb-lesson-generate');
await sleep(1500);

const after = await page.evaluate(() => ({
    source: document.querySelector('.wb-lesson-source')?.textContent ?? '',
    points: [...document.querySelectorAll('.wb-lesson-point')].map((node) => node.textContent),
    questions: [...document.querySelectorAll('.wb-lesson-question')].map((node) => node.textContent),
    copy: Boolean(document.querySelector('.wb-lesson-copy')),
}));

console.log(JSON.stringify({
    install_button: before.install,
    source_line: after.source,
    summary_lines: after.points.length,
    questions: after.questions.length,
    first_question: after.questions[0] ?? '',
    copy_button: after.copy,
    page_errors: errors,
}, null, 2));

if (!/without the model/i.test(after.source)) throw new Error('the fallback notice is missing: ' + after.source);
if (after.points.length < 3) throw new Error('fewer than three summary lines');
if (after.questions.length < 5) throw new Error('fewer than five questions');
if (!after.copy) throw new Error('no copy button');
if (!before.install.includes('1.56 GB')) throw new Error('the download button does not say the size: ' + before.install);
await browser.close();
