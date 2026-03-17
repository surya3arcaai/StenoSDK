import React, { useState, useEffect } from 'react';
import Login from './pages/Login';
import Recording from './pages/Recording';
import Dashboard from './pages/Dashboard';
import Settings from './pages/Settings';

type View = 'login' | 'recording' | 'dashboard' | 'settings';

const App: React.FC = () => {
  const [view, setView] = useState<View>('login');
  const [user, setUser] = useState<{ id: string; email: string; name: string } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check existing session on startup
    window.stenovault.getSession().then((session) => {
      if (session) {
        setUser(session.user);
        setView('recording');
      }
      setLoading(false);
    }).catch(() => {
      setLoading(false);
    });

    // Listen for dashboard open from tray
    const cleanup = window.stenovault.onOpenDashboard(() => {
      setView('dashboard');
    });

    return cleanup;
  }, []);

  const handleLogin = (userData: { id: string; email: string; name: string }) => {
    setUser(userData);
    setView('recording');
  };

  const handleLogout = async () => {
    await window.stenovault.logout();
    setUser(null);
    setView('login');
  };

  if (loading) {
    return (
      <div className="app-container">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
          <p style={{ color: 'var(--text-secondary)' }}>Loading...</p>
        </div>
      </div>
    );
  }

  if (view === 'login' || !user) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <div className="app-container">
      <div className="app-header">
        <h1>STENOVAULT</h1>
      </div>

      <div className="app-content">
        {view === 'recording' && <Recording />}
        {view === 'dashboard' && <Dashboard />}
        {view === 'settings' && <Settings user={user} onLogout={handleLogout} />}
      </div>

      <nav className="app-nav">
        <button
          className={`nav-btn ${view === 'recording' ? 'active' : ''}`}
          onClick={() => setView('recording')}
        >
          <span className="nav-icon">&#9679;</span>
          Record
        </button>
        <button
          className={`nav-btn ${view === 'dashboard' ? 'active' : ''}`}
          onClick={() => setView('dashboard')}
        >
          <span className="nav-icon">&#9776;</span>
          History
        </button>
        <button
          className={`nav-btn ${view === 'settings' ? 'active' : ''}`}
          onClick={() => setView('settings')}
        >
          <span className="nav-icon">&#9881;</span>
          Settings
        </button>
      </nav>
    </div>
  );
};

export default App;
