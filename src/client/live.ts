import type { LiveMessage } from '../shared/api.ts';

/** Keeps a WebSocket to the server open, reconnecting with backoff and whenever the app wakes up. */
export function connectLive(
  onMessage: (m: LiveMessage) => void,
  onStatus: (online: boolean) => void,
): () => void {
  let socket: WebSocket | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let delay = 500;
  let closed = false;

  function open() {
    clearTimeout(timer);
    if (closed) return;
    const url = new URL('/api/live', location.href);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(url);
    socket = ws;
    ws.onmessage = (e) => {
      if (ws !== socket) return;
      delay = 500;
      onStatus(true);
      onMessage(JSON.parse(String(e.data)) as LiveMessage);
    };
    ws.onclose = () => {
      if (ws !== socket || closed) return;
      onStatus(false);
      timer = setTimeout(open, delay);
      delay = Math.min(delay * 2, 10_000);
    };
  }

  function wake() {
    if (document.visibilityState !== 'visible') return;
    // iOS may leave a dead socket looking open after sleep, so always start afresh.
    const old = socket;
    socket = null;
    old?.close();
    delay = 500;
    open();
  }

  document.addEventListener('visibilitychange', wake);
  window.addEventListener('online', wake);
  open();

  return () => {
    closed = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', wake);
    window.removeEventListener('online', wake);
    socket?.close();
  };
}
