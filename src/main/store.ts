import Store from 'electron-store';
import { AppSettings, DEFAULT_SETTINGS } from '../shared/types';

interface StoreSchema {
  settings: AppSettings;
  offlineQueue: string[]; // paths to offline recordings awaiting upload
}

const store = new Store<StoreSchema>({
  defaults: {
    settings: DEFAULT_SETTINGS,
    offlineQueue: [],
  },
});

export function getSettings(): AppSettings {
  return store.get('settings');
}

export function setSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]): void {
  const settings = store.get('settings');
  settings[key] = value;
  store.set('settings', settings);
}

export function setSettings(settings: Partial<AppSettings>): void {
  const current = store.get('settings');
  store.set('settings', { ...current, ...settings });
}

export function getOfflineQueue(): string[] {
  return store.get('offlineQueue');
}

export function addToOfflineQueue(filePath: string): void {
  const queue = store.get('offlineQueue');
  queue.push(filePath);
  store.set('offlineQueue', queue);
}

export function removeFromOfflineQueue(filePath: string): void {
  const queue = store.get('offlineQueue').filter((p) => p !== filePath);
  store.set('offlineQueue', queue);
}

export function clearOfflineQueue(): void {
  store.set('offlineQueue', []);
}
