type Client = (event: string, data: unknown) => Promise<void> | void;

const clients = new Map<string, Set<Client>>();
let heartbeat: ReturnType<typeof setInterval> | null = null;

function ensureHeartbeat() {
  if (heartbeat) return;
  heartbeat = setInterval(() => {
    sendAll('ping', { ts: Date.now() });
  }, 25_000);
  heartbeat.unref?.();
}

export function addClient(userId: string, client: Client) {
  if (!clients.has(userId)) clients.set(userId, new Set());
  clients.get(userId)!.add(client);
  ensureHeartbeat();
}

export function removeClient(userId: string, client: Client) {
  const set = clients.get(userId);
  if (!set) return;
  set.delete(client);
  if (set.size === 0) clients.delete(userId);
}

export async function sendTo(userId: string, event: string, data: unknown) {
  const set = clients.get(userId);
  if (!set) return;
  for (const client of [...set]) {
    try {
      await client(event, data);
    } catch {
      set.delete(client);
    }
  }
}

export async function sendAll(event: string, data: unknown) {
  for (const [userId, set] of clients) {
    await sendTo(userId, event, data);
  }
}

export function clientCount(): number {
  let n = 0;
  for (const set of clients.values()) n += set.size;
  return n;
}

export default { addClient, removeClient, sendTo, sendAll, clientCount };