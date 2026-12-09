// The setup page's world, for its lab and its tests: the agents page for Claude Code with Gmail and Linear, opened
// signed out (a start code, which makes the visitor's account) or signed in (the account's own setup code), and what the
// API answers of its code as it goes. `fresh`: no prompt copied yet. `waiting`: one copied, its code not used yet.
// `working`: Claude Code used it, NoClick's MCP server not reached yet, Gmail connected and Linear not. `done`:
// everything in (and, signed out, the account still to claim). `lapsed`: its code ran out unused.
import type { NoClick } from 'noclick';
import type { LocalSetupRef } from '@/lib/agentThread/thread';
import { KEPT_CODE } from '@/screens/chat/cards/localSetup';
import { workFixtureClient } from '@/screens/work/fixtures/client';

type Json = Record<string, unknown>;
export type SetupState = 'fresh' | 'waiting' | 'working' | 'done' | 'lapsed';
export type SetupSide = 'start' | 'setup';

export const API = 'https://api.noclick.test';
const PAGE = '/agents/claude-code/gmail-linear';

export const SETUP: LocalSetupRef = {
    kind: 'local',
    id: `page:${PAGE}`,
    source: 'agents',
    page: PAGE,
    apps: [
        { integration: 'gmail', node_type: 'automation-gmail', label: 'Gmail' },
        { integration: 'linear', node_type: 'automation-linear', label: 'Linear' },
    ],
    client: 'claude-code',
};

/** The code each side made before (kept in this browser), and the one a copy makes. */
export const KEPT = { start: 'nc_start_K3ptK3ptK3ptK3ptK3ptK3pt', setup: 'sc_kept' } as const;
export const NEW_START = 'nc_start_Wq3vT8xLm2Kp9Rz4Yb7Nc1Dh';
export const NEW_SETUP = 'nc_setup_Wq3vT8xLm2Kp9Rz4Yb7Nc1Dh';

/** What each request asked for, in order (a test reads it). */
export const asked: { method: string; path: string; code: string | null; body: unknown }[] = [];

const minutesFromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

function progress(state: SetupState): Json {
    const used = state === 'working' || state === 'done';
    return {
        status: state === 'lapsed' ? 'expired' : used ? 'used' : 'waiting',
        created_at: minutesFromNow(-4),
        expires_at: minutesFromNow(state === 'lapsed' ? -1 : 26),
        redeemed_at: used ? minutesFromNow(-2) : null,
        mcp_reached_at: state === 'done' ? minutesFromNow(-1) : null,
        connected_at: used ? minutesFromNow(-1) : null,
        first_operation_at: null,
    };
}

function startCode(id: string, state: SetupState, claimed: boolean): Json {
    const used = state === 'working' || state === 'done';
    return {
        object: 'start_code',
        id,
        source: 'agents',
        page: PAGE,
        harness: 'claude-code',
        agent: 'Claude Code',
        apps: [
            { integration: 'gmail', connected: used },
            { integration: 'linear', connected: state === 'done' },
        ],
        ...progress(state),
        claimed_at: claimed ? minutesFromNow(0) : null,
    };
}

function setupCode(id: string, state: SetupState): Json {
    return { object: 'setup_code', id, key_name: 'Claude Code on your computer', source: 'agents', page: PAGE, ...progress(state) };
}

function connection(integration: string): Json {
    return {
        object: 'connection', id: integration, name: integration, integration, credential_type: `${integration}_oauth`, status: 'connected',
        connected: true, origin: 'api', access: 'owner', account: 'maya@morrowbakery.test', created_at: minutesFromNow(-1), connected_at: minutesFromNow(-1),
    };
}

const answer = (body: Json, status = 200) => Promise.resolve(Response.json(body, { status }));

/** The API a start code's page talks to, answering as `state` has it; the code a copy makes waits to be used. */
export function startCodeFetch(state: SetupState): typeof fetch {
    let claimed = false;
    return async (input, init) => {
        const request = new Request(input, init);
        const url = new URL(request.url);
        const code = request.headers.get('NoClick-Start-Code');
        const body = request.method === 'GET' ? null : await request.json().catch(() => null);
        asked.push({ method: request.method, path: url.pathname, code, body });
        if (request.method === 'POST' && url.pathname === '/v1/public/start_codes') {
            return answer({ ...startCode('stc_new', 'waiting', false), code: NEW_START }, 201);
        }
        if (url.pathname === '/v1/public/start_codes/current') {
            if (code === KEPT.start) return answer(startCode('stc_kept', state, claimed));
            if (code === NEW_START) return answer(startCode('stc_new', 'waiting', false));
            return answer({ error: { type: 'not_found', message: 'No such start code.' } }, 404);
        }
        if (url.pathname === '/v1/public/start_codes/current/claim') {
            return answer({ object: 'owner_email', status: 'code_sent', email: (body as Json).email, expires_in_minutes: 15 });
        }
        if (url.pathname === '/v1/public/start_codes/current/claim/confirm') {
            if ((body as Json).code !== '482913') return answer({ error: { type: 'invalid_request', message: 'That code isn’t right. Check the email and try again.' } }, 400);
            claimed = true;
            return answer({ object: 'owner_email', status: 'added', email: 'maya@morrowbakery.test', merged: false, credit_usd: 2 });
        }
        return answer({ error: { type: 'not_found', message: `No ${request.method} ${url.pathname} here.` } }, 404);
    };
}

/** The signed-in account's client, answering its setup code and connections as `state` has them. */
export function setupCodeClient(state: SetupState): NoClick {
    const answers: typeof window.fetch = async (input, init) => {
        const request = new Request(input, init);
        const url = new URL(request.url);
        const body = request.method === 'GET' ? null : await request.json().catch(() => null);
        asked.push({ method: request.method, path: url.pathname, code: null, body });
        if (request.method === 'POST' && url.pathname === '/v1/cli/setup_codes') return answer({ ...setupCode('sc_new', 'waiting'), code: NEW_SETUP }, 201);
        if (url.pathname === `/v1/cli/setup_codes/${KEPT.setup}`) return answer(setupCode(KEPT.setup, state));
        if (url.pathname === '/v1/cli/setup_codes/sc_new') return answer(setupCode('sc_new', 'waiting'));
        if (url.pathname === '/v1/connections') {
            const held = state === 'done' ? ['gmail', 'linear'] : state === 'working' ? ['gmail'] : [];
            return answer({ object: 'list', data: held.map(connection), next_cursor: null });
        }
        return answer({ error: { type: 'not_found', message: `No ${request.method} ${url.pathname} here.` } }, 404);
    };
    return workFixtureClient(answers);
}

/** What this browser keeps of the page's code: the one copied before, past `fresh`. */
export function keepCode(state: SetupState, side: SetupSide): void {
    try {
        if (state === 'fresh') localStorage.removeItem(KEPT_CODE + SETUP.id);
        else localStorage.setItem(KEPT_CODE + SETUP.id, KEPT[side]);
    } catch {
        // No storage: every scene shows the page as it is before a copy.
    }
}

/** What a start code's page is told of the offer. */
export const START_TERMS = {
    developer_terms: 'https://noclick.test/legal/developer-terms',
    acceptable_use: 'https://noclick.test/legal/acceptable-use',
};
