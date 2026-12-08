// The usage page's colours as data, for what can't read a stylesheet (the phone app). tokens.css (`.usage-page`,
// `.usage-ink`) is the source; palette.test.ts fails if this drifts from it. A hue is a colour; an ink is the theme's
// foreground at an alpha.
export type UsageTheme = 'light' | 'dark';

export interface UsagePalette {
    /** The five hues, `--svc-1` to `--svc-5`. */
    hues: readonly [string, string, string, string, string];
    /** Foreground alphas: the rest's ink, the one ink, its strong and faint steps, and the grid. */
    alpha: { 'svc-rest': number; ink: number; 'ink-strong': number; 'ink-faint': number; grid: number };
}

export const USAGE_PALETTE: Record<UsageTheme, UsagePalette> = {
    light: {
        hues: ['#2a78d6', '#eb6834', '#1baf7a', '#4a3aa7', '#e87ba4'],
        alpha: { 'svc-rest': 0.22, ink: 0.62, 'ink-strong': 0.9, 'ink-faint': 0.16, grid: 0.07 },
    },
    dark: {
        hues: ['#3987e5', '#d95926', '#199e70', '#9085e9', '#d55181'],
        alpha: { 'svc-rest': 0.22, ink: 0.58, 'ink-strong': 0.9, 'ink-faint': 0.14, grid: 0.08 },
    },
};

function withAlpha(hex: string, alpha: number): string {
    const h = hex.replace('#', '');
    const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h.slice(0, 6);
    const n = parseInt(full, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** What `serviceColor`/`seriesColor` return (`var(--svc-1)`, `var(--ink)`…) as a concrete colour in a theme, given that
 *  theme's foreground (`#rrggbb`). */
export function resolveUsageInk(ref: string, theme: UsageTheme, foreground: string): string {
    const name = /^var\(--([a-z0-9-]+)\)$/.exec(ref)?.[1];
    if (!name) throw new Error(`Not a usage ink: ${ref}`);
    const p = USAGE_PALETTE[theme];
    const hue = /^svc-([1-5])$/.exec(name);
    if (hue) return p.hues[Number(hue[1]) - 1];
    const alpha = p.alpha[name as keyof UsagePalette['alpha']];
    if (alpha === undefined) throw new Error(`Not a usage ink: ${ref}`);
    return withAlpha(foreground, alpha);
}
