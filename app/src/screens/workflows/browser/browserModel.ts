// The Automations page's model, apart from its store and its views: a workflow and a folder as the page lists them,
// read from what the platform API answers, the folder tree they file into, and the words a card or row says of them.
import { resolveAgentModelKind } from '@/lib/harnessBrand';
import { buildGraphPreview, type GraphPreview } from '@/lib/graphPreview';

export interface TreeNode {
    id: string;
    name: string;
    type: 'folder' | 'workflow';
    children?: TreeNode[];
    folder_id?: string | null;
    parent_folder_id?: string | null;
    path?: string;
    workflow_count?: number;
    is_owner?: boolean;
    depth?: number;
    description?: string;
    updated_at?: string;
    isLoading?: boolean;
    isExpanded?: boolean;
}

export interface WorkflowApp {
    id: string;
    name: string;
    description: string;
    created_at?: string;
    updated_at?: string;
    is_owner?: boolean;
    user_permission?: string | null;
    owner_name?: string | null;
    /** Computed client-side from workflow_data.nodes — free, since the list response already returns the graph blob. */
    node_count?: number;
    /** Unique node type strings (e.g. "automation-slack") from the graph blob — used to show integration logos in the list. */
    node_types?: string[];
    /** Slim graph projection for card thumbnails (WorkflowGraphPreview). Absent when the list entry carries no graph blob (e.g. shared-with-me resources). */
    graph_preview?: GraphPreview;
}

export type FolderInfoLocal = {
    id: string;
    name: string;
    description: string;
    workflow_count: number;
    parent_folder_id?: string | null;
    path?: string;
    is_owner?: boolean;
    owner_name?: string | null;
    updated_at?: string;
};

// Shared-with-me resources are USER-scoped (the same across every org), so they
// live OUTSIDE any scope slice and are never written into one.
export interface SharedResources {
    workflows: WorkflowApp[];
    folders: FolderInfoLocal[];
    loaded: boolean;
}

/** A workflow in the trash, as GET /v1/workflows/trash lists it. */
export interface TrashedWorkflow {
    id: string;
    name: string;
    description: string | null;
    deleted_at: string;
    purge_after: string;
}

// The API's JSON, read field by field as each mapper below names them.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;

// Dedup by id, keeping first occurrence. share:list_shared_with_me can return the
// same resource under multiple share rows (direct share + shared-folder
// descendant), so shared lists can carry duplicate ids; duplicate React keys
// corrupt reconciliation. Applied once, inside the selectors, so no consumer can
// reintroduce duplicates.
export function dedupById<T extends { id: string }>(items: T[]): T[] {
    const seen = new Set<string>();
    const out: T[] = [];
    for (const it of items) {
        if (seen.has(it.id)) continue;
        seen.add(it.id);
        out.push(it);
    }
    return out;
}

/** What a failed call says, for the page's alerts. */
export const failureOf = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/** The name of whoever owns a listed resource, where the API names one. */
export const ownerName = (raw: Json): string | null => (raw.owner && typeof raw.owner === 'object' ? raw.owner.name ?? null : null);
/** The page's permission for the API's `access`: owner, edit or view. */
export const permissionOf = (access: string | undefined) =>
    access === 'owner' ? 'owner' : access === 'editor' ? 'edit' : access === 'viewer' ? 'view' : null;

// `prev` (same id from the previous listing) lets an SWR refetch reuse the prior
// graph_preview/node_types BY IDENTITY when updated_at is unchanged, so unchanged
// cards keep their memoized layout instead of re-rendering after every refetch.
// Top-level fields are always taken fresh (permissions/shares can change without
// bumping updated_at). The preview is plain data: a store that proxies it keeps it out (valtio's ref()).
/** A workflow as GET /v1/workflows lists it (with `include=preview`, its `preview`). */
export const mapWorkflowApp = (wf: Json, prev?: WorkflowApp): WorkflowApp => {
    const reuse = prev && prev.updated_at === wf.updated_at && prev.graph_preview ? prev : undefined;
    const gp = reuse?.graph_preview ?? buildGraphPreview(wf.preview);
    return {
        id: wf.id,
        name: wf.name,
        description: wf.description || '',
        created_at: wf.created_at,
        updated_at: wf.updated_at,
        is_owner: wf.access === 'owner',
        user_permission: permissionOf(wf.access),
        owner_name: ownerName(wf),
        node_count: Array.isArray(wf.preview?.nodes) ? wf.preview.nodes.length : undefined,
        node_types: reuse ? reuse.node_types : gp ? Array.from(new Set(gp.nodes.map((n) => n.type))) : undefined,
        graph_preview: gp,
    };
};

/** The types an icon row shows: branded integrations, agents (incl. the
 *  harness-expanded `agent:<kind>` synthetic keys). One predicate for the card
 *  pill guard/filter and the list rows so they can't drift. */
export const isWorkflowIconType = (t: string): boolean =>
    t.includes('-') || t === 'agent' || t.startsWith('agent:');

// Icon-row types with 'agent' expanded per harness (`agent:<kind>` — synthetic keys
// the dashboard loader serializes into the icon registry) so icon stacks show the
// actual harness mark. API-model agents (kind 'bot') keep the generic agent icon;
// the '' fallback resolves to 'bot' exactly like any non-CLI default model would.
// Shared by the card pill, list rows, and command palette.
export function workflowIconTypes(w: Pick<WorkflowApp, 'node_types' | 'graph_preview'>): string[] {
    const types = w.node_types ?? [];
    if (!types.includes('agent') || !w.graph_preview) return types;
    const kinds = new Set(
        w.graph_preview.nodes
            .filter((n) => n.type === 'agent')
            .map((n) => resolveAgentModelKind(n.agentModel ?? '')),
    );
    // kinds can be empty when every agent node was dropped from the projection
    // (e.g. malformed position) — keep the generic icon rather than losing it.
    const agentTypes = kinds.size
        ? [...kinds].map((k) => (k === 'bot' ? 'agent' : `agent:${k}`))
        : ['agent'];
    return types.flatMap((t) => (t === 'agent' ? agentTypes : [t]));
}

// shared_at maps to updated_at so list view sorts these by when they were shared.
/** A workflow GET /v1/workflows?shared_with_me=true lists. */
export const mapSharedWorkflowResource = (r: Json): WorkflowApp => ({
    id: r.id,
    name: r.name,
    description: r.description || '',
    updated_at: r.shared_at ?? undefined,
    is_owner: false,
    user_permission: permissionOf(r.access),
    owner_name: ownerName(r),
});

/** A folder GET /v1/workflows/folders?shared_with_me=true lists. */
export const mapSharedFolderResource = (r: Json): FolderInfoLocal => ({
    id: r.id,
    name: r.name,
    description: r.description || '',
    workflow_count: 0,
    parent_folder_id: null,
    is_owner: false,
    owner_name: ownerName(r),
    updated_at: r.shared_at ?? undefined,
});

/** GET /v1/workflows/folders as the page's folder tree (shallowest first in, so a parent is placed before its
 *  folders). A folder whose parent isn't listed shows at the top. `path` is the ids from the top, as `/a/b/`. */
export function folderTreeOf(folders: Json[]): TreeNode[] {
    const byId = new Map<string, TreeNode>();
    const roots: TreeNode[] = [];
    for (const f of [...folders].sort((a, b) => (a.depth ?? 0) - (b.depth ?? 0))) {
        const parent = f.parent_id ? byId.get(f.parent_id) : undefined;
        const node: TreeNode = {
            id: f.id,
            name: f.name,
            type: 'folder',
            folder_id: f.id,
            parent_folder_id: f.parent_id ?? null,
            path: `${parent?.path ?? '/'}${f.id}/`,
            workflow_count: f.workflow_count ?? 0,
            is_owner: (f.access ?? 'owner') === 'owner',
            depth: f.depth,
            description: f.description ?? '',
            updated_at: f.updated_at ?? undefined,
            children: [],
        };
        byId.set(f.id, node);
        (parent ? parent.children! : roots).push(node);
    }
    return roots;
}

// Folder-tree manipulation (folders only — no workflow leaves live in the tree).
/** The tree with one folder replaced by what `updater` makes of it. */
export function mapFolders(nodes: TreeNode[], folderId: string, updater: (n: TreeNode) => TreeNode): TreeNode[] {
    return nodes.map((n) => {
        if (n.id === folderId) return updater(n);
        if (n.children?.length) return { ...n, children: mapFolders(n.children, folderId, updater) };
        return n;
    });
}

/** The tree without one folder (and what's in it). */
export function removeFolderNode(nodes: TreeNode[], folderId: string): TreeNode[] {
    return nodes
        .filter((n) => n.id !== folderId)
        .map((n) => (n.children?.length ? { ...n, children: removeFolderNode(n.children, folderId) } : n));
}

export function findFolderInTree(nodes: TreeNode[], folderId: string): TreeNode | null {
    for (const n of nodes) {
        if (n.id === folderId && n.type === 'folder') return n;
        if (n.children) {
            const found = findFolderInTree(n.children, folderId);
            if (found) return found;
        }
    }
    return null;
}

/** The folders from the top down to `folderId`, itself included; empty when it isn't in the tree. */
export function buildFolderPath(nodes: TreeNode[], folderId: string): { id: string; name: string }[] {
    const path: { id: string; name: string }[] = [];
    const find = (list: TreeNode[], ancestors: { id: string; name: string }[]): boolean => {
        for (const n of list) {
            if (n.type !== 'folder') continue;
            const current = [...ancestors, { id: n.id, name: n.name }];
            if (n.id === folderId) {
                path.push(...current);
                return true;
            }
            if (n.children && find(n.children, current)) return true;
        }
        return false;
    };
    find(nodes, []);
    return path;
}

/** A workflow as a leaf of the tree, filed in `folderId` (null: the top). */
export const wfLeaf = (wf: WorkflowApp, folderId: string | null): TreeNode => ({
    id: wf.id,
    name: wf.name,
    type: 'workflow',
    description: wf.description,
    folder_id: folderId,
});

// Leading text for the workflow pill — owner name when shared, otherwise
// the node count. Owner is load-bearing context so it takes priority on
// shared cards; node count lands in the time pill's tooltip in that case.
export function formatWorkflowLeadingPill(w: WorkflowApp): string {
    if (w.is_owner === false && w.owner_name) return w.owner_name;
    if (typeof w.node_count !== 'number') return 'Automation';
    return `${w.node_count} ${w.node_count === 1 ? 'node' : 'nodes'}`;
}

/** A card's or row's facts, a line each: its node count, when it was edited and made, and its owner when shared. */
export function formatWorkflowMetaTooltip(w: WorkflowApp): string {
    const lines: string[] = [];
    if (typeof w.node_count === 'number') {
        lines.push(`${w.node_count} ${w.node_count === 1 ? 'node' : 'nodes'}`);
    }
    if (w.updated_at)
        lines.push(`Edited ${new Date(w.updated_at).toLocaleString()}`);
    if (w.created_at)
        lines.push(`Created ${new Date(w.created_at).toLocaleString()}`);
    if (w.is_owner === false && w.owner_name)
        lines.push(`Owner: ${w.owner_name}`);
    return lines.join('\n');
}

const DAY_MS = 86_400_000;

/** Whole days until it's deleted for good, as the app has always counted them: from when it was deleted. */
export function daysRemaining(workflow: TrashedWorkflow, now = Date.now()): number {
    const total = Math.round((Date.parse(workflow.purge_after) - Date.parse(workflow.deleted_at)) / DAY_MS);
    return Math.max(0, total - Math.floor((now - Date.parse(workflow.deleted_at)) / DAY_MS));
}

/** The list's order: the newest edit first (none last), then by name. */
export function newestFirst(a: { name: string; updated_at?: string }, b: { name: string; updated_at?: string }): number {
    const ta = a.updated_at ? Date.parse(a.updated_at) : 0;
    const tb = b.updated_at ? Date.parse(b.updated_at) : 0;
    if (tb !== ta) return tb - ta;
    return a.name.localeCompare(b.name);
}
