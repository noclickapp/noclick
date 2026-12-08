// The run log's vocabulary (a run as a row, its counts and narrowings) and how it maps to and from the platform API:
// a run the API lists, as a row, and the API's query for a page of the log.
import type { PageOptions, WorkflowRunSource, WorkflowRunStatus, WorkflowRunTrigger, WorkflowRunsOptions } from 'noclick';

export type ExecutionStatus = 'running' | 'waiting' | 'success' | 'error';

// What started a run: by hand in the app, a schedule, a webhook, an email, a form, code (the API), or an event of an
// app NoClick doesn't name more closely (`event`: a run the API lists as started by a trigger). The list narrows by
// each but `event`.
export type ExecutionTrigger =
    | 'manual'
    | 'cron'
    | 'webhook'
    | 'email'
    | 'form'
    | 'run'
    | 'event';

export const DEFAULT_TRIGGER: ExecutionTrigger = 'manual';

// One run, as a row of the log.
export interface WorkflowExecutionLog {
    id: string; // the run's id
    timestamp: Date; // when it started
    status: ExecutionStatus;
    message: string;
    duration?: number; // from its start to its end, in ms
    nodesExecuted?: number;
    trigger?: ExecutionTrigger; // DEFAULT_TRIGGER where it isn't known
}

// Counts by status and by how runs started across ALL of a workflow's runs, read from the server, so each chip shows
// the true total rather than the loaded slice.
export interface ExecutionCounts {
    total: number;
    byStatus: Record<ExecutionStatus, number>;
    byTrigger: Partial<Record<ExecutionTrigger, number>>;
}

// Active filter state. The parent re-fetches page 1 whenever any field changes
// (debounced 250ms for `query` so we don't hit the server per keystroke).
export interface LogsFilters {
    status: ExecutionStatus | 'all';
    trigger: ExecutionTrigger | 'all';
    query: string;
}

/** A page of the run log: `cursor` is the last page's `next` (null for the first), whatever the reads made it. */
export interface RunLogQuery {
    limit: number;
    filters: LogsFilters;
    cursor: unknown | null;
}

type Json = Record<string, unknown>;

/** A run's status as the log names it, from the API's; a running run that waits (`waiting_on`) is the log's waiting. */
const LOG_STATUS: Record<string, ExecutionStatus> = { succeeded: 'success', failed: 'error', running: 'running' };
/** The API's narrowing for each of the log's statuses: a run that waits lists as running there, told apart by
 *  `waiting`. */
export const API_STATUS: Record<ExecutionStatus, { status: WorkflowRunStatus; waiting?: boolean }> = {
    success: { status: 'succeeded' },
    error: { status: 'failed' },
    running: { status: 'running', waiting: false },
    waiting: { status: 'running', waiting: true },
};
/** How a run started as the log names it, from the API's `source`: in the app by hand, on a schedule, from code (the
 *  API or the workflow's endpoint) or by an event at one of its triggers, whose kind `trigger` names. */
const LOG_SOURCE: Record<string, ExecutionTrigger> = { app: 'manual', schedule: 'cron', api: 'run', endpoint: 'run', trigger: 'event' };
/** The kinds of event the log has a name of its own for; any other is an event. */
const LOG_TRIGGER: Record<string, ExecutionTrigger> = { webhook: 'webhook', email: 'email' };
/** The API's narrowing for each way of starting the log narrows by: its `source`, or the kind of event (`trigger`).
 *  None for a form's: the API has no word for it, so no run is one. */
export const API_STARTED: Partial<Record<ExecutionTrigger, { source?: WorkflowRunSource[]; trigger?: WorkflowRunTrigger }>> = {
    manual: { source: ['app'] },
    cron: { source: ['schedule'] },
    run: { source: ['api', 'endpoint'] },
    webhook: { trigger: 'webhook' },
    email: { trigger: 'email' },
};

/** How a run started, as the log names it. */
export function startedBy(source: unknown, trigger: unknown): ExecutionTrigger {
    if (source === 'trigger') return LOG_TRIGGER[String(trigger)] ?? 'event';
    return LOG_SOURCE[String(source)] ?? 'manual';
}
/** What a run says in the log when it has no error to say. */
const SAID: Record<ExecutionStatus, string> = { success: 'Completed.', running: 'Running…', waiting: 'Waiting.', error: 'Failed.' };

const text = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);

/** A run the API lists, as a row of the log. */
export function logOfRun(run: Json): WorkflowExecutionLog {
    const status = text(run.waiting_on) ? 'waiting' : (LOG_STATUS[String(run.status)] ?? 'running');
    const started = Date.parse(String(run.started_at));
    const finished = text(run.finished_at) ? Date.parse(String(run.finished_at)) : NaN;
    const error = run.error && typeof run.error === 'object' ? text((run.error as Json).message) : text(run.error);
    return {
        id: String(run.id),
        timestamp: new Date(started),
        status,
        message: error ?? SAID[status],
        duration: Number.isNaN(finished) ? undefined : finished - started,
        trigger: startedBy(run.source, run.trigger),
    };
}

/** The API's query for a page of the log; null for a narrowing no run can meet (a way of starting the API has no word
 *  for), whose page is empty. */
export function runsQuery({ limit, filters, cursor }: RunLogQuery): (Omit<WorkflowRunsOptions, 'limit'> & PageOptions) | null {
    const started = filters.trigger === 'all' ? {} : API_STARTED[filters.trigger];
    if (!started) return null;
    const ended = filters.status === 'all' ? undefined : API_STATUS[filters.status];
    return {
        limit,
        status: ended?.status,
        waiting: ended?.waiting,
        source: started.source,
        trigger: started.trigger,
        search: filters.query || undefined,
        cursor: typeof cursor === 'string' ? cursor : undefined,
    };
}
