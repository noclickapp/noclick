// The platform's frames a screen follows (src/sdk/live.ts): each says what moved in the account, never what it is now
// (but an agent's state, where its frame carries it), so the screen reads that again through the platform client.
import type { AgentStateRow } from 'noclick';

/** One of the account's agents moved: the pages listing agents patch its state from the frame, or read their states
 *  again when it carries none. */
export interface PlatformAgentEvent {
    agent_id: string;
    /** turn: a turn of its started, moved on (waiting on a person included) or settled; step: it reported a tool call;
     *  tool_servers: one conversation's tool servers moved; wakeups: a loop of one conversation was set, came round,
     *  changed or stopped; definition: it was made, changed (renamed, say), deleted or brought back; session: everyone
     *  talking to it now shares
     *  another conversation, cleared or resumed. */
    change: 'turn' | 'step' | 'tool_servers' | 'wakeups' | 'definition' | 'session';
    /** The conversation a tool_servers or wakeups change is about, and a turn's, when it is one of the account's own
     *  threads. */
    conversation?: string | null;
    /** Its state as `Agent.states()` reads it, when the frame carries it (the account's own, about a live agent). */
    state?: AgentStateRow | null;
}

/** Something in the account's own channels moved (a message posted, its reactions, a channel's members or settings, a
 *  workspace): the pages showing it read it again. */
export interface PlatformChannelEvent {
    /** message: the main timeline moved (new messages, or who's busy); thread: one thread (thread_id) moved, a reply
     *  posted (message_id) or your read point or following in it; reaction: one message's reactions; pin: a message
     *  pinned or unpinned; bookmark: the channel's bookmarks; channel: the channel itself (members, topic, mode, status,
     *  deleted or restored); workspace: a workspace and its channels; sections: your own sections of a workspace's
     *  channels (workspace_id; none: those in no workspace). */
    kind: 'message' | 'thread' | 'reaction' | 'pin' | 'bookmark' | 'channel' | 'workspace' | 'sections' | 'space_order';
    channel_id?: string | null;
    workspace_id?: string | null;
    /** The message whose reactions or pin changed, or the reply posted in a thread. */
    message_id?: string | null;
    /** The thread (its first message's id) the change is in. */
    thread_id?: string | null;
}

/** Someone is typing in a channel (or DM) the reader reads, or stopped, never kept: a page shows it until `typing` is
 *  false, or a few seconds pass without another. */
export interface PlatformChannelTypingEvent {
    channel_id: string;
    workspace_id?: string | null;
    /** Who: a person's user id in the account, or `account` for its owner. */
    user_id: string;
    /** Their name as the channel shows it. */
    name: string;
    typing: boolean;
}

/** One of the account's coding agents moved: the pages showing coding agents read them again. */
export interface PlatformCodingAgentEvent {
    /** The agent that moved; none when any of the account's may have (its spending cap reached, its balance run out). */
    agent_id?: string | null;
    /** turn: a turn of its started, moved on or settled; place: where it runs came up or went away; pause: a limit or
     *  pause now holds it or no longer does; definition: it was made, changed or deleted. */
    change: 'turn' | 'place' | 'pause' | 'definition';
}

/** The account was charged, or given a charge back: one frame a burst of charges, naming nothing about them (no
 *  amount, service or charge). A page showing what the account spent reads it again. */
export interface PlatformUsageEvent {
    /** When it was said; none where the host doesn't know. */
    at: string | null;
}

/** What the account counts moved (a key, user, channel, store, card or anything else `GET /v1/account` counts made,
 *  removed or switched): one frame a burst, naming none of them. A page showing the account reads it again. */
export interface PlatformAccountEvent {
    /** When it was said; none where the host doesn't know. */
    at: string | null;
}

/** Calls were added to the account's tool-call log (an agent's, an MCP client's, a connection's operation run from
 *  code): one frame a burst, naming none of them. A page showing the log reads the newer ones. */
export interface PlatformToolCallsEvent {
    /** When it was said; none where the host doesn't know. */
    at: string | null;
}

/** A platform resource the account owns moved (a domain registered, a deployment went ready, a repo's branch moved, a
 *  call answered or ended, a call held for approval or the approval answered, and so on): the pages showing it read
 *  it again. */
export interface PlatformResourceEvent {
    /** The resource's object type in the platform API. */
    kind:
        | 'domain'
        | 'deployment'
        | 'repo'
        | 'mcp_server'
        | 'live_session'
        | 'phone_call'
        | 'workflow'
        /** A run of a workflow moved: it started or ended, or one of its steps did (`id` the run's, `parent_id` its
         *  workflow's; GET /v1/workflows/{id}/runs/{run}). */
        | 'workflow_run'
        | 'durable_object_class'
        | 'skill'
        | 'memory'
        | 'machine'
        | 'sandbox'
        | 'agent_move'
        | 'connection'
        | 'plan_usage'
        | 'workspace_resource'
        | 'space_question'
        | 'trigger'
        | 'approval'
        | 'browser'
        /** The account's monthly spending cap was set or removed (`id` the account's). */
        | 'spend_cap'
        /** The email alerts NoClick sends the account's owner were switched (`id` the account's). */
        | 'notifications'
        /** One of the account's workstreams was renamed, merged, archived or brought back (`status`: `archived` or
         *  `active`). */
        | 'workstream'
        /** Which of the app's popups the account's owner sees was switched (`id` the account's). */
        | 'popups'
        /** A number was linked to the account or unlinked (`id` the account's). */
        | 'phones'
        /** An operation was made, started, moved its step or stage, printed lines (at most a frame a second between
         *  moves), waits on a person, or ended (`status` the operation's). */
        | 'operation'
        /** Something was shared with the account's person (`status` the access, `parent_id` the resource; GET
         *  /v1/shares/{id}). */
        | 'share'
        /** A client reached a workflow step's hosted MCP link (`id` the step, `parent_id` its workflow). */
        | 'hosted_mcp'
        /** A setup code went further: its key handed over, then the first time that key reached NoClick's MCP server,
         *  connected an account and ran an operation (GET /v1/cli/setup_codes/{id}). */
        | 'setup_code';
    id: string;
    /** Its status as its API view now gives it (one that has none: active); none once it's gone. */
    status?: string | null;
    /** What it belongs to, when it belongs to something (a deployment's or a live session's app, a call's number, a
     *  trigger's agent). */
    parent_id?: string | null;
    /** A workflow's graph version now (GET /v1/workflows/{id}/graph). */
    version?: number | null;
}
