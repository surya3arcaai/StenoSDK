// === Auth Types ===
export interface User {
  id: string;
  email: string;
  name: string;
}

export interface AuthCredentials {
  email: string;
  password: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface LicenseValidation {
  valid: boolean;
  user: User;
  license: {
    type: string;
    expiresAt: string;
  };
}

// === Recording Types ===
export interface Recording {
  id: string;
  date: string;
  duration: number;
  title: string;
  status: 'recording' | 'processing' | 'ready' | 'error';
}

// === Audio Types ===
export interface AudioConfig {
  sampleRate: number;
  channels: number;
  bitDepth: number;
  chunkSize: number;
}

export const DEFAULT_AUDIO_CONFIG: AudioConfig = {
  sampleRate: 16000,
  channels: 1,
  bitDepth: 16,
  chunkSize: 4096,
};

export interface AudioDevice {
  id: string;
  name: string;
  isDefault: boolean;
}

export type AudioCaptureState = 'idle' | 'capturing' | 'error';

// === WebSocket Types ===
export interface WsStartMessage {
  type: 'start';
  userId: string;
  sessionId: string;
  sampleRate: number;
  channels: number;
}

export interface WsAudioMessage {
  type: 'audio';
  sessionId: string;
  chunk: string; // base64 encoded PCM
  timestamp: number;
}

export interface WsStopMessage {
  type: 'stop';
  sessionId: string;
}

export type WsOutgoingMessage = WsStartMessage | WsAudioMessage | WsStopMessage;

export interface WsAckMessage {
  type: 'ack';
  sessionId: string;
}

export interface WsErrorMessage {
  type: 'error';
  message: string;
}

export interface WsCompleteMessage {
  type: 'complete';
  recordingId: string;
}

export type WsIncomingMessage = WsAckMessage | WsErrorMessage | WsCompleteMessage;

// === App State ===
export type TrayState = 'idle' | 'recording' | 'processing';

export type AppView = 'login' | 'recording' | 'dashboard' | 'settings';

// === IPC Channels ===
export const IPC_CHANNELS = {
  // Auth
  AUTH_LOGIN: 'auth:login',
  AUTH_LOGOUT: 'auth:logout',
  AUTH_GET_SESSION: 'auth:get-session',
  AUTH_VALIDATE: 'auth:validate',

  // Audio
  AUDIO_START: 'audio:start',
  AUDIO_STOP: 'audio:stop',
  AUDIO_LEVEL: 'audio:level',
  AUDIO_STATE_CHANGED: 'audio:state-changed',
  AUDIO_GET_DEVICES: 'audio:get-devices',
  AUDIO_TEST: 'audio:test',

  // Recording
  RECORDING_STATUS: 'recording:status',
  RECORDING_DURATION: 'recording:duration',
  RECORDING_LIST: 'recording:list',
  RECORDING_ERROR: 'recording:error',

  // WebSocket
  WS_CONNECTED: 'ws:connected',
  WS_DISCONNECTED: 'ws:disconnected',
  WS_ERROR: 'ws:error',
  WS_MESSAGE: 'ws:message',

  // Settings
  SETTINGS_GET: 'settings:get',
  SETTINGS_SET: 'settings:set',

  // App
  APP_TOGGLE_RECORDING: 'app:toggle-recording',
  APP_OPEN_DASHBOARD: 'app:open-dashboard',
  APP_QUIT: 'app:quit',
  APP_NOTIFICATION: 'app:notification',
} as const;

// === Settings ===
export interface AppSettings {
  audioDeviceId: string | null;
  autoStart: boolean;
  keyboardShortcut: string;
  notifyOnStart: boolean;
  notifyOnStop: boolean;
  notifyOnSummary: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  audioDeviceId: null,
  autoStart: false,
  keyboardShortcut: 'CommandOrControl+Shift+R',
  notifyOnStart: true,
  notifyOnStop: true,
  notifyOnSummary: true,
};
