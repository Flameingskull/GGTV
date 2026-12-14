import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App, formatCheckedAt } from './App';
import type { HealthResult } from './health';

afterEach(cleanup);

describe('App', () => {
  it('says what GGTV is and shows a healthy server with its version', async () => {
    const loadHealth = vi.fn(async (): Promise<HealthResult> => ({ kind: 'ok', version: '0.1.1' }));
    render(<App loadHealth={loadHealth} />);
    expect(screen.getByRole('heading', { level: 1, name: 'GGTV' })).toBeTruthy();
    expect(screen.getByText(/Continuation channels for Jellyfin/)).toBeTruthy();
    expect(await screen.findByText('Running, version 0.1.1.')).toBeTruthy();
    expect(loadHealth).toHaveBeenCalledTimes(1);
  });

  it('shows the problem, then checks again when asked', async () => {
    const loadHealth = vi
      .fn<() => Promise<HealthResult>>()
      .mockResolvedValueOnce({
        kind: 'problem',
        message: "The GGTV server didn't answer. Check that its container is running.",
      })
      .mockResolvedValueOnce({ kind: 'ok', version: '0.1.1' });
    render(<App loadHealth={loadHealth} />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe("The GGTV server didn't answer. Check that its container is running.");
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByText('Running, version 0.1.1.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(loadHealth).toHaveBeenCalledTimes(2);
  });

  it('shows a problem when the check itself fails', async () => {
    const loadHealth = vi.fn<() => Promise<HealthResult>>().mockRejectedValueOnce(new Error('network down'));
    render(<App loadHealth={loadHealth} />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe("This page couldn't check the GGTV server. Try again in a moment.");
  });

  it('announces each check and keeps the button focusable while one runs', async () => {
    let finishSecond: (result: HealthResult) => void = () => undefined;
    const loadHealth = vi
      .fn<() => Promise<HealthResult>>()
      .mockResolvedValueOnce({ kind: 'ok', version: '0.1.1' })
      .mockImplementationOnce(
        () =>
          new Promise<HealthResult>((resolve) => {
            finishSecond = resolve;
          }),
      );
    render(<App loadHealth={loadHealth} />);
    expect(await screen.findByText('Running, version 0.1.1.')).toBeTruthy();
    const button = screen.getByRole('button', { name: 'Check again' });
    expect(button.getAttribute('aria-disabled')).toBe('false');
    fireEvent.click(button);
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('Checking the server now.');
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.hasAttribute('disabled')).toBe(false);
    fireEvent.click(button);
    expect(loadHealth).toHaveBeenCalledTimes(2);
    await act(async () => finishSecond({ kind: 'ok', version: '0.1.2' }));
    expect(status.textContent).toContain('Running, version 0.1.2.');
    expect(button.getAttribute('aria-disabled')).toBe('false');
  });

  it('says when it checked, and checks again when the viewer comes back to the tab', async () => {
    let clock = new Date(2026, 9, 27, 14, 5);
    const now = () => clock;
    const loadHealth = vi
      .fn<() => Promise<HealthResult>>()
      .mockResolvedValueOnce({ kind: 'ok', version: '0.1.1' })
      .mockResolvedValueOnce({
        kind: 'problem',
        message: "The GGTV server didn't answer. Check that its container is running.",
      });
    const { unmount } = render(<App loadHealth={loadHealth} now={now} />);
    expect(await screen.findByText(`Checked at ${formatCheckedAt(clock, clock)}.`)).toBeTruthy();
    try {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
      expect(loadHealth).toHaveBeenCalledTimes(1);
      clock = new Date(2026, 9, 27, 14, 9);
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
      await act(async () => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      expect(loadHealth).toHaveBeenCalledTimes(2);
      expect((await screen.findByRole('alert')).textContent).toBe(
        "The GGTV server didn't answer. Check that its container is running.",
      );
      expect(screen.getByText(`Checked at ${formatCheckedAt(clock, clock)}.`)).toBeTruthy();
      unmount();
      document.dispatchEvent(new Event('visibilitychange'));
      expect(loadHealth).toHaveBeenCalledTimes(2);
    } finally {
      Reflect.deleteProperty(document, 'visibilityState');
    }
  });

  it('writes the check time the way people read it', () => {
    const today = new Date(2026, 9, 27, 18, 30);
    expect(formatCheckedAt(new Date(2026, 9, 27, 14, 5), today, 'en-GB')).toBe('14:05');
    expect(formatCheckedAt(new Date(2026, 9, 26, 9, 5), today, 'en-GB')).toMatch(/^Mon,? 26 Oct,? 0?9:05$/);
    expect(formatCheckedAt(new Date(2025, 11, 31, 23, 59), today, 'en-GB')).toMatch(/^Wed,? 31 Dec 2025,? 23:59$/);
    expect(formatCheckedAt(new Date(2026, 9, 27, 14, 5), today, 'en-US')).toMatch(/^2:05\sPM$/);
  });

  // END OF TESTS
});
