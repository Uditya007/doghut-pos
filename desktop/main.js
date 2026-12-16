const { app, BrowserWindow, Menu, Tray, ipcMain, nativeImage, shell, dialog } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const CLOUD_POS_URL = 'https://doghut-pos.vercel.app';
const LOCAL_POS_URL = 'http://localhost:3000';

const DEFAULT_CONFIG = {
  mode: 'cloud',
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

function getConfigPath() {
  return path.join(app.getPath('userData'), 'pos-desktop-config.json');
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
  if (config.mode === 'local') return LOCAL_POS_URL;
  if (config.mode === 'custom' && config.customUrl) return config.customUrl;
  return CLOUD_POS_URL;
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
          label: 'Exit DoGhut POS',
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
          label: 'Local POS Server (localhost:3000)',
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
  const menu = Menu.buildFromTemplate([
    {
      label: 'Open DoGhut POS',
      click: () => showMainWindow(),
    },
    {
      label: `Mode: ${currentConfig.mode === 'local' ? 'Local Server' : 'Live Cloud'}`,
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
      label: 'Exit DoGhut POS',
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

function loadTargetInWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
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
  tray.setToolTip('DoGhut POS Terminal');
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
    title: 'दोghut POS — Desktop Terminal',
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

  // Allow customer portal/external links to open cleanly in default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      const targetHost = new URL(getTargetUrl()).host;
      const destHost = new URL(url).host;
      if (destHost !== targetHost || url.includes('/order/')) {
        shell.openExternal(url);
        return { action: 'deny' };
      }
    }
    return { action: 'allow' };
  });

  // Crash recovery: automatically reload the POS terminal if renderer crashes
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('POS renderer process gone:', details);
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        loadTargetInWindow();
      }
    }, 1200);
  });

  // Show branded offline/reconnect page if server/internet is unreachable
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, _errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    if (validatedURL && validatedURL.startsWith('file://')) return;
    mainWindow.loadFile(path.join(__dirname, 'offline.html')).catch(() => {});
  });

  loadTargetInWindow();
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
    loadTargetInWindow();
    return true;
  });

  ipcMain.handle('doghut:switch-mode', async (_event, { mode, customUrl }) => {
    const next = {
      ...currentConfig,
      mode: mode === 'local' || mode === 'custom' ? mode : 'cloud',
      customUrl: customUrl || currentConfig.customUrl,
    };
    saveConfig(next);
    refreshMenus();
    loadTargetInWindow();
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

  app.whenReady().then(() => {
    currentConfig = loadConfig();
    applyLoginItemSetting(currentConfig.launchAtLogin);
    registerIpcHandlers();
    createTray();
    buildAppMenu();
    createMainWindow();
  });

  app.on('before-quit', () => {
    isQuitting = true;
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
    dialog.showErrorBox('DoGhut POS Startup Error', err.message || String(err));
  }
});
