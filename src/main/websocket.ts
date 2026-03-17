import WebSocket from 'ws';
import { WsOutgoingMessage, WsIncomingMessage } from '../shared/types';

const RECONNECT_BASE_DELAY = 1000;
const RECONNECT_MAX_DELAY = 30000;

/**
 * WebSocket client for streaming audio to the Stenovault backend.
 * Handles connection, reconnection with exponential backoff, and message routing.
 */
export class StenovaultWebSocket {
  private ws: WebSocket | null = null;
  private url: string;
  private token: string;
  private reconnectAttempts = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private shouldReconnect = false;

  private onConnectedCallback: (() => void) | null = null;
  private onDisconnectedCallback: (() => void) | null = null;
  private onMessageCallback: ((msg: WsIncomingMessage) => void) | null = null;
  private onErrorCallback: ((error: string) => void) | null = null;
  private onOfflineCallback: ((offline: boolean) => void) | null = null;

  constructor(url: string, token: string) {
    this.url = url;
    this.token = token;
  }

  connect(): void {
    this.shouldReconnect = true;
    this.doConnect();
  }

  private doConnect(): void {
    if (this.ws) {
      this.ws.removeAllListeners();
      this.ws.close();
    }

    this.ws = new WebSocket(this.url, {
      headers: {
        Authorization: `Bearer ${this.token}`,
      },
    });

    this.ws.on('open', () => {
      console.log('[WebSocket] Connected');
      this.reconnectAttempts = 0;
      this.onOfflineCallback?.(false);
      this.onConnectedCallback?.();
    });

    this.ws.on('message', (data) => {
      try {
        const msg: WsIncomingMessage = JSON.parse(data.toString());
        this.onMessageCallback?.(msg);
      } catch (err) {
        console.error('[WebSocket] Failed to parse message:', err);
      }
    });

    this.ws.on('close', (code, reason) => {
      console.log(`[WebSocket] Closed: ${code} ${reason.toString()}`);
      this.onDisconnectedCallback?.();
      if (this.shouldReconnect) {
        this.scheduleReconnect();
      }
    });

    this.ws.on('error', (err) => {
      console.error('[WebSocket] Error:', err.message);
      this.onErrorCallback?.(err.message);
    });
  }

  private scheduleReconnect(): void {
    const delay = Math.min(
      RECONNECT_BASE_DELAY * Math.pow(2, this.reconnectAttempts),
      RECONNECT_MAX_DELAY
    );
    this.reconnectAttempts++;

    console.log(`[WebSocket] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`);
    this.onOfflineCallback?.(true);

    this.reconnectTimer = setTimeout(() => {
      this.doConnect();
    }, delay);
  }

  send(message: WsOutgoingMessage): boolean {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
      return true;
    }
    return false;
  }

  sendAudioChunk(sessionId: string, chunk: Buffer): boolean {
    return this.send({
      type: 'audio',
      sessionId,
      chunk: chunk.toString('base64'),
      timestamp: Date.now(),
    });
  }

  disconnect(): void {
    this.shouldReconnect = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  updateToken(token: string): void {
    this.token = token;
  }

  // Event handlers
  onConnected(cb: () => void): void { this.onConnectedCallback = cb; }
  onDisconnected(cb: () => void): void { this.onDisconnectedCallback = cb; }
  onMessage(cb: (msg: WsIncomingMessage) => void): void { this.onMessageCallback = cb; }
  onError(cb: (error: string) => void): void { this.onErrorCallback = cb; }
  onOfflineChanged(cb: (offline: boolean) => void): void { this.onOfflineCallback = cb; }
}
