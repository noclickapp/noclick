// @vitest-environment happy-dom
// What started a turn no person sent, as its row draws it: a trigger names itself (a listener with no title of its own
// as "its listener"), and opens what came in, as the agent read it, with the way to its trigger beside.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UserEntry } from '@/lib/agentThread/thread';
import { WorkProviders } from '../agents/fixtures/providers';
import { fakeWorkAgent } from './fixtures/workAgent';
import { TriggerRow } from './Rows';

afterEach(cleanup);

const CAME = 'When my crisp listener wakes you, a visitor wrote.\n\nVisitor: Can I connect Slack?';

function entry(trigger: UserEntry['trigger'], text = CAME): UserEntry {
    return {
        kind: 'user', key: 'k', id: 'm1', text, at: Date.UTC(2026, 11, 1, 11, 7), files: [], operationId: 'op-1', author: null,
        via: null, trigger, chat: null, command: null, subagent: null, channel: null, steer: false, pending: false, references: [],
    };
}

function show(e: UserEntry, onOpen?: () => void) {
    render(
        <WorkProviders client={fakeWorkAgent().client}>
            <TriggerRow entry={e} onOpen={onOpen} />
        </WorkProviders>
    );
}

describe('a turn its trigger started', () => {
    it('opens what came in, as the agent read it, with its trigger a click beside', () => {
        const onOpen = vi.fn();
        show(entry({ kind: 'listener', id: 't1', title: 'its crisp listener' }), onOpen);
        const label = screen.getByRole('button', { name: 'Triggered by its crisp listener' });
        expect(screen.queryByTestId('trigger-event')).toBeNull();
        fireEvent.click(label);
        expect(label.getAttribute('aria-expanded')).toBe('true');
        expect(screen.getByTestId('trigger-event').textContent).toContain('Visitor: Can I connect Slack?');
        fireEvent.click(screen.getByRole('button', { name: 'Open its trigger' }));
        expect(onOpen).toHaveBeenCalledOnce();
        fireEvent.click(label);
        expect(screen.queryByTestId('trigger-event')).toBeNull();
    });

    it('names a listener whose wake had no title, and a wake-up it set still reads its note', () => {
        show(entry({ kind: 'listener', id: 't1' }));
        expect(screen.getByRole('button', { name: 'Triggered by its listener' })).toBeTruthy();
        cleanup();
        show(entry({ kind: 'wakeup', id: 'w1', title: 'Check the deploy' }, 'Check the deploy'));
        expect(screen.queryByRole('button')).toBeNull();
        expect(screen.getByText('A wake-up it set')).toBeTruthy();
    });
});
