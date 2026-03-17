import { Tray, Menu, nativeImage, app, BrowserWindow } from 'electron';
import path from 'path';
import { TrayState } from '../shared/types';

/**
 * System tray manager. Shows tray icon with state-based appearance
 * and a right-click context menu.
 */
export class TrayManager {
  private tray: Tray | null = null;
  private state: TrayState = 'idle';
  private mainWindow: BrowserWindow | null = null;

  private onStartRecording: (() => void) | null = null;
  private onStopRecording: (() => void) | null = null;
  private onOpenDashboard: (() => void) | null = null;

  private icons: Record<TrayState, Electron.NativeImage>;

  constructor() {
    // Create simple colored icons programmatically (fallback if asset files don't exist)
    this.icons = {
      idle: this.createIcon('#888888'),
      recording: this.createIcon('#FF3B30'),
      processing: this.createIcon('#FFCC00'),
    };
  }

  private createIcon(color: string): Electron.NativeImage {
    // Try to load from assets first
    const assetMap: Record<string, string> = {
      '#888888': 'tray-idle.png',
      '#FF3B30': 'tray-recording.png',
      '#FFCC00': 'tray-processing.png',
    };
    const assetName = assetMap[color];
    if (assetName) {
      const assetPath = path.join(__dirname, '..', '..', 'assets', assetName);
      try {
        const img = nativeImage.createFromPath(assetPath);
        if (!img.isEmpty()) {
          return img.resize({ width: 16, height: 16 });
        }
      } catch {
        // Fall through to generated icon
      }
    }

    // Generate a simple 16x16 icon
    const size = 16;
    const canvas = Buffer.alloc(size * size * 4);

    // Parse hex color
    const r = parseInt(color.slice(1, 3), 16);
    const g = parseInt(color.slice(3, 5), 16);
    const b = parseInt(color.slice(5, 7), 16);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const cx = x - size / 2;
        const cy = y - size / 2;
        const dist = Math.sqrt(cx * cx + cy * cy);
        const idx = (y * size + x) * 4;

        if (dist < size / 2 - 1) {
          canvas[idx] = r;
          canvas[idx + 1] = g;
          canvas[idx + 2] = b;
          canvas[idx + 3] = 255;
        } else {
          canvas[idx + 3] = 0; // Transparent
        }
      }
    }

    return nativeImage.createFromBuffer(canvas, { width: size, height: size });
  }

  initialize(mainWindow: BrowserWindow): void {
    this.mainWindow = mainWindow;
    this.tray = new Tray(this.icons.idle);
    this.tray.setToolTip('Stenovault Recorder');
    this.updateMenu();

    this.tray.on('click', () => {
      this.showMainWindow();
    });
  }

  private updateMenu(): void {
    if (!this.tray) return;

    const isRecording = this.state === 'recording';
    const isProcessing = this.state === 'processing';

    const menu = Menu.buildFromTemplate([
      {
        label: isRecording ? 'Stop Recording' : 'Start Recording',
        enabled: !isProcessing,
        click: () => {
          if (isRecording) {
            this.onStopRecording?.();
          } else {
            this.onStartRecording?.();
          }
        },
      },
      { type: 'separator' },
      {
        label: 'Open Dashboard',
        click: () => {
          this.onOpenDashboard?.();
          this.showMainWindow();
        },
      },
      {
        label: 'Settings',
        click: () => {
          this.showMainWindow();
        },
      },
      { type: 'separator' },
      {
        label: 'Quit Stenovault',
        click: () => {
          app.quit();
        },
      },
    ]);

    this.tray.setContextMenu(menu);
  }

  private showMainWindow(): void {
    if (this.mainWindow) {
      if (this.mainWindow.isMinimized()) this.mainWindow.restore();
      this.mainWindow.show();
      this.mainWindow.focus();
    }
  }

  setState(state: TrayState): void {
    this.state = state;
    if (this.tray) {
      this.tray.setImage(this.icons[state]);
      const tooltips: Record<TrayState, string> = {
        idle: 'Stenovault Recorder',
        recording: 'Stenovault - Recording...',
        processing: 'Stenovault - Processing...',
      };
      this.tray.setToolTip(tooltips[state]);
      this.updateMenu();
    }
  }

  onStart(cb: () => void): void { this.onStartRecording = cb; }
  onStop(cb: () => void): void { this.onStopRecording = cb; }
  onDashboard(cb: () => void): void { this.onOpenDashboard = cb; }

  destroy(): void {
    this.tray?.destroy();
    this.tray = null;
  }
}
