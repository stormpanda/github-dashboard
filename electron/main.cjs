const { app, BrowserWindow, Menu, utilityProcess, shell } = require('electron');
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

/**
 * Load environment variables from .env file candidates
 */
function loadEnvVariables() {
  const candidates = [
    path.join(process.cwd(), '.env'),
    path.join(app.getPath('userData'), '.env'),
    path.join(app.getAppPath(), '.env'),
    path.join(__dirname, '../.env')
  ];

  const env = { ...process.env };

  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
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
              if (!env[key]) {
                env[key] = val;
              }
            }
          }
        }
        console.log(`Loaded environment from ${filePath}`);
        break;
      } catch (err) {
        console.warn(`Failed reading .env from ${filePath}:`, err);
      }
    }
  }

  return env;
}

/**
 * Start the built Angular SSR / Express server in an isolated utilityProcess
 */
async function startServer() {
  if (isDev && process.env.DEV_SERVER_URL) {
    serverUrl = process.env.DEV_SERVER_URL;
    return serverUrl;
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
  await waitForServer(serverUrl);
  console.log(`Server is ready at ${serverUrl}`);
  return serverUrl;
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
    backgroundColor: '#0d1117',
    title: 'GitHub Dashboard',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 18, y: 18 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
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

  try {
    const url = await startServer();
    createMainWindow(url);
  } catch (err) {
    console.error('Failed to start desktop application:', err);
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
