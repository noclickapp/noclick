// What stands in the canvas's run slots (../slots.ts) when no host fills them, over the platform API alone with the
// client a `ClientProvider` above gives:
//
// - the run log's pages and counts: `GET /v1/workflows/{id}/runs` and `.../runs/counts`, narrowed as the log narrows
//   them: by how a run ended, the runs that wait apart from those that run, how a run started and text in its error;
// - a step's stored outputs: `GET .../steps/{step}/outputs`, then each whole (`.../outputs/{run}?full=true`);
// - what a step of a type outputs: `GET /v1/step_types/{type}/output_shape`;
// - a run's results: each step's status, error and output from `GET .../runs/{run}` (RunSteps.tsx).
//
// Nothing is saved under a name (a pinned output is the step's mock, an edit of the workflow), no builder is asked
// about a failed step, and a fix that's done in NoClick's app (adding funds, raising the spending cap) opens there.
// The SDK loads with the first read (../standardsSdk.ts), and the results view with the first run opened.
import { lazy, Suspense, useContext, useMemo } from 'react';
import type { NoClick } from 'noclick';
import { ConsoleContext } from '@/screens/console/hooks/useConsole';
import { addFundsUrl, billingSettingsUrl, NOCLICK_SITE } from '@/screens/console/lib/site';
import { useClient } from '@/sdk/client';
import type { ErrorAction } from './errorAction';
import { NARROWS_EVERYTHING, type FixAct, type OutputHistoryEntry, type RunLogPage, type RunReads, type RunResultsProps, type SavedOutputs } from './reads';
import { logOfRun, runsQuery, startedBy, type ExecutionCounts, type ExecutionTrigger } from './runQuery';
import type { SuggestedRef } from './SuggestedRefsTab';

function v1RunReads(client: NoClick): RunReads {
    const sdk = () => import('../standardsSdk');
    return {
        narrows: NARROWS_EVERYTHING,
        runs: async (workflowId, query): Promise<RunLogPage> => {
            const narrowed = runsQuery(query);
            if (!narrowed) return { logs: [], next: null };
            const { Workflow } = await sdk();
            const page = await Workflow.fromId(workflowId, { client }).runsPage(narrowed);
            return { logs: page.data.map((run) => logOfRun(run.raw)), next: page.nextCursor };
        },
        counts: async (workflowId): Promise<ExecutionCounts> => {
            const { Workflow } = await sdk();
            const counted = await Workflow.fromId(workflowId, { client }).runCounts();
            const byTrigger: ExecutionCounts['byTrigger'] = {};
            const add = (started: ExecutionTrigger, n: number) => {
                byTrigger[started] = (byTrigger[started] ?? 0) + n;
            };
            // The runs an event started are counted by its kind, the rest by how they started.
            for (const [source, n] of Object.entries(counted.bySource)) if (source !== 'trigger') add(startedBy(source, null), n);
            for (const [trigger, n] of Object.entries(counted.byTrigger)) add(startedBy('trigger', trigger), n);
            return {
                total: counted.total,
                byStatus: {
                    success: counted.byStatus.succeeded,
                    error: counted.byStatus.failed,
                    running: counted.byStatus.running - counted.waiting,
                    waiting: counted.waiting,
                },
                byTrigger,
            };
        },
        history: async (workflowId, stepId, limit): Promise<OutputHistoryEntry[]> => {
            const { Workflow } = await sdk();
            const step = Workflow.fromId(workflowId, { client }).step(stepId);
            // The listing carries a line of each output; the history shows each whole.
            const listed = await step.outputs({ limit });
            return Promise.all(
                listed.map(async (row) => ({
                    execution_id: row.runId,
                    created_at: row.createdAt?.toISOString() ?? '',
                    output: (await step.output(row.runId, { full: true, iteration: row.iteration ?? undefined })).output,
                }))
            );
        },
        outputShape: async (type, operation) => {
            const { stepOutputShape } = await sdk();
            const shape = await stepOutputShape(type, { operation, client });
            return { schema: shape.shape as never, suggestedRefs: shape.suggestedRefs as SuggestedRef[] | null };
        },
    };
}

const reads = new WeakMap<NoClick, RunReads>();

/** The canvas's run reads on /v1, one set per client. */
export function useV1RunReads(): RunReads {
    const client = useClient();
    return useMemo(() => {
        let found = reads.get(client);
        if (!found) reads.set(client, (found = v1RunReads(client)));
        return found;
    }, [client]);
}

// ── outputs saved under a name ──────────────────────────────────────────────

const NOTHING_SAVED: SavedOutputs = { saved: [], save: null, remove: async () => undefined, share: null, dialogs: null };

/** No output is saved under a name here: the one shown is pinned as the step's mock, which the workflow keeps. */
export function useNothingSaved(): SavedOutputs {
    return NOTHING_SAVED;
}

// ── what can be done about a failed step ────────────────────────────────────

/** Adding funds and the spending cap are NoClick's app's, opened there; a step's account is connected from the step. */
export function useV1Fix(): (action: ErrorAction, nodeId: string) => FixAct | null {
    const site = useContext(ConsoleContext)?.site ?? NOCLICK_SITE;
    return useMemo(
        () => (action) => {
            if (action.type === 'open_topup') return { href: addFundsUrl(site) };
            if (action.type === 'open_billing') return { href: billingSettingsUrl(site) };
            return null;
        },
        [site]
    );
}

// ── a run's results ─────────────────────────────────────────────────────────

// Loaded with the first run opened: it carries the output viewer, which a host that draws its own results never needs.
const RunSteps = lazy(() => import('./RunSteps'));

/** A run's results as the API gives them: what each step did. */
export function RunStepsOnV1(props: RunResultsProps) {
    if (!props.runId) return null;
    return (
        <Suspense fallback={null}>
            <RunSteps {...props} />
        </Suspense>
    );
}
