const { app, BrowserWindow, Menu, utilityProcess, shell, dialog, ipcMain } = require('electron');
const path = require('node:path');
const http = require('node:http');
const net = require('node:net');
const fs = require('node:fs');

let mainWindow = null;
let serverProcess = null;
let serverUrl = null;

// Determine paths for packaged vs dev mode
const isDev = !app.isPackaged && process.env.NODE_ENV !== 'production' && process.argv.includes('--dev');

/**
 * Find an available TCP port for the embedded Express server
 */
function getAvailablePort(preferredPort = 4000) {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.unref();

    tester.once('error', () => {
      // Port is occupied, request ephemeral port from OS
      const ephemeral = net.createServer();
      ephemeral.unref();
      ephemeral.listen(0, '127.0.0.1', () => {
        const port = ephemeral.address().port;
        ephemeral.close(() => resolve(port));
      });
    });

    tester.listen(preferredPort, '127.0.0.1', () => {
      const port = tester.address().port;
      tester.close(() => resolve(port));
    });
  });
}

/**
 * Poll the HTTP server until it responds or times out
 */
function waitForServer(url, maxWaitMs = 20000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        if (Date.now() - start > maxWaitMs) {
          reject(new Error(`Timeout waiting for local server at ${url}`));
        } else {
          setTimeout(check, 100);
        }
      });
    };
    check();
  });
}

let userConfigPath = null;

/**
 * Load environment variables securely from user configuration.
 * Never packages or embeds secrets into the application binary.
 */
function loadEnvVariables() {
  userConfigPath = path.join(app.getPath('userData'), '.env');

  // Candidate paths:
  // 1. User's persistent configuration in Application Support (outside app bundle)
  // 2. Local workspace .env only when running un-packaged in development mode
  const candidates = [userConfigPath];
  if (!app.isPackaged) {
    candidates.push(
      path.join(process.cwd(), '.env'),
      path.join(__dirname, '../.env')
    );
  }

  const env = { ...process.env };
  let loadedFrom = null;

  for (const filePath of candidates) {
    if (filePath && fs.existsSync(filePath)) {
      try {
        const content = fs.readFileSync(filePath, 'utf-8');
        for (const line of content.split('\n')) {
          const trimmed = line.trim();
          if (trimmed && !trimmed.startsWith('#')) {
            const idx = trimmed.indexOf('=');
            if (idx > 0) {
              const key = trimmed.substring(0, idx).trim();
              let val = trimmed.substring(idx + 1).trim();
              if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
                val = val.substring(1, val.length - 1);
              }
              env[key] = val;
              process.env[key] = val;
            }
          }
        }
        loadedFrom = filePath;
        console.log(`Loaded environment from ${filePath}`);
        break;
      } catch (err) {
        console.warn(`Failed reading .env from ${filePath}:`, err);
      }
    }
  }

  // If user configuration does not exist yet in Application Support, create a template
  if (!fs.existsSync(userConfigPath)) {
    try {
      fs.mkdirSync(app.getPath('userData'), { recursive: true });
      if (!app.isPackaged && loadedFrom) {
        // In local development, seed from local dev .env
        fs.copyFileSync(loadedFrom, userConfigPath);
        console.log(`Initialized user configuration file from dev environment at ${userConfigPath}`);
      } else {
        // In production / packaged app, create an empty template with no secrets
        const template = `# GitHub Dashboard Configuration
# Enter your GitHub Personal Access Token:
GITHUB_TOKEN=

# Comma-separated list of repositories to track (owner/repo):
GITHUB_REPOS=stormpanda/megingiard,stormpanda/github-dashboard
`;
        fs.writeFileSync(userConfigPath, template, 'utf-8');
        console.log(`Created new configuration template at ${userConfigPath}`);
      }
    } catch (e) {
      console.warn('Could not initialize .env in userData:', e);
    }
  }

  return env;
}

/**
 * Start the built Angular SSR / Express server in an isolated utilityProcess
 */
async function startServer() {
  if (isDev) {
    const devUrl = process.env.DEV_SERVER_URL || 'http://localhost:4200';
    const isDevRunning = await new Promise((resolve) => {
      const req = http.get(devUrl, (res) => {
        res.resume();
        resolve(true);
      });
      req.on('error', () => resolve(false));
      req.setTimeout(1000, () => {
        req.destroy();
        resolve(false);
      });
    });

    if (isDevRunning) {
      console.log(`Connecting to active development server at ${devUrl}`);
      serverUrl = devUrl;
      return serverUrl;
    }
  }

  const port = await getAvailablePort(4000);
  let serverScript = path.join(app.getAppPath(), 'dist/github-dashboard/server/server.mjs');
  const unpackedScript = serverScript.replace('app.asar', 'app.asar.unpacked');
  if (fs.existsSync(unpackedScript)) {
    serverScript = unpackedScript;
  }

  if (!fs.existsSync(serverScript)) {
    throw new Error(`Server entry script not found at ${serverScript}. Run 'npm run build' first.`);
  }

  const env = loadEnvVariables();
  env.PORT = String(port);
  env.pm_id = '1';
  env.NODE_ENV = 'production';
  env.GITPULSE_CACHE_FILE = path.join(app.getPath('userData'), 'cache.json');

  console.log(`Starting embedded server from ${serverScript} on port ${port}...`);

  const serverCwd = path.dirname(serverScript);

  serverProcess = utilityProcess.fork(serverScript, [], {
    env,
    stdio: 'pipe',
    cwd: serverCwd
  });

  serverProcess.stdout?.on('data', (data) => {
    console.log(`[Server stdout] ${data.toString().trim()}`);
  });

  serverProcess.stderr?.on('data', (data) => {
    console.error(`[Server stderr] ${data.toString().trim()}`);
  });

  serverProcess.on('exit', (code) => {
    console.log(`Server utility process exited with code ${code}`);
    serverProcess = null;
  });

  serverUrl = `http://127.0.0.1:${port}`;
  await waitForServer(`${serverUrl}/api/health`);
  console.log(`Server is ready at ${serverUrl}`);
  return serverUrl;
}

function resolveEnvConfigPath() {
  if (userConfigPath && fs.existsSync(userConfigPath)) {
    return userConfigPath;
  }
  const cwdEnv = path.join(process.cwd(), '.env');
  if (fs.existsSync(cwdEnv)) {
    return cwdEnv;
  }
  const repoEnv = path.join(__dirname, '../.env');
  if (fs.existsSync(repoEnv)) {
    return repoEnv;
  }
  return userConfigPath;
}

/**
 * Create the macOS desktop window
 */
function createMainWindow(url) {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: '#060913',
    title: 'GitPulse — GitHub Analytics Dashboard',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 18, y: 18 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  // Native navigation: external links open in system default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:') || url.startsWith('http:')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (targetUrl !== url && !targetUrl.startsWith(serverUrl)) {
      event.preventDefault();
      shell.openExternal(targetUrl);
    }
  });

  mainWindow.loadURL(url);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

/**
 * Set up macOS application menu
 */
function setupMenu() {
  const isMac = process.platform === 'darwin';

  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' },
              { type: 'separator' },
              { role: 'services' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { role: 'quit' }
            ]
          }
        ]
      : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'Open Configuration (.env)...',
          accelerator: 'CmdOrCtrl+,',
          click: () => {
            const configPath = resolveEnvConfigPath();
            if (configPath && fs.existsSync(configPath)) {
              shell.openPath(configPath);
            }
          }
        },
        {
          label: 'Show Configuration in Finder',
          click: () => {
            const configPath = resolveEnvConfigPath();
            if (configPath && fs.existsSync(configPath)) {
              shell.showItemInFolder(configPath);
            }
          }
        },
        { type: 'separator' },
        { role: isMac ? 'close' : 'quit' }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        ...(isMac
          ? [
              { type: 'separator' },
              { role: 'front' },
              { type: 'separator' },
              { role: 'window' }
            ]
          : [{ role: 'close' }])
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

// App lifecycle
app.whenReady().then(async () => {
  setupMenu();

  ipcMain.handle('gitpulse:open-config', async () => {
    const configPath = resolveEnvConfigPath();
    if (configPath && fs.existsSync(configPath)) {
      await shell.openPath(configPath);
      return true;
    }
    return false;
  });

  try {
    const url = await startServer();
    createMainWindow(url);
  } catch (err) {
    console.error('Failed to start desktop application:', err);
    dialog.showErrorBox(
      'GitPulse Failed to Start',
      `${err?.message || err}\n\nVerify your build output and .env configuration, then try launching again.`
    );
    app.quit();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && serverUrl) {
      createMainWindow(serverUrl);
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  if (serverProcess) {
    try {
      serverProcess.kill();
    } catch {
      // Ignored
    }
    serverProcess = null;
  }
});

process.on('exit', () => {
  if (serverProcess) {
    try {
      serverProcess.kill();
    } catch {
      // Ignored
    }
    serverProcess = null;
  }
});
