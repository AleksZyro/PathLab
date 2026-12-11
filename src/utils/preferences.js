const storageKey = 'pathlab.preferences';
const defaults = { language: 'de', theme: 'dark', speed: 45 };

export const MIN_SPEED = 1;
export const MAX_SPEED = 100;

export function readPreferences() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey)) ?? {};
    return {
      language: ['de', 'en'].includes(saved.language) ? saved.language : defaults.language,
      theme: ['dark', 'light'].includes(saved.theme) ? saved.theme : defaults.theme,
      speed: Number.isInteger(saved.speed) && saved.speed >= MIN_SPEED && saved.speed <= MAX_SPEED
        ? saved.speed
        : defaults.speed
    };
  } catch {
    return defaults;
  }
}

export function writePreferences(preferences) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(preferences));
  } catch {
    // The controls still work when browser storage is unavailable.
  }
}
