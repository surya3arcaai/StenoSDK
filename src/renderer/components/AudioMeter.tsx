import React from 'react';

interface AudioMeterProps {
  level: number; // 0 to 1
  active: boolean;
}

const AudioMeter: React.FC<AudioMeterProps> = ({ level, active }) => {
  if (!active) return null;

  const percentage = Math.min(level * 300, 100); // Scale up for visibility
  const className = percentage > 90 ? 'clip' : percentage > 60 ? 'high' : '';

  return (
    <div className="audio-meter">
      <div
        className={`audio-meter-fill ${className}`}
        style={{ width: `${percentage}%` }}
      />
    </div>
  );
};

export default AudioMeter;
