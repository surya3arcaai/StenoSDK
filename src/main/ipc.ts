import { ipcMain, Notification } from 'electron';
import { IPC_CHANNELS, Recording } from '../shared/types';
import { AuthManager } from './auth';
import { AudioCaptureManager } from './audio';
import { StenovaultWebSocket } from './websocket';
import { getSettings, setSettings } from './store';

const API_URL = process.env.STENOVAULT_API_URL || 'https://api.stenovault.com';

/**
 * Registers all IPC handlers that bridge the renderer (React UI) with
 * the main process (audio capture, auth, websocket, settings).
 */
export function registerIpcHandlers(
  auth: AuthManager,
  audio: AudioCaptureManager,
  wsManager: { ws: StenovaultWebSocket | null; setWs: (ws: StenovaultWebSocket | null) => void }
): void {
  // === Auth ===
  ipcMain.handle(IPC_CHANNELS.AUTH_LOGIN, async (_event, credentials) => {
    const result = await auth.login(credentials);
    return result;
  });

  ipcMain.handle(IPC_CHANNELS.AUTH_LOGOUT, async () => {
    auth.logout();
    wsManager.ws?.disconnect();
    wsManager.setWs(null);
  });

  ipcMain.handle(IPC_CHANNELS.AUTH_GET_SESSION, async () => {
    return auth.getSession();
  });

  ipcMain.handle(IPC_CHANNELS.AUTH_VALIDATE, async () => {
    return auth.validateLicense();
  });

  // === Audio ===
  ipcMain.handle(IPC_CHANNELS.AUDIO_GET_DEVICES, async () => {
    return audio.getDevices();
  });

  ipcMain.handle(IPC_CHANNELS.AUDIO_TEST, async () => {
    // Capture 3 seconds for testing
    const sessionId = await audio.startCapture();
    const chunks: Buffer[] = [];

    const originalCallback = (audio as any).onChunkCallback;
    audio.onChunk((chunk) => {
      chunks.push(chunk.data);
    });

    await new Promise((resolve) => setTimeout(resolve, 3000));
    await audio.stopCapture();

    // Restore original callback
    (audio as any).onChunkCallback = originalCallback;

    // Return RMS levels for the test
    const levels = chunks.map((buf) => {
      let sum = 0;
      for (let i = 0; i < buf.length - 1; i += 2) {
        const sample = buf.readInt16LE(i) / 32768;
        sum += sample * sample;
      }
      return Math.sqrt(sum / (buf.length / 2));
    });

    return { sessionId, duration: 3, levels };
  });

  // === Recording ===
  ipcMain.handle(IPC_CHANNELS.RECORDING_LIST, async () => {
    const token = auth.getToken();
    if (!token) throw new Error('Not authenticated');

    const response = await fetch(`${API_URL}/recordings`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) throw new Error('Failed to fetch recordings');

    const data = await response.json();
    return data.recordings as Recording[];
  });

  // === Settings ===
  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, () => {
    return getSettings();
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_SET, (_event, settings) => {
    setSettings(settings);
    return getSettings();
  });

  // === App notifications ===
  ipcMain.on(IPC_CHANNELS.APP_NOTIFICATION, (_event, { title, body }) => {
    new Notification({ title, body }).show();
  });
}
