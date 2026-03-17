import { BrowserWindow } from 'electron';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { AudioConfig, DEFAULT_AUDIO_CONFIG, IPC_CHANNELS } from '../../shared/types';
import { AudioCaptureModule, AudioChunk } from './types';
import { MacOSAudioCapture } from './macos';
import { WindowsAudioCapture } from './windows';

/**
 * AudioCaptureManager orchestrates audio capture, buffering, and
 * offline file saving. It provides a platform-agnostic interface
 * to the main process.
 */
export class AudioCaptureManager {
  private capture: AudioCaptureModule;
  private config: AudioConfig;
  private mainWindow: BrowserWindow | null = null;
  private onChunkCallback: ((chunk: AudioChunk) => void) | null = null;
  private sessionId: string | null = null;

  // Offline buffering
  private offlineBuffer: Buffer[] = [];
  private offlineFilePath: string | null = null;
  private offlineStream: fs.WriteStream | null = null;
  private isOffline = false;

  // Recording stats
  private startTime: number = 0;
  private chunkCount: number = 0;

  constructor(config: AudioConfig = DEFAULT_AUDIO_CONFIG) {
    this.config = config;
    this.capture = this.createPlatformCapture();
  }

  private createPlatformCapture(): AudioCaptureModule {
    switch (process.platform) {
      case 'darwin':
        return new MacOSAudioCapture();
      case 'win32':
        return new WindowsAudioCapture();
      default:
        throw new Error(`Unsupported platform: ${process.platform}`);
    }
  }

  async initialize(mainWindow: BrowserWindow): Promise<void> {
    this.mainWindow = mainWindow;
    await this.capture.initialize(this.config);

    this.capture.onAudioData((data: Buffer) => {
      this.handleAudioData(data);
    });

    this.capture.onError((error: Error) => {
      console.error('[AudioManager] Capture error:', error.message);
      this.mainWindow?.webContents.send(IPC_CHANNELS.RECORDING_ERROR, error.message);
    });
  }

  async startCapture(): Promise<string> {
    this.sessionId = uuidv4();
    this.startTime = Date.now();
    this.chunkCount = 0;

    await this.capture.startCapture();

    this.mainWindow?.webContents.send(IPC_CHANNELS.AUDIO_STATE_CHANGED, 'capturing');
    return this.sessionId;
  }

  async stopCapture(): Promise<void> {
    await this.capture.stopCapture();

    if (this.offlineStream) {
      this.offlineStream.end();
      this.offlineStream = null;
    }

    this.sessionId = null;
    this.mainWindow?.webContents.send(IPC_CHANNELS.AUDIO_STATE_CHANGED, 'idle');
  }

  private handleAudioData(data: Buffer): void {
    const rmsLevel = this.calculateRMS(data);
    const timestamp = Date.now();

    const chunk: AudioChunk = { data, timestamp, rmsLevel };

    // Send audio level to renderer for visualization
    this.mainWindow?.webContents.send(IPC_CHANNELS.AUDIO_LEVEL, rmsLevel);

    // Send duration update
    const duration = Math.floor((timestamp - this.startTime) / 1000);
    this.mainWindow?.webContents.send(IPC_CHANNELS.RECORDING_DURATION, duration);

    this.chunkCount++;

    if (this.isOffline) {
      this.bufferOffline(data);
    }

    this.onChunkCallback?.(chunk);
  }

  private calculateRMS(buffer: Buffer): number {
    let sum = 0;
    const samples = buffer.length / 2; // 16-bit = 2 bytes per sample

    for (let i = 0; i < buffer.length - 1; i += 2) {
      const sample = buffer.readInt16LE(i) / 32768; // Normalize to [-1, 1]
      sum += sample * sample;
    }

    return Math.sqrt(sum / samples);
  }

  onChunk(callback: (chunk: AudioChunk) => void): void {
    this.onChunkCallback = callback;
  }

  setOfflineMode(offline: boolean): void {
    this.isOffline = offline;

    if (offline && this.capture.isCapturing()) {
      // Start buffering to file
      const tempDir = path.join(os.tmpdir(), 'stenovault');
      if (!fs.existsSync(tempDir)) {
        fs.mkdirSync(tempDir, { recursive: true });
      }
      this.offlineFilePath = path.join(tempDir, `offline-${this.sessionId}-${Date.now()}.pcm`);
      this.offlineStream = fs.createWriteStream(this.offlineFilePath);
      console.log('[AudioManager] Offline mode: buffering to', this.offlineFilePath);
    } else if (!offline && this.offlineStream) {
      this.offlineStream.end();
      this.offlineStream = null;
    }
  }

  private bufferOffline(data: Buffer): void {
    if (this.offlineStream) {
      this.offlineStream.write(data);
    } else {
      this.offlineBuffer.push(Buffer.from(data));
      // Cap at ~30 seconds of audio (16000 Hz * 2 bytes * 30 sec = 960000 bytes)
      const maxBufferSize = this.config.sampleRate * 2 * 30;
      let totalSize = this.offlineBuffer.reduce((sum, b) => sum + b.length, 0);
      while (totalSize > maxBufferSize && this.offlineBuffer.length > 0) {
        const removed = this.offlineBuffer.shift();
        if (removed) totalSize -= removed.length;
      }
    }
  }

  getOfflineFilePath(): string | null {
    return this.offlineFilePath;
  }

  clearOfflineBuffer(): void {
    this.offlineBuffer = [];
    if (this.offlineFilePath && fs.existsSync(this.offlineFilePath)) {
      fs.unlinkSync(this.offlineFilePath);
    }
    this.offlineFilePath = null;
  }

  async getDevices() {
    return this.capture.getDevices();
  }

  async setDevice(deviceId: string) {
    return this.capture.setDevice(deviceId);
  }

  getSessionId(): string | null {
    return this.sessionId;
  }

  isRecording(): boolean {
    return this.capture.isCapturing();
  }

  getDuration(): number {
    if (!this.startTime || !this.capture.isCapturing()) return 0;
    return Math.floor((Date.now() - this.startTime) / 1000);
  }

  dispose(): void {
    this.capture.dispose();
    if (this.offlineStream) {
      this.offlineStream.end();
    }
  }
}
