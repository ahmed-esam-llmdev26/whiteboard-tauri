// Drives the built app: seeds a board, opens the search panel, searches, and
// checks that the result navigates to the block.
import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome-stable', headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'], defaultViewport: { width: 1440, height: 900 } });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(String(error.message)));

await page.goto('http://localhost:4173/?demo', { waitUntil: 'networkidle0' });
await sleep(1200);

// Seed content the search index can find, then let autosave write it.
await page.evaluate(() => {
    const store = window.__wb;
    const now = Date.now();
    const id = () => Math.random().toString(36).slice(2, 10);
    store.setName('Sourdough schedule');
    store.addObjects([
        { id: id(), kind: 'text', x: 120, y: 120, w: 700, text: 'Sourdough, one loaf', color: '#1f2933', fontSize: 30, bold: true, createdAt: now },
        { id: id(), kind: 'note', x: 120, y: 240, w: 220, h: 160, color: '#fff3b8', text: 'Starter: 50 g flour, 50 g water, 12 hours', createdAt: now },
        { id: id(), kind: 'note', x: 380, y: 240, w: 220, h: 160, color: '#d8f0d0', text: 'Bake at 250 C for 20 minutes with the lid on', createdAt: now },
    ]);
});
await sleep(1400);

await page.click('button[title="Settings"]');
await sleep(300);
const opened = await page.evaluate(() => {
    const item = [...document.querySelectorAll('.wb-menu-item')].find((node) => node.textContent.includes('Search all boards'));
    if (!item) return false;
    item.click();
    return true;
});
if (!opened) throw new Error('the settings menu has no search entry');
await sleep(400);

await page.type('.wb-search-input', 'what temperature do I bake the bread');
await sleep(9000); // first run loads the model and indexes the boards

const state = await page.evaluate(() => {
    const hits = [...document.querySelectorAll('.wb-search-hit')].map((node) => node.textContent);
    return { status: document.querySelector('.wb-search-status')?.textContent ?? '', hits };
});
if (!state.hits.length) throw new Error('no search results: ' + state.status);

const first = state.hits[0];
const cameraBefore = await page.evaluate(() => window.__wbCamera());
const navigated = await page.evaluate(() => {
    document.querySelector('.wb-search-hit').click();
    return true;
});
await sleep(700);
const after = await page.evaluate(() => {
    const selected = [...document.querySelectorAll('.wb-selection, [data-selected="true"]')].length;
    return { panelClosed: !document.querySelector('.wb-search-panel'), board: window.__wb?.doc.name, selected, camera: window.__wbCamera() };
});

console.log(JSON.stringify({
    status: state.status,
    hit_count: state.hits.length,
    top_hit: first.slice(0, 90),
    navigated,
    panel_closed: after.panelClosed,
    board_after_click: after.board,
    camera_moved: JSON.stringify(cameraBefore) !== JSON.stringify(after.camera),
    page_errors: errors,
}, null, 2));

if (!after.panelClosed) throw new Error('the panel did not close after picking a result');
if (JSON.stringify(cameraBefore) === JSON.stringify(after.camera)) throw new Error('the board did not move to the block');
await browser.close();
