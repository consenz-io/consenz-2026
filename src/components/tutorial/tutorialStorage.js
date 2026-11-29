// Shared, event-driven access to the persisted tour state.
//
// The floating "Tour the platform" button and the sidebar "Restart tour" button
// used to poll localStorage every 1000ms / 800ms — two timers waking up forever
// on every page of every open tab, each one re-reading and JSON-parsing the same
// string just to discover that nothing had changed. The value only changes when
// this app writes it (or another tab does), so the writers announce the change
// and the readers subscribe to that announcement instead.

export const TUTORIAL_STORAGE_KEY = 'consenz_tutorial';
export const TUTORIAL_STATE_EVENT = 'consenz:tutorial-state-changed';

export function readTutorialState() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(TUTORIAL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeTutorialState(state) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TUTORIAL_STORAGE_KEY, JSON.stringify(state));
  } catch {}
  window.dispatchEvent(new Event(TUTORIAL_STATE_EVENT));
}

export function subscribeTutorialState(listener) {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (event) => {
    // storage fires for every key written in another tab — only react to ours
    if (!event.key || event.key === TUTORIAL_STORAGE_KEY) listener();
  };
  window.addEventListener(TUTORIAL_STATE_EVENT, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(TUTORIAL_STATE_EVENT, listener);
    window.removeEventListener('storage', onStorage);
  };
}