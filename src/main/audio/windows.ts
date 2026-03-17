import { spawn, ChildProcess } from 'child_process';
import path from 'path';
import { AudioConfig } from '../../shared/types';
import { AudioCaptureModule, AudioDeviceInfo } from './types';

/**
 * Windows system audio capture using WASAPI loopback.
 *
 * Uses a companion native binary (C++ WASAPI loopback capture) that
 * captures system audio and pipes raw PCM to stdout.
 *
 * Fallback: Uses ffmpeg with dshow to capture from a virtual audio cable
 * or the stereo mix device.
 *
 * No special permissions are needed on Windows for WASAPI loopback capture.
 */
export class WindowsAudioCapture implements AudioCaptureModule {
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

    // Try native WASAPI loopback binary first
    const nativeBinaryPath = path.join(__dirname, '..', '..', 'native', 'windows', 'stenovault-audio-capture.exe');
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
        '--loopback',
      ]);
    } else {
      // Fallback: ffmpeg with dshow to capture system audio
      // Requires "Stereo Mix" to be enabled in Sound settings, or a
      // virtual audio cable (e.g., VB-CABLE) installed.
      this.process = spawn('ffmpeg', [
        '-f', 'dshow',
        '-i', 'audio=Stereo Mix',
        '-ar', sampleRate.toString(),
        '-ac', channels.toString(),
        '-sample_fmt', bitDepth === 16 ? 's16' : 'flt',
        '-f', 's16le',
        '-',
      ], { stdio: ['pipe', 'pipe', 'pipe'] });
    }

    this.capturing = true;

    this.process.stdout?.on('data', (data: Buffer) => {
      this.dataCallback?.(data);
    });

    this.process.stderr?.on('data', (data: Buffer) => {
      const msg = data.toString().trim();
      if (msg && !msg.startsWith('size=')) {
        console.error('[Windows Audio]', msg);
      }
    });

    this.process.on('error', (err) => {
      this.capturing = false;
      this.errorCallback?.(new Error(
        `Windows audio capture failed: ${err.message}. ` +
        'Ensure "Stereo Mix" is enabled in Sound settings or install VB-CABLE.'
      ));
    });

    this.process.on('close', (code) => {
      this.capturing = false;
      if (code !== 0 && code !== null) {
        this.errorCallback?.(new Error(
          `Audio capture process exited with code ${code}. ` +
          'Enable "Stereo Mix" in Sound Settings > Recording devices.'
        ));
      }
    });
  }

  async stopCapture(): Promise<void> {
    if (this.process) {
      // On Windows, send 'q' to ffmpeg stdin for graceful shutdown
      if (this.process.stdin?.writable) {
        this.process.stdin.write('q');
      }
      setTimeout(() => {
        if (this.process) {
          this.process.kill();
          this.process = null;
        }
      }, 1000);
    }
    this.capturing = false;
  }

  async getDevices(): Promise<AudioDeviceInfo[]> {
    // Use PowerShell to enumerate audio devices
    return new Promise((resolve) => {
      const proc = spawn('powershell', [
        '-Command',
        'Get-CimInstance Win32_SoundDevice | Select-Object Name, DeviceID, Status | ConvertTo-Json',
      ]);
      let output = '';

      proc.stdout.on('data', (data: Buffer) => {
        output += data.toString();
      });

      proc.on('close', () => {
        try {
          const devices = JSON.parse(output);
          const list = (Array.isArray(devices) ? devices : [devices]).map(
            (d: { Name: string; DeviceID: string }, i: number) => ({
              id: d.DeviceID || `device-${i}`,
              name: d.Name || 'Unknown Device',
              isDefault: i === 0,
              isOutput: true,
            })
          );
          resolve(list);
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
    console.log('[Windows Audio] Device selection: restart capture with selected device.');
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
