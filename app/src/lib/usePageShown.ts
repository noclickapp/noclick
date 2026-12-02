// Reads that follow what's on screen: a page coming back into view reads again at once, and a timer keeping something
// fresh ticks only while the page is in view, so a hidden tab asks nothing until it's looked at again.
import { useEffect, useRef } from 'react';

const inView = () => document.visibilityState === 'visible';

/** Calls `fn` each time the page comes back into view, while `enabled`; the latest `fn`, so it needn't be stable. */
export function useOnPageShown(fn: () => void, enabled = true): void {
    const latest = useRef(fn);
    latest.current = fn;
    useEffect(() => {
        if (!enabled) return;
        const moved = () => {
            if (inView()) latest.current();
        };
        document.addEventListener('visibilitychange', moved);
        return () => document.removeEventListener('visibilitychange', moved);
    }, [enabled]);
}

/** Calls `fn` every `ms` while `enabled` and the page is in view. Hidden, the timer stops; back in view, `fn` runs at
 *  once and the timer starts over from there. */
export function useShownInterval(fn: () => void, ms: number, enabled = true): void {
    const latest = useRef(fn);
    latest.current = fn;
    useEffect(() => {
        if (!enabled) return;
        let timer: ReturnType<typeof setInterval> | undefined;
        const start = () => {
            clearInterval(timer);
            timer = inView() ? setInterval(() => latest.current(), ms) : undefined;
        };
        const moved = () => {
            if (inView()) latest.current();
            start();
        };
        start();
        document.addEventListener('visibilitychange', moved);
        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', moved);
        };
    }, [enabled, ms]);
}
