// @vitest-environment happy-dom
// The page a person approves `noclick login` on: a sign-in asking for a scope a key holds only when it's named
// (`noclick login --scope agents:terminal`) shows each one, in words, before Approve; one asking for none says so.
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it } from 'vitest';
import { ConsoleProviders } from '@/screens/console/ConsoleProviders';
import { fixtureConsole } from '@/screens/console/fixtures/context';
import { ok, type FixtureRoute } from '@/screens/console/fixtures/core';
import CliLogin from './CliLogin';

afterEach(cleanup);

function open(requested: string[]) {
    const routes: FixtureRoute[] = [{
        method: 'GET', path: '/v1/cli/logins/:code',
        reply: () => ok({
            object: 'cli_login', user_code: 'WDJB-MJHT', client: 'noclick-cli', hostname: 'ana-mbp', ip: '203.0.113.7',
            key_name: 'CLI on ana-mbp', requested_scopes: requested, status: 'pending',
            created_at: '2026-11-28T08:00:00Z', expires_at: '2026-11-28T08:15:00Z',
        }),
    }];
    render(
        <MemoryRouter initialEntries={['/developers/cli?code=WDJB-MJHT']}>
            <ConsoleProviders value={fixtureConsole({ routes })}>
                <CliLogin />
            </ConsoleProviders>
        </MemoryRouter>
    );
}

it('shows each scope the sign-in asks for, in words, before Approve', async () => {
    open(['agents:terminal']);
    expect(await screen.findByText('Also asks for')).toBeTruthy();
    expect(screen.getByText('Open an agent’s terminal')).toBeTruthy();
    expect(screen.getByText('agents:terminal')).toBeTruthy();
    expect(screen.getByText(/shows the keys and tokens its sandbox holds/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Approve' })).toBeTruthy();
});

it('names no extra scope when it asks for none', async () => {
    open([]);
    expect(await screen.findByText('ana-mbp')).toBeTruthy();
    expect(screen.queryByText('Also asks for')).toBeNull();
});
