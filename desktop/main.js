'use strict';
// Red Horizon for PC: a window around the game files in ./game, served from app://game/ (not
// file://, so the game treats it as a real site: match reports work and fetch() of the music
// works). Windows updates come from GitHub Releases through electron-updater; the unsigned Mac app
// updates its game files instead (content-update.js).
const { app, BrowserWindow, protocol, net, dialog, Menu, shell, ipcMain, session } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
]);

const MAC = process.platform === 'darwin';
// A private side-by-side test app (scripts/prep-private.js writes game/private-build.json; private-builder.json gives it its own
// app id, name, install folder and userData, so the installed Red Horizon and its saves are untouched): no updates (the public
// releases would replace it), no network at all (offline; match reports and sign-in stay out of the shared tables), and a GPU
// report in userData/gpu-check.json at each start (hardware WebGL or not).
//
// Private mode fails CLOSED (review Round 4): it is on when the packaged package.json carries `rhPrivate` (set by the private
// builder's extraMetadata, so it is part of the app's identity) OR the game folder holds private-build.json. If either says
// private, both must be present, valid and agree, and the app's name must not be the public one; otherwise the app shows a
// message and quits before it opens a window or touches the network, instead of starting as the public game.
const PKG = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')); } catch (_) { return {}; } })();
const PRIVATE_FILE = path.join(__dirname, 'game', 'private-build.json');
const PRIVATE_FAULT = { why: null };
const PRIVATE = (() => {
  const marked = typeof PKG.rhPrivate === 'string' && PKG.rhPrivate.length > 0, has = fs.existsSync(PRIVATE_FILE);
  if (!marked && !has) return null;   // the public app
  let m = null;
  try { m = JSON.parse(fs.readFileSync(PRIVATE_FILE, 'utf8')); } catch (e) { PRIVATE_FAULT.why = has ? 'its private-build.json cannot be read (' + e.message + ')' : 'its private-build.json is missing'; }
  if (!PRIVATE_FAULT.why && (!m || typeof m !== 'object' || typeof m.label !== 'string')) PRIVATE_FAULT.why = 'its private-build.json is not valid';
  else if (!PRIVATE_FAULT.why && !marked) PRIVATE_FAULT.why = 'it has a private-build.json but its package is not marked private';
  else if (!PRIVATE_FAULT.why && m.label !== PKG.rhPrivate) PRIVATE_FAULT.why = 'its package (' + PKG.rhPrivate + ') and private-build.json (' + m.label + ') name different builds';
  else if (!PRIVATE_FAULT.why && (!PKG.productName || PKG.productName === 'Red Horizon' || PKG.name === 'red-horizon')) PRIVATE_FAULT.why = 'it carries the public app’s name';
  return m || { label: PKG.rhPrivate || 'private', broken: true };
})();
if (PRIVATE_FAULT.why) {
  // (fail closed: no window, no network, no updates; the message box is the only thing shown)
  app.whenReady().then(() => {
    process.stderr.write('PRIVATE BUILD FAULT: ' + PRIVATE_FAULT.why + '\n');
    if (!process.env.RH_FAULT_CHECK) dialog.showErrorBox('Private test build cannot start', 'This private Red Horizon test build is incomplete: ' + PRIVATE_FAULT.why + '.\n\nIt will not start, so that it never runs as the public game. Reinstall the test build from the zip.');
    app.exit(2);
  });
}
if (PRIVATE && !PRIVATE_FAULT.why) {
  // Its own folders, set explicitly (not left to the product name): saves, settings, cache, logs, crash dumps.
  app.setPath('userData', path.join(app.getPath('appData'), PKG.productName));
  // No name resolves (defence in depth under the request filter below): nothing can reach the internet, WebRTC included.
  app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');
  app.commandLine.appendSwitch('force-webrtc-ip-handling-policy', 'disable_non_proxied_udp');
}
const content = MAC && !PRIVATE ? require('./content-update') : null;

if (!PRIVATE_FAULT.why && !app.requestSingleInstanceLock()) app.quit();

let win = null;
// Crash log (2026.11.20.4): a tester's RTX 5080 took the window black a minute into battles. Which process died (the
// game's page or the graphics process), why and its exit code are kept in userData/crash-log.json, with the graphics
// driver, and handed to the game at its next start (preload.js rhDesktop.crashLog), which sends them with its own last
// moments (report.js, the black box). A main-process crash is caught by crashReporter's local dumps only.
const crashFile = () => path.join(app.getPath('userData'), 'crash-log.json');
function readCrashes() { try { return JSON.parse(fs.readFileSync(crashFile(), 'utf8')) || []; } catch (_) { return []; } }
function logCrash(e) {
  try { const l = readCrashes(); l.push({ at: new Date().toISOString(), ...e }); fs.writeFileSync(crashFile(), JSON.stringify(l.slice(-10))); } catch (_) {}
}
app.on('child-process-gone', (ev, d) => { if (d.reason !== 'clean-exit') logCrash({ kind: d.type, name: d.name || null, reason: d.reason, code: d.exitCode }); });
ipcMain.handle('rh-crash-log', async () => {
  const log = readCrashes();
  try { fs.unlinkSync(crashFile()); } catch (_) {}
  let gpu = null;
  try { const g = await app.getGPUInfo('basic'); gpu = (g.gpuDevice || []).map((x) => ({ v: x.vendorId, d: x.deviceId, drv: x.driverVersion, on: !!x.active })); } catch (_) {}
  let feat = null; try { const f = app.getGPUFeatureStatus(); feat = { webgl2: f.webgl2, gpu_compositing: f.gpu_compositing }; } catch (_) {}
  return { log, gpu, feat, electron: process.versions.electron, chrome: process.versions.chrome, os: process.getSystemVersion ? process.getSystemVersion() : null };
});
// Interface zoom (Ctrl +, Ctrl -, Ctrl 0), remembered between runs. The game redraws at the new size.
const zoomFile = () => path.join(app.getPath('userData'), 'zoom.json');
function loadZoom() { try { return Math.min(2.5, Math.max(0.5, JSON.parse(fs.readFileSync(zoomFile(), 'utf8')).z || 1)); } catch (_) { return 1; } }
function setZoom(z) {
  z = Math.round(Math.min(2.5, Math.max(0.5, z)) * 100) / 100;
  win.webContents.setZoomFactor(z);
  try { fs.writeFileSync(zoomFile(), JSON.stringify({ z })); } catch (_) {}
}
// Full screen (the game's Settings button, or F11), remembered between runs: the app opens the way it was left.
// Full screen covers the whole monitor, taskbar included.
const windowFile = () => path.join(app.getPath('userData'), 'window.json');
function loadFull() { try { return !!JSON.parse(fs.readFileSync(windowFile(), 'utf8')).full; } catch (_) { return false; } }
function saveFull(full) { try { fs.writeFileSync(windowFile(), JSON.stringify({ full: !!full })); } catch (_) {} }
ipcMain.handle('rh-fullscreen', (e, on) => {
  if (win && !win.isDestroyed() && typeof on === 'boolean') win.setFullScreen(on);
  return !!(win && !win.isDestroyed() && win.isFullScreen());
});
function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 800, minHeight: 500, fullscreen: loadFull(),
    backgroundColor: '#000000', autoHideMenuBar: true, title: PRIVATE ? (PRIVATE.title || 'Red Horizon Rebels Test') + ' (private)' : 'Red Horizon',
    icon: path.join(__dirname, 'game', 'icons', 'icon-512.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  // Mac keeps a small menu so Cmd+Q, Cmd+H and Cmd+M work; Windows has none.
  Menu.setApplicationMenu(MAC ? Menu.buildFromTemplate([{ role: 'appMenu' }, { label: 'View', submenu: [{ role: 'togglefullscreen' }] }, { role: 'windowMenu' }]) : null);
  win.webContents.on('did-finish-load', () => { win.webContents.setZoomFactor(loadZoom()); if (content) content.confirm(); if (PRIVATE) gpuCheck(); });
  if (PRIVATE) win.on('page-title-updated', (e) => e.preventDefault());
  win.loadURL('app://game/index.html');
  const fullChanged = (full) => { saveFull(full); if (!win.isDestroyed()) win.webContents.send('rh-fullscreen-changed', full); };
  win.on('enter-full-screen', () => fullChanged(true));
  win.on('leave-full-screen', () => fullChanged(false));
  // The game's page died (a graphics driver crash took the window black, 2026.11.20, RTX 5080): load it again rather than
  // leave a black window. The game notes it died drawing with WebGL (gl.js crash guard, for the match report)
  // and comes back with WebGL again: since 2026-11-22 WebGL is the only way it draws for players.
  let reloads = 0;
  win.webContents.on('render-process-gone', (e, d) => {
    logCrash({ kind: 'page', reason: d.reason, code: d.exitCode });
    if (d.reason === 'clean-exit' || win.isDestroyed() || ++reloads > 3) return;
    setTimeout(() => { if (!win.isDestroyed()) win.loadURL('app://game/index.html'); }, 500);
  });
  win.on('unresponsive', () => logCrash({ kind: 'page', reason: 'unresponsive' }));
  // (private test app: nothing opens in a browser, and the window never leaves the game's own files)
  win.webContents.setWindowOpenHandler(({ url }) => { if (!PRIVATE && /^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  if (PRIVATE) {
    win.webContents.on('will-navigate', (e, url) => { if (!/^app:\/\/game\//.test(url)) e.preventDefault(); });
    win.webContents.on('will-redirect', (e, url) => { if (!/^app:\/\/game\//.test(url)) e.preventDefault(); });
    win.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
  }
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return;
    const mod = MAC ? i.meta : i.control; // Cmd on a Mac, Ctrl elsewhere
    if (i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    else if (i.key === 'Escape' && win.isFullScreen() && i.shift) { win.setFullScreen(false); e.preventDefault(); }
    else if (mod && (i.key === '=' || i.key === '+')) { setZoom(win.webContents.getZoomFactor() + 0.1); e.preventDefault(); }
    else if (mod && i.key === '-') { setZoom(win.webContents.getZoomFactor() - 0.1); e.preventDefault(); }
    else if (mod && i.key === '0') { setZoom(1); e.preventDefault(); }
    else if (i.key === 'F12' && !app.isPackaged) win.webContents.toggleDevTools();
  });
}

// (private app) what draws the game: the GPU process's view and the page's own WebGL renderer, a few seconds after the load
function gpuCheck() {
  const once = async () => {
    try {
      const page = await win.webContents.executeJavaScript(`(() => { let probe = null; try { const c = document.createElement('canvas'), g = c.getContext('webgl2') || c.getContext('webgl'), x = g && g.getExtension('WEBGL_debug_renderer_info');
          probe = g ? String(x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)) : null; } catch (_) {}
        const glr = typeof GLR !== 'undefined' ? GLR : null;
        return { renderer: (glr && glr.gpu) || probe, probe, gameWebGL: glr ? { on: !!glr.on, frames: glr.frames | 0, gpu: glr.gpu || null } : null,
          inBattle: typeof G !== 'undefined' && !!G && G.t > 0, version: typeof VERSION !== 'undefined' ? VERSION : null }; })()`);
      const soft = /swiftshader|llvmpipe|software|basic render|warp|microsoft basic/i.test(String(page.renderer));
      let feat = null; try { feat = app.getGPUFeatureStatus(); } catch (_) {}
      let gpu = null; try { const g = await app.getGPUInfo('basic'); gpu = (g.gpuDevice || []).map((d) => ({ vendor: d.vendorId, device: d.deviceId, driver: d.driverVersion, active: !!d.active })); } catch (_) {}
      fs.writeFileSync(path.join(app.getPath('userData'), 'gpu-check.json'), JSON.stringify({ at: new Date().toISOString(), build: PRIVATE, hardwareWebGL: !!page.renderer && !!(page.gameWebGL && page.gameWebGL.on && (page.gameWebGL.frames > 0 || !page.inBattle)) && !soft && !!feat && /^enabled/.test(feat.webgl || feat.webgl2 || ""), page, feat, gpu,
        electron: process.versions.electron, chrome: process.versions.chrome, os: process.getSystemVersion ? process.getSystemVersion() : null }, null, 1));
    } catch (_) {}
  };
  setTimeout(once, 8000); setTimeout(once, 90000);   // (again later, so a battle started from the menu shows its frames)
}

function setupUpdates() {
  if (PRIVATE || PRIVATE_FAULT.why) return;   // (private test app: never updated from the public releases)
  if (MAC) { content.start(win); return; }
  if (!app.isPackaged) return;
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = true;
  autoUpdater.on('update-downloaded', (info) => {
    dialog.showMessageBox(win, {
      type: 'info', buttons: ['Restart now', 'Later'], defaultId: 0, cancelId: 1,
      title: 'Update ready', message: 'A new version of Red Horizon is ready.',
      detail: 'Restart to play version ' + info.version + '. Any battle in progress is saved to Continue first if you quit from the menu.',
    }).then((r) => { if (r.response === 0) autoUpdater.quitAndInstall(); });
  });
  autoUpdater.on('error', () => {});
  autoUpdater.checkForUpdates().catch(() => {});
  setInterval(() => autoUpdater.checkForUpdates().catch(() => {}), 30 * 60 * 1000);
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  if (PRIVATE_FAULT.why) return;   // (fail closed: see PRIVATE above)
  // (private test app: offline; only the game's own app:// files load)
  if (PRIVATE) session.defaultSession.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (d, cb) => cb({ cancel: !/^(app|file|data|blob|devtools):/.test(d.url) }));
  let base = path.join(__dirname, 'game');
  if (content) base = content.pickBase(base);
  protocol.handle('app', (req) => {
    const p = decodeURIComponent(new URL(req.url).pathname);
    const file = path.normalize(path.join(base, p === '/' ? 'index.html' : p));
    if (!file.startsWith(base)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  createWindow();
  setupUpdates();
});
app.on('window-all-closed', () => app.quit());
