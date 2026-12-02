// Last known data of a client store, kept in localStorage so a view shows it
// at once — also after a full page load (Booking ↔ Protokolle, workspace
// switch, reload, a new tab) — while the store revalidates in the
// background. Realtime pings and focus refetches keep it current from there.
//
// Every entry is tagged with its scope (user + workspace) and only read back
// for the same scope. clearStoreCaches() runs on logout.

const PREFIX = "store-cache:";

// "userId:workspaceId" from an auth state, or null when either is missing.
export const cacheScope = (auth) =>
  auth?.user?.id && auth?.workspace?.id
    ? `${auth.user.id}:${auth.workspace.id}`
    : null;

export function readStoreCache(name, scope) {
  if (!scope) return null;
  try {
    const cached = JSON.parse(localStorage.getItem(PREFIX + name));
    return cached?.scope === scope ? cached.data : null;
  } catch {
    return null;
  }
}

export function writeStoreCache(name, scope, data) {
  if (!scope) return;
  try {
    localStorage.setItem(PREFIX + name, JSON.stringify({ scope, data }));
  } catch {
    // storage blocked or full: the in-memory store still works
  }
}

export function clearStoreCaches() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(PREFIX)) localStorage.removeItem(key);
    }
    sessionStorage.removeItem("dashboard-cache");
  } catch {
    // ignore
  }
}
