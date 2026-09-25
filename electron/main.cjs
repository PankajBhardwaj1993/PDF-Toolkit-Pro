const { app, BrowserWindow, shell, Menu, dialog } = require('electron');
const path = require('path');
const http = require('http');
const net = require('net');
const { fork } = require('child_process');

let mainWindow = null;
let serverProcess = null;
let serverPort = null;

// Find an available local port
function getAvailablePort(preferredPort = 3000) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.listen(preferredPort, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
    server.on('error', () => {
      // Preferred port occupied, find any random free port
      const altServer = net.createServer();
      altServer.listen(0, '127.0.0.1', () => {
        const port = altServer.address().port;
        altServer.close(() => resolve(port));
      });
    });
  });
}

// Poll local server until it's responsive
function waitForServer(port, timeoutMs = 25000) {
  const startTime = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(`http://127.0.0.1:${port}/api/health`, (res) => {
        if (res.statusCode === 200) {
          resolve(true);
        } else {
          retry();
        }
      });
      req.on('error', () => retry());
      req.setTimeout(1000, () => {
        req.destroy();
        retry();
      });
    };

    const retry = () => {
      if (Date.now() - startTime > timeoutMs) {
        reject(new Error('Server boot timed out'));
      } else {
        setTimeout(check, 300);
      }
    };

    check();
  });
}

// Start embedded Express backend
async function startBackendServer(port) {
  const serverPath = path.join(__dirname, '..', 'dist', 'server.cjs');

  try {
    serverProcess = fork(serverPath, [], {
      env: {
        ...process.env,
        PORT: String(port),
        NODE_ENV: 'production'
      },
      silent: false
    });

    serverProcess.on('error', (err) => {
      console.error('Child server process error:', err);
    });

    serverProcess.on('exit', (code, sig) => {
      console.log(`Child server process exited with code ${code}, sig ${sig}`);
    });
  } catch (err) {
    console.error('Failed to fork server process, attempting direct require:', err);
    process.env.PORT = String(port);
    process.env.NODE_ENV = 'production';
    require(serverPath);
  }
}

// Create Electron main window
async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    title: 'PDF Toolkit Pro',
    icon: path.join(__dirname, '..', 'public', 'logo.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.cjs')
    },
    show: false,
    backgroundColor: '#0f172a'
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // Handle external links by opening in user's default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  const appUrl = `http://127.0.0.1:${serverPort}`;
  console.log(`Loading application at ${appUrl}`);
  mainWindow.loadURL(appUrl);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Application native menu
function createAppMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'Home',
          accelerator: 'CmdOrCtrl+H',
          click: () => {
            if (mainWindow && serverPort) {
              mainWindow.loadURL(`http://127.0.0.1:${serverPort}/`);
            }
          }
        },
        {
          label: 'All Tools',
          accelerator: 'CmdOrCtrl+T',
          click: () => {
            if (mainWindow && serverPort) {
              mainWindow.loadURL(`http://127.0.0.1:${serverPort}/tools`);
            }
          }
        },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' }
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
      label: 'Help',
      submenu: [
        {
          label: 'Visit Website',
          click: async () => {
            await shell.openExternal('https://pdftoolkitpro.online');
          }
        },
        {
          label: 'GitHub Repository',
          click: async () => {
            await shell.openExternal('https://github.com/PankajBhardwaj1993/PDF-Toolkit-Pro');
          }
        },
        { type: 'separator' },
        {
          label: 'About PDF Toolkit Pro',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'About PDF Toolkit Pro',
              message: 'PDF Toolkit Pro Desktop v1.0.0',
              detail: 'All-in-one PDF, Image, Document & AI Utility Suite.\nRunning locally on your Windows PC.\n\nWebsite: https://pdftoolkitpro.online',
              buttons: ['OK']
            });
          }
        }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

// Lifecycle handlers
app.whenReady().then(async () => {
  createAppMenu();
  try {
    serverPort = await getAvailablePort(3000);
    console.log(`PDF Toolkit Pro local port: ${serverPort}`);
    await startBackendServer(serverPort);
    await waitForServer(serverPort);
    await createWindow();
  } catch (err) {
    console.error('Initialization error:', err);
    if (!mainWindow) {
      dialog.showErrorBox('Startup Error', `Failed to start PDF Toolkit Pro local server:\n${err.message}`);
    }
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

function cleanupServer() {
  if (serverProcess) {
    try {
      serverProcess.kill();
    } catch (e) {
      // ignore
    }
    serverProcess = null;
  }
}

app.on('window-all-closed', () => {
  cleanupServer();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  cleanupServer();
});
