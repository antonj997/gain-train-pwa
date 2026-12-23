/**
 * How long one sync request may take. A phone that loses its connection can
 * leave a request that neither answers nor fails; the sync waiting for it
 * would block every later one until the app is reopened.
 */
export const SYNC_REQUEST_MS = 90_000;

/** `fetch` that gives up after `ms`, the answer's body included. */
export const fetchWithTimeout =
  (ms: number, send: typeof fetch = (input, init) => fetch(input, init)) =>
  (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const controller = new AbortController();
    // Never cleared: the body is still on its way when fetch resolves, and
    // aborting a finished request does nothing.
    setTimeout(() => controller.abort(), ms);
    const outer = init.signal;
    if (outer?.aborted) controller.abort();
    else outer?.addEventListener("abort", () => controller.abort());
    return send(input, { ...init, signal: controller.signal });
  };
