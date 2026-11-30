import { useSyncExternalStore } from 'react';

const preferenceKey = 'mcphub-reduce-transparency';
const preferenceEvent = 'mcphub-appearance-change';

function subscribe(listener: () => void) {
  window.addEventListener(preferenceEvent, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(preferenceEvent, listener);
    window.removeEventListener('storage', listener);
  };
}

let reducedTransparency: boolean | undefined;

function readPreference() {
  try {
    return window.localStorage.getItem(preferenceKey) === 'true';
  } catch {
    return reducedTransparency ?? false;
  }
}

export function setReducedTransparency(value: boolean) {
  reducedTransparency = value;
  try {
    window.localStorage.setItem(preferenceKey, String(value));
  } catch {
    // Retain the preference for this session if storage is unavailable.
  }
  window.dispatchEvent(new Event(preferenceEvent));
}

export function useReducedTransparency() {
  return useSyncExternalStore(subscribe, readPreference, () => false);
}
