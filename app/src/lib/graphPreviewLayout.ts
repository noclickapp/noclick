// The layout maths of a workflow's graph drawn as a picture (ui/WorkflowGraphPreview.tsx): where each tile, logo,
// wireframe panel and connection goes in a fixed drawing space, and the colours each theme draws them in. Apart from
// any drawing, so a renderer of another platform draws the same picture.
import type { GraphPreview, GraphPreviewNode } from '@/lib/graphPreview';
import { IMG_META, type AgentModelKind } from '@/lib/harnessBrand';
import { DEFAULT_EDGE_STYLE, DEFAULT_NODE_HEIGHT, DEFAULT_NODE_WIDTH, NODE_HEIGHT_MAP, NODE_WIDTH_MAP } from '@/lib/nodeSizes';
import { BACKWARD_EDGE_X_THRESHOLD, getBackwardEdgePath } from '@/lib/edgePaths';
import { CANVAS_GRID_HEX_DARK, CANVAS_GRID_HEX_LIGHT } from '@/ui/canvasGrid';

/** The colours a preview draws in, per theme, as concrete values (an SVG attribute can't read a CSS variable). */
export interface GraphPreviewColors {
    isDark: boolean;
    surface: string; // the mini-canvas behind the graph
    tileSurface: string; // a tile's opaque underlay
    grid: string; // the canvas grid's marks
    tileFrom: string; // a tile's radial gradient, from its centre (at 30% 30%)
    tileTo: string; // to its edge
    tileStroke: string;
    edge: string;
    mockText: string;
    panelFill: string; // an interface block's wireframe panels
    panelStroke: string;
    codex: string; // OpenAI's mark on an agent tile
    bot: string; // the bot glyph on an agent tile
}

/** The original dark mini-canvas. */
export const DARK_GRAPH_COLORS: GraphPreviewColors = {
    isDark: true,
    surface: '#09090b',
    tileSurface: '#09090b',
    grid: CANVAS_GRID_HEX_DARK,
    tileFrom: 'rgba(63, 63, 70, 0.4)',
    tileTo: 'rgba(9, 9, 11, 0.95)',
    tileStroke: '#3f3f46',
    edge: '#fafafa',
    mockText: '#f4f4f5',
    panelFill: 'rgba(255, 255, 255, 0.08)',
    panelStroke: 'rgba(255, 255, 255, 0.14)',
    codex: '#ffffff',
    bot: '#c084fc',
};

/** The light mini-canvas, matching the light editor. */
export const LIGHT_GRAPH_COLORS: GraphPreviewColors = {
    isDark: false,
    surface: '#f1f1f4', // ≈ --canvas-bg light, so white tiles read as raised
    tileSurface: '#ffffff',
    grid: CANVAS_GRID_HEX_LIGHT,
    tileFrom: 'rgba(255, 255, 255, 0.96)',
    tileTo: 'rgba(244, 244, 245, 0.98)',
    tileStroke: '#d4d4d8',
    edge: '#9a9aa5', // ≈ --canvas-edge in light (soft zinc gray)
    mockText: '#18181b',
    panelFill: 'rgba(0, 0, 0, 0.05)',
    panelStroke: 'rgba(0, 0, 0, 0.1)',
    codex: '#18181b',
    bot: '#c084fc',
};

/** The nominal drawing space, scaled uniformly to any frame ("xMidYMid meet"). */
export const PREVIEW_W = 320;
export const PREVIEW_H = 180;
/** Padding that clears a card's overlay pill rows (logos and actions on top, facts below). */
export const PAD_X = 22;
export const PAD_TOP = 44;
export const PAD_BOTTOM = 40;
/** The vertical padding of a frame with no overlays (`full-frame`). */
export const FULL_FRAME_PAD_TOP = 12;
export const FULL_FRAME_PAD_BOTTOM = 12;

/** `overlay-safe` keeps clear of a card's pill rows; `full-frame` reclaims them, keeping the horizontal padding. */
export type GraphPreviewFit = 'overlay-safe' | 'full-frame';

/** Each kind of step's footprint on the canvas, where it saved none (interface blocks and sticky notes save theirs). */
export const FOOTPRINTS: Record<string, { w: number; h: number }> = {
    agent: { w: NODE_WIDTH_MAP['agent'], h: NODE_HEIGHT_MAP['agent'] },
    interface: { w: 320, h: 240 },
    sticky: { w: 200, h: 200 },
    tile: { w: DEFAULT_NODE_WIDTH, h: DEFAULT_NODE_HEIGHT },
};
/** A tile's corner radius and icon size on the canvas (rounded-2xl, a 48px icon). */
export const TILE_RADIUS = 16;
export const ICON_SIZE = 48;
/** A tile's border width and its opacity (dimmer when disabled), in view units. */
export const TILE_STROKE_WIDTH = 0.75;
export const tileStrokeOpacity = (n: PlacedNode): number => (n.disabled ? 0.4 : 0.7);

/** The most a small flow is zoomed, so it reads as a zoomed-out canvas rather than blown-up tiles. */
export const MAX_SCALE = 0.4;

/** The most tiles drawn; past this a thumbnail is unreadable anyway (a card still counts every step). */
export const MAX_TILES = 80;

/** A step with its footprint resolved, placed in the drawing space (x/y/w/h in view units). */
export type PlacedNode = GraphPreviewNode & { w: number; h: number };

/** A graph laid out: its placed steps, its connections' paths in canvas space, and the transform that maps canvas
 *  space into the view (`translate(offsetX offsetY) scale(scale)`). */
export interface GraphLayout {
    placed: PlacedNode[];
    paths: string[];
    scale: number;
    offsetX: number;
    offsetY: number;
}

/** A step's footprint: its saved size where it has a positive one, else its kind's. */
export function nodeFootprint(type: string, width?: number, height?: number): { w: number; h: number } {
    const fallback =
        type === 'agent'
            ? FOOTPRINTS.agent
            : type.startsWith('interface-')
              ? FOOTPRINTS.interface
              : type === 'stickyNote'
                ? FOOTPRINTS.sticky
                : FOOTPRINTS.tile;
    // `|| fallback` (not ??): a saved size of 0 or less would draw an invisible tile and a degenerate bounding box.
    return {
        w: (width && width > 0 && width) || fallback.w,
        h: (height && height > 0 && height) || fallback.h,
    };
}

/** Fits a graph into the drawing space, centred inside the padding for `fit`. */
export function layoutGraph(graph: GraphPreview, fit: GraphPreviewFit): GraphLayout {
    const flowNodes = graph.nodes.slice(0, MAX_TILES);
    if (flowNodes.length === 0) return { placed: [], paths: [], scale: 1, offsetX: 0, offsetY: 0 };

    const rects = flowNodes.map((n) => {
        const { w, h } = nodeFootprint(n.type, n.width, n.height);
        return { ...n, w, h };
    });

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const r of rects) {
        if (r.x < minX) minX = r.x;
        if (r.x + r.w > maxX) maxX = r.x + r.w;
        if (r.y < minY) minY = r.y;
        if (r.y + r.h > maxY) maxY = r.y + r.h;
    }
    const bw = maxX - minX;
    const bh = maxY - minY;

    // A full frame reclaims only the vertical bands: a wide, shallow flow is width-bound and mustn't be cropped.
    const padTop = fit === 'full-frame' ? FULL_FRAME_PAD_TOP : PAD_TOP;
    const padBottom = fit === 'full-frame' ? FULL_FRAME_PAD_BOTTOM : PAD_BOTTOM;
    const scale = Math.min((PREVIEW_W - 2 * PAD_X) / bw, (PREVIEW_H - padTop - padBottom) / bh, MAX_SCALE);

    const offsetX = PAD_X + (PREVIEW_W - 2 * PAD_X - bw * scale) / 2 - minX * scale;
    const offsetY = padTop + (PREVIEW_H - padTop - padBottom - bh * scale) / 2 - minY * scale;

    const placed: PlacedNode[] = rects.map((r) => ({
        ...r,
        x: r.x * scale + offsetX,
        y: r.y * scale + offsetY,
        w: r.w * scale,
        h: r.h * scale,
    }));

    // Paths are in canvas space, drawn inside the layout's transform: the backward loop's constants are canvas pixels,
    // so it keeps the live canvas's shape.
    const rawById = new Map(rects.map((r) => [r.id, r]));
    const paths: string[] = [];
    for (const e of graph.edges) {
        const s = rawById.get(e.source);
        const t = rawById.get(e.target);
        if (!s || !t) continue;
        if (e.targetHandle === 'bottom') {
            // Tools-provider wiring: the provider's top up into the agent's underside, always a bezier.
            const sx = s.x + s.w / 2;
            const sy = s.y;
            const tx = t.x + t.w / 2;
            const ty = t.y + t.h;
            const v = Math.max(controlOffset(sy - ty), 10);
            paths.push(`M ${sx} ${sy} C ${sx} ${sy - v}, ${tx} ${ty + v}, ${tx} ${ty}`);
        } else {
            // Dataflow: the source's right side to the target's left.
            const sx = s.x + s.w;
            const sy = s.y + s.h / 2;
            const tx = t.x;
            const ty = t.y + t.h / 2;
            if (tx < sx - BACKWARD_EDGE_X_THRESHOLD) {
                // A loop back to an earlier step runs under the steps, as on the canvas.
                paths.push(getBackwardEdgePath(sx, sy, tx, ty));
            } else {
                const c = Math.max(controlOffset(tx - sx), 16);
                paths.push(`M ${sx} ${sy} C ${sx + c} ${sy}, ${tx - c} ${ty}, ${tx} ${ty}`);
            }
        }
    }

    return { placed, paths, scale, offsetX, offsetY };
}

/** A bezier's control offset in canvas units, as React Flow's (curvature 0.25): half the distance forward, a
 *  sqrt-scaled bulge for a slightly backward connection. */
export function controlOffset(delta: number): number {
    if (delta >= 0) return delta * 0.5;
    return 6.25 * Math.sqrt(-delta);
}

/** A tile's corner radius in the view. */
export const tileRadius = (n: PlacedNode, scale: number): number => Math.min(TILE_RADIUS * scale, n.w / 4);

/** A sticky note's corner radius and border width in the view. */
export function stickyShape(n: PlacedNode, scale: number): { rx: number; strokeWidth: number } {
    return { rx: Math.min(6 * scale, n.w / 4), strokeWidth: Math.max(2 * scale, 0.5) };
}

/** The square an agent tile's glyph (OpenAI's mark, the bot) fills: smaller and higher on a mocked tile. */
export function agentGlyphBox(n: PlacedNode): { x: number; y: number; size: number } {
    const size = Math.min(n.h * 0.55, n.w * 0.5) * (n.mocked ? 0.7 : 1);
    const cy = n.y + n.h * (n.mocked ? 0.4 : 0.5);
    return { x: n.x + n.w / 2 - size / 2, y: cy - size / 2, size };
}

/** The box an agent tile's wordmark is fitted into (contained, centred): a mocked tile's sits higher, clear of MOCK. */
export function agentWordmarkBox(n: PlacedNode): { x: number; y: number; width: number; height: number } {
    const bandH = n.mocked ? n.h * 0.72 : n.h;
    const width = n.w * 0.78;
    const height = bandH * 0.52;
    return { x: n.x + (n.w - width) / 2, y: n.y + (bandH - height) / 2, width, height };
}

// Light-theme wordmarks recoloured ahead of time, so nothing filters an image at runtime.
const LIGHT_WORDMARK_SRC: Partial<Record<AgentModelKind, string>> = {
    openclaw: '/icons/openclaw-light.svg',
    opencode: '/icons/opencode-wordmark-light.svg',
};

/** The file an agent tile's wordmark draws in a theme. */
export function agentWordmarkSrc(kind: Exclude<AgentModelKind, 'codex' | 'bot'>, isDark: boolean): string {
    return (!isDark && LIGHT_WORDMARK_SRC[kind]) || IMG_META[kind].src;
}

/** An interface block's app-shell wireframe: sidebar, header bar, main panel and two bottom panels, in that order. */
export function interfaceSkeleton(n: PlacedNode): {
    panels: { x: number; y: number; width: number; height: number }[];
    radius: number;
} {
    const pad = Math.min(n.w, n.h) * 0.07;
    const gap = Math.min(n.w, n.h) * 0.045;
    const x0 = n.x + pad;
    const y0 = n.y + pad;
    const innerW = n.w - pad * 2;
    const innerH = n.h - pad * 2;
    const sideW = innerW * 0.24;
    const rightX = x0 + sideW + gap;
    const rightW = innerW - sideW - gap;
    const headerH = innerH * 0.13;
    const bottomH = innerH * 0.18;
    const mainY = y0 + headerH + gap;
    const mainH = innerH - headerH - bottomH - gap * 2;
    const bottomY = y0 + innerH - bottomH;
    const halfW = (rightW - gap) / 2;
    return {
        panels: [
            { x: x0, y: y0, width: sideW, height: innerH },
            { x: rightX, y: y0, width: rightW, height: headerH },
            { x: rightX, y: mainY, width: rightW, height: mainH },
            { x: rightX, y: bottomY, width: halfW, height: bottomH },
            { x: rightX + halfW + gap, y: bottomY, width: halfW, height: bottomH },
        ],
        radius: Math.min(n.w, n.h) * 0.035,
    };
}
/** A wireframe panel's border width, in view units. */
export const PANEL_STROKE_WIDTH = 0.6;

/** The square a step's icon fills: smaller and higher on a mocked tile, clear of MOCK. */
export function tileIconBox(n: PlacedNode, scale: number): { x: number; y: number; size: number } {
    const size = Math.min(ICON_SIZE * scale, n.h * 0.6) * (n.mocked ? 0.7 : 1);
    const cy = n.y + n.h * (n.mocked ? 0.4 : 0.5);
    return { x: n.x + n.w / 2 - size / 2, y: cy - size / 2, size };
}

/** How dim a disabled step's content draws (beside a grayscale filter where one exists). */
export const DISABLED_OPACITY = 0.35;
/** The disabled badge's colour and opacity: zinc-500 at half. */
export const BAN_COLOR = '#71717a';
export const BAN_OPACITY = 0.5;

/** The disabled badge over a step's icon: a circle and its 45° slash (`slash` is the offset of the slash's ends
 *  from the centre on each axis). */
export function disabledBan(n: PlacedNode, scale: number): { cx: number; cy: number; r: number; slash: number; strokeWidth: number } {
    const r = (Math.min(ICON_SIZE * scale, n.h * 0.6) * 1.15) / 2;
    return { cx: n.x + n.w / 2, cy: n.y + n.h / 2, r, slash: r * Math.SQRT1_2, strokeWidth: Math.max(r * 0.2, 0.6) };
}

/** Where a mocked tile's MOCK label goes (centred on x, its baseline at y), sized to the tile and never wider. */
export function mockLabel(n: PlacedNode): { x: number; y: number; fontSize: number } {
    return { x: n.x + n.w / 2, y: n.y + n.h * 0.78, fontSize: Math.min(n.h * 0.2, n.w * 0.26) };
}

/** A connection's stroke width and dash in view units: a sub-linear power of the zoom, with floors, so heavily
 *  zoomed-out graphs don't read gossamer. Divide by `scale` to draw inside the layout's transform. */
export function edgeStroke(scale: number): { width: number; dash: number } {
    return {
        width: Math.max(DEFAULT_EDGE_STYLE.strokeWidth * Math.pow(scale, 0.8), 1),
        dash: Math.max(5 * Math.pow(scale, 0.8), 1.6),
    };
}
