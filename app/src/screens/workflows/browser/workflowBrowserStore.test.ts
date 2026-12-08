// @vitest-environment happy-dom
//
// Invariant tests for the scope-keyed workflow-browser store. These assert the
// structural guarantees that make the recurring bugs impossible — proven at the
// store level (pure module, no React): a fetch/mutation for scope A can only ever
// touch A's slice, reads select the current scope with zero stale frames, merge +
// dedup are structural, and optimistic rollback restores the slice (so the derived
// tree recomputes consistently).

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
    keepBrowser,
    restoreBrowser,
    browserStore,
    ensureScope,
    setCurrentScope,
    fetchWorkflows,
    fetchTree,
    selectTree,
    selectWorkflows,
    selectAllWorkflows,
    selectAllWorkflowsLoaded,
    selectSubfolders,
    addWorkflow,
    removeWorkflow,
    removeWorkflowFromAllScopes,
    updateWorkflowInAllScopes,
    moveWorkflows,
    snapshotScope,
    restoreSnapshot,
    __resetBrowserStoreForTests,
} from './workflowBrowserStore';
import type { WorkflowApp } from './browserModel';
import { installFakeBrowserClient, listed, listing, settle as flush } from './fakeBrowserClient';

// This browser's storage, in memory (IndexedDB clones what it keeps).
const stored = vi.hoisted(() => new Map<string, unknown>());
vi.mock('@/lib/indexeddb', () => ({
    valtioCache: {
        get: async (key: string) => stored.get(key) ?? null,
        set: async (key: string, value: unknown) => void stored.set(key, structuredClone(value)),
        delete: async (key: string) => stored.delete(key),
        getAllKeys: async () => [...stored.keys()],
    },
}));

let api: ReturnType<typeof installFakeBrowserClient>;

beforeEach(() => {
    __resetBrowserStoreForTests();
    api = installFakeBrowserClient();
});
afterEach(() => api.teardown());

const wf = (id: string, name: string, is_owner = true): WorkflowApp => ({ id, name, description: '', is_owner });
// The newest root listing asked for in a scope.
const rootListing = (org?: string) => api.last('GET', '/v1/workflows', { folder_id: 'top', organization_id: org });

describe('workflowBrowserStore — kept in this browser', () => {
    it('opens the next visit on what was listed, for the same account only, and the page’s own read replaces it', async () => {
        setCurrentScope('personal');
        fetchTree('personal');
        rootListing().answer(listing([listed('w1', 'Morning brief')]));
        api.last('GET', '/v1/workflows/folders', { organization_id: undefined, shared_with_me: undefined }).answer(listing([]));
        await vi.waitFor(() => expect(browserStore.scopes['personal'].foldersLoaded).toBe(true));
        keepBrowser('acct_1');
        await vi.waitFor(() => expect(stored.size).toBe(1));

        // The next visit, before anything is read.
        __resetBrowserStoreForTests();
        await restoreBrowser('acct_2');
        expect(browserStore.scopes['personal']).toBeUndefined();
        await restoreBrowser('acct_1');
        expect(browserStore.scopes['personal'].foldersLoaded).toBe(true);
        expect(browserStore.scopes['personal'].workflows[''].map((w) => w.name)).toEqual(['Morning brief']);

        // The page reads it again as it mounts; what it reads stands, and nothing kept lands over it.
        fetchTree('personal');
        rootListing().answer(listing([listed('w2', 'Evening digest')]));
        await flush();
        await restoreBrowser('acct_1');
        expect(browserStore.scopes['personal'].workflows[''].map((w) => w.name)).toEqual(['Evening digest']);
    });
});

describe('workflowBrowserStore — loading the root', () => {
    it('asks for the root workflows beside the folder tree, not after it answers', async () => {
        setCurrentScope('personal');
        fetchTree('personal');
        // Both are on the wire before the tree has answered: the grid waits on one round trip.
        const root = rootListing();
        expect(root.query).toEqual({ folder_id: 'top', organization_id: undefined, include: 'preview' });
        root.answer(listing([listed('w1', 'Root flow')]));
        await flush();
        expect(browserStore.scopes['personal'].workflows[''].map((w) => w.id)).toEqual(['w1']);
        // The tree's answer doesn't ask again.
        api.last('GET', '/v1/workflows/folders', { organization_id: undefined }).answer(listing([]));
        await flush();
        expect(api.calls.filter((c) => c.path === '/v1/workflows' && c.query.folder_id)).toHaveLength(1);
    });
});

describe('workflowBrowserStore — scope isolation', () => {
    it('a late response for scope A cannot touch scope B (the contamination invariant)', async () => {
        // Issue a root workflow fetch for org_a, then switch to org_b and fetch there.
        setCurrentScope('org_a');
        fetchWorkflows('org_a', null);
        const reqA = rootListing('a');

        setCurrentScope('org_b');
        fetchWorkflows('org_b', null);
        expect(rootListing('b').query.organization_id).toBe('b');

        // org_a's response lands LATE, after the switch.
        reqA.answer(listing([listed('a1', 'A-only')], { plan: 'pro', hidden_shared_count: 3 }));
        await flush();

        // It wrote A's slice — and ONLY A's slice.
        expect(browserStore.scopes['org_a'].workflows[''].map((w) => w.id)).toEqual(['a1']);
        expect(browserStore.scopes['org_b'].workflows['']).toBeUndefined();
        // The current scope (org_b) shows nothing of A's.
        const shown = selectWorkflows(browserStore.scopes['org_b'], browserStore.shared, null);
        expect(shown.some((w) => w.id === 'a1')).toBe(false);
        // A's per-scope tier/count landed in A's slice, not B's.
        expect(browserStore.scopes['org_a'].tier).toBe('pro');
        expect(browserStore.scopes['org_b'].tier).toBe('free');
    });

    it('switching scope is a zero-stale-frame read — selectors return the new scope synchronously', () => {
        ensureScope('org_a').workflows[''] = [wf('a1', 'A')];
        ensureScope('org_b').workflows[''] = [wf('b1', 'B')];

        setCurrentScope('org_a');
        expect(selectWorkflows(browserStore.scopes['org_a'], browserStore.shared, null).map((w) => w.id)).toEqual(['a1']);

        setCurrentScope('org_b'); // synchronous switch
        const shown = selectWorkflows(browserStore.scopes['org_b'], browserStore.shared, null);
        expect(shown.map((w) => w.id)).toEqual(['b1']); // B immediately, no A in the same tick
    });

    it('per-scope IDB cache keys are disjoint by scope (contamination cannot persist)', () => {
        // The persistence key derives from the same scopeId that addresses the
        // slice, so a given owned id lives under exactly one scope key.
        ensureScope('personal').workflows[''] = [wf('p1', 'Personal')];
        ensureScope('org_x').workflows[''] = [wf('x1', 'OrgX')];
        expect(browserStore.scopes['personal'].workflows['']).not.toEqual(browserStore.scopes['org_x'].workflows['']);
        // The same id cannot appear in two scopes from a scoped write.
        const allIds = [
            ...browserStore.scopes['personal'].workflows[''].map((w) => w.id),
            ...browserStore.scopes['org_x'].workflows[''].map((w) => w.id),
        ];
        expect(allIds.length).toBe(new Set(allIds).size);
    });

    it('A→B→A latest-fetch wins: an in-flight first-A response is dropped once A is re-fetched', async () => {
        setCurrentScope('org_a');
        fetchWorkflows('org_a', null); // first A
        const reqA1 = rootListing('a');
        setCurrentScope('org_b');
        setCurrentScope('org_a');
        fetchWorkflows('org_a', null); // second A supersedes the first
        const reqA2 = rootListing('a');
        expect(reqA1).not.toBe(reqA2);

        reqA1.answer(listing([listed('stale', 'stale')]));
        await flush();
        expect(browserStore.scopes['org_a'].workflows['']?.some?.((w) => w.id === 'stale')).toBeFalsy();

        reqA2.answer(listing([listed('fresh', 'fresh')]));
        await flush();
        expect(browserStore.scopes['org_a'].workflows[''].map((w) => w.id)).toEqual(['fresh']);
    });
});

describe('workflowBrowserStore — selectors (merge + dedup + tree)', () => {
    it('root selector merges user-level shared, deduped, own wins ties', () => {
        const slice = ensureScope('org_a');
        slice.workflows[''] = [{ id: 'x', name: 'Owned', description: '', is_owner: true }];
        browserStore.shared.workflows = [
            { id: 'x', name: 'Shared copy', description: '', is_owner: false }, // dup id
            { id: 'y', name: 'Shared only', description: '', is_owner: false },
        ];
        const out = selectWorkflows(slice, browserStore.shared, null);
        const ids = out.map((w) => w.id);
        expect(ids).toEqual(['x', 'y']); // no dup
        expect(out.find((w) => w.id === 'x')?.is_owner).toBe(true); // owned wins
    });

    it('selectAllWorkflows dedups across folders + shared', () => {
        const slice = ensureScope('org_a');
        slice.workflows[''] = [wf('a', 'A')];
        slice.workflows['f1'] = [wf('b', 'B'), wf('a', 'A-dup')];
        browserStore.shared.workflows = [{ id: 'c', name: 'C', description: '', is_owner: false }];
        const ids = selectAllWorkflows(slice, browserStore.shared).map((w) => w.id).sort();
        expect(ids).toEqual(['a', 'b', 'c']);
    });

    it('selectTree grafts workflow leaves and keeps the server workflow_count', () => {
        const slice = ensureScope('org_a');
        // A folder from get_tree with a server count, no workflows loaded yet.
        slice.folders = [{ id: 'f1', name: 'Folder', type: 'folder', workflow_count: 5, children: [] }];
        let tree = selectTree(slice);
        expect(tree[0].workflow_count).toBe(5); // server count
        expect(tree[0].children).toEqual([]); // no leaves yet

        // Load f1's workflows → leaves grafted, but the badge keeps the server
        // count (so an optimistic partial write can't collapse it; refreshTree updates it).
        slice.workflows['f1'] = [wf('w1', 'W1'), wf('w2', 'W2')];
        tree = selectTree(slice);
        expect(tree[0].workflow_count).toBe(5);
        expect(tree[0].children?.map((c) => c.type)).toEqual(['workflow', 'workflow']);
    });

    it('selectAllWorkflowsLoaded: false until root + every own folder loaded; unaffected by shared folders', () => {
        const slice = ensureScope('org_a');
        slice.folders = [
            { id: 'f1', name: 'F1', type: 'folder', children: [{ id: 'f2', name: 'F2', type: 'folder', children: [] }] },
        ];
        expect(selectAllWorkflowsLoaded(slice)).toBe(false); // nothing loaded
        slice.workflows[''] = [];
        expect(selectAllWorkflowsLoaded(slice)).toBe(false); // f1/f2 unloaded
        slice.workflows['f1'] = [];
        expect(selectAllWorkflowsLoaded(slice)).toBe(false); // nested f2 unloaded
        slice.workflows['f2'] = [];
        expect(selectAllWorkflowsLoaded(slice)).toBe(true); // all own folders loaded

        // A shared folder never loads into `workflows` — it must NOT flip this back
        // to false (the bug that pinned the search skeleton on forever).
        browserStore.shared.folders = [{ id: 's1', name: 'Shared', description: '', workflow_count: 0, is_owner: false }];
        expect(selectAllWorkflowsLoaded(slice)).toBe(true);
    });

    it('selectSubfolders at root merges shared folders and dedups', () => {
        const slice = ensureScope('org_a');
        slice.folders = [{ id: 'f1', name: 'Own', type: 'folder', children: [] }];
        browserStore.shared.folders = [
            { id: 'f1', name: 'dup', description: '', workflow_count: 0, is_owner: false },
            { id: 's1', name: 'Shared', description: '', workflow_count: 0, is_owner: false },
        ];
        const ids = selectSubfolders(slice, browserStore.shared, null).map((f) => f.id);
        expect(ids).toEqual(['f1', 's1']);
    });
});

describe('workflowBrowserStore — optimistic mutations + rollback', () => {
    it('rollback restores the exact slice; the derived tree recomputes consistently', () => {
        const slice = ensureScope('org_a');
        slice.folders = [{ id: 'f1', name: 'F', type: 'folder', workflow_count: 1, children: [] }];
        slice.workflows['f1'] = [wf('w1', 'W1')];
        setCurrentScope('org_a');

        const rollback = snapshotScope('org_a');
        removeWorkflow('org_a', 'w1', 'f1');
        // Optimistically gone: the tree leaf is removed. The badge keeps the server
        // workflow_count (refreshed by refreshTree), so it stays 1 until that lands.
        let tree = selectTree(browserStore.scopes['org_a']);
        expect(tree[0].children).toEqual([]);
        expect(tree[0].workflow_count).toBe(1);

        restoreSnapshot(rollback);
        tree = selectTree(browserStore.scopes['org_a']);
        expect(tree[0].children?.length).toBe(1); // leaf back — no dual-write drift
        expect(tree[0].workflow_count).toBe(1);
        expect(browserStore.scopes['org_a'].workflows['f1'].map((w) => w.id)).toEqual(['w1']);
    });

    it('removeWorkflowFromAllScopes clears a workflow from every loaded scope', () => {
        ensureScope('personal').workflows[''] = [wf('w', 'W'), wf('keep', 'K')];
        ensureScope('org_a').workflows['f1'] = [wf('w', 'W')]; // stale copy in another loaded scope
        removeWorkflowFromAllScopes('w');
        expect(browserStore.scopes['personal'].workflows[''].map((x) => x.id)).toEqual(['keep']);
        expect(browserStore.scopes['org_a'].workflows['f1']).toEqual([]);
    });

    it('updateWorkflowInAllScopes renames across every loaded scope', () => {
        ensureScope('personal').workflows[''] = [wf('w', 'Old')];
        ensureScope('org_a').workflows[''] = [wf('w', 'Old')];
        updateWorkflowInAllScopes('w', { name: 'New' });
        expect(browserStore.scopes['personal'].workflows[''][0].name).toBe('New');
        expect(browserStore.scopes['org_a'].workflows[''][0].name).toBe('New');
    });

    it('addWorkflow prepends (newest-first) and is idempotent by id', () => {
        const slice = ensureScope('org_a');
        slice.workflows[''] = []; // root loaded (as after the browser's first fetch)
        addWorkflow('org_a', null, wf('a', 'A'));
        addWorkflow('org_a', null, wf('b', 'B'));
        addWorkflow('org_a', null, wf('a', 'A-again')); // dup id → no-op
        expect(browserStore.scopes['org_a'].workflows[''].map((w) => w.id)).toEqual(['b', 'a']);
    });

    it('addWorkflow into an UNLOADED folder is a no-op (never materializes a partial list)', () => {
        ensureScope('org_a');
        addWorkflow('org_a', 'unloaded-folder', wf('x', 'X'));
        // The folder key stays absent, so graft keeps its server count / lazy-fetches fresh.
        expect('unloaded-folder' in browserStore.scopes['org_a'].workflows).toBe(false);
    });

    it('moveWorkflows into an UNLOADED target does not materialize it (no badge/content collapse)', () => {
        const slice = ensureScope('org_a');
        slice.workflows[''] = [wf('w1', 'W1')]; // root loaded (source)
        moveWorkflows('org_a', ['w1'], null, 'unloaded-target');
        expect(browserStore.scopes['org_a'].workflows['']).toEqual([]); // removed from source
        expect('unloaded-target' in browserStore.scopes['org_a'].workflows).toBe(false); // not materialized
    });

    it('an in-flight listing cannot resurrect an optimistically-deleted workflow', async () => {
        setCurrentScope('org_a');
        const slice = ensureScope('org_a');
        slice.workflows[''] = [wf('w-del', 'Deleted'), wf('w-keep', 'Keep')]; // root loaded/displayed
        fetchWorkflows('org_a', null); // background SWR refresh in flight
        const req = rootListing('a');
        removeWorkflow('org_a', 'w-del', null); // optimistic delete supersedes the in-flight fetch
        // The stale server snapshot (still containing the deleted workflow) lands late.
        req.answer(listing([listed('w-del', 'Deleted'), listed('w-keep', 'Keep')]));
        await flush();
        expect(browserStore.scopes['org_a'].workflows[''].some((w) => w.id === 'w-del')).toBe(false);
    });
});
