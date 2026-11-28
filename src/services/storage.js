// Thin, namespaced wrapper around localStorage.
// Bump VERSION if stored shapes change so old data is ignored.
const VERSION = 'v1';
const PREFIX = `shopease:${VERSION}:`;

export const storageKey = (key) => PREFIX + key;

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(storageKey(key));
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(storageKey(key), JSON.stringify(value));
  } catch {
    // Storage full or disabled (e.g. private mode); the app keeps working in memory.
  }
}

export function clearAll() {
  Object.keys(localStorage)
    .filter((k) => k.startsWith(PREFIX))
    .forEach((k) => localStorage.removeItem(k));
}

export function remove(key) {
  try {
    localStorage.removeItem(storageKey(key));
  } catch {
    // Storage disabled: nothing to remove.
  }
}
