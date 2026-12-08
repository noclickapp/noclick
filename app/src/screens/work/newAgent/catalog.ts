// What an agent can run on, read once for every Work view that picks it: the harnesses (GET /v1/harnesses, with each
// one's efforts, speeds and whether NoClick's key runs it), their models, and the AI accounts the account holds (its
// model connections). Cached per client; a connect elsewhere reads the accounts again with `rereadAccounts`, and so
// does the backend's frame when a connection's sign-in lands or its link lapses.
import { useMemo } from 'react';
import { Lock, PenLine, ShieldOff, Sparkles, type LucideIcon } from 'lucide-react';
import { Agent, Connection, type HarnessInfo, type HarnessModel, type PermissionMode } from 'noclick';
import { invalidateV1 } from '@/sdk/useV1';
import { useWorkV1 } from '../agents/reads';
import { useWorkFrames } from '@/sdk/live';
import { accountsOf, type ModelAccount } from './accounts';
import { listedModel, modelParts } from './catalogModel';

export * from './catalogModel';

export function useHarnesses() {
    return useWorkV1('work:harnesses', (client) => Agent.harnesses({ client }));
}

/** A harness's models, its default first: the first page, or those matching `search`. */
export function useHarnessModels(harness: HarnessInfo | undefined, search = '') {
    return useWorkV1(harness ? `work:models:${harness.name}:${search.trim().toLowerCase()}` : null, () => harness!.models({ search: search.trim() || undefined, limit: 50 }));
}

/** The ways to a pick's model (each id that runs it, the pick's own first), read from its harness's list by the model
 *  they share (`canonical`); on OpenCode, a free model of Zen's own tier among them, which runs with no account; and
 *  the funds the pick's own model needs on NoClick's key (`needsFunds`: a costly one's, else null). */
export function useModelRoutes(harness: HarnessInfo | undefined, model: string): { routes: string[]; free: { id: string; name: string } | null; needsFunds: number | null; outputUsdPerMillion: number | null } {
    // Its name without its version's last part finds every spelling of it ("claude-sonnet-5.5", "claude-sonnet-5-5").
    const term = (model.split('/').at(-1) ?? model).replace(/[-.]\d+$/, '');
    const found = useWorkV1(harness && model ? `work:routes:${harness.name}:${model}` : null, () => harness!.models({ search: term, limit: 50 }));
    return useMemo(() => {
        const rows = found.data ?? [];
        const own = rows.find((m) => m.id === model);
        const same = own ? rows.filter((m) => m.canonical === own.canonical) : [];
        const zen = harness?.name === 'opencode' ? same.find((m) => m.route === 'opencode' && modelParts(m.label, m.id).free) : undefined;
        return {
            routes: [model, ...same.map((m) => m.id).filter((id) => id !== model)],
            free: zen ? { id: zen.id, name: modelParts(zen.label, zen.id).name } : null,
            needsFunds: own?.noclickKey?.needsFundsUsd ?? null,
            outputUsdPerMillion: own?.noclickKey?.outputUsdPerMillion ?? null,
        };
    }, [found.data, model, harness?.name]);
}

/** A search over every harness's models at once. */
export function useModelSearch(harnesses: readonly HarnessInfo[] | undefined, search: string) {
    const q = search.trim().toLowerCase();
    return useWorkV1(harnesses && q ? `work:models:search:${q}` : null, async () => {
        const lists = await Promise.all(harnesses!.map(async (h) => (await h.models({ search: q, limit: 20 })).map((m) => ({ harness: h.name, model: m }))));
        return lists.flat();
    });
}

const CONNECTIONS_KEY = 'work:connections';

/** The account's connections, read again whenever one moves (a sign-in landing, a link lapsing, one removed). */
export function useConnections() {
    useWorkFrames('platform:resource', (frame) => {
        if (frame.kind === 'connection') rereadAccounts();
    });
    return useWorkV1(CONNECTIONS_KEY, (client) => Connection.list({ client }));
}

/** The model connections the account holds, as accounts, with the model providers' names and labels. */
export function useModelAccounts(): { accounts: ModelAccount[] | undefined; labels: ReadonlyMap<string, string>; error: unknown } {
    const connections = useConnections();
    const providers = useWorkV1('work:integrations:model', (client) => Connection.integrations(undefined, { client, kind: 'model' }));
    return useMemo(() => {
        const labels = new Map((providers.data ?? []).map((i) => [i.name, i.label ?? i.name]));
        const names = new Set(labels.keys());
        return {
            accounts: connections.data && providers.data ? accountsOf(connections.data, names, labels) : undefined,
            labels,
            error: connections.error ?? providers.error,
        };
    }, [connections.data, connections.error, providers.data, providers.error]);
}

export const rereadAccounts = () => invalidateV1(CONNECTIONS_KEY);

/** `id`'s row in `harness`'s list: its first page, else a search by the id (a long list's model past that page, or
 *  one the list names by an alias). */
export function useListedModel(harness: HarnessInfo | undefined, id: string): HarnessModel | undefined {
    const first = useHarnessModels(harness);
    const onPage = listedModel(first.data, id);
    const searched = useHarnessModels(first.data && !onPage && id ? harness : undefined, id);
    return onPage ?? listedModel(searched.data, id);
}

/** Each permission mode's icon, as t3code draws them. */
export const PERMISSION_ICON: Record<PermissionMode, LucideIcon> = { 'approval-required': Lock, 'auto-accept-edits': PenLine, auto: Sparkles, 'full-access': ShieldOff };

