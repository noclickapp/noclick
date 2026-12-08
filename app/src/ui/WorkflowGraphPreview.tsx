// WorkflowGraphPreview — browser-card thumbnail that renders a workflow's real graph
// as a faithful uniform zoom-out of the live canvas: node tiles with the canvas's
// exact footprint (90×90 automation squares, 200×140 agents, resizable interface
// blocks and sticky notes at their persisted size), radial-gradient tile background,
// centered brand icons / harness logos / app-shell wireframes / tinted stickies, plus
// the canvas's white dashed bezier edges anchored to tile sides. Everything lives in
// one SVG with a fixed viewBox so it scales like an image — no observers, state, or
// interaction machinery. Its layout maths are @/lib/graphPreviewLayout's.

import { memo, useId, useMemo } from 'react';
import { Bot } from 'lucide-react';
import { useIsDark } from '@/ui/useIsDark';
import { OpenAIMark } from '@/ui/codingAgentMarks';
import { SerializedIcon } from '@/ui/SerializedIcon';
import { serializedImgSrc } from '@/lib/serializedIcon';
import type { SerializedNodeMeta } from '@/lib/nodeCatalogTypes';
import { resolveAgentModelKind } from '@/lib/harnessBrand';
import { stickyScheme } from '@/lib/stickyColors';
import { DEFAULT_EDGE_STYLE } from '@/lib/nodeSizes';
import {
    agentGlyphBox,
    agentWordmarkBox,
    agentWordmarkSrc,
    BAN_COLOR,
    BAN_OPACITY,
    DARK_GRAPH_COLORS,
    DISABLED_OPACITY,
    disabledBan,
    edgeStroke,
    interfaceSkeleton,
    layoutGraph,
    LIGHT_GRAPH_COLORS,
    mockLabel,
    PANEL_STROKE_WIDTH,
    PREVIEW_H,
    PREVIEW_W,
    stickyShape,
    TILE_STROKE_WIDTH,
    tileIconBox,
    tileRadius,
    tileStrokeOpacity,
    type GraphPreviewColors,
    type GraphPreviewFit,
    type PlacedNode,
} from '@/lib/graphPreviewLayout';
import {
    CANVAS_GRID_CSS_BG,
    CANVAS_GRID_CSS_BG_LIGHT,
} from '@/ui/canvasGrid';
import { cn } from '@/ui/utils';
import type { GraphPreview } from '@/lib/graphPreview';

/** A node type's icon as a node catalog serializes it. */
type SerializedIconEntry = Pick<SerializedNodeMeta, 'iconHtml' | 'iconColor' | 'label'>;

// The preview is a faithful zoom-out of the live canvas, so it must theme with
// it: a light mini-canvas in light mode (matching the now-light editor) and the
// original dark one in dark. SVG presentation attributes don't resolve CSS
// var(), so we resolve concrete per-theme colors and re-render on toggle. The
// grid draws as a CSS tile, and OpenAI's mark takes its colour as a class.
interface GraphPalette extends GraphPreviewColors {
    gridBg: string;
    codexClass: string;
}
const DARK_PALETTE: GraphPalette = {
    ...DARK_GRAPH_COLORS,
    gridBg: CANVAS_GRID_CSS_BG,
    codexClass: 'text-white',
};
const LIGHT_PALETTE: GraphPalette = {
    ...LIGHT_GRAPH_COLORS,
    gridBg: CANVAS_GRID_CSS_BG_LIGHT,
    codexClass: 'text-zinc-900',
};

// Keyed to the RENDERED `dark` class (not the stored preference — forced-dark
// routes render dark with a light preference stored). Re-renders on toggle.
function useGraphPalette(): GraphPalette {
    return useIsDark() ? DARK_PALETTE : LIGHT_PALETTE;
}

// Agent tiles show the same logo assets as both live canvases (AgentModelIcon's
// IMG_META: full wordmarks, clawd mark for Claude Code; OpenAI/Bot glyphs), but
// oversized relative to the canvas so they stay legible at thumbnail zoom. Aspect
// ratio is preserved by constraining with max-width/max-height and auto sizing.
function AgentTileLogo({ n, pal }: { n: PlacedNode; pal: GraphPalette }) {
    // '' → 'bot', matching workflowIconTypes' fallback so pill and tile agree.
    const kind = resolveAgentModelKind(n.agentModel ?? '');
    // Mocked tiles show a MOCK label in the lower band, so the logo shrinks and
    // lifts to make room — mirroring the non-agent TileContent path.
    if (kind === 'codex' || kind === 'bot') {
        const { x, y, size } = agentGlyphBox(n);
        const Glyph = kind === 'codex' ? OpenAIMark : Bot;
        return (
            <foreignObject x={x} y={y} width={size} height={size}>
                <div
                    style={{
                        width: size,
                        height: size,
                        display: 'flex',
                        lineHeight: 0,
                    }}
                >
                    <Glyph
                        className={
                            kind === 'codex'
                                ? pal.codexClass
                                : 'text-purple-400'
                        }
                        style={{ width: '100%', height: '100%' }}
                    />
                </div>
            </foreignObject>
        );
    }
    // Wordmark logos render as a NATIVE SVG <image> positioned in SVG user space,
    // NOT an <img> in a <foreignObject>. On iOS/WebKit, the light-mode recolor filter
    // on an <img> inside this viewBox-scaled foreignObject is promoted to a composited
    // layer whose offset is resolved in CSS coordinates — missing the SVG transform —
    // so the mark paints OUTSIDE the tile (the light-mode-only "wordmark escapes"
    // bug). <image> has no CSS box, so its geometry is immune. preserveAspectRatio
    // "meet" reproduces object-fit:contain + centering in SVG space. Light mode swaps
    // to a pre-baked recolored asset (its colors match the tailwind.css recolor
    // filters), so there's no runtime filter at all.
    const box = agentWordmarkBox(n);
    return (
        <image
            href={agentWordmarkSrc(kind, pal.isDark)}
            x={box.x}
            y={box.y}
            width={box.width}
            height={box.height}
            preserveAspectRatio="xMidYMid meet"
        />
    );
}

// Interface blocks read as an app-shell wireframe — sidebar, header bar, large main
// panel, two bottom panels — instead of pretending to render the real block.
// Proportional to the block's persisted size.
function InterfaceTileSkeleton({
    n,
    pal,
}: {
    n: PlacedNode;
    pal: GraphPalette;
}) {
    const { panels, radius } = interfaceSkeleton(n);
    return (
        <g>
            {panels.map((p, i) => (
                <rect
                    key={i}
                    x={p.x}
                    y={p.y}
                    width={p.width}
                    height={p.height}
                    rx={radius}
                    fill={pal.panelFill}
                    stroke={pal.panelStroke}
                    strokeWidth={PANEL_STROKE_WIDTH}
                />
            ))}
        </g>
    );
}

// Sticky notes render behind everything at their real size, tinted with the same
// palette the canvas sticky uses (bg + muted border by config.color index). An
// opaque surface-colored underlay sits beneath the translucent tint so the grid
// doesn't bleed through (at thumbnail scale the 14px grid reads as noise inside
// nodes; the composite still matches the canvas look, whose surface is uniform).
function StickyRect({
    n,
    scale,
    pal,
}: {
    n: PlacedNode;
    scale: number;
    pal: GraphPalette;
}) {
    const scheme = stickyScheme(n.stickyColor, pal.isDark);
    const { rx, strokeWidth } = stickyShape(n, scale);
    return (
        <g>
            <rect
                x={n.x}
                y={n.y}
                width={n.w}
                height={n.h}
                rx={rx}
                fill={pal.tileSurface}
            />
            <rect
                x={n.x}
                y={n.y}
                width={n.w}
                height={n.h}
                rx={rx}
                fill={scheme.bg}
                stroke={scheme.border}
                strokeWidth={strokeWidth}
            />
        </g>
    );
}

function TileContent({
    n,
    scale,
    pal,
    nodeIcons,
}: {
    n: PlacedNode;
    scale: number;
    pal: GraphPalette;
    nodeIcons: Readonly<Record<string, SerializedIconEntry>>;
}) {
    if (n.type === 'agent') return <AgentTileLogo n={n} pal={pal} />;
    if (n.type.startsWith('interface-'))
        return <InterfaceTileSkeleton n={n} pal={pal} />;
    const meta = nodeIcons[n.type];
    if (!meta?.iconHtml) return null;
    // Mocked nodes mirror the canvas (AutomationNode scales the icon 0.7 and
    // shows the MOCK label): icon shrinks and shifts up to make room.
    const { x, y, size: icon } = tileIconBox(n, scale);
    // Image-based brand marks render as a native SVG <image>: a <foreignObject> <img>
    // rasterizes at CSS resolution (blurry on iOS retina). A mark with a light/dark
    // pair draws the file for the preview's own theme. Inline-<svg> brand icons keep
    // the foreignObject path.
    const imgSrc = serializedImgSrc(meta.iconHtml, pal.isDark);
    if (imgSrc) {
        return (
            <image
                href={imgSrc}
                x={x}
                y={y}
                width={icon}
                height={icon}
                preserveAspectRatio="xMidYMid meet"
            />
        );
    }
    return (
        <foreignObject x={x} y={y} width={icon} height={icon}>
            {/* Block-level flex wrapper with explicit px size: SerializedIcon's
                inline-flex span would otherwise sit on a text baseline and get
                pushed below the foreignObject's default-clipped viewport. */}
            <div
                style={{
                    width: icon,
                    height: icon,
                    display: 'flex',
                    lineHeight: 0,
                }}
            >
                <SerializedIcon
                    html={meta.iconHtml}
                    iconColor={meta.iconColor}
                    className="w-full h-full"
                />
            </div>
        </foreignObject>
    );
}

// Mirrors the canvas disabled treatment (grayscale + dimmed content).
const DISABLED_STYLE = { filter: 'grayscale(1)', opacity: DISABLED_OPACITY } as const;

// The canvas's disabled badge: a lucide Ban (circle + diagonal slash, zinc-500
// @50%, iconSize × 1.15) centered over the icon — drawn natively in SVG.
function DisabledBanOverlay({ n, scale }: { n: PlacedNode; scale: number }) {
    const { cx, cy, r, slash: o, strokeWidth } = disabledBan(n, scale);
    return (
        <g
            stroke={BAN_COLOR}
            strokeOpacity={BAN_OPACITY}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
        >
            <circle cx={cx} cy={cy} r={r} />
            <line x1={cx - o} y1={cy - o} x2={cx + o} y2={cy + o} />
        </g>
    );
}

interface WorkflowGraphPreviewProps {
    graph: GraphPreview;
    /** Serialized node icon metadata, handed in by the host (its node catalog),
     * keeping this SVG renderer pure and registry-free. */
    nodeIcons: Readonly<Record<string, SerializedIconEntry>>;
    className?: string;
    /** Let a parent card's surface/gradient show through. The graph still
     * renders its faithful nodes and edges, but does not paint a mini-canvas
     * rectangle or a second grid behind them. */
    transparentCanvas?: boolean;
    /** Reclaim the overlay-safe top/bottom bands for large editorial frames.
     * Horizontal padding stays intact so wide workflows never clip. */
    fit?: GraphPreviewFit;
}

function WorkflowGraphPreviewComponent({
    graph,
    nodeIcons,
    className,
    transparentCanvas = false,
    fit = 'overlay-safe',
}: WorkflowGraphPreviewProps) {
    const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
    const pal = useGraphPalette();
    const { placed, paths, scale, offsetX, offsetY } = useMemo(
        () => layoutGraph(graph, fit),
        [fit, graph]
    );

    // Canvas paint order: stickies are annotations behind everything, then edges,
    // then node tiles. Zero-node workflows naturally render as a blank canvas
    // (surface + grid, empty svg).
    const stickies = placed.filter((n) => n.type === 'stickyNote');
    const tiles = placed.filter((n) => n.type !== 'stickyNote');

    // Zoom-compensated edge stroke: scaling the canvas's 3px linearly reads
    // gossamer on heavily zoomed-out graphs, so width/dash follow a sub-linear
    // power of the zoom with floors. Values are view units; the edge layer
    // renders inside the scaled group, hence the /scale at the use site.
    const { width: edgeWidthView, dash: edgeDashView } = edgeStroke(scale);
    const tileGradientId = `wgp-tile-${uid}`;

    return (
        <div
            className={cn('relative overflow-hidden', className)}
            data-graph-fit={fit}
            style={{
                backgroundColor: transparentCanvas
                    ? 'transparent'
                    : pal.surface,
                backgroundImage: transparentCanvas ? 'none' : pal.gridBg,
            }}
        >
            <svg
                className="absolute inset-0 w-full h-full"
                viewBox={`0 0 ${PREVIEW_W} ${PREVIEW_H}`}
                preserveAspectRatio="xMidYMid meet"
                aria-hidden="true"
            >
                <defs>
                    {/* AutomationNode's tile background: radial-gradient(circle at 30% 30%, …) */}
                    <radialGradient
                        id={tileGradientId}
                        cx="30%"
                        cy="30%"
                        r="90%"
                    >
                        <stop offset="0%" stopColor={pal.tileFrom} />
                        <stop offset="100%" stopColor={pal.tileTo} />
                    </radialGradient>
                </defs>
                {stickies.map((n) => (
                    <StickyRect key={n.id} n={n} scale={scale} pal={pal} />
                ))}
                {/* Edge paths are canvas-space (see layoutGraph); this group maps
                    them into the view like the node scaling does. */}
                <g
                    transform={`translate(${offsetX} ${offsetY}) scale(${scale})`}
                >
                    {paths.map((d, i) => (
                        <path
                            key={i}
                            d={d}
                            fill="none"
                            stroke={pal.edge}
                            strokeWidth={edgeWidthView / scale}
                            strokeDasharray={`${edgeDashView / scale} ${edgeDashView / scale}`}
                            opacity={DEFAULT_EDGE_STYLE.opacity}
                        />
                    ))}
                </g>
                {tiles.map((n) => {
                    const rx = tileRadius(n, scale);
                    const label = n.mocked ? mockLabel(n) : null;
                    return (
                        <g key={n.id}>
                            {/* Opaque underlay: the tile gradient is translucent (mirrors
                                AutomationNode) and would otherwise show the grid through it. */}
                            <rect
                                x={n.x}
                                y={n.y}
                                width={n.w}
                                height={n.h}
                                rx={rx}
                                fill={pal.tileSurface}
                            />
                            <rect
                                x={n.x}
                                y={n.y}
                                width={n.w}
                                height={n.h}
                                rx={rx}
                                fill={`url(#${tileGradientId})`}
                                stroke={pal.tileStroke}
                                strokeOpacity={tileStrokeOpacity(n)}
                                strokeWidth={TILE_STROKE_WIDTH}
                            />
                            <g style={n.disabled ? DISABLED_STYLE : undefined}>
                                <TileContent
                                    n={n}
                                    scale={scale}
                                    pal={pal}
                                    nodeIcons={nodeIcons}
                                />
                            </g>
                            {n.disabled && (
                                <DisabledBanOverlay n={n} scale={scale} />
                            )}
                            {/* MOCK label ratio mirrors AutomationNode: 18px on a 90px tile = 0.2 */}
                            {label && (
                                <text
                                    x={label.x}
                                    y={label.y}
                                    textAnchor="middle"
                                    // Height-proportional, but capped by width so
                                    // "MOCK" (~3.3em wide) never overflows narrow
                                    // tiles when the fit-scale is small. No floor —
                                    // a fixed minimum overflows once the tile
                                    // shrinks below it.
                                    fontSize={label.fontSize}
                                    fontWeight={700}
                                    letterSpacing="0.08em"
                                    fill={pal.mockText}
                                    style={
                                        n.disabled ? DISABLED_STYLE : undefined
                                    }
                                >
                                    MOCK
                                </text>
                            )}
                        </g>
                    );
                })}
            </svg>
        </div>
    );
}

export const WorkflowGraphPreview = memo(WorkflowGraphPreviewComponent);
