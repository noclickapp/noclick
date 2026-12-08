// Scope-keyed store for the workflow browser (folders + workflows + shared-with-me).
//
// WHY THIS EXISTS: the previous hand-rolled cache mirrored scoped data into React
// state and threaded scope with a string path, which required a growing pile of
// manual guards (re-seed, epoch tokens, volatile resets, by-hand dedup, dual
// tree/flat-map writes). Those guards were duct tape over a fragile model, and
// bugs kept recurring: previous org's cards on switch, duplicate cards, and the
// same items cached under multiple orgs at once.
//
// THE INVARIANT THAT MAKES THOSE IMPOSSIBLE: every fetch and mutation takes an
// explicit `scopeId`, captured as a closure constant at issue time, and writes
// ONLY into `store.scopes[scopeId]`. Reads are pure selectors over
// `scopes[currentScopeId]`. A response issued for org A can therefore only ever
// touch A's slice — there is no code path that puts A's data into B's slice, so
// cross-scope contamination and stale-on-switch are unrepresentable, not guarded.
//
// Scope slices live in this module singleton, so switching orgs within a session is
// instant. A host can keep them in this browser between visits (`keepBrowser`,
// `restoreBrowser`): one copy per account (@/lib/kept), holding each scope's slice
// under its scope, so the page opens on what it listed last and refetches it. The
// old per-path IndexedDB cache, keyed by neither, was a contamination vector (see the
// sweep at the bottom).

import { proxy, ref, snapshot } from 'valtio';
import { type NoClick, Workflow } from 'noclick';
import { valtioCache } from '@/lib/indexeddb';
import { keepFor, readKept } from '@/lib/kept';
import {
    buildFolderPath,
    dedupById,
    folderTreeOf,
    findFolderInTree,
    mapFolders,
    mapSharedFolderResource,
    mapSharedWorkflowResource,
    mapWorkflowApp,
    removeFolderNode,
    wfLeaf,
    type FolderInfoLocal,
    type SharedResources,
    type TrashedWorkflow,
    type TreeNode,
    type WorkflowApp,
} from './browserModel';

// ─── Store shape ────────────────────────────────────────────────────────────────

// A per-scope slice. The hierarchy holds FOLDERS ONLY (nested folder tree from
// get_tree); workflow leaves are NOT stored here — they're grafted on at read
// time from `workflows`, so there is no dual representation to keep in sync.
export interface ScopeSlice {
    folders: TreeNode[];                        // folder-only nested tree
    foldersLoaded: boolean;                     // get_tree has resolved at least once (drives loadingTree)
    workflows: Record<string, WorkflowApp[]>;   // key '' = root; presence = that folder loaded
    workflowsLoading: Record<string, boolean>;  // per-folder-key in-flight flag
    tier: string;                               // per-scope (the root listing's `plan`)
    hiddenSharedCount: number;                  // per-scope (from workflow:list)
}

interface BrowserStore {
    currentScopeId: string;
    scopes: Record<string, ScopeSlice>;
    shared: SharedResources;
}

function emptySlice(): ScopeSlice {
    return {
        folders: [],
        foldersLoaded: false,
        workflows: {},
        workflowsLoading: {},
        tier: 'free',
        hiddenSharedCount: 0,
    };
}

export const browserStore = proxy<BrowserStore>({
    currentScopeId: 'personal',
    scopes: {},
    shared: { workflows: [], folders: [], loaded: false },
});

// ─── /v1 ────────────────────────────────────────────────────────────────────────
//
// Every read and write goes to the platform API through the dashboard's client, which the host hands in once a tab
// (`setWorkflowBrowserClient`). A fetch issued before then waits for it: a host sets it in an effect, which React runs
// after its children's.

// The API's JSON, read field by field as each mapper below names them.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;

let browserClient: NoClick | null = null;
let clientArrived: (client: NoClick) => void = () => {};
let clientReady = new Promise<NoClick>((resolve) => (clientArrived = resolve));

/** The client the Automations page reads and writes /v1 with: the dashboard's session, as the account it views. */
export function setWorkflowBrowserClient(client: NoClick | null) {
    browserClient = client;
    if (client) clientArrived(client);
    else clientReady = new Promise<NoClick>((resolve) => (clientArrived = resolve));
}

/** Call `fn` with the page's client: at once when the host set it, else once it does. */
const withClient = <T>(fn: (client: NoClick) => Promise<T>): Promise<T> => (browserClient ? fn(browserClient) : clientReady.then(fn));

/** Call `fn` on one of this page's workflows, by id, on its client. */
const onWorkflow = <T>(workflowId: string, fn: (workflow: Workflow) => Promise<T>): Promise<T> =>
    withClient((client) => fn(Workflow.fromId(workflowId, { client })));

// The org id this scope requests data for, sent on every list/tree request so the backend serves this exact scope's
// data; undefined = the account's own workspace.
const orgIdForScope = (scopeId: string) => (scopeId === 'personal' ? undefined : scopeId.replace(/^org_/, ''));

// A card's preview stays out of valtio's proxies (ref()): it's an immutable projection, so deep-proxying its node and
// edge objects would be pure overhead. A preview reused from the last listing keeps its identity.
const previewKeptOut = (w: WorkflowApp): WorkflowApp => {
    if (w.graph_preview) ref(w.graph_preview);
    return w;
};

// ─── Scope lifecycle ────────────────────────────────────────────────────────────

export function ensureScope(scopeId: string): ScopeSlice {
    if (!browserStore.scopes[scopeId]) {
        browserStore.scopes[scopeId] = emptySlice();
    }
    return browserStore.scopes[scopeId];
}

export function setCurrentScope(scopeId: string) {
    browserStore.currentScopeId = scopeId;
    ensureScope(scopeId);
}

// Test-only: wipe the module singleton so each test starts clean.
export function __resetBrowserStoreForTests() {
    browserStore.currentScopeId = 'personal';
    browserStore.scopes = {};
    browserStore.shared = { workflows: [], folders: [], loaded: false };
    for (const k of Object.keys(fetchSeq)) delete fetchSeq[k];
}

// Opaque rollback token for an optimistic mutation. Captures only the DATA that a
// mutation can touch (folder tree, per-folder workflow lists, shared lists) —
// NOT the transient loading flags or per-scope tier/count — so a rollback reverts
// the failed change without clobbering an in-flight fetch's loading state or tier.
export interface BrowserSnapshot {
    scopeId: string;
    folders: TreeNode[];
    workflows: Record<string, WorkflowApp[]>;
    shared: Pick<SharedResources, 'workflows' | 'folders'>;
}
// Deep clone through the valtio proxy into plain, mutable data (structuredClone
// rejects proxies; the data is all JSON-safe scalars/arrays/objects).
const deepClone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export function snapshotScope(scopeId = browserStore.currentScopeId): BrowserSnapshot {
    const s = ensureScope(scopeId);
    return {
        scopeId,
        folders: deepClone(s.folders),
        workflows: deepClone(s.workflows),
        shared: { workflows: deepClone(browserStore.shared.workflows), folders: deepClone(browserStore.shared.folders) },
    };
}
export function restoreSnapshot(snap: BrowserSnapshot) {
    const s = ensureScope(snap.scopeId);
    s.folders = snap.folders;
    s.workflows = snap.workflows;
    browserStore.shared.workflows = snap.shared.workflows;
    browserStore.shared.folders = snap.shared.folders;
}

// ─── Selectors (pure reads over the current scope) ──────────────────────────────

// Graft workflow leaves onto the folder-only hierarchy for the sidebar. Leaves
// come from a folder's loaded workflow list; the count badge keeps the server
// `workflow_count` (matching the grid card, refreshed by refreshTree) rather than
// the leaf count — deriving from leaves would collapse an unloaded folder's badge
// when an optimistic move materializes a partial list, and would diverge from the
// grid (server count includes e.g. trashed rows the list omits).
function graft(folders: TreeNode[], workflows: Record<string, WorkflowApp[]>): TreeNode[] {
    return folders.map((f) => {
        const subfolders = graft(f.children?.filter((c) => c.type === 'folder') ?? [], workflows);
        const leaves = (f.id in workflows ? workflows[f.id] : []).map((w) => wfLeaf(w, f.id));
        return { ...f, children: [...subfolders, ...leaves], workflow_count: f.workflow_count };
    });
}

export function selectTree(slice: ScopeSlice): TreeNode[] {
    const folderNodes = graft(slice.folders, slice.workflows);
    const rootLeaves = ('' in slice.workflows ? slice.workflows[''] : []).map((w) => wfLeaf(w, null));
    return [...folderNodes, ...rootLeaves];
}

const folderToLocal = (n: TreeNode): FolderInfoLocal => ({
    id: n.id,
    name: n.name,
    description: n.description ?? '',
    workflow_count: n.workflow_count ?? 0,
    parent_folder_id: n.parent_folder_id ?? null,
    path: n.path,
    is_owner: n.is_owner,
    updated_at: n.updated_at,
});

// Direct subfolders of a parent (root = top-level). At root, user-level shared
// folders are merged in and the whole thing is deduped (own wins ties).
export function selectSubfolders(slice: ScopeSlice, shared: SharedResources, parentId: string | null): FolderInfoLocal[] {
    const own = parentId
        ? (findFolderInTree(slice.folders, parentId)?.children ?? []).filter((c) => c.type === 'folder').map(folderToLocal)
        : slice.folders.filter((n) => n.type === 'folder').map(folderToLocal);
    if (parentId) return dedupById(own); // shared items surface at the root only
    return dedupById([...own, ...shared.folders]);
}

export function selectWorkflows(slice: ScopeSlice, shared: SharedResources, folderId: string | null): WorkflowApp[] {
    const own = slice.workflows[folderId ?? ''] ?? [];
    if (folderId) return dedupById(own); // shared items surface at the root only
    return dedupById([...own, ...shared.workflows]);
}

// Flatten all folders (any depth) + shared folders — used by global search.
export function selectAllFolders(slice: ScopeSlice, shared: SharedResources): FolderInfoLocal[] {
    const out: FolderInfoLocal[] = [];
    const walk = (nodes: TreeNode[]) => {
        for (const n of nodes) {
            if (n.type !== 'folder') continue;
            out.push(folderToLocal(n));
            if (n.children) walk(n.children);
        }
    };
    walk(slice.folders);
    const ids = new Set(out.map((f) => f.id));
    return [...out, ...shared.folders.filter((f) => !ids.has(f.id))];
}

// All loaded workflows across every folder + shared — used by the command
// palette's jump-to-workflow. Deduped by id; own wins ties over a shared copy.
export function selectAllWorkflows(slice: ScopeSlice, shared: SharedResources): WorkflowApp[] {
    const own = Object.values(slice.workflows).flat();
    return dedupById([...own, ...shared.workflows]);
}

export function selectFolderPath(slice: ScopeSlice, folderId: string): { id: string; name: string }[] {
    return buildFolderPath(slice.folders, folderId);
}

// Have root + every OWN folder's workflows loaded? Drives the search skeleton:
// search fans out across all own folders (loadAllWorkflows), so it's "resolving"
// until they're all in. Considers ONLY own folders — shared folders surface at
// root and never load into `workflows`, so including them would keep this false
// forever for any user who has a shared folder (the old getAllFolders bug).
export function selectAllWorkflowsLoaded(slice: ScopeSlice): boolean {
    if (!('' in slice.workflows)) return false;
    const allLoaded = (nodes: TreeNode[]): boolean =>
        nodes.every((n) => n.type !== 'folder' || (n.id in slice.workflows && allLoaded(n.children ?? [])));
    return allLoaded(slice.folders);
}

// ─── Fetch actions (scope-addressed) ────────────────────────────────────────────
//
// Each captures `scopeId` as a closure constant and writes ONLY scopes[scopeId].
// A response from a superseded scope can therefore only touch its own (no longer
// read) slice — cross-scope contamination is unrepresentable.
//
// A monotonic per-(scope, resource) fetch sequence additionally drops out-of-order
// / superseded responses so the LATEST fetch for a key always wins regardless of
// arrival order — the standard query-cache guard, at the correct granularity (a
// key, not a global path string), so an A→B→A cycle resolves to A's newest data.
const fetchSeq: Record<string, number> = {};
const nextSeq = (k: string) => (fetchSeq[k] = (fetchSeq[k] ?? 0) + 1);
const isCurrentSeq = (k: string, seq: number) => fetchSeq[k] === seq;

// Supersede any in-flight workflow:list for a folder key so its response is
// dropped — used by optimistic mutations so a fetch issued before the mutation
// can't land afterward and re-add a just-removed workflow (or drop a just-added one).
const invalidateWorkflowsFetch = (scopeId: string, folderKey: string) => nextSeq(`${scopeId}::wf:${folderKey}`);

// ─── Removal tombstones ─────────────────────────────────────────────────────────
// A list response computed server-side BEFORE a delete/leave committed can arrive
// after the optimistic removal and resurrect the card (e.g. the return-to-grid SWR
// refetch racing the delete RPC — the seq token can't help because the refetch is
// newer than the removal). Removals tombstone the id briefly; list/shared response
// handlers drop tombstoned rows. Expiry keeps a failed-but-unrolled-back delete
// from hiding the workflow forever.
const _removalTombstones = new Map<string, number>();
const REMOVAL_TOMBSTONE_MS = 15_000;

const tombstoneRemoval = (workflowId: string) => {
    // Sweep expired entries on write — successfully deleted ids never reappear in
    // a response, so read-side expiry alone would let the map grow all session.
    const cutoff = Date.now() - REMOVAL_TOMBSTONE_MS;
    for (const [id, t] of _removalTombstones) {
        if (t < cutoff) _removalTombstones.delete(id);
    }
    _removalTombstones.set(workflowId, Date.now());
};

/** Call when a removal is rolled back (the delete/leave RPC failed) so refetches see the row again. */
export function clearRemovalTombstone(workflowId: string) {
    _removalTombstones.delete(workflowId);
}

function isTombstoned(workflowId: string): boolean {
    const t = _removalTombstones.get(workflowId);
    if (t === undefined) return false;
    if (Date.now() - t > REMOVAL_TOMBSTONE_MS) {
        _removalTombstones.delete(workflowId);
        return false;
    }
    return true;
}

export function fetchTree(scopeId: string) {
    ensureScope(scopeId);
    const k = `${scopeId}::tree`;
    const seq = nextSeq(k);

    withClient((client) => Workflow.folders({ organizationId: orgIdForScope(scopeId), client })).then(
        (folders) => {
            if (!isCurrentSeq(k, seq)) return; // a newer fetch for this key superseded us
            const s = ensureScope(scopeId);
            s.foldersLoaded = true;
            s.folders = folderTreeOf(folders.map((f) => f.raw));
        },
        (err) => {
            if (!isCurrentSeq(k, seq)) return;
            // Attempted: clears the tree spinner, keeping whatever we have on a transient error.
            ensureScope(scopeId).foldersLoaded = true;
            console.error('[workflowBrowserStore] folders failed to load', err);
        },
    );

    // The root's workflows don't depend on the tree: ask beside it, so the grid waits on one round trip, not two.
    fetchWorkflows(scopeId, null);
    fetchSharedResources();
}

export function fetchWorkflows(scopeId: string, folderId: string | null) {
    const key = folderId ?? '';
    const slice = ensureScope(scopeId);
    const k = `${scopeId}::wf:${key}`;
    const seq = nextSeq(k);
    slice.workflowsLoading[key] = true;

    const organizationId = orgIdForScope(scopeId) ?? undefined;
    withClient((client) => Workflow.inFolder(folderId, { preview: true, organizationId, client })).then(
        (listing) => {
            if (!isCurrentSeq(k, seq)) return; // superseded
            const s = ensureScope(scopeId);
            s.workflowsLoading[key] = false;
            // Reconcile against the previous listing so unchanged workflows keep their
            // object identity (see mapWorkflowApp) — a no-op refetch must not re-layout
            // every card.
            const prevById = new Map((s.workflows[key] ?? []).map((w) => [w.id, w]));
            s.workflows[key] = listing.workflows
                .map((wf) => previewKeptOut(mapWorkflowApp(wf.raw as Json, prevById.get(wf.id))))
                .filter((w: WorkflowApp) => !isTombstoned(w.id));
            // hidden_shared_count is a root-level figure (plan-limited shared flows); a
            // subfolder listing reports its own (0) and must not overwrite the root's.
            if (key === '') {
                s.hiddenSharedCount = listing.hiddenSharedCount;
                s.tier = listing.plan || 'free';
            }
        },
        (err) => {
            if (!isCurrentSeq(k, seq)) return;
            ensureScope(scopeId).workflowsLoading[key] = false;
            console.error('[workflowBrowserStore] workflows failed to load', err);
        },
    );
}

// User-level; writes store.shared, never a scope slice.
export function fetchSharedResources() {
    const k = 'shared';
    const seq = nextSeq(k);
    withClient((client) => Promise.all([Workflow.sharedWithMe({ client }), Workflow.folders({ sharedWithMe: true, client })])).then(
        ([workflows, folders]) => {
            if (!isCurrentSeq(k, seq)) return; // superseded
            browserStore.shared.workflows = dedupById(
                workflows.map((w) => mapSharedWorkflowResource(w.raw)).filter((w: WorkflowApp) => !isTombstoned(w.id)),
            );
            browserStore.shared.folders = dedupById(folders.map((f) => mapSharedFolderResource(f.raw)));
            browserStore.shared.loaded = true;
        },
        // Don't clobber the existing list on a transient error.
        (err) => console.error('[workflowBrowserStore] shared workflows failed to load', err),
    );
}

// ─── Writes (/v1) ───────────────────────────────────────────────────────────────
//
// Each resolves with what the API answered, or rejects with its error (`failureOf` reads it). The optimistic store
// mutations below are the caller's, as before.

export const browserWrites = {
    createFolder: (scopeId: string, folder: { name: string; description: string; parentId: string | null }) =>
        withClient((client) => Workflow.createFolder(folder.name, {
            description: folder.description, parent: folder.parentId ?? undefined, organizationId: orgIdForScope(scopeId), client,
        })),
    updateFolder: (scopeId: string, folderId: string, changes: { name?: string; description?: string; parentId?: string | null }) =>
        withClient((client) => Workflow.updateFolder(folderId, {
            name: changes.name, description: changes.description,
            ...(changes.parentId !== undefined && { parent: changes.parentId }),
            organizationId: orgIdForScope(scopeId), client,
        })),
    deleteFolder: (scopeId: string, folderId: string) =>
        withClient((client) => Workflow.deleteFolder(folderId, { organizationId: orgIdForScope(scopeId), client })),
    moveWorkflow: (scopeId: string, workflowId: string, folderId: string | null) =>
        onWorkflow(workflowId, (w) => w.moveTo(folderId, { organizationId: orgIdForScope(scopeId) })),
    updateWorkflow: (workflowId: string, changes: { name?: string; description?: string }) =>
        onWorkflow(workflowId, (w) => w.update({ name: changes.name, description: changes.description })),
    /** A blank workflow in this scope, filed in `folderId`, named the next free "Untitled" by the API. */
    createWorkflow: (scopeId: string, folderId: string | null) =>
        withClient((client) => Workflow.create(null, { folder: folderId, organizationId: orgIdForScope(scopeId), client }))
            .then((w) => w.raw as Json),
    trashWorkflow: (workflowId: string) => onWorkflow(workflowId, (w) => w.delete()),
    forkWorkflow: (scopeId: string, workflowId: string, name: string) =>
        onWorkflow(workflowId, (w) => w.fork({ name, organizationId: orgIdForScope(scopeId) })).then((w) => w.raw as Json),
    listTrash: () => withClient((client) => Workflow.trashed({ client })).then((ws) => ws.map((w) => w.raw as unknown as TrashedWorkflow)),
    restoreWorkflow: (workflowId: string) => onWorkflow(workflowId, (w) => w.restore()),
    deleteForGood: (workflowId: string) => onWorkflow(workflowId, (w) => w.deleteForGood()),
};

export function refreshTree(scopeId: string) {
    fetchTree(scopeId);
}

// Ensure every folder's workflows are fetched (global search). force=true
// re-fetches already-loaded folders (command palette does this on open so node
// counts/types are current).
export function loadAllWorkflows(scopeId: string, force = false) {
    const slice = ensureScope(scopeId);
    const ensure = (key: string) => {
        if (!force && key in slice.workflows) return;
        fetchWorkflows(scopeId, key === '' ? null : key);
    };
    ensure('');
    const walk = (nodes: TreeNode[]) => {
        for (const n of nodes) {
            if (n.type !== 'folder') continue;
            ensure(n.id);
            if (n.children) walk(n.children);
        }
    };
    walk(slice.folders);
}

// ─── Mutations (scope-addressed, optimistic) ────────────────────────────────────
//
// Each touches only the flat data (workflows map or folder tree); the rendered
// tree derives from that, so there is no second representation to update or leave
// stale. Callers wanting rollback capture snapshotScope() first and restore on RPC
// error — mutations themselves never talk to the network.

export function addWorkflow(scopeId: string, folderId: string | null, workflow: WorkflowApp) {
    // Re-adding an id (restore, idempotent re-create) must lift any live removal
    // tombstone or the next list refetch silently drops the row again.
    clearRemovalTombstone(workflow.id);
    const s = ensureScope(scopeId);
    const key = folderId ?? '';
    if (!(key in s.workflows)) return; // folder not loaded — it lazy-fetches fresh on open
    const existing = s.workflows[key];
    if (existing.some((w) => w.id === workflow.id)) return;
    s.workflows[key] = [workflow, ...existing]; // prepend to match server newest-first
    invalidateWorkflowsFetch(scopeId, key);
}

export function removeWorkflow(scopeId: string, workflowId: string, folderId: string | null) {
    tombstoneRemoval(workflowId);
    const s = ensureScope(scopeId);
    const key = folderId ?? '';
    if (s.workflows[key]) {
        s.workflows[key] = s.workflows[key].filter((w) => w.id !== workflowId);
        invalidateWorkflowsFetch(scopeId, key);
    }
}

export function removeWorkflowGlobal(scopeId: string, workflowId: string) {
    tombstoneRemoval(workflowId);
    const s = ensureScope(scopeId);
    for (const key of Object.keys(s.workflows)) {
        if (s.workflows[key].some((w) => w.id === workflowId)) {
            s.workflows[key] = s.workflows[key].filter((w) => w.id !== workflowId);
            invalidateWorkflowsFetch(scopeId, key);
        }
    }
}

export function updateWorkflow(scopeId: string, workflowId: string, updates: Partial<WorkflowApp>) {
    const s = ensureScope(scopeId);
    for (const key of Object.keys(s.workflows)) {
        const list = s.workflows[key];
        if (list.some((w) => w.id === workflowId)) {
            s.workflows[key] = list.map((w) => (w.id === workflowId ? { ...w, ...updates } : w));
        }
    }
    // Keep the user-level shared copy in sync (a rename of a flow surfaced only
    // from the shared list must not go stale).
    const shared = browserStore.shared.workflows;
    if (shared.some((w) => w.id === workflowId)) {
        browserStore.shared.workflows = shared.map((w) => (w.id === workflowId ? { ...w, ...updates } : w));
    }
}

export function moveWorkflows(scopeId: string, workflowIds: string[], fromFolder: string | null, toFolder: string | null) {
    const s = ensureScope(scopeId);
    const fromKey = fromFolder ?? '';
    const toKey = toFolder ?? '';
    const idSet = new Set(workflowIds);
    const fromList = s.workflows[fromKey] ?? [];
    const moved = fromList.filter((w) => idSet.has(w.id));
    // Only touch a folder's list if it's already loaded; an unloaded folder stays
    // unmaterialized so it lazy-fetches fresh (never collapses its badge/contents).
    if (fromKey in s.workflows) s.workflows[fromKey] = fromList.filter((w) => !idSet.has(w.id));
    if (toKey in s.workflows) {
        const existing = new Set(s.workflows[toKey].map((w) => w.id));
        s.workflows[toKey] = [...s.workflows[toKey], ...moved.filter((w) => !existing.has(w.id))];
    }
    invalidateWorkflowsFetch(scopeId, fromKey);
    invalidateWorkflowsFetch(scopeId, toKey);
}

// A workflow lives in exactly one scope, but the user may have several scopes
// cached. These fan a by-id mutation across every loaded scope so an external
// (MCP) delete/rename can't leave a stale copy in a non-current scope's cache.
export function removeWorkflowFromAllScopes(workflowId: string) {
    for (const scopeId of Object.keys(browserStore.scopes)) removeWorkflowGlobal(scopeId, workflowId);
}
export function updateWorkflowInAllScopes(workflowId: string, updates: Partial<WorkflowApp>) {
    for (const scopeId of Object.keys(browserStore.scopes)) updateWorkflow(scopeId, workflowId, updates);
}

export function removeSharedWorkflow(workflowId: string) {
    browserStore.shared.workflows = browserStore.shared.workflows.filter((w) => w.id !== workflowId);
}

export function removeSharedFolder(folderId: string) {
    browserStore.shared.folders = browserStore.shared.folders.filter((f) => f.id !== folderId);
}

// Folder mutations touch the folder-only hierarchy.
export function addFolder(scopeId: string, parentId: string | null, folder: TreeNode) {
    const s = ensureScope(scopeId);
    if (!parentId) {
        s.folders = [...s.folders, folder];
    } else {
        s.folders = mapFolders(s.folders, parentId, (node) => ({
            ...node,
            children: [...(node.children ?? []), folder],
        }));
    }
}

export function removeFolder(scopeId: string, folderId: string) {
    const s = ensureScope(scopeId);
    s.folders = removeFolderNode(s.folders, folderId);
    if (folderId in s.workflows) delete s.workflows[folderId];
}

export function updateFolder(scopeId: string, folderId: string, updates: Partial<TreeNode>) {
    const s = ensureScope(scopeId);
    s.folders = mapFolders(s.folders, folderId, (node) => ({ ...node, ...updates }));
}

export function moveFolders(scopeId: string, folderIds: string[], toParentId: string | null) {
    const s = ensureScope(scopeId);
    let tree = s.folders;
    const movedNodes: TreeNode[] = [];
    for (const id of folderIds) {
        const node = findFolderInTree(tree, id);
        if (node) movedNodes.push(node);
        tree = removeFolderNode(tree, id);
    }
    for (const node of movedNodes) {
        const updated = { ...node, parent_folder_id: toParentId };
        if (!toParentId) tree = [...tree, updated];
        else tree = mapFolders(tree, toParentId, (parent) => ({ ...parent, children: [...(parent.children ?? []), updated] }));
    }
    s.folders = tree;
}

// ─── Kept in this browser ───────────────────────────────────────────────────────
//
// Each loaded scope's slice and the shared-with-me lists, per account: the next visit
// draws them at once, and the page refetches every scope it shows as it mounts
// (useWorkflowBrowserData), so a kept list never stands for long.

const KEPT_VERSION = 1;

interface KeptBrowser {
    scopes: Record<string, Pick<ScopeSlice, 'folders' | 'workflows' | 'tier' | 'hiddenSharedCount'>>;
    shared: SharedResources;
}

const withPreviews = (workflows: WorkflowApp[]) => workflows.map(previewKeptOut);

/** Puts what this browser kept for `account` in every scope (and the shared lists) the page hasn't loaded yet. */
export async function restoreBrowser(account: string): Promise<void> {
    const kept = await readKept<KeptBrowser>(account, 'automations', KEPT_VERSION);
    if (!kept) return;
    for (const [scopeId, slice] of Object.entries(kept.scopes)) {
        const s = ensureScope(scopeId);
        if (s.foldersLoaded || '' in s.workflows) continue;
        const workflows = Object.fromEntries(Object.entries(slice.workflows).map(([folder, list]) => [folder, withPreviews(list)]));
        Object.assign(s, { ...slice, workflows, foldersLoaded: true });
    }
    if (!browserStore.shared.loaded && kept.shared.loaded) browserStore.shared = { ...kept.shared, workflows: withPreviews(kept.shared.workflows) };
}

/** Keeps every scope the page has loaded, and the shared lists, for `account`. */
export function keepBrowser(account: string): void {
    const { scopes, shared } = snapshot(browserStore);
    const loaded = Object.entries(scopes).filter(([, s]) => s.foldersLoaded);
    const kept: KeptBrowser = {
        scopes: Object.fromEntries(loaded.map(([id, s]) => [id, { folders: s.folders, workflows: s.workflows, tier: s.tier, hiddenSharedCount: s.hiddenSharedCount }])),
        shared,
    } as KeptBrowser;
    // Plain data: IndexedDB clones it.
    if (loaded.length) keepFor(account, 'automations', KEPT_VERSION, JSON.parse(JSON.stringify(kept)));
}

// ─── One-time legacy cache sweep ────────────────────────────────────────────────
//
// The old per-path cache held cross-scope-poisoned data and, lacking a user
// dimension in its key, could surface one user's list to the next on a shared
// browser. We sweep the pre-refactor keys once, so any already-poisoned cache from a
// previous version is cleared on upgrade rather than lingering unread.
let sweptLegacy = false;
export async function sweepLegacyCache() {
    if (sweptLegacy || typeof window === 'undefined') return;
    sweptLegacy = true;
    try {
        const keys = await valtioCache.getAllKeys();
        await Promise.all(keys.filter((k) => k.includes('/workflow_browser/')).map((k) => valtioCache.delete(k)));
    } catch (e) {
        console.error('[workflowBrowserStore] legacy cache sweep failed', e);
    }
}

// ─── Changes made elsewhere ─────────────────────────────────────────────────────
//
// A workflow made, renamed or deleted elsewhere (an agent, the builder, another tab) lands in the right scope through
// the functions above: create carries its scope and folder, delete and rename fan across every loaded scope. Whoever
// hosts the page wires its live source to them (`WORKFLOWS_LIVE` in ../slots.ts); the page itself reads its scope
// again when the account's change stream says a workflow moved.

/** The scope a workflow of `organizationId`'s workspace lists in: `personal` for the account's own. */
export const scopeIdForOrg = (organizationId: string | null | undefined) =>
    organizationId ? `org_${organizationId}` : 'personal';
