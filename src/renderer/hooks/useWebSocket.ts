import { useState, useEffect } from 'react';

interface UseWebSocketReturn {
  connected: boolean;
  lastMessage: any;
}

export function useWebSocket(): UseWebSocketReturn {
  const [connected, setConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState<any>(null);

  useEffect(() => {
    const cleanups = [
      window.stenovault.onWsConnected(() => setConnected(true)),
      window.stenovault.onWsDisconnected(() => setConnected(false)),
      window.stenovault.onWsMessage((msg) => setLastMessage(msg)),
    ];

    return () => cleanups.forEach((fn) => fn());
  }, []);

  return { connected, lastMessage };
}
