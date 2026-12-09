// What a message of the account's change stream becomes: the frame the platform's own relay would have sent, which the
// screens follow. On its own, with nothing of the stream itself, so a host that runs the stream its own way (a native
// app) turns its messages into the same frames.
import type { WatchChange, WatchTyping } from 'noclick';
import type { PlatformAgentEvent, PlatformChannelEvent, PlatformCodingAgentEvent, PlatformResourceEvent } from '@/sdk/frames';
import type { WorkFrames } from '@/sdk/live';

/** What the stream says: an object changed, someone is typing, or read everything again. */
export type LiveMessage = WatchChange | WatchTyping | { type: 'reset' };

export type Frame = { [K in keyof WorkFrames]: [K, WorkFrames[K]] }[keyof WorkFrames];

const CHANNEL_CHANGES = new Set<PlatformChannelEvent['kind']>(['message', 'thread', 'reaction', 'pin', 'bookmark', 'channel']);
const AGENT_CHANGES = new Set<PlatformAgentEvent['change']>(['turn', 'step', 'tool_servers', 'wakeups', 'definition', 'session']);
const CODING_CHANGES = new Set<PlatformCodingAgentEvent['change']>(['turn', 'place', 'pause', 'definition']);
const RESOURCE_KINDS = new Set<PlatformResourceEvent['kind']>([
    'domain', 'deployment', 'repo', 'mcp_server', 'live_session', 'phone_call', 'workflow', 'workflow_run', 'durable_object_class', 'skill',
    'memory', 'machine', 'sandbox', 'agent_move', 'connection', 'plan_usage', 'workspace_resource', 'space_question',
    'trigger', 'approval', 'browser', 'spend_cap', 'notifications', 'workstream', 'popups', 'phones', 'operation', 'share',
    'hosted_mcp', 'setup_code',
]);

const one = <T extends string>(set: ReadonlySet<T>, value: string | null): value is T => value !== null && set.has(value as T);

/** The frame a message of the stream becomes, as the platform's own relay would have sent it; null for one no screen
 *  follows. A change names no conversation (an agent's `conversation` is null: any of them), and typing no name (the
 *  channel's members say whose it is). An agent's carries its state where the stream gave it. */
export function frameOf(message: LiveMessage): Frame | null {
    if (message.type === 'reset') return ['reset', { why: 'stream' }];
    if (message.type === 'typing') {
        return ['platform:channel_typing', { channel_id: message.channelId, workspace_id: message.workspaceId, user_id: message.userId, name: '', typing: message.typing }];
    }
    const { object, objectId: id, change } = message;
    switch (object) {
        case 'channel':
            return ['platform:channel', { kind: one(CHANNEL_CHANGES, change) ? change : 'channel', channel_id: id, workspace_id: message.workspaceId, message_id: message.messageId, thread_id: message.threadId }];
        case 'workspace':
            return ['platform:channel', { kind: 'workspace', workspace_id: id }];
        case 'channel_sections':
            return ['platform:channel', { kind: 'sections', workspace_id: id }];
        case 'agent':
            return id && one(AGENT_CHANGES, change) ? ['platform:agent', { agent_id: id, change, conversation: null, state: message.state }] : null;
        case 'coding_agent':
            return one(CODING_CHANGES, change) ? ['platform:coding_agent', { agent_id: id, change }] : null;
        case 'usage':
            return ['platform:usage', { at: message.at?.toISOString() ?? null }];
        case 'tool_calls':
            return ['platform:tool_calls', { at: message.at?.toISOString() ?? null }];
        case 'account':
            return ['platform:account', { at: message.at?.toISOString() ?? null }];
        default: {
            const kind = object === 'agent_trigger' ? 'trigger' : object;
            return id && one(RESOURCE_KINDS, kind) ? ['platform:resource', { kind, id, status: message.status, parent_id: message.parent?.id ?? null, version: message.version }] : null;
        }
    }
}

