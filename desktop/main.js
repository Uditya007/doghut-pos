const { app, BrowserWindow, Menu, Tray, ipcMain, nativeImage, shell, dialog } = require('electron');
const { spawn } = require('node:child_process');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');

const CLOUD_POS_URL = 'https://doghut-pos.vercel.app';
const LOCAL_DEV_URL = 'http://localhost:3000';

const DEFAULT_CONFIG = {
  mode: 'embedded',
  customUrl: CLOUD_POS_URL,
  silentPrint: false,
  preferredPrinter: '',
  minimizeToTray: true,
  launchAtLogin: false,
  windowBounds: {
    width: 1366,
    height: 860,
  },
};

let mainWindow = null;
let tray = null;
let isQuitting = false;
let currentConfig = { ...DEFAULT_CONFIG };
let embeddedServerProcess = null;
let embeddedServerPort = 3000;
let embeddedServerReadyUrl = null;

function getConfigPath() {
  return path.join(app.getPath('userData'), 'pos-desktop-config.json');
}

function getPosDataFilePath() {
  return path.join(app.getPath('userData'), 'pos-data', 'server_orders.json');
}

function getEmbeddedServerDir() {
  const packagedDir = process.resourcesPath ? path.join(process.resourcesPath, 'server') : null;
  if (packagedDir && fs.existsSync(path.join(packagedDir, 'server.js'))) {
    return packagedDir;
  }
  const localDevDir = path.join(__dirname, 'server');
  if (fs.existsSync(path.join(localDevDir, 'server.js'))) {
    return localDevDir;
  }
  return null;
}

function loadConfig() {
  try {
    const raw = fs.readFileSync(getConfigPath(), 'utf8');
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      windowBounds: {
        ...DEFAULT_CONFIG.windowBounds,
        ...(parsed?.windowBounds || {}),
      },
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function saveConfig(nextConfig) {
  currentConfig = nextConfig;
  try {
    fs.writeFileSync(getConfigPath(), JSON.stringify(currentConfig, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to save desktop config:', err);
  }
}

function getTargetUrl(config = currentConfig) {
  if (config.mode === 'embedded' && embeddedServerReadyUrl) return embeddedServerReadyUrl;
  if (config.mode === 'local') return LOCAL_DEV_URL;
  if (config.mode === 'cloud') return CLOUD_POS_URL;
  if (config.mode === 'custom' && config.customUrl) return config.customUrl;
  return embeddedServerReadyUrl || CLOUD_POS_URL;
}

function getLanAddresses() {
  const nets = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(nets)) {
    for (const netInfo of nets[name] || []) {
      if (netInfo.family === 'IPv4' && !netInfo.internal) {
        addresses.push(netInfo.address);
      }
    }
  }
  return addresses;
}

function findAvailablePort(preferredPort = 3000) {
  return new Promise((resolve) => {
    const tryListen = (portToTest, allowFallback) => {
      const srv = net.createServer();
      srv.unref();
      srv.on('error', () => {
        if (allowFallback) {
          tryListen(0, false);
        } else {
          resolve(3789);
        }
      });
      srv.listen(portToTest, '0.0.0.0', () => {
        const addr = srv.address();
        const chosen = typeof addr === 'object' && addr ? addr.port : 3000;
        srv.close(() => resolve(chosen));
      });
    };
    tryListen(preferredPort, true);
  });
}

function waitForHttpReady(url, timeoutMs = 15000) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve(true);
      });
      req.on('error', () => {
        if (Date.now() - startedAt > timeoutMs) {
          reject(new Error('Embedded POS server startup timed out'));
          return;
        }
        setTimeout(check, 250);
      });
      req.setTimeout(1000, () => {
        req.destroy();
      });
    };
    check();
  });
}

async function ensureEmbeddedServerRunning() {
  if (embeddedServerReadyUrl && embeddedServerProcess && !embeddedServerProcess.killed) {
    return embeddedServerReadyUrl;
  }

  const serverDir = getEmbeddedServerDir();
  if (!serverDir) {
    return null;
  }

  const serverEntry = path.join(serverDir, 'server.js');
  const port = await findAvailablePort(3000);
  embeddedServerPort = port;

  const dataFile = getPosDataFilePath();
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });

  embeddedServerProcess = spawn(process.execPath, [serverEntry], {
    cwd: serverDir,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: 'production',
      PORT: String(port),
      HOSTNAME: '0.0.0.0',
      POS_DATA_FILE: dataFile,
    },
  });

  embeddedServerProcess.stdout?.on('data', (chunk) => {
    console.log('[POS Server]', chunk.toString().trim());
  });
  embeddedServerProcess.stderr?.on('data', (chunk) => {
    console.error('[POS Server Err]', chunk.toString().trim());
  });
  embeddedServerProcess.on('exit', () => {
    embeddedServerReadyUrl = null;
    embeddedServerProcess = null;
  });

  const url = `http://127.0.0.1:${port}`;
  await waitForHttpReady(url, 18000);
  embeddedServerReadyUrl = url;
  return url;
}

function stopEmbeddedServer() {
  if (embeddedServerProcess && !embeddedServerProcess.killed) {
    try {
      embeddedServerProcess.kill();
    } catch {}
  }
  embeddedServerProcess = null;
  embeddedServerReadyUrl = null;
}

function getIconPath() {
  const icoPath = path.join(__dirname, 'assets', 'icon.ico');
  if (fs.existsSync(icoPath)) return icoPath;
  const pngPath = path.join(__dirname, 'assets', 'icon.png');
  if (fs.existsSync(pngPath)) return pngPath;
  return undefined;
}

function applyLoginItemSetting(enabled) {
  try {
    app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
  } catch (err) {
    console.error('Could not update auto-launch setting:', err);
  }
}

function buildAppMenu() {
  const hasEmbedded = Boolean(getEmbeddedServerDir());
  const template = [
    {
      label: 'POS',
      submenu: [
        {
          label: 'Reload Terminal',
          accelerator: 'CmdOrCtrl+R',
          click: () => loadTargetInWindow(),
        },
        {
          label: 'Toggle Fullscreen (Kiosk)',
          accelerator: 'F11',
          click: () => {
            if (mainWindow) mainWindow.setFullScreen(!mainWindow.isFullScreen());
          },
        },
        { type: 'separator' },
        {
          label: 'Open PC Data Folder (Database)',
          click: () => {
            const folder = path.dirname(getPosDataFilePath());
            fs.mkdirSync(folder, { recursive: true });
            shell.openPath(folder);
          },
        },
        { type: 'separator' },
        {
          label: 'Exit POS',
          accelerator: 'CmdOrCtrl+Q',
          click: () => {
            isQuitting = true;
            app.quit();
          },
        },
      ],
    },
    {
      label: 'Connection',
      submenu: [
        ...(hasEmbedded
          ? [
              {
                label: 'Standalone PC Server (Offline Ready — Built-in)',
                type: 'radio',
                checked: currentConfig.mode === 'embedded',
                click: async () => {
                  saveConfig({ ...currentConfig, mode: 'embedded' });
                  await ensureEmbeddedServerRunning().catch(() => {});
                  loadTargetInWindow();
                  refreshMenus();
                },
              },
            ]
          : []),
        {
          label: 'Live Cloud POS (doghut-pos.vercel.app)',
          type: 'radio',
          checked: currentConfig.mode === 'cloud',
          click: () => {
            saveConfig({ ...currentConfig, mode: 'cloud' });
            loadTargetInWindow();
            refreshMenus();
          },
        },
        {
          label: 'Local External Server (localhost:3000)',
          type: 'radio',
          checked: currentConfig.mode === 'local',
          click: () => {
            saveConfig({ ...currentConfig, mode: 'local' });
            loadTargetInWindow();
            refreshMenus();
          },
        },
        { type: 'separator' },
        {
          label: 'Show Shop Wi-Fi Links (Kitchen & QR Phones)',
          click: () => {
            const base =
              currentConfig.mode === 'embedded' && embeddedServerReadyUrl
                ? (() => {
                    const ips = getLanAddresses();
                    return ips.length > 0
                      ? `http://${ips[0]}:${embeddedServerPort}`
                      : embeddedServerReadyUrl;
                  })()
                : getTargetUrl().replace(/\/$/, '');
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'Shop Wi-Fi Links for Phones & Kitchen Tablet',
              message: `Use these links on any phone or tablet connected to the same Wi-Fi:`,
              detail: `Kitchen Display:\n${base}/kitchen\n\nCustomer Table 1 QR Link:\n${base}/order/T-1\n\nPC Data File:\n${getPosDataFilePath()}`,
            });
          },
        },
        {
          label: 'Open Customer Portal (Table 1) in Browser',
          click: () => shell.openExternal(`${getTargetUrl().replace(/\/$/, '')}/order/T-1`),
        },
        {
          label: 'Open Kitchen Staff Portal (/kitchen) in Browser',
          click: () => shell.openExternal(`${getTargetUrl().replace(/\/$/, '')}/kitchen`),
        },
        { type: 'separator' },
        {
          label: 'View POS Billing Terminal (/)',
          click: () => loadTargetInWindow(),
        },
        {
          label: 'View Kitchen Staff Display (/kitchen)',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.loadURL(`${getTargetUrl().replace(/\/$/, '')}/kitchen`).catch(() => {});
            }
          },
        },
      ],
    },
    {
      label: 'Printing & Stability',
      submenu: [
        {
          label: 'Silent Direct Thermal Print (No Dialog)',
          type: 'checkbox',
          checked: Boolean(currentConfig.silentPrint),
          click: (item) => {
            saveConfig({ ...currentConfig, silentPrint: item.checked });
            refreshMenus();
          },
        },
        {
          label: 'Keep Running in System Tray on Close',
          type: 'checkbox',
          checked: Boolean(currentConfig.minimizeToTray),
          click: (item) => {
            saveConfig({ ...currentConfig, minimizeToTray: item.checked });
            refreshMenus();
          },
        },
        {
          label: 'Start Automatically on Windows Login',
          type: 'checkbox',
          checked: Boolean(currentConfig.launchAtLogin),
          click: (item) => {
            saveConfig({ ...currentConfig, launchAtLogin: item.checked });
            applyLoginItemSetting(item.checked);
            refreshMenus();
          },
        },
        { type: 'separator' },
        {
          label: 'Toggle Developer Tools',
          accelerator: 'CmdOrCtrl+Shift+I',
          click: () => {
            if (mainWindow) mainWindow.webContents.toggleDevTools();
          },
        },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function buildTrayMenu() {
  if (!tray) return;
  const modeLabel =
    currentConfig.mode === 'embedded'
      ? `Standalone PC (${embeddedServerPort})`
      : currentConfig.mode === 'local'
      ? 'Local Server'
      : 'Live Cloud';
  const menu = Menu.buildFromTemplate([
    {
      label: 'Open POS Terminal',
      click: () => showMainWindow(),
    },
    {
      label: `Mode: ${modeLabel}`,
      enabled: false,
    },
    { type: 'separator' },
    {
      label: 'Reload POS',
      click: () => {
        showMainWindow();
        loadTargetInWindow();
      },
    },
    {
      label: 'Exit POS',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function refreshMenus() {
  buildAppMenu();
  buildTrayMenu();
}

function showMainWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

async function loadTargetInWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (currentConfig.mode === 'embedded') {
    try {
      await ensureEmbeddedServerRunning();
      refreshMenus();
    } catch (err) {
      console.error('Embedded server failed to boot:', err);
    }
  }
  const url = getTargetUrl();
  mainWindow.loadURL(url).catch((err) => {
    console.error('Failed to load target URL:', url, err);
  });
}

function createTray() {
  const iconPath = getIconPath();
  if (!iconPath) return;
  const icon = nativeImage.createFromPath(iconPath);
  tray = new Tray(icon.resize({ width: 16, height: 16 }));
  tray.setToolTip('RestroFlow POS Terminal');
  tray.on('double-click', () => showMainWindow());
  buildTrayMenu();
}

function createMainWindow() {
  const bounds = currentConfig.windowBounds || DEFAULT_CONFIG.windowBounds;
  mainWindow = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    minWidth: 960,
    minHeight: 680,
    title: 'POS — Commercial Desktop Terminal',
    icon: getIconPath(),
    backgroundColor: '#f5f0e8',
    autoHideMenuBar: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      spellcheck: false,
    },
  });

  mainWindow.maximize();

  mainWindow.on('resize', () => {
    if (!mainWindow || mainWindow.isMaximized() || mainWindow.isFullScreen()) return;
    const nextBounds = mainWindow.getBounds();
    saveConfig({
      ...currentConfig,
      windowBounds: { width: nextBounds.width, height: nextBounds.height },
    });
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting && currentConfig.minimizeToTray && tray) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      try {
        const targetHost = new URL(getTargetUrl()).host;
        const destHost = new URL(url).host;
        if (destHost !== targetHost || url.includes('/order/')) {
          shell.openExternal(url);
          return { action: 'deny' };
        }
      } catch {
        shell.openExternal(url);
        return { action: 'deny' };
      }
    }
    return { action: 'allow' };
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('POS renderer process gone:', details);
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        loadTargetInWindow();
      }
    }, 1200);
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, _errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    if (validatedURL && validatedURL.startsWith('file://')) return;
    mainWindow.loadFile(path.join(__dirname, 'offline.html')).catch(() => {});
  });

  void loadTargetInWindow();
}

async function printHtmlDocument(html, options = {}) {
  const printWindow = new BrowserWindow({
    show: false,
    width: 400,
    height: 700,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  try {
    await printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    const silent =
      typeof options.silent === 'boolean' ? options.silent : Boolean(currentConfig.silentPrint);
    const deviceName = options.deviceName || currentConfig.preferredPrinter || undefined;

    return await new Promise((resolve) => {
      printWindow.webContents.print(
        {
          silent,
          printBackground: true,
          deviceName,
          margins: { marginType: 'none' },
        },
        (success, failureReason) => {
          resolve({ ok: success, error: failureReason || null, silent });
        }
      );
    });
  } catch (err) {
    return { ok: false, error: err?.message || 'Print failed' };
  } finally {
    if (!printWindow.isDestroyed()) {
      printWindow.close();
    }
  }
}

function registerIpcHandlers() {
  ipcMain.handle('doghut:print-html', async (_event, payload) => {
    return printHtmlDocument(payload?.html || '', payload?.options || {});
  });

  ipcMain.handle('doghut:get-printers', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return [];
    return mainWindow.webContents.getPrintersAsync();
  });

  ipcMain.handle('doghut:get-config', async () => {
    return {
      ...currentConfig,
      targetUrl: getTargetUrl(),
      version: app.getVersion(),
      dataFile: getPosDataFilePath(),
    };
  });

  ipcMain.handle('doghut:update-config', async (_event, patch) => {
    const next = { ...currentConfig, ...(patch || {}) };
    saveConfig(next);
    if (typeof patch?.launchAtLogin === 'boolean') {
      applyLoginItemSetting(patch.launchAtLogin);
    }
    refreshMenus();
    return next;
  });

  ipcMain.handle('doghut:retry-main', async () => {
    await loadTargetInWindow();
    return true;
  });

  ipcMain.handle('doghut:switch-mode', async (_event, { mode, customUrl }) => {
    const next = {
      ...currentConfig,
      mode:
        mode === 'embedded' || mode === 'local' || mode === 'custom' || mode === 'cloud'
          ? mode
          : 'embedded',
      customUrl: customUrl || currentConfig.customUrl,
    };
    saveConfig(next);
    refreshMenus();
    await loadTargetInWindow();
    return next;
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });

  app.whenReady().then(async () => {
    currentConfig = loadConfig();
    if (!getEmbeddedServerDir() && currentConfig.mode === 'embedded') {
      currentConfig.mode = 'cloud';
    }
    applyLoginItemSetting(currentConfig.launchAtLogin);
    registerIpcHandlers();
    createTray();
    buildAppMenu();
    createMainWindow();
  });

  app.on('before-quit', () => {
    isQuitting = true;
    stopEmbeddedServer();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && isQuitting) {
      app.quit();
    }
  });
}

process.on('uncaughtException', (err) => {
  console.error('Desktop main uncaughtException:', err);
  if (!app.isReady()) {
    dialog.showErrorBox('POS Startup Error', err.message || String(err));
  }
});
