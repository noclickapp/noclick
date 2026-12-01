// @vitest-environment happy-dom
// Who can open an app's site, on its page under Resources: anyone with the address until its owner picks "Only people
// who can see it in NoClick", which PATCHes access and shows the paths left open and a way to sign everyone out; a
// refused change goes back to what it was; an app NoClick publishes has no such choice.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { InvalidRequest, type Project } from 'noclick';
import { AppSiteAccess } from './AppSiteAccess';

afterEach(cleanup);

function app(over: Record<string, unknown> = {}, calls: unknown[] = []): Project {
    const project = {
        name: 'crm', published: false, access: 'public', accessPublicPaths: [] as string[], raw: {} as Record<string, unknown>,
        async update(changes: Record<string, unknown>) {
            calls.push(changes);
            Object.assign(project, changes, { accessPublicPaths: ['/api/webhooks/*'], raw: { notes: [] } });
            return project;
        },
        async revokeAccess() {
            calls.push('revoke');
            project.raw = { notes: ['Everyone is asked to sign in again within 30 seconds.'] };
            return project;
        },
        ...over,
    };
    return project as unknown as Project;
}

const pick = (name: string) => fireEvent.click(screen.getByRole('radio', { name: new RegExp(name) }));
const checked = (name: string) => screen.getByRole('radio', { name: new RegExp(name) }).getAttribute('aria-checked');

it('keeps the site to people who can see it in NoClick, then signs everyone out', async () => {
    const calls: unknown[] = [];
    render(<AppSiteAccess project={app({}, calls)} />);
    expect(checked('Anyone with the address')).toBe('true');
    expect(screen.queryByRole('button', { name: /Sign everyone out/ })).toBeNull();

    pick('Only people who can see it in NoClick');
    await waitFor(() => expect(calls).toEqual([{ access: 'account' }]));
    expect(checked('Only people who can see it in NoClick')).toBe('true');
    expect(screen.getByTestId('site-access').textContent).toContain('Open to anyone: /api/webhooks/*');

    fireEvent.click(screen.getByRole('button', { name: /Sign everyone out/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Sign out/ }));
    await waitFor(() => expect(calls).toEqual([{ access: 'account' }, 'revoke']));
});

it('goes back to what it was when the change is refused', async () => {
    const project = app({
        async update() {
            throw new InvalidRequest('Its releases run in containers.');
        },
    });
    render(<AppSiteAccess project={project} />);
    pick('Only people who can see it in NoClick');
    await waitFor(() => expect(checked('Anyone with the address')).toBe('true'));
});

it('offers nothing for an app NoClick publishes', () => {
    render(<AppSiteAccess project={app({ published: true })} />);
    expect(screen.queryByTestId('site-access')).toBeNull();
    expect(screen.queryByText('Who can open it')).toBeNull();
});
