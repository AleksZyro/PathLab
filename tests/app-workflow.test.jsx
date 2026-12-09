// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../src/App.jsx';

let host;
let root;
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  await act(() => root.render(createElement(App)));
});
afterEach(async () => {
  await act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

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
