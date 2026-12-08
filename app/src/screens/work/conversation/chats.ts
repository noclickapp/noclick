// Which chat a message of a session came from: a channel's is `channel:<its id>`. On its own, with nothing of a page.

const CHANNEL_CHAT = /^channel:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/** The channel a chat is (`channel:<its id>`), else null. */
export function channelOfChat(chat: string): string | null {
    return CHANNEL_CHAT.exec(chat)?.[1] ?? null;
}
