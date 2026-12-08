// Connections' tabs: every app, then the accounts you can use (yours, your workspace's, shared with you). One table
// the page's tabs and the command palette read, and what the tabs do: their counts, which one an address names, where
// an app's accounts open, what a tab says with none. Free of the DOM, so a native app's tabs work the same.

/** Which tab an account lives on: yours, your workspace's, or shared with you. */
export type AccountSource = 'connected' | 'organization' | 'shared';

export type ConnectionsView = 'all' | AccountSource;

export const CONNECTIONS_VIEWS: readonly {
    id: ConnectionsView;
    label: string;
    /** Other words people use for it, which the command palette matches. */
    keywords: string;
    /** Only in a workspace with members. */
    organization?: boolean;
}[] = [
    { id: 'all', label: 'All apps', keywords: 'apps catalog integrations connect new app browse' },
    { id: 'connected', label: 'Connected', keywords: 'connected accounts my accounts credentials' },
    { id: 'organization', label: 'Workspace', keywords: 'workspace accounts organization team org', organization: true },
    { id: 'shared', label: 'Shared with me', keywords: 'shared accounts' },
];

/** Each tab's name. */
export const CONNECTIONS_VIEW_LABELS = Object.fromEntries(CONNECTIONS_VIEWS.map((v) => [v.id, v.label])) as Record<ConnectionsView, string>;

/** What the page is, under its title. */
export const CONNECTIONS_DESCRIPTION = 'The apps and accounts your agents and automations act through.';

/** The tabs a workspace shows: Workspace only in an organization. */
export function connectionsViews(inOrganization: boolean) {
    return CONNECTIONS_VIEWS.filter((v) => !v.organization || inOrganization);
}

/** The tab an address names (`?view=`), All apps where it names none this workspace shows. */
export function parseConnectionsView(raw: string | null | undefined, inOrganization: boolean): ConnectionsView {
    return connectionsViews(inOrganization).find((v) => v.id === raw)?.id ?? 'all';
}

/** Connections' address for a tab, as `navigateToTab` params: All apps is the page's bare address. */
export function connectionsAddress(view: ConnectionsView): Record<string, string | null> {
    return { view: view === 'all' ? null : view, account: null };
}

/** Every account, by the tab it lives on. */
export function accountsBySource<A extends { source: AccountSource }>(accounts: readonly A[]): Record<AccountSource, A[]> {
    const out: Record<AccountSource, A[]> = { connected: [], organization: [], shared: [] };
    for (const account of accounts) out[account.source].push(account);
    return out;
}

/** The tabs with what each holds: All apps every app and AI company once the apps are read (none until then, so the
 *  count doesn't climb), the others their accounts; none where it holds nothing. */
export function connectionsTabs(
    inOrganization: boolean,
    held: { apps: number; companies: number; bySource: Record<AccountSource, readonly unknown[]> }
): { id: ConnectionsView; label: string; count?: number }[] {
    return connectionsViews(inOrganization).map((v) => ({
        id: v.id,
        label: v.label,
        count: (v.id === 'all' ? (held.apps ? held.apps + held.companies : 0) : held.bySource[v.id].length) || undefined,
    }));
}

/** Where an app's tile opens once you hold accounts with it: the one account's page, else the tab holding them (yours
 *  first), searched for the app. */
export function whereAccountsOpen<A extends { source: AccountSource; credential: { id: string } }>(own: readonly A[]): { account: string } | { view: AccountSource } {
    if (own.length === 1) return { account: own[0].credential.id };
    return { view: own.some((a) => a.source === 'connected') ? 'connected' : own[0].source };
}

/** The search field's placeholder on a tab. */
export function searchPlaceholder(view: ConnectionsView): string {
    return view === 'all' ? 'Search apps' : 'Search accounts';
}

/** What a tab says when nothing matches the search. */
export function noMatchLine(view: ConnectionsView, query: string): string {
    return view === 'all' ? `Nothing matches “${query.trim()}”.` : `No account matches “${query.trim()}”.`;
}

/** What a tab with no accounts says, and the Lucide icon (by its name) beside it; yours offers the catalog. */
export const NO_ACCOUNTS: Record<AccountSource, { icon: 'plug' | 'users' | 'building-2'; title: string; body: string; browse: boolean }> = {
    connected: { icon: 'plug', title: 'No accounts yet', body: 'Connect an app and your agents and automations can act in it.', browse: true },
    shared: { icon: 'users', title: 'Nothing shared with you yet', body: 'When a teammate shares an account with you, it shows up here, ready for your automations.', browse: false },
    organization: { icon: 'building-2', title: 'Nothing shared with your organization', body: 'Accounts shared with everyone in your organization show up here.', browse: false },
};
