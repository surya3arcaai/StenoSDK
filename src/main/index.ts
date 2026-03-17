import {
  app,
  BrowserWindow,
  globalShortcut,
  Notification,
} from 'electron';
import path from 'path';
import fs from 'fs';
import { AudioCaptureManager } from './audio';
import { AuthManager } from './auth';
import { StenovaultWebSocket } from './websocket';
import { TrayManager } from './tray';
import { registerIpcHandlers } from './ipc';
import { getSettings, addToOfflineQueue, getOfflineQueue, removeFromOfflineQueue } from './store';
import { DEFAULT_AUDIO_CONFIG, IPC_CHANNELS, TrayState } from '../shared/types';

const WS_URL = process.env.STENOVAULT_WS_URL || 'wss://api.stenovault.com/audio/stream';
const API_URL = process.env.STENOVAULT_API_URL || 'https://api.stenovault.com';
const isDev = !app.isPackaged;

let mainWindow: BrowserWindow | null = null;
let tray: TrayManager | null = null;
let audio: AudioCaptureManager | null = null;
let auth: AuthManager;
let ws: StenovaultWebSocket | null = null;

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 420,
    height: 600,
    minWidth: 380,
    minHeight: 500,
    show: false,
    frame: true,
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev) {
    win.loadURL('http://localhost:5173');
  } else {
    win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  }

  win.on('close', (event) => {
    // Minimize to tray instead of quitting
    event.preventDefault();
    win.hide();
  });

  win.once('ready-to-show', () => {
    win.show();
    if (isDev) {
      win.webContents.openDevTools({ mode: 'detach' });
    }
  });

  return win;
}

function setTrayState(state: TrayState): void {
  tray?.setState(state);
  mainWindow?.webContents.send(IPC_CHANNELS.RECORDING_STATUS, state);
}

async function startRecording(): Promise<void> {
  if (!auth.isLoggedIn()) {
    mainWindow?.show();
    return;
  }

  if (audio?.isRecording()) return;

  try {
    const sessionId = await audio!.startCapture();
    const token = auth.getToken()!;
    const user = auth.getUser()!;

    // Connect WebSocket
    ws = new StenovaultWebSocket(WS_URL, token);

    ws.onConnected(() => {
      ws!.send({
        type: 'start',
        userId: user.id,
        sessionId,
        sampleRate: DEFAULT_AUDIO_CONFIG.sampleRate,
        channels: DEFAULT_AUDIO_CONFIG.channels,
      });
      mainWindow?.webContents.send(IPC_CHANNELS.WS_CONNECTED);
    });

    ws.onDisconnected(() => {
      mainWindow?.webContents.send(IPC_CHANNELS.WS_DISCONNECTED);
    });

    ws.onMessage((msg) => {
      mainWindow?.webContents.send(IPC_CHANNELS.WS_MESSAGE, msg);
      if (msg.type === 'complete') {
        setTrayState('idle');
        const settings = getSettings();
        if (settings.notifyOnSummary) {
          new Notification({
            title: 'Recording Complete',
            body: 'Your recording has been processed.',
          }).show();
        }
      }
    });

    ws.onError((error) => {
      mainWindow?.webContents.send(IPC_CHANNELS.WS_ERROR, error);
    });

    ws.onOfflineChanged((offline) => {
      audio?.setOfflineMode(offline);
      if (offline) {
        mainWindow?.webContents.send(IPC_CHANNELS.RECORDING_STATUS, 'offline');
      }
    });

    ws.connect();

    // Stream audio chunks over WebSocket
    audio!.onChunk((chunk) => {
      const sent = ws?.sendAudioChunk(sessionId, chunk.data);
      if (!sent) {
        // WebSocket not available — offline mode handles buffering
      }
    });

    setTrayState('recording');

    const settings = getSettings();
    if (settings.notifyOnStart) {
      new Notification({
        title: 'Recording Started',
        body: 'Stenovault is capturing system audio.',
      }).show();
    }
  } catch (error: any) {
    console.error('[Main] Failed to start recording:', error);
    mainWindow?.webContents.send(IPC_CHANNELS.RECORDING_ERROR, error.message);
  }
}

async function stopRecording(): Promise<void> {
  if (!audio?.isRecording()) return;

  const sessionId = audio.getSessionId();

  // Send stop message
  if (sessionId && ws?.isConnected()) {
    ws.send({ type: 'stop', sessionId });
  }

  await audio.stopCapture();

  // Handle offline file if exists
  const offlinePath = audio.getOfflineFilePath();
  if (offlinePath && fs.existsSync(offlinePath)) {
    addToOfflineQueue(offlinePath);
    uploadOfflineRecordings();
  }

  setTrayState(ws?.isConnected() ? 'processing' : 'idle');
  ws?.disconnect();
  ws = null;

  const settings = getSettings();
  if (settings.notifyOnStop) {
    new Notification({
      title: 'Recording Stopped',
      body: 'Processing your recording...',
    }).show();
  }
}

async function toggleRecording(): Promise<void> {
  if (audio?.isRecording()) {
    await stopRecording();
  } else {
    await startRecording();
  }
}

async function uploadOfflineRecordings(): Promise<void> {
  const token = auth.getToken();
  if (!token) return;

  const queue = getOfflineQueue();
  for (const filePath of queue) {
    if (!fs.existsSync(filePath)) {
      removeFromOfflineQueue(filePath);
      continue;
    }

    try {
      const fileBuffer = fs.readFileSync(filePath);
      const blob = new Blob([fileBuffer], { type: 'audio/pcm' });
      const formData = new FormData();
      formData.append('audio', blob, path.basename(filePath));

      const response = await fetch(`${API_URL}/recordings/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      if (response.ok) {
        removeFromOfflineQueue(filePath);
        fs.unlinkSync(filePath);
        console.log('[Main] Uploaded offline recording:', filePath);
      }
    } catch (err) {
      console.error('[Main] Failed to upload offline recording:', err);
      // Will retry next time
      break;
    }
  }
}

// === App Lifecycle ===

app.whenReady().then(async () => {
  auth = new AuthManager();
  audio = new AudioCaptureManager(DEFAULT_AUDIO_CONFIG);

  mainWindow = createMainWindow();
  await audio.initialize(mainWindow);

  // System tray
  tray = new TrayManager();
  tray.initialize(mainWindow);
  tray.onStart(() => startRecording());
  tray.onStop(() => stopRecording());
  tray.onDashboard(() => {
    mainWindow?.show();
    mainWindow?.webContents.send(IPC_CHANNELS.APP_OPEN_DASHBOARD);
  });

  // IPC handlers
  const wsManager = {
    get ws() { return ws; },
    setWs(newWs: StenovaultWebSocket | null) { ws = newWs; },
  };
  registerIpcHandlers(auth, audio, wsManager);

  // Register IPC for start/stop recording from renderer
  const { ipcMain } = require('electron');
  ipcMain.handle(IPC_CHANNELS.AUDIO_START, async () => {
    await startRecording();
  });
  ipcMain.handle(IPC_CHANNELS.AUDIO_STOP, async () => {
    await stopRecording();
  });
  ipcMain.handle(IPC_CHANNELS.APP_TOGGLE_RECORDING, async () => {
    await toggleRecording();
  });

  // Global keyboard shortcut
  const settings = getSettings();
  globalShortcut.register(settings.keyboardShortcut, () => {
    toggleRecording();
  });

  // Auto-start on boot
  if (settings.autoStart) {
    app.setLoginItemSettings({ openAtLogin: true });
  }

  // Try uploading any queued offline recordings
  if (auth.isLoggedIn()) {
    uploadOfflineRecordings();
  }
});

app.on('window-all-closed', () => {
  // Don't quit — keep running in tray
});

app.on('before-quit', () => {
  // Allow actual quit
  mainWindow?.removeAllListeners('close');
  mainWindow?.close();
  audio?.dispose();
  tray?.destroy();
  globalShortcut.unregisterAll();
  ws?.disconnect();
});

app.on('activate', () => {
  mainWindow?.show();
});
