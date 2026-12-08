// What the line over a channel's message box says: people typing, agents at work in it (the newest step in Work's words,
// and since when), or one waiting on you, and where a tap goes. The words alone, with nothing of a page: the web's
// WorkingLine.tsx draws it, and a native app's line does too.
import type { ChannelMember, ChannelMessage } from '@/screens/channels/types';
import type { Typist } from '@/screens/channels/typing';
import { backgroundWords, nowWords, type AgentState } from '../agents/states';
import { channelOfChat } from '../conversation/chats';

/** Where a tap on the line goes: the thread an agent's turn answers in, the agent (its profile), or a question. */
export type LineTarget = { kind: 'thread'; id: string } | { kind: 'agent'; member: ChannelMember } | { kind: 'question'; messageId: string };

export interface WorkingLineModel {
    /** People typing: their faces (the newest last, wearing the typing mark), who, and "is typing". */
    typing: { faces: ChannelMember[]; names: string; verb: string } | null;
    /** Agents at work, or one waiting on you. */
    agents: {
        faces: ChannelMember[];
        names: string;
        ring: 'working' | 'needs';
        /** The newest step in words, or "is waiting on you". */
        doing: string;
        /** When the shown agent's turn started (ms), for its time; null while it waits on you, or unknown. */
        since: number | null;
        target: LineTarget | null;
        /** An Answer pill: its question is in the channel. */
        answer: boolean;
    } | null;
}

export interface WorkingLineInput {
    channelId: string;
    /** The channel's members as the page draws them. */
    members: readonly ChannelMember[];
    /** Its agents taking a turn here now, as the line shows them. */
    busy: readonly ChannelMember[];
    /** Where the account's agents stand (`agents.states`), where the reader may see it; never a person's. */
    states: readonly AgentState[] | undefined;
    messages: readonly ChannelMessage[];
    /** Who else is typing, still marked. */
    typists: readonly Typist[];
}

export const WAITING = 'is waiting on you';
export const STILL_WORKING = 'Working';

const listed = (names: string[]) => (names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} others` : new Intl.ListFormat('en', { type: 'conjunction' }).format(names));
const ms = (iso: string | undefined) => (iso ? Date.parse(iso) || null : null);
/** A person said something: whatever an agent asked before it is answered. */
const persons = (m: ChannelMessage) => !m.ephemeral && (m.author.type === 'user' || (m.author.type === 'account' && !m.author.id));

/** The agent question in the timeline nobody has answered yet, and who asked it. */
function openQuestion(messages: readonly ChannelMessage[], members: readonly ChannelMember[]): { member: ChannelMember; messageId: string } | null {
    for (let i = messages.length - 1; i >= 0; i--) {
        const m = messages[i];
        // A reply in a thread isn't in the channel's timeline: it neither asks nor answers there.
        if (m.threadId && !m.alsoInChannel) continue;
        if (persons(m)) return null;
        if (m.question && m.author.type === 'agent') {
            const member = members.find((x) => x.agentId === m.author.id);
            return member ? { member, messageId: m.id } : null;
        }
    }
    return null;
}

/** A typist's face: their member in the channel, else (not in it yet, or the account's owner) their name alone. */
const memberOf = (t: Typist, members: readonly ChannelMember[]) => members.find((m) => m.kind === 'human' && m.userId === t.id);
/** A typist by name: as the change named them, else as the channel's members do (the account's change stream names no
 *  one), else someone not among them yet. */
const nameOf = (t: Typist, members: readonly ChannelMember[]): string => t.name || memberOf(t, members)?.name || 'Someone';
const faceOf = (t: Typist, members: readonly ChannelMember[]): ChannelMember => memberOf(t, members) ?? { id: `typist:${t.id}`, kind: 'human', name: nameOf(t, members), userId: t.id };

/** What the line says now. */
export function workingLineOf({ channelId, members, busy, states, messages, typists }: WorkingLineInput): WorkingLineModel {
    const here = (s: AgentState) => !!s.conversation && channelOfChat(s.conversation) === channelId;
    const typing = typists.length
        ? {
              faces: typists.slice(-3).map((t) => faceOf(t, members)),
              names: typists.length > 3 ? 'Several people' : listed(typists.map((t) => nameOf(t, members))),
              verb: typists.length === 1 ? 'is typing' : 'are typing',
          }
        : null;

    // Waiting on you outranks working, as the agents list orders them: a question in the channel, else a turn here
    // that waits on a person (a held call), whose agent's profile says what.
    const asked = openQuestion(messages, members);
    const held = asked ? null : (states ?? []).find((s) => s.state === 'needs_you' && here(s));
    const waiting = asked?.member ?? (held ? members.find((m) => m.agentId === held.agentId) : undefined);
    if (waiting) {
        const target: LineTarget = asked ? { kind: 'question', messageId: asked.messageId } : { kind: 'agent', member: waiting };
        return { typing, agents: { faces: [waiting], names: waiting.name, ring: 'needs', doing: WAITING, since: null, target, answer: !!asked } };
    }
    if (!busy.length) return { typing, agents: null };

    // Each agent's step, where its state is its turn here; the line says the newest.
    const at = busy.map((member) => {
        const state = member.agentId ? states?.find((s) => s.agentId === member.agentId && s.state === 'working' && here(s)) : undefined;
        const since = ms(member.busySince) ?? state?.turnStartedAt?.getTime() ?? null;
        // Its turn here replied and what it left running runs on: what that is, till its report is in.
        return { member, since, step: nowWords(state?.now) ?? backgroundWords(member.background), stepAt: state?.now?.since?.getTime() ?? since ?? 0 };
    });
    const stepping = at.filter((a) => a.step);
    const shown = stepping.length ? stepping.reduce((a, b) => (b.stepAt > a.stepAt ? b : a)) : at[0];
    const { member } = shown;
    const target: LineTarget | null = member.busyThread ? { kind: 'thread', id: member.busyThread } : member.agentId ? { kind: 'agent', member } : null;
    return {
        typing,
        agents: {
            // The shown agent first, so its face leads the stack.
            faces: [member, ...busy.filter((m) => m.id !== member.id)].slice(0, 3),
            names: listed([member, ...busy.filter((m) => m.id !== member.id)].map((m) => m.name)),
            ring: 'working',
            doing: shown.step ?? STILL_WORKING,
            since: shown.since,
            target,
            answer: false,
        },
    };
}
