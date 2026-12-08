// An account the platform API lists (`GET /v1/connections`), as Connections shows it and acts on it: what keeps it from
// working in that API's words, the automations it names with it, and its check, rename and delete through its
// connection. Free of the DOM: whoever keeps a copy of the list says how it's read again after a change (`changed`).
import type { Connection } from 'noclick';
import type { WorkflowRef } from '@/screens/resources/files';
import type { AccountNames } from '@/ui/connectionNames';
import type { Affected, DeletesThrough } from './deleteWords';
import { accountSource, type AccountCredential, type CatalogApp, type ConnectedAccount } from './model';
import type { ProbeAsk } from './probe';

/** Why an account stopped working, as the API says it. */
export interface Disconnected {
    message: string;
    since: string | null;
}

export function disconnectedOf(connection: Connection): Disconnected | null {
    const raw = connection.raw.disconnected;
    if (!raw || typeof raw !== 'object') return null;
    const said = raw as Record<string, unknown>;
    return { message: String(said.message), since: typeof said.since === 'string' ? said.since : null };
}

/** The account a connection is: an account connected in the app is `credential:<id>`, a named connection its own id. */
export const credentialIdOf = (connection: Connection): string => connection.id.replace(/^credential:/, '');

/** An account the API lists, in the shape the page's parts read. */
export function credentialOf(connection: Connection, disconnected: Disconnected | null = disconnectedOf(connection)): AccountCredential {
    const shared = connection.shared;
    const health = connection.health;
    const movedFrom = connection.raw.moved_from;
    return {
        id: credentialIdOf(connection),
        name: connection.name,
        credential_type: connection.credentialType ?? '',
        metadata: movedFrom ? { moved_from: movedFrom } : {},
        created_at: String(connection.raw.created_at),
        updated_at: String(connection.raw.updated_at),
        access_type: !shared ? 'owner' : shared.with === 'workspace' ? 'shared_org' : 'shared',
        shared_by_name: shared?.byName ?? null,
        shared_by_email: shared?.byEmail ?? null,
        organization_id: connection.organizationId,
        revoked_at: disconnected ? disconnected.since : null,
        connection_healthy: health?.healthy ?? null,
        connection_hint: health?.hint ?? null,
    };
}

/** The facts a namer reads of a connection: its type, integration, name, the account it reaches and when it connected. */
export function namingFacts(connection: Connection) {
    return {
        credentialType: connection.credentialType ?? '',
        integration: connection.integration,
        name: connection.name,
        account: connection.account,
        connectedAt: String(connection.raw.connected_at ?? connection.raw.created_at),
    };
}

/** The automations that use it, as the API names them with the account. */
export const workflowsOf = (connection: Connection): WorkflowRef[] =>
    connection.usedBy.filter((h) => h.kind === 'workflow').map((h) => ({ id: h.id, name: h.name, marks: h.marks }));

/** What keeps it from working, in the API's words: why it stopped, else its dropped link's hint. */
export function connectionProblem(connection: Connection, disconnected: Disconnected | null = disconnectedOf(connection)): string | undefined {
    const health = connection.health;
    return disconnected?.message ?? (health && !health.healthy ? health.hint || 'The connection dropped' : undefined);
}

/** Its check: the connection's verify, answered in the provider's words. */
export function verifyAsk(connection: Connection): ProbeAsk {
    return async () => {
        const verified = await connection.verify();
        if (!verified) return { reachable: null, samples: [] };
        return {
            reachable: verified.reachable,
            samples: verified.samples as { label: string; value?: string | null }[],
            noun: verified.noun ?? undefined,
            total: verified.total,
            account_label: verified.accountLabel,
            proves: verified.proves ?? undefined,
            error: verified.error,
            hint: verified.hint,
        };
    };
}

// What the API calls each kind of holder, as a person does (its delete preview's words).
const NOUNS: Record<string, string> = { project: 'app', mcp_server: 'MCP server', phone_number: 'number' };

/** What loses it if it's deleted, from the connection as read. */
export function affectedOf(connection: Connection): Affected {
    return {
        workflows: connection.usedBy.filter((h) => h.kind === 'workflow').map((h) => ({ workflow_id: h.id, workflow_name: h.name })),
        holders: connection.usedBy.filter((h) => h.kind !== 'workflow').map((h) => ({ kind: NOUNS[h.kind] ?? h.kind.replace(/_/g, ' '), id: h.id, name: h.name })),
    };
}

/** Deleting it: what loses it, read again as a delete is asked about, and the delete itself; `changed` once it's gone. */
export function connectionDeletes(connection: Connection, changed?: () => void): DeletesThrough {
    return {
        preview: async () => affectedOf(await connection.refresh()),
        remove: async () => {
            await connection.delete();
            changed?.();
        },
    };
}

/** Renames it; `changed` once it took. */
export async function renameConnection(connection: Connection, name: string, changed?: () => void): Promise<void> {
    await connection.rename(name);
    changed?.();
}

/** What an account the API lists is besides what the API says: its catalog app, how it's named, how it's connected again. */
export interface AccountMaking {
    service?: CatalogApp;
    names: AccountNames;
    reconnect: () => void;
}

/** One account the API lists, as the page shows it; `changed` runs after a rename or delete through it. It's checked
 *  only where its app is known (the provider is asked through that app's evidence) and it's an app's account, never
 *  what the app keeps besides (`inAppOnly`), and renamed only when connected in the app: a named connection's name is
 *  how code finds it. */
export function accountFromConnection(connection: Connection, { service, names, reconnect }: AccountMaking, changed?: () => void): ConnectedAccount {
    const disconnected = disconnectedOf(connection);
    const credential = credentialOf(connection, disconnected);
    return {
        credential,
        service,
        app: service?.label ?? names.app,
        line: names.line,
        aliases: names.aliases,
        source: accountSource(credential),
        problem: connectionProblem(connection, disconnected),
        connection,
        usedBy: workflowsOf(connection),
        check: service && !connection.inAppOnly ? verifyAsk(connection) : undefined,
        rename: connection.origin === 'app' ? (name) => renameConnection(connection, name, changed) : undefined,
        deletes: connectionDeletes(connection, changed),
        reconnect,
    };
}
