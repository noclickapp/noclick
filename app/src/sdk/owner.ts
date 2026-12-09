// The account's own read, and the /v1 routes only its signed-in owner may call (keys, changing the account, the object
// resolver, the card onboarding session, asking for machines), typed once as the screens read them: each goes through
// the SDK's own method, its answer as the route gives it. A key calling an owner-only one gets 403 `permission_denied`.
//
// `GET /v1/account` answers the signed-in owner and one of the account's own secret keys acting for the account. A key
// reads a closed list of fields, the ones not marked "the owner's view only" below.
import { Account, Card, ConnectedApp, Key, Machine } from 'noclick';
import type { CardProgramStatus, NoClick, Page } from 'noclick';

export interface AccountCounts {
    /** The owner's view only. */
    keys_active?: number;
    /** The owner's view only. */
    keys_used?: number;
    users_active: number;
    users_suspended: number;
    agents: number;
    operations_total: number;
    operations_running: number;
    operations_held: number;
    operations_failed_24h: number;
    /** The owner's view only. */
    human_requests_awaiting_you?: number;
    channels_open: number;
    sandboxes_live: number;
    inboxes: number;
    phone_numbers: number;
    /** Webhook endpoints, the account's and its users'. */
    webhooks: number;
    /** Hosted MCP servers, the account's and its users'. */
    mcp_servers: number;
    /** Designed, not built yet: counted once each kind ships. */
    apps?: number;
    databases?: number;
    buckets?: number;
    domains?: number;
    repos?: number;
    cards?: number;
    browser_profiles?: number;
    machines?: number;
    volumes?: number;
    dicts?: number;
    queues?: number;
    secrets?: number;
}

export interface AccountView {
    object: 'account';
    /** The NoClick account itself (its owner's sign-in), not one of its users. */
    id: string;
    /** The owner's view only. */
    email?: string | null;
    plan: { tier: string };
    /** `remaining_usd` null = unknown (or `unlimited`), never 0. `funds_usd` is the part of it the account added (not
     *  its plan's included usage): what a purchase, or an agent on a costly model on NoClick's key, needs.
     *  `credit_usd` is the part that's NoClick's credit (the one every account starts with, friends' rewards). */
    balance: { remaining_usd: number | null; funds_usd?: number | null; credit_usd?: number | null; purchase_floor_usd?: number; resets_at: string | null; unlimited?: boolean };
    month: { period_start: string; resets_at: string; spent_usd: number };
    /** The owner's view only: the account's monthly spending cap (`cap_usd` null while none is set; where one is, what
     *  its billing period spent and whether it's `reached`) and who set it last. Null when it can't be read now. */
    spend_cap?: SpendCapView | null;
    counts: AccountCounts;
    limits: {
        sandboxes_live_max: number;
        background_execs_max: number;
        inboxes_max: number;
        human_emails_per_day: number;
        human_emails_used_24h: number;
        inbox_replies_per_day: number;
        webhooks_max: number;
    };
    features: { phone_numbers: boolean };
    /** The region new sandboxes and agents take when a call names none (null: wherever NoClick has capacity). */
    default_region: string | null;
    /** What a paused user is told when `pause_spending` names no message (null: each pause says). */
    spending_paused: PausedSpendingDefault | null;
    /** The owner's view only: the key the signed-in owner's calls are billed and logged under. */
    console_key_id?: string;
    meta: {
        /** What a key with every scope (`*`) holds: what Full access is built from. */
        scopes: string[];
        /** The scopes a key holds only when it names them, never part of Full access (absent from an older server). */
        explicit_scopes?: string[];
        session_scopes: string[];
        operation_kinds: string[];
        operation_statuses: string[];
        error_types: { type: string; status: number }[];
        mcp_tools: string[];
    };
}

/** The account's monthly spending cap, as `/v1/account` and `/v1/usage/limits` answer it. */
export interface SpendCapView {
    object: 'spend_cap';
    cap_usd: number | null;
    spent_usd?: number;
    period_start?: string;
    resets_at?: string;
    reached?: boolean;
    set_by?: Record<string, unknown> | null;
}

/** The account's default for a paused user's message and button. */
export interface PausedSpendingDefault {
    message: string | null;
    action: { label: string; url: string } | null;
}

/** Something the owner made public that a publishable key may call: a shared agent's page (workflows' endpoints register the same way). */
export interface PublicEndpoint {
    object: 'public_endpoint';
    kind: string;
    id: string;
    /** Null once it stopped being public (a key still lists it). */
    name: string | null;
    url: string | null;
    user_id: string | null;
    /** On a key's view: whether it's still public. */
    public?: boolean;
}

export interface KeyView {
    object: 'key';
    id: string;
    kind: 'api' | 'console' | 'publishable';
    /** A secret key (`nk_live_`) acts for the account; a publishable one (`nk_pub_`) only calls its public endpoints. */
    type: 'secret' | 'publishable';
    name: string;
    key_prefix: string;
    scopes: string[];
    spend_cap_usd_per_month: number | null;
    user_id: string | null;
    created_at: string;
    last_used_at: string | null;
    expires_at: string | null;
    revoked_at: string | null;
    spent_usd_this_month?: number;
    /** Only on a secret key's create response; never shown again. */
    raw_key?: string;
    /** A publishable key's own: the key in full (it isn't a secret) and what it may call. */
    publishable_key?: string;
    public_endpoints?: PublicEndpoint[];
    per_visitor_limit_per_minute?: number;
    allowed_origins?: string[];
}

/** What a publishable key may call, as the create and update routes take it. */
export interface PublicAccessInput {
    public_endpoints?: { kind: string; id: string }[];
    per_visitor_limit_per_minute?: number;
    allowed_origins?: string[];
}

export interface CreateKeyInput extends PublicAccessInput {
    name: string;
    type?: 'secret' | 'publishable';
    /** A secret key's; a publishable key has none. */
    scopes?: string[];
    spend_cap_usd_per_month?: number | null;
    user_id?: string | null;
    /** ISO time in the future. */
    expires_at?: string | null;
}

/** `null` cap removes it; an absent field is left alone. */
export interface UpdateKeyInput extends PublicAccessInput {
    name?: string;
    spend_cap_usd_per_month?: number | null;
}

export type ObjectType =
    | 'operation'
    | 'agent'
    | 'user'
    | 'human_request'
    | 'connection'
    | 'credential'
    | 'channel'
    | 'inbox'
    | 'sandbox'
    | 'phone_number'
    | 'workspace'
    | 'webhook'
    | 'secret'
    | 'dict'
    | 'queue'
    | 'volume'
    | 'bucket'
    | 'mcp_server'
    | 'key'
    | 'legacy_key';

export interface ObjectRef {
    object: 'object_ref';
    type: ObjectType;
    id: string;
    user_id: string | null;
}

// Owner routes are account-level: they never carry a user header.
const account = { user: null } as const;

export async function getAccount(client: NoClick, signal?: AbortSignal): Promise<AccountView> {
    return (await Account.get({ client, signal })).raw as unknown as AccountView;
}

/** Changes only the fields sent; `default_region: null` clears it, `spending_paused: null` the default, and
 *  `spend_cap_usd: null` the monthly spending cap (whole dollars; only the signed-in owner sets, raises or removes it). */
export async function updateAccount(
    client: NoClick,
    input: { default_region?: string | null; spending_paused?: PausedSpendingDefault | null; spend_cap_usd?: number | null }
): Promise<AccountView> {
    const changes = {
        ...('default_region' in input ? { defaultRegion: input.default_region } : {}),
        ...('spending_paused' in input ? { spendingPaused: input.spending_paused } : {}),
        ...('spend_cap_usd' in input ? { spendCapUsd: input.spend_cap_usd } : {}),
    };
    return (await Account.update(changes, { client })).raw as unknown as AccountView;
}

export async function listKeys(
    client: NoClick,
    options: { status?: 'active' | 'revoked' | 'all'; cursor?: string | null; limit?: number } = {}
): Promise<Page<KeyView>> {
    const page = await Key.listPage({ client, status: options.status, cursor: options.cursor ?? undefined, limit: options.limit });
    return { data: page.data.map(keyView), nextCursor: page.nextCursor };
}

/** A key as the routes answer it; a new secret key's `raw_key` is the SDK's `secret`, shown this once. */
function keyView(key: Key): KeyView {
    return { ...(key.raw as unknown as KeyView), ...(key.secret ? { raw_key: key.secret } : {}) };
}

function publicAccess(input: PublicAccessInput) {
    return {
        ...(input.public_endpoints !== undefined ? { publicEndpoints: input.public_endpoints } : {}),
        ...(input.per_visitor_limit_per_minute !== undefined ? { perVisitorLimitPerMinute: input.per_visitor_limit_per_minute } : {}),
        ...(input.allowed_origins !== undefined ? { allowedOrigins: input.allowed_origins } : {}),
    };
}

export const TOKEN_SCOPE = 'credentials:token';

/** Scopes a key holds only when they're named, never part of full access: those that read a secret (a provider's raw
 *  token, a card's number, a webhook's signing secret, the keys an agent's terminal shows, the values of a
 *  workflow's variables), answering a call NoClick
 *  holds for the owner's yes, switching what it holds, accepting the machines usage policy for the company, making
 *  keys, linking a phone number (which signs in to the account), and making an app's code public (which can't be
 *  recalled once cloned). */
export const EXPLICIT_SCOPES: readonly string[] = [
    TOKEN_SCOPE,
    'cards:reveal',
    'webhooks:reveal',
    'agents:terminal',
    'approvals:answer',
    'approvals:policy',
    'machines:vetting',
    'keys:create',
    'account:phones',
    'workflows:variables',
    'projects:publish',
];

/** Every scope but those a key holds only by name: the default for a new key. */
export function fullAccessScopes(all: readonly string[]): string[] {
    return all.filter((s) => !EXPLICIT_SCOPES.includes(s));
}

/** The account's public endpoints, for a publishable key to list. */
export async function listPublicEndpoints(client: NoClick, signal?: AbortSignal): Promise<PublicEndpoint[]> {
    return (await Account.publicEndpoints({ client, signal })).map((endpoint) => endpoint.raw as unknown as PublicEndpoint);
}

export async function createKey(client: NoClick, input: CreateKeyInput): Promise<KeyView> {
    const key = await Key.create(input.name, input.scopes ?? [], {
        client,
        ...(input.type ? { type: input.type } : {}),
        ...(input.spend_cap_usd_per_month != null ? { spendCapUsdPerMonth: input.spend_cap_usd_per_month } : {}),
        ...(input.user_id ? { userId: input.user_id } : {}),
        ...(input.expires_at ? { expiresAt: new Date(input.expires_at) } : {}),
        ...publicAccess(input),
    });
    return keyView(key);
}

/** How far a setup code went (GET /v1/cli/setup_codes/{id}): waiting to be redeemed, used or lapsed, when its key was
 *  handed over, and the first time that key reached NoClick's MCP server, connected an account and ran an operation,
 *  with where it was made. */
export interface SetupCodeStatus {
    object: 'setup_code';
    id: string;
    key_name: string;
    expires_at: string;
    status: 'waiting' | 'used' | 'expired';
    source: string;
    page: string | null;
    redeemed_at: string | null;
    mcp_reached_at: string | null;
    connected_at: string | null;
    first_operation_at: string | null;
}

export interface SetupCode extends SetupCodeStatus {
    /** Redeemed once, by POST /v1/setup, for a key of this account: shown only as it's made. */
    code: string;
}

/** A one-time code a coding agent trades for a key that lands in its project's .env, never in its context; the key
 *  also holds `scopes`, ones a key with every scope doesn't, and takes `name`, for the task it's for. `source` (a word)
 *  and `page` (a path) say where it was made. */
export async function createSetupCode(
    client: NoClick,
    { scopes, name, source, page }: { scopes?: readonly string[]; name?: string; source?: string; page?: string } = {}
): Promise<SetupCode> {
    return (await Key.setupCode({ client, scopes: scopes?.length ? [...scopes] : undefined, name, source, page })).raw as unknown as SetupCode;
}

/** How far one of the account's setup codes went; its code is never shown again. */
export async function getSetupCode(client: NoClick, codeId: string): Promise<SetupCodeStatus> {
    return (await Key.getSetupCode(codeId, { client })).raw as unknown as SetupCodeStatus;
}

export async function updateKey(client: NoClick, keyId: string, input: UpdateKeyInput): Promise<KeyView> {
    const changes = {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...('spend_cap_usd_per_month' in input ? { spendCapUsdPerMonth: input.spend_cap_usd_per_month } : {}),
        ...publicAccess(input),
    };
    return keyView(await Key.update(keyId, changes, { client }));
}

export async function revokeKey(client: NoClick, keyId: string): Promise<KeyView> {
    return keyView(await Key.revoke(keyId, { client }));
}

/** What an MCP connection may do, one OAuth scope each, in the order people read them. */
/** The groups a connected app holds, in consent's order; `admin` only where its client asked for it by name. */
export const CAPABILITY_GROUPS = ['read', 'build', 'deploy', 'spend', 'delete', 'admin'] as const;
export type CapabilityGroup = (typeof CAPABILITY_GROUPS)[number];

/** An MCP client a person allowed on the consent page (an OAuth grant, a principal of its own). */
export interface ConnectedAppView {
    object: 'connected_app';
    id: string;
    client: { name: string; uri: string | null; id: string };
    capabilities: string[];
    spend_cap_usd_per_month: number | null;
    /** Purchases under this go through without asking; null always asks. */
    auto_approve_under_usd: number | null;
    spent_usd_this_month: number;
    /** Pinned to one of the account's users; null acts for the account. */
    user_id: string | null;
    profile: string;
    resource: string;
    created_at: string;
    last_used_at: string | null;
    revoked_at: string | null;
    /** Once revoked, its owner may turn it back on as it was (`restoreConnectedApp`): a connection NoClick itself makes
     *  (its assistant's). A client a person connected connects again instead. */
    restorable: boolean;
}

export async function listConnectedApps(client: NoClick, options: { cursor?: string | null } = {}): Promise<Page<ConnectedAppView>> {
    const page = await ConnectedApp.listPage({ client, cursor: options.cursor ?? undefined });
    return { data: page.data.map((app) => app.raw as unknown as ConnectedAppView), nextCursor: page.nextCursor };
}

/** Returns the revoked view (`revoked_at` set). */
export async function revokeConnectedApp(client: NoClick, appId: string): Promise<ConnectedAppView> {
    return (await ConnectedApp.revoke(appId, { client })).raw as unknown as ConnectedAppView;
}

/** Turns a revoked connection NoClick makes back on, as it was; returns it live (`revoked_at` null). */
export async function restoreConnectedApp(client: NoClick, appId: string): Promise<ConnectedAppView> {
    return (await ConnectedApp.restore(appId, { client })).raw as unknown as ConnectedAppView;
}

export async function resolveObject(client: NoClick, ref: string, signal?: AbortSignal): Promise<ObjectRef> {
    return (await Account.resolve(ref, { client, signal })).raw as unknown as ObjectRef;
}

/** `GET /v1/cards/program` on the wire (`Card.program()` reads it camelCased). */
export interface CardProgramView {
    object: 'card_program';
    status: CardProgramStatus;
    requirements_due: string[];
    company_name: string | null;
    country: string;
    currency: string;
    onboarding_url: string;
}

/** A session for Stripe's embedded account-onboarding form. */
export interface CardOnboardingSession {
    object: 'card_onboarding_session';
    client_secret: string;
    publishable_key: string;
    account: string;
    expires_at: string | null;
    program: CardProgramView;
}

/**
 * Opens the company's card program on first use (a key gets 403). 409 `conflict` once the issuer
 * rejected the company, `not_available` where cards aren't enabled.
 */
export async function createCardOnboardingSession(client: NoClick): Promise<CardOnboardingSession> {
    return (await Card.onboardingSession({ client })).raw as unknown as CardOnboardingSession;
}


/** Where the account's request for machines stands (`GET /v1/machines/vetting`). */
export type MachineAccessStatus = 'not_submitted' | 'pending' | 'approved' | 'rejected';

export interface MachineAccessView {
    object: 'machine_vetting';
    status: MachineAccessStatus;
    /** The machines usage policy's version the request accepted (the current one before any request). */
    policy_version: string;
    company_name?: string;
    website?: string;
    country?: string;
    /** What the account said its machines will run. */
    use_case?: string;
    submitted_at?: string;
    decided_at?: string | null;
    /** Why NoClick declined it. */
    reason?: string | null;
}

export interface MachineAccessRequest {
    company_name: string;
    website: string;
    /** ISO 3166-1 alpha-2, upper case. */
    country: string;
    use_case: string;
    accept_usage_policy: boolean;
}

export async function getMachineAccess(client: NoClick, signal?: AbortSignal): Promise<MachineAccessView> {
    return (await Machine.access({ client, signal })).raw as unknown as MachineAccessView;
}

/** Asks NoClick for machines; only the signed-in owner may (a key gets 403), and an approved account gets 409. */
export async function requestMachineAccess(client: NoClick, input: MachineAccessRequest): Promise<MachineAccessView> {
    const asked = await Machine.requestAccess(
        { companyName: input.company_name, website: input.website, country: input.country, useCase: input.use_case, acceptUsagePolicy: input.accept_usage_policy },
        { client },
    );
    return asked.raw as unknown as MachineAccessView;
}
