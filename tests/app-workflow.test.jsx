// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../src/App.jsx';
import de from '../src/i18n/de.json';
import en from '../src/i18n/en.json';

let host;
let root;
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  window.localStorage.clear();
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  await act(() => root.render(createElement(App)));
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.documentElement.lang = 'de';
});

function click(selector) {
  return act(() => host.querySelector(selector).click());
}

async function remount() {
  await act(() => root.unmount());
  root = createRoot(host);
  await act(() => root.render(createElement(App)));
}

function setSpeed(value) {
  const input = host.querySelector('input[type="range"]');
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  return act(() => {
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function status() {
  return host.querySelector('.action-status').textContent;
}

function expectPreferences(languageLabel, theme, speed) {
  expect(host.querySelector('.flag-button.active').ariaLabel).toBe(languageLabel);
  expect(host.querySelector('.app').classList.contains(theme)).toBe(true);
  expect(host.querySelector('input[type="range"]').value).toBe(String(speed));
}

it('keeps Undo disabled after trying to paint an endpoint', async () => {
  await act(() => host.querySelector('.cell.start').click());
  expect(host.querySelector('.history-button').disabled).toBe(true);

  const free = host.querySelector('.cell.empty');
  await act(() => free.click());
  expect(free.classList.contains('wall')).toBe(true);
  expect(host.querySelector('.history-button').disabled).toBe(false);
  await act(() => free.click());
  await act(() => host.querySelector('.history-button').click());
  expect(free.classList.contains('empty')).toBe(true);
  expect(host.querySelector('.history-button').disabled).toBe(true);
});

it('leaves modified, repeated, and already handled undo shortcuts alone', async () => {
  await act(() => host.querySelector('.cell.empty').click());
  const undo = host.querySelector('.history-button');
  for (const modifiers of [{ altKey: true }, { repeat: true }, { defaultPrevented: true }]) {
    const event = new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, cancelable: true, ...modifiers });
    if (modifiers.defaultPrevented) event.preventDefault();
    await act(() => window.dispatchEvent(event));
    expect(undo.disabled).toBe(false);
    expect(event.defaultPrevented).toBe(Boolean(modifiers.defaultPrevented));
  }

  await act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, cancelable: true })));
  expect(undo.disabled).toBe(true);
});

it('cancels animation without repainting from a waiting frame', async () => {
  vi.useFakeTimers();
  const button = host.querySelector('.top-action-row .primary');
  await act(() => button.click());
  expect(button.textContent).toBe('Suche stoppen');
  await act(() => button.click());
  await act(() => vi.runAllTimersAsync());
  expect(host.querySelector('.action-status').textContent).toBe('Suche gestoppt.');
  expect(host.querySelectorAll('.grid .visited, .grid .frontier, .grid .path')).toHaveLength(0);
});

it('shows the resulting path immediately when reduced motion is requested', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
  const button = host.querySelector('.top-action-row .primary');
  await act(() => button.click());

  expect(button.textContent).not.toBe('Suche stoppen');
  expect(host.querySelectorAll('.grid .path').length).toBeGreaterThan(0);
});

it.each([true, false])('translates an animated search and its result (path found: %s)', async (found) => {
  vi.useFakeTimers();
  if (!found) {
    const { row, col } = host.querySelector('.cell.target').dataset;
    for (const [dr, dc] of [[-1, 0], [0, -1], [1, 0], [0, 1]]) {
      await click(`[data-row="${Number(row) + dr}"][data-col="${Number(col) + dc}"]`);
    }
  }

  await click('.top-action-row .primary');
  expect(status()).toBe(de.status.searching.replace('{{algorithm}}', de.algorithms.bfs.name));
  await click('[aria-label="English"]');
  expect(status()).toBe(en.status.searching.replace('{{algorithm}}', en.algorithms.bfs.name));
  await act(() => vi.runAllTimersAsync());

  const metricValues = () => Array.from(host.querySelectorAll('.stats-grid strong'), (node) => node.textContent);
  const metrics = metricValues();
  const pathCells = host.querySelectorAll('.grid .path').length;
  const completedStatus = (dictionary) => dictionary.status[found ? 'found' : 'notFound']
    .replace('{{algorithm}}', dictionary.algorithms.bfs.name)
    .replace('{{count}}', metrics[1]);

  expect(status()).toBe(completedStatus(en));
  expect(pathCells > 0).toBe(found);
  await click('[aria-label="Deutsch"]');
  expect(status()).toBe(completedStatus(de));
  expect(metricValues()).toEqual(metrics);
  expect(host.querySelectorAll('.grid .path')).toHaveLength(pathCells);
});

it('restores changed preferences on mount', async () => {
  expectPreferences('Deutsch', 'dark', 45);
  await click('[aria-label="English"]');
  await click('.theme-toggle');
  await setSpeed('76');
  await remount();
  expectPreferences('English', 'light', 76);
});

it('announces the localized language selector and its active choice', async () => {
  const group = host.querySelector('.language-switch');
  const german = host.querySelector('.flag-button[aria-label="Deutsch"]');
  const english = host.querySelector('.flag-button[aria-label="English"]');

  expect(group.getAttribute('role')).toBe('group');
  expect(group.getAttribute('aria-label')).toBe(de.app.languageSwitch);
  expect(german.getAttribute('aria-pressed')).toBe('true');
  expect(english.getAttribute('aria-pressed')).toBe('false');

  await act(() => english.click());
  expect(group.getAttribute('aria-label')).toBe(en.app.languageSwitch);
  expect(german.getAttribute('aria-pressed')).toBe('false');
  expect(english.getAttribute('aria-pressed')).toBe('true');
  expect(document.documentElement.lang).toBe('en');
  expect(host.querySelector('.app-footer span').textContent).toBe(en.app.localProcessing);
  expect(host.querySelector('.app-footer a').textContent).toBe(en.app.privacy);
  expect(host.querySelector('.app-footer a').getAttribute('href')).toBe('./privacy-en.html');
});

it('announces the localized drawing and node tool groups', async () => {
  const drawingTools = host.querySelector('.drawing-tools');
  const nodeTools = host.querySelector('.node-tools');
  expect(drawingTools.getAttribute('role')).toBe('group');
  expect(drawingTools.getAttribute('aria-label')).toBe(de.controls.drawingTools);
  expect(nodeTools.getAttribute('role')).toBe('group');
  expect(nodeTools.getAttribute('aria-label')).toBe(de.controls.nodeTools);

  await click('[aria-label="English"]');
  expect(drawingTools.getAttribute('aria-label')).toBe(en.controls.drawingTools);
  expect(nodeTools.getAttribute('aria-label')).toBe(en.controls.nodeTools);
});

it('updates the pressed state when drawing and endpoint tools change', async () => {
  const wall = host.querySelector('.drawing-tools .wall');
  const water = host.querySelector('.drawing-tools .water');
  const start = host.querySelector('.node-tools .start');
  const target = host.querySelector('.node-tools .target');

  expect(wall.getAttribute('aria-pressed')).toBe('true');
  await act(() => water.click());
  expect(water.getAttribute('aria-pressed')).toBe('true');
  expect(wall.getAttribute('aria-pressed')).toBe('false');

  await act(() => start.click());
  expect(start.getAttribute('aria-pressed')).toBe('true');
  expect(water.getAttribute('aria-pressed')).toBe('false');
  await act(() => target.click());
  expect(target.getAttribute('aria-pressed')).toBe('true');
  expect(start.getAttribute('aria-pressed')).toBe('false');
});

it('explains brush drawing for mouse, touch, and stylus users', async () => {
  const onboarding = host.querySelector('.onboarding-card').textContent.toLowerCase();
  expect(onboarding).toContain('finger');
  expect(onboarding).toContain('stift');

  await act(() => host.querySelector('.flag-button[aria-label="English"]').click());
  const englishOnboarding = host.querySelector('.onboarding-card').textContent.toLowerCase();
  expect(englishOnboarding).toContain('finger');
  expect(englishOnboarding).toContain('stylus');
});

it('explains that cell information is available by focus as well as pointing', async () => {
  const english = host.querySelector('.flag-button[aria-label="English"]');
  await act(() => english.click());
  const cellInfo = host.querySelector('.stable-hover-box');
  expect(cellInfo.textContent).toContain(en.hover.empty);

  await act(() => host.querySelector('.cell.empty').focus());
  expect(cellInfo.textContent).toContain(en.hover.type);
  expect(cellInfo.textContent).not.toContain(en.hover.empty);
});

it('uses per-setting defaults for invalid or malformed stored preferences', async () => {
  const key = 'pathlab.preferences';
  window.localStorage.setItem(key, JSON.stringify({ language: 'en', theme: 'sepia', speed: 101 }));
  await remount();
  expectPreferences('English', 'dark', 45);

  window.localStorage.setItem(key, JSON.stringify({ language: 'xx', theme: 'light', speed: 1 }));
  await remount();
  expectPreferences('Deutsch', 'light', 1);

  window.localStorage.setItem(key, '{');
  await remount();
  expectPreferences('Deutsch', 'dark', 45);
});

it('allows preference changes even when storage access is denied', async () => {
  const denyStorage = () => { throw new DOMException('Storage denied', 'SecurityError'); };
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(denyStorage);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(denyStorage);
  await remount();
  expectPreferences('Deutsch', 'dark', 45);

  await click('[aria-label="English"]');
  await click('.theme-toggle');
  await setSpeed('90');
  expectPreferences('English', 'light', 90);
});

it('keeps a stroke with its initiating pointer and undoes it in one step', async () => {
  const [first, second, untouched, next] = host.querySelectorAll('.cell.empty');
  const grid = host.querySelector('.grid');
  const hitTest = vi.fn();
  const originalHitTest = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: hitTest });
  const pointer = (target, type, pointerId, isPrimary = true) => act(() => {
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch', pointerId, isPrimary, button: 0 }));
  });

  try {
    await pointer(host.querySelector('.cell.start'), 'pointerdown', 1);
    hitTest.mockReturnValue(first);
    await pointer(grid, 'pointermove', 1);
    expect(first.classList.contains('wall')).toBe(true);

    await pointer(untouched, 'pointerdown', 2, false);
    hitTest.mockReturnValue(untouched);
    await pointer(untouched, 'pointermove', 2, false);
    await pointer(untouched, 'pointerup', 2, false);
    expect(untouched.classList.contains('empty')).toBe(true);

    hitTest.mockReturnValue(second);
    await pointer(grid, 'pointermove', 1);
    expect(second.classList.contains('wall')).toBe(true);
    await pointer(grid, 'pointercancel', 1);
    hitTest.mockReturnValue(untouched);
    await pointer(grid, 'pointermove', 1);
    expect(untouched.classList.contains('empty')).toBe(true);

    await click('.history-button');
    expect(host.querySelectorAll('.grid .wall')).toHaveLength(0);
    expect(host.querySelector('.history-button').disabled).toBe(true);

    await pointer(next, 'pointerdown', 3);
    await pointer(grid, 'pointerup', 3);
    await pointer(grid, 'pointermove', 3);
    expect(next.classList.contains('wall')).toBe(true);
    expect(untouched.classList.contains('empty')).toBe(true);
  } finally {
    if (originalHitTest) Object.defineProperty(document, 'elementFromPoint', originalHitTest);
    else Reflect.deleteProperty(document, 'elementFromPoint');
  }
});
