// What any screen knows of a connected account: an account the platform API lists made into the one Connections shows
// (what keeps it from working in the API's words, what it can be asked and done through), what its page offers to whom,
// what search finds it by, and what deleting it warns of.
import { Connection } from 'noclick';
import { describe, expect, it, vi } from 'vitest';
import { workFixtureClient } from '@/screens/work/fixtures/client';
import { standardAccountNames } from '@/ui/connectionNames';
import { accountPageFacts, accountProblem, filterAccounts } from './accountFacts';
import { accountFromConnection, namingFacts } from './connectionAccount';
import { credentialDeleteMessage } from './deleteWords';
import { ACCOUNTS, connectionView, USED_BY, worldFetch } from './fixtures/world';
import type { AccountCredential, CatalogApp, ConnectedAccount } from './model';

const GMAIL: CatalogApp = { value: 'automation-gmail', label: 'Gmail', acceptedCredentialTypes: ['google_gmail_oauth'], primaryCredentialType: 'google_gmail_oauth' };

/** Every account the fixtures' API lists, as the SDK reads them, and how one becomes an account the page shows. */
async function listed() {
    const client = workFixtureClient(worldFetch({}), { maxRetries: 0 });
    const connections = await Connection.list({ client, includeInAppOnly: true });
    const byId = (id: string) => connections.find((c) => c.id === `credential:${id}`)!;
    const make = (connection: Connection, service?: CatalogApp, changed?: () => void) =>
        accountFromConnection(connection, { service, names: standardAccountNames(namingFacts(connection)), reconnect: () => undefined }, changed);
    return { client, byId, make };
}

describe('an account the API lists', () => {
    it('says what keeps it from working in the API’s words: why it stopped, else its dropped link’s hint', async () => {
        const { byId, make } = await listed();
        const slack = make(byId(ACCOUNTS.slack.id));
        expect(slack.problem).toBe('This Slack account was disconnected.');
        expect(slack.credential.revoked_at).toBe(ACCOUNTS.slack.revoked_at);
        expect(make(byId(ACCOUNTS.discord.id)).problem).toBe('The bot was removed from the server. Add it again.');
        expect(make(byId(ACCOUNTS.gmail.id), GMAIL).problem).toBeUndefined();
        expect(make(byId(ACCOUNTS.notion.id)).source).toBe('shared');
        expect(make(byId(ACCOUNTS.hubspot.id)).source).toBe('organization');
    });

    it('is checked only as an app’s account whose app is known, and renamed only where it was connected in the app', async () => {
        const { client, byId, make } = await listed();
        expect(make(byId(ACCOUNTS.gmail.id), GMAIL).check).toBeTypeOf('function');
        expect(make(byId(ACCOUNTS.gmail.id)).check).toBeUndefined();
        // What the app keeps that is no app's account is never checked, whatever app it's put with.
        expect(make(byId(ACCOUNTS.env.id), GMAIL).check).toBeUndefined();
        expect(make(byId(ACCOUNTS.gmail.id)).rename).toBeTypeOf('function');
        const world = { integrationOf: () => ({ integration: 'gmail', app: 'Gmail' }), team: null, usedBy: () => [] };
        const named = Connection.fromJSON({ ...connectionView(ACCOUNTS.gmail, world), origin: 'api' }, { client });
        expect(make(named).rename).toBeUndefined();
    });

    it('reads the list again after a rename or a delete through it, and says what a delete leaves without it', async () => {
        const { byId, make } = await listed();
        const changed = vi.fn();
        const gmail = make(byId(ACCOUNTS.gmail.id), GMAIL, changed);
        await gmail.rename!('Sales inbox');
        expect(changed).toHaveBeenCalledTimes(1);
        const affected = await gmail.deletes!.preview();
        expect(affected.workflows.map((w) => w.workflow_name)).toEqual(USED_BY[ACCOUNTS.gmail.id].map((w) => w.name));
        expect(changed).toHaveBeenCalledTimes(1);
        await gmail.deletes!.remove();
        expect(changed).toHaveBeenCalledTimes(2);
    });
});

/** An account as a host might list it, `source` saying whose it is. */
function account(source: ConnectedAccount['source'], fields: Partial<ConnectedAccount> = {}, credential: Partial<AccountCredential> = {}): ConnectedAccount {
    return {
        credential: { id: 'cred_1', name: 'Release bot', credential_type: 'github_pat', created_at: '2026-11-03T09:30:00Z', access_type: source === 'connected' ? 'owner' : 'shared', ...credential },
        app: 'GitHub',
        line: 'Release bot',
        source,
        reconnect: () => undefined,
        rename: async () => undefined,
        deletes: { preview: async () => ({ workflows: [], holders: [] }), remove: async () => undefined },
        ...fields,
    };
}

describe('an account’s page', () => {
    const refused = { status: 'done', result: { reachable: false, error: 'Bad credentials' } } as const;

    it('puts Reconnect in one place: beside what’s wrong, beside the refusal, else quietly in the header', () => {
        expect(accountPageFacts(account('connected', { problem: 'Disconnected' }), refused)).toMatchObject({
            reconnectIn: 'problem',
            problemNote: 'Automations that use it stop at this step until it’s reconnected.',
        });
        expect(accountPageFacts(account('connected'), refused)).toMatchObject({ rejected: true, reconnectIn: 'proof', problemNote: null });
        expect(accountPageFacts(account('connected'), { status: 'failed', error: 'Rate limited' })).toMatchObject({ rejected: false, reconnectIn: 'header' });
    });

    it('offers renaming, reconnecting and deleting to its owner alone', () => {
        expect(accountPageFacts(account('connected'))).toMatchObject({ owner: true, canRename: true, canDelete: true });
        const theirs = accountPageFacts(account('shared', { problem: 'Disconnected' }, { shared_by_name: 'Priya Raman' }));
        expect(theirs).toMatchObject({ owner: false, reconnect: undefined, reconnectIn: null, canRename: false, canDelete: false, problemNote: 'Its owner has to reconnect it.' });
        expect(theirs.subtitle).toBe('GitHub · Shared by Priya Raman · Added Nov 3, 2026');
        // Where a host gives no rename (a named connection), there's none to offer.
        expect(accountPageFacts(account('connected', { rename: undefined })).canRename).toBe(false);
    });

    it('takes a refusal this session as what keeps it from working, never an answer that isn’t one', () => {
        expect(accountProblem({ app: 'GitHub' }, refused)).toBe('GitHub turned it down');
        expect(accountProblem({ app: 'GitHub' }, { status: 'done', result: { reachable: null } })).toBeUndefined();
        expect(accountProblem({ app: 'GitHub', problem: 'Disconnected' }, refused)).toBe('Disconnected');
    });
});

describe('finding an account', () => {
    it('finds one by its app’s other names and by who shared it; no search keeps them as they are', () => {
        const claude = account('connected', { app: 'Claude', line: 'Claude (Claude Code)', aliases: ['Anthropic'] }, { id: 'cred_claude' });
        const notion = account('shared', { app: 'Notion', line: 'docs@example.test' }, { id: 'cred_notion', shared_by_name: 'Priya Raman' });
        const list = [claude, notion];
        expect(filterAccounts(list, 'anthropic')).toEqual([claude]);
        expect(filterAccounts(list, 'priya')).toEqual([notion]);
        expect(filterAccounts(list, '  ')).toBe(list);
    });
});

describe('deleting one', () => {
    it('warns of every automation and holder that loses it, and of nothing where nothing does', () => {
        expect(credentialDeleteMessage('Gmail', [], [])).toBeUndefined();
        const flows = Array.from({ length: 6 }, (_, i) => ({ workflow_id: `wf_${i}`, workflow_name: `Flow ${i + 1}` }));
        expect(credentialDeleteMessage('Gmail', flows, [])).toBe(
            '"Gmail" is used by 6 workflows: Flow 1, Flow 2, Flow 3, Flow 4, Flow 5, …. Deleting it will deactivate their triggers and break those nodes until you connect a new credential.'
        );
        const holders = [
            { kind: 'agent', id: 'ag_1', name: 'Inbox helper', used_by: ['Triage'] },
            { kind: 'app', id: 'pr_1', name: 'Support site' },
        ];
        expect(credentialDeleteMessage('Gmail', [], holders)).toBe('Deleting "Gmail" also disconnects the agent "Inbox helper" (used by Triage) and the app "Support site" until it\'s reconnected.');
    });
});
