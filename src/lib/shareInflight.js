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
