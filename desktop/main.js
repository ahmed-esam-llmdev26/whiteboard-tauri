const { app, BrowserWindow, shell, ipcMain, clipboard, nativeImage } = require('electron');
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

/**
 * Reads handwriting with Windows Ink, the recogniser that ships with Windows.
 * Nothing is downloaded and nothing leaves the machine. Any failure comes back
 * as { ok: false } so the renderer can leave the ink exactly as it was.
 */
async function recognizeWithWindowsInk(payload) {
    if (process.platform !== 'win32') return { ok: false, reason: 'windows ink is only available on windows' };
    const strokes = payload && Array.isArray(payload.strokes) ? payload.strokes : [];
    if (!strokes.length) return { ok: false, reason: 'no strokes' };

    const inputFile = path.join(os.tmpdir(), 'wb-ink-' + process.pid + '-' + Date.now() + '.json');
    try {
        fs.writeFileSync(inputFile, JSON.stringify(strokes));
        const script = path.join(__dirname, 'ink-recognize.ps1');
        const result = await new Promise((resolve) => {
            execFile(
                'powershell.exe',
                ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, '-InputFile', inputFile],
                { windowsHide: true, timeout: 20000, maxBuffer: 8 * 1024 * 1024 },
                (error, stdout, stderr) => resolve({ error, stdout, stderr }),
            );
        });
        if (result.error) return { ok: false, reason: 'powershell: ' + String(result.error.message || result.error) };
        const line = String(result.stdout || '').trim().split(/\r?\n/).filter(Boolean).pop();
        if (!line) return { ok: false, reason: 'recogniser produced no output' };
        const parsed = JSON.parse(line);
        return { ok: parsed.ok === true, text: typeof parsed.text === 'string' ? parsed.text : '', reason: parsed.reason || '' };
    } catch (error) {
        return { ok: false, reason: 'recogniser: ' + String(error && error.message ? error.message : error) };
    } finally {
        try { fs.unlinkSync(inputFile); } catch { /* temp file is gone or never written */ }
    }
}

ipcMain.handle('wb:recognize-ink', (_event, payload) => recognizeWithWindowsInk(payload));

// The renderer hands over a PNG data URL; Electron owns the OS clipboard on Windows.
ipcMain.handle('wb:copy-image', (_event, dataUrl) => {
    try {
        const image = nativeImage.createFromDataURL(String(dataUrl));
        if (image.isEmpty()) return false;
        clipboard.writeImage(image);
        return true;
    } catch {
        return false;
    }
});

function createWindow() {
    const window = new BrowserWindow({
        width: 1440,
        height: 900,
        minWidth: 900,
        minHeight: 600,
        backgroundColor: '#faf9f8',
        title: 'Whiteboard',
        autoHideMenuBar: true,
        webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            spellcheck: false,
            preload: path.join(__dirname, 'preload.js'),
        },
    });
    window.loadFile(path.join(__dirname, 'dist', 'index.html'));
    window.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

app.whenReady().then(() => {
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
