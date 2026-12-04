import { getAccessToken, refreshAccessToken } from './authApi';

export interface RealtimeDomainEvent {
  type: string;
  entityId: string;
  courseId?: string;
  timestamp: string;
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';

export function subscribeToRealtimeEvents(
  onEvent: (event: RealtimeDomainEvent) => void,
): () => void {
  const controller = new AbortController();
  let retryDelay = 1500;
  let stopped = false;

  const connect = async () => {
    while (!stopped && !controller.signal.aborted) {
      const token = getAccessToken();
      if (!token) return;

      try {
        const res = await fetch(`${API_BASE_URL}/events/stream`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'text/event-stream',
          },
          credentials: 'include',
          signal: controller.signal,
        });

        if (res.status === 401) {
          const refreshed = await refreshAccessToken();
          if (!refreshed) return;
          continue;
        }

        if (!res.ok || !res.body) {
          throw new Error(`SSE HTTP ${res.status}`);
        }

        retryDelay = 1500;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!stopped && !controller.signal.aborted) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() || '';

          for (const block of blocks) {
            const lines = block.split('\n');
            let eventName = 'message';
            let dataStr = '';
            for (const line of lines) {
              if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataStr += line.slice(5).trim();
              }
            }
            if (eventName === 'domain-event' && dataStr) {
              try {
                const parsed = JSON.parse(dataStr) as RealtimeDomainEvent;
                onEvent(parsed);
              } catch {
                // ignore malformed JSON
              }
            }
          }
        }
      } catch {
        if (stopped || controller.signal.aborted) return;
      }

      const jitter = Math.random() * 500;
      await new Promise((r) => setTimeout(r, retryDelay + jitter));
      retryDelay = Math.min(retryDelay * 2, 30000);
    }
  };

  connect();

  return () => {
    stopped = true;
    controller.abort();
  };
}
