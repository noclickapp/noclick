// A channel's slash commands as the web's box offers them: commandList.ts's, each with its icon.
import { Archive, AlarmClock, CornerDownRight, PenLine, ScrollText, UserMinus, UserPlus, Workflow, type LucideIcon } from 'lucide-react';
import { CHANNEL_COMMANDS as COMMANDS, channelCommands as commandsFor, parseCommand as parse, type ChannelCommand as Command } from './commandList';

export { mentionedMember, summarizeChannel } from './commandList';

export interface ChannelCommand extends Command {
    icon: LucideIcon;
}

const ICONS: Record<Command['name'], LucideIcon> = {
    summarize: ScrollText,
    handoff: CornerDownRight,
    invite: UserPlus,
    remove: UserMinus,
    topic: PenLine,
    close: Archive,
    remind: AlarmClock,
    automate: Workflow,
};

const withIcon = (command: Command): ChannelCommand => ({ ...command, icon: ICONS[command.name] });

export const CHANNEL_COMMANDS: ChannelCommand[] = COMMANDS.map(withIcon);

/** The commands a channel's box offers (commandList.ts), with their icons. */
export function channelCommands(options: { asksNoClick: boolean }): ChannelCommand[] {
    return commandsFor(options).map(withIcon);
}

/** A message that starts with `/word`: the command it names (if any) and what follows. */
export function parseCommand(text: string): { name: string; command?: ChannelCommand; args: string } | null {
    const parsed = parse(text);
    return parsed && { ...parsed, command: parsed.command && withIcon(parsed.command) };
}
