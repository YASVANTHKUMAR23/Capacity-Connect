import { getAccessToken, refreshAccessToken } from './authApi';

export interface RealtimeDomainEvent {
  type: string;
  entityId: string;
  courseId?: string;
  timestamp: string;
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';

const activeListeners = new Set<(event: RealtimeDomainEvent) => void>();
let streamController: AbortController | null = null;
let streamRunning = false;

function dispatchBrowserEvents(event: RealtimeDomainEvent) {
  if (typeof window === 'undefined' || !event?.type) return;

  if (
    event.type.startsWith('course.') ||
    event.type.startsWith('enrollment.') ||
    event.type.startsWith('progress.') ||
    event.type.startsWith('assessment.') ||
    event.type.startsWith('feedback.') ||
    event.type.startsWith('certificate.') ||
    event.type.startsWith('competency.') ||
    event.type.startsWith('trainer.') ||
    event.type.startsWith('learning-activity.') ||
    event.type.startsWith('user.') ||
    event.type.startsWith('profile.') ||
    event.type.startsWith('digilocker.')
  ) {
    window.dispatchEvent(new CustomEvent('cc_analytics_updated', { detail: event }));
  }

  if (event.type.startsWith('competency.') || event.type.startsWith('feedback.')) {
    window.dispatchEvent(new CustomEvent('cc_competency_updated', { detail: event }));
  }

  if (event.type.startsWith('trainer.') || event.type.startsWith('mentorRequest.')) {
    window.dispatchEvent(new CustomEvent('cc_trainer_assigned', { detail: event }));
  }

  if (event.type.startsWith('digilocker.')) {
    window.dispatchEvent(new CustomEvent('cc_digilocker_updated', { detail: event }));
  }
}

async function runSharedStream() {
  if (streamRunning) return;
  streamRunning = true;
  let retryDelay = 1500;

  while (activeListeners.size > 0) {
    const token = getAccessToken();
    if (!token) {
      await new Promise((r) => setTimeout(r, 2000));
      continue;
    }

    const controller = new AbortController();
    streamController = controller;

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
        if (!refreshed) break;
        continue;
      }

      if (!res.ok || !res.body) {
        throw new Error(`SSE HTTP ${res.status}`);
      }

      retryDelay = 1500;
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (activeListeners.size > 0 && !controller.signal.aborted) {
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
              dispatchBrowserEvents(parsed);
              activeListeners.forEach((cb) => {
                try {
                  cb(parsed);
                } catch {
                  // isolate listener errors
                }
              });
            } catch {
              // ignore malformed JSON
            }
          }
        }
      }
    } catch {
      if (activeListeners.size === 0) break;
    }

    if (activeListeners.size === 0) break;
    const jitter = Math.random() * 500;
    await new Promise((r) => setTimeout(r, retryDelay + jitter));
    retryDelay = Math.min(retryDelay * 2, 30000);
  }

  streamController = null;
  streamRunning = false;
}

export function subscribeToRealtimeEvents(
  onEvent: (event: RealtimeDomainEvent) => void,
): () => void {
  activeListeners.add(onEvent);
  if (!streamRunning) {
    void runSharedStream();
  }

  return () => {
    activeListeners.delete(onEvent);
    if (activeListeners.size === 0 && streamController) {
      streamController.abort();
      streamController = null;
    }
  };
}
