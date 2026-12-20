// Live events from the API (SSE). Reconnects only while the session is valid.
import { ensureAuth, handleUnauthorized } from './auth';

type Handler = (data: any) => void;

const handlers = new Map<string, Set<Handler>>();
let es: EventSource | null = null;
let attempt = 0;
const MAX_ATTEMPTS = 5;

export function onRealtime(event: string, handler: Handler): () => void {
  let set = handlers.get(event);
  if (!set) {
    set = new Set();
    handlers.set(event, set);
  }
  set.add(handler);
  return () => {
    set?.delete(handler);
  };
}

function emit(event: string, data: any) {
  handlers.get(event)?.forEach((h) => {
    try {
      h(data);
    } catch (err) {
      console.error('realtime handler failed:', event, err);
    }
  });
}

async function checkRealtimeSession(): Promise<boolean> {
  try {
    const res = await fetch('/api/realtime', {
      headers: { Accept: 'text/event-stream' },
      signal: AbortSignal.timeout(1500),
    });
    return res.status !== 401;
  } catch {
    // Network/timeout: not proof that the session is invalid.
    return true;
  }
}

export async function startRealtime() {
  if (es || typeof EventSource === 'undefined') return;

  // Never open the socket before the session is known to be valid.
  const user = await ensureAuth();
  if (!user) {
    stopRealtime();
    return;
  }

  es = new EventSource('/api/realtime');
  es.addEventListener('ready', () => {
    attempt = 0;
  });
  es.addEventListener('notification', (e) => emit('notification', JSON.parse((e as MessageEvent).data)));
  es.addEventListener('feed', (e) => emit('feed', JSON.parse((e as MessageEvent).data)));

  es.onerror = async () => {
    es?.close();
    es = null;

    // Distinguish a dead session from a transient network failure before
    // deciding whether to retry. A 401 must stop reconnecting immediately.
    const user = await ensureAuth();
    if (!user) {
      stopRealtime();
      handleUnauthorized();
      return;
    }

    // EventSource does not expose the HTTP status; probe once so a 401 on
    // /api/realtime stops reconnecting instead of retrying in a loop.
    if (!(await checkRealtimeSession())) {
      stopRealtime();
      handleUnauthorized();
      return;
    }

    if (attempt < MAX_ATTEMPTS) {
      attempt += 1;
      setTimeout(startRealtime, Math.min(30_000, 1000 * 2 ** attempt));
    }
  };
}

export function stopRealtime() {
  es?.close();
  es = null;
  attempt = 0;
}