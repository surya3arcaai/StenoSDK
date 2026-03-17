import { spawn, ChildProcess } from 'child_process';
import path from 'path';
import { AudioConfig } from '../../shared/types';
import { AudioCaptureModule, AudioDeviceInfo } from './types';

/**
 * macOS system audio capture using ScreenCaptureKit (macOS 13+).
 *
 * This uses a companion Swift CLI tool that leverages SCStream to capture
 * system audio and pipes raw PCM data to stdout. If ScreenCaptureKit is
 * unavailable, falls back to a BlackHole/Soundflower loopback approach
 * using the `sox` command.
 *
 * Screen Recording permission is required on macOS for system audio capture.
 */
export class MacOSAudioCapture implements AudioCaptureModule {
  private process: ChildProcess | null = null;
  private config: AudioConfig | null = null;
  private dataCallback: ((data: Buffer) => void) | null = null;
  private errorCallback: ((error: Error) => void) | null = null;
  private capturing = false;

  async initialize(config: AudioConfig): Promise<void> {
    this.config = config;
  }

  async startCapture(): Promise<void> {
    if (this.capturing) return;
    if (!this.config) throw new Error('Audio capture not initialized');

    const { sampleRate, channels, bitDepth } = this.config;

    // Try ScreenCaptureKit-based capture first via the native helper.
    // The helper binary is expected at native/macos/stenovault-audio-capture.
    // If it doesn't exist we fall back to sox with a loopback device.
    // In dev: __dirname is dist/main/audio, project root is 3 levels up
    // Binary lives at src/native/macos/stenovault-audio-capture
    const nativeBinaryPath = path.join(__dirname, '..', '..', '..', 'src', 'native', 'macos', 'stenovault-audio-capture');
    let useNative = false;

    try {
      const fs = await import('fs');
      useNative = fs.existsSync(nativeBinaryPath);
    } catch {
      useNative = false;
    }

    if (useNative) {
      this.process = spawn(nativeBinaryPath, [
        '--sample-rate', sampleRate.toString(),
        '--channels', channels.toString(),
        '--bit-depth', bitDepth.toString(),
      ]);
    } else {
      // Fallback: use sox to capture from BlackHole / default input device
      // Users must install BlackHole (virtual audio device) and set it as the
      // system audio output or create a Multi-Output Device in Audio MIDI Setup.
      this.process = spawn('sox', [
        '-d',                           // default input device
        '-t', 'raw',                    // raw PCM output
        '-r', sampleRate.toString(),    // sample rate
        '-c', channels.toString(),      // channels
        '-b', bitDepth.toString(),      // bit depth
        '-e', 'signed-integer',         // encoding
        '-L',                           // little-endian
        '-',                            // pipe to stdout
      ]);
    }

    this.capturing = true;

    this.process.stdout?.on('data', (data: Buffer) => {
      this.dataCallback?.(data);
    });

    this.process.stderr?.on('data', (data: Buffer) => {
      const msg = data.toString().trim();
      if (msg) {
        console.error('[macOS Audio]', msg);
      }
    });

    this.process.on('error', (err) => {
      this.capturing = false;
      this.errorCallback?.(new Error(`macOS audio capture failed: ${err.message}. ` +
        'Ensure Screen Recording permission is granted in System Settings > Privacy & Security.'));
    });

    this.process.on('close', (code) => {
      this.capturing = false;
      if (code !== 0 && code !== null) {
        this.errorCallback?.(new Error(
          `Audio capture process exited with code ${code}. ` +
          'Check Screen Recording permission or install BlackHole virtual audio device.'
        ));
      }
    });
  }

  async stopCapture(): Promise<void> {
    if (this.process) {
      this.process.kill('SIGTERM');
      this.process = null;
    }
    this.capturing = false;
  }

  async getDevices(): Promise<AudioDeviceInfo[]> {
    // Use system_profiler to list audio devices on macOS
    return new Promise((resolve) => {
      const proc = spawn('system_profiler', ['SPAudioDataType', '-json']);
      let output = '';

      proc.stdout.on('data', (data: Buffer) => {
        output += data.toString();
      });

      proc.on('close', () => {
        try {
          const data = JSON.parse(output);
          const audioItems = data.SPAudioDataType || [];
          const devices: AudioDeviceInfo[] = [];

          for (const item of audioItems) {
            const items = item._items || [];
            for (const device of items) {
              devices.push({
                id: device._name || 'unknown',
                name: device._name || 'Unknown Device',
                isDefault: device.coreaudio_default_audio_output_device === 'spaudio_yes',
                isOutput: true,
              });
            }
          }

          if (devices.length === 0) {
            devices.push({
              id: 'default',
              name: 'Default Output',
              isDefault: true,
              isOutput: true,
            });
          }

          resolve(devices);
        } catch {
          resolve([{ id: 'default', name: 'Default Output', isDefault: true, isOutput: true }]);
        }
      });

      proc.on('error', () => {
        resolve([{ id: 'default', name: 'Default Output', isDefault: true, isOutput: true }]);
      });
    });
  }

  async setDevice(_deviceId: string): Promise<void> {
    // Device selection for macOS would require restarting capture with
    // the selected device. For ScreenCaptureKit, the device is selected
    // via the SCContentFilter. For the sox fallback, we'd use -d or
    // specify the device by name.
    console.log('[macOS Audio] Device selection not yet implemented for macOS. Using default output.');
  }

  onAudioData(callback: (data: Buffer) => void): void {
    this.dataCallback = callback;
  }

  onError(callback: (error: Error) => void): void {
    this.errorCallback = callback;
  }

  isCapturing(): boolean {
    return this.capturing;
  }

  dispose(): void {
    this.stopCapture();
    this.dataCallback = null;
    this.errorCallback = null;
  }
}
