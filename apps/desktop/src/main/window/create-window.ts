import path from 'node:path';
import { app, BrowserWindow } from 'electron';

/** The app's one window: frameless and sandboxed, with the renderer's own title bar. */
export function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    frame: false,
    backgroundColor: '#0e0f12',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  // Nothing the renderer can open gets a second window with the same privileges.
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.once('ready-to-show', () => window.show());

  if (!app.isPackaged) {
    // Dev diagnostics: the renderer's console reaches the dev log.
    window.webContents.on('console-message', (_event, level, message, line, sourceId) => {
      console.log(`[renderer:${String(level)}] ${message} (${sourceId}:${String(line)})`);
    });
  }

  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) {
    void window.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void window.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  return window;
}
