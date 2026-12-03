// Backup of the Supabase session cookies in localStorage, so an installed
// PWA stays signed in.
//
// iOS home-screen apps lose freshly set cookies when the app is closed
// before WebKit has written them to disk — the session still exists on the
// server, but the app opens on /login. localStorage survives that, so the
// app mirrors the auth cookies here and the login page hands them back to
// /api/auth/restore, which validates (and if needed refreshes) the session
// and sets the cookies again.
//
// The auth cookies are not httpOnly (supabase-ssr default), so keeping a copy
// in localStorage exposes nothing that page scripts couldn't already read.

import { useAuthStore } from "@/app/stores/useAuthStore";

const KEY = "session-backup";
// Same pattern in api/auth/restore/route.js.
const AUTH_COOKIE_RE = /^sb-[a-z0-9]+-auth-token(\.\d+)?$/;

function readAuthCookies() {
  const cookies = {};
  for (const part of document.cookie.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const name = part.slice(0, i).trim();
    if (AUTH_COOKIE_RE.test(name)) cookies[name] = part.slice(i + 1).trim();
  }
  return cookies;
}

// Copies the current auth cookies into the backup. Without auth cookies
// (signed out, or lost on this launch) the backup is left alone — that is
// exactly the case it exists for.
export function saveSessionBackup() {
  try {
    const cookies = readAuthCookies();
    if (Object.keys(cookies).length === 0) return;
    const workspaceId = useAuthStore.getState().workspace?.id || null;
    const prev = readSessionBackup();
    localStorage.setItem(
      KEY,
      JSON.stringify({
        cookies,
        // Keep the last known workspace when the store isn't loaded (e.g.
        // on the workspace picker), so a restore can skip the picker.
        workspaceId: workspaceId || prev?.workspaceId || null,
      }),
    );
  } catch {
    // storage blocked: the cookies alone still work
  }
}

export function readSessionBackup() {
  try {
    const backup = JSON.parse(localStorage.getItem(KEY));
    return backup?.cookies && Object.keys(backup.cookies).length
      ? backup
      : null;
  } catch {
    return null;
  }
}

export function clearSessionBackup() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}

// Keeps the backup current: tokens rotate on refresh (about hourly), so copy
// on load, whenever the app is shown or hidden, and once a minute.
export function watchSessionBackup() {
  saveSessionBackup();
  const onChange = () => saveSessionBackup();
  document.addEventListener("visibilitychange", onChange);
  window.addEventListener("pagehide", onChange);
  const timer = setInterval(onChange, 60_000);
  return () => {
    document.removeEventListener("visibilitychange", onChange);
    window.removeEventListener("pagehide", onChange);
    clearInterval(timer);
  };
}

// Tries to bring a lost session back from the backup. Resolves to true when
// the server accepted it and the cookies are set again.
export async function restoreSession() {
  const backup = readSessionBackup();
  if (!backup) return false;
  try {
    const response = await fetch("/api/auth/restore", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(backup),
    });
    if (response.ok) return true;
    // Session revoked or expired for good: the backup is useless now.
    if (response.status === 401) clearSessionBackup();
    return false;
  } catch {
    return false;
  }
}
