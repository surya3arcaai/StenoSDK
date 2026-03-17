import { AuthCredentials, AuthResponse, AppSettings, Recording, LicenseValidation, User } from '../shared/types';

interface StenovaultAPI {
  // Auth
  login(credentials: AuthCredentials): Promise<AuthResponse>;
  logout(): Promise<void>;
  getSession(): Promise<{ token: string; user: User } | null>;
  validateLicense(): Promise<LicenseValidation>;

  // Audio
  startRecording(): Promise<void>;
  stopRecording(): Promise<void>;
  toggleRecording(): Promise<void>;
  getAudioDevices(): Promise<Array<{ id: string; name: string; isDefault: boolean }>>;
  testAudio(): Promise<{ sessionId: string; duration: number; levels: number[] }>;

  // Recordings
  getRecordings(): Promise<Recording[]>;

  // Settings
  getSettings(): Promise<AppSettings>;
  setSettings(settings: Partial<AppSettings>): Promise<AppSettings>;

  // Events
  onAudioLevel(cb: (level: number) => void): () => void;
  onRecordingStatus(cb: (status: string) => void): () => void;
  onRecordingDuration(cb: (seconds: number) => void): () => void;
  onRecordingError(cb: (error: string) => void): () => void;
  onWsConnected(cb: () => void): () => void;
  onWsDisconnected(cb: () => void): () => void;
  onWsMessage(cb: (msg: any) => void): () => void;
  onOpenDashboard(cb: () => void): () => void;
}

declare global {
  interface Window {
    stenovault: StenovaultAPI;
  }
}
