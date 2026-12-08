// A run as `GET /v1/workflows/{id}/runs/{run_id}?detail=steps` reads it, turned into what a run's story is built from
// (`buildRunStory`): each step as a result (its type and operation in the graph the run ran, how it ended, what it
// made, the fix its error offers) with an agent step's tool calls, and for a coding harness's reply the deliveries it
// answered (`runInputs`). Agents first, as the story reads its agent from the first one it meets.
import type { RunInputs, RunStep, WorkflowRun } from 'noclick';
import type { ErrorAction } from '../errorAction';
import type { AgentInputGroup, StoryInput, StoryNodeResult } from './runStory';
import { toReplayToolCalls, type ReplayToolCall } from './toolCalls';

/** A step's status in the story's words: a failure is an error, a skip a skip, anything else (succeeded, running) completed. */
function statusOf(step: RunStep): StoryNodeResult['status'] {
    if (step.status === 'failed') return 'error';
    return step.status === 'skipped' ? 'skipped' : 'completed';
}

function errorActionOf(raw: Record<string, unknown> | null): ErrorAction | undefined {
    if (!raw || typeof raw.type !== 'string' || typeof raw.label !== 'string') return undefined;
    return { type: raw.type, label: raw.label, ...(typeof raw.url === 'string' ? { url: raw.url } : {}) };
}

const text = (v: unknown): string | null => (typeof v === 'string' ? v : null);

/** A tool call as `/v1` shows one (`status`, `created_at`, `provider_step_id`), as the story's rows read it. */
/** A call's tool as the agent was given it (`gmail__send_email_message`): /v1 names it as policy does, dotted. */
const toolNameOf = (name: string) => (name.includes('__') || !name.includes('.') ? name : name.replace('.', '__'));

export function toolCallOf(call: Record<string, unknown>): ReplayToolCall {
    return {
        agent_node_id: null,
        tool_name: toolNameOf(String(call.tool_name ?? '')),
        tool_type: String(call.tool_type ?? ''),
        provider_node_id: text(call.provider_step_id),
        operation: text(call.operation),
        credential_id: text(call.credential_id),
        arguments: call.arguments && typeof call.arguments === 'object' ? (call.arguments as Record<string, unknown>) : null,
        result_status: String(call.status ?? 'success'),
        error: text(call.error),
        result_preview: text(call.result_preview),
        duration_ms: typeof call.duration_ms === 'number' ? call.duration_ms : null,
        timestamp: text(call.created_at),
    };
}

/** One step of the run as the story's result for it. */
export function resultOf(step: RunStep): StoryNodeResult {
    const type = step.type ?? '';
    // A coding harness's reply carries its own calls in its output; any other agent's are the run's record of them.
    const packaged = toReplayToolCalls(step.output);
    return {
        nodeId: step.id,
        nodeType: type,
        label: step.name || step.id,
        ...(step.operation ? { operation: step.operation } : {}),
        status: statusOf(step),
        output: step.output,
        ...(step.error ? { error: step.error } : {}),
        ...(errorActionOf(step.errorAction) ? { errorAction: errorActionOf(step.errorAction) } : {}),
        isAgent: type === 'agent',
        toolCalls: packaged.length ? packaged : step.toolCalls.map(toolCallOf),
    };
}

/** The deliveries a coding harness's reply answered, by the step that fired in them. */
export function agentInputsOf(inputs: RunInputs): AgentInputGroup[] {
    const groups = new Map<string, AgentInputGroup>();
    for (const delivery of inputs.inputs) {
        for (const step of delivery.steps) {
            const group = groups.get(step.id) ?? { nodeId: step.id, label: step.name || step.id, nodeType: step.type ?? '', operation: step.operation ?? undefined, runs: [] };
            group.runs.push({ executionId: delivery.runId, status: step.status ?? null, output: step.output });
            groups.set(step.id, group);
        }
    }
    return [...groups.values()];
}

/** What `buildRunStory` takes for `run`, read with its steps (and, for a reply run, its inputs). */
export function storyInputOf(run: WorkflowRun, workflowName: string, inputs?: RunInputs | null): StoryInput {
    const results = run.steps.map(resultOf);
    const ordered = [...results.filter((r) => r.isAgent), ...results.filter((r) => !r.isAgent)];
    const started = run.startedAt?.getTime();
    const finished = run.finishedAt?.getTime();
    return {
        results: ordered,
        workflowName,
        ...(inputs ? { agentInputs: agentInputsOf(inputs) } : {}),
        ...(run.startedAt ? { startedAt: run.startedAt.toISOString() } : {}),
        ...(started !== undefined && finished !== undefined ? { durationMs: Math.max(0, finished - started) } : {}),
    };
}
