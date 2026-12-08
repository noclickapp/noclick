// The app shell's pages with their icons (pageList.ts names and orders them): what the sidebar, the command palette and
// the "G <key>" shortcuts read. Where a page is (an address, a route) is its host's: the shell names it by its id.
import { BriefcaseBusiness, Layers, MessageCircle, Plug, Settings, Workflow, type LucideIcon } from 'lucide-react';
import { SHELL_PAGE_LIST, type ShellPageEntry, type ShellPageId } from './pageList';

export type { ShellPageId } from './pageList';

export interface ShellPage extends ShellPageEntry {
    icon: LucideIcon;
}

const ICONS: Record<ShellPageId, LucideIcon> = {
    chat: MessageCircle,
    work: BriefcaseBusiness,
    flow: Workflow,
    connections: Plug,
    resources: Layers,
    settings: Settings,
};

export const SHELL_PAGES: readonly ShellPage[] = SHELL_PAGE_LIST.map((page) => ({ ...page, icon: ICONS[page.id] }));

/** The page an id belongs to; anything else (a host's own pages) has none. */
export function shellPageFor(id: string): ShellPage | undefined {
    return SHELL_PAGES.find((p) => p.id === id);
}

/** The phone bar's name for a page. The chat goes unnamed, as on a laptop: it is the app itself. */
export function shellPageTitle(page: string): string {
    if (page === 'chat') return '';
    return shellPageFor(page)?.label ?? 'NoClick';
}
