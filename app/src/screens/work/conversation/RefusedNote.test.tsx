// @vitest-environment happy-dom
// A turn its model connection couldn't run, as its card draws it: what happened ("Your ChatGPT sign-in ended", "Your
// OpenRouter connection is disconnected"), and the way to fix it: the page's own button where the page connects
// accounts itself, else the link the turn's failure carries (the Chat page has no connect flow of its own). A turn
// that ran without part of its setup (a checkout its git host refused) failed nothing: a quiet line says so.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { failureOf, unavailableOf } from '@/lib/agentThread/thread';
import { WorkProviders } from '../agents/fixtures/providers';
import { fakeWorkAgent } from './fixtures/workAgent';
import { RanWithout, RefusedNote, WhyItFailed } from './Rows';

afterEach(cleanup);

const LINK = 'https://example.test/credential/provide/abc';

function show(failure: ReturnType<typeof failureOf>, onReconnect?: () => void) {
    render(
        <WorkProviders client={fakeWorkAgent().client}>
            <RefusedNote failure={failure!} onReconnect={onReconnect} />
        </WorkProviders>
    );
}

describe('a turn its model connection couldn’t run', () => {
    it('says the connection is disconnected and links to where it’s reconnected', () => {
        const failure = failureOf({
            type: 'credential_disconnected', reason: 'disconnected', connection: 'router', connection_name: 'router',
            integration: 'openrouter', message: "The 'router' connection (OpenRouter) is disconnected.",
            reconnect_url: LINK, line: `I can't answer right now. Reconnect it: ${LINK}`,
        });
        expect(failure).toMatchObject({ reason: 'disconnected', reconnectUrl: LINK, line: expect.stringContaining(LINK) });
        show(failure);
        expect(screen.getByTestId('refused-turn').textContent).toContain('connection is disconnected');
        const link = screen.getByRole('link', { name: /Reconnect/ });
        expect(link.getAttribute('href')).toBe(LINK);
    });

    it('asks a plan to sign in again, at the link, or with the page’s own button where it has one', () => {
        const failure = failureOf({
            type: 'credential_disconnected', reason: 'signed_out', connection: 'credential:c1', connection_name: 'ChatGPT (Codex)',
            integration: 'openai', message: 'The ChatGPT sign-in ended; sign in again to use it.',
            reconnect_url: 'https://example.test/dashboard?tab=connections&view=connected&account=c1',
        });
        show(failure);
        expect(screen.getByTestId('refused-turn').textContent).toContain('Your ChatGPT sign-in ended');
        expect(screen.getByRole('link', { name: /Sign in again/ }).getAttribute('href')).toContain('account=c1');
        cleanup();

        const reconnect = vi.fn();
        show(failure, reconnect);
        expect(screen.queryByRole('link', { name: /Sign in again/ })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /Sign in again/ }));
        expect(reconnect).toHaveBeenCalledOnce();
    });
});

describe('a turn that ran without part of its setup', () => {
    const SECRET_PAGE = 'https://example.test/secrets/s1?keys=GH_TOKEN';

    it('says what it ran without and why, quietly, and links to where it’s fixed', () => {
        const items = unavailableOf([
            {
                what: 'the repository acme/private', why: 'GitHub refused the token it’s checked out with (GH_TOKEN in the secret “github-token”)',
                fix: 'Put a new token in GH_TOKEN', fix_url: SECRET_PAGE,
            },
            { what: 'setup step 2 (npm install -g pnpm)', why: 'exit 1' },
            { what: 'no reason given' },
        ]);
        expect(items).toHaveLength(2);
        render(
            <WorkProviders client={fakeWorkAgent().client}>
                <RanWithout items={items} />
            </WorkProviders>
        );
        const lines = screen.getAllByText(/^Ran without/).map((l) => l.closest('[class]')?.textContent);
        expect(lines[0]).toContain('Ran without the repository acme/private: GitHub refused the token');
        expect(screen.getByRole('link', { name: /Put a new token in GH_TOKEN/ }).getAttribute('href')).toBe(SECRET_PAGE);
        // One with nowhere to fix it says so with no link, and nothing is drawn as a failure or a button.
        expect(screen.getByText(/setup step 2/).textContent).toContain('exit 1');
        expect(screen.getAllByRole('link')).toHaveLength(1);
        expect(screen.queryByRole('button')).toBeNull();
        expect(screen.queryByTestId('refused-turn')).toBeNull();
    });
});

describe('a turn that failed for a reason no card draws', () => {
    it('says why folded under its line, open on a click', () => {
        const why = 'The agent turn failed: Claude Code exited before it answered (exit code 1).';
        render(<WhyItFailed why={why} />);
        const fold = screen.getByText('Why it failed').closest('details')!;
        expect(fold.open).toBe(false);
        expect(fold.textContent).toContain(why);
        fireEvent.click(screen.getByText('Why it failed'));
        expect(fold.open).toBe(true);
    });
});
