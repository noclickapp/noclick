// @vitest-environment happy-dom
// An agent's turn in a channel replied ("Started. Here's who's on what") and left its subagents running: the channel
// reads it as at work, saying what runs, in its working line and its members list, and Work's agents list says the
// same, from what the platform says of it (the member's and the state's `background`). Before, the channel read as
// idle for the half hour the subagents worked (2026-12-05).
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { AgentStateRow, ChannelMember as PlatformMember } from 'noclick';
import { memberOf } from '@/screens/channels/sdkTransport';
import { entryOf } from '../agents/states';
import { WorkingLine, workingLineOf } from './WorkingLine';

afterEach(cleanup);

const AGENT = 'agt_noclick1';
const NOW = Date.parse('2026-12-05T13:02:00Z');
const SINCE = '2026-12-05T12:49:30Z';
const SUBAGENTS = ['Design enterprise admin basics', 'Build the provider API proxy', 'Write the audit log'];

/** The agent's member as the channel's read says it: no turn of its runs, what that turn left does. */
function member(background: Record<string, unknown> | null): ChannelMember {
    const raw = { id: 'mem_1', type: 'agent', name: 'noclick1', agent_id: AGENT, busy: false, busy_since: null, background };
    return memberOf({ id: 'mem_1', type: 'agent', agentId: AGENT, userId: null, a2aUrl: null, a2aHeaderNames: [], name: 'noclick1', raw } as PlatformMember);
}
type ChannelMember = ReturnType<typeof memberOf>;

function line(m: ChannelMember) {
    const busy = [m].filter((x) => x.busy); // as the channel's pane picks who's at it
    return workingLineOf({ channelId: 'ch_1', members: [m], busy, states: [], messages: [], typists: [] });
}

describe('work its channel turn left running', () => {
    it('reads as the agent at work in the channel, saying what runs, till it ends', () => {
        const at = member({ what: SUBAGENTS, count: 3, subagents: 3, since: SINCE, reporting: false });
        expect(at.busy).toBe(true);
        render(<WorkingLine model={line(at)} user={{ email: 'dhruv@example.com' }} onOpen={() => undefined} />);
        expect(screen.getByTestId('channel-agents-working').textContent).toContain('noclick1');
        expect(screen.getByTestId('channel-working-step').textContent).toBe('3 subagents running');

        cleanup();
        expect(line(member({ what: [], count: 0, subagents: 0, since: SINCE, reporting: true })).agents?.doing).toBe('Reporting back');
        expect(line(member(null)).agents).toBeNull();
    });

    it('is the agent working in Work’s list, from when its work began', () => {
        const since = new Date(SINCE);
        const state: AgentStateRow = {
            agentId: AGENT, name: 'noclick1', harness: 'claude_code', state: 'working', conversation: 'channel:ch_1', now: null,
            waiting: { asks: 0, heldCalls: 0, requests: 0, total: 0 }, turnStartedAt: since, lastActiveAt: since, failed: null, waking: null, machine: null,
            background: { conversation: 'channel:ch_1', what: [...SUBAGENTS.slice(0, 2), 'pytest'], count: 3, subagents: 2, since, reporting: false },
            raw: {},
        };
        const entry = entryOf(state, undefined, NOW);
        expect([entry.status, entry.line]).toEqual(['working', '3 tasks running in the background · 12m']);
    });
});
