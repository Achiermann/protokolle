// The whole app is scaled via `html { zoom: var(--app-zoom) }` (main.css).
// Engines disagree on the coordinate space of getBoundingClientRect()/clientX
// under zoom: Chrome reports visual pixels, WebKit reports zoomed CSS pixels.
// Inline left/top on a fixed element are always zoomed CSS pixels, so convert
// through these helpers instead of assuming either behaviour.

// The configured zoom (0.85 on desktop, 1 on mobile).
export function getAppZoom() {
  if (typeof window === "undefined") return 1;
  const z = parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue("--app-zoom"),
  );
  return Number.isFinite(z) && z > 0 ? z : 1;
}

// Factor from CSS pixels to the space getBoundingClientRect()/clientX use,
// measured on a rendered element: ~0.85 in Chrome, 1 in WebKit.
export function getRectScale(el) {
  if (!el || !el.offsetWidth) return 1;
  const s = el.getBoundingClientRect().width / el.offsetWidth;
  return Number.isFinite(s) && s > 0 ? s : 1;
}

// Viewport width in zoomed CSS pixels (innerWidth is visual in both engines).
export function getViewportCssWidth() {
  return window.innerWidth / getAppZoom();
}
