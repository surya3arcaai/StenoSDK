import React, { useState, useEffect } from 'react';
import { AppSettings } from '../../shared/types';

interface SettingsProps {
  user: { id: string; email: string; name: string };
  onLogout: () => void;
}

interface AudioDevice {
  id: string;
  name: string;
  isDefault: boolean;
}

const Settings: React.FC<SettingsProps> = ({ user, onLogout }) => {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [devices, setDevices] = useState<AudioDevice[]>([]);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    window.stenovault.getSettings().then(setSettings);
    window.stenovault.getAudioDevices().then(setDevices).catch(() => {});
  }, []);

  const updateSetting = async <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    const updated = await window.stenovault.setSettings({ [key]: value });
    setSettings(updated);
  };

  const handleTestAudio = async () => {
    setTesting(true);
    try {
      const result = await window.stenovault.testAudio();
      const maxLevel = Math.max(...result.levels, 0);
      if (maxLevel > 0.01) {
        alert(`Audio capture working! Peak level: ${(maxLevel * 100).toFixed(1)}%`);
      } else {
        alert('Audio captured but levels are very low. Check your audio output device.');
      }
    } catch (err: any) {
      alert(`Audio test failed: ${err.message}`);
    } finally {
      setTesting(false);
    }
  };

  if (!settings) return null;

  return (
    <div className="settings-page">
      <h2 className="settings-title">Settings</h2>

      {/* Account */}
      <div className="settings-section">
        <h3>Account</h3>
        <div className="user-info">
          <div>
            <div className="name">{user.name}</div>
            <div className="email">{user.email}</div>
          </div>
          <button className="btn-danger" onClick={onLogout}>
            Logout
          </button>
        </div>
      </div>

      {/* Audio */}
      <div className="settings-section">
        <h3>Audio</h3>

        <div className="setting-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
          <div className="setting-label">Output Device</div>
          <select
            className="input-field"
            value={settings.audioDeviceId || ''}
            onChange={(e) => updateSetting('audioDeviceId', e.target.value || null)}
          >
            <option value="">Default</option>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} {d.isDefault ? '(Default)' : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="setting-row">
          <div className="setting-label">Test Audio Capture</div>
          <button className="btn-secondary" onClick={handleTestAudio} disabled={testing}>
            {testing ? 'Testing...' : 'Test (3s)'}
          </button>
        </div>
      </div>

      {/* General */}
      <div className="settings-section">
        <h3>General</h3>

        <div className="setting-row">
          <div>
            <div className="setting-label">Start on boot</div>
            <div className="setting-description">Launch Stenovault when you log in</div>
          </div>
          <label className="toggle">
            <input
              type="checkbox"
              checked={settings.autoStart}
              onChange={(e) => updateSetting('autoStart', e.target.checked)}
            />
            <div className="toggle-track" />
            <div className="toggle-thumb" />
          </label>
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-label">Keyboard shortcut</div>
            <div className="setting-description">{settings.keyboardShortcut}</div>
          </div>
        </div>
      </div>

      {/* Notifications */}
      <div className="settings-section">
        <h3>Notifications</h3>

        <div className="setting-row">
          <div className="setting-label">Recording started</div>
          <label className="toggle">
            <input
              type="checkbox"
              checked={settings.notifyOnStart}
              onChange={(e) => updateSetting('notifyOnStart', e.target.checked)}
            />
            <div className="toggle-track" />
            <div className="toggle-thumb" />
          </label>
        </div>

        <div className="setting-row">
          <div className="setting-label">Recording stopped</div>
          <label className="toggle">
            <input
              type="checkbox"
              checked={settings.notifyOnStop}
              onChange={(e) => updateSetting('notifyOnStop', e.target.checked)}
            />
            <div className="toggle-track" />
            <div className="toggle-thumb" />
          </label>
        </div>

        <div className="setting-row">
          <div className="setting-label">Summary ready</div>
          <label className="toggle">
            <input
              type="checkbox"
              checked={settings.notifyOnSummary}
              onChange={(e) => updateSetting('notifyOnSummary', e.target.checked)}
            />
            <div className="toggle-track" />
            <div className="toggle-thumb" />
          </label>
        </div>
      </div>

      <p style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', marginTop: 8 }}>
        Stenovault Recorder v1.0.0
      </p>
    </div>
  );
};

export default Settings;
