// Wraps an async loader so that calls made while one is still running share
// its promise instead of starting a second, identical request (e.g. the
// Sidebar and a view both calling ensureEntries() on mount).
export function shareInflight(load) {
  let inflight = null;
  return () => {
    if (!inflight) {
      inflight = Promise.resolve(load()).finally(() => {
        inflight = null;
      });
    }
    return inflight;
  };
}

// Data that arrived this recently (e.g. rendered into the page by the server)
// is not refetched when a view mounts; focus, poll and realtime refetches
// still keep it current.
const FRESH_MS = 30 * 1000;
export const isFresh = (loadedAt) =>
  Boolean(loadedAt) && Date.now() - loadedAt < FRESH_MS;
