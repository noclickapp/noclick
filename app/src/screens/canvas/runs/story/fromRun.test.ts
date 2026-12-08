import { describe, expect, it } from 'vitest';
import type { RunStep, WorkflowRun } from 'noclick';
import { buildRunStory } from './runStory';
import { storyInputOf } from './fromRun';

const step = (over: Partial<RunStep>): RunStep => ({
    id: 'step', name: 'Step', status: 'succeeded', error: null, output: null, withheld: [], type: null, operation: null, errorAction: null, toolCalls: [], ...over,
});

const run = (steps: RunStep[], over: Partial<WorkflowRun> = {}): WorkflowRun => ({
    id: 'run_1', workflowId: 'wf_1', status: 'failed', waitingOn: null, inputs: {}, outputs: {}, error: null, source: 'trigger', trigger: 'webhook',
    userId: null, operationId: null, startedAt: new Date('2026-12-08T09:00:00Z'), finishedAt: new Date('2026-12-08T09:00:04.200Z'), steps, graph: null, raw: {},
    ...over,
});

describe('a run read on /v1 as its story', () => {
    const steps = [
        step({ id: 'trigger_1', name: 'New order', type: 'trigger-webhook', output: { body: { order: 'A-1042' } } }),
        step({
            id: 'agent_1', name: 'Order desk', type: 'agent', output: { response: 'Booked it.' },
            toolCalls: [
                { tool_name: 'sheets__append_row', tool_type: 'node_op', operation: 'append_row', status: 'success', created_at: '2026-12-08T09:00:01Z', provider_step_id: 'sheets_1', duration_ms: 320 },
                { tool_name: 'gmail.send_message', tool_type: 'node_op', operation: 'send_message', status: 'error', error: 'Gmail refused the address.', created_at: '2026-12-08T09:00:02Z' },
            ],
        }),
        step({ id: 'slack_1', name: 'Tell the team', type: 'automation-slack', status: 'failed', error: 'Slack signed us out.', errorAction: { type: 'open_credentials', label: 'Reconnect Slack' } }),
        step({ id: 'notes_1', name: 'Note', type: 'automation-notion', status: 'skipped' }),
    ];
    const input = storyInputOf(run(steps), 'Wholesale orders');

    it('names each step as the graph the run ran did, its agents first, and how each ended', () => {
        expect(input.results.map((r) => [r.nodeId, r.status, r.isAgent])).toEqual([
            ['agent_1', 'completed', true],
            ['trigger_1', 'completed', false],
            ['slack_1', 'error', false],
            ['notes_1', 'skipped', false],
        ]);
        expect(input.results.find((r) => r.nodeId === 'slack_1')).toMatchObject({ error: 'Slack signed us out.', errorAction: { type: 'open_credentials', label: 'Reconnect Slack' } });
        expect(input.workflowName).toBe('Wholesale orders');
        expect(input.durationMs).toBe(4200);
        expect(input.startedAt).toBe('2026-12-08T09:00:00.000Z');
    });

    it('reads an agent’s calls in /v1’s words, each named as its tool is (/v1 names one dotted), a refused one as refused', () => {
        const calls = input.results[0].toolCalls;
        expect(calls.map((c) => [c.tool_name, c.result_status, c.provider_node_id, c.timestamp])).toEqual([
            ['sheets__append_row', 'success', 'sheets_1', '2026-12-08T09:00:01Z'],
            ['gmail__send_message', 'error', null, '2026-12-08T09:00:02Z'],
        ]);
    });

    it('builds the story: its agent, what failed and how long it took', () => {
        const story = buildRunStory(input);
        expect(story.stats.failed).toBe(true);
        expect(story.stats.durationLabel).toBe('4.2s');
        expect(story.agent).not.toBeNull();
    });
});
