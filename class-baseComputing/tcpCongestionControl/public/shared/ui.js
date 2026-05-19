const textCache = new WeakMap();

export function createSocket() {
  return window.io({ transports: ["websocket"] });
}

export function qs(selector, root = document) {
  return root.querySelector(selector);
}

export function setText(node, value) {
  const text = String(value);
  if (textCache.get(node) === text) return false;
  node.textContent = text;
  textCache.set(node, text);
  return true;
}

export function setClassName(node, value) {
  if (node.className === value) return false;
  node.className = value;
  return true;
}

export function setStyleProperty(node, property, value) {
  if (node.style.getPropertyValue(property) === value) return false;
  node.style.setProperty(property, value);
  return true;
}

export function formatDuration(startedAt) {
  const seconds = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
  const h = String(Math.floor(seconds / 3600)).padStart(2, "0");
  const m = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
  const s = String(seconds % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

export function formatWindow(value) {
  return Number(value || 0).toFixed(2).replace(/\.00$/, "");
}

export function clampNumber(value, min, max, fallback = min) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}
