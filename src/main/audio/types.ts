import { AudioConfig } from '../../shared/types';

export interface AudioCaptureModule {
  initialize(config: AudioConfig): Promise<void>;
  startCapture(): Promise<void>;
  stopCapture(): Promise<void>;
  getDevices(): Promise<AudioDeviceInfo[]>;
  setDevice(deviceId: string): Promise<void>;
  onAudioData(callback: (data: Buffer) => void): void;
  onError(callback: (error: Error) => void): void;
  isCapturing(): boolean;
  dispose(): void;
}

export interface AudioDeviceInfo {
  id: string;
  name: string;
  isDefault: boolean;
  isOutput: boolean;
}

export interface AudioChunk {
  data: Buffer;
  timestamp: number;
  rmsLevel: number;
}
