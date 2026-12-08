// Which colour each service wears in the usage page's marks: names, not values. A web page resolves them as the CSS
// variables in tokens.css; anything without a stylesheet (the phone app) resolves them with `resolveUsageInk`
// (palette.ts). No DOM here, so both can import it.
import type { ServiceId } from './derive';

export type Ink = 'mono' | 'services';

/** The services that wear a hue, in palette order (stacking order too, so validated neighbours stay neighbours). */
export const HUED: ServiceId[] = ['ai', 'sandboxes', 'calls', 'apps', 'tools'];
const SLOT: Partial<Record<ServiceId, number>> = { ai: 1, sandboxes: 2, calls: 3, apps: 4, tools: 5 };

export function serviceColor(s: ServiceId | 'rest', ink: Ink): string {
    if (ink === 'mono') return 'var(--ink)';
    const slot = s === 'rest' ? undefined : SLOT[s];
    return slot ? `var(--svc-${slot})` : 'var(--svc-rest)';
}

/** The hue of the `index`th of a handful of parts in their own order (a deploy's cost lines), past the five hues the
 *  rest's: inside `.usage-page` or `.usage-ink`, which hold the palette. */
export function seriesColor(index: number): string {
    return index < HUED.length ? `var(--svc-${index + 1})` : 'var(--svc-rest)';
}

/** A day's spend split into the hued services and everything else, in stacking order. */
export function stackOf(byService: Partial<Record<ServiceId, number>>, ink: Ink): { key: ServiceId | 'rest'; usd: number }[] {
    const total = Object.values(byService).reduce((a, b) => a + (b ?? 0), 0);
    if (ink === 'mono') return total > 0 ? [{ key: 'rest', usd: total }] : [];
    const out: { key: ServiceId | 'rest'; usd: number }[] = [];
    let rest = total;
    for (const s of HUED) {
        const v = byService[s] ?? 0;
        if (v > 0) out.push({ key: s, usd: v });
        rest -= v;
    }
    if (rest > 1e-9) out.push({ key: 'rest', usd: rest });
    return out;
}
