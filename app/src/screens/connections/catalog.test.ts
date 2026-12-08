// Connections' catalog and tabs, as any screen reads them: the platform API's integrations made into apps and AI
// companies, ranked together (the popular ones first, else by a search), each holding the accounts that are its; the
// tabs' counts and addresses; and where an app's tile opens once you hold accounts with it.
import { Connection } from 'noclick';
import { describe, expect, it } from 'vitest';
import { workFixtureClient } from '@/screens/work/fixtures/client';
import { catalogAccounts, catalogApps, catalogCompanies, catalogEntries, rankCatalog } from './catalog';
import { worldFetch } from './fixtures/world';
import { accountsBySource, connectionsTabs, parseConnectionsView, whereAccountsOpen, type AccountSource } from './views';

/** The integrations the fixtures' API lists, read through the SDK as a screen reads them. */
async function catalog() {
    const client = workFixtureClient(worldFetch({}), { maxRetries: 0 });
    const [apps, models] = await Promise.all([Connection.integrations(undefined, { client, kind: 'app' }), Connection.integrations(undefined, { client, kind: 'model' })]);
    return { apps, models, catalogApps: catalogApps(apps), companies: catalogCompanies(models) };
}

describe('the catalog', () => {
    it('makes the apps from the API’s integrations, by the names it gives them, leaving out one only bought', async () => {
        const { apps, catalogApps: made } = await catalog();
        expect(made.find((a) => a.value === 'automation-google-sheets')).toMatchObject({ label: 'Google Sheets', acceptedCredentialTypes: ['google_sheets_oauth'], primaryCredentialType: 'google_sheets_oauth' });
        expect(made.find((a) => a.value === 'automation-github')?.primaryCredentialType).toBe('github_oauth');
        expect(made.some((a) => a.value === 'automation-phone')).toBe(false);
        // One the API gives no label is named from its own.
        const unlabelled = apps.find((i) => i.name === 'google_sheets')!;
        expect(catalogApps([{ ...unlabelled, label: null }])[0].label).toBe('Google sheets');
    });

    it('names each AI company, with its plan where it signs in with one', async () => {
        const { companies } = await catalog();
        expect(companies.find((c) => c.id === 'anthropic')).toEqual({
            id: 'anthropic',
            title: 'Anthropic',
            line: 'Plan or API key',
            credentialTypes: ['agent_anthropic', 'agent_claude_code_oauth'],
            searchFields: ['Anthropic', 'anthropic'],
        });
        expect(companies.find((c) => c.id === 'openrouter')?.line).toBeUndefined();
    });

    it('leads with what most people connect, apps and AI companies together, then the rest alphabetically', async () => {
        const { catalogApps: apps, companies } = await catalog();
        const keys = rankCatalog(catalogEntries(companies, apps), '').map((e) => e.key);
        expect(keys.slice(0, 4)).toEqual(['automation-gmail', 'automation-slack', 'ai:openai', 'ai:anthropic']);
        expect(keys.slice(-3)).toEqual(['automation-discord', 'automation-github', 'automation-stripe']);
    });

    it('ranks a search across apps and AI companies, and never lists a retired app', async () => {
        const { catalogApps: apps, companies } = await catalog();
        const retired = { ...apps[0], value: 'automation-old-mail', label: 'Old mail', listed: false };
        const entries = catalogEntries(companies, [...apps, retired]);
        expect(rankCatalog(entries, 'anthr')[0].key).toBe('ai:anthropic');
        expect(rankCatalog(entries, 'sheets')[0].key).toBe('automation-google-sheets');
        expect(entries.some((e) => e.key === 'automation-old-mail')).toBe(false);
    });

    it('gives an app the accounts that sign in to it, and an AI company those of its credential types', async () => {
        const { catalogApps: apps, companies } = await catalog();
        const entries = catalogEntries(companies, apps);
        const gmail = { service: { value: 'automation-gmail' }, credential: { credential_type: 'google_gmail_oauth' } };
        const claudePlan = { credential: { credential_type: 'agent_claude_code_oauth' } };
        const key = { credential: { credential_type: 'agent_anthropic' } };
        const accountsOf = catalogAccounts([gmail, claudePlan, key]);
        expect(accountsOf(entries.find((e) => e.key === 'automation-gmail')!)).toEqual([gmail]);
        expect(accountsOf(entries.find((e) => e.key === 'ai:anthropic')!)).toEqual([claudePlan, key]);
        expect(accountsOf(entries.find((e) => e.key === 'automation-slack')!)).toEqual([]);
    });
});

describe('the tabs', () => {
    const held = (source: AccountSource, id: string) => ({ source, credential: { id } });

    it('count every app and AI company only once the apps are read, and each tab’s accounts', () => {
        const bySource = accountsBySource([held('connected', 'a'), held('connected', 'b'), held('shared', 'c')]);
        expect(connectionsTabs(false, { apps: 0, companies: 3, bySource })).toEqual([
            { id: 'all', label: 'All apps', count: undefined },
            { id: 'connected', label: 'Connected', count: 2 },
            { id: 'shared', label: 'Shared with me', count: 1 },
        ]);
        expect(connectionsTabs(true, { apps: 13, companies: 3, bySource }).map((t) => [t.id, t.count])).toEqual([
            ['all', 16],
            ['connected', 2],
            ['organization', undefined],
            ['shared', 1],
        ]);
    });

    it('read the tab an address names, All apps where this workspace shows none such', () => {
        expect(parseConnectionsView('shared', false)).toBe('shared');
        expect(parseConnectionsView('organization', false)).toBe('all');
        expect(parseConnectionsView('organization', true)).toBe('organization');
        expect(parseConnectionsView(null, true)).toBe('all');
    });

    it('open an app’s one account on its page, else the tab that holds them, yours first', () => {
        expect(whereAccountsOpen([held('shared', 'a')])).toEqual({ account: 'a' });
        expect(whereAccountsOpen([held('shared', 'a'), held('connected', 'b')])).toEqual({ view: 'connected' });
        expect(whereAccountsOpen([held('organization', 'a'), held('shared', 'b')])).toEqual({ view: 'organization' });
    });
});
