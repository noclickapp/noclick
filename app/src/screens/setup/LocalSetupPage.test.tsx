// @vitest-environment happy-dom
// The setup page an agents page's On your computer opens, over its lab's fixtures, in two steps: copy the prompt, paste
// it into the coding agent. Signed out, Copy prompt makes a start code for the page (its coding agent, its apps, the
// visitor's analytics id, the terms accepted) and copies a prompt carrying it; the page then follows the code under the
// paste step as the agent makes the account and connects each app, and once it's all in offers a task to try and
// keeping the account by a code mailed to an email. Signed in, the same page makes the account's own setup code and
// offers no claim. A code that ran out reads as plain, never red. No code font anywhere, the prompt included.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KEPT_CODE } from '@/screens/chat/cards/localSetup';
import { asked, KEPT, NEW_SETUP, NEW_START, SETUP } from './fixtures';
import { SETUP_SCENES, SetupScenePage } from './lab/SetupLab';

const copied: string[] = [];

beforeEach(() => {
    // The clipboard takes the prompt as the promise the click hands it (Safari's rule), written once its code is made.
    vi.stubGlobal('ClipboardItem', class {
        constructor(readonly items: Record<string, Promise<Blob>>) {}
    });
    vi.spyOn(navigator.clipboard, 'write').mockImplementation(async ([item]) => {
        copied.push(await (await (item as unknown as { items: Record<string, Promise<Blob>> }).items['text/plain']).text());
    });
    vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(async (text) => void copied.push(text));
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    copied.length = 0;
    asked.length = 0;
    localStorage.clear();
});

function open(id: string) {
    const scene = SETUP_SCENES.find((s) => s.id === id)!;
    const router = createMemoryRouter([{ path: '*', element: <SetupScenePage scene={scene} site="https://noclick.test" /> }]);
    render(<RouterProvider router={router} />);
    return screen.getByTestId('local-setup-page');
}

/** The big copy button, the page's one call to action. */
const BIG_COPY = 'h-12 w-full';

const prompt = (code: string) =>
    'Set up NoClick on this computer: run curl -fsSL https://noclick.test/setup.md and follow it. ' +
    `My one-time code, good for 30 minutes: ${code}. ` +
    'Then connect my Gmail and Linear: noclick connect gmail, then noclick connect linear.';

/** The page sets nothing in a code font: the prompt and the terminal's command are in its own type. */
const codeFont = (page: HTMLElement) => page.querySelector('.font-mono, pre, code');

describe('the setup page, signed out', () => {
    it('shows the two steps with the prompt before copying, then copies it with a start code made for the page', async () => {
        const page = open('start-fresh');
        expect(within(page).getByRole('heading', { level: 1, name: 'Paste this prompt into Claude Code' })).toBeTruthy();
        expect(within(page).getByText('Claude Code sets NoClick up and connects Gmail and Linear.')).toBeTruthy();
        expect(within(page).getByRole('heading', { name: 'Copy this prompt' })).toBeTruthy();
        expect(within(page).getByRole('heading', { name: 'Paste it into Claude Code and press Enter' })).toBeTruthy();
        expect(within(page).getByText('It asks before each command it runs. Answer Yes.')).toBeTruthy();
        expect(within(page).getByTestId('local-setup-prompt').textContent).toBe(prompt('made when you copy'));
        expect(codeFont(page)).toBeNull();
        const offer = within(page).getByTestId('local-setup-offer');
        expect(offer.textContent).toContain('No account needed: Claude Code makes one. Keep it with your email and get $2.');
        expect(within(offer).getByRole('link', { name: 'Developer Terms' }).getAttribute('href')).toBe('https://noclick.test/legal/developer-terms');
        const copy = within(page).getByTestId('local-setup-copy');
        expect(copy.textContent).toBe('Copy prompt');
        expect(copy.className).toContain(BIG_COPY);
        fireEvent.click(copy);
        await waitFor(() => expect(copied).toHaveLength(1));
        expect(copied[0]).toBe(prompt(NEW_START));
        // The button says it's copied, in the page's own colours; then the prompt folds away.
        await waitFor(() => expect(within(page).getByTestId('local-setup-copy').textContent).toBe('Copied'));
        expect(within(page).getByTestId('local-setup-copy').className).not.toMatch(/emerald|green/);
        expect(asked.find((a) => a.method === 'POST' && a.path === '/v1/public/start_codes')?.body).toEqual({
            source: 'agents',
            page: '/agents/claude-code/gmail-linear',
            harness: 'claude-code',
            agent: 'Claude Code',
            apps: ['gmail', 'linear'],
            visitor: 'ph_visitor_lab',
            accept_terms: true,
        });
        // Step 1 says it's copied, with the code in its prompt, and the paste step follows the code.
        expect(await within(page).findByText('Waiting for Claude Code to use the prompt')).toBeTruthy();
        expect(within(page).getByRole('heading', { name: /^Prompt copied · its code works once, until / })).toBeTruthy();
        expect(within(page).getByTestId('local-setup-prompt').textContent).toBe(prompt(NEW_START));
        expect(within(page).getByText('Gmail connected')).toBeTruthy();
        expect(within(page).queryByTestId('local-setup-offer')).toBeNull();
        expect(asked.some((a) => a.path === '/v1/public/start_codes/current' && a.code === NEW_START)).toBe(true);
        // Kept in this browser, so a reload follows the same code; a second copy is the same prompt.
        expect(localStorage.getItem(KEPT_CODE + SETUP.id)).toBe(NEW_START);
        const again = await within(page).findByRole('button', { name: 'Copy again' }, { timeout: 3000 });
        expect(within(page).getByRole('button', { name: 'Show prompt' }).getAttribute('aria-expanded')).toBe('false');
        fireEvent.click(again);
        await waitFor(() => expect(copied).toHaveLength(2));
        expect(copied[1]).toBe(copied[0]);
    });

    it('follows the code it made before under the paste step, as the agent makes the account and connects each app', async () => {
        const page = open('start-working');
        expect(await within(page).findByText('Claude Code made your NoClick account')).toBeTruthy();
        expect(within(page).getByRole('heading', { name: 'Prompt copied' })).toBeTruthy();
        expect(within(page).getByText('Gmail connected')).toBeTruthy();
        expect(within(page).getByText('Connecting Linear: its sign-in opens in your browser')).toBeTruthy();
        // A used code is spent: nothing to copy, and only the code itself was ever sent.
        expect(within(page).queryByTestId('local-setup-copy')).toBeNull();
        expect(within(page).queryByTestId('local-setup-copy-again')).toBeNull();
        expect(asked.every((a) => a.code === null || a.code === KEPT.start)).toBe(true);
    });

    it('once it’s all in, offers a task to try and keeping the account by a code mailed to an email', async () => {
        const page = open('start-done');
        expect(await within(page).findByRole('heading', { level: 1, name: 'Claude Code is set up with Gmail and Linear' })).toBeTruthy();
        expect(within(page).queryByRole('heading', { name: 'Copy this prompt' })).toBeNull();
        expect(within(page).getByTestId('local-setup-first-task').textContent).toContain('Read today’s unread Gmail and list what needs a reply.');
        const claim = within(page).getByTestId('local-setup-claim');
        expect(within(claim).getByRole('heading').textContent).toBe('Keep this account and get $2');
        expect(page.textContent).not.toContain('stops after');
        expect(within(claim).getByText('noclick claim you@example.com')).toBeTruthy();
        expect(codeFont(page)).toBeNull();
        fireEvent.change(within(claim).getByLabelText('Your email'), { target: { value: 'maya@morrowbakery.test' } });
        fireEvent.click(within(claim).getByRole('button', { name: 'Send code' }));
        expect(await within(claim).findByText(/we sent a code to maya@morrowbakery.test/)).toBeTruthy();
        expect(asked.find((a) => a.path === '/v1/public/start_codes/current/claim')).toMatchObject({ code: KEPT.start, body: { email: 'maya@morrowbakery.test' } });
        // A wrong code says so, in the API's words; the right one makes the account theirs, with what it has to start.
        fireEvent.change(within(claim).getByLabelText('The code from the email'), { target: { value: '111111' } });
        fireEvent.click(within(claim).getByRole('button', { name: 'Keep it' }));
        expect(await within(claim).findByRole('alert')).toBeTruthy();
        fireEvent.change(within(claim).getByLabelText('The code from the email'), { target: { value: '482913' } });
        fireEvent.click(within(claim).getByRole('button', { name: 'Keep it' }));
        const kept = await within(page).findByTestId('local-setup-claimed');
        expect(kept.textContent).toContain('It’s yours: you sign in to NoClick with maya@morrowbakery.test. It has $2 to start.');
    });

    it('reads a code that ran out as plain, with a new prompt the one thing to do', async () => {
        const page = open('start-lapsed');
        expect(await within(page).findByRole('heading', { level: 1, name: 'The code ran out before Claude Code used it' })).toBeTruthy();
        expect(page.querySelector('.text-red-600, .bg-red-500')).toBeNull();
        const copy = within(page).getByTestId('local-setup-copy');
        expect(copy.className).toContain(BIG_COPY);
        expect(copy.textContent).toContain('Copy a new prompt');
        expect(within(page).getByTestId('local-setup-prompt').textContent).toBe(prompt('made when you copy'));
        // A new copy is a new start code, so the terms are said again.
        expect(within(page).getByTestId('local-setup-offer')).toBeTruthy();
        fireEvent.click(copy);
        await waitFor(() => expect(copied).toHaveLength(1));
        expect(copied[0]).toBe(prompt(NEW_START));
    });
});

describe('the setup page, signed in', () => {
    it('copies a prompt with the account’s own setup code, and says nothing of keeping an account', async () => {
        const page = open('setup-fresh');
        expect(within(page).getByRole('heading', { level: 1, name: 'Paste this prompt into Claude Code' })).toBeTruthy();
        expect(within(page).queryByTestId('local-setup-offer')).toBeNull();
        fireEvent.click(within(page).getByTestId('local-setup-copy'));
        await waitFor(() => expect(copied).toHaveLength(1));
        expect(copied[0]).toBe(prompt(NEW_SETUP));
        expect(asked.find((a) => a.method === 'POST' && a.path === '/v1/cli/setup_codes')?.body).toMatchObject({
            name: 'Claude Code on your computer',
            source: 'agents',
            page: '/agents/claude-code/gmail-linear',
        });
        expect(await within(page).findByText('Waiting for Claude Code to use the prompt')).toBeTruthy();
    });

    it('reads the apps from the account’s connections, and offers a task once it’s all in', async () => {
        const page = open('setup-done');
        expect(await within(page).findByRole('heading', { level: 1, name: 'Claude Code is set up with Gmail and Linear' })).toBeTruthy();
        expect(within(page).getByTestId('local-setup-first-task')).toBeTruthy();
        expect(within(page).getByRole('link', { name: 'Open NoClick' }).getAttribute('href')).toBe('https://noclick.test/dashboard?tab=chat');
        expect(within(page).queryByTestId('local-setup-claim')).toBeNull();
    });
});
