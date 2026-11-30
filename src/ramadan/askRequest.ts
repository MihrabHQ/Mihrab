/**
 * "Open the Ramadan question" — left by a tapped question notice
 * (`notificationRoute`), taken by the question row on Today when it has a
 * question to ask. The tap opens Today; the row opens the sheet.
 *
 * A request nobody takes within `REQUEST_TTL_MS` lapses, so an answer given
 * elsewhere does not leave a sheet waiting for the next question.
 */
const REQUEST_TTL_MS = 10 * 60_000;

let requestedAt: number | null = null;
const listeners = new Set<() => void>();

export function requestRamadanAsk(now: number = Date.now()): void {
  requestedAt = now;
  for (const l of listeners) l();
}

/** True once per request, while it is fresh. */
export function takeRamadanAskRequest(now: number = Date.now()): boolean {
  const at = requestedAt;
  if (at == null) return false;
  requestedAt = null;
  return now - at <= REQUEST_TTL_MS;
}

/** Whether a request is waiting, without taking it. */
export function ramadanAskRequested(now: number = Date.now()): boolean {
  return requestedAt != null && now - requestedAt <= REQUEST_TTL_MS;
}

export function onRamadanAskRequest(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
