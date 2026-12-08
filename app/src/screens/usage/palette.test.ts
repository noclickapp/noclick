// palette.ts and tokens.css hold the usage colours twice (a stylesheet can't be read by the phone app): they must agree.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HUED, seriesColor, serviceColor } from './inks';
import { USAGE_PALETTE, resolveUsageInk } from './palette';

const css = readFileSync(new URL('../../ui/tokens.css', import.meta.url), 'utf8');

/** The declarations of the `.usage-page,\n.usage-ink {` block (the dark one when `dark`). */
function block(dark: boolean): Record<string, string> {
    const head = dark ? '.dark .usage-page,\n.dark .usage-ink {' : '.usage-page,\n.usage-ink {';
    const at = css.indexOf(`\n${head}`);
    expect(at, head).toBeGreaterThan(-1);
    const body = css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
    return Object.fromEntries([...body.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

describe('usage palette', () => {
    for (const theme of ['light', 'dark'] as const) {
        it(`${theme} matches tokens.css`, () => {
            // Dark only restates what differs; the rest comes from light.
            const vars = { ...block(false), ...(theme === 'dark' ? block(true) : {}) };
            const p = USAGE_PALETTE[theme];
            p.hues.forEach((hue, i) => expect(vars[`svc-${i + 1}`]).toBe(hue));
            for (const [name, alpha] of Object.entries(p.alpha)) {
                expect(vars[name], name).toBe(`hsl(var(--foreground) / ${alpha})`);
            }
        });
    }

    it('resolves what the charts name', () => {
        expect(resolveUsageInk(serviceColor('ai', 'services'), 'dark', '#fafafa')).toBe('#3987e5');
        expect(resolveUsageInk(seriesColor(HUED.length), 'light', '#000000')).toBe('rgba(0, 0, 0, 0.22)');
        expect(resolveUsageInk(serviceColor('ai', 'mono'), 'dark', '#ffffff')).toBe('rgba(255, 255, 255, 0.58)');
    });
});
