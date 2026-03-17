import React from 'react';

interface RecordingTimerProps {
  seconds: number;
  isRecording: boolean;
}

const RecordingTimer: React.FC<RecordingTimerProps> = ({ seconds, isRecording }) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;

  const pad = (n: number) => n.toString().padStart(2, '0');

  const display = h > 0
    ? `${pad(h)}:${pad(m)}:${pad(s)}`
    : `${pad(m)}:${pad(s)}`;

  return (
    <div className="recording-timer" style={{ opacity: isRecording ? 1 : 0.3 }}>
      {display}
    </div>
  );
};

export default RecordingTimer;
