import React, { useState, useEffect } from 'react';
import { Recording } from '../../shared/types';

const Dashboard: React.FC = () => {
  const [recordings, setRecordings] = useState<Recording[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadRecordings();
  }, []);

  const loadRecordings = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await window.stenovault.getRecordings();
      setRecordings(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load recordings');
    } finally {
      setLoading(false);
    }
  };

  const formatDuration = (seconds: number): string => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m ${s}s`;
  };

  const formatDate = (dateStr: string): string => {
    const date = new Date(dateStr);
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="dashboard-page">
      <h2 className="dashboard-title">Recordings</h2>

      {loading && (
        <div className="empty-state">
          <p>Loading recordings...</p>
        </div>
      )}

      {error && (
        <div className="empty-state">
          <p className="error-text">{error}</p>
          <button className="btn-secondary" style={{ marginTop: 12 }} onClick={loadRecordings}>
            Retry
          </button>
        </div>
      )}

      {!loading && !error && recordings.length === 0 && (
        <div className="empty-state">
          <p>No recordings yet</p>
          <p style={{ marginTop: 8, fontSize: 12 }}>
            Start your first recording to see it here
          </p>
        </div>
      )}

      {recordings.map((rec) => (
        <div key={rec.id} className="recording-card">
          <div className="recording-info">
            <h3>{rec.title || 'Untitled Recording'}</h3>
            <p>
              {formatDate(rec.date)} &middot; {formatDuration(rec.duration)}
            </p>
          </div>
          <span className={`recording-badge ${rec.status}`}>
            {rec.status === 'ready' ? 'Ready' : rec.status === 'processing' ? 'Processing' : rec.status}
          </span>
        </div>
      ))}
    </div>
  );
};

export default Dashboard;
