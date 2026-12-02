// @vitest-environment happy-dom
// A hidden tab asks nothing: a read comes again the moment the page is looked at, and a timer ticks only while it's in
// view, starting over from that read.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import { useOnPageShown, useShownInterval } from './usePageShown';

function show(state: 'visible' | 'hidden') {
    Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
    vi.useFakeTimers();
    show('visible');
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe('useOnPageShown', () => {
    it('reads when the page comes back into view, never on a timer or while off', () => {
        const fn = vi.fn();
        const { rerender } = renderHook(({ on }) => useOnPageShown(fn, on), { initialProps: { on: true } });
        vi.advanceTimersByTime(10 * 60_000);
        show('hidden');
        expect(fn).not.toHaveBeenCalled();
        show('visible');
        expect(fn).toHaveBeenCalledTimes(1);
        rerender({ on: false });
        show('hidden');
        show('visible');
        expect(fn).toHaveBeenCalledTimes(1);
    });
});

describe('useShownInterval', () => {
    it('ticks while in view, stops while hidden, and reads at once when looked at again', () => {
        const fn = vi.fn();
        renderHook(() => useShownInterval(fn, 1000));
        vi.advanceTimersByTime(3000);
        expect(fn).toHaveBeenCalledTimes(3);
        show('hidden');
        vi.advanceTimersByTime(60_000);
        expect(fn).toHaveBeenCalledTimes(3);
        show('visible');
        expect(fn).toHaveBeenCalledTimes(4);
        // The timer starts over from that read: no second read right behind it.
        vi.advanceTimersByTime(999);
        expect(fn).toHaveBeenCalledTimes(4);
        vi.advanceTimersByTime(1);
        expect(fn).toHaveBeenCalledTimes(5);
    });

    it('does nothing while off', () => {
        const fn = vi.fn();
        renderHook(() => useShownInterval(fn, 1000, false));
        vi.advanceTimersByTime(5000);
        show('hidden');
        show('visible');
        expect(fn).not.toHaveBeenCalled();
    });
});
