const { contextBridge, ipcRenderer } = require('electron');

// IPC channel names (inlined to avoid require() issues in sandboxed preload)
const CH = {
  AUTH_LOGIN: 'auth:login',
  AUTH_LOGOUT: 'auth:logout',
  AUTH_GET_SESSION: 'auth:get-session',
  AUTH_VALIDATE: 'auth:validate',
  AUDIO_START: 'audio:start',
  AUDIO_STOP: 'audio:stop',
  AUDIO_LEVEL: 'audio:level',
  AUDIO_STATE_CHANGED: 'audio:state-changed',
  AUDIO_GET_DEVICES: 'audio:get-devices',
  AUDIO_TEST: 'audio:test',
  RECORDING_STATUS: 'recording:status',
  RECORDING_DURATION: 'recording:duration',
  RECORDING_LIST: 'recording:list',
  RECORDING_ERROR: 'recording:error',
  WS_CONNECTED: 'ws:connected',
  WS_DISCONNECTED: 'ws:disconnected',
  WS_ERROR: 'ws:error',
  WS_MESSAGE: 'ws:message',
  SETTINGS_GET: 'settings:get',
  SETTINGS_SET: 'settings:set',
  APP_TOGGLE_RECORDING: 'app:toggle-recording',
  APP_OPEN_DASHBOARD: 'app:open-dashboard',
  APP_NOTIFICATION: 'app:notification',
};

contextBridge.exposeInMainWorld('stenovault', {
  // Auth
  login: (credentials: any) => ipcRenderer.invoke(CH.AUTH_LOGIN, credentials),
  logout: () => ipcRenderer.invoke(CH.AUTH_LOGOUT),
  getSession: () => ipcRenderer.invoke(CH.AUTH_GET_SESSION),
  validateLicense: () => ipcRenderer.invoke(CH.AUTH_VALIDATE),

  // Audio
  startRecording: () => ipcRenderer.invoke(CH.AUDIO_START),
  stopRecording: () => ipcRenderer.invoke(CH.AUDIO_STOP),
  toggleRecording: () => ipcRenderer.invoke(CH.APP_TOGGLE_RECORDING),
  getAudioDevices: () => ipcRenderer.invoke(CH.AUDIO_GET_DEVICES),
  testAudio: () => ipcRenderer.invoke(CH.AUDIO_TEST),

  // Recordings
  getRecordings: () => ipcRenderer.invoke(CH.RECORDING_LIST),

  // Settings
  getSettings: () => ipcRenderer.invoke(CH.SETTINGS_GET),
  setSettings: (settings: any) => ipcRenderer.invoke(CH.SETTINGS_SET, settings),

  // Events from main process
  onAudioLevel: (cb: (level: number) => void) => {
    const handler = (_: any, level: number) => cb(level);
    ipcRenderer.on(CH.AUDIO_LEVEL, handler);
    return () => { ipcRenderer.removeListener(CH.AUDIO_LEVEL, handler); };
  },
  onRecordingStatus: (cb: (status: string) => void) => {
    const handler = (_: any, status: string) => cb(status);
    ipcRenderer.on(CH.RECORDING_STATUS, handler);
    return () => { ipcRenderer.removeListener(CH.RECORDING_STATUS, handler); };
  },
  onRecordingDuration: (cb: (seconds: number) => void) => {
    const handler = (_: any, seconds: number) => cb(seconds);
    ipcRenderer.on(CH.RECORDING_DURATION, handler);
    return () => { ipcRenderer.removeListener(CH.RECORDING_DURATION, handler); };
  },
  onRecordingError: (cb: (error: string) => void) => {
    const handler = (_: any, error: string) => cb(error);
    ipcRenderer.on(CH.RECORDING_ERROR, handler);
    return () => { ipcRenderer.removeListener(CH.RECORDING_ERROR, handler); };
  },
  onWsConnected: (cb: () => void) => {
    const handler = () => cb();
    ipcRenderer.on(CH.WS_CONNECTED, handler);
    return () => { ipcRenderer.removeListener(CH.WS_CONNECTED, handler); };
  },
  onWsDisconnected: (cb: () => void) => {
    const handler = () => cb();
    ipcRenderer.on(CH.WS_DISCONNECTED, handler);
    return () => { ipcRenderer.removeListener(CH.WS_DISCONNECTED, handler); };
  },
  onWsMessage: (cb: (msg: any) => void) => {
    const handler = (_: any, msg: any) => cb(msg);
    ipcRenderer.on(CH.WS_MESSAGE, handler);
    return () => { ipcRenderer.removeListener(CH.WS_MESSAGE, handler); };
  },
  onOpenDashboard: (cb: () => void) => {
    const handler = () => cb();
    ipcRenderer.on(CH.APP_OPEN_DASHBOARD, handler);
    return () => { ipcRenderer.removeListener(CH.APP_OPEN_DASHBOARD, handler); };
  },
});
