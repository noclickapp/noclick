// @vitest-environment happy-dom
// The card under the note an agents page's own-computer pick leaves, over the Chat lab's world (the chat's fake /v1):
// Copy prompt makes a setup code named for the coding agent and copies a short prompt naming the setup guide, the code
// and the apps to connect; the card then follows the code as its key signs in and reaches NoClick's MCP server, the
// apps as each is connected, folds once everything is in, and offers a new prompt for a code that lapsed. A key makes
// no code.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PILL_PRIMARY } from '@/ui/chat/primitives';
import { SceneView } from '../lab/ChatLab';
import { SCENES, sceneSearch } from '../lab/scenes';
import { codesAskedFor, KEPT_CODE_ID, LOCAL_SETUP_ID, NEW_CODE, NEW_CODE_ID } from '../fixtures/localSetup';
import { KEPT_CODE } from './LocalSetupCard';

const copied: string[] = [];

beforeEach(() => {
    // The clipboard takes the prompt as the promise the click hands it (Safari's rule), written once its code is made.
    vi.stubGlobal('ClipboardItem', class {
        constructor(readonly items: Record<string, Promise<Blob>>) {}
    });
    vi.spyOn(navigator.clipboard, 'write').mockImplementation(async ([item]) => {
        copied.push(await (await (item as unknown as { items: Record<string, Promise<Blob>> }).items['text/plain']).text());
    });
    // A prompt already made is copied as it is.
    vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(async (text) => void copied.push(text));
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    copied.length = 0;
    codesAskedFor.length = 0;
    localStorage.clear();
});

function open(id: string, actsAs: 'owner' | 'key' = 'owner') {
    const scene = SCENES.find((s) => s.id === id)!;
    const calls: string[] = [];
    const router = createMemoryRouter([{ path: '*', element: <SceneView scene={scene} actsAs={actsAs} site="https://noclick.test" observe={(method, path) => void calls.push(`${method} ${path}`)} /> }], {
        initialEntries: [`/chat-lab${sceneSearch(scene)}`],
    });
    render(<RouterProvider router={router} />);
    return calls;
}

const card = () => screen.findByTestId('local-setup-card');

describe('NoClick set up in a coding agent on your own computer', () => {
    it('copies a short prompt with a fresh code named for the agent, then waits for the agent to use it', async () => {
        const calls = open('local-setup-fresh');
        const body = await card();
        expect(screen.getByText('Set NoClick up in Claude Code')).toBeTruthy();
        // Gmail is in already; Linear can be connected here too.
        expect(within(within(body).getByTestId('local-setup-app-app:gmail')).getByText('Connected')).toBeTruthy();
        expect(within(body).getByRole('button', { name: 'Connect Linear here' })).toBeTruthy();
        const copy = screen.getByTestId('local-setup-copy');
        expect(copy.className).toBe(PILL_PRIMARY);
        fireEvent.click(copy);
        await waitFor(() => expect(copied).toHaveLength(1));
        expect(codesAskedFor).toEqual([{ name: 'Claude Code on your computer', source: 'agents', page: '/agents/claude-code/gmail-linear' }]);
        expect(copied[0]).toBe(
            [
                'Set NoClick up on this computer for me. Read https://noclick.test/setup.md whole in your shell (curl -fsSL https://noclick.test/setup.md) and follow it.',
                `My setup code, which works once, for 30 minutes: ${NEW_CODE}`,
                'Then connect my Gmail and Linear accounts: noclick connect gmail, then noclick connect linear.',
            ].join('\n')
        );
        expect(await within(body).findByText('Waiting for Claude Code to use the prompt')).toBeTruthy();
        expect(calls).toContain(`GET /v1/cli/setup_codes/${NEW_CODE_ID}`);
        // Kept in this browser, so a reload follows the same code; a second copy is the same prompt.
        expect(localStorage.getItem(KEPT_CODE + LOCAL_SETUP_ID)).toBe(NEW_CODE_ID);
        fireEvent.click(screen.getByTestId('local-setup-copy-again'));
        await waitFor(() => expect(copied).toHaveLength(2));
        expect(copied[1]).toBe(copied[0]);
        expect(codesAskedFor).toHaveLength(1);
    });

    it('follows the code it made before, as its agent signs in and reaches NoClick', async () => {
        const calls = open('local-setup-working');
        const body = await card();
        expect(await within(body).findByText('Claude Code signed in')).toBeTruthy();
        expect(within(body).getByText('Restart Claude Code, or start a new session there, to load NoClick')).toBeTruthy();
        expect(calls).toContain(`GET /v1/cli/setup_codes/${KEPT_CODE_ID}`);
        // A used code is spent: nothing to copy.
        expect(screen.queryByTestId('local-setup-copy')).toBeNull();
        expect(screen.queryByTestId('local-setup-copy-again')).toBeNull();
    });

    it('folds to a line once its agent reached NoClick and every app is connected', async () => {
        open('local-setup-done');
        expect(await screen.findByText('NoClick is set up in Claude Code, with Gmail and Linear')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Show' }));
        const body = await card();
        expect(within(body).getAllByText('Connected')).toHaveLength(2);
        expect(screen.getByText('Ready')).toBeTruthy();
    });

    it('offers a new prompt for a code that lapsed unused', async () => {
        open('local-setup-lapsed');
        const body = await card();
        expect(await within(body).findByText('Its code lapsed before it was used')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: /Copy a new prompt/ }));
        await waitFor(() => expect(copied).toHaveLength(1));
        expect(copied[0]).toContain(NEW_CODE);
    });

    it('as a key, makes no code and says who copies the prompt', async () => {
        const calls = open('local-setup-fresh', 'key');
        const body = await card();
        expect(within(body).getByText(/It’s done signed in to NoClick, as the account’s owner\./)).toBeTruthy();
        expect(within(body).getByRole('link', { name: /Copy it in NoClick’s chat/ }).getAttribute('href')).toBe('https://noclick.test/dashboard?tab=chat');
        expect(screen.queryByTestId('local-setup-copy')).toBeNull();
        expect(calls.some((c) => c.startsWith('POST /v1/cli/setup_codes'))).toBe(false);
    });
});
