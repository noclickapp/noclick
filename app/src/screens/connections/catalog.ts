// Connections' catalog: every app and AI company in one list, the popular ones first, then alphabetical, a search
// ranking them together; which of your accounts each holds and what its tile says; and the catalog as the platform
// API's integrations make it. Free of the DOM, so a native app lists the same catalog.
import type { IntegrationInfo } from 'noclick';
import { scoreFields } from '@/lib/fuzzyRank';
import { integrationNodeType } from '@/ui/connectionNames';
import type { CatalogApp } from './model';

// What most people connect first leads the catalog, the AI companies agents run on among the apps (`ai:` + company
// id); the rest follow alphabetically.
export const POPULAR: readonly string[] = [
    'automation-gmail',
    'automation-slack',
    'ai:openai',
    'ai:anthropic',
    'automation-github-rest',
    'automation-google-calendar',
    'automation-notion',
    'automation-google-sheets',
    'automation-outlook',
    'automation-whatsapp',
    'automation-linear',
    'automation-hubspot',
    'automation-google-drive',
    'automation-airtable',
    'ai:gemini',
    'ai:openrouter',
];

/** An AI company in the catalog, among the apps (whoever draws it adds its mark). */
export interface CatalogCompany {
    /** What it's known by in the catalog's ranking (`ai:<id>`). */
    id: string;
    title: string;
    /** The line under its name before anything is connected (the subscription it signs in with). */
    line?: string;
    /** Every credential type that counts as one of its accounts. */
    credentialTypes: string[];
    /** What search finds it by. */
    searchFields: string[];
}

/** One tile of the catalog: an AI company or an app, with what it's ranked and searched by. */
export type CatalogEntry<C extends CatalogCompany = CatalogCompany, A extends CatalogApp = CatalogApp> = { key: string; title: string; fields: string[] } & (
    | { company: C }
    | { app: A }
);

/** Every AI company and every listed app (a retired one is left out), as the catalog's entries. */
export function catalogEntries<C extends CatalogCompany, A extends CatalogApp>(companies: readonly C[], apps: readonly A[]): CatalogEntry<C, A>[] {
    return [
        ...companies.map((company) => ({ key: `ai:${company.id}`, title: company.title, fields: company.searchFields, company })),
        ...apps.filter((app) => app.listed !== false).map((app) => ({ key: app.value, title: app.label, fields: [app.label, app.acceptedCredentialTypes.join(' ')], app })),
    ];
}

/** The entries as the catalog shows them: ranked by how well they match `query`, else the popular ones first and the
 *  rest alphabetical. */
export function rankCatalog<E extends { key: string; title: string; fields: string[] }>(entries: readonly E[], query: string): E[] {
    const q = query.trim();
    if (q) {
        return entries
            .map((entry) => ({ entry, score: scoreFields(q, entry.fields) }))
            .filter((x) => x.score !== null)
            .sort((a, b) => (a.score as number) - (b.score as number))
            .map((x) => x.entry);
    }
    const rank = (entry: E) => {
        const i = POPULAR.indexOf(entry.key);
        return i === -1 ? POPULAR.length : i;
    };
    return [...entries].sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title));
}

/** Which of `accounts` an entry holds: an app's are those that sign in to it, an AI company's those of its credential
 *  types. */
export function catalogAccounts<A extends { service?: { value: string }; credential: { credential_type: string } }>(
    accounts: readonly A[]
): (entry: CatalogEntry<CatalogCompany, CatalogApp>) => A[] {
    const byApp = new Map<string, A[]>();
    for (const account of accounts) {
        if (account.service) byApp.set(account.service.value, [...(byApp.get(account.service.value) ?? []), account]);
    }
    return (entry) => ('company' in entry ? accounts.filter((a) => entry.company.credentialTypes.includes(a.credential.credential_type)) : (byApp.get(entry.app.value) ?? []));
}

/** What a catalog tile says of what you hold with it. Connect always adds an account, a second Gmail as easily as the
 *  first; once you have one, the rest of the tile opens it. */
export interface CatalogTileWords {
    /** How many of your accounts it holds. */
    connected: number;
    /** One of them needs reconnecting. */
    broken: boolean;
    /** The line under its name: what you hold with it, else the idle line (none where it has none). */
    detail: string | undefined;
    /** What the tile itself does, read aloud. */
    label: string;
    /** What its Connect button does, read aloud. */
    connectLabel: string;
}

/** The tile of `title`, holding `accounts` (each with what keeps it from working, if anything); `idle` is its line
 *  before anything is connected (an AI company's subscription). */
export function catalogTileWords(title: string, accounts: readonly { problem?: string }[], idle?: string): CatalogTileWords {
    const connected = accounts.length;
    const broken = accounts.some((a) => a.problem);
    return {
        connected,
        broken,
        detail: !connected ? idle : broken ? 'Needs reconnecting' : connected === 1 ? 'Connected' : `${connected} accounts`,
        label: connected ? `${title}: open your ${connected === 1 ? 'account' : 'accounts'}` : `Connect ${title}`,
        connectLabel: connected ? `Connect another ${title} account` : `Connect ${title}`,
    };
}

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** An integration's name in words, where it has no label of its own: `google_sheets` is "Google sheets". */
export function integrationWords(name: string): string {
    return sentence(name.replace(/[_-]+/g, ' ').trim());
}

/** The integration a catalog app is, by the platform API's name for it: `automation-google-sheets` is `google_sheets`. */
export function appIntegration(app: Pick<CatalogApp, 'value'>): string {
    return app.value.replace(/^automation-/, '').replace(/-/g, '_');
}

/** The apps whose accounts connect at a connect page, from the integrations the platform API lists: each named as it
 *  names them (one only bought, a phone number, is left out). */
export function catalogApps(integrations: readonly IntegrationInfo[]): CatalogApp[] {
    return integrations
        .filter((i) => i.credentialTypes.length > 0 && i.connectWith.some((way) => way !== 'purchase'))
        .map((i) => ({
            value: integrationNodeType(i.name),
            label: i.label ?? integrationWords(i.name),
            acceptedCredentialTypes: i.credentialTypes,
            primaryCredentialType: i.credentialTypes[0],
            listed: true,
        }));
}

/** The AI companies, from the model providers the platform API knows, one entry each. */
export function catalogCompanies(integrations: readonly IntegrationInfo[]): CatalogCompany[] {
    return integrations
        .filter((i) => i.credentialTypes.length > 0)
        .map((i) => {
            const title = i.label ?? integrationWords(i.name);
            return { id: i.name, title, line: i.subscription ? 'Plan or API key' : undefined, credentialTypes: i.credentialTypes, searchFields: [title, i.name] };
        });
}

/** "Use NoClick from your AI apps", under the catalog: the MCP clients it leads with, by their keys in `MCP_CLIENTS`. */
export const FEATURED_MCP_CLIENTS: readonly string[] = ['claude', 'chatgpt', 'claude-code', 'cursor', 'codex'];

export const USE_NOCLICK_ELSEWHERE = {
    title: 'Use NoClick from your AI apps',
    body: 'Build and run your automations from any MCP client. It signs in to NoClick the first time it connects.',
    /** What its guide says under its title, for NoClick's own MCP server. */
    intro: 'Build automations, agents, apps and more on NoClick from Claude, ChatGPT, Cursor and other MCP clients.',
} as const;
