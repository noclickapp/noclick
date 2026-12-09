// NoClick set up in Claude Code on the owner's own computer, picked on the agents page for Claude Code with Gmail and
// Linear: the note the arrival leaves, and what /v1 answers of its setup code, for the lab and its tests. `fresh`: no
// prompt copied yet. `waiting`: one copied, its code not used yet. `working`: Claude Code signed in with it, NoClick's
// MCP server not reached yet, Gmail connected and Linear not. `done`: everything in. `lapsed`: its code ran out unused.
import type { ExtraRoutes } from './coordinatorAgent';

type Json = Record<string, unknown>;
export type LocalSetupState = 'fresh' | 'waiting' | 'working' | 'done' | 'lapsed';

export const LOCAL_SETUP_ID = 'ls_claude_code';
/** The code the card made before (kept in this browser), and the one a copy makes. */
export const KEPT_CODE_ID = 'sc_kept';
export const NEW_CODE_ID = 'sc_new';
const PAGE = '/agents/claude-code/gmail-linear';

const APPS = [
    { integration: 'gmail', node_type: 'automation-gmail', label: 'Gmail' },
    { integration: 'linear', node_type: 'automation-linear', label: 'Linear' },
];

/** The note in the thread, as the arrival writes it. */
export function localSetupNote(createdAt: string): Json {
    return {
        role: 'note',
        text: 'Here’s a prompt for Claude Code on your computer: it sets NoClick up there and connects Gmail and Linear.',
        created_at: createdAt,
        data: { setup: { kind: 'local', id: LOCAL_SETUP_ID, source: 'agents', page: PAGE, apps: APPS, client: 'claude-code' } },
    };
}

const minutesFromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

function setupCode(id: string, state: LocalSetupState): Json {
    const redeemed = state === 'working' || state === 'done';
    return {
        object: 'setup_code',
        id,
        key_name: 'Claude Code on your computer',
        source: 'agents',
        page: PAGE,
        status: state === 'lapsed' ? 'expired' : redeemed ? 'used' : 'waiting',
        created_at: minutesFromNow(-4),
        expires_at: minutesFromNow(state === 'lapsed' ? -1 : 26),
        redeemed_at: redeemed ? minutesFromNow(-2) : null,
        mcp_reached_at: state === 'done' ? minutesFromNow(-1) : null,
        connected_at: state === 'done' ? minutesFromNow(-1) : null,
        first_operation_at: null,
    };
}

const INTEGRATIONS: Json[] = [
    { object: 'integration', name: 'gmail', label: 'Gmail', kind: 'app', credential_types: ['gmail_oauth'], operation_count: 24, account_free_operation_count: 0, events: [] },
    { object: 'integration', name: 'linear', label: 'Linear', kind: 'app', credential_types: ['linear_oauth'], operation_count: 31, account_free_operation_count: 0, events: [] },
];

const LINEAR: Json = {
    object: 'connection', id: 'linear', name: 'linear', integration: 'linear', credential_type: 'linear_oauth', status: 'connected', connected: true,
    origin: 'api', access: 'owner', account: 'maya@morrowbakery.test', created_at: minutesFromNow(-1), connected_at: minutesFromNow(-1),
};

const list = (data: Json[]) => Response.json({ object: 'list', data, next_cursor: null });

/** The code a copy makes, and what each copy asked for (a test reads it). */
export const NEW_CODE = 'nc_setup_Wq3vT8xLm2Kp9Rz4Yb7Nc1Dh';
export const codesAskedFor: unknown[] = [];

/** What /v1 answers of the setup's code, and the apps it connects (`connections`: the account's as the lab lists them,
 *  with Linear's once everything's in). */
export function localSetupRoutes(state: LocalSetupState, connections: Json[]): ExtraRoutes {
    return (method, path, query, body) => {
        if (method === 'POST' && path === '/v1/cli/setup_codes') {
            codesAskedFor.push(body);
            return Response.json({ ...setupCode(NEW_CODE_ID, 'waiting'), code: NEW_CODE }, { status: 201 });
        }
        if (method !== 'GET') return undefined;
        if (path === `/v1/cli/setup_codes/${KEPT_CODE_ID}`) return Response.json(setupCode(KEPT_CODE_ID, state));
        if (path === `/v1/cli/setup_codes/${NEW_CODE_ID}`) return Response.json(setupCode(NEW_CODE_ID, 'waiting'));
        if (path === '/v1/integrations' && query.get('kind') === 'app') return list(INTEGRATIONS);
        if (path === '/v1/connections' && state === 'done') return list([...connections, LINEAR]);
        return undefined;
    };
}

/** What this browser keeps of the card's code: the one copied before, past `fresh`. */
export function keepLabCode(state: LocalSetupState, key: string): void {
    try {
        if (state === 'fresh') localStorage.removeItem(key + LOCAL_SETUP_ID);
        else localStorage.setItem(key + LOCAL_SETUP_ID, KEPT_CODE_ID);
    } catch {
        // No storage: every scene shows the card as it is before a copy.
    }
}
