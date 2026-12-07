// One-shot deep links from the Dashboard ("Neue Mitteilungen" → the spot
// where the message lives). The Dashboard stores the target, then switches
// app / workspace (often a full page load); the target view picks it up on
// mount and removes it. sessionStorage: survives the reload, stays per tab.
//
//   { kind: "changelog", vorgangId, commentId }
//   { kind: "booking", projectId, venueId, past }
//   { kind: "view", view, entryId?, app? } — a view of Protokolle (app "p",
//                                       the default) or Finanzen ("f"):
//                                       Aktuell / Meine ToDos rows, optionally
//                                       an entry to open

const KEY = "dashboard-jump";

export function setJump(target) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(target));
  } catch {
    // storage blocked: the jump just lands on the view's default spot
  }
}

// The pending jump of this kind, or null. Leaves it in place.
export function peekJump(kind) {
  try {
    const target = JSON.parse(sessionStorage.getItem(KEY));
    return target?.kind === kind ? target : null;
  } catch {
    return null;
  }
}

// Same as peekJump, and removes it.
export function takeJump(kind) {
  const target = peekJump(kind);
  if (target) {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      // ignore
    }
  }
  return target;
}
