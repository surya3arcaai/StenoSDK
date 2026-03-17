import { useState, useEffect, useCallback } from 'react';

interface UseAudioReturn {
  isRecording: boolean;
  duration: number;
  audioLevel: number;
  error: string | null;
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<void>;
  toggleRecording: () => Promise<void>;
}

export function useAudio(): UseAudioReturn {
  const [isRecording, setIsRecording] = useState(false);
  const [duration, setDuration] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const cleanups = [
      window.stenovault.onRecordingStatus((status) => {
        setIsRecording(status === 'capturing' || status === 'recording');
        if (status === 'idle') {
          setDuration(0);
          setAudioLevel(0);
        }
      }),
      window.stenovault.onRecordingDuration(setDuration),
      window.stenovault.onAudioLevel(setAudioLevel),
      window.stenovault.onRecordingError((err) => {
        setError(err);
        setIsRecording(false);
      }),
    ];

    return () => cleanups.forEach((fn) => fn());
  }, []);

  const startRecording = useCallback(async () => {
    setError(null);
    try {
      await window.stenovault.startRecording();
    } catch (err: any) {
      setError(err.message);
    }
  }, []);

  const stopRecording = useCallback(async () => {
    try {
      await window.stenovault.stopRecording();
    } catch (err: any) {
      setError(err.message);
    }
  }, []);

  const toggleRecording = useCallback(async () => {
    if (isRecording) {
      await stopRecording();
    } else {
      await startRecording();
    }
  }, [isRecording, startRecording, stopRecording]);

  return { isRecording, duration, audioLevel, error, startRecording, stopRecording, toggleRecording };
}
