// Live events from the API (SSE). Reconnects automatically with backoff.
type Handler = (data: any) => void;

const handlers = new Map<string, Set<Handler>>();
let es: EventSource | null = null;
let attempt = 0;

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

export function startRealtime() {
  if (es || typeof EventSource === 'undefined') return;
  es = new EventSource('/api/realtime');
  es.addEventListener('ready', () => {
    attempt = 0;
  });
  es.addEventListener('notification', (e) => emit('notification', JSON.parse((e as MessageEvent).data)));
  es.addEventListener('feed', (e) => emit('feed', JSON.parse((e as MessageEvent).data)));
  es.onerror = () => {
    es = null;
    if (attempt < 10) {
      attempt += 1;
      setTimeout(startRealtime, Math.min(30_000, 1000 * attempt));
    }
  };
}

export function stopRealtime() {
  es?.close();
  es = null;
  attempt = 0;
}