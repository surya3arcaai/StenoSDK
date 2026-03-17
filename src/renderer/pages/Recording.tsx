import React, { useState, useEffect, useCallback } from 'react';
import AudioMeter from '../components/AudioMeter';
import RecordingTimer from '../components/RecordingTimer';

const Recording: React.FC = () => {
  const [isRecording, setIsRecording] = useState(false);
  const [duration, setDuration] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [status, setStatus] = useState<string>('idle');
  const [error, setError] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);

  useEffect(() => {
    const cleanups = [
      window.stenovault.onRecordingStatus((s) => {
        setStatus(s);
        if (s === 'idle') setIsRecording(false);
        if (s === 'capturing' || s === 'recording') setIsRecording(true);
      }),
      window.stenovault.onRecordingDuration((secs) => setDuration(secs)),
      window.stenovault.onAudioLevel((level) => setAudioLevel(level)),
      window.stenovault.onRecordingError((err) => {
        setError(err);
        setIsRecording(false);
      }),
      window.stenovault.onWsConnected(() => setWsConnected(true)),
      window.stenovault.onWsDisconnected(() => setWsConnected(false)),
    ];

    return () => cleanups.forEach((fn) => fn());
  }, []);

  const handleToggle = useCallback(async () => {
    setError(null);
    try {
      if (isRecording) {
        await window.stenovault.stopRecording();
      } else {
        await window.stenovault.startRecording();
      }
    } catch (err: any) {
      setError(err.message || 'Failed to toggle recording');
    }
  }, [isRecording]);

  const getStatusText = () => {
    if (error) return error;
    if (status === 'processing') return 'Processing...';
    if (status === 'offline') return 'Offline - recording locally';
    if (isRecording && wsConnected) return 'Streaming to Stenovault';
    if (isRecording) return 'Connecting...';
    return 'Ready to record';
  };

  const getStatusClass = () => {
    if (status === 'offline') return 'recording-status offline';
    if (isRecording && wsConnected) return 'recording-status connected';
    if (error) return 'recording-status';
    return 'recording-status';
  };

  return (
    <div className="recording-page">
      <RecordingTimer seconds={duration} isRecording={isRecording} />

      <button
        className={`record-btn ${isRecording ? 'recording' : ''}`}
        onClick={handleToggle}
        title={isRecording ? 'Stop Recording' : 'Start Recording'}
      >
        <div className="record-btn-inner" />
      </button>

      <AudioMeter level={audioLevel} active={isRecording} />

      <p className={getStatusClass()}>
        {getStatusText()}
      </p>

      <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8 }}>
        {navigator.platform.includes('Mac') ? 'Cmd' : 'Ctrl'}+Shift+R to toggle
      </p>
    </div>
  );
};

export default Recording;
