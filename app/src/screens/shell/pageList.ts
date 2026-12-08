// The app shell's pages by id, name and order, with no icons or DOM: what the sidebar, the command palette and a native
// app's own sidebar all read, so a page is named and ordered in one place (pages.ts dresses each with its icon).

export type ShellPageId = 'chat' | 'work' | 'flow' | 'connections' | 'resources' | 'settings';

export interface ShellPageEntry {
    id: ShellPageId;
    label: string;
    /** Extra words the command palette matches. What's inside a page (a Resources kind, a Settings section) is a
     *  destination of its own, found by its own words. */
    keywords: string;
}

export const SHELL_PAGE_LIST: readonly ShellPageEntry[] = [
    { id: 'chat', label: 'Chat', keywords: 'home coordinator noclick assistant ask' },
    { id: 'work', label: 'Work', keywords: 'channels spaces agents people team dms threads talk conversations' },
    { id: 'flow', label: 'Automations', keywords: 'workflows flows browser canvas build' },
    { id: 'connections', label: 'Connections', keywords: 'credentials accounts integrations oauth keys' },
    { id: 'resources', label: 'Resources', keywords: 'owned purchases inventory' },
    { id: 'settings', label: 'Settings', keywords: 'preferences account options' },
];
